# 01 — Architecture

This section describes the parts of sanguine, what each part may depend on, how data and
capabilities flow through an operation, and which external components the project relies on.

## System context

sanguine consists of one library and five supporting programs. They share data only through files
with versioned schemas ([03 — Data model](03-data-model.md#artefact-schemas)).

```mermaid
flowchart LR
  subgraph repo["Repository"]
    lean["spec/ Lean package<br/>models, proofs, sanguine-spec"]
    lib["pkg/sanguine<br/>Blood library"]
    harness["sanguine.assay.harness<br/>conformance CLI"]
    wasm["sanguine.wasm<br/>ABI package"]
    bench["bench/<br/>runners"]
    site["site/<br/>pages and playground"]
    vectors[("vectors/<br/>locks, golden traces,<br/>SHRINCS vectors")]
  end
  nist[("NIST ACVP vectors<br/>pinned release")]
  bip[("BIP-363 reference<br/>pinned commit")]
  lean -- golden traces, fuzz cases --> vectors
  nist -- fetched and hash-checked --> vectors
  bip -- generated vectors --> vectors
  vectors --> harness
  lib --> harness
  lib --> wasm
  lib --> bench
  wasm --> bench
  wasm --> site
  bench -- sanguine.bench/v1 JSON --> site
  vectors -- replayed through Node host --> wasm
```

In prose: the Lean package produces reference outputs (golden traces and randomised cases). NIST
vectors are fetched at a pinned release and verified by hash; SHRINCS vectors are generated from
the pinned reference implementation and committed. The conformance harness links the library and
checks it against all three sources. The Wasm package wraps the library behind a C-style ABI. The
benchmark runners measure the library natively and through the Wasm module. The site embeds the
Wasm module in a playground and displays benchmark JSON. Nothing flows from Blood back into the
Lean package.

## Components

| Component | Location | Kind | Responsibility | Capabilities |
|---|---|---|---|---|
| Library | `pkg/sanguine/` | Blood package `sanguine` | All cryptography, services, typed facade | `caps: []`, no `ffi` |
| Conformance harness | `pkg/sanguine/assay/harness/` | Blood package `sanguine.assay.harness` | Known-answer runner, trace replay, differential check, shrincspl.us checker | `[.Fs, .Stdio, .Env]`, no `ffi` |
| Wasm ABI | `pkg/sanguine/wasm/` | Blood package `sanguine.wasm` | Exported `sg_*` functions, sessions, host entropy import | `caps: []`, `ffi` allowlist of symbols only |
| Wasm ABI without exports | `pkg/sanguine/wasm/abi/` | Blood package `sanguine.wasm.abi` | Status codes, records, selectors, session journal | `caps: []`, no `ffi` |
| Benchmark runners | `bench/`, `bench/host/` | Blood package `sanguine.bench`; Node ES modules | Fixed-count measurement, JSON emission | `[.Fs, .Stdio, .Env, .Clock]`, no `ffi` |
| Comparison | `bench/versus/` | Blood package `sanguine.versus`; harnesses in six other languages; Node ES modules | Measures sanguine next to other libraries. Not part of any build of the library | `[.Fs, .Stdio, .Env, .Clock]`, no `ffi` |
| Lean package | `spec/` | Lake package | Executable models, theorems, `sanguine-spec` executable | n/a |
| Site | `site/` | Static HTML, CSS, ES modules; build program in Node.js without dependencies | Landing page, documentation, playground | none |
| Examples | `examples/` | Blood package `sanguine.examples` | Programs that use the facade, run by CI and shown by the site | `[.Stdio, .Random]` |
| Gates and tools | `tools/` | Shell and Node scripts | CI gates, vector fetch | n/a |

The workspace manifest, package manifests and the directory tree are fixed by
[RFC-0002](../rfcs/RFC-0002-workspace-layout-and-zero-unsafe-policy.md#proposed-design).

## Library layering

The library is one package divided into namespaces arranged in three tiers. A namespace may depend
only on namespaces in its own tier or below. Below tier 2 the permitted edges are exactly the ones
drawn.

```mermaid
flowchart TB
  subgraph T2["Tier 2 — facade"]
    marrow["sanguine.marrow<br/>Marrow service, keygen"]
    pulse["sanguine.pulse<br/>profiles, typed values, KEM"]
    clot["sanguine.clot<br/>VeinState service, sign, verify"]
  end
  subgraph T1["Tier 1 — engines"]
    mlkem["sanguine.mlkem"]
    mldsa["sanguine.mldsa"]
    slhdsa["sanguine.slhdsa"]
    shrincs["sanguine.shrincs"]
  end
  subgraph T0["Tier 0 — kernels"]
    hash["sanguine.hash"]
    ntt["sanguine.ntt"]
    dialysis["sanguine.dialysis"]
    assay["sanguine.assay"]
    fault["sanguine.Fault"]
  end
  marrow --> pulse
  clot --> pulse
  clot --> marrow
  pulse --> mlkem & mldsa & slhdsa & shrincs
  clot --> mldsa
  clot --> slhdsa
  clot --> shrincs
  marrow --> mlkem & mldsa & slhdsa & shrincs
  shrincs --> slhdsa
  mlkem --> hash & ntt & dialysis
  mldsa --> hash & ntt & dialysis
  slhdsa --> hash & dialysis
  shrincs --> hash & dialysis
  hash --> dialysis
  T2 --> assay
```

In prose:

- **Tier 0, kernels.** `sanguine.hash` (digests, XOFs, HMAC, MGF1), `sanguine.ntt` (ring
  arithmetic and transforms), `sanguine.dialysis` (linear secret container, scrub sinks,
  constant-time helpers), `sanguine.assay` (rejection service and layers) and the root type
  `sanguine.Fault`. `hash` uses `dialysis` to wipe states. `ntt` depends on nothing.
- **Tier 1, engines.** `sanguine.mlkem`, `sanguine.mldsa`, `sanguine.slhdsa`, `sanguine.shrincs`.
  An engine takes a parameter record and explicit randomness and writes into caller-provided
  buffers. `shrincs` reuses `slhdsa` for its stateless component.
- **Tier 2, facade.** `sanguine.marrow`, `sanguine.pulse`, `sanguine.clot`. The facade owns the
  profile types, the typed keys and signatures, and the services `Marrow` and `VeinState`. The
  three namespaces depend on one another, because each service is declared where `PRD.md` section 4
  places it (`Marrow` in `marrow`, `VeinState` in `clot`) and every entry point uses the typed
  values declared in `pulse`. The diagram draws their downward edges and omits the edges among
  them.

Rules, enforced by the layering gate ([RFC-0021](../rfcs/RFC-0021-ci-gates-and-change-isolation.md)):

| Rule | Statement |
|---|---|
| LAY-1 | No namespace depends on a higher tier. |
| LAY-2 | No function in tier 0 or tier 1 has a `needs` clause. The only service declared below tier 2 is `Assay`, and tier 0 and tier 1 code never calls it. |
| LAY-3 | Library code never references `std.crypto`. Test files may, as an independent oracle. |
| LAY-4 | Functions covered by rule OT-1 ([06 — Security](06-security.md#one-time-material)) are declared `priv`. |

LAY-2 is what makes the engines directly comparable with the Lean models: both are functions of
their inputs and nothing else.

## Capability flow

An operation acquires capabilities only at the facade. The table lists every capability-bearing
entry point; everything else in the library has no `needs` clause.

| Entry point | `needs` | Why |
|---|---|---|
| `marrow.keygen` | `Marrow` | Draws key-generation seeds |
| `marrow.keygen_vein` | `Marrow`, `VeinState` | Draws the seed; enrols the new key's counter |
| `pulse.transfuse` | `Marrow` | Draws the encapsulation message |
| `clot.seal` | `Marrow` | Draws signing randomness (hedged mode) |
| `clot.seal_vein` | `Marrow`, `VeinState` | Reserves a counter; draws randomness only on the stateless path |
| `*.from_bytes`, `Context.from_bytes`, `Structure.*` | `Assay` | Reports a malformed public input |
| `pulse.absorb`, `clot.seal_deterministic`, `clot.verify`, every `to_bytes`, `expose`, `retire`, `scrub` | none | Pure functions of their arguments |

Layers are chosen by the root of the program: `main` in the harness, a test, a benchmark, or an
exported Wasm function. The library never provides a layer for itself.

### Example: SHRINCS signing with state loss

```mermaid
sequenceDiagram
  participant App as Caller (root)
  participant Clot as clot.seal_vein
  participant VS as VeinState layer
  participant M as Marrow layer
  participant Eng as shrincs engine
  App->>Clot: seal_vein(sk, message, ctx)
  Clot->>VS: reserve(key id)
  alt store healthy
    VS-->>Clot: Reserved { counter }
    Clot->>Eng: stateful sign with leaf token
    Eng-->>Clot: signature (548 to 4615 bytes)
    Clot-->>App: Sealed { path: Stateful { counter } }
  else missing, uncertain or exhausted
    VS-->>Clot: Missing | Uncertain | Exhausted
    Clot->>M: draw(ShrincsOptRand, 16 bytes)
    M-->>Clot: bytes
    Clot->>Eng: stateless sign
    Eng-->>Clot: signature (5777 bytes)
    Clot-->>App: Sealed { path: Stateless { reason } }
  end
```

In prose: `seal_vein` asks the `VeinState` layer to reserve the next counter. Only a `Reserved`
answer, which the layer may give only after it has durably advanced the counter, leads to a
stateful signature. Any other answer leads to a stateless signature, for which 16 bytes are drawn
from `Marrow`. The caller learns which path was taken from the returned `Sealed` value. No branch
of this flow can sign statefully without a fresh reservation.

### Example: decapsulation

`pulse.absorb(dk, ct)` has no `needs` clause. It calls `mlkem.derand.decaps`, which recomputes
the ciphertext, compares in constant time and selects either the real shared secret or the
implicit-rejection secret. There is no code path from the comparison to `Assay`, because a function
without `needs { Assay }` cannot call it. Malformed lengths are rejected earlier, when the caller
constructs `Ciphertext<P>` from bytes.

## Execution and concurrency model

- The library is synchronous and single-threaded per operation. It starts no tasks and holds no
  global mutable state. Blood has no mutable globals; all state lives in layers.
- Layers that hold state (`Marrow.KatReplay`, `Assay.Audit`, `VeinState.Volatile`) wrap it in
  `std.sync.Shared<std.sync.Mutex<T>>`. `VeinState` additionally requires a single writer per key
  (invariant VS-7).
- Secret keys are linear values. Two tasks cannot hold the same key; sharing a key means sharing a
  view, and signing with a SHRINCS key from two tasks at once is forbidden by VS-7.
- The Wasm module is single-threaded. The playground runs it in one Web Worker and never calls
  exports from the main thread.

## Memory model

| Rule | Statement |
|---|---|
| MEM-1 | Kernels in `hash` and `ntt` perform no heap allocation. Tests wrap them with `@budget(max_heap_allocs: 0)`. |
| MEM-2 | Engines write results into caller-provided buffers; the facade allocates exactly the output objects it returns plus linear scratch that it scrubs. |
| MEM-3 | Secret bytes live in heap cells owned by linear values, so that a secret has one authoritative location that can be wiped. Stack and register copies made by the compiler are outside this guarantee, and so is working storage that is not linear, which rule LN-6 covers by convention ([06 — Security](06-security.md#secret-lifecycle)). |
| MEM-4 | Tree hashing uses an explicit stack bounded by tree height, never recursion proportional to the number of leaves. |
| MEM-5 | The Wasm module allocates only through the toolchain's allocator; host buffers are obtained with `blood_alloc` and released with `blood_free`. |

## Build targets and artefacts

| Target | Command (normative form) | Artefact |
|---|---|---|
| Native check and test | `blood check`, `blood lint`, `blood test` at the workspace root | Pass or fail |
| Conformance harness | `blood build sanguine.assay.harness.main -o sanguine-harness` | Native executable |
| Wasm module | `blood build sanguine.wasm --target wasm32-unknown-unknown --emit cdylib --release --wasm-stack-size 1048576 -o sanguine.wasm`, with the compiler and linker variables of [RFC-0018](../rfcs/RFC-0018-wasm-abi-and-build.md#build) | `sanguine.wasm` |
| Benchmarks | `blood build sanguine.bench.main -o sanguine-bench`; `node bench/host/run.mjs` | `sanguine.bench/v1` JSON |
| Lean | `lake build` in `spec/` | Libraries and `sanguine-spec` executable |
| Examples | `blood run --release sanguine.examples.main` | Output of the four programs |
| Site | `node site/stage.mjs && node site/build.mjs` | `site/dist/` |

The Wasm command was confirmed by the link spike with LLVM 18 and 23
([RFC-0018](../rfcs/RFC-0018-wasm-abi-and-build.md#build)).

## External dependencies

Every dependency is pinned. "Reason" states why the dependency exists and why this version.

| Dependency | Version constraint | Used by | Reason |
|---|---|---|---|
| Blood toolchain | exactly 0.0.27 (tag `v0.0.27`, commit `635fdfc3b31d20361847ba01d5da6d3fd8193937`) | Library, harness, Wasm, benchmarks, examples | Implementation language. Pre-alpha: an exact pin is the only way to keep builds and diagnostics stable. `workspace.blood` records it |
| Blood standard library | shipped with 0.0.27 | All Blood packages | `std.sync`, `std.mem` volatile zeroing, `std.sys.Random` (live entropy on native), `std.json`, `std.fs` (harness only). `std.crypto` is excluded from library code (LAY-3) |
| Blood first-party package `verify` | shipped with 0.0.27 | Tests | Property tests and the model checker used by the `VeinState` layer conformance kit |
| Lean 4 | exactly `leanprover/lean4:v4.37.0` (commit `8ace68f13a4e75a6379035dc8cb6366221ca8c1d`) | `spec/` | Specification and proofs. The required arithmetic proofs were checked on this release with the core library only (`grind`, `decide +kernel`). No Mathlib, no Batteries |
| clang and wasm-ld | Clang 16 or later is the toolchain's stated minimum; CI uses the LLVM 18 packages of the runner image, which include the wasm32 backend; versions recorded in build logs | Wasm build | Required by the Blood Wasm backend (`BLOOD_CC`, `BLOOD_WASM_LD`) |
| Node.js | 24.x LTS | Wasm host harness, benchmark host, site build and tests | Runs `sanguine.wasm` outside a browser with the same WebAssembly API as the playground |
| Python | 3.11 or later, standard library only | `vectors/shrincs/generate.py` | Runs the pinned SHRINCS reference to regenerate vectors. Not needed to build or test the library |
| NIST ACVP-Server vectors | tag `v1.1.0.44` (commit `c719d09ba78c58c8a2083f0967c23fafb2e088bc`) | Known-answer tests | Official vectors for FIPS 203, 204, 205 and the hash functions. Fetched, hash-verified, not vendored |
| BIP-363 draft and reference | `SHRINCS/bips` commit `19e39029f73ff8a1b096ec67798d8d9675955406`, document version 0.2.0 | SHRINCS engine, vectors | Normative definition of SHRINCS; the reference script is vendored for vector generation with its SHA-256 recorded |
| shrincspl.us contract | `Layr-Labs/shrincs.golf` commit `717265a6f14290c18a60cbd96e591e47cb477032` | Slot occupant parameters, checker constants | Source of the reference parameter set and the verification-cost inequality |
| ajv | exactly 8.21.0 in `bench/host/package.json`, development only, with a lock file | Benchmark host | Validates `sanguine.bench/v1` documents. It implements JSON Schema draft 2020-12 and needs no install script. Not shipped |
| Playwright | exact version pinned in `site/package.json`, development only | Browser tests of the playground | Confirms that the Worker and module load in a real browser, that cancellation works and that the accessibility scan passes. Not shipped |
| GitHub Actions runner | `ubuntu-24.04` | CI | Fixed image label so tool versions change only by an explicit edit |

No runtime dependency exists for a library user beyond the Blood toolchain and its standard
library. The site ships no third-party script, font or style.

## Failure isolation

| Boundary | What crosses it | What does not |
|---|---|---|
| Caller to facade | Typed values; `Rejected`, `marrow.Error`, `Fault` | Traps: none are reachable from untrusted bytes (invariant NT-1 in [04](04-error-model.md#traps)) |
| Facade to engine | Byte views, parameter records, explicit randomness | Capabilities |
| Library to layer | Service calls with the contracts in [02](02-public-api.md#services) | Secret bytes, except `Marrow.draw` filling a caller buffer |
| Wasm module to host | Status codes, caller-allocated buffers | Typed values, panics; after a trap the host discards the instance |
| Lean to Blood | Files in `vectors/` | Code |

## Alternatives rejected at the architecture level

Detailed alternatives are in the RFCs. Two shape the whole system:

1. **One package per algorithm.** Rejected: profile types and services would have to live in a
   shared package anyway, and Blood resolves cross-package names without imports, so the split buys
   no isolation that the tier gate does not already give.
2. **Instrumented library emitting traces.** Rejected: it gives every pure function a capability
   and makes FR1 false. Replay-by-point achieves the same localisation of divergences
   ([RFC-0016](../rfcs/RFC-0016-traces-and-differential-conformance.md#alternatives-considered)).
