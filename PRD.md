PRD: sanguine — Blood-Typed Post-Quantum Crypto Library (v0.1)


Status: Draft (v0.1 MVP)
Language: Blood (pure Blood, zero std.Unsafe) + Lean 4 (executable spec & invariant proofs)
Targets: Native host and freestanding wasm32-unknown-unknown (including browser runtime)

1. Problem & Goal

Post-quantum (PQ) cryptography implementations commonly suffer from nonce or stateful one-time-key reuse, accidental security-level downgrades, forgotten secret cleanup on error paths, and hard-to-test RNG and state plumbing. During agentic development, performance optimizations can also silently break math or state-machine edge cases.
Goal: Build sanguine, a clean-room reference library in Blood covering ML-KEM (FIPS 203), ML-DSA (FIPS 204), SPHINCS+ / SLH-DSA (FIPS 205), and SHRINCS (including the compact signature variants targeted by the shrincspl.us challenge). Pair the Blood library with a Lean 4 formal specification and invariant suite in spec/ connected via shared intermediate traces and differential fuzzing, a reproducible benchmark suite, and a GitHub Pages site deployed via CI featuring developer documentation, a landing page, and an interactive browser playground running the compiled sanguine WebAssembly module. Blood's algebraic effects, linear types, and multiple dispatch enforce single-use nonces, monotonic stateful-signing counters, and algorithm profile safety at compile time and handler boundaries. Because Blood is pre-alpha, v0.1 targets spec compliance, deterministic testability, and educational clarity, not production deployment.

2. Scope


In Scope (v0.1 MVP)

• ML-KEM (FIPS 203): Keygen, encapsulation, and decapsulation for TypeO (ML-KEM-512), TypeA (ML-KEM-768), and TypeAB (ML-KEM-1024) with RhNeg (pure PQ).
• ML-DSA (FIPS 204): Pure keygen, signing (hedged and deterministic), and verification for ML-DSA-44 (TypeO), ML-DSA-65 (TypeA), and ML-DSA-87 (TypeAB), with context strings up to 255 bytes.
• SPHINCS+ / SLH-DSA (FIPS 205): Pure keygen, signing, and verification across all 12 approved parameter sets—SHA2 and SHAKE families × 128 (TypeO), 192 (TypeA), and 256 (TypeAB) × s (small signature) and f (fast signing) variants (32–64 B public keys; 7,856–49,856 B signatures).
• SHRINCS & shrincspl.us profile: SHA-256-based dual-path signing (48 B public key) pairing the compact stateful signing path (starting at 548 B up to 4,619 B) with the automatic stateless fallback path (5,777 B baseline), plus a pluggable profile slot for verified compact parameter/construction sets from shrincspl.us.
• Hash & XOF primitives: Pure-Blood SHA-2 (SHA-256, SHA-512) and Keccak-f (SHA3-256, SHA3-512, SHAKE128, SHAKE256).
• Effect-based entropy & state (Marrow, VeinState): Marrow.draw with MarrowLive and MarrowKatReplay handlers, plus a VeinState effect governing monotonic index advancement for SHRINCS stateful signing and automatic fallback to the stateless path whenever state continuity cannot be verified.
• Effect-based rejection (Assay): Assay.reject with StrictAssay and AuditAssay handlers for malformed inputs and test diagnostics.
• Linear secret lifecycle (WholeBlood & dialysis): Single-use consumption of ephemeral seeds, signing nonces, and consumed stateful leaf tokens, with explicit scrubbing via dialysis.scrub.
• Lean 4 formal spec & agentic guardrails (spec/): Executable Lean 4 models of SHA-2, Keccak-f, NTT, ML-KEM, ML-DSA, SLH-DSA, and SHRINCS state transitions; proved algebraic and state-machine invariants with zero sorry; intermediate golden trace emission; and differential fuzzing against Blood.
• Performance benchmarks (bench/): Reproducible throughput, latency, stack/memory footprint, and .wasm bundle size benchmarks across native and wasm32-unknown-unknown targets for hash, ntt, ML-KEM (3 sets), ML-DSA (3 sets), SLH-DSA (12 sets), and SHRINCS (stateful and stateless paths), exporting structured JSON snapshots for trend tracking and docs display.
• Landing page, dev docs & live browser playground (site/): Static site built and deployed to GitHub Pages via CI containing:
	• A landing page explaining sanguine's blood-type compatibility model, supported schemes, proof status, and latest CI benchmark numbers.
	• Developer documentation covering installation, effect handlers (Marrow, VeinState, Assay), linear WholeBlood / dialysis lifecycle rules, (ABO, Rh, Scheme) dispatch API reference, Lean 4 spec architecture, and shrincspl.us profile notes.
	• An interactive browser playground executing the real compiled sanguine.wasm binary (inside a Web Worker) with runnable examples for ML-KEM transfuse / absorb (including implicit rejection on tampered ciphertext), ML-DSA seal / verify, SLH-DSA signing, SHRINCS stateful signing with simulated VeinState loss triggering stateless fallback, and MarrowKatReplay deterministic trace inspection.
• Verification harness: Automated runners for FIPS 203, FIPS 204, and FIPS 205 Known-Answer Test (KAT) vectors plus SHRINCS / shrincspl.us reference and checker vectors.

Out of Scope (v0.1)

• Automated AST/MIR equivalence translation from Blood to Lean 4.
• In-browser compilation of arbitrary user-edited Blood source code (the v0.1 playground executes precompiled sanguine.wasm exports with interactive inputs, effect handler toggles, and hex/seed controls).
• Hybrid classical + PQ combiners (RhPos, e.g., X25519 + ML-KEM) — deferred to v0.2.
• Pre-hash signature modes (HashML-DSA, HashSLH-DSA) — deferred to v0.2.
• Wire protocol framing, Bitcoin script/witness serialization, TLS integration, and formal hardware side-channel verification.

3. Functional Requirements

1. Effect purity: Every cryptographic function must declare its exact side effects (/ {Marrow}, / {VeinState}, / {Assay}, or / pure); no hidden global RNG, clock, or disk state is permitted.
2. Linear secret and slot handling: Ephemeral seeds, ML-DSA signing nonces, intermediate polynomials, secret keys, and SHRINCS one-time stateful signing tokens must be linear values (WholeBlood) consumed once or retired through dialysis.scrub.
3. Safe SHRINCS fallback: If the active VeinState handler reports uncertain, missing, or exhausted state, clot.seal must automatically route signing through the stateless SHRINCS path rather than reusing a stateful index.
4. Dispatch-enforced profiles: Public functions (marrow.keygen, pulse.transfuse, pulse.absorb, clot.seal, clot.verify) must dispatch on (ABO, Rh, Scheme) types so keys, ciphertexts, and signatures cannot be mixed across algorithms or security categories.
5. FIPS 203 implicit rejection: pulse.absorb must perform implicit rejection on decapsulation mismatch rather than leaking validity via Assay.reject.
6. Zero-unsafe build: The Blood package must compile cleanly without std.Unsafe or external C FFI bindings.
7. Lean 4 proof & differential parity: spec/ must build cleanly under lake build with zero sorry placeholders and prove:
	• Forward NTT followed by inverse NTT is the identity on every polynomial ring element for both q = 3329 and q = 8380417.
	• SHRINCS state transitions are strictly monotonic, and any missing, stale, or uncertain state routes to the stateless fallback without reusing a stateful index.
	• FIPS 203 decapsulation deterministically produces the implicit-rejection key on every invalid ciphertext.
8. Agentic change isolation: spec/ is locked read-only during Blood optimization passes; every change to Blood code must match the compiled Lean 4 executable byte-for-byte on intermediate traces (NTT outputs, WOTS+/FORS nodes, MarrowKatReplay streams) and randomized differential fuzz inputs.
9. Reproducible benchmarks & regression reporting: bench/ must measure ops/sec, median/p95 latency, peak stack/linear-buffer bytes, signature/ciphertext byte sizes, and gzipped sanguine.wasm size using fixed warmup and iteration counts, emitting versioned JSON consumed by CI summaries and the docs site.
10. Real Wasm playground execution & CI deployment: The browser playground must execute real sanguine.wasm exports built from the same commit (never mocked JavaScript crypto), binding MarrowLive to Web Crypto (crypto.getRandomValues) and MarrowKatReplay / VeinState / Assay to interactive UI controls inside a Web Worker so slow hash-based schemes (SLH-DSA s sets) never block the main UI thread. GitHub Actions must build and publish site/ to GitHub Pages only after all proof, KAT, differential, and build gates succeed.

4. Module Layout

• spec/ — Lean 4 executable specifications, invariant proofs, and deterministic JSON/hex trace emitter (hash, ntt, mlkem, mldsa, slhdsa, shrincs).
• hash — Pure-Blood SHA-2 (SHA-256, SHA-512) and Keccak-f (SHA-3, SHAKE128, SHAKE256).
• ntt — Ring arithmetic and forward/inverse NTT for ML-KEM (q = 3329) and ML-DSA (q = 8380417).
• marrow — Marrow effect, handlers, and key generation across ML-KEM, ML-DSA, SLH-DSA, and SHRINCS.
• pulse — (ABO, Rh) dispatch types, ML-KEM encapsulation (transfuse), and decapsulation (absorb).
• clot — VeinState effect, unified signing/verification (seal, verify) for ML-DSA, SPHINCS+ / SLH-DSA, and SHRINCS (shrincspl.us profile).
• assay — Assay effect, handlers, KAT test runners, Lean-vs-Blood differential fuzz harness, and shrincspl.us signature-size/validity checker harness.
• dialysis — Explicit zeroization sink for linear secret values and retired state tokens.
• bench/ — Native and wasm32-unknown-unknown benchmark harness, JSON result schema, and baseline comparison script.
• site/ — Static landing page, developer docs, benchmark charts, and Web Worker browser playground hosting the compiled sanguine.wasm artifact.

5. Acceptance Criteria & Milestones

1. M1 — Lean 4 Core Spec & Proofs: spec/ builds via lake build with zero sorry, proves NTT/INTT identity (q = 3329 and q = 8380417), FIPS 203 implicit rejection, and SHRINCS monotonic fallback invariants, and emits deterministic intermediate traces.
2. M2 — Hash & Lattice Core: Blood hash and ntt pass standard SHA-2, SHA-3, SHAKE, and NTT/INTT vectors plus Lean intermediate trace parity on native and wasm32-unknown-unknown.
3. M3 — Effects, Linearity & State Safety: Negative compile tests prove unconsumed WholeBlood tokens and mismatched profile calls fail compilation; handler tests verify VeinState uncertainty forces the SHRINCS stateless path identically to spec/.
4. M4 — NIST FIPS 203 / 204 / 205 Compliance: 100% pass rate on official KAT vectors for ML-KEM (3 sets), ML-DSA (3 sets), and SLH-DSA (all 12 SHA-2 and SHAKE sets) via MarrowKatReplay with zero library edits.
5. M5 — SHRINCS, shrincspl.us & Differential CI Gate: Both stateful (548–4,619 B) and stateless (5,777 B baseline) SHRINCS paths match reference vectors and verify under shrincspl.us checker constraints, and CI enforces zero sorry, zero std.Unsafe, and byte-for-byte Lean-vs-Blood differential fuzzing.
6. M6 — Benchmarks, Docs & GitHub Pages Playground: bench/ publishes reproducible native and Wasm JSON metrics (flagging regressions above a configured threshold in CI without blocking on noisy shared-runner jitter), and GitHub Actions deploys site/ to GitHub Pages with full developer docs and working browser playground examples powered by sanguine.wasm matching the KAT vectors.

6. Key Risks & Mitigations

• Spec-to-implementation drift (no Blood-to-Lean extractor): Because Lean proves properties of spec/ rather than Blood machine code directly, a bug could enter during translation or optimization. Mitigation: Emit intermediate traces inside inner transforms (not just final outputs) and run randomized differential fuzzing with fault-injected VeinState failures on every commit.
• Moving shrincspl.us target: Community optimization loops may produce smaller unproved or newly updated stateless constructions. Mitigation: Lock the baseline SHRINCS spec behind a fixed profile type and isolate experimental shrincspl.us variants as separate dispatch profiles in both spec/ and clot.
• Pre-alpha compiler gaps & runtime speed: Hash-based schemes (SLH-DSA s sets and SHRINCS fallback) execute heavy SHA-256/SHAKE compression loops, which can freeze browser tabs. Mitigation: Keep inner compression routines isolated in hash with zero heap allocation per call, run playground calls inside a Web Worker with progress/timing readouts, and gate all optimizations by differential parity against Lean.
• Noisy CI benchmark runners: Shared GitHub-hosted runners fluctuate in CPU frequency. Mitigation: Record runner metadata alongside JSON outputs, report median and IQR across repeated runs, and keep hard CI gating on correctness/size while surfacing timing regressions as warnings.
• Side-channel timing: Neither Blood nor Lean 4 proves constant-time machine code generation across targets. Mitigation: Avoid secret-dependent branches where practical and mark v0.1 strictly non-production across both the library and playground UI.