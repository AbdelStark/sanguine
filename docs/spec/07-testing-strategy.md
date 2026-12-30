# 07 — Testing strategy

This section defines how sanguine is shown to be correct: the argument that links the Blood code
to the standards, the kinds of test, where each lives, when it runs, and what counts as passing.

## Conformance argument

No tool translates Blood to Lean, so correctness is established in four independent steps. A
defect must survive all of them to reach a release.

```mermaid
flowchart LR
  S["FIPS 203, 204, 205<br/>BIP-363"] -->|transcribed| L["Lean models"]
  V["Official and reference vectors"] -->|step 1: oracle validation| L
  L -->|step 2: proofs| P["Required theorems"]
  L -->|step 3: traces and fuzz cases| B["Blood library"]
  V -->|step 4: known-answer tests| B
  B -->|same files| W["sanguine.wasm"]
```

In prose:

1. **Oracle validation.** The Lean models pass the official ACVP vectors and the SHRINCS
   reference vectors. This shows that the models transcribe the standards correctly on the vectors'
   inputs.
2. **Proofs.** Selected properties of the models hold for all inputs: transform invertibility,
   implicit rejection, state-machine safety.
3. **Differential parity.** Blood equals Lean byte for byte, at inner trace points and end to end,
   on curated golden traces and on fresh random inputs for every commit.
4. **Known-answer tests.** Blood passes the same official vectors directly, with randomness
   supplied by `Marrow.KatReplay` and no test-only code path in the library.

Steps 1 and 4 use the same vectors on two implementations; step 3 ties the implementations
together on inputs the vectors do not cover; step 2 covers properties no finite test can. What
remains untested is stated at the end of this section.

## Test kinds

| Kind | What it checks | Location | Tool | Runs |
|---|---|---|---|---|
| Unit tests | Local behaviour of one function | `pkg/sanguine/**/*_tests.blood` beside the code | `blood test` | Every pull request |
| Kernel vector tests | Hash kernels against official vectors; no official vectors exist for the transforms, which golden traces cover | harness, `vectors/` | `sanguine-harness kat` | Every pull request |
| Property tests | Algebraic laws and round trips over generated inputs | `*_tests.blood` using the `verify` package | `blood test` with fixed seeds | Every pull request |
| Negative compile fixtures | That misuse is rejected by the compiler with a specific diagnostic | `tests/negative/<name>/` | `blood --json check` wrapped by `tools/gate/negative` | Every pull request |
| Known-answer tests | End-to-end conformance to the standards | harness, `vectors/` | `sanguine-harness kat`, `sanguine-spec kat` | Subset on pull requests, full set nightly |
| Golden-trace replay | Inner kernels and compositions against committed Lean output | `vectors/golden/` | `sanguine-harness check` | Every pull request |
| Differential fuzzing | The same, on fresh random inputs | generated at run time | Output of `sanguine-spec gen`, replayed by `sanguine-harness check` | Fixed seeds and one fresh seed per pull request; larger counts and four fresh seeds nightly |
| Layer conformance kit | That a `VeinState` layer satisfies VS-1 to VS-7 | `pkg/sanguine/clot/vein_conformance_tests.blood` | `blood test` with the `verify` model checker | Every pull request |
| Signer model tests | That the state layer and `seal_vein` follow the Lean signer on scripted faults | `shrincs.signer.step` trace records | `sanguine-harness check` | Every pull request |
| No-trap fuzzing | That arbitrary bytes never trap (NT-1) | `*_tests.blood` | `blood test --fuzz` | Short run per pull request, long run nightly |
| Wasm parity | That the Wasm module passes the same vectors and traces as native | `tools/wasm-host/` | Node 24 | Every pull request |
| Proof checks | Theorems, axioms, absence of `sorry` | `spec/` | `lake build`, axiom gate | Every pull request |
| Gates | Structural rules: zero-unsafe, layering, signatures, visibility, division scan, spec lock, release consistency | `tools/gate/` | scripts | Every pull request |
| Playground tests | Worker message protocol in Node; browser tests for loading, cancellation, state loss and accessibility | `site/tests/` | Node 24; pinned Playwright | Every pull request |
| Harness self-tests | That the harness fails when it should | `pkg/sanguine/assay/harness/*_tests.blood` | `blood test` | Every pull request |

## Coverage model

Blood 0.0.27 has no line-coverage tool that this project relies on. Coverage is defined by
enumerable obligations, each of which has a test and is checked mechanically where possible.

| Obligation | Check |
|---|---|
| Every profile (20) has end-to-end vectors | Known-answer report lists every profile; missing profile fails the job |
| Every trace point in the catalogue has golden records and fuzz records | Differential report shows a nonzero count per point; zero fails the job |
| Every `Rejection` variant is raised by a test | Unit test table, one case per variant, asserted under `Assay.Audit` |
| Every `Fault.LoopBound` site and `GrindExhausted` is reachable in a test | Lean model tests with a stubbed sampler; Blood tests with reduced-bound parameter records where a site can be forced |
| Every `Reservation` variant and every `FallbackReason` is exercised | Signer model tests |
| Every named invariant has at least one test or gate, or is stated to be a review item | Table in [Invariant coverage](#invariant-coverage) for the invariants of this specification; for a rule defined in an RFC, the column of its table that names the enforcing test or gate ([index](03-data-model.md#identifiers-defined-in-rfcs)) |
| Every Wasm export is called by a host test or a parity run | Host harness enumerates the module's exports and fails on one it never called |
| Every compile-time guarantee has a negative fixture | Fixture list in [RFC-0021](../rfcs/RFC-0021-ci-gates-and-change-isolation.md) |

## Named tests

These tests are required by name. An implementation issue is not complete without the tests listed
for its area. This section lists the tests that the success criteria and the invariant coverage
table refer to. The Testing Strategy section of each RFC defines further tests for its subject
under the same naming scheme, and those are required in the same way. A name ending in `.*` stands
for the group of tests the owning RFC lists under that prefix.

### Hash and transforms

| Test | Input | Expected |
|---|---|---|
| `hash.acvp.aft` | ACVP algorithm-functional vectors for the six hash functions and two HMACs | Byte-equal digests |
| `hash.acvp.mct` | ACVP Monte Carlo vectors | Every checkpoint digest equal |
| `hash.oracle.random` | 1,000 random messages of length 0 to 1,024 per function, fixed seed | Equal to `std.crypto` (test-only oracle) |
| `hash.boundaries` | Message lengths at block size minus 1, block size, block size plus 1, and at each padding boundary | Equal to `std.crypto` (test-only oracle); agreement with the Lean model is established at the compression and permutation trace points |
| `hash.zero_alloc` | Compress, update and squeeze under `@budget(max_heap_allocs: 0)` | No trap |
| `ntt.roundtrip.3329`, `ntt.roundtrip.8380417` | Random polynomials, basis vectors, all-zero, all-`q-1` | Inverse of forward equals input |
| `ntt.multiply.schoolbook` | Random pairs | Product through the transform equals the schoolbook product computed in the test |
| `ntt.zeta_tables` | Committed tables | Equal to values recomputed from the generator |
| `ntt.canonical` | Outputs of every kernel | All coefficients in `[0, q)` |

### Typing, linearity and services

| Test | Input | Expected |
|---|---|---|
| `negative.linear_unconsumed_secret_key` | Fixture that drops a `SecretKey` | Diagnostic `linear_not_consumed` |
| `negative.linear_unconsumed_shared_secret` | Fixture that drops a `SharedSecret` | `linear_not_consumed` |
| `negative.linear_unconsumed_wholeblood` | Fixture that drops a `WholeBlood` | `linear_not_consumed` |
| `negative.profile_mix_key_ciphertext` | ML-KEM-768 key with an ML-KEM-512 ciphertext | `type_mismatch` |
| `negative.kem_on_signature_profile` | `pulse.transfuse` with an ML-DSA key | `trait_impl` |
| `negative.seal_on_shrincs_profile` | `clot.seal` with a SHRINCS key | `trait_impl` |
| `negative.keygen_on_shrincs_profile` | `marrow.keygen` with a SHRINCS profile | `trait_impl` |
| `negative.absorb_calls_assay` | Fixture copy of `absorb` that calls `Assay.reject` without declaring it | `service_wiring` |
| `marrow.replay.strict` | Script with wrong purpose, wrong length, too few bytes | `Mismatch`, `Mismatch`, `Exhausted`; output zeroed; script position unchanged |
| `marrow.schedule` | Each facade operation under `Marrow.KatReplay` | Draw log equals the schedule table; `remaining()` is 0 |
| `assay.strict_vs_audit` | Each `Rejection` variant | Same `class` under both layers; `detail` absent under Strict; audit log ordered |
| `observation.no_effect` | Each facade operation under both Assay layers and both Marrow layers with identical scripted randomness | Byte-identical outputs (OB-3) |
| `dialysis.scrub_observed` | Each scrub sink applied to a non-zero cell, observed by the in-package test described in [RFC-0004](../rfcs/RFC-0004-wholeblood-and-dialysis.md#testing-strategy) | All bytes zero after the sink |

### Schemes

| Test | Input | Expected |
|---|---|---|
| `mlkem.kat.*` | ACVP key generation, encapsulation, decapsulation and key-check groups | Byte-equal outputs; key checks return the expected verdict |
| `mlkem.implicit_rejection` | Valid ciphertext with one bit flipped at the first and last byte of each component and at sampled positions | Shared secret equals `J(z ‖ c')`, differs from the valid secret, no failure |
| `mlkem.import_checks` | Wrong lengths; unreduced coefficient; wrong embedded hash | `PublicKeyLength`, `SecretKeyLength`, `CiphertextLength`, `EncapsKeyModulus`, `DecapsKeyHash` |
| `mldsa.kat.*` | ACVP key generation, signing (hedged and deterministic; external and internal interface), verification | Byte-equal keys and signatures; expected verdicts |
| `mldsa.tamper` | Bit flips in each signature component, wrong context, wrong message | `verify` returns `false` |
| `mldsa.context_limit` | Contexts of 0, 255 and 256 bytes | Accepted for 0 and 255; `ContextLength` for 256 |
| `slhdsa.kat.*` | ACVP groups for all 12 sets | Byte-equal keys and signatures; expected verdicts |
| `slhdsa.toy.differential` | Reduced parameter records, random keys and messages | Equal to the Lean model at every trace point |
| `slhdsa.tamper` | Bit flips in randomiser, FORS part and each hypertree layer | `false` |
| `shrincs.vectors` | Committed vectors from the pinned reference, both shapes, boundary depths and counters | Byte-equal keys and signatures on both paths |
| `shrincs.sizes` | Minimum-depth, maximum-depth and stateless signatures | 548, 4,615 and 5,777 bytes |
| `shrincs.path_confusion` | Stateful signature with indicator changed to 255; stateless with indicator below 255; truncated and extended signatures | `false`; a length outside 548 to 5,777 is rejected by `Signature.from_bytes` with `SignatureLength` |
| `shrincs.stateless_engine_crosscheck` | Stateless path computed through `slhdsa.derand` with the SHRINCS record | Equal to the reference output (risk R-7) |
| `shrincs.import_consistency` | Secret key with a modified seed or root, or with its structure changed to another valid one | `SecretKeyInconsistent` |

### State safety

| Test | Input | Expected |
|---|---|---|
| `vein.kit.monotonic` | Model-checked sequences of reserve calls against a layer | VS-1, VS-2 hold on every explored sequence |
| `vein.kit.fail_closed` | Sequences with injected write failure, loss, uncertainty | No `Reserved` after the fault for that key (VS-4, VS-5) |
| `vein.kit.enroll_idempotent` | Repeated `enroll` for one key | `Enrolled` then `Known`; counter unchanged (VS-6) |
| `signer.route.paths` | The routing of `seal_vein` called on raw key bytes under a volatile store: a record used up to its capacity; no record; a lost, an uncertain and an out-of-range record | `Stateful` with counters in order, then `Stateless` with the matching `FallbackReason`; indicator byte and length of each output match its path. Holds over the stand-in engine of M3 and over the real one |
| `signer.fallback.each_reason` | Volatile layer driven to each condition; for `OutOfRange`, a record enrolled by the test with a larger capacity than the key's and moved past the key's leaves with `seek` | Stateless signature with the matching `FallbackReason`; signature verifies |
| `signer.no_reuse.scripted` | Fault scripts generated by the Lean signer model, replayed against the state layer alone (mode `layer`) and through `seal_vein` (mode `seal`) | Set of stateful `(key, counter)` pairs has no duplicate; every answer and path equals the model's |
| `signer.burn_on_fault` | A record with `grind_range` 1, under which `GrindExhausted` occurs on some messages, through the routing of `seal_vein` | Every call either signs at its counter or fails with the fault; the counter of a failed call is never issued again |
| `signer.import_is_stateless` | Key generated under one volatile store, exported with `expose`, imported with `from_bytes` and used under a fresh store | `Stateless { reason: Missing }`; `peek` on the fresh store is `.None` before and after, so neither import nor signing enrols |

`vein.kit.*`, `signer.route.paths` and the replay of `signer.no_reuse.scripted` in mode `layer` run
from M3, when the engine behind `seal_vein` is a stand-in. The other `signer.*` tests and mode
`seal` need keys and signatures and run from M5
([RFC-0013](../rfcs/RFC-0013-veinstate-and-safe-fallback.md#migration--rollout)).

### Wasm, site and benchmarks

| Test | Input | Expected |
|---|---|---|
| `wasm.parity.kat` | Pull-request vector subset through the Node host, for the directories the module's exports cover | Zero failures and counts equal to the lock file, as for the native run |
| `wasm.parity.traces` | Golden and generated traces through `sg_trace_point` and the session exports | Zero mismatches; per-point counts equal the record counts of the inputs |
| `wasm.abi.misuse` | Bad handle, short buffer, unknown or unserved profile id, unknown selector, non-canonical coefficient | Codes -64 to -67; buffers unchanged; no trap |
| `wasm.abi.pointer_trap` | Raw call with overlapping buffers on a throwaway instance; the same request through the host wrapper | The raw call traps and the instance is discarded; the wrapper cannot produce such a call |
| `wasm.entropy.failure` | Host import returning nonzero | Code -18; no output written |
| `playground.protocol` | Each request type of `sanguine.playground/v1` against vectors | Replies match vectors; a tampered ciphertext gives a result, not an error |
| `playground.errors` | One request per error code of the protocol | The code and status of the protocol's error table |
| `playground.smoke` | Headless browser loads the page | No console error and no policy violation; the displayed hash equals the SHA-256 of the module file; one ML-KEM-768 round trip succeeds; every request stays on the origin |
| `bench.schema` | Runner output | Validates against `sanguine.bench/v1` |
| `bench.sizes` | Sizes reported by the runner | Equal to the constants in [03 — Data model](03-data-model.md#profile-sizes) |

## Invariant coverage

| Invariant | Covered by |
|---|---|
| LAY-1 to LAY-4 | Layering gate, zero-unsafe gate, visibility gate |
| MR-1 to MR-5 | `marrow.replay.strict`, `marrow.schedule`, review for MR-5 |
| AS-1 to AS-6 | `assay.strict_vs_audit`, signature gate (AS-3), review of `Rejection` payloads (AS-4), `assay.first_failure` and `assay.accept_is_silent` (AS-5), `assay.audit.bounded` (AS-6) |
| VS-1 to VS-7 | Layer conformance kit; Lean theorems |
| OT-1 to OT-3 | Visibility gate; signature gate |
| NT-1 | No-trap fuzzing; `wasm.abi.misuse` |
| LN-1 to LN-6 | Negative fixtures, including the three that pin the compiler's rejection of a derive on a secret type (`derive_attr`, `invalid_copy`, `trait_impl`); `dialysis.scrub_observed` |
| MK-1, MK-2 | `mlkem.implicit_rejection`; theorem `mlkem_implicit_rejection`; signature gate |
| NTT-CANON | `ntt.canonical` |
| OB-1 to OB-5 | `observation.no_effect`; report determinism test (generate twice, compare bytes); review |
| CT-2 | Division scan gate |
| MEM-1 | `hash.zero_alloc` and the equivalent NTT test |

## Determinism and reproducibility

- Tests use no wall-clock time and no ambient randomness. Every random input derives from a seed
  written in the test or printed in the report.
- The differential job runs fixed seeds, so that a regression is attributable to the change, plus
  fresh seeds (one per pull-request run, four per nightly run), so that coverage grows over time.
  Every fresh seed is printed in the job summary whether or not the run passes.
- A failing case prints a command that reproduces it locally with the same seed and case number.
- Golden traces are regenerated in CI and compared with the committed files; a difference fails
  the job. Changing them requires a `spec-change` pull request.

## Test data

| Data | Stored | Integrity |
|---|---|---|
| ACVP vectors | Fetched into `vectors/cache/` (ignored by git) | `vectors/acvp.lock.json`: URL at pinned commit, size, SHA-256, expected in-scope and skipped counts |
| SHRINCS vectors | Committed under `vectors/shrincs/` | Manifest with generator hash and BIP commit; CI regenerates a subset and compares |
| Golden traces | Committed under `vectors/golden/` | Manifest of SHA-256 per file; CI regenerates and compares |
| Fuzz cases | Generated per run | Seed recorded |

## Slow tests

Hash-based signing is expensive. Tests that sign with SLH-DSA `s` sets, the 256-bit sets, or the
SHRINCS stateless path carry the tag `slow`, and so does any test an RFC marks as slow, such as
the exhaustive rounding tests of ML-DSA.

- Pull requests run every fast test, the exhaustive part of the layer conformance kit in a release
  build, and a fixed subset of slow vectors, listed in the lock file so
  that the subset is itself reviewed and stable.
- The nightly workflow runs everything.
- A release requires a green nightly run on the release commit.

RISK (R-5): the split between pull-request and nightly sets is chosen before any timing exists.
Resolution: the first conformance issue for each scheme records measured times, and the subset is
adjusted in the lock file to meet the budgets in
[08 — Performance budget](08-performance-budget.md#ci-time-budgets).

## Failure policy

- A test that fails intermittently is treated as a defect and gets an issue. It may be quarantined
  only with a linked issue and only if it is not a conformance, differential, gate or proof check.
- Conformance, differential, gate and proof jobs are never retried automatically.
- A known-answer or differential failure blocks merging and deployment. No allowlist of expected
  failures exists.

## Gates per milestone

| Milestone | Tests that must exist and pass |
|---|---|
| `v0.1-M0 Foundations` | Check, lint and test on the skeleton workspace; zero-unsafe, spec-lock and release gates with their self-tests; the workflow pin check; the negative-compile runner with the toolchain canaries and the capability fixtures; Wasm link spike (not a required check) |
| `v0.1-M1 Lean core spec and proofs` | Proof checks and the axiom gate; golden-trace generation determinism and the regeneration diff |
| `v0.1-M2 Hash and lattice core` | Hash and transform tests; known-answer job for hash vectors; differential job required, replaying hash and transform points; Wasm parity for kernels; layering and division gates; scrub witness |
| `v0.1-M3 Effects, linearity, state safety` | Typing, linearity, service and state-safety tests; signer scripts replayed against the state layer; signature and visibility gates |
| `v0.1-M4 FIPS 203/204/205 compliance` | `mlkem.*`, `mldsa.*`, `slhdsa.*`; known-answer job for the three schemes; their trace bindings and randomised differential runs; Lean oracle validation; nightly workflow |
| `v0.1-M5 SHRINCS and differential gate` | `shrincs.*`, `signer.*`; differential job complete: every suite, fresh seeds, every catalogue point bound; checker harness |
| `v0.1-M6 Benchmarks, docs, playground` | Wasm, site and benchmark tests; deployment gate |

The jobs and gates that carry these tests, and the pull request in which each becomes a required
check, are fixed by [RFC-0021](../rfcs/RFC-0021-ci-gates-and-change-isolation.md#migration--rollout).

## What is not tested

- Timing and other side channels.
- Behaviour under hardware or injected faults.
- Durability of state storage: no durable layer exists in 0.1.
- Equivalence of Blood and Lean on all inputs: parity is established on finitely many.
- Browsers other than the one used by the browser tests. The playground uses WebAssembly, module
  Workers, `BigInt`, `crypto.getRandomValues` and `crypto.subtle`, which current browsers
  provide; it tests for them and names the one that is missing
  ([RFC-0020](../rfcs/RFC-0020-site-docs-and-playground.md#failure-modes)).
