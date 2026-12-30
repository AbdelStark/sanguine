# 04 — Error model

This section defines every way an operation can end other than by returning its normal result:
which failures exist, who raises them, what the caller observes, and what the system does next.

## Principles

| Id | Principle |
|---|---|
| EM-1 | The facade has exactly three failure types: `assay.Rejected`, `marrow.Error`, `sanguine.Fault`. Every `fails` clause lists a subset of them. |
| EM-2 | A failure type says who is at fault: the input (`Rejected`), the environment (`marrow.Error`), or an event of negligible probability (`Fault`). |
| EM-3 | Outcomes that the standards define as results are results, not failures: an invalid signature is `false`; a decapsulation mismatch is a shared secret; a degraded state store is a stateless signature. |
| EM-4 | A trap is a bug in sanguine. No input, however malformed, may cause one (invariant NT-1). |
| EM-5 | Failures carry no secret-derived data (invariant AS-4) and no free-form strings. |
| EM-6 | A failed operation leaves no secret behind in memory that it owns (invariant LN-3). |

## Failure types

### `assay.Rejected` — malformed public input

Raised only by constructors that turn untrusted bytes into typed values, through the `Assay`
service ([RFC-0006](../rfcs/RFC-0006-assay-rejection-service.md)).

```blood
namespace sanguine.assay
@derive(Copy, Eq, Show) pub enum Class { Length, Encoding, Range, Structure }
@derive(Copy, Eq, Show) pub struct Rejected { pub class: Class, pub detail: Option<Rejection> }
```

`detail` is `.None` under `Assay.Strict` and `.Some(why)` under `Assay.Audit`. The `class` is the
same under both layers.

| `Rejection` variant | Raised when | Class | Reference |
|---|---|---|---|
| `PublicKeyLength { got, want }` | Public or encapsulation key bytes have the wrong length for the profile | `Length` | FIPS 203 section 7.2; FIPS 204 and 205 key formats; BIP-363 key format |
| `SecretKeyLength { got, want }` | Secret or decapsulation key bytes have the wrong length | `Length` | FIPS 203 section 7.3 |
| `CiphertextLength { got, want }` | Ciphertext bytes have the wrong length | `Length` | FIPS 203 section 7.3 |
| `SignatureLength { got, min, max }` | Signature bytes fall outside the profile's length range | `Length` | FIPS 204, FIPS 205; BIP-363 signature format |
| `EncapsKeyModulus { coefficient }` | An encapsulation key coefficient is not reduced modulo 3329 | `Encoding` | FIPS 203 section 7.2, modulus check |
| `DecapsKeyHash` | The hash of the embedded encapsulation key does not match the stored hash | `Encoding` | FIPS 203 section 7.3, hash check |
| `SecretKeyInconsistent` | A SHRINCS secret key's roots do not match a recomputation from its seed and structure | `Encoding` | BIP-363, secret key import |
| `ContextLength { got }` | A context string exceeds 255 bytes | `Range` | FIPS 204 and 205 external interfaces; BIP-363 `ContextTooLong` |
| `StructureShape { shape }` | A SHRINCS structure names an unsupported shape | `Structure` | BIP-363 `InvalidFxmssStructure` |
| `StructureDepth { shape, depth }` | Depth is 0, or a balanced depth exceeds the accepted depth of 20 (`sanguine.shrincs.BXMSS_ACCEPTED_DEPTH`, applied by the facade; the scheme itself allows 32) | `Structure` | BIP-363 `InvalidFxmssStructure` and its advice to reject unaffordable depths |

System response: the constructor fails; no typed value exists; nothing is retried. Under
`Assay.Audit` the rejection is counted and, while fewer than `AUDIT_CAPACITY` are retained, kept
in the audit log (AS-6). The caller decides what to tell its own
peer; the Strict layer exists so that the default answer reveals only the class.

### `marrow.Error` — entropy could not be supplied

```blood
namespace sanguine.marrow
@derive(Copy, Eq, Show) pub enum Error {
    Exhausted { wanted: u64, left: u64 },
    Mismatch { wanted: Purpose, scripted: Purpose },
    Unavailable { code: i32 },
}
```

| Variant | Raised by | When | System response |
|---|---|---|---|
| `Exhausted` | `Marrow.KatReplay` | The script has fewer bytes than the draw asks for | Operation fails; output buffer is zeroed; nothing is consumed from the script (MR-1). A test harness reports the vector as failed with the draw log |
| `Mismatch` | `Marrow.KatReplay` | The draw's purpose or length differs from the next scripted segment | Same as above. Indicates that library and vector disagree about the draw schedule, which is a conformance bug |
| `Unavailable` | `Marrow.Live` on native; `HostMarrow` in the Wasm module | The platform source failed (`std.os.Errno`) or returned the wrong number of bytes (`code` is `SHORT_READ`); in the Wasm module, `sg_host_entropy` returned nonzero | Operation fails; no key, ciphertext or signature is produced. The library never substitutes weaker randomness and never retries |

Secrets drawn before the failing draw are scrubbed on the failure path (MR-4, LN-3).

### `sanguine.Fault` — negligible-probability event

```blood
namespace sanguine
@derive(Copy, Eq, Show) pub enum Site { MlKemSampleNtt, MlDsaRejNttPoly, MlDsaRejBoundedPoly, MlDsaSampleInBall, MlDsaSignLoop }
@derive(Copy, Eq, Show) pub enum Fault { LoopBound { site: Site }, GrindExhausted }
```

Rejection-sampling loops in FIPS 203 and FIPS 204 terminate with overwhelming probability but have
no deterministic bound in their basic form. sanguine bounds each one so that the Blood code and the
Lean model are total functions with identical behaviour on every input.

| Site | Algorithm | Bound constant (defined in `spec/`, mirrored in Blood) | Source of the value |
|---|---|---|---|
| `MlKemSampleNtt` | FIPS 203 Algorithm 7 | `MLKEM_SAMPLE_NTT_MAX_BYTES` | FIPS 203 Appendix B |
| `MlDsaRejNttPoly` | FIPS 204 Algorithm 30 | `MLDSA_REJ_NTT_POLY_MAX_BYTES` | FIPS 204 Appendix C |
| `MlDsaRejBoundedPoly` | FIPS 204 Algorithm 31 | `MLDSA_REJ_BOUNDED_POLY_MAX_BYTES` | FIPS 204 Appendix C |
| `MlDsaSampleInBall` | FIPS 204 Algorithm 29 | `MLDSA_SAMPLE_IN_BALL_MAX_BYTES` | FIPS 204 Appendix C |
| `MlDsaSignLoop` | FIPS 204 Algorithm 7 | `MLDSA_SIGN_MAX_ITERATIONS` | FIPS 204 Appendix C |

The numeric values are transcribed from the appendices into `spec/` with a citation when the
models are written, and a test asserts that the Blood constants equal the Lean constants.
RISK (R-6): a transcription error would go unnoticed by known-answer tests, because no vector
reaches a bound. Resolution: two-person review of the constants pull request against the PDFs, and
a unit test per site that drives the loop to its bound with a stubbed sampler in the Lean model.

`GrindExhausted` is raised when WOTS+C grinding in a SHRINCS stateful signature finds no counter
in its 16-bit range (BIP-363 `WotsCGrindExhausted`, described there as practically impossible).

System response:

| Operation | On `Fault` |
|---|---|
| `marrow.keygen`, `pulse.transfuse`, `clot.seal`, `clot.seal_deterministic` | Fails with the fault. Scratch secrets are scrubbed. The caller may retry; a hedged retry draws fresh randomness |
| `pulse.absorb` | Fails with `LoopBound { site: MlKemSampleNtt }`. The site depends only on the public seed stored in the key, never on the ciphertext, so the failure carries no information about ciphertext validity (invariant MK-2). For a key produced by `marrow.keygen` the same expansion already succeeded during key generation, so the failure is unreachable for generated keys |
| `clot.seal_vein`, stateful path, `GrindExhausted` | The reserved counter is burned (never reused), the leaf token is consumed, and the operation fails with the fault. It does not fall back silently, because the fault is not a state condition; the caller may call again and will receive the next counter or the stateless path |
| `clot.verify` | Returns `false` |
| `marrow.keygen_vein` | Not applicable: SHRINCS key generation has no loop bound and no grinding step, so the function does not declare the fault ([RFC-0012](../rfcs/RFC-0012-shrincs-baseline.md#key-generation-and-import)) |

## Results that are not failures

| Situation | Result | Why not a failure |
|---|---|---|
| Signature does not verify, for any reason including malformed hint encoding, wrong length for the indicated SHRINCS path, or a loop bound reached during verification | `clot.verify` returns `false` | Verification has one bit of output; distinguishing reasons helps only an attacker |
| ML-KEM ciphertext does not re-encrypt to itself | `pulse.absorb` returns the implicit-rejection secret `J(z ‖ c)` | FIPS 203 Algorithm 18; PRD FR5 |
| `VeinState.reserve` returns `Missing`, `Uncertain` or `Exhausted`, or returns a counter outside the key's range | `clot.seal_vein` returns a stateless signature with `Path.Stateless { reason }` | PRD FR3; the fallback is the designed behaviour |
| `VeinState.enroll` returns `Refused` during key generation | Key generation succeeds; no record exists and the key signs statelessly in this store | A key without state is valid and safe |
| `VeinState.enroll` returns `Known` during key generation | Key generation succeeds; the record that existed is unchanged and governs the key: its counter continues, or its degraded status gives stateless signatures | `enroll` never resets a record (VS-6); keys with one stateful root share one counter (rule XP-6 of [RFC-0014](../rfcs/RFC-0014-shrincsplus-profile-slot-and-checker.md)) |

## State conditions

`VeinState` reports conditions as values. The mapping is total; there is no condition under which
`seal_vein` signs statefully without a `Reserved` answer.

| `Reservation` | Meaning | Signer response | `FallbackReason` |
|---|---|---|---|
| `Reserved { counter }`, counter selects a leaf | The layer has durably advanced past `counter` | Stateful signature at that leaf | none |
| `Reserved { counter }`, counter selects no leaf | The store is ahead of the key's capacity | Token burned; stateless signature | `OutOfRange` |
| `Missing` | No record for this key, or a record the layer knows to be lost | Stateless signature | `Missing` |
| `Uncertain` | A record exists but its continuity cannot be established (failed write, detected rollback, corrupted record) | Stateless signature; the key stays degraded (VS-5) | `Uncertain` |
| `Exhausted` | All counters have been issued | Stateless signature; the key stays degraded (VS-5) | `Exhausted` |

Failure modes of the store itself (crash between reservation and signing, write failure,
concurrent use) are enumerated with their responses in
[RFC-0013](../rfcs/RFC-0013-veinstate-and-safe-fallback.md#proposed-design).

## Traps

A trap is an abnormal termination raised by the Blood runtime: arithmetic overflow in checked
arithmetic, out-of-bounds indexing, a failed `assert`, a violated `requires` clause, an exceeded
`@budget`, or allocation failure. Kernels state length and range preconditions as `requires`
clauses ([RFC-0007](../rfcs/RFC-0007-hash-and-xof-primitives.md),
[RFC-0008](../rfcs/RFC-0008-ring-arithmetic-and-ntt.md)); every caller that receives untrusted
bytes establishes them before the call, so NT-1 covers them like any other trap.

| Id | Rule |
|---|---|
| NT-1 | No sequence of calls to public functions with arbitrary byte inputs causes a trap. Enforced by fuzz tests over every `from_bytes` constructor, `clot.verify`, `pulse.absorb` and every Wasm export. |
| NT-2 | Arithmetic that is meant to wrap is in functions marked `@overflow(wrap)`; all other arithmetic is checked, so an unintended overflow traps in tests instead of producing a wrong result. |
| NT-3 | Traps skip `defer` and `errdefer` blocks. Secret cleanup therefore cannot rely on running after a trap; NT-1 is what keeps this from mattering for untrusted input. |
| NT-4 | In the Wasm module a trap poisons the instance. The host discards the instance and creates a new one; sessions and their state are lost, which for `VeinState.Volatile` means subsequent signatures are stateless. |

NT-1 is a statement about the contents of byte inputs and about scalar arguments. At the Wasm
boundary the host also chooses where buffers lie. A null pointer with a nonzero length, or two
arguments of one call that overlap when one is writable, is stopped by the generated entry code of
the export before any module code runs, and that is a trap. It is outside NT-1: it can arise only
at the foreign boundary, it is excluded by host obligation H-1 of
[RFC-0018](../rfcs/RFC-0018-wasm-abi-and-build.md#traps-memory-and-host-obligations), and it is a
defect of the host, not of sanguine.

Allocation failure is the one trap an adversary-free environment can still cause. System response:
the process or Wasm instance terminates; nothing is persisted by sanguine, so there is no
partially written state.

## Cleanup on failure

| Id | Rule |
|---|---|
| LN-3 | Every function that owns linear secrets registers their scrub with `errdefer` (or structures the code so that every exit consumes them) before the first operation that can fail. The compiler rejects an exit that leaves a linear value unconsumed (`linear_not_consumed`), so a missed cleanup is a compile error, not a leak. |
| LN-4 | Output buffers that may hold partial secret-derived data are zeroed on failure before the function returns. |

## Propagation rules

- Engines (`mlkem`, `mldsa`, `slhdsa`, `shrincs`) fail only with `sanguine.Fault`. They never see
  `Assay` or `Marrow`.
- The facade adds `marrow.Error` where it draws and `assay.Rejected` where it validates. It does
  not wrap, rename or stringify failures.
- A facade function's `fails` clause is part of its contract and is checked by the signature gate
  ([02 — Public API](02-public-api.md#capability-rows)).
- The Lean models mirror the split: validation returns `Except Rejection`, engines return
  `Except Fault`, and randomness is an explicit argument, so `marrow.Error` has no Lean counterpart.

## Wasm status codes

Exports return an `i32` status, except `sg_abi_version` and `sg_session_new`, which return a
value. The table is normative for `sg_abi_version() == 1`
([RFC-0018](../rfcs/RFC-0018-wasm-abi-and-build.md)).

| Code | Meaning | Source |
|---|---|---|
| `0` | Success (for `sg_verify`: the signature is valid) | |
| `1` | `sg_verify` only: the signature is invalid | `clot.verify` returned `false` |
| `-1` | `Rejected`, class `Length` | `assay.Rejected` |
| `-2` | `Rejected`, class `Encoding` | `assay.Rejected` |
| `-3` | `Rejected`, class `Range` | `assay.Rejected` |
| `-4` | `Rejected`, class `Structure` | `assay.Rejected` |
| `-16` | `marrow.Error.Exhausted` | |
| `-17` | `marrow.Error.Mismatch` | |
| `-18` | `marrow.Error.Unavailable` | host import returned nonzero |
| `-32` | `Fault.LoopBound` | |
| `-33` | `Fault.GrindExhausted` | |
| `-64` | Unknown or freed session handle, or a session still in use by a call that has not returned | ABI misuse |
| `-65` | Output buffer too small | ABI misuse; nothing is written, drawn or reserved; `written`, where the export has one, receives the required size |
| `-66` | Unknown profile id, or a profile the export does not serve | ABI misuse |
| `-67` | Invalid argument that module code can see: unknown selector, fixed-size field of the wrong length, coefficient or integer field out of range, key the session does not hold, session limit exceeded | ABI misuse |

Codes `-64` to `-67` are returned, never trapped on (NT-1). Invalid pointers are not among them:
they trap in the entry code of the export, as described under [Traps](#traps), and the host
wrapper `tools/wasm-host/sanguine.mjs` is what keeps them from occurring. The detailed `Rejection`
behind codes `-1` to `-4` is available through the session's audit log when the session's Assay
mode is Audit.

## Failure modes by component

| Component | Failure | Detection | System response |
|---|---|---|---|
| Library | Malformed key, ciphertext, signature, context or structure | Constructor checks | `Rejected` ([malformed public input](#assayrejected--malformed-public-input)) |
| Library | Entropy failure | `Marrow` layer | `marrow.Error`; no output |
| Library | State store degraded | `VeinState` layer | Stateless signature |
| Library | Loop bound or grind exhaustion | Engine | `Fault`; `verify` returns `false` |
| Vector fetch | Downloaded file's SHA-256 differs from the lock file | `tools/vectors fetch` | Abort with nonzero exit; the partial file is deleted and never enters the cache; the conformance job fails |
| Vector fetch | Network unavailable | `tools/vectors fetch` | Abort with nonzero exit; no test runs against a partial set |
| Known-answer harness | Output differs from expected | Byte comparison | Case recorded as failed with profile, group, case id and first differing offset; exit code 1 after all cases have run |
| Known-answer harness | Unknown test-group type or missing field | Parser | Fails closed: counted as failed, never skipped |
| Differential harness | Blood output differs from the Lean record | Byte comparison | Mismatch report with trace point, case, seed and first differing offset; exit code 1 |
| Lean build | `sorry`, forbidden axiom or build error | `lake build`, axiom gate | Job fails; deployment blocked |
| Wasm host | Trap in an export | WebAssembly `RuntimeError` | Host discards the instance (NT-4); the test or playground reports the operation as failed and re-instantiates |
| Playground | Worker terminated, failed, or silent during `init` | Worker `error` or `messageerror` event; a `trap` reply; a 30-second main-thread timer on `init` only; the user's Cancel during a long operation | Worker is recreated; the replay script, the volatile counter state and the SHRINCS keys of the session are gone, and the page says so; key bytes of the other schemes are held by the page and stay usable. A silent `init` gives an error state with a retry control. Cryptographic requests have no time limit |
| Benchmarks | Result fails schema validation | Schema check | Benchmark job fails |
| Benchmarks | Timing regression above threshold | Baseline comparison | Warning in the job summary; job passes |
| CI | Toolchain version differs from pin | Version check step | Job fails before building |

## Exit codes of command-line programs

| Program | `0` | `1` | `2` |
|---|---|---|---|
| `sanguine-harness` | All checks passed and skipped counts match the lock file | At least one mismatch or failed case | Usage error, unreadable or malformed input file |
| `sanguine-spec` | Command completed | A model-level check failed (for example `kat` found a mismatch) | Usage error, unreadable input |
| `bench/host/run.mjs` | Document written and schema-valid | A gate failed: a size, an operation result or fixture determinism | Usage error, module failed to load, a case runner exited 2, or the document is invalid |
| `sanguine-bench` and `bench/host/case.mjs` | Run record written | An operation failed | Usage error, unknown case, module failed to load |
| `bench/host/compare.mjs` | No gate failed; timing warnings do not change the code | The module-size gate or the cross-target check failed | Missing or invalid input |
| `tools/wasm-host/kat.mjs`, `check.mjs`, `surface.mjs` | No failed case, no mismatch, export surface as tabulated | A failed case, a mismatch or a surface difference | Usage error, unreadable input, module failed to load |
| `tools/vectors` | Files present and verified | An integrity or network failure | Usage error or unreadable lock file |
| `vectors/shrincs/generate.py` | Files written, or `--check` found them byte-equal | `--check` found a difference | Usage error; the vendored reference differs from its recorded hash (GEN-1) |
| Site builder | Site built | A content or input error: a missing staged input, an unknown placeholder, a document without a first-level heading | Usage error |
| `tools/gate/*` | Gate passed | Gate violated; violations listed on standard error | Gate could not run |
