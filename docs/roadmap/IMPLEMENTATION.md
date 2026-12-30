# Implementation Tracker — 2026-12-30

Generated from the spec corpus committed in https://github.com/AbdelStark/sanguine/pull/181. Every implementable unit of work in
[`SPEC.md`](../../SPEC.md) and its corpus is filed below. Each issue is independently shippable once its
dependencies are closed. GitHub is the source of truth for status; the Status column is the state at filing.

| Label | Meaning |
|---|---|
| `p0` | Implements a PRD requirement or success criterion, or another `p0` issue depends on it |
| `p1` | Required for v0.1.0; no `p0` issue depends on it |
| `p2` | v0.1.0 can ship without it |
| `s`, `m`, `l` | Up to one day; two to four days; about a week or more |

No issue depends on an issue of lower priority or of a later milestone.

## Tracking issues

- #162 [Tracking] Foundations and release
- #163 [Tracking] CI gates and deployment
- #164 [Tracking] Lean specification and proofs
- #165 [Tracking] Hash and XOF primitives
- #166 [Tracking] Ring arithmetic and NTT
- #167 [Tracking] Linear secrets and dialysis
- #168 [Tracking] Marrow entropy service
- #169 [Tracking] Assay rejection service
- #170 [Tracking] Profiles and typed values
- #171 [Tracking] Signing facade and reservation routing
- #172 [Tracking] VeinState and state safety
- #173 [Tracking] ML-KEM
- #174 [Tracking] ML-DSA
- #175 [Tracking] SLH-DSA
- #176 [Tracking] SHRINCS and the profile slot
- #177 [Tracking] Conformance harness and vectors
- #178 [Tracking] Wasm module
- #179 [Tracking] Benchmarks
- #180 [Tracking] Site, documentation and playground

## Milestone: v0.1-M0 Foundations

Workspace, licence, toolchain pins, CI skeleton, zero-unsafe gate, Wasm link spike.

| # | Title | Area | Priority | Effort | RFC | Status |
|---|---|---|---|---|---|---|
| #1 | [foundations] Replace the placeholder .gitignore with project ignore rules | foundations | p0 | s | [0002](../../docs/rfcs/RFC-0002-workspace-layout-and-zero-unsafe-policy.md) | open |
| #2 | [foundations] Scaffold the Blood workspace and its five packages | foundations | p0 | m | [0002](../../docs/rfcs/RFC-0002-workspace-layout-and-zero-unsafe-policy.md) | open |
| #3 | [foundations] Pin toolchains and add a pin verification script | foundations | p0 | s | [0001](../../docs/rfcs/RFC-0001-toolchain-and-language-mapping.md) | open |
| #4 | [ci] Add the CI workflow with pinned toolchains, check, lint and test jobs | ci | p0 | m | [0021](../../docs/rfcs/RFC-0021-ci-gates-and-change-isolation.md) | open |
| #5 | [ci] Add the negative-compile fixture runner | ci | p0 | s | [0021](../../docs/rfcs/RFC-0021-ci-gates-and-change-isolation.md), [0002](../../docs/rfcs/RFC-0002-workspace-layout-and-zero-unsafe-policy.md) | open |
| #6 | [foundations] Add the toolchain canary and capability negative fixtures | foundations | p1 | s | [0001](../../docs/rfcs/RFC-0001-toolchain-and-language-mapping.md), [0002](../../docs/rfcs/RFC-0002-workspace-layout-and-zero-unsafe-policy.md) | open |
| #7 | [foundations] Add licence files and NOTICE, and confirm the licence choice | foundations | p0 | s | [0022](../../docs/rfcs/RFC-0022-versioning-licensing-and-release-policy.md) | open |
| #8 | [foundations] Add README, SECURITY, CONTRIBUTING, CODE_OF_CONDUCT, CHANGELOG | foundations | p0 | s | [0022](../../docs/rfcs/RFC-0022-versioning-licensing-and-release-policy.md) | open |
| #9 | [foundations] Add issue and pull-request templates | foundations | p2 | s | [0022](../../docs/rfcs/RFC-0022-versioning-licensing-and-release-policy.md), [0021](../../docs/rfcs/RFC-0021-ci-gates-and-change-isolation.md) | open |
| #10 | [foundations] Implement the release consistency gate | foundations | p1 | s | [0022](../../docs/rfcs/RFC-0022-versioning-licensing-and-release-policy.md) | open |
| #11 | [ci] Implement the zero-unsafe gate | ci | p0 | s | [0002](../../docs/rfcs/RFC-0002-workspace-layout-and-zero-unsafe-policy.md), [0021](../../docs/rfcs/RFC-0021-ci-gates-and-change-isolation.md) | open |
| #12 | [ci] Protect main with required checks and linear history | ci | p0 | s | [0021](../../docs/rfcs/RFC-0021-ci-gates-and-change-isolation.md) | open |
| #13 | [ci] Implement the spec-lock gate | ci | p0 | s | [0021](../../docs/rfcs/RFC-0021-ci-gates-and-change-isolation.md), [0016](../../docs/rfcs/RFC-0016-traces-and-differential-conformance.md) | open |
| #14 | [wasm] Spike: link a wasm32 module and call one export from Node | wasm | p0 | m | [0018](../../docs/rfcs/RFC-0018-wasm-abi-and-build.md) | open |

## Milestone: v0.1-M1 Lean core spec and proofs

spec/ builds with zero sorry; NTT inverse, ML-KEM implicit rejection and SHRINCS state theorems proved; deterministic golden traces.

| # | Title | Area | Priority | Effort | RFC | Status |
|---|---|---|---|---|---|---|
| #15 | [lean] Scaffold the Lake package with the pinned toolchain and module map | lean | p0 | s | [0015](../../docs/rfcs/RFC-0015-lean-spec-architecture-and-proofs.md) | open |
| #16 | [ci] Add the Lean build job with the sorry and axiom gate | ci | p0 | s | [0021](../../docs/rfcs/RFC-0021-ci-gates-and-change-isolation.md), [0015](../../docs/rfcs/RFC-0015-lean-spec-architecture-and-proofs.md) | open |
| #17 | [lean] Model SHA-256 and SHA-512 | lean | p0 | m | [0015](../../docs/rfcs/RFC-0015-lean-spec-architecture-and-proofs.md), [0007](../../docs/rfcs/RFC-0007-hash-and-xof-primitives.md) | open |
| #18 | [lean] Model Keccak-f[1600], SHA-3 and SHAKE | lean | p0 | m | [0015](../../docs/rfcs/RFC-0015-lean-spec-architecture-and-proofs.md), [0007](../../docs/rfcs/RFC-0007-hash-and-xof-primitives.md) | open |
| #19 | [lean] Model HMAC and MGF1 | lean | p0 | s | [0015](../../docs/rfcs/RFC-0015-lean-spec-architecture-and-proofs.md), [0007](../../docs/rfcs/RFC-0007-hash-and-xof-primitives.md) | open |
| #20 | [lean] Model the q = 3329 ring and prove ntt_inverse_3329 | lean | p0 | l | [0015](../../docs/rfcs/RFC-0015-lean-spec-architecture-and-proofs.md), [0008](../../docs/rfcs/RFC-0008-ring-arithmetic-and-ntt.md) | open |
| #21 | [lean] Model the q = 8380417 ring and prove ntt_inverse_8380417 | lean | p0 | m | [0015](../../docs/rfcs/RFC-0015-lean-spec-architecture-and-proofs.md), [0008](../../docs/rfcs/RFC-0008-ring-arithmetic-and-ntt.md) | open |
| #22 | [lean] Model ML-KEM with bounded sampling | lean | p0 | l | [0015](../../docs/rfcs/RFC-0015-lean-spec-architecture-and-proofs.md), [0009](../../docs/rfcs/RFC-0009-ml-kem.md) | open |
| #23 | [lean] Prove ML-KEM implicit rejection and decapsulation determinism | lean | p0 | m | [0015](../../docs/rfcs/RFC-0015-lean-spec-architecture-and-proofs.md), [0009](../../docs/rfcs/RFC-0009-ml-kem.md) | open |
| #24 | [lean] Model the SHRINCS signer and prove the state theorems | lean | p0 | l | [0015](../../docs/rfcs/RFC-0015-lean-spec-architecture-and-proofs.md), [0013](../../docs/rfcs/RFC-0013-veinstate-and-safe-fallback.md) | open |
| #25 | [lean] Implement the trace emitter and the sanguine-spec command line | lean | p0 | m | [0015](../../docs/rfcs/RFC-0015-lean-spec-architecture-and-proofs.md), [0016](../../docs/rfcs/RFC-0016-traces-and-differential-conformance.md) | open |
| #26 | [lean] Emit golden traces for hash, NTT, ML-KEM and signer points | lean | p0 | m | [0016](../../docs/rfcs/RFC-0016-traces-and-differential-conformance.md), [0015](../../docs/rfcs/RFC-0015-lean-spec-architecture-and-proofs.md) | open |
| #27 | [lean] Add seeded case generation for hash, NTT, ML-KEM and signer suites | lean | p0 | m | [0016](../../docs/rfcs/RFC-0016-traces-and-differential-conformance.md), [0015](../../docs/rfcs/RFC-0015-lean-spec-architecture-and-proofs.md) | open |

## Milestone: v0.1-M2 Hash and lattice core

Hash and NTT kernels pass ACVP hash vectors and Lean trace parity on native and wasm32.

| # | Title | Area | Priority | Effort | RFC | Status |
|---|---|---|---|---|---|---|
| #28 | [ci] Implement the layering gate | ci | p0 | s | [0002](../../docs/rfcs/RFC-0002-workspace-layout-and-zero-unsafe-policy.md), [0021](../../docs/rfcs/RFC-0021-ci-gates-and-change-isolation.md) | open |
| #29 | [ci] Implement the division-scan gate for secret-dependent arithmetic | ci | p1 | s | [0021](../../docs/rfcs/RFC-0021-ci-gates-and-change-isolation.md), [0008](../../docs/rfcs/RFC-0008-ring-arithmetic-and-ntt.md) | open |
| #30 | [harness] Scaffold the conformance command line with reports and exit codes | harness | p0 | s | [0016](../../docs/rfcs/RFC-0016-traces-and-differential-conformance.md), [0017](../../docs/rfcs/RFC-0017-kat-harness-and-vector-provenance.md) | open |
| #31 | [harness] Implement vector fetching against a hash lock file | harness | p0 | m | [0017](../../docs/rfcs/RFC-0017-kat-harness-and-vector-provenance.md) | open |
| #32 | [harness] Implement the ACVP reader with scope accounting and the report | harness | p0 | m | [0017](../../docs/rfcs/RFC-0017-kat-harness-and-vector-provenance.md) | open |
| #33 | [dialysis] Implement WholeBlood, the scrub sinks and the scrub witness | dialysis | p0 | m | [0004](../../docs/rfcs/RFC-0004-wholeblood-and-dialysis.md), [0002](../../docs/rfcs/RFC-0002-workspace-layout-and-zero-unsafe-policy.md) | open |
| #34 | [hash] Implement SHA-256 with compression kernel and incremental API | hash | p0 | m | [0007](../../docs/rfcs/RFC-0007-hash-and-xof-primitives.md) | open |
| #35 | [hash] Implement SHA-512 | hash | p0 | s | [0007](../../docs/rfcs/RFC-0007-hash-and-xof-primitives.md) | open |
| #36 | [hash] Implement HMAC-SHA-256, HMAC-SHA-512 and MGF1 | hash | p0 | s | [0007](../../docs/rfcs/RFC-0007-hash-and-xof-primitives.md) | open |
| #37 | [hash] Implement the Keccak-f[1600] permutation | hash | p0 | m | [0007](../../docs/rfcs/RFC-0007-hash-and-xof-primitives.md) | open |
| #38 | [hash] Implement SHA3-256, SHA3-512, SHAKE128 and SHAKE256 | hash | p0 | m | [0007](../../docs/rfcs/RFC-0007-hash-and-xof-primitives.md) | open |
| #39 | [lean] Add sanguine-spec kat and validate hash and HMAC models on ACVP | lean | p0 | m | [0015](../../docs/rfcs/RFC-0015-lean-spec-architecture-and-proofs.md), [0017](../../docs/rfcs/RFC-0017-kat-harness-and-vector-provenance.md) | open |
| #40 | [harness] Run ACVP hash, XOF and HMAC vectors | harness | p0 | m | [0017](../../docs/rfcs/RFC-0017-kat-harness-and-vector-provenance.md), [0007](../../docs/rfcs/RFC-0007-hash-and-xof-primitives.md) | open |
| #41 | [ci] Add the known-answer job with a hash-keyed vector cache | ci | p0 | s | [0021](../../docs/rfcs/RFC-0021-ci-gates-and-change-isolation.md), [0017](../../docs/rfcs/RFC-0017-kat-harness-and-vector-provenance.md) | open |
| #42 | [harness] Implement trace replay with the differential report | harness | p0 | m | [0016](../../docs/rfcs/RFC-0016-traces-and-differential-conformance.md) | open |
| #43 | [ntt] Implement Poly3329 and division-free reduction modulo 3329 | ntt | p0 | s | [0008](../../docs/rfcs/RFC-0008-ring-arithmetic-and-ntt.md) | open |
| #44 | [ntt] Commit zeta tables generated by the Lean spec with a recomputation test | ntt | p0 | s | [0008](../../docs/rfcs/RFC-0008-ring-arithmetic-and-ntt.md), [0015](../../docs/rfcs/RFC-0015-lean-spec-architecture-and-proofs.md) | open |
| #45 | [ntt] Implement forward, inverse and base multiplication for q = 3329 | ntt | p0 | m | [0008](../../docs/rfcs/RFC-0008-ring-arithmetic-and-ntt.md) | open |
| #46 | [ntt] Implement reduction and transforms for q = 8380417 | ntt | p0 | m | [0008](../../docs/rfcs/RFC-0008-ring-arithmetic-and-ntt.md) | open |
| #47 | [harness] Add trace adapters for hash and NTT points | harness | p0 | s | [0016](../../docs/rfcs/RFC-0016-traces-and-differential-conformance.md) | open |
| #48 | [ci] Add the differential job for golden and generated hash and NTT traces | ci | p0 | s | [0021](../../docs/rfcs/RFC-0021-ci-gates-and-change-isolation.md), [0016](../../docs/rfcs/RFC-0016-traces-and-differential-conformance.md) | open |
| #49 | [wasm] Implement ABI conventions, status codes and meta exports | wasm | p0 | m | [0018](../../docs/rfcs/RFC-0018-wasm-abi-and-build.md) | open |
| #50 | [wasm] Build the Node host for vector and trace parity | wasm | p0 | m | [0018](../../docs/rfcs/RFC-0018-wasm-abi-and-build.md), [0016](../../docs/rfcs/RFC-0016-traces-and-differential-conformance.md) | open |
| #51 | [wasm] Export hash and NTT kernels and trace replay for core points | wasm | p0 | s | [0018](../../docs/rfcs/RFC-0018-wasm-abi-and-build.md) | open |
| #52 | [ci] Add the Wasm build and parity job | ci | p0 | s | [0021](../../docs/rfcs/RFC-0021-ci-gates-and-change-isolation.md), [0018](../../docs/rfcs/RFC-0018-wasm-abi-and-build.md) | open |
| #53 | [hash] Add boundary and oracle property tests for all hash functions | hash | p1 | s | [0007](../../docs/rfcs/RFC-0007-hash-and-xof-primitives.md) | open |
| #54 | [ntt] Add round-trip, canonical-range and zero-allocation tests | ntt | p1 | s | [0008](../../docs/rfcs/RFC-0008-ring-arithmetic-and-ntt.md) | open |

## Milestone: v0.1-M3 Effects, linearity, state safety

Services, layers and typed facade; negative compile fixtures; VeinState degradation forces the stateless path as in the Lean model.

| # | Title | Area | Priority | Effort | RFC | Status |
|---|---|---|---|---|---|---|
| #55 | [pulse] Define profile markers, the Profile tag, ProfileId and Sizes | pulse | p0 | s | [0003](../../docs/rfcs/RFC-0003-profile-dispatch.md) | open |
| #56 | [assay] Define Rejection, Class, Rejected and the Assay service | assay | p0 | s | [0006](../../docs/rfcs/RFC-0006-assay-rejection-service.md) | open |
| #57 | [pulse] Define sanguine.Fault and the loop-bound site enumeration | pulse | p0 | s | [0009](../../docs/rfcs/RFC-0009-ml-kem.md), [0010](../../docs/rfcs/RFC-0010-ml-dsa.md), [0012](../../docs/rfcs/RFC-0012-shrincs-baseline.md) | open |
| #58 | [pulse] Define the engine parameter records, constructors and length functions | pulse | p0 | s | [0009](../../docs/rfcs/RFC-0009-ml-kem.md), [0010](../../docs/rfcs/RFC-0010-ml-dsa.md), [0011](../../docs/rfcs/RFC-0011-slh-dsa.md), [0012](../../docs/rfcs/RFC-0012-shrincs-baseline.md) | open |
| #59 | [pulse] Define the profile traits and typed key and ciphertext values | pulse | p0 | m | [0003](../../docs/rfcs/RFC-0003-profile-dispatch.md) | open |
| #60 | [clot] Define Context, Structure, Signature, Sealed and the signing traits | clot | p0 | s | [0003](../../docs/rfcs/RFC-0003-profile-dispatch.md), [0013](../../docs/rfcs/RFC-0013-veinstate-and-safe-fallback.md) | open |
| #61 | [ci] Implement the signature gate for capability rows | ci | p0 | m | [0021](../../docs/rfcs/RFC-0021-ci-gates-and-change-isolation.md), [0003](../../docs/rfcs/RFC-0003-profile-dispatch.md) | open |
| #62 | [ci] Implement the visibility gate for bridge blocks and signing kernels | ci | p0 | s | [0021](../../docs/rfcs/RFC-0021-ci-gates-and-change-isolation.md), [0002](../../docs/rfcs/RFC-0002-workspace-layout-and-zero-unsafe-policy.md), [0013](../../docs/rfcs/RFC-0013-veinstate-and-safe-fallback.md) | open |
| #63 | [dialysis] Implement constant-time comparison and selection helpers | dialysis | p0 | s | [0004](../../docs/rfcs/RFC-0004-wholeblood-and-dialysis.md) | open |
| #64 | [dialysis] Add negative fixtures for linear secrets and container privacy | dialysis | p0 | s | [0004](../../docs/rfcs/RFC-0004-wholeblood-and-dialysis.md), [0003](../../docs/rfcs/RFC-0003-profile-dispatch.md), [0002](../../docs/rfcs/RFC-0002-workspace-layout-and-zero-unsafe-policy.md) | open |
| #65 | [marrow] Define the Marrow service, Purpose, Error and Draw types | marrow | p0 | s | [0005](../../docs/rfcs/RFC-0005-marrow-entropy-service.md) | open |
| #66 | [marrow] Implement Marrow.KatReplay with strict scripts and a draw log | marrow | p0 | m | [0005](../../docs/rfcs/RFC-0005-marrow-entropy-service.md) | open |
| #67 | [marrow] Implement Marrow.Live over the platform entropy service | marrow | p0 | s | [0005](../../docs/rfcs/RFC-0005-marrow-entropy-service.md) | open |
| #68 | [marrow] Implement generic keygen with scheduled draws and scrubbed seeds | marrow | p0 | m | [0005](../../docs/rfcs/RFC-0005-marrow-entropy-service.md), [0003](../../docs/rfcs/RFC-0003-profile-dispatch.md) | open |
| #69 | [assay] Implement Assay.Strict, Assay.Audit and the call-site gate rules | assay | p0 | m | [0006](../../docs/rfcs/RFC-0006-assay-rejection-service.md), [0021](../../docs/rfcs/RFC-0021-ci-gates-and-change-isolation.md) | open |
| #70 | [pulse] Implement validated constructors, byte accessors and retire sinks | pulse | p0 | m | [0003](../../docs/rfcs/RFC-0003-profile-dispatch.md), [0006](../../docs/rfcs/RFC-0006-assay-rejection-service.md) | open |
| #71 | [assay] Test every Rejection variant under both layers | assay | p1 | s | [0006](../../docs/rfcs/RFC-0006-assay-rejection-service.md) | open |
| #72 | [veinstate] Define the VeinState service and the Absent layer | veinstate | p0 | s | [0013](../../docs/rfcs/RFC-0013-veinstate-and-safe-fallback.md) | open |
| #73 | [veinstate] Implement VeinState.Volatile with its control service | veinstate | p0 | m | [0013](../../docs/rfcs/RFC-0013-veinstate-and-safe-fallback.md) | open |
| #74 | [shrincs] Add the checked parameter constructor and leaf selection | shrincs | p0 | s | [0012](../../docs/rfcs/RFC-0012-shrincs-baseline.md), [0013](../../docs/rfcs/RFC-0013-veinstate-and-safe-fallback.md) | open |
| #75 | [clot] Implement LeafToken and the reservation routing of seal_vein | clot | p0 | m | [0013](../../docs/rfcs/RFC-0013-veinstate-and-safe-fallback.md), [0012](../../docs/rfcs/RFC-0012-shrincs-baseline.md) | open |
| #76 | [pulse] Add negative fixtures for profile mixing and wrong-scheme calls | pulse | p0 | s | [0003](../../docs/rfcs/RFC-0003-profile-dispatch.md), [0001](../../docs/rfcs/RFC-0001-toolchain-and-language-mapping.md), [0002](../../docs/rfcs/RFC-0002-workspace-layout-and-zero-unsafe-policy.md) | open |
| #77 | [veinstate] Build the layer conformance kit on the model checker | veinstate | p0 | m | [0013](../../docs/rfcs/RFC-0013-veinstate-and-safe-fallback.md) | open |
| #78 | [veinstate] Replay Lean signer fault scripts against the state layer | veinstate | p0 | m | [0013](../../docs/rfcs/RFC-0013-veinstate-and-safe-fallback.md), [0016](../../docs/rfcs/RFC-0016-traces-and-differential-conformance.md) | open |

## Milestone: v0.1-M4 FIPS 203/204/205 compliance

Zero failures on in-scope ACVP vectors for ML-KEM, ML-DSA and SLH-DSA through Marrow.KatReplay.

| # | Title | Area | Priority | Effort | RFC | Status |
|---|---|---|---|---|---|---|
| #79 | [mlkem] Implement encoding, compression and sampling with loop bounds | mlkem | p0 | m | [0009](../../docs/rfcs/RFC-0009-ml-kem.md) | open |
| #80 | [mlkem] Implement K-PKE key generation, encryption and decryption | mlkem | p0 | m | [0009](../../docs/rfcs/RFC-0009-ml-kem.md) | open |
| #81 | [mlkem] Implement derandomised keygen, encaps and decaps | mlkem | p0 | m | [0009](../../docs/rfcs/RFC-0009-ml-kem.md) | open |
| #82 | [mlkem] Wire ML-KEM profiles into keygen, transfuse and absorb | mlkem | p0 | m | [0009](../../docs/rfcs/RFC-0009-ml-kem.md), [0003](../../docs/rfcs/RFC-0003-profile-dispatch.md), [0005](../../docs/rfcs/RFC-0005-marrow-entropy-service.md) | open |
| #83 | [harness] Run ML-KEM ACVP vectors through Marrow.KatReplay | harness | p0 | m | [0017](../../docs/rfcs/RFC-0017-kat-harness-and-vector-provenance.md), [0009](../../docs/rfcs/RFC-0009-ml-kem.md) | open |
| #84 | [mldsa] Implement bit-packing and key and signature encodings | mldsa | p0 | m | [0010](../../docs/rfcs/RFC-0010-ml-dsa.md) | open |
| #85 | [lean] Model ML-DSA with bounded loops and pass its ACVP vectors | lean | p0 | l | [0015](../../docs/rfcs/RFC-0015-lean-spec-architecture-and-proofs.md), [0010](../../docs/rfcs/RFC-0010-ml-dsa.md), [0017](../../docs/rfcs/RFC-0017-kat-harness-and-vector-provenance.md) | open |
| #86 | [mldsa] Implement expanders and samplers with loop bounds | mldsa | p0 | m | [0010](../../docs/rfcs/RFC-0010-ml-dsa.md) | open |
| #87 | [mldsa] Implement rounding and hint functions | mldsa | p0 | s | [0010](../../docs/rfcs/RFC-0010-ml-dsa.md) | open |
| #88 | [mldsa] Implement derandomised key generation | mldsa | p0 | m | [0010](../../docs/rfcs/RFC-0010-ml-dsa.md) | open |
| #89 | [mldsa] Implement derandomised signing with a bounded loop | mldsa | p0 | l | [0010](../../docs/rfcs/RFC-0010-ml-dsa.md) | open |
| #90 | [mldsa] Implement verification | mldsa | p0 | m | [0010](../../docs/rfcs/RFC-0010-ml-dsa.md) | open |
| #91 | [slhdsa] Implement checked parameters, addresses and the tweakable hashes | slhdsa | p0 | m | [0011](../../docs/rfcs/RFC-0011-slh-dsa.md) | open |
| #92 | [slhdsa] Implement WOTS+ for any Winternitz width | slhdsa | p0 | m | [0011](../../docs/rfcs/RFC-0011-slh-dsa.md) | open |
| #93 | [slhdsa] Implement XMSS and the hypertree with an explicit stack | slhdsa | p0 | m | [0011](../../docs/rfcs/RFC-0011-slh-dsa.md) | open |
| #94 | [slhdsa] Implement FORS | slhdsa | p0 | m | [0011](../../docs/rfcs/RFC-0011-slh-dsa.md) | open |
| #95 | [slhdsa] Implement derandomised keygen, sign and verify | slhdsa | p0 | m | [0011](../../docs/rfcs/RFC-0011-slh-dsa.md) | open |
| #96 | [clot] Implement seal, seal_deterministic and verify over engine dispatch | clot | p0 | m | [0003](../../docs/rfcs/RFC-0003-profile-dispatch.md), [0010](../../docs/rfcs/RFC-0010-ml-dsa.md), [0011](../../docs/rfcs/RFC-0011-slh-dsa.md) | open |
| #97 | [mldsa] Wire ML-DSA profiles into keygen, seal and verify | mldsa | p0 | m | [0010](../../docs/rfcs/RFC-0010-ml-dsa.md), [0003](../../docs/rfcs/RFC-0003-profile-dispatch.md) | open |
| #98 | [harness] Run ML-DSA ACVP vectors through Marrow.KatReplay | harness | p0 | m | [0017](../../docs/rfcs/RFC-0017-kat-harness-and-vector-provenance.md), [0010](../../docs/rfcs/RFC-0010-ml-dsa.md) | open |
| #99 | [slhdsa] Wire the 12 SLH-DSA profiles into keygen, seal and verify | slhdsa | p0 | m | [0011](../../docs/rfcs/RFC-0011-slh-dsa.md), [0003](../../docs/rfcs/RFC-0003-profile-dispatch.md) | open |
| #100 | [harness] Run SLH-DSA ACVP vectors with a pull-request subset | harness | p0 | m | [0017](../../docs/rfcs/RFC-0017-kat-harness-and-vector-provenance.md), [0011](../../docs/rfcs/RFC-0011-slh-dsa.md) | open |
| #101 | [lean] Model SLH-DSA over parameter records and pass its ACVP vectors | lean | p0 | l | [0015](../../docs/rfcs/RFC-0015-lean-spec-architecture-and-proofs.md), [0011](../../docs/rfcs/RFC-0011-slh-dsa.md) | open |
| #102 | [mlkem] Add tamper, import-check and no-trap tests | mlkem | p0 | s | [0009](../../docs/rfcs/RFC-0009-ml-kem.md), [0006](../../docs/rfcs/RFC-0006-assay-rejection-service.md) | open |
| #103 | [wasm] Implement sessions with host entropy, rejection and state controls | wasm | p0 | m | [0018](../../docs/rfcs/RFC-0018-wasm-abi-and-build.md), [0005](../../docs/rfcs/RFC-0005-marrow-entropy-service.md) | open |
| #104 | [wasm] Export key generation, encapsulation, signing and verification | wasm | p0 | m | [0018](../../docs/rfcs/RFC-0018-wasm-abi-and-build.md) | open |
| #105 | [ci] Add the nightly workflow for full vector sets and long fuzz runs | ci | p0 | s | [0021](../../docs/rfcs/RFC-0021-ci-gates-and-change-isolation.md), [0017](../../docs/rfcs/RFC-0017-kat-harness-and-vector-provenance.md) | open |
| #106 | [ci] Write job summaries from conformance and gate reports | ci | p1 | s | [0021](../../docs/rfcs/RFC-0021-ci-gates-and-change-isolation.md) | open |
| #107 | [lean] Emit golden and generated traces for ML-DSA and SLH-DSA points | lean | p0 | m | [0016](../../docs/rfcs/RFC-0016-traces-and-differential-conformance.md), [0011](../../docs/rfcs/RFC-0011-slh-dsa.md) | open |
| #108 | [mldsa] Add tamper, context-limit and no-trap tests | mldsa | p0 | s | [0010](../../docs/rfcs/RFC-0010-ml-dsa.md) | open |
| #109 | [slhdsa] Add tamper and no-trap tests | slhdsa | p0 | s | [0011](../../docs/rfcs/RFC-0011-slh-dsa.md) | open |
| #110 | [harness] Add trace adapters for SLH-DSA points | harness | p0 | s | [0016](../../docs/rfcs/RFC-0016-traces-and-differential-conformance.md), [0011](../../docs/rfcs/RFC-0011-slh-dsa.md) | open |
| #111 | [slhdsa] Add toy parameter records and differential tests | slhdsa | p0 | m | [0011](../../docs/rfcs/RFC-0011-slh-dsa.md), [0016](../../docs/rfcs/RFC-0016-traces-and-differential-conformance.md) | open |
| #112 | [harness] Add harness self-tests that prove it fails closed | harness | p0 | s | [0017](../../docs/rfcs/RFC-0017-kat-harness-and-vector-provenance.md), [0016](../../docs/rfcs/RFC-0016-traces-and-differential-conformance.md) | open |
| #113 | [harness] Add trace adapters for ML-KEM points | harness | p0 | s | [0016](../../docs/rfcs/RFC-0016-traces-and-differential-conformance.md), [0009](../../docs/rfcs/RFC-0009-ml-kem.md) | open |
| #114 | [harness] Add trace adapters for ML-DSA points | harness | p0 | s | [0016](../../docs/rfcs/RFC-0016-traces-and-differential-conformance.md), [0010](../../docs/rfcs/RFC-0010-ml-dsa.md) | open |

## Milestone: v0.1-M5 SHRINCS and differential gate

SHRINCS matches reference vectors and passes the checker; differential, zero-sorry and zero-unsafe gates required on every pull request.

| # | Title | Area | Priority | Effort | RFC | Status |
|---|---|---|---|---|---|---|
| #115 | [shrincs] Generate reference vectors from the pinned script with a manifest | shrincs | p0 | m | [0012](../../docs/rfcs/RFC-0012-shrincs-baseline.md), [0017](../../docs/rfcs/RFC-0017-kat-harness-and-vector-provenance.md) | open |
| #116 | [lean] Model SHRINCS key generation, both signing paths and verification | lean | p0 | l | [0015](../../docs/rfcs/RFC-0015-lean-spec-architecture-and-proofs.md), [0012](../../docs/rfcs/RFC-0012-shrincs-baseline.md), [0017](../../docs/rfcs/RFC-0017-kat-harness-and-vector-provenance.md) | open |
| #117 | [lean] Emit golden and generated traces for SHRINCS points | lean | p0 | m | [0016](../../docs/rfcs/RFC-0016-traces-and-differential-conformance.md), [0012](../../docs/rfcs/RFC-0012-shrincs-baseline.md) | open |
| #118 | [shrincs] Implement stateful addresses, tweakable hashes and message digests | shrincs | p0 | s | [0012](../../docs/rfcs/RFC-0012-shrincs-baseline.md) | open |
| #119 | [shrincs] Implement WOTS+C with constant-sum grinding | shrincs | p0 | m | [0012](../../docs/rfcs/RFC-0012-shrincs-baseline.md) | open |
| #120 | [shrincs] Implement FXMSS for both shapes and leaf selection | shrincs | p0 | l | [0012](../../docs/rfcs/RFC-0012-shrincs-baseline.md) | open |
| #121 | [shrincs] Implement key generation and the secret-key consistency check | shrincs | p0 | m | [0012](../../docs/rfcs/RFC-0012-shrincs-baseline.md) | open |
| #122 | [shrincs] Implement stateless signing through the SLH-DSA engine | shrincs | p0 | m | [0012](../../docs/rfcs/RFC-0012-shrincs-baseline.md), [0011](../../docs/rfcs/RFC-0011-slh-dsa.md) | open |
| #123 | [shrincs] Implement verification with indicator and length dispatch | shrincs | p0 | m | [0012](../../docs/rfcs/RFC-0012-shrincs-baseline.md) | open |
| #124 | [shrincs] Wire the SHRINCS profile into keygen_vein, seal_vein and verify | shrincs | p0 | m | [0012](../../docs/rfcs/RFC-0012-shrincs-baseline.md), [0013](../../docs/rfcs/RFC-0013-veinstate-and-safe-fallback.md) | open |
| #125 | [lean] Add the ShrincsPlusRef profile to the SHRINCS model | lean | p0 | s | [0014](../../docs/rfcs/RFC-0014-shrincsplus-profile-slot-and-checker.md) | open |
| #126 | [shrincs] Add the experimental ShrincsPlusRef profile | shrincs | p0 | m | [0014](../../docs/rfcs/RFC-0014-shrincsplus-profile-slot-and-checker.md) | open |
| #127 | [harness] Add trace adapters for SHRINCS points and signer mode seal | harness | p0 | m | [0016](../../docs/rfcs/RFC-0016-traces-and-differential-conformance.md), [0012](../../docs/rfcs/RFC-0012-shrincs-baseline.md), [0013](../../docs/rfcs/RFC-0013-veinstate-and-safe-fallback.md) | open |
| #128 | [wasm] Export SHRINCS operations with volatile state controls | wasm | p0 | s | [0018](../../docs/rfcs/RFC-0018-wasm-abi-and-build.md), [0013](../../docs/rfcs/RFC-0013-veinstate-and-safe-fallback.md) | open |
| #129 | [harness] Run SHRINCS reference vectors through seal_vein | harness | p0 | m | [0017](../../docs/rfcs/RFC-0017-kat-harness-and-vector-provenance.md), [0012](../../docs/rfcs/RFC-0012-shrincs-baseline.md) | open |
| #130 | [wasm] Run full vector and trace parity through the Node host | wasm | p0 | s | [0018](../../docs/rfcs/RFC-0018-wasm-abi-and-build.md), [0016](../../docs/rfcs/RFC-0016-traces-and-differential-conformance.md) | open |
| #131 | [ci] Complete the differential job with every suite and fresh seeds | ci | p0 | m | [0021](../../docs/rfcs/RFC-0021-ci-gates-and-change-isolation.md), [0016](../../docs/rfcs/RFC-0016-traces-and-differential-conformance.md) | open |
| #132 | [lean] Implement the verification cost model and sanguine-spec cost | lean | p0 | m | [0014](../../docs/rfcs/RFC-0014-shrincsplus-profile-slot-and-checker.md), [0015](../../docs/rfcs/RFC-0015-lean-spec-architecture-and-proofs.md) | open |
| #133 | [dialysis] Audit engines against the linear-secret and side-channel rules | dialysis | p1 | m | [0004](../../docs/rfcs/RFC-0004-wholeblood-and-dialysis.md) | open |
| #134 | [shrincs] Add path-confusion, tamper, size and no-trap tests | shrincs | p0 | m | [0012](../../docs/rfcs/RFC-0012-shrincs-baseline.md), [0013](../../docs/rfcs/RFC-0013-veinstate-and-safe-fallback.md), [0006](../../docs/rfcs/RFC-0006-assay-rejection-service.md) | open |
| #135 | [harness] Map signature mismatches to components with reproduction commands | harness | p1 | s | [0016](../../docs/rfcs/RFC-0016-traces-and-differential-conformance.md) | open |
| #136 | [harness] Add the observation-has-no-effect property test | harness | p1 | s | [0006](../../docs/rfcs/RFC-0006-assay-rejection-service.md), [0005](../../docs/rfcs/RFC-0005-marrow-entropy-service.md) | open |
| #137 | [harness] Implement the shrincspl.us checker command | harness | p0 | m | [0014](../../docs/rfcs/RFC-0014-shrincsplus-profile-slot-and-checker.md) | open |
| #138 | [wasm] Add ABI misuse, entropy failure and no-trap tests | wasm | p0 | s | [0018](../../docs/rfcs/RFC-0018-wasm-abi-and-build.md) | open |

## Milestone: v0.1-M6 Benchmarks, docs, playground

Benchmark JSON for native and Wasm; site with documentation and playground deployed after all gates; v0.1.0 tagged.

| # | Title | Area | Priority | Effort | RFC | Status |
|---|---|---|---|---|---|---|
| #139 | [site] Implement the static site build program | site | p0 | m | [0020](../../docs/rfcs/RFC-0020-site-docs-and-playground.md) | open |
| #140 | [site] Implement the playground Worker and message protocol | site | p0 | m | [0020](../../docs/rfcs/RFC-0020-site-docs-and-playground.md), [0018](../../docs/rfcs/RFC-0018-wasm-abi-and-build.md) | open |
| #141 | [site] Build the playground shell with layer controls and banner | site | p0 | m | [0020](../../docs/rfcs/RFC-0020-site-docs-and-playground.md) | open |
| #142 | [site] Add ML-KEM and ML-DSA playground examples | site | p0 | m | [0020](../../docs/rfcs/RFC-0020-site-docs-and-playground.md) | open |
| #143 | [site] Add SLH-DSA and SHRINCS playground examples with state loss | site | p0 | m | [0020](../../docs/rfcs/RFC-0020-site-docs-and-playground.md), [0013](../../docs/rfcs/RFC-0013-veinstate-and-safe-fallback.md), [0014](../../docs/rfcs/RFC-0014-shrincsplus-profile-slot-and-checker.md) | open |
| #144 | [site] Add Worker protocol tests and the browser smoke test | site | p0 | m | [0020](../../docs/rfcs/RFC-0020-site-docs-and-playground.md) | open |
| #145 | [bench] Define the sanguine.bench/v1 schema and validator | bench | p0 | s | [0019](../../docs/rfcs/RFC-0019-benchmark-harness-and-schema.md) | open |
| #146 | [bench] Implement the native fixed-count runner and case catalogue | bench | p0 | m | [0019](../../docs/rfcs/RFC-0019-benchmark-harness-and-schema.md) | open |
| #147 | [bench] Implement the Node runner for Wasm cases | bench | p0 | m | [0019](../../docs/rfcs/RFC-0019-benchmark-harness-and-schema.md), [0018](../../docs/rfcs/RFC-0018-wasm-abi-and-build.md) | open |
| #148 | [bench] Implement baselines, size gates and timing warnings | bench | p0 | m | [0019](../../docs/rfcs/RFC-0019-benchmark-harness-and-schema.md) | open |
| #149 | [ci] Add the benchmark job with size gates and timing warnings | ci | p0 | s | [0021](../../docs/rfcs/RFC-0021-ci-gates-and-change-isolation.md), [0019](../../docs/rfcs/RFC-0019-benchmark-harness-and-schema.md) | open |
| #150 | [ci] Add the site job with protocol and browser tests | ci | p0 | s | [0021](../../docs/rfcs/RFC-0021-ci-gates-and-change-isolation.md), [0020](../../docs/rfcs/RFC-0020-site-docs-and-playground.md) | open |
| #151 | [ci] Add the Pages deployment workflow gated on every job | ci | p0 | s | [0021](../../docs/rfcs/RFC-0021-ci-gates-and-change-isolation.md), [0020](../../docs/rfcs/RFC-0020-site-docs-and-playground.md) | open |
| #152 | [bench] Spike: measure peak stack on Wasm | bench | p0 | m | [0019](../../docs/rfcs/RFC-0019-benchmark-harness-and-schema.md) | open |
| #153 | [bench] Record first baselines and publish results for the site | bench | p0 | s | [0019](../../docs/rfcs/RFC-0019-benchmark-harness-and-schema.md), [0020](../../docs/rfcs/RFC-0020-site-docs-and-playground.md) | open |
| #154 | [site] Add the CSP, module integrity display and accessibility checks | site | p1 | m | [0020](../../docs/rfcs/RFC-0020-site-docs-and-playground.md) | open |
| #155 | [site] Build the landing page with compatibility table and proof status | site | p1 | m | [0020](../../docs/rfcs/RFC-0020-site-docs-and-playground.md) | open |
| #156 | [site] Add the benchmark page rendered from published JSON | site | p0 | s | [0020](../../docs/rfcs/RFC-0020-site-docs-and-playground.md), [0019](../../docs/rfcs/RFC-0019-benchmark-harness-and-schema.md) | open |
| #157 | [site] Write docs: installation, services and layers | site | p1 | m | [0020](../../docs/rfcs/RFC-0020-site-docs-and-playground.md) | open |
| #158 | [site] Write docs: WholeBlood rules and the dispatch API reference | site | p1 | m | [0020](../../docs/rfcs/RFC-0020-site-docs-and-playground.md), [0004](../../docs/rfcs/RFC-0004-wholeblood-and-dialysis.md), [0003](../../docs/rfcs/RFC-0003-profile-dispatch.md) | open |
| #159 | [site] Write docs: Lean architecture and shrincspl.us notes | site | p1 | m | [0020](../../docs/rfcs/RFC-0020-site-docs-and-playground.md), [0015](../../docs/rfcs/RFC-0015-lean-spec-architecture-and-proofs.md), [0014](../../docs/rfcs/RFC-0014-shrincsplus-profile-slot-and-checker.md) | open |
| #160 | [foundations] Cut the v0.1.0 release | foundations | p1 | s | [0022](../../docs/rfcs/RFC-0022-versioning-licensing-and-release-policy.md) | open |
| #161 | [site] Add the KatReplay trace inspection example | site | p1 | m | [0020](../../docs/rfcs/RFC-0020-site-docs-and-playground.md), [0005](../../docs/rfcs/RFC-0005-marrow-entropy-service.md) | open |

## Cross-Cutting Dependencies

Dependencies that cross area boundaries: the issue on the left builds on what the issues on the right deliver.

- #4 (ci) depends on #2, #3
- #6 (foundations) depends on #5
- #10 (foundations) depends on #4
- #14 (wasm) depends on #2, #4
- #15 (lean) depends on #1
- #16 (ci) depends on #15
- #30 (harness) depends on #2
- #31 (harness) depends on #2
- #33 (dialysis) depends on #2, #11
- #34 (hash) depends on #2, #33
- #35 (hash) depends on #2, #33
- #37 (hash) depends on #2
- #38 (hash) depends on #33
- #39 (lean) depends on #31
- #40 (harness) depends on #36, #38, #39
- #41 (ci) depends on #40
- #43 (ntt) depends on #2
- #44 (ntt) depends on #2, #21, #25
- #47 (harness) depends on #26, #36, #38, #45, #46
- #48 (ci) depends on #27, #42, #47
- #51 (wasm) depends on #36, #38, #45, #46
- #52 (ci) depends on #14, #31, #50, #51
- #55 (pulse) depends on #2
- #56 (assay) depends on #2
- #57 (pulse) depends on #2
- #58 (pulse) depends on #2
- #59 (pulse) depends on #33, #56
- #60 (clot) depends on #56, #58, #59
- #61 (ci) depends on #59, #60
- #63 (dialysis) depends on #2
- #64 (dialysis) depends on #5, #59
- #65 (marrow) depends on #2, #5
- #66 (marrow) depends on #33
- #67 (marrow) depends on #5, #33
- #68 (marrow) depends on #33, #59
- #69 (assay) depends on #28
- #70 (pulse) depends on #33, #69
- #71 (assay) depends on #60, #70
- #72 (veinstate) depends on #2
- #74 (shrincs) depends on #58
- #75 (clot) depends on #5, #66, #68, #70, #73, #74
- #76 (pulse) depends on #5, #60, #64, #68, #75
- #78 (veinstate) depends on #26, #42, #66, #69, #75
- #79 (mlkem) depends on #38, #45, #57, #58
- #80 (mlkem) depends on #33
- #81 (mlkem) depends on #63
- #82 (mlkem) depends on #68, #70
- #83 (harness) depends on #66, #82
- #84 (mldsa) depends on #46, #58
- #86 (mldsa) depends on #38, #46, #57, #58, #85
- #87 (mldsa) depends on #46, #58
- #88 (mldsa) depends on #33
- #89 (mldsa) depends on #33
- #90 (mldsa) depends on #63
- #91 (slhdsa) depends on #36, #38, #58
- #93 (slhdsa) depends on #63
- #95 (slhdsa) depends on #33
- #96 (clot) depends on #65, #66, #70, #89, #90, #95
- #97 (mldsa) depends on #68, #70, #96
- #98 (harness) depends on #66, #97
- #99 (slhdsa) depends on #68, #70, #96
- #100 (harness) depends on #66, #99
- #102 (mlkem) depends on #66
- #103 (wasm) depends on #66, #69, #73
- #104 (wasm) depends on #82, #97, #99
- #105 (ci) depends on #83, #85, #98, #100, #101, #102, #104
- #108 (mldsa) depends on #66
- #109 (slhdsa) depends on #66
- #110 (harness) depends on #66, #99, #107
- #111 (slhdsa) depends on #107, #110
- #113 (harness) depends on #27, #66, #82
- #114 (harness) depends on #66, #97, #107
- #115 (shrincs) depends on #7, #31, #41
- #116 (lean) depends on #115
- #118 (shrincs) depends on #36, #91
- #119 (shrincs) depends on #57
- #121 (shrincs) depends on #95
- #122 (shrincs) depends on #95
- #123 (shrincs) depends on #95
- #124 (shrincs) depends on #68, #73, #75, #96
- #126 (shrincs) depends on #125
- #127 (harness) depends on #78, #117, #124, #126
- #128 (wasm) depends on #124
- #129 (harness) depends on #66, #115, #126
- #130 (wasm) depends on #127, #129
- #131 (ci) depends on #110, #111, #113, #114, #117, #127, #130
- #133 (dialysis) depends on #82, #97, #99, #124
- #134 (shrincs) depends on #66
- #135 (harness) depends on #111
- #136 (harness) depends on #66, #67, #82, #97, #99, #124
- #137 (harness) depends on #124, #126, #132
- #139 (site) depends on #2
- #140 (site) depends on #128
- #143 (site) depends on #126
- #145 (bench) depends on #2
- #146 (bench) depends on #82, #97, #99, #124
- #147 (bench) depends on #128
- #149 (ci) depends on #148
- #150 (ci) depends on #139, #144
- #152 (bench) depends on #104
- #153 (bench) depends on #149
- #156 (site) depends on #153
- #157 (site) depends on #66, #82, #124
- #158 (site) depends on #64, #76, #124
- #159 (site) depends on #126, #137
- #160 (foundations) depends on #105, #133, #144, #151, #153, #154, #155, #156, #157, #158, #159
