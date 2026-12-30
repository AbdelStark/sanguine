# 00 — Overview

This section states what sanguine is, what version 0.1 delivers, how the specification relates to
`PRD.md`, and how success is measured. Every later section and every RFC refines something stated
here.

## Purpose

sanguine is a clean-room reference library for post-quantum cryptography, written in Blood with no
unsafe code and no foreign bindings, paired with a Lean 4 package that serves as executable
specification, proof carrier and test oracle. It covers ML-KEM (FIPS 203), ML-DSA (FIPS 204),
SLH-DSA (FIPS 205) and SHRINCS (draft BIP-363).

Version 0.1 is a specification-compliance and teaching artefact. It is not a production
cryptographic library. The reasons are stated in [06 — Security](06-security.md#non-production-status)
and must appear in the README, the site and the playground.

## Problem statement

Post-quantum implementations fail in recurring ways (`PRD.md` section 1):

1. **One-time state reuse.** Stateful hash-based signatures are broken by signing twice with the
   same one-time key. Counter handling is usually ad hoc host code outside the library.
2. **Profile confusion.** Keys, ciphertexts and signatures of different algorithms or security
   levels are plain byte strings; nothing stops a caller from mixing them.
3. **Secret residue.** Seeds and intermediate secrets survive on error paths because cleanup is
   manual.
4. **Untestable plumbing.** Randomness and state arrive through globals, so deterministic
   known-answer testing requires a second, patched code path.
5. **Silent drift under optimisation.** A faster transform that is wrong on an edge case passes
   end-to-end tests that do not exercise the edge.

sanguine addresses each with a language mechanism or a mechanical gate, not with convention:

| Failure | Mechanism | Where specified |
|---|---|---|
| State reuse | `VeinState` service with fail-closed reservations, linear leaf tokens, automatic stateless fallback, and a Lean transition-system proof | [RFC-0013](../rfcs/RFC-0013-veinstate-and-safe-fallback.md) |
| Profile confusion | Phantom-typed keys, ciphertexts and signatures over `Profile<A, R, S>`; trait-bounded entry points | [RFC-0003](../rfcs/RFC-0003-profile-dispatch.md) |
| Secret residue | Linear `WholeBlood` values that must be consumed; `dialysis` scrub sinks | [RFC-0004](../rfcs/RFC-0004-wholeblood-and-dialysis.md) |
| Untestable plumbing | `Marrow` service with a live layer and a strict replay layer; the same library code runs under both | [RFC-0005](../rfcs/RFC-0005-marrow-entropy-service.md) |
| Silent drift | Lean reference, golden traces, replay-by-point differential checks and a change-isolation gate | [RFC-0016](../rfcs/RFC-0016-traces-and-differential-conformance.md) |

## Users and use cases

| User | Use | What they need from sanguine |
|---|---|---|
| Library reader | Study how each FIPS algorithm maps to code and to a formal model | Readable engines that follow the standards' algorithm numbering; a Lean model with the same structure |
| Protocol prototyper | Call key generation, encapsulation, signing and verification from Blood on native or Wasm | A small typed API with explicit capabilities; deterministic test layers |
| SHRINCS implementer | Compare an implementation against a second independent one; study state handling | Vectors with provenance, a state service contract with a conformance kit, a machine-checked state model |
| Contributor optimising a kernel | Make a transform faster without changing behaviour | Trace parity gates that localise a divergence to a kernel and input |
| Site visitor | Run the real algorithms in a browser and inspect behaviour | A playground executing the compiled module, with entropy, rejection and state controls |

Not a target user in 0.1: anyone protecting real assets or real traffic.

## Scope

### In scope for v0.1.0

Taken from `PRD.md` section 2, with identifiers used in the rest of the corpus.

| Id | Deliverable | Specified in |
|---|---|---|
| S-1 | ML-KEM-512, -768, -1024: key generation, encapsulation, decapsulation | [RFC-0009](../rfcs/RFC-0009-ml-kem.md) |
| S-2 | ML-DSA-44, -65, -87: key generation, hedged and deterministic signing, verification, contexts up to 255 bytes | [RFC-0010](../rfcs/RFC-0010-ml-dsa.md) |
| S-3 | SLH-DSA, all 12 approved parameter sets: key generation, hedged and deterministic signing, verification | [RFC-0011](../rfcs/RFC-0011-slh-dsa.md) |
| S-4 | SHRINCS per draft BIP-363 version 0.2.0: key generation, stateful and stateless signing, verification | [RFC-0012](../rfcs/RFC-0012-shrincs-baseline.md) |
| S-5 | Profile slot for shrincspl.us parameter sets, with one experimental occupant and a checker harness | [RFC-0014](../rfcs/RFC-0014-shrincsplus-profile-slot-and-checker.md) |
| S-6 | SHA-256, SHA-512, SHA3-256, SHA3-512, SHAKE128, SHAKE256, HMAC-SHA-256, HMAC-SHA-512, MGF1 | [RFC-0007](../rfcs/RFC-0007-hash-and-xof-primitives.md) |
| S-7 | Ring arithmetic and NTT for q = 3329 and q = 8380417 | [RFC-0008](../rfcs/RFC-0008-ring-arithmetic-and-ntt.md) |
| S-8 | `Marrow`, `VeinState` and `Assay` services with their layers | [RFC-0005](../rfcs/RFC-0005-marrow-entropy-service.md), [RFC-0013](../rfcs/RFC-0013-veinstate-and-safe-fallback.md), [RFC-0006](../rfcs/RFC-0006-assay-rejection-service.md) |
| S-9 | Linear secret lifecycle: `WholeBlood`, `dialysis` | [RFC-0004](../rfcs/RFC-0004-wholeblood-and-dialysis.md) |
| S-10 | Lean 4 package `spec/`: executable models, required theorems, trace generator | [RFC-0015](../rfcs/RFC-0015-lean-spec-architecture-and-proofs.md) |
| S-11 | Conformance harness: known-answer tests, trace replay, differential fuzzing, checker | [RFC-0016](../rfcs/RFC-0016-traces-and-differential-conformance.md), [RFC-0017](../rfcs/RFC-0017-kat-harness-and-vector-provenance.md) |
| S-12 | `sanguine.wasm` for `wasm32-unknown-unknown` | [RFC-0018](../rfcs/RFC-0018-wasm-abi-and-build.md) |
| S-13 | Benchmark harness and result schema | [RFC-0019](../rfcs/RFC-0019-benchmark-harness-and-schema.md) |
| S-14 | Static site: landing page, developer documentation, playground | [RFC-0020](../rfcs/RFC-0020-site-docs-and-playground.md) |
| S-15 | Continuous integration gates and deployment | [RFC-0021](../rfcs/RFC-0021-ci-gates-and-change-isolation.md) |

### Out of scope for v0.1.0

No issue is filed for these. Each is a candidate for a later RFC.

| Item | Source |
|---|---|
| Automated translation or extraction from Blood to Lean | `PRD.md` section 2 |
| In-browser compilation of user-edited Blood | `PRD.md` section 2 |
| Hybrid combiners (`RhPos`) | `PRD.md` section 2, deferred to v0.2 |
| Pre-hash signature modes (HashML-DSA, HashSLH-DSA) and ML-DSA external-mu signing | `PRD.md` section 2; external-mu is excluded with them because it is an alternative message-binding interface |
| Wire formats, Bitcoin script or witness serialisation, TLS integration | `PRD.md` section 2 |
| Formal or hardware side-channel verification | `PRD.md` section 2 |
| Durable `VeinState` layers (file, database, hardware counter) | Derived: see OQ-7 |
| SHRINCS custom FXMSS shapes and keys with a disabled component | Derived: optional parts of BIP-363 not needed by any PRD requirement |
| ACVP revision directories with seed-format private keys (`-tr1`) | Derived: see OQ-3 |
| Multi-threaded use of one secret key | Derived: BIP-363 forbids concurrent stateful signing; the Wasm target is single-threaded |

## Non-goals

- Competing on speed with optimised native libraries. Performance is measured and published, not
  optimised beyond what clarity allows ([08 — Performance budget](08-performance-budget.md)).
- Proving the Blood code correct. Lean proves properties of the Lean model; Blood is tied to the
  model by testing ([07 — Testing strategy](07-testing-strategy.md#conformance-argument)).
- Claiming constant-time execution. The code avoids known secret-dependent control flow at source
  level and says plainly that no machine-level guarantee exists.
- Providing a stable 1.0 interface. The facade is small and versioned, but 0.y releases may break it
  under the policy in [09 — Release and versioning](09-release-and-versioning.md).

## Reconciliation with the PRD

The PRD was written against an assumed Blood surface. The corpus targets the toolchain that
exists, Blood 0.0.27, and resolves internal tensions in the PRD. Each row is a decision; the RFC
named in the last column locks it.

| Id | PRD statement | Specification | Reason | Locked in |
|---|---|---|---|---|
| DEV-1 | Effect rows `/ {Marrow}`, handlers, `MarrowLive`, `StrictAssay` | Services with `needs { Marrow }` clauses; layers `Marrow.Live`, `Marrow.KatReplay`, `Assay.Strict`, `Assay.Audit`; `/ pure` is the absence of a `needs` clause | Blood 0.0.27 models capabilities as services and layers; names follow its convention `Service.Impl` | [RFC-0001](../rfcs/RFC-0001-toolchain-and-language-mapping.md) |
| DEV-2 | "Multiple dispatch" on (ABO, Rh, Scheme) | Trait-bounded static dispatch over a zero-sized `Profile<A, R, S>` tag | The language has no multiple dispatch and no overloading; the compile-time guarantee the PRD asks for (FR4) is kept | [RFC-0003](../rfcs/RFC-0003-profile-dispatch.md) |
| DEV-3 | One `clot.seal` for all schemes, which also performs SHRINCS fallback (FR3, FR4) | Three entry points distinguished by capability row: `clot.seal` (needs `Marrow`), `clot.seal_deterministic` (no capability), `clot.seal_vein` (needs `Marrow` and `VeinState`) | FR1 requires each function to declare its exact effects; one generic function has one row. A SHRINCS key cannot be passed to `clot.seal`, so the state-governed path is the only one | [RFC-0003](../rfcs/RFC-0003-profile-dispatch.md), [RFC-0013](../rfcs/RFC-0013-veinstate-and-safe-fallback.md) |
| DEV-4 | SHRINCS stateful signatures "up to 4,619 B" | Maximum 4,615 bytes | The pinned draft (BIP-363 version 0.2.0) encodes the leaf index in at most 4 bytes, which gives 4,615. The PRD's figure is four bytes larger, as an 8-byte index would give; the pinned text does not mention such an encoding, so that explanation is an inference. Sizes are derived constants checked against the reference | [RFC-0012](../rfcs/RFC-0012-shrincs-baseline.md) |
| DEV-5 | Hash list: SHA-256, SHA-512, SHA3-256, SHA3-512, SHAKE128, SHAKE256 | Adds HMAC-SHA-256, HMAC-SHA-512 and MGF1 | Required by FIPS 205 section 11.2 and by BIP-363; without them S-3 and S-4 cannot be implemented | [RFC-0007](../rfcs/RFC-0007-hash-and-xof-primitives.md) |
| DEV-6 | Milestones M1 to M6 | Adds M0 Foundations before M1 | Licence, workspace, pins and CI skeleton are prerequisites of every milestone | [RFC-0002](../rfcs/RFC-0002-workspace-layout-and-zero-unsafe-policy.md), [RFC-0021](../rfcs/RFC-0021-ci-gates-and-change-isolation.md) |
| DEV-7 | "100% pass rate on official KAT vectors" | 100 percent of in-scope ACVP test groups; pre-hash, external-mu and large-data groups, and cases whose bit length is not a multiple of 8, are counted and reported as skipped by scope | The PRD itself defers pre-hash modes; a silent skip would misreport coverage | [RFC-0017](../rfcs/RFC-0017-kat-harness-and-vector-provenance.md) |
| DEV-8 | Benchmarks use "fixed warmup and iteration counts" | A runner owned by this repository; `blood bench` is not used for published numbers | `blood bench` calibrates iteration counts by time | [RFC-0019](../rfcs/RFC-0019-benchmark-harness-and-schema.md) |
| DEV-9 | "Zero-unsafe build ... without `std.Unsafe` or external C FFI bindings" and a Wasm module with exports and a host entropy import | The library package has no `ffi` manifest key. One separate package, `sanguine.wasm`, declares the export and import symbols; it links no C code and never holds `std.Unsafe` | Blood requires an `ffi` allowlist for any exported or imported symbol; isolating it keeps FR6 true for the library | [RFC-0002](../rfcs/RFC-0002-workspace-layout-and-zero-unsafe-policy.md), [RFC-0018](../rfcs/RFC-0018-wasm-abi-and-build.md) |
| DEV-10 | `marrow.keygen` for every scheme | `marrow.keygen` for ML-KEM, ML-DSA and SLH-DSA; `marrow.keygen_vein` for SHRINCS, which also needs `VeinState` and a tree structure | SHRINCS key generation must enrol state exactly once and takes a structure argument | [RFC-0013](../rfcs/RFC-0013-veinstate-and-safe-fallback.md) |
| DEV-11 | "Pluggable profile slot for verified compact parameter/construction sets from shrincspl.us" | A slot interface with admission criteria and one experimental occupant: the challenge contract's reference parameter set | The challenge's accepted entries are arbitrary constructions and change over time; the contract's reference point is the only pinned, parameter-level artefact. See OQ-4 | [RFC-0014](../rfcs/RFC-0014-shrincsplus-profile-slot-and-checker.md) |
| DEV-12 | ABO tiers named for ML-KEM only | TypeO = NIST categories 1 and 2, TypeA = category 3, TypeAB = category 5, applied to every scheme | ML-DSA-44 is category 2; a tier keeps the mapping total | [RFC-0003](../rfcs/RFC-0003-profile-dispatch.md) |
| DEV-13 | Module `assay` contains the service and the test runners | `sanguine.assay` holds the service and layers; the runners live in a separate package `sanguine.assay.harness` | Runners need file and console capabilities; the library package has none | [RFC-0002](../rfcs/RFC-0002-workspace-layout-and-zero-unsafe-policy.md) |
| DEV-14 | Traces are emitted "inside inner transforms" | Lean emits every trace record; Blood is checked by replaying each record through the matching pure kernel | Emitting from Blood would add a capability to functions FR1 requires to be capability-free | [RFC-0016](../rfcs/RFC-0016-traces-and-differential-conformance.md) |

## Requirements traceability

| PRD requirement | Specification | Verified by |
|---|---|---|
| FR1 Effect purity | [02 — Public API](02-public-api.md#capability-rows), [RFC-0001](../rfcs/RFC-0001-toolchain-and-language-mapping.md) | Signature gate comparing `blood map --sig` output with the table in section 02; library manifest with `caps: []` |
| FR2 Linear secrets | [03 — Data model](03-data-model.md#linear-values), [RFC-0004](../rfcs/RFC-0004-wholeblood-and-dialysis.md) | Negative compile fixtures expecting `linear_not_consumed`; wipe-observation tests |
| FR3 Safe SHRINCS fallback | [RFC-0013](../rfcs/RFC-0013-veinstate-and-safe-fallback.md) | Layer conformance kit; fault-injection scripts generated by the Lean model; theorems `shrincs_no_reuse`, `shrincs_fallback_on_degraded` |
| FR4 Dispatch-enforced profiles | [RFC-0003](../rfcs/RFC-0003-profile-dispatch.md) | Negative compile fixtures expecting `type_mismatch` and `trait_impl` |
| FR5 Implicit rejection | [RFC-0009](../rfcs/RFC-0009-ml-kem.md) | `pulse.absorb` has no `needs` clause (signature gate); tampered-ciphertext vectors; theorem `mlkem_implicit_rejection` |
| FR6 Zero-unsafe build | [RFC-0002](../rfcs/RFC-0002-workspace-layout-and-zero-unsafe-policy.md) | Zero-unsafe gate over sources and manifests |
| FR7 Lean proofs | [RFC-0015](../rfcs/RFC-0015-lean-spec-architecture-and-proofs.md) | `lake build`; axiom gate over the required theorems |
| FR8 Change isolation | [RFC-0016](../rfcs/RFC-0016-traces-and-differential-conformance.md), [RFC-0021](../rfcs/RFC-0021-ci-gates-and-change-isolation.md) | Spec-lock gate; golden-trace diff; differential job on every commit |
| FR9 Benchmarks | [RFC-0019](../rfcs/RFC-0019-benchmark-harness-and-schema.md), [08 — Performance budget](08-performance-budget.md) | Schema validation of emitted JSON; size gates |
| FR10 Playground and deployment | [RFC-0018](../rfcs/RFC-0018-wasm-abi-and-build.md), [RFC-0020](../rfcs/RFC-0020-site-docs-and-playground.md), [RFC-0021](../rfcs/RFC-0021-ci-gates-and-change-isolation.md) | Worker protocol tests against known-answer vectors; deploy job that depends on every gate |

## Success criteria

v0.1.0 is done when every row holds on the release commit, checked by CI unless noted.

| Id | Criterion | Measure |
|---|---|---|
| SC-1 | Lean package builds with required theorems proved | `lake build` exits 0; no `sorry`; each required theorem depends only on `propext`, `Classical.choice`, `Quot.sound` |
| SC-2 | Known-answer conformance | Zero failures over in-scope ACVP groups for the 18 FIPS profiles and the hash primitives; skipped-by-scope counts equal the counts recorded in the vector lock file |
| SC-3 | Oracle validity | The Lean models pass the same in-scope vectors |
| SC-4 | Differential parity | Zero mismatches between Lean and Blood over golden traces and the per-commit fuzz run, on native and on `sanguine.wasm` |
| SC-5 | SHRINCS conformance | Stateful and stateless signatures match vectors generated from the pinned reference; sizes 548 to 4,615 and 5,777 bytes; the checker passes: the contract inequality holds for every stateful signature and every baseline stateless signature, and is reported without enforcement for the stateless signatures of `ShrincsPlusRef` |
| SC-6 | State safety | Fault-injection scripts never produce two stateful signatures with one counter; every degraded state yields a stateless signature |
| SC-7 | Compile-time guarantees | Every negative fixture fails with its expected diagnostic code |
| SC-8 | Zero-unsafe | Zero-unsafe gate passes; only `sanguine.wasm` has an `ffi` manifest key |
| SC-9 | Benchmarks published | Native and Wasm `sanguine.bench/v1` documents validate against the schema and appear on the site |
| SC-10 | Site deployed from gated commit | Pages deployment job ran after all gates; the playground's displayed module hash equals the hash of the CI-built `sanguine.wasm` |
| SC-11 | Honest labelling | README, site banner and playground state non-production status (manual release-checklist item) |

## Milestones

Milestone names are the GitHub milestone titles. Exit criteria refine `PRD.md` section 5.

| Milestone | Exit criteria |
|---|---|
| `v0.1-M0 Foundations` | Workspace builds an empty library; licence files present; toolchain pins committed; CI runs check, lint, test and the zero-unsafe gate; contributor documentation exists |
| `v0.1-M1 Lean core spec and proofs` | SC-1 for the NTT, implicit-rejection and SHRINCS state theorems; `sanguine-spec` emits deterministic golden traces for hash and NTT points |
| `v0.1-M2 Hash and lattice core` | Hash and NTT kernels pass ACVP hash vectors and Lean trace parity on native and Wasm; kernels allocate nothing |
| `v0.1-M3 Effects, linearity, state safety` | SC-6 for the state layer and the routing of `seal_vein`, whose engine is a stand-in until M5, and SC-7; services, layers and typed facade exist; signature gate active |
| `v0.1-M4 FIPS 203/204/205 compliance` | SC-2 and SC-3 for ML-KEM, ML-DSA and SLH-DSA through `Marrow.KatReplay` with no test-only library code path |
| `v0.1-M5 SHRINCS and differential gate` | SC-4, SC-5, SC-8 enforced on every pull request; SC-6 with real keys and signatures |
| `v0.1-M6 Benchmarks, docs, playground` | SC-9, SC-10, SC-11; v0.1.0 tagged |

## Assumptions

| Id | Assumption | If false |
|---|---|---|
| A-1 | Blood 0.0.27 remains obtainable at its pinned release for the duration of 0.1 development | Vendor the toolchain binary checksum and mirror the release artefact; see [RFC-0001](../rfcs/RFC-0001-toolchain-and-language-mapping.md) |
| A-2 | The Blood Wasm backend links a `cdylib` for `wasm32-unknown-unknown` as documented | The Wasm spike issue fails early; S-12 to S-14 are replanned before M2 depends on Wasm parity |
| A-3 | FIPS 203, 204 and 205 as published on 2024-08-13 are the normative texts; ACVP release v1.1.0.44 reflects them | Pin bump procedure in [RFC-0017](../rfcs/RFC-0017-kat-harness-and-vector-provenance.md) |
| A-4 | BIP-363 at the pinned commit is internally consistent with its reference implementation | Divergences are recorded as findings; the reference implementation wins, as the BIP states |
| A-VS | A `VeinState` store either cannot be rolled back or detects rollback and reports `Uncertain` | Undetected rollback is outside the model; the volatile layer shipped in 0.1 is never durable and says so |
| A-EN | A key enrolled in one `VeinState` store is never generated again, from the same seed and structure, under another store or under a store recreated empty | That generation is answered `Enrolled` and the counter starts at 0 again; the library cannot detect it. The assumption holds under `Marrow.Live` except with negligible probability; a layer that repeats a seed is test equipment ([RFC-0013](../rfcs/RFC-0013-veinstate-and-safe-fallback.md#layer-obligations)) |

## Risk register

`RISK` markers elsewhere in the corpus refer to these entries.

| Id | Risk | Likelihood | Impact | Resolution plan |
|---|---|---|---|---|
| R-1 | Wasm linking, export conventions or session storage differ from the toolchain documentation (not verifiable on the authoring machine, which lacked an LLVM with a wasm32 backend) | Medium | High for S-12 to S-14 | First Wasm issue is a spike in M0 that builds a module, calls one export from Node and records the working configuration; [RFC-0018](../rfcs/RFC-0018-wasm-abi-and-build.md) is amended if the result differs |
| R-2 | Pre-alpha toolchain defects (miscompilation, missing features) | Medium | High | Pin; differential parity on two targets detects miscompilation of kernels; workarounds recorded per issue; upgrade procedure in [RFC-0001](../rfcs/RFC-0001-toolchain-and-language-mapping.md) |
| R-3 | Peak stack measurement is not available on either target | Medium | Low | Spike issue in M6; fallback is a link-time bisection on stack size for Wasm and `null` with a reason for native (OQ-2) |
| R-4 | shrincspl.us contract or BIP-363 changes during development | High | Medium | Both are pinned by commit; a change is a pin-bump pull request with regenerated vectors; the baseline profile type never changes meaning within a major version |
| R-5 | SLH-DSA and SHRINCS conformance runs exceed practical CI time | Medium | Medium | Pull requests run a fixed subset recorded in the lock file; the nightly workflow runs everything; time budgets are set after first measurement ([08 — Performance budget](08-performance-budget.md#ci-time-budgets)) |
| R-6 | Loop-bound constants transcribed incorrectly from the FIPS appendices | Low | Medium | Constants live in `spec/` with a citation, are mirrored in Blood, and a test asserts equality of the two; the Lean models pass the vectors with the bounds in force |
| R-7 | The stateless SHRINCS component is assumed bit-compatible with the generic FIPS 205 engine under a non-standard parameter record (established by inspection of the pinned reference) | Low | Medium | Cross-check test in [RFC-0012](../rfcs/RFC-0012-shrincs-baseline.md); if it fails, SHRINCS gets its own hash instantiation in the engine |
| R-8 | Readers mistake the library for production-grade cryptography | Medium | High | Banner and statement requirements (SC-11); `SECURITY.md`; no release is called stable before an external review |

## Open questions

Each has an owner and a resolution path. None blocks filing or starting work.

| Id | Question | Owner | Resolution path |
|---|---|---|---|
| OQ-1 | Is `MIT OR Apache-2.0` the licence? The repository has none; the corpus assumes this choice. | AbdelStark | Confirm or change in the licence issue (M0) before any external contribution is merged and before tagging v0.1.0 |
| OQ-2 | How is peak stack measured on Wasm, and is any native figure reported? | AbdelStark | Decided by the stack-measurement spike (M6); [RFC-0019](../rfcs/RFC-0019-benchmark-harness-and-schema.md) is amended with the method |
| OQ-3 | Should the ACVP revision with seed-format private keys be supported? | AbdelStark | Revisit when planning v0.2; adopting it needs a new RFC because it changes the secret-key data model |
| OQ-4 | Should a construction-level shrincspl.us entry (an accepted submission) be admitted to the slot? | AbdelStark | Successor RFC to [RFC-0014](../rfcs/RFC-0014-shrincsplus-profile-slot-and-checker.md) after v0.1.0, once the challenge leaderboard and contract are stable |
| OQ-5 | When does sanguine switch from generated SHRINCS vectors to official ones? | AbdelStark | When BIP-363 publishes vectors; procedure in [RFC-0012](../rfcs/RFC-0012-shrincs-baseline.md#migration--rollout) |
| OQ-6 | What is the cadence for moving past Blood 0.0.27? | AbdelStark | Reviewed at each milestone exit using the procedure in [RFC-0001](../rfcs/RFC-0001-toolchain-and-language-mapping.md#migration--rollout) |
| OQ-7 | What must a durable `VeinState` layer prove before it can ship? | AbdelStark | Post-v0.1 RFC; requirements are listed in [RFC-0013](../rfcs/RFC-0013-veinstate-and-safe-fallback.md#open-questions) |

## Document conventions

- The key words MUST, MUST NOT, SHOULD and MAY are used as in RFC 2119.
- Named invariants and rules carry a prefix and a number, for example `MR-1` (Marrow), `VS-2`
  (VeinState) or `LN-3` (linearity). A prefix belongs to one document. Section
  [03](03-data-model.md#invariant-index) indexes those stated in this specification and lists
  the prefixes each RFC defines.
- `RISK:` marks a statement that may be wrong; it names a register entry above or states its own
  resolution. `OPEN QUESTION` refers to the table above.
- "Blood" always means the pinned toolchain version. "Lean" means the pinned Lean 4 release.
- `docs/spec/` is this specification. `spec/` is the Lean package. They are different directories.

