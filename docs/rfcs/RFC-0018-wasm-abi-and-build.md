# RFC-0018: Wasm ABI and Build

- Status: Accepted
- Authors: AbdelStark
- Created: 2026-12-30
- Target milestone: v0.1-M2 Hash and lattice core

## Summary

`sanguine.wasm` is the library compiled for `wasm32-unknown-unknown` behind a C-style interface:
22 exported functions named `sg_*`, one imported function `sg_host_entropy`, integer status codes
and caller-allocated byte buffers. This RFC fixes the package that holds the interface, the build
command, the calling convention, every export with its parameters and status codes, the session
model that carries layer state from one call to the next, the contract of the host import, the
rules after a trap, and the versioning of the interface. The first implementation step, a spike,
linked a module and confirmed the session model; its measurements are part of this RFC.

## Motivation

PRD section 3, FR10 requires the playground to run real exports of a module built from the same
commit. PRD section 5 (M2) requires trace parity on `wasm32-unknown-unknown`, and FR9 requires
benchmarks on that target. The library interface cannot cross a Wasm boundary as it is:

- Facade functions are generic over a profile type, return typed and linear values, declare
  capabilities with `needs` and failures with `fails`. A Blood `@export` function must be
  non-generic, cannot have a `fails` clause, and may need only extern services.
- Layer state lives inside a `provide` block. An export returns to the host, so the block ends and
  a replay script, an audit log or a counter store would be lost between two calls.
- PRD FR6 requires the library to contain no foreign binding, and Blood requires an `ffi` manifest
  key for every exported or imported symbol.

One document has to fix these points, because three consumers depend on the same answers: the
parity runner, the benchmark host ([RFC-0019](RFC-0019-benchmark-harness-and-schema.md)) and the
playground Worker ([RFC-0020](RFC-0020-site-docs-and-playground.md)).

## Goals

- One module that exposes every facade operation for all 20 profiles, the kernels needed for
  benchmarks, and replay of every trace point that is safe to expose.
- The same facade code as native callers; no cryptographic logic in the interface package.
- Layer selection per session: entropy Live or replay, Assay Strict or Audit, a volatile counter
  store with fault injection.
- No trap reachable from the contents of a byte buffer or from a scalar argument (NT-1 in
  [04 — Error model](../spec/04-error-model.md#traps)).
- An interface small enough to audit: one import, fixed record layouts, no strings.

## Non-Goals

- A stable interface for third parties. The interface is stability tier C
  ([09 — Release and versioning](../spec/09-release-and-versioning.md#stability-tiers)); the
  wrapper in this repository is its only supported consumer in 0.1.
- WASI, threads, shared memory, streaming (incremental) operations, an npm package.
- Protecting secrets from the host. The host can read all linear memory at any time.
- Durable state. Sessions and their counter stores end with the instance.
- Import of SHRINCS secret-key bytes. In ABI version 1 a SHRINCS key is used only by the session
  that generated it.

## Proposed Design

### Package and manifest

The interface lives in its own package, `sanguine.wasm`, in `pkg/sanguine/wasm/`
([RFC-0002](RFC-0002-workspace-layout-and-zero-unsafe-policy.md)). The library manifest
`pkg/sanguine/package.blood` therefore has no `ffi` key, which makes PRD FR6 a property of one
file that the zero-unsafe gate checks by path, and a consumer who depends on the library by git
tag receives no foreign binding. The interface package declares no capability, links no C source,
library, archive or framework, and never holds `std.Unsafe`.

The parts of the interface without an export live in a second package, `sanguine.wasm.abi`, in
`pkg/sanguine/wasm/abi/`: the status codes and the order of checks, the record encoders, the selector
tables and the session journal. It has no `ffi` key. The reason is the link step: Blood 0.0.27 passes
`--allow-undefined` to the linker of every target, a native linker refuses the flag, and so a test in
`sanguine.wasm` cannot run on native.

Manifest shape (compiled with `blood check`; the real `symbols` list holds the 22 export names of
this RFC followed by `sg_host_entropy`, written out in full, with no wildcard):

```blood
Package {
    name: "sanguine.wasm"
    version: "0.1.0"
    caps: []
    deps: [Dep { name: "sanguine" }, Dep { name: "sanguine.wasm.abi" }]
    ffi: Ffi {
        symbols: ["sg_abi_version", "sg_session_new", "sg_session_free", "sg_marrow_mode", "sg_marrow_feed", "sg_keygen", "sg_host_entropy"]
        common: Link { ld_flags: ["--allow-undefined"] }
    }
}
```

### Build

```
BLOOD_CC=clang-18 BLOOD_WASM_LD=wasm-ld-18 \
  blood build sanguine.wasm --target wasm32-unknown-unknown --emit cdylib --release \
  --wasm-stack-size 1048576 -o sanguine.wasm
```

(linked with clang and LLD 18.1.3 on the `ubuntu-24.04` runner image and 23.1.8 on macOS arm64)

| Item | Decision |
|---|---|
| Tools | Blood 0.0.27; a clang and `wasm-ld` from LLVM 18 or later with the wasm32 backend, named through `BLOOD_CC` and `BLOOD_WASM_LD`; their `--version` output is written to the build log |
| Optimisation | `--release` only. `--opt` and `--lto` stay at their defaults; changing them is a benchmark baseline update ([RFC-0019](RFC-0019-benchmark-harness-and-schema.md)) |
| Shadow stack | 1,048,576 bytes, the toolchain default, stated explicitly so that a toolchain change cannot move it silently |
| Linker flags | `--allow-undefined` only (needed for the import). `--export-memory` is added by the toolchain for this target |
| Threads | One. The module is single-threaded |
| Artefact check | `tools/wasm-host/surface.mjs sanguine.wasm` compiles the module and compares `WebAssembly.Module.imports` and `WebAssembly.Module.exports` with the tables of this RFC (WA-1) |
| Identity | The SHA-256 of the file and the commit are recorded by the `wasm` job and shown by the site ([RFC-0020](RFC-0020-site-docs-and-playground.md)) |

`--allow-undefined` would turn any accidentally undefined symbol into an import. The artefact
check is what prevents that: a module with a second import fails the `wasm` job.

Measured by the spike of [Migration / Rollout](#migration--rollout), with equal results for both
tool versions:

| Item | Observed |
|---|---|
| Import | `env.sg_host_entropy`, and no other |
| Runtime exports | `memory`, `__wasm_call_ctors`, `blood_alloc`, `blood_free`, `__blood_last_trap_ptr` |
| Session storage | A record in a `std.hot` box is read back unchanged by a later call; two sessions do not share it |
| `--wasm-stack-size` | Sets the shadow stack. It precedes the data in memory: initial memory was 131,072 bytes for a stack of 65,536, 1,114,112 for 1,048,576 and for no flag, 4,259,840 for 4,194,304. Recursion past the stack ended in the trap `memory access out of bounds` |

### Calling convention

| Blood parameter | Wasm parameters | Rule |
|---|---|---|
| `x: [u8]` | pointer `i32`, length `i32` | Read-only input. `(0, 0)` is the empty slice |
| `mut x: [u8]` | pointer `i32`, length `i32` | Output or in-place buffer; the length is its capacity |
| `x: u32` | `i32` | Unsigned; JavaScript reads results with `>>> 0` |
| `x: u64` | `i64` | A `BigInt` in JavaScript. A result is signed: `BigInt.asUintN(64, x)` gives the value. Session handles have the top bit set and are accepted in either form |
| `mut x: u32`, `mut x: u64` | pointer `i32` | Scalar output: 4 or 8 bytes, little-endian, in a block from `blood_alloc` |
| return `i32` | `i32` | Status code |

- All multi-byte integers in buffers are little-endian. Byte strings are raw bytes: no hexadecimal,
  no text, no UTF-8, no terminators.
- The host allocates every buffer with the module's `blood_alloc(size, 16)` and releases it with
  `blood_free(pointer, size)` (MEM-5). The module never returns a pointer and never keeps one
  after the call returns.
- Output sizes are known before the call: fixed sizes come from `sg_profile_sizes`, record sizes
  from this RFC. An output buffer may be larger than required; exactly the required bytes are
  written, and for variable-length outputs `written` receives the count.
- The generated entry code of every export checks its pointers before module code runs: a null
  pointer with a nonzero length, a null scalar output, or two arguments that overlap when at least
  one is writable is a trap, not a status code. This was observed on a native shared library built
  from a three-export test package (trap `assertion_failed`, module code not entered). On Wasm the
  spike observed `RuntimeError: unreachable` for a null slice of length 4, for identical and for
  partly overlapping buffers and for a null scalar output; a null slice of length 0 was accepted.
  Host obligation H-1 exists because of it.

### Status codes

The codes of [04 — Error model](../spec/04-error-model.md#wasm-status-codes) apply. This RFC adds
the precise meaning of the interface-misuse codes and the order of checks.

| Code | Set name | Meaning at this interface |
|---|---|---|
| `0` | | Success. For `sg_verify`: the signature is valid |
| `1` | | `sg_verify` only: the signature is invalid |
| `-1` to `-4` | R | `assay.Rejected` of class `Length`, `Encoding`, `Range`, `Structure`, raised by a facade constructor under the session's Assay layer |
| `-16`, `-17`, `-18` | M | `marrow.Error.Exhausted`, `.Mismatch`, `.Unavailable` |
| `-32`, `-33` | F | `Fault.LoopBound`, `Fault.GrindExhausted` |
| `-64` | | The handle names no live session, or the session is in use by a call that has not returned |
| `-65` | | An output buffer is smaller than required. Nothing was written, drawn or reserved. `written`, where the export has one, holds the required byte count |
| `-66` | | Unknown profile code, or a profile that the export does not serve |
| `-67` | | Invalid argument that module code can see: unknown selector value, a fixed-size field of the wrong length, a coefficient or an integer field outside its range (a `depth` above 255 included), a `(profile, key)` pair given to `sg_seal_vein` that the session does not hold, or a session limit exceeded |

Checks run in this order and the first failure wins: handle (`-64`), profile (`-66`), selectors,
fixed-size fields and value ranges (`-67`), output capacity (`-65`), facade constructors (R), the
operation (M, F). `sg_abi_version` and `sg_session_new` return a value, not a status.

### Selectors and records

| Selector | Values |
|---|---|
| Profile | `ProfileId.code` ([03 — Data model](../spec/03-data-model.md#profile-identifiers)) |
| Test-only record | `0x10001` to `0x10006`: the six `TOY-` records of [RFC-0016](RFC-0016-traces-and-differential-conformance.md#test-only-parameter-records), in the order of that table. Accepted in the `profile` argument of `sg_trace_point` at ids 501 to 511 only, where the package builds the record with `sanguine.slhdsa.Params.checked`; `-66` in every other place |
| Marrow mode | 0 Live (`HostMarrow`), 1 replay (`Marrow.KatReplay`) |
| Assay mode | 0 `Assay.Strict`, 1 `Assay.Audit` |
| Purpose | 1 `MlKemD`, 2 `MlKemZ`, 3 `MlKemM`, 4 `MlDsaXi`, 5 `MlDsaRnd`, 6 `SlhSkSeed`, 7 `SlhSkPrf`, 8 `SlhPkSeed`, 9 `SlhAddRnd`, 10 `ShrincsSeed`, 11 `ShrincsOptRand` |
| Structure shape | 0 unbalanced, 1 balanced |
| Signing path | 0 `Stateful`; `Stateless` with reason 1 `Missing`, 2 `Uncertain`, 3 `Exhausted`, 4 `OutOfRange` |
| Fault kind | 1 `lose`, 2 `mark_uncertain`, 3 `exhaust`, 4 `fail_next_write`, 5 `seek` (forward only) |
| Hash algorithm | 1 SHA-256, 2 SHA-512, 3 SHA3-256, 4 SHA3-512, 5 SHAKE128, 6 SHAKE256 |
| Ring, transform | Ring 1 `q = 3329`, 2 `q = 8380417`; transform 1 forward, 2 inverse, 3 pointwise multiply (ring 1 only) |
| Rejection tag | 1 `PublicKeyLength`, 2 `SecretKeyLength`, 3 `CiphertextLength`, 4 `SignatureLength`, 5 `EncapsKeyModulus`, 6 `DecapsKeyHash`, 7 `SecretKeyInconsistent`, 8 `ContextLength`, 9 `StructureShape`, 10 `StructureDepth` |

Blood enums carry no numeric values, so each mapping is an exhaustive `match` in the interface
package: adding a variant to a library enum stops the package from compiling until the table and
this RFC are extended.

| Record | Bytes | Layout |
|---|---|---|
| Sizes | 24 | `public_key`, `secret_key`, `ciphertext`, `signature_min`, `signature_max`, `seed`, each `u32`; unused fields are 0. The shared secret is 32 bytes for every ML-KEM profile |
| Draw | 16 | `purpose: u32`, `len: u32`, `offset: u64` (`marrow.Draw`) |
| Rejection | 32 | `tag: u32`, `class: u32` (1 to 4), `a: u64`, `b: u64`, `c: u64`. Tags 1 to 3: `a = got`, `b = want`. Tag 4: `a = got`, `b = min`, `c = max`. Tag 5: `a = coefficient`. Tag 8: `a = got`. Tag 9: `a = shape`. Tag 10: `a = shape`, `b = depth`. Unused slots are 0 |
| Key id | 16 | `clot.KeyId.raw`, the stateful root of a SHRINCS public key |

### Exports

`h` is a session handle. A "(n)" after a facade function is the number of profiles the export
serves; any other profile code gives `-66`.

Meta and session:

| Export | Signature | Effect | Status |
|---|---|---|---|
| `sg_abi_version` | `() -> u32` | Returns `1` | value |
| `sg_profile_sizes` | `(profile: u32, mut out: [u8]) -> i32` | Writes one Sizes record | 0, -65, -66 |
| `sg_session_new` | `() -> u64` | New session: Live entropy, Strict assay, empty store, no keys. Returns the handle, or `0` when the slot table is full or allocation was refused | value |
| `sg_session_free` | `(h: u64) -> i32` | Retires held keys, scrubs the pending script, invalidates the handle | 0, -64 |
| `sg_marrow_mode` | `(h: u64, mode: u32) -> i32` | Selects the entropy layer; scrubs and clears the pending script; clears the draw log | 0, -64, -67 |
| `sg_marrow_feed` | `(h: u64, purpose: u32, bytes: [u8]) -> i32` | Appends one script segment; valid only in replay mode | 0, -64, -67 |
| `sg_marrow_log` | `(h: u64, mut out: [u8], mut written: u32) -> i32` | Writes the Draw records of the most recent operation export; empty in Live mode | 0, -64, -65 |
| `sg_assay_mode` | `(h: u64, mode: u32) -> i32` | Selects the Assay layer; clears the audit log | 0, -64, -67 |
| `sg_assay_drain` | `(h: u64, mut out: [u8], mut written: u32) -> i32` | Writes the Rejection records since the last drain, then clears them; on `-65` nothing is cleared | 0, -64, -65 |
| `sg_vein_fault` | `(h: u64, key: [u8], kind: u32, arg: u64, mut applied: u32) -> i32` | One `VolatileControl` operation. `key` is a Key id, empty for kind 4. `arg` is the target counter for kind 5, otherwise 0. `applied` is the result of `seek`, otherwise 1. A 16-byte Key id without a record behaves as in `VolatileControl`; it is not `-67` | 0, -64, -67 |
| `sg_vein_peek` | `(h: u64, key: [u8], mut present: u32, mut counter: u64) -> i32` | `VolatileControl.peek`: `present` 1 and the next counter, or `present` 0, also for a Key id without a record | 0, -64, -67 |

Operations:

| Export | Signature | Facade calls | Layers provided | Status |
|---|---|---|---|---|
| `sg_keygen` | `(h: u64, profile: u32, mut public: [u8], mut secret: [u8]) -> i32` | `marrow.keygen` (18) | Marrow | 0, M, F, -64 to -66 |
| `sg_transfuse` | `(h: u64, profile: u32, public: [u8], mut ciphertext: [u8], mut shared: [u8]) -> i32` | `PublicKey.from_bytes`, `pulse.transfuse` (3) | Assay, Marrow | 0, R, M, F, -64 to -66 |
| `sg_absorb` | `(h: u64, profile: u32, secret: [u8], ciphertext: [u8], mut shared: [u8]) -> i32` | `SecretKey.from_bytes`, `Ciphertext.from_bytes`, `pulse.absorb` (3) | Assay | 0, R, F, -64 to -66 |
| `sg_seal` | `(h: u64, profile: u32, secret: [u8], context: [u8], message: [u8], mut signature: [u8], mut written: u32) -> i32` | `SecretKey.from_bytes`, `Context.from_bytes`, `clot.seal` (15) | Assay, Marrow | 0, R, M, F, -64 to -66 |
| `sg_seal_deterministic` | same as `sg_seal` | same, with `clot.seal_deterministic` (15) | Assay | 0, R, F, -64 to -66 |
| `sg_keygen_vein` | `(h: u64, profile: u32, shape: u32, depth: u32, mut public: [u8], mut secret: [u8], mut key: [u8]) -> i32` | `Structure.unbalanced` or `Structure.balanced`, `marrow.keygen_vein` (2) | Assay, Marrow, VeinState | 0, R, M, -64 to -67 |
| `sg_seal_vein` | `(h: u64, profile: u32, key: [u8], context: [u8], message: [u8], mut signature: [u8], mut written: u32, mut path: u32, mut counter: u64) -> i32` | `Context.from_bytes`, `clot.seal_vein` (2) | Assay, Marrow, VeinState | 0, R, M, F, -64 to -67 |
| `sg_verify` | `(h: u64, profile: u32, public: [u8], context: [u8], message: [u8], signature: [u8]) -> i32` | `PublicKey.from_bytes`, `Context.from_bytes`, `Signature.from_bytes`, `clot.verify` (17) | Assay | 0, 1, R, -64, -66 |

- `sg_absorb` returns 0 with a 32-byte secret for a well-formed ciphertext that fails
  re-encryption: implicit rejection is a result, not an error (EM-3).
- `sg_keygen_vein` writes the public key, the 82-byte secret-key encoding and the Key id, and
  keeps the key in the session. `sg_seal_vein` names the key by `profile` and `key`; a pair the
  session does not hold gives `-67`. The `signature` buffer must hold `signature_max` bytes; this
  is checked before the counter is reserved, so a short buffer never consumes a counter.
  `counter` is meaningful when `path` is 0 and is 0 otherwise.
- Three values of the tables cannot occur in ABI version 1 and stay reserved: rejection tag 7,
  because no export imports a SHRINCS secret key; tag 9, because an unknown shape selector is
  `-67`; and signing path 4, because `keygen_vein` enrols with the leaf count of the structure
  (rule EN-1).
- `sg_verify` returns a negative code when a constructor rejects an input, for example a signature
  whose length is outside the profile's range, and 1 when a well-formed signature does not verify.
- Key, ciphertext, signature and context lengths are not checked by the interface package. They go
  to the facade constructors, so that rejections and audit entries come from the same code as on
  native.

Kernels and trace replay (no session, no layer):

| Export | Signature | Effect | Status |
|---|---|---|---|
| `sg_hash` | `(alg: u32, input: [u8], mut out: [u8]) -> i32` | Algorithms 1 to 4 write the digest (32, 64, 32, 64 bytes). Algorithms 5 and 6 fill `out` | 0, -65, -67 |
| `sg_ntt` | `(ring: u32, op: u32, mut coeffs: [u8], other: [u8]) -> i32` | In place on 256 coefficients: ring 1 as `u16` (512 bytes), ring 2 as `i32` (1,024 bytes), canonical residues in `[0, q)`. `other` is the second operand for transform 3 and empty otherwise. `coeffs` and `other` are checked with `is_canonical_3329` or `is_canonical_8380417` before a kernel runs; a coefficient outside the range gives `-67` and leaves `coeffs` unchanged | 0, -67 |
| `sg_trace_point` | `(point: u32, profile: u32, input: [u8], mut out: [u8], mut written: u32) -> i32` | Runs the pure function behind one trace point. `profile` is 0 for profile-independent points | 0, F, -65, -66, -67 |

`sg_trace_point` framing: `input` is the record's `in` fields in the fixed field order of the
trace format ([RFC-0016](RFC-0016-traces-and-differential-conformance.md)), each as a `u32` byte
length followed by the bytes; an integer field is 8 bytes. An optional member that the record
omits (`addrnd` of id 510) is framed as the length `0xFFFFFFFF` with no bytes. `out` uses the
same framing for the `out` fields; a boolean is the integer 0 or 1, and an output that the
function does not select (`index` and `height` of id 605 when `selected` is 0) is not written.
When the function behind ids 602 or 604 returns `false`, the export returns 0 with `written` 0,
which the host compares with a record that expects `false`.

| Ids | Trace points, in id order |
|---|---|
| 101 to 104 | `hash.sha256.compress`, `hash.sha512.compress`, `hash.keccak.f1600`, `hash.shake.squeeze` |
| 201 to 205 | `ntt.3329.forward`, `ntt.3329.inverse`, `ntt.3329.multiply`, `ntt.8380417.forward`, `ntt.8380417.inverse` |
| 301 to 308 | `mlkem.sample_ntt`, `mlkem.sample_cbd`, `mlkem.kpke.keygen`, `mlkem.kpke.encrypt`, `mlkem.kpke.decrypt`, `mlkem.keygen`, `mlkem.encaps`, `mlkem.decaps` |
| 401 to 411 | `mldsa.expand_a`, `mldsa.expand_s`, `mldsa.expand_mask`, `mldsa.sample_in_ball`, `mldsa.power2round`, `mldsa.decompose`, `mldsa.make_hint`, `mldsa.use_hint`, `mldsa.keygen`, `mldsa.sign`, `mldsa.verify` |
| 501 to 511 | `slh.wots.chain`, `slh.wots.pkgen`, `slh.wots.pk_from_sig`, `slh.xmss.node`, `slh.xmss.pk_from_sig`, `slh.fors.node`, `slh.fors.pk_from_sig`, `slh.ht.verify`, `slh.keygen`, `slh.sign`, `slh.verify` |
| 601 to 606 | `shrincs.wotsc.grind`, `shrincs.wotsc.pk_from_sig`, `shrincs.fxmss.node`, `shrincs.fxmss.pk_from_sig`, `shrincs.leaf_select`, `shrincs.verify` |

Preconditions. The functions behind `sg_ntt` and `sg_trace_point` state lengths and value ranges
as preconditions, and a violated precondition traps: a kernel of `sanguine.ntt` does not check
that its input is canonical and may trap on a `requires` clause when it is not
([RFC-0008](RFC-0008-ring-arithmetic-and-ntt.md#invariants)), and the functions of the
conformance surface assert their lengths on entry (rule DER-1 of
[RFC-0009](RFC-0009-ml-kem.md#conformance-surface)). A host supplies these values, so the two
exports check every precondition of the function they select before they call it. When a check
fails the export returns `-67`, no kernel runs and no buffer is written (WA-3, WA-4).

| Precondition | Where | Check |
|---|---|---|
| Field length | Every fixed-size field of a point, as the catalogue of RFC-0016 gives it; `coeffs` and `other` of `sg_ntt` | Compared with the size for the point and profile |
| Polynomial modulo 3329 | `sg_ntt` ring 1; the `in` fields of ids 201 to 203 | `sanguine.ntt.is_canonical_3329` on each polynomial |
| Polynomial modulo 8380417 | `sg_ntt` ring 2; the `in` fields of ids 204 and 205; `t`, `r` and `z` of ids 405 to 408 | `sanguine.ntt.is_canonical_8380417` on each polynomial |
| Member of a fixed set or bound | Integer fields and restricted bytes: `bits`, `first` and `total` of id 104; `eta` of id 302; `kappa` of id 403; the hint bytes of id 408; the integer fields of ids 501 to 605 (a SHRINCS record names its parameter record by `profile`, and `counter` of id 605 is an 8-byte big-endian field, not an integer field) | Compared with the set or bound that the function's contract states |

`total` of id 104 is at most `2^32 - 5`, so that `written` can count the framed output, and it is compared
with the capacity of `out` before any byte is produced: a host value never sizes an allocation.

The checks are made on public data and read every element, so they add no secret-dependent
branch. `is_canonical_*` returns `false` for a window that contains `q`.

These 45 points are public functions of the conformance surface. No id exists for a function
covered by rule OT-1 ([06 — Security](../spec/06-security.md#one-time-material)): nothing reachable
through `sg_trace_point` signs at a caller-chosen position. The remaining four catalogue points are
replayed through session exports: `shrincs.keygen` through `sg_keygen_vein` in replay mode;
`shrincs.sign` through `sg_keygen_vein` on `sk[0..48]`, `sg_vein_fault` (`seek` to `counter`, or
`lose` when the record has no counter) and `sg_seal_vein`, as
[RFC-0016](RFC-0016-traces-and-differential-conformance.md#wasm-replay) describes; `shrincs.signer.step` through `sg_keygen_vein`, `sg_vein_fault`, `sg_seal_vein`
and `sg_vein_peek`; `marrow.draws` through `sg_marrow_log`.

### Host import

```blood
namespace sanguine.wasm

extern service Host {
    fn entropy(mut out: [u8]) -> i32 = "sg_host_entropy"
}

layer HostMarrow: sanguine.marrow.Marrow needs { Host } {
    fn draw(purpose: sanguine.marrow.Purpose, mut out: [u8]) fails { sanguine.marrow.Error } {
        let rc = Host.entropy(mut out)
        if rc != 0i32 {
            for i in 0..out.len() { out[i] = 0u8 }
            fail sanguine.marrow.Error.Unavailable { code: rc }
        }
    }
}
```

(compiled with `blood check`; the spike linked and ran this layer over a stand-in service)

| Aspect | Contract of `sg_host_entropy(pointer: i32, length: i32) -> i32` |
|---|---|
| Success | Fills exactly `length` bytes at `pointer` in the module's memory with unpredictable bytes and returns 0. The playground uses `crypto.getRandomValues` on a view created inside the call |
| Failure | Returns any nonzero value. The module zeroes the buffer and the operation ends with `-18`; no output is written (MR-1) |
| Forbidden | Throwing, calling any export, growing the memory, keeping the pointer |
| Calls | One per `Marrow.draw` in Live mode, in the order of the draw schedule ([RFC-0005](RFC-0005-marrow-entropy-service.md)); never in replay mode |

The loop that clears the buffer is the form of the M0 spike. From M4 the layer calls
`sanguine.dialysis.scrub_bytes(mut out)` in its place, the function RFC-0005 names for a failed
draw.

The library's `Marrow.Live` needs `std.sys.Random` and is used on native only. `HostMarrow` is a
separate layer over the import; it does not stretch, cache or mix (WA-6).

### Session model

A session is one owned record stored in a `std.hot` box; the handle is the box handle, a
generation-tagged `u64`, and `0` is never valid.

| Field | Content | Limit |
|---|---|---|
| Marrow mode, pending script | Mode; ordered segments `(purpose, bytes)` not yet consumed | 64 segments, 4,096 bytes |
| Draw log | `Draw` records of the most recent operation export | 64 records |
| Assay mode, audit log | Mode; `Rejection` values since the last drain | 256 records; when full, further rejections are not stored and status codes are unaffected |
| Store journal | Ordered events applied to the session's counter store | 4,096 events |
| Held keys | Linear SHRINCS secret keys with their profile code and Key id | 16 keys |

An operation that would exceed a limit returns `-67` and changes nothing. A session that reaches
the journal limit is replaced by a new session. `sg_keygen_vein` for a `(profile, key)` pair that
the session already holds replaces the held key and does not count against the limit. The one-time
keys are the same, because the id is derived from them. `sk_prf` has no part in the id, so it can
differ. The store answers that second enrolment with `Known`
(VS-6 of [RFC-0013](RFC-0013-veinstate-and-safe-fallback.md)).

Every export that takes `h` removes the record from its box, works on it and puts it back before
returning. A call that arrives while the record is out (re-entry from the host import) finds no
record and returns `-64`. Pattern (compiled and run on the native target):

```blood
fn put_back(h: u64, move s: Session) -> i32 {
    match std.hot.try_box_put<Session>(h, move s) { .Some(lost) => { retire_session(move lost); -64i32 }, .None => 0i32 }
}

// inside an export:
let .Some(s) = std.hot.try_box_take<Session>(h) else { return -64i32 }
provide { sanguine.clot.VeinState.Volatile, Journal } {
    replay(s.journal)
    Recorder.arm()
    // facade call; result copied to the output buffers
    for ev in Recorder.take() { s.journal.push(ev) }
}
put_back(h, move s)
```

The library creates fresh layer state in every `provide` block, so each export rebuilds what it
needs from the record:

- **Entropy.** In replay mode the export provides `Marrow.KatReplay`, feeds the pending segments,
  runs the operation, copies `ReplayControl.log()` to the draw log and removes as many segments as
  were drawn. Unconsumed segments stay pending. In Live mode it provides `Host` and `HostMarrow`.
- **Assay.** The export provides `Assay.Strict` or `Assay.Audit`; under Audit it appends
  `AuditControl.drain()` to the audit log before returning.
- **Counter store.** See the next subsection.

The "last-operation report" of a session is the draw log, the audit log and, for `sg_seal_vein`,
the `path` and `counter` outputs. ABI version 1 does not carry the payloads of `marrow.Error` or
the `Site` of `Fault.LoopBound`; native tests assert those.

### Counter store persistence

`VeinState.VolatileControl` has no operation that loads a state, by design: positioning is forward
only ([RFC-0013](RFC-0013-veinstate-and-safe-fallback.md)). The session therefore keeps a journal
and rebuilds the store by replaying it on a fresh `VeinState.Volatile` at the start of every
export that touches the store.

```blood
@derive(Copy, Eq, Show) enum Event {
    Enroll { key: sanguine.clot.KeyId, capacity: u64 }, Reserve { key: sanguine.clot.KeyId },
    Lose { key: sanguine.clot.KeyId }, MarkUncertain { key: sanguine.clot.KeyId }, Exhaust { key: sanguine.clot.KeyId },
    FailNextWrite, Seek { key: sanguine.clot.KeyId, counter: u64 },
}
service Recorder { fn arm(); fn take() -> Vec<Event>; }
layer Journal: sanguine.clot.VeinState, Recorder needs { sanguine.clot.VeinState }   // body omitted: forwards both calls, records them once armed
```

`Journal` is a pass-through layer placed in front of the volatile layer: it forwards `enroll` and
`reserve` unchanged and, once armed, records each call. Events are appended whether or not the
export succeeds, so a counter reserved by a signature that then fails stays consumed. Control
events are appended by `sg_vein_fault`. Replay costs one store operation per journal event on each
call; the journal limit bounds it. This design was compiled and run on the native target with a
stand-in store: counters stayed unique across calls and keys, exhaustion, loss, write failure and
forward-only positioning behaved as in a store driven directly.

`Event`, `Recorder`, `Journal` and `replay` live in `pkg/sanguine/wasm/abi/journal.blood`, the only file
of the two packages that calls `VeinState.enroll`: the layer forwards the call that `marrow.keygen_vein`
made, and `replay` repeats a recorded call with the recorded key and capacity. No export enrols a
key on its own, so rule EN-1 of [RFC-0013](RFC-0013-veinstate-and-safe-fallback.md#enrolment) holds
for a session as it does for a native caller. The `visibility` gate permits the token in this file,
through an `enroll` entry of `tools/gate/visibility.allow`, and in no other file of the packages
([RFC-0021](RFC-0021-ci-gates-and-change-isolation.md#visibility-checks)).

Assumption WA-A1: `VeinState.Volatile` is a deterministic function of its operation history. Test
`abi.journal.replay_equivalence` checks it.

### Secrets across the boundary

- ML-KEM, ML-DSA and SLH-DSA secret keys, shared secrets and replay segments cross as bytes in
  host-allocated buffers. The module wipes the cells it owns (LN-2); it cannot wipe host buffers.
  In replay mode `Marrow.KatReplay` copies the script and does not wipe its copy (KR-6 of
  [RFC-0005](RFC-0005-marrow-entropy-service.md)), so a script must hold test data only.
  The wrapper zero-fills them before `blood_free` (H-5).
- A copy in a JavaScript typed array is managed by the garbage collector and cannot be wiped
  reliably. A trap skips cleanup (NT-3).
- The interface makes no constant-time claim and no claim of secrecy against the host
  ([06 — Security](../spec/06-security.md#wasm-and-browser)). Keys that pass through it are
  demonstration and test keys.

### Traps, memory and host obligations

Any exception that leaves an export (`WebAssembly.RuntimeError` or a throw from the import) poisons
the instance (NT-4): the host discards it and creates a new one; all sessions, keys and counter
stores are gone. The two cases differ inside the module, and the host does not rely on either. After
a trap in entry code every export that was tried, `blood_alloc` included, trapped again. After a
throw from the import the exports kept answering, but the session of that call was lost: its
record was out of the box, so the handle gives `-64`. Memory grows on demand, is never shrunk, and has no declared maximum; a refused
growth inside an export is a trap.

| Id | Host obligation |
|---|---|
| H-1 | Every slice argument is `(0, 0)` or a live block from `blood_alloc`, distinct from every other argument of the call; scalar outputs point to live blocks |
| H-2 | No typed-array view of `memory.buffer` is kept across an export call; views are recreated after each call |
| H-3 | The import obeys its contract table |
| H-4 | After any exception from an export the instance is never called again |
| H-5 | Buffers that held secret keys, shared secrets or replay bytes are zero-filled before release |
| H-6 | One instance is used by one agent (one Worker or the Node main thread) |
| H-7 | `__wasm_call_ctors` is called once if exported, then `sg_abi_version()` is compared with the expected value before any other export |

`tools/wasm-host/sanguine.mjs` implements these obligations once: it loads the module, allocates
and frees buffers, exposes one function per export, and converts negative codes into a typed error
carrying the code. It zero-fills every buffer before release, not only those of H-5, and an entropy
source that throws becomes a nonzero return value of the import (H-3). The parity runner, the benchmark host and the playground Worker all use this
file; the site build copies it unchanged.

### Invariants

| Id | Invariant |
|---|---|
| WA-1 | The module imports exactly `sg_host_entropy`. Its `sg_*` exports are exactly the 22 of this RFC; the other exports are the toolchain runtime's: `memory`, `__wasm_call_ctors`, `blood_alloc`, `blood_free` and `__blood_last_trap_ptr` |
| WA-2 | Every status is a value of the status table, produced in the stated check order |
| WA-3 | On `-64` to `-67` no buffer is written and no session state changes, except `written` on `-65`. On every other negative code each output buffer is zero over its required length (LN-4) and scalar outputs are 0 |
| WA-4 | No byte content and no scalar argument causes a trap (NT-1). `sg_ntt` and `sg_trace_point` call a function only after its preconditions hold, so a `requires` clause of a kernel is never the first check that a host value meets |
| WA-5 | Sessions share no state. A freed handle is never valid again |
| WA-6 | In Live mode every random byte comes from the import, unmodified; the module has no other entropy source |
| WA-7 | The counter store seen by a call equals the result of applying, in order, every `enroll`, `reserve` and control operation of that session to an empty `VeinState.Volatile`. VS-1, VS-2 and VS-5 therefore hold across calls of a session |
| WA-8 | Each of the two interface packages has `caps: []`, no `std.Unsafe`, and no cryptographic logic: they validate interface arguments, select layers and call the facade |

### Failure modes

| Failure | Detection | Response |
|---|---|---|
| `blood_alloc` returns 0 | Wrapper | Wrapper throws before calling the export; the instance stays usable |
| Negative status | Return value | Wrapper zero-fills and frees its buffers and throws a typed error with the code; the session stays usable |
| Import returns nonzero | `HostMarrow` | `-18`; outputs zeroed; pending script and store unchanged |
| Trap, or exception from the import | Exception at the call site | H-4: discard the instance; the caller reports the operation as failed and re-instantiates |
| `sg_session_new` returns 0 | Return value | Wrapper throws; the host frees sessions or re-instantiates |
| Session limit reached | `-67` | Nothing changed; the host starts a new session |
| Non-canonical coefficient, or another value outside a precondition, to `sg_ntt` or `sg_trace_point` | Precondition checks in the export | `-67`; no kernel runs; buffers unchanged; the instance stays usable |
| Re-entry on a busy session | `-64` from the inner call | The outer call is unaffected |
| Unexpected `sg_abi_version` | H-7 | Wrapper refuses the module; runners exit 2; the playground reports error `abi` |
| Import or export set differs from WA-1 | `surface.mjs` | Exit 1; the `wasm` job fails |

### ABI versioning

`sg_abi_version()` returns 1. Any change to the export set, a signature, a status code, a selector
value, a record layout, a session limit or the calling convention increments it, with a changelog
line ([09 — Release and versioning](../spec/09-release-and-versioning.md#versioned-things)). The
wrapper accepts exactly one version, the one committed with it.

## Alternatives Considered

| Alternative | Why considered | Why rejected |
|---|---|---|
| Exports inside the library package | One package fewer | The library manifest would carry an `ffi` key; PRD FR6 would hold only by reading the list |
| Stateless exports: the host passes modes, script and store state on every call | No dependence on `std.hot` | The host would own the counter store, and SHRINCS keys would be re-imported on every signature, which recomputes both roots. Kept as the fallback below |
| A counter-store layer written in the interface package, with its state in the session | No replay | The playground and the parity runner would exercise a layer that is not the library's, and VS-1 to VS-7 would be implemented twice |
| A load or restore operation on `VolatileControl` | Replaces the journal | Adds a way to move a counter backwards to a service whose positioning is forward only |
| Journal entries written by the export from what it called | No recording layer | Encodes how often the facade calls `reserve`; a wrong assumption would silently reuse a counter |
| One export per profile and operation | No profile selector | More than 100 exports; every new profile changes the interface |
| JSON or text arguments | Easier to call by hand | Needs UTF-8, parsing and variable-size returns inside the module |
| A WASI target with `random_get` | Standard import | PRD names the freestanding target; a browser would need a WASI shim, and one import is easier to audit |
| Status codes for null or overlapping buffers | Matches the misuse row of the error model | Not implementable: the generated entry code traps first, and bypassing it needs `std.Unsafe` |

## Drawbacks

- Journal replay makes store-touching calls cost time proportional to the session's history, and
  limits a session to 4,096 store events.
- The host obligations H-1 to H-7 cannot be enforced by the module. A consumer that bypasses the
  wrapper can trap the instance.
- `--allow-undefined` moves a link-time check to the artefact check.
- Selector numbers, record layouts and trace-point ids are a second naming scheme that must stay
  in step with the library enums and the trace catalogue.
- Kernel and trace exports decode and validate their inputs, so their timings are upper bounds on
  kernel cost.
- Vector field mapping is implemented twice, in the harness and in the Node runner. A divergence
  shows as a parity failure, which costs investigation time.

## Migration / Rollout

1. **Spike (first Wasm issue, M0).** A package with `sg_abi_version`, `sg_session_new`,
   `sg_session_free`, `sg_marrow_mode` and one draw through `HostMarrow`. Acceptance: the build
   command links; `surface.mjs` lists one import; Node instantiates the module; state set by one
   call is seen by the next (the `std.hot` box persists); `sg_session_free` returns 0 and then
   `-64`; the import fills module memory. The issue records the compiler and linker versions, the
   import module name, the runtime export names, the effect of `--wasm-stack-size`, and what the
   instance does on a null or overlapping buffer and on a throwing import. Result: every item
   behaved as designed, so the session model stands and step 2 is not needed.
2. **Fallback, if session storage does not work on this target.** Exports become stateless: each
   call receives the modes, the replay segments and the store journal as input buffers and returns
   the draw records, rejection records and the updated journal in output buffers; SHRINCS secret
   keys cross as bytes. The journal replay, the records and the status codes are unchanged. The
   host then holds the counter history, which is acceptable only because `VeinState.Volatile` is a
   test and demonstration layer; the playground states it. This RFC is amended before the fallback
   is implemented.
3. **Growth by milestone.** The Wasm issue of a milestone adds the exports, the trace-point ids
   and the parity records for what that milestone delivers. An engine issue does not change the
   interface package. M2 brings the calling convention, `sg_abi_version`, `sg_hash`, `sg_ntt` and
   `sg_trace_point` with the hash and NTT points; M4 `sg_profile_sizes`, whose table arrives in
   M3, the session exports and the operations of the three FIPS schemes with their points; M5
   the SHRINCS operations and their points. Before all 22 exports existed, `surface.mjs` accepted a
   subset of the table and rejected a name outside it.
4. **Freeze (end of M5).** With all 22 exports present, `surface.mjs` compares against the full table and
   the version stays 1 until a change under [ABI versioning](#abi-versioning).

## Testing Strategy

Host tests run under Node 24 with `node --test` in `tools/wasm-host/`; tests named `abi.*` are
Blood tests in the package `sanguine.wasm.abi` and run on native. Names shared with
[07 — Testing strategy](../spec/07-testing-strategy.md#named-tests) keep its meaning. Two parity
tests are defined elsewhere and run in the `wasm` job: `wasm.parity.kat` in
[RFC-0017](RFC-0017-kat-harness-and-vector-provenance.md#testing-strategy), through `kat.mjs`, and
`wasm.parity.traces` in
[RFC-0016](RFC-0016-traces-and-differential-conformance.md#testing-strategy), through `check.mjs`
with `sg_trace_point` for the 45 ids and the session exports for the other four points.

| Test | Input | Expected |
|---|---|---|
| `wasm.spike.roundtrip` | Spike module | The acceptance list of rollout step 1 |
| `wasm.artifact.surface` | Built module | Imports and `sg_*` exports equal WA-1; exit 1 on one extra import |
| `wasm.abi.misuse` | Handles `0`, freed and random; each output one byte short; profile codes `0`, `0x0104`, `0xFFFF`, a SHRINCS code to `sg_keygen`, the test-only code `0x10001` to `sg_keygen` and to trace id 301, an ML-DSA code to `sg_transfuse`; mode 2; purposes 0 and 12; fault kinds 0 and 6; algorithm 7; ring 3; a 15-byte key id; `sg_ntt` and trace ids 201 and 204 with one coefficient equal to `q`, and with every coefficient at the largest value of its type | `-64`, `-65`, `-66`, `-66`, `-67` respectively; buffers unchanged; no trap |
| `wasm.abi.check_order` | One call with a bad handle, an unknown profile and a short buffer; then with the handle fixed; then with the profile fixed | `-64`, then `-66`, then `-65` |
| `wasm.abi.pointer_trap` | Raw call with overlapping buffers on a throwaway instance; the same request through the wrapper | The raw call throws and the instance is discarded; the wrapper cannot produce such a call |
| `wasm.abi.no_trap_fuzz` | Seeded random bytes, lengths and selectors to every export through the wrapper. For `sg_ntt` and for every polynomial or integer field of `sg_trace_point`, half of the cases are arbitrary words and half are valid values with one element replaced by a value outside its range | Only table codes; no exception. Every case with a value outside a precondition returns `-67` |
| `wasm.session.lifecycle` | `sg_session_free` twice; a new session after the free | 0, then `-64`; the old handle stays invalid |
| `wasm.session.isolation` | Two sessions with different modes, scripts and keys | Neither observes the other; freeing one leaves the other usable |
| `wasm.session.limits` | 65th segment; 17th key; event 4,097 | `-67`; state unchanged |
| `wasm.entropy.live` | Import that writes a counting pattern; `sg_keygen` for ML-KEM-768 | Import called with lengths 32 and 32; the key pair equals the `mlkem.keygen` record for those seeds |
| `wasm.entropy.failure` | Import returning 7 | `-18`; output buffers all zero; the next call with a working import succeeds |
| `wasm.marrow.replay` | Feed `(1, 32)`, `(2, 32)`; `sg_keygen`; then segments in the wrong order; then one segment only | Log `(1, 32, 0)`, `(2, 32, 32)` and no pending segment; `-17`; `-16`; outputs zero on both failures |
| `wasm.assay.audit` | Audit mode; `sg_transfuse` for ML-KEM-512 with a 799-byte key; the same in Strict mode | `-1` and one record: tag 1, class 1, `a = 799`, `b = 800`; `-1` and an empty drain |
| `wasm.kem.implicit_rejection` | `sg_absorb` on a tampered ciphertext vector, Audit mode | 0; the vector's rejection secret; empty audit log (AS-3) |
| `wasm.vein.journal` | `sg_keygen_vein` balanced depth 2; five `sg_seal_vein` calls | Paths 0, 0, 0, 0, 3 with counters 0 to 3; `sg_vein_peek` follows |
| `wasm.vein.faults` | Per fault kind on a fresh key | `lose`: path 1 and `present` 0. `mark_uncertain`: path 2. `exhaust`: path 3. `fail_next_write`: path 2 on this and every later call. Forward `seek`: `applied` 1. Backward `seek`: `applied` 0, counter unchanged |
| `wasm.vein.no_reuse` | Three keys in one session, interleaved calls and faults from fixed seeds | No `(key, counter)` pair appears twice with path 0 |
| `wasm.vein.short_buffer` | `sg_seal_vein` with a signature buffer one byte short | `-65`; `sg_vein_peek` shows the counter unchanged |
| `wasm.exports.coverage` | Module export list after `node --test 'tools/wasm-host/*.test.mjs'` and the parity run | Every `sg_*` export was called at least once; `sg_ntt` is reached by the host tests, because no parity input uses it |
| `wasm.sizes` | `sg_profile_sizes` for the 20 codes | Equal to [03 — Data model](../spec/03-data-model.md#profile-sizes) |
| `abi.selectors.roundtrip` | Every `Purpose`, `Rejection`, `Class`, `Path` value | Number to value to number is the identity; unknown numbers map to nothing |
| `abi.journal.replay_equivalence` | Random operation sequences from fixed seeds | A store driven directly and a store rebuilt by replay before every operation give identical results (WA-A1, WA-7) |

Runner commands: `node tools/wasm-host/kat.mjs`, `check.mjs` and `surface.mjs`, with exit codes 0
pass, 1 mismatch, 2 could not run
([04 — Error model](../spec/04-error-model.md#exit-codes-of-command-line-programs)).

## Open Questions

None.

## References

- PRD header (targets); section 3, FR1, FR6, FR9, FR10; section 5, M2 and M6.
- [02 — Public API](../spec/02-public-api.md#wasm-abi-tier-c),
  [04 — Error model](../spec/04-error-model.md#wasm-status-codes),
  [06 — Security](../spec/06-security.md#wasm-and-browser),
  [07 — Testing strategy](../spec/07-testing-strategy.md#named-tests).
- [RFC-0002](RFC-0002-workspace-layout-and-zero-unsafe-policy.md),
  [RFC-0005](RFC-0005-marrow-entropy-service.md), [RFC-0006](RFC-0006-assay-rejection-service.md),
  [RFC-0013](RFC-0013-veinstate-and-safe-fallback.md),
  [RFC-0016](RFC-0016-traces-and-differential-conformance.md),
  [RFC-0017](RFC-0017-kat-harness-and-vector-provenance.md),
  [RFC-0021](RFC-0021-ci-gates-and-change-isolation.md).
- Blood 0.0.27 toolchain documentation: the foreign-function and WebAssembly guides (`blood guide`)
  and `blood build --help`.
- WebAssembly JavaScript Interface, W3C Recommendation: `WebAssembly.Module.imports`,
  `WebAssembly.Module.exports`, `WebAssembly.Memory`.
