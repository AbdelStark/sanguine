# sanguine — Specification

This file is the entry point to the specification of sanguine. It summarises the project, indexes
the specification sections and the RFCs that lock its design decisions, and points to the open
questions and the implementation roadmap. The product intent is in [`PRD.md`](PRD.md); this
corpus is the engineering specification that realises it.

## Executive summary

sanguine is a clean-room reference library for post-quantum cryptography written in Blood, with no
unsafe code and no foreign bindings, paired with a Lean 4 package that is at once executable
specification, proof carrier and test oracle. Version 0.1 covers:

- ML-KEM-512, -768, -1024 (FIPS 203);
- ML-DSA-44, -65, -87 (FIPS 204);
- SLH-DSA, all 12 approved parameter sets (FIPS 205);
- SHRINCS as defined by draft BIP-363 version 0.2.0, with a slot for experimental variants;
- the hash functions these need: SHA-256, SHA-512, SHA3-256, SHA3-512, SHAKE128, SHAKE256,
  HMAC and MGF1.

The library runs natively and as a `wasm32-unknown-unknown` module that drives a browser
playground.

**Version 0.1 is a specification-compliance and teaching artefact. It is not production
cryptography.** It has had no external review, makes no constant-time claim at machine level, and
implements one scheme that is still a draft
([06 — Security](docs/spec/06-security.md#non-production-status)).

What distinguishes the design is that the usual failure modes of such libraries are addressed by
language mechanisms and mechanical gates instead of convention:

| Failure mode | Mechanism |
|---|---|
| Reuse of one-time signature state | A state service with fail-closed counter reservations, linear leaf tokens, automatic fallback to the stateless path, and a machine-checked model of the signer |
| Mixing keys, ciphertexts or signatures of different parameter sets | Values typed by a zero-sized profile tag; entry points bounded by profile traits; misuse is a compile error |
| Secrets left in memory on error paths | Linear secret values that the compiler requires to be consumed by a scrubbing sink on every path |
| Hidden randomness and untestable plumbing | An entropy service declared in every signature that uses it, with a live layer and a strict replay layer running the same library code |
| Silent behavioural drift under optimisation | A Lean reference, committed golden traces, per-commit differential checks at inner trace points, and a gate that separates optimisation from specification change |

Correctness is argued in four independent steps
([07 — Testing strategy](docs/spec/07-testing-strategy.md#conformance-argument)): the Lean models
pass the official vectors; selected properties of the models are proved; the Blood code equals the
models byte for byte at inner trace points and end to end; and the Blood code passes the official
vectors directly.

The corpus targets the toolchain that exists, Blood 0.0.27, and records every place where that
differs from the surface `PRD.md` assumed
([00 — Overview](docs/spec/00-overview.md#reconciliation-with-the-prd)).

## How to read this corpus

1. [00 — Overview](docs/spec/00-overview.md) for scope, the reconciliation with the PRD, success
   criteria, milestones, risks and open questions.
2. [01 — Architecture](docs/spec/01-architecture.md) and [02 — Public API](docs/spec/02-public-api.md)
   for the shape of the system and its contracts.
3. The RFC for the part you are about to implement or review. Each RFC locks one decision and
   carries its own alternatives, failure modes and tests.
4. [`docs/roadmap/IMPLEMENTATION.md`](docs/roadmap/IMPLEMENTATION.md) for the issues that implement
   each part.

Sections state what is true of the system as a whole. RFCs state why a decision was taken and the
detail needed to implement it. Where an RFC is more detailed than a section, the RFC governs its
own subject; where two documents disagree, that is a defect in the corpus and is fixed by a pull
request that amends both.

## Specification sections

| Section | Contents |
|---|---|
| [00 — Overview](docs/spec/00-overview.md) | Purpose, problem statement, users, scope, non-goals, reconciliation with the PRD, requirements traceability, success criteria, milestones, assumptions, risk register, open questions |
| [01 — Architecture](docs/spec/01-architecture.md) | Components, library tiers and their dependency rules, capability flow, concurrency and memory rules, build targets, external dependencies with pins, failure isolation |
| [02 — Public API](docs/spec/02-public-api.md) | Stability tiers, the capability rows of every facade function, signatures and contracts, usage examples, the conformance surface, the Wasm ABI, command-line programs |
| [03 — Data model](docs/spec/03-data-model.md) | Profiles and identifiers, sizes, parameter records, byte encodings, linear values, service state, artefact schemas, the invariant index |
| [04 — Error model](docs/spec/04-error-model.md) | The three failure types, results that are not failures, state conditions, traps, cleanup on failure, Wasm status codes, failure modes by component, exit codes |
| [05 — Observability](docs/spec/05-observability.md) | What can be observed and through which channel, what is never recorded, reports and job summaries, how to diagnose a failure |
| [06 — Security](docs/spec/06-security.md) | Non-production status, assets, trust boundaries, adversaries, claimed and unclaimed properties, secret lifecycle, side channels, one-time material, supply chain, review checklist |
| [07 — Testing strategy](docs/spec/07-testing-strategy.md) | The conformance argument, test kinds, coverage obligations, tests required by name, invariant coverage, determinism, test data, gates per milestone |
| [08 — Performance budget](docs/spec/08-performance-budget.md) | Exact, relative and reported budgets, fixed iteration classes, the hash-call cost model, playground responsiveness, CI time targets, optimisation policy |
| [09 — Release and versioning](docs/spec/09-release-and-versioning.md) | What is versioned, stability and behavioural compatibility, deprecation, pin changes, distribution, the release checklist, repository policies |
| [10 — Glossary](docs/spec/10-glossary.md) | Project vocabulary, Blood terms, cryptographic terms, process terms |

## RFC index

Each RFC locks one decision; the last column states it. "First milestone" is the first milestone
whose exit criteria rely on the RFC (its `Target milestone` line); most RFCs keep delivering in
later milestones, as their Migration / Rollout sections say. The status line of every RFC reads
Accepted: merging the pull request that introduces the corpus is the act of acceptance, and
changing a decision afterwards takes an amendment or a successor RFC.

| RFC | Title | First milestone | Decision locked |
|---|---|---|---|
| [RFC-0001](docs/rfcs/RFC-0001-toolchain-and-language-mapping.md) | Toolchain and Language Mapping | M0 | Blood is pinned at exactly 0.0.27 and Lean at v4.37.0, core only. One table maps every PRD term to a construct that compiles under the pin. A pin changes only by a dedicated pull request. |
| [RFC-0002](docs/rfcs/RFC-0002-workspace-layout-and-zero-unsafe-policy.md) | Workspace Layout and Zero-Unsafe Policy | M0 | One workspace of five packages. The library is one package with three tiers and an allowlist of dependencies. Only `sanguine.wasm` has an `ffi` key, and it links no C code. Rules ZU-1 to ZU-8 define zero-unsafe. |
| [RFC-0003](docs/rfcs/RFC-0003-profile-dispatch.md) | Profile Dispatch | M3 | A profile is the type `Profile<A, R, S>`. Six traits bound every entry point, twenty profiles have fixed identifiers and sizes, and `seal` is three functions, one per capability row. |
| [RFC-0004](docs/rfcs/RFC-0004-wholeblood-and-dialysis.md) | WholeBlood and Dialysis | M3 | Secrets live in linear values. `WholeBlood` is the one container of secret bytes, only scrubbing sinks release them, and the compiler forces a sink on every path. |
| [RFC-0005](docs/rfcs/RFC-0005-marrow-entropy-service.md) | Marrow Entropy Service | M3 | All randomness enters through `Marrow.draw(purpose, out)`. A live layer and a strict replay layer run the same library code against a fixed draw schedule. |
| [RFC-0006](docs/rfcs/RFC-0006-assay-rejection-service.md) | Assay Rejection Service | M3 | Malformed public input is rejected only in the constructors of typed values, through `Assay.reject`, which returns a value and cannot change what is accepted. Decapsulation and verification cannot reach it. |
| [RFC-0007](docs/rfcs/RFC-0007-hash-and-xof-primitives.md) | Hash and XOF Primitives | M2 | SHA-2, Keccak, SHAKE, HMAC and MGF1 in Blood with allocation-free kernels. Hash states that saw secret data are erased. |
| [RFC-0008](docs/rfcs/RFC-0008-ring-arithmetic-and-ntt.md) | Ring Arithmetic and NTT | M2 | Division-free arithmetic on canonical residues for q = 3329 and q = 8380417, with transforms whose tables are generated from the Lean model. |
| [RFC-0009](docs/rfcs/RFC-0009-ml-kem.md) | ML-KEM (FIPS 203) | M4 | One engine driven by a parameter record, a derandomised surface mapped to the algorithms of FIPS 203, implicit rejection with no path to `Assay`, and a bound on the sampling loop. |
| [RFC-0010](docs/rfcs/RFC-0010-ml-dsa.md) | ML-DSA (FIPS 204) | M4 | One engine in pure mode. The unbounded loops of the standard are bounded and fail with a fault. Verification returns `false` for every malformed input. |
| [RFC-0011](docs/rfcs/RFC-0011-slh-dsa.md) | SLH-DSA (FIPS 205) | M4 | One generic engine over a parameter record and a hash-family switch for all 12 sets, with one-time signing kernels private and memory bounded. |
| [RFC-0012](docs/rfcs/RFC-0012-shrincs-baseline.md) | SHRINCS Baseline | M5 | SHRINCS as BIP-363 draft 0.2.0 at one pinned commit: a stateful and a stateless component under one key, with vectors generated from the pinned reference. |
| [RFC-0013](docs/rfcs/RFC-0013-veinstate-and-safe-fallback.md) | VeinState and Safe Fallback | M3 | A state service owns one counter per key. Stateful signing happens only with a counter just reserved and held as a linear token; every other answer yields a stateless signature. |
| [RFC-0014](docs/rfcs/RFC-0014-shrincsplus-profile-slot-and-checker.md) | shrincspl.us Profile Slot and Checker | M5 | A slot for SHRINCS-family profiles other than the baseline, with one experimental occupant, `ShrincsPlusRef`, admitted through a checklist and evaluated by the checker `sanguine-harness golf`. |
| [RFC-0015](docs/rfcs/RFC-0015-lean-spec-architecture-and-proofs.md) | Lean Spec Architecture and Proofs | M1 | `spec/` is a core-only Lean package with total models, eight required theorems, an axiom gate, validation against official vectors, and the `sanguine-spec` command-line contract. |
| [RFC-0016](docs/rfcs/RFC-0016-traces-and-differential-conformance.md) | Traces and Differential Conformance | M1 | Trace format `sanguine.trace/v1` with 49 trace points. Lean is the only writer of golden and generated traces; the harness replays each record through one pure Blood function and reports coverage. |
| [RFC-0017](docs/rfcs/RFC-0017-kat-harness-and-vector-provenance.md) | KAT Harness and Vector Provenance | M2 | Official vectors are fetched at a pinned commit and verified against a lock file. Vector fields map to scripted entropy, so the unmodified library runs them. Zero failures and exact skip counts are required. |
| [RFC-0018](docs/rfcs/RFC-0018-wasm-abi-and-build.md) | Wasm ABI and Build | M2 | `sanguine.wasm` exposes 22 `sg_*` exports and one entropy import, with integer status codes, caller-allocated buffers and sessions that carry layer state. |
| [RFC-0019](docs/rfcs/RFC-0019-benchmark-harness-and-schema.md) | Benchmark Harness and Schema | M6 | A runner owned by the repository with a fixed catalogue and fixed counts on both targets, writing `sanguine.bench/v1`. Sizes are gates; timings can only warn. |
| [RFC-0020](docs/rfcs/RFC-0020-site-docs-and-playground.md) | Site, Docs and Playground | M6 | A static site with no third-party resource. The playground runs the module built from the same commit in a Worker over the protocol `sanguine.playground/v1`. |
| [RFC-0021](docs/rfcs/RFC-0021-ci-gates-and-change-isolation.md) | CI Gates and Change Isolation | M0 | Three workflows, nine required jobs, gate scripts that fail closed, label-based separation of optimisation from specification change, and deployment only from a gated commit. |
| [RFC-0022](docs/rfcs/RFC-0022-versioning-licensing-and-release-policy.md) | Versioning, Licensing and Release Policy | M0 | Semantic Versioning over three stability tiers, licence Apache-2.0, and release only from a commit on which every gate and the nightly run pass. |
| [RFC-0023](docs/rfcs/RFC-0023-comparison-with-other-implementations.md) | Comparison With Other Implementations | after 0.1 | `bench/versus/` runs sanguine next to other libraries on the same inputs and compares every result byte by byte. Three lanes, separate processes in random order, intervals, and a control. Never a gate. |

## Open questions

Each open question has an owner and a resolution path; none blocks starting work. The
authoritative table is in [00 — Overview](docs/spec/00-overview.md#open-questions).

| Id | Question | Owner | Resolved by |
|---|---|---|---|
| OQ-2 | How is peak stack measured on Wasm? | AbdelStark | The stack-measurement spike in `v0.1-M6 Benchmarks, docs, playground` |
| OQ-3 | Should the ACVP revision with seed-format private keys be supported? | AbdelStark | Planning of v0.2; needs a new RFC |
| OQ-4 | Should a construction-level shrincspl.us entry be admitted to the slot? | AbdelStark | A successor to RFC-0014 after v0.1.0 |
| OQ-5 | When do official SHRINCS vectors replace generated ones? | AbdelStark | When BIP-363 publishes vectors |
| OQ-6 | What is the cadence for moving past Blood 0.0.27? | AbdelStark | Reviewed at each milestone exit |
| OQ-7 | What must a durable state layer prove before it can ship? | AbdelStark | A post-v0.1 RFC |

Statements that may turn out wrong are marked `RISK:` where they occur and collected in the
[risk register](docs/spec/00-overview.md#risk-register).

## Milestones

| Milestone | Outcome |
|---|---|
| `v0.1-M0 Foundations` | Workspace, licence, toolchain pins, CI skeleton, first gates, Wasm link spike |
| `v0.1-M1 Lean core spec and proofs` | The Lean package builds with the required theorems proved and emits deterministic golden traces |
| `v0.1-M2 Hash and lattice core` | Hash and transform kernels pass official vectors and trace parity on native and Wasm |
| `v0.1-M3 Effects, linearity, state safety` | Services, layers and the typed facade exist; compile-time guarantees and state safety are tested |
| `v0.1-M4 FIPS 203/204/205 compliance` | Zero failures on in-scope official vectors for ML-KEM, ML-DSA and SLH-DSA |
| `v0.1-M5 SHRINCS and differential gate` | SHRINCS matches reference vectors; the differential gate is required on every pull request |
| `v0.1-M6 Benchmarks, docs, playground` | Benchmark documents, site and playground deployed from a gated commit; v0.1.0 tagged |

Exit criteria are in [00 — Overview](docs/spec/00-overview.md#milestones). The issues for each
milestone are listed in [`docs/roadmap/IMPLEMENTATION.md`](docs/roadmap/IMPLEMENTATION.md).

## Conventions

- `docs/spec/` is this written specification. `spec/` is the Lean package. They are different
  directories.
- Named invariants carry a prefix and a number, for example `VS-2`; the
  [invariant index](docs/spec/03-data-model.md#invariant-index) says where each is defined.
- The key words MUST, MUST NOT, SHOULD and MAY are used as in RFC 2119.
- A change to this corpus is a pull request. A change that alters a locked decision amends the RFC
  that locked it, or adds a successor RFC, in the same pull request as the affected sections.
