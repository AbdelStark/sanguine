# 03 — Data model

sanguine stores nothing on its own. Its data model is the set of typed values the library
exchanges with callers, the byte encodings those values wrap, the parameter records that select an
algorithm instance, the state held by service layers, and the files exchanged between the Lean
package, the harness, the benchmark runners and the site.

## Profiles

A profile is one parameter set of one scheme, named at the type level by
`sanguine.pulse.Profile<A, R, S>`. There are 20 profiles. All use `RhNeg`.

| Scheme marker `S` | `TypeO` (categories 1 and 2) | `TypeA` (category 3) | `TypeAB` (category 5) |
|---|---|---|---|
| `MlKem` | ML-KEM-512 | ML-KEM-768 | ML-KEM-1024 |
| `MlDsa` | ML-DSA-44 | ML-DSA-65 | ML-DSA-87 |
| `SlhSha2S` | SLH-DSA-SHA2-128s | SLH-DSA-SHA2-192s | SLH-DSA-SHA2-256s |
| `SlhSha2F` | SLH-DSA-SHA2-128f | SLH-DSA-SHA2-192f | SLH-DSA-SHA2-256f |
| `SlhShakeS` | SLH-DSA-SHAKE-128s | SLH-DSA-SHAKE-192s | SLH-DSA-SHAKE-256s |
| `SlhShakeF` | SLH-DSA-SHAKE-128f | SLH-DSA-SHAKE-192f | SLH-DSA-SHAKE-256f |
| `Shrincs` | SHRINCS (BIP-363 draft 0.2.0) | none | none |
| `ShrincsPlusRef` | SHRINCS with the shrincspl.us contract reference stateless set (experimental) | none | none |

ML-DSA-44 is NIST category 2; every other `TypeO` profile is category 1.

### Profile identifiers

`ProfileId { code: u32 }` is the run-time name of a profile, used by the Wasm ABI, trace records
and benchmark documents. A code is never reassigned.

| Code | Profile | Code | Profile |
|---|---|---|---|
| `0x0101` | ML-KEM-512 | `0x0305` | SLH-DSA-SHA2-192s |
| `0x0102` | ML-KEM-768 | `0x0306` | SLH-DSA-SHAKE-192s |
| `0x0103` | ML-KEM-1024 | `0x0307` | SLH-DSA-SHA2-192f |
| `0x0201` | ML-DSA-44 | `0x0308` | SLH-DSA-SHAKE-192f |
| `0x0202` | ML-DSA-65 | `0x0309` | SLH-DSA-SHA2-256s |
| `0x0203` | ML-DSA-87 | `0x030A` | SLH-DSA-SHAKE-256s |
| `0x0301` | SLH-DSA-SHA2-128s | `0x030B` | SLH-DSA-SHA2-256f |
| `0x0302` | SLH-DSA-SHAKE-128s | `0x030C` | SLH-DSA-SHAKE-256f |
| `0x0303` | SLH-DSA-SHA2-128f | `0x0401` | SHRINCS |
| `0x0304` | SLH-DSA-SHAKE-128f | `0x04F1` | ShrincsPlusRef (experimental) |

Codes `0x04F0` to `0x04FF` are reserved for experimental SHRINCS-family profiles. The profile name
strings in the table are the values of the `profile` field in trace records and reports.

### Profile sizes

All sizes in bytes. These constants are exact budgets: the benchmark size gate and the tests
`shrincs.sizes` and `plusref.sizes` compare observed sizes with this table.

| Profile | Public key | Secret key | Ciphertext | Signature | Key-generation seed |
|---|---|---|---|---|---|
| ML-KEM-512 | 800 | 1,632 | 768 | — | 64 |
| ML-KEM-768 | 1,184 | 2,400 | 1,088 | — | 64 |
| ML-KEM-1024 | 1,568 | 3,168 | 1,568 | — | 64 |
| ML-DSA-44 | 1,312 | 2,560 | — | 2,420 | 32 |
| ML-DSA-65 | 1,952 | 4,032 | — | 3,309 | 32 |
| ML-DSA-87 | 2,592 | 4,896 | — | 4,627 | 32 |
| SLH-DSA-SHA2-128s, SLH-DSA-SHAKE-128s | 32 | 64 | — | 7,856 | 48 |
| SLH-DSA-SHA2-128f, SLH-DSA-SHAKE-128f | 32 | 64 | — | 17,088 | 48 |
| SLH-DSA-SHA2-192s, SLH-DSA-SHAKE-192s | 48 | 96 | — | 16,224 | 72 |
| SLH-DSA-SHA2-192f, SLH-DSA-SHAKE-192f | 48 | 96 | — | 35,664 | 72 |
| SLH-DSA-SHA2-256s, SLH-DSA-SHAKE-256s | 64 | 128 | — | 29,792 | 96 |
| SLH-DSA-SHA2-256f, SLH-DSA-SHAKE-256f | 64 | 128 | — | 49,856 | 96 |
| SHRINCS | 48 | 82 | — | 548 to 4,615 stateful; 5,777 stateless | 48 |
| ShrincsPlusRef | 48 | 82 | — | 548 to 4,615 stateful; 5,025 stateless | 48 |

The ML-KEM shared secret is 32 bytes for every parameter set. `Sizes.signature_min` and
`Sizes.signature_max` are equal for fixed-size schemes; for SHRINCS they are 548 and 5,777 (5,025
for the experimental profile), and only the lengths described under
[SHRINCS encodings](#shrincs-encodings) are valid inside that range.

## Parameter records

Engines are functions of a parameter record. The Lean models use records with the same fields.
The tables below give the values the standards tabulate; the Blood records also carry values
derived from them (for example `len1` and `len2` of SLH-DSA), which the owning RFC lists. The field
`hp` holds the value FIPS 205 writes `h'`.

### `sanguine.mlkem.Params` (FIPS 203 Table 2)

| Field | 512 | 768 | 1024 |
|---|---|---|---|
| `k` | 2 | 3 | 4 |
| `eta1` | 3 | 2 | 2 |
| `eta2` | 2 | 2 | 2 |
| `du` | 10 | 10 | 11 |
| `dv` | 4 | 4 | 5 |

Fixed for all sets: `n = 256`, `q = 3329`.

### `sanguine.mldsa.Params` (FIPS 204 Table 1)

| Field | 44 | 65 | 87 |
|---|---|---|---|
| `k`, `l` | 4, 4 | 6, 5 | 8, 7 |
| `eta` | 2 | 4 | 2 |
| `tau` | 39 | 49 | 60 |
| `lambda` | 128 | 192 | 256 |
| `gamma1` | 2^17 | 2^19 | 2^19 |
| `gamma2` | (q − 1) / 88 | (q − 1) / 32 | (q − 1) / 32 |
| `beta` | 78 | 196 | 120 |
| `omega` | 80 | 55 | 75 |

Fixed for all sets: `n = 256`, `q = 8380417`, `d = 13`.

### `sanguine.slhdsa.Params` (FIPS 205 Table 2)

| Set | `n` | `h` | `d` | `hp` | `a` | `k` | `lg_w` | `m` |
|---|---|---|---|---|---|---|---|---|
| 128s | 16 | 63 | 7 | 9 | 12 | 14 | 4 | 30 |
| 128f | 16 | 66 | 22 | 3 | 6 | 33 | 4 | 34 |
| 192s | 24 | 63 | 7 | 9 | 14 | 17 | 4 | 39 |
| 192f | 24 | 66 | 22 | 3 | 8 | 33 | 4 | 42 |
| 256s | 32 | 64 | 8 | 8 | 14 | 22 | 4 | 47 |
| 256f | 32 | 68 | 17 | 4 | 9 | 35 | 4 | 49 |

Each set exists in two hash families, selected by `family: Sha2 | Shake`. The record is not
restricted to this table: the engine accepts any consistent record, which is how the two
non-approved sets below are served. The facade exposes only the 12 approved sets as SLH-DSA
profiles.

| Non-approved record | `n` | `h` | `d` | `hp` | `a` | `k` | `lg_w` | `m` | Family | Used by |
|---|---|---|---|---|---|---|---|---|---|---|
| SHRINCS stateless component | 16 | 45 | 5 | 9 | 13 | 10 | 4 | 24 | Sha2 | `Shrincs` |
| Contract reference set | 16 | 40 | 5 | 8 | 16 | 9 | 6 | 23 | Sha2 | `ShrincsPlusRef` |

Derivation of the two signature sizes with `len = len1 + len2` WOTS+ chains and
size `= n * (1 + k * (a + 1) + h + d * len)`: for the SHRINCS record `len = 32 + 3 = 35`, giving
`16 * (1 + 140 + 45 + 175) = 5,776`; for the contract record `len = 22 + 2 = 24`, giving
`16 * (1 + 153 + 40 + 120) = 5,024`. Each SHRINCS stateless signature adds one indicator byte.

### `sanguine.shrincs.Params`

| Field | Baseline value | Meaning |
|---|---|---|
| `stateless` | the SHRINCS stateless record above | Parameter record passed to the SLH-DSA engine |
| `chain_bits` | 4 | WOTS+C Winternitz parameter (`WOTS_C_CHAIN_BITS`) |
| `chain_count` | 32 | WOTS+C chains (`WOTS_C_CHAIN_COUNT`) |
| `constant_sum` | 240 | Required digit sum (`WOTS_C_CONSTANT_SUM`) |
| `tree_height` | 255 | `FXMSS_HEIGHT` |
| `index_bits` | 32 | `FXMSS_INDEX_BITS` |
| `balanced_max_depth` | 32 | `BXMSS_MAX_DEPTH`: largest balanced depth the scheme defines |
| `grind_range` | 2^16 | Size of the WOTS+C grind counter space |

The experimental profile differs only in `stateless`. The fields are private. A record comes from
`baseline()`, from `plus_ref()` or from `Params.checked`, which returns `.None` unless invariant
SH-4 of [RFC-0012](../rfcs/RFC-0012-shrincs-baseline.md#parameters-and-sizes) holds, so a caller
cannot build an invalid record. Tests build two further records with it, one of tree height 6 and
one with `grind_range` 1; no profile exists for either.

Policy constant, not part of the scheme: `sanguine.shrincs.BXMSS_ACCEPTED_DEPTH = 20`. The facade
applies it, in `clot.Structure.balanced` and in the structure check of secret-key import; the
engine functions accept balanced depths up to `balanced_max_depth`. Key generation and secret-key
import therefore reject a balanced depth above 20, because cost grows as `2^depth` and the draft
advises implementations to reject depths they cannot afford. 20 is the largest depth for which the draft
publishes costs. Verification accepts signatures from any valid structure.

## Byte encodings

sanguine defines no encoding of its own for keys, ciphertexts or signatures. Typed values wrap
exactly the standards' byte strings.

### ML-KEM (FIPS 203)

| Object | Layout | Length |
|---|---|---|
| Encapsulation key | `ByteEncode12(t̂) ‖ ρ` | `384k + 32` |
| Decapsulation key | `dk_PKE ‖ ek ‖ H(ek) ‖ z` | `768k + 96` |
| Ciphertext | `c1 ‖ c2` | `32 (du·k + dv)` |
| Shared secret | `K` | 32 |

### ML-DSA (FIPS 204)

| Object | Layout | Length (44, 65, 87) |
|---|---|---|
| Public key | `ρ ‖ t1` | 1,312; 1,952; 2,592 |
| Secret key | `ρ ‖ K ‖ tr ‖ s1 ‖ s2 ‖ t0` | 2,560; 4,032; 4,896 |
| Signature | `c̃ ‖ z ‖ h` with `c̃` of `lambda / 4` bytes | 2,420; 3,309; 4,627 |

### SLH-DSA (FIPS 205)

| Object | Layout | Length |
|---|---|---|
| Public key | `PK.seed ‖ PK.root` | `2n` |
| Secret key | `SK.seed ‖ SK.prf ‖ PK.seed ‖ PK.root` | `4n` |
| Signature | `R ‖ SIG_FORS ‖ SIG_HT` | `n (1 + k(a + 1) + h + d·len)` |

### SHRINCS encodings

From BIP-363 draft 0.2.0.

| Object | Layout | Length |
|---|---|---|
| Key-generation seed | `sk_seed(16) ‖ sk_prf(16) ‖ pk_seed(16)` | 48 |
| Structure | `shape(1) ‖ depth(1)`; shape 0 unbalanced, 1 balanced | 2 |
| Public key | `pk_seed(16) ‖ sl_root(16) ‖ sf_root(16)` | 48 |
| Secret key | `sk_seed(16) ‖ sk_prf(16) ‖ pk_seed(16) ‖ sl_root(16) ‖ structure(2) ‖ sf_root(16)` | 82 |
| Stateless signature | `0xFF ‖ R(16) ‖ SIG_FORS ‖ SIG_HT` | 5,777; 5,025 for `ShrincsPlusRef` |
| Stateful signature | `leaf_height(1) ‖ R(16) ‖ leaf_index(w) ‖ fxmss_signature` | `19 + w + 512 + 16·D` |

For a stateful signature at leaf depth `D = 255 − leaf_height`: `w = ceil(min(D, 32) / 8)` bytes
of leaf index, and the FXMSS signature is `2 + 16·(32 + D)` bytes (a WOTS+C signature followed by
`D` authentication-path nodes). The minimum, `D = 1`, is 548 bytes; the maximum, `D = 255`, is
4,615 bytes. The first byte distinguishes the paths: 255 means stateless; any smaller value is the
leaf height of a stateful signature. A signature whose length does not match the length implied by
its first byte is invalid (`verify` returns `false`).

Leaf selection maps a counter to a leaf:

| Shape | Counter `c` | Leaf `(index, height)` | Leaves |
|---|---|---|---|
| Unbalanced, depth `d` | `c < d` | `(1, 254 − c)` | `d + 1` |
| | `c = d` | `(0, 255 − d)` | |
| Balanced, depth `d` | `c < 2^d` | `(c, 255 − d)` | `2^d` |
| Either | otherwise | none: stateless path | |

In the unbalanced shape the first counters select the shallowest leaves, so early signatures are
the smallest.

## Linear values

Values that must be consumed exactly once ([RFC-0004](../rfcs/RFC-0004-wholeblood-and-dialysis.md)).

| Type | Holds | Created by | Consumed by |
|---|---|---|---|
| `dialysis.WholeBlood` | Seeds, encapsulation messages, signing randomness, derived secret buffers | `zeroed`, `from_bytes` | `dialysis.scrub` |
| `pulse.SecretKey<P>` | The standard's secret-key bytes | `marrow.keygen`, `marrow.keygen_vein`, `SecretKey.from_bytes` | `SecretKey.retire` |
| `pulse.SharedSecret` | 32-byte shared secret | `pulse.transfuse`, `pulse.absorb` | `SharedSecret.retire` |
| Engine workspaces | One private record per `derand` call: secret and masking vectors of ML-KEM and ML-DSA, secret seeds and chain values of SLH-DSA, chain values and tree nodes of the SHRINCS stateful component (`sanguine.shrincs.Workspace`, also created by the private stateful kernel) | Engine code | Engine sinks built on `dialysis.scrub_bytes`, `dialysis.scrub_u16` and `dialysis.scrub_i32` |
| `clot.LeafToken` | One reserved counter for one key | `clot` only, from a `Reserved` answer | Exactly one stateful signature, or a burn |

Non-linear values (`PublicKey<P>`, `Ciphertext<P>`, `Signature<P>`, `Context`, `Structure`,
`Sealed<P>`) hold public data and may be copied and dropped freely.

## Service state

The library has no global state. Stateful layers hold the following.

### `Marrow.KatReplay`

An ordered script of segments `(purpose, bytes)`, a read position, and the draw log
`[Draw { purpose, len, offset }]`. A draw of nonzero length succeeds only if the next segment has
the requested purpose and exactly the requested length; a zero-length draw succeeds with no
effect (rule KR-2 of [RFC-0005](../rfcs/RFC-0005-marrow-entropy-service.md)).

### `Assay.Audit`

The first `AUDIT_CAPACITY` (1,024) `Rejection` values since the last drain, in order, and a count
of every rejection since the last drain, retained or not (AS-6). `drain` returns the retained
values and resets both.

### `VeinState` record

A layer keeps one record per `KeyId`.

| Field | Type | Meaning |
|---|---|---|
| `next` | `u64` | The next counter to issue. Never decreases |
| `capacity` | `u64` | Number of leaves, fixed at enrolment |
| `status` | `Active`, `Uncertain` or `Exhausted`; in `VeinState.Volatile` also `Lost` | Degradation flag. `Lost` is the tombstone that the test operation `lose` leaves |

```mermaid
stateDiagram-v2
  [*] --> Absent
  Absent --> Active: enroll (Enrolled)
  Absent --> Absent: enroll (Refused), reserve (Missing)
  Active --> Active: reserve with counters remaining (Reserved), enroll (Known), seek below the capacity
  Active --> Exhausted: reserve of the last counter (Reserved), exhaust, seek to the capacity or beyond
  Active --> Uncertain: write failure, detected rollback, mark_uncertain
  Active --> Lost: lose
  Uncertain --> Uncertain: reserve (Uncertain), enroll (Known)
  Exhausted --> Exhausted: reserve (Exhausted), enroll (Known)
  Lost --> Lost: reserve (Missing), enroll (Known)
```

In prose: a key has no record until key generation enrols it. `enroll` creates the record only
when none exists and answers `Enrolled`. For a key that has a record, in any status, it answers
`Known` and changes nothing. When no record can be created it answers `Refused` and the key stays
without one. While `Active`, each `reserve` durably increments `next` and then returns the previous
value. Reserving the last counter writes the exhausted state before returning, so exhaustion is
recorded before the last counter is used. A write that cannot be confirmed, or any evidence that
the record is not the latest, moves the record to `Uncertain`, from which no reservation is ever
granted again. A key without a record yields `Missing`.

`VeinState.Volatile` implements this model in memory, and its control service triggers the
transitions labelled `lose`, `mark_uncertain`, `exhaust` and `seek`. `lose` leaves a tombstone: a
`Lost` record answers `Missing` to `reserve`, as a key without a record does, and `Known` to
`enroll`, so that a key generated again from the same seed in the same store cannot start again at
counter 0 (decision SM-1 of
[RFC-0015](../rfcs/RFC-0015-lean-spec-architecture-and-proofs.md#signer-model-and-state-theorems)).
The diagram shows the three fault operations from `Active` only. They act on any existing record
and move it to the status they name, so a record may pass between `Uncertain`, `Exhausted` and
`Lost`. `seek` moves the counter of an `Active` record forward, never back, and exhausts the record
when the target is the capacity or beyond. A degraded record never returns to `Active`: no
operation of either service has that transition. `VeinState.Absent` has no records and answers
`Refused` and `Missing`.

## Artefact schemas

Files exchanged between components. Each carries its schema identifier; the owning RFC holds the
full field list and JSON Schema.

| Schema | File form | Written by | Read by | Owner |
|---|---|---|---|---|
| `sanguine.trace/v1` | NDJSON, one record per line | `sanguine-spec gen`, `sanguine-spec golden`; `vectors/shrincs/generate.py` for the SHRINCS vector files | `sanguine-harness check` and `kat`, `sanguine-spec kat` and `cost`, Wasm host | [RFC-0016](../rfcs/RFC-0016-traces-and-differential-conformance.md) |
| `sanguine.vectors/v1` | JSON manifest | Vector tooling; `sanguine-spec golden` | Harness, CI | [RFC-0017](../rfcs/RFC-0017-kat-harness-and-vector-provenance.md), [RFC-0016](../rfcs/RFC-0016-traces-and-differential-conformance.md), [RFC-0012](../rfcs/RFC-0012-shrincs-baseline.md) |
| `sanguine.kat-report/v1` | JSON | `sanguine-harness kat`, `sanguine-spec kat`, Wasm host | CI summary | [RFC-0017](../rfcs/RFC-0017-kat-harness-and-vector-provenance.md) |
| `sanguine.diff-report/v1` | JSON | `sanguine-harness check`, `tools/wasm-host/check.mjs` | CI summary | [RFC-0016](../rfcs/RFC-0016-traces-and-differential-conformance.md) |
| `sanguine.golf-input/v1` | NDJSON | `sanguine-spec cost` | `sanguine-harness golf` | [RFC-0014](../rfcs/RFC-0014-shrincsplus-profile-slot-and-checker.md) |
| `sanguine.golf-report/v1` | JSON | `sanguine-harness golf` | CI summary | [RFC-0014](../rfcs/RFC-0014-shrincsplus-profile-slot-and-checker.md) |
| `sanguine.bench/v1` | JSON | Benchmark runners | CI summary, site | [RFC-0019](../rfcs/RFC-0019-benchmark-harness-and-schema.md) |
| `sanguine.versus/v1` | JSON | `bench/versus/run.mjs` | `RESULTS.md`, site | [RFC-0023](../rfcs/RFC-0023-comparison-with-other-implementations.md) |
| `sanguine.playground/v1` | Structured-clone messages | Page and Worker | Worker and page | [RFC-0020](../rfcs/RFC-0020-site-docs-and-playground.md) |

### Trace record

```json
{"v":1,"suite":"mlkem","case":17,"point":"ntt.3329.forward","profile":"ML-KEM-768","in":{"f":"<hex>"},"out":{"f_hat":"<hex>"}}
```

| Field | Type | Meaning |
|---|---|---|
| `v` | integer | Format version, 1 |
| `suite` | string | Generator suite: `hash`, `ntt`, `mlkem`, `mldsa`, `slhdsa`, `shrincs`, `signer` |
| `case` | integer | Case number within the suite and seed |
| `point` | string | Trace point identifier from the catalogue |
| `profile` | string, optional | Profile name, or the name of a test-only parameter record (`TOY-*`), for profile-dependent points |
| `in`, `out` | objects of hex strings and integers, and of tokens at the points `marrow.draws` and `shrincs.signer.step` | Inputs and expected outputs of the named pure function |
| `expect` | string, optional | For negative cases: the expected `Rejection` variant or `false` |
| `seed` | hex string, optional | Present on the first record of a generated case |

Byte strings are lower-case hexadecimal without prefix. Records are deterministic: field order is
fixed and no timestamp appears (OB-4).

### Vector lock entry

`vectors/acvp.lock.json` lists, per fetched file: repository path, URL at the pinned commit, byte
size and SHA-256; and, per directory and parameter set, the expected counts of in-scope and
skipped-by-scope test cases. The known-answer gate requires observed counts to equal the
recorded ones.

### Benchmark document

One document per target and run. Top level: `schema`, `target` (`native` or `wasm32`), `plan`,
`repeats`, `runner` metadata, `module` (Wasm only: byte size, gzipped size and SHA-256), and `cases`. Each
case: identifier, profile, class, warmup and iteration counts, operations per second, median and
p95 latency in nanoseconds, median and interquartile range across repeats, memory figures (native:
heap bytes allocated per operation and peak resident set size; Wasm: linear-memory bytes), stack
peak or `null` with a reason, and byte sizes.

## Invariant index

| Id | Statement | Defined in |
|---|---|---|
| LAY-1 to LAY-4 | Tier dependencies, capability-free lower tiers, no `std.crypto` in library code, private one-time kernels | [01](01-architecture.md#library-layering) |
| MEM-1 to MEM-5 | Allocation and memory rules | [01](01-architecture.md#memory-model) |
| MR-1 | A draw fills all of its buffer or fails leaving it zero and consuming nothing | [RFC-0005](../rfcs/RFC-0005-marrow-entropy-service.md) |
| MR-2 | No draw outside the schedule | same |
| MR-3 | Replay fails on any purpose or length difference | same |
| MR-4 | Drawn bytes live in linear storage and are scrubbed on every path | same |
| MR-5 | The live layer never records bytes | same |
| AS-1 | `reject` returns a value and the call site always fails with it | [RFC-0006](../rfcs/RFC-0006-assay-rejection-service.md) |
| AS-2 | Only validation of public input calls `Assay` | same |
| AS-3 | `pulse.absorb` and `clot.verify` have no `needs` clause | same |
| AS-4 | Rejection payloads carry no secret-derived data | same |
| AS-5 | A constructor reports the first failed check of the catalogue; a failed construction calls `reject` exactly once and a successful one never | same |
| AS-6 | The audit log retains the first `AUDIT_CAPACITY` rejections since the last drain and counts all of them | same |
| VS-1 | Counters issued for a key strictly increase | [RFC-0013](../rfcs/RFC-0013-veinstate-and-safe-fallback.md) |
| VS-2 | No counter is issued twice | same |
| VS-3 | The advance is durable before `Reserved` is returned | same |
| VS-4 | Any doubt yields `Missing` or `Uncertain` | same |
| VS-5 | After `Uncertain` or `Exhausted` has been answered for a key, no reservation is granted for it again | same |
| VS-6 | `enroll` never resets a record | same |
| VS-7 | One writer per key | same |
| OT-1 to OT-3 | One-time material is produced only through state-governed or digest-derived positions | [06](06-security.md#one-time-material) |
| LN-1 to LN-6 | Linear secret lifecycle | [06](06-security.md#secret-lifecycle), [04](04-error-model.md#cleanup-on-failure) |
| CT-1 to CT-5 | Source-level side-channel rules | [06](06-security.md#side-channels) |
| NT-1 to NT-4 | Trap policy | [04](04-error-model.md#traps) |
| MK-1 | Decapsulation mismatch yields the implicit-rejection secret without branching on the comparison | [RFC-0009](../rfcs/RFC-0009-ml-kem.md) |
| MK-2 | The only failure of `absorb` is independent of the ciphertext | same |
| MK-3 to MK-8 | Totality of decapsulation, erasure of working values, source-level timing rules, polynomial and vector representation | same |
| NTT-CANON | Kernel inputs and outputs are canonical residues in `[0, q)` | [RFC-0008](../rfcs/RFC-0008-ring-arithmetic-and-ntt.md) |
| OB-1 to OB-5 | Observability rules | [05](05-observability.md#invariants) |
| EM-1 to EM-6 | Error-model principles | [04](04-error-model.md#principles) |
| ST-1 to ST-3 | Recursion and stack rules | [08](08-performance-budget.md#recursion-and-stack) |
| UI-1 to UI-3 | Playground responsiveness rules | [08](08-performance-budget.md#playground-responsiveness) |
| SP-1 to SP-7 | Claimed security properties | [06](06-security.md#claimed) |

### Identifiers defined in RFCs

The table above indexes the invariants this specification states or summarises. Each RFC also names
rules of its own. A prefix belongs to exactly one document, so an identifier resolves without
context; the owning RFC holds the statement and says how the rule is enforced.

| Identifiers | Subject | Defined in |
|---|---|---|
| TC-1 to TC-6 | Toolchain pins: exact version, verified archive, locked packages, tested diagnostics | [RFC-0001](../rfcs/RFC-0001-toolchain-and-language-mapping.md) |
| SR-1 to SR-6 | Source rules that follow from the language | [RFC-0001](../rfcs/RFC-0001-toolchain-and-language-mapping.md) |
| ZU-1 to ZU-8 | Zero-unsafe rules over sources and manifests | [RFC-0002](../rfcs/RFC-0002-workspace-layout-and-zero-unsafe-policy.md) |
| CAP-1 to CAP-4 | Capability sets of the packages | [RFC-0002](../rfcs/RFC-0002-workspace-layout-and-zero-unsafe-policy.md) |
| BR-1 to BR-3 | Namespace home rule and bridge blocks | [RFC-0002](../rfcs/RFC-0002-workspace-layout-and-zero-unsafe-policy.md) |
| NEG-1 to NEG-4 | Negative compile fixtures | [RFC-0002](../rfcs/RFC-0002-workspace-layout-and-zero-unsafe-policy.md) |
| PD-1 to PD-6 | Profile dispatch: profile set, trait implementations, typed values | [RFC-0003](../rfcs/RFC-0003-profile-dispatch.md) |
| WB-1 to WB-4 | The `WholeBlood` container | [RFC-0004](../rfcs/RFC-0004-wholeblood-and-dialysis.md) |
| KR-1 to KR-6 | Rules of the replay layer `Marrow.KatReplay` | [RFC-0005](../rfcs/RFC-0005-marrow-entropy-service.md) |
| DP-1 to DP-2 | Call-site patterns for drawing into linear storage | [RFC-0005](../rfcs/RFC-0005-marrow-entropy-service.md) |
| GA-1 to GA-5 | Gate rules that keep rejection out of decapsulation and verification | [RFC-0006](../rfcs/RFC-0006-assay-rejection-service.md) |
| HS-1 to HS-8 | Hash functions: byte exactness and erasure of states that saw secrets | [RFC-0007](../rfcs/RFC-0007-hash-and-xof-primitives.md) |
| RA-1 to RA-7 | Ring arithmetic: window form, canonical residues, division-free reduction | [RFC-0008](../rfcs/RFC-0008-ring-arithmetic-and-ntt.md) |
| DER-1 | Preconditions of the derandomised conformance surface | [RFC-0009](../rfcs/RFC-0009-ml-kem.md) |
| KEM-D1 to KEM-D8 | Decisions locked for ML-KEM | [RFC-0009](../rfcs/RFC-0009-ml-kem.md) |
| MD-1 to MD-7 | ML-DSA: representation, signing loop, verification | [RFC-0010](../rfcs/RFC-0010-ml-dsa.md) |
| DSA-D1 to DSA-D7 | Decisions locked for ML-DSA | [RFC-0010](../rfcs/RFC-0010-ml-dsa.md) |
| SLH-1 to SLH-10 | SLH-DSA: parameter records, positions, totality, memory | [RFC-0011](../rfcs/RFC-0011-slh-dsa.md) |
| SLH-D1 to SLH-D8 | Decisions locked for SLH-DSA | [RFC-0011](../rfcs/RFC-0011-slh-dsa.md) |
| SH-1 to SH-15 | SHRINCS engine: authority of the pin, parameters, hashing, keys, signing, verification | [RFC-0012](../rfcs/RFC-0012-shrincs-baseline.md) |
| GEN-1 to GEN-5 | Generation of SHRINCS vectors from the pinned reference (GEN-5, the constant overlay, takes its values for the slot occupant from RFC-0014) | [RFC-0012](../rfcs/RFC-0012-shrincs-baseline.md) |
| EN-1 to EN-3 | Enrolment of a key in the state service | [RFC-0013](../rfcs/RFC-0013-veinstate-and-safe-fallback.md) |
| SG-1 to SG-6 | Signer: reserve first, one token one use, total fallback | [RFC-0013](../rfcs/RFC-0013-veinstate-and-safe-fallback.md) |
| CO-1 | Co-location of the stateful signing kernel with `seal_vein` | [RFC-0013](../rfcs/RFC-0013-veinstate-and-safe-fallback.md) |
| XP-1 to XP-7 | Isolation of an experimental profile from the baseline | [RFC-0014](../rfcs/RFC-0014-shrincsplus-profile-slot-and-checker.md) |
| AD-1 to AD-7 | Admission checklist for the profile slot | [RFC-0014](../rfcs/RFC-0014-shrincsplus-profile-slot-and-checker.md) |
| CM-1 to CM-4 | Convention for counting SHA-256 compressions | [RFC-0014](../rfcs/RFC-0014-shrincsplus-profile-slot-and-checker.md) |
| GF-1 to GF-5 | Checks of `sanguine-harness golf` | [RFC-0014](../rfcs/RFC-0014-shrincsplus-profile-slot-and-checker.md) |
| LP-1 to LP-4 | Lean package: no dependencies, layout, totality | [RFC-0015](../rfcs/RFC-0015-lean-spec-architecture-and-proofs.md) |
| LM-1 to LM-2 | Lean models: total definitions, constants exported to the golden file | [RFC-0015](../rfcs/RFC-0015-lean-spec-architecture-and-proofs.md) |
| AX-1 to AX-2 | Axioms a required theorem may use; constructs banned from the Lean sources | [RFC-0015](../rfcs/RFC-0015-lean-spec-architecture-and-proofs.md) |
| DT-1 | Determinism of the `sanguine-spec` program | [RFC-0015](../rfcs/RFC-0015-lean-spec-architecture-and-proofs.md) |
| OV-1 to OV-3 | Validation of the Lean models against official vectors | [RFC-0015](../rfcs/RFC-0015-lean-spec-architecture-and-proofs.md) |
| SM-1 | Signer state machine of the Lean model | [RFC-0015](../rfcs/RFC-0015-lean-spec-architecture-and-proofs.md) |
| TR-1 to TR-7 | Trace record format | [RFC-0016](../rfcs/RFC-0016-traces-and-differential-conformance.md) |
| TP-1 to TP-2 | Trace point catalogue | [RFC-0016](../rfcs/RFC-0016-traces-and-differential-conformance.md) |
| PC-1 | Stability of published trace point identifiers | [RFC-0016](../rfcs/RFC-0016-traces-and-differential-conformance.md) |
| CV-1 to CV-2 | Coverage of catalogue points by committed and generated records | [RFC-0016](../rfcs/RFC-0016-traces-and-differential-conformance.md) |
| TD-1 to TD-3 | Deterministic generation of traces | [RFC-0016](../rfcs/RFC-0016-traces-and-differential-conformance.md) |
| CK-1 to CK-6 | Contract of the differential harness | [RFC-0016](../rfcs/RFC-0016-traces-and-differential-conformance.md) |
| VP-1 to VP-4 | Vector provenance and verification | [RFC-0017](../rfcs/RFC-0017-kat-harness-and-vector-provenance.md) |
| KS-1 to KS-8 | Scope classification of official vector groups | [RFC-0017](../rfcs/RFC-0017-kat-harness-and-vector-provenance.md) |
| KAT-1 to KAT-7 | Replay rules of the known-answer runner | [RFC-0017](../rfcs/RFC-0017-kat-harness-and-vector-provenance.md) |
| KG-1 to KG-3 | Pass conditions of the known-answer report | [RFC-0017](../rfcs/RFC-0017-kat-harness-and-vector-provenance.md) |
| WA-1 to WA-8 | Wasm module: surface, sessions, status codes, memory | [RFC-0018](../rfcs/RFC-0018-wasm-abi-and-build.md) |
| H-1 to H-7 | Obligations of a host that calls the module | [RFC-0018](../rfcs/RFC-0018-wasm-abi-and-build.md) |
| BN-1 to BN-6 | Benchmark runner: fixed counts, isolation, reporting | [RFC-0019](../rfcs/RFC-0019-benchmark-harness-and-schema.md) |
| BL-1 to BL-4 | Benchmark baselines and comparison | [RFC-0019](../rfcs/RFC-0019-benchmark-harness-and-schema.md) |
| SITE-1 to SITE-6 | Site: provenance, no third parties, determinism, banner | [RFC-0020](../rfcs/RFC-0020-site-docs-and-playground.md) |
| CI-1 to CI-7 | Pipeline invariants | [RFC-0021](../rfcs/RFC-0021-ci-gates-and-change-isolation.md) |
| SUP-1 to SUP-7 | Supply-chain rules of the pipeline | [RFC-0021](../rfcs/RFC-0021-ci-gates-and-change-isolation.md) |
| SL-1 to SL-5 | Change isolation between specification and optimisation | [RFC-0021](../rfcs/RFC-0021-ci-gates-and-change-isolation.md) |
| REL-1 to REL-3 | Release: one version, stable bytes, recorded pins | [RFC-0022](../rfcs/RFC-0022-versioning-licensing-and-release-policy.md) |
| A1 to A14 | PRD assumptions about the language that do not hold, each with its consequence | [RFC-0001](../rfcs/RFC-0001-toolchain-and-language-mapping.md) |
| L1 to L9 | Stated limits of what the secret container guarantees | [RFC-0004](../rfcs/RFC-0004-wholeblood-and-dialysis.md) |
| P1 to P4 | Cleanup patterns for secret storage | [RFC-0004](../rfcs/RFC-0004-wholeblood-and-dialysis.md) |
