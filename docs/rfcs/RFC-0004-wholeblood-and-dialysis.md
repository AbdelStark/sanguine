# RFC-0004: WholeBlood and Dialysis

- Status: Accepted
- Authors: AbdelStark
- Created: 2026-12-30
- Target milestone: v0.1-M3 Effects, linearity, state safety

## Summary

Secret material in sanguine lives in linear values. `sanguine.dialysis.WholeBlood` is the one
container of secret bytes. A linear value must be consumed exactly once, and the only consumers
that release secret bytes are sinks that first overwrite them with `std.mem.volatile_zero`. The
compiler rejects a function that can exit while holding a secret, including on a failure path.
This RFC fixes the container, the set of linear types, the sinks, the constant-time helpers, the
cleanup rules, what the guarantee covers and what it does not, and how tests observe wiping.

## Motivation

- PRD section 3, FR2 requires secret material to be linear (`WholeBlood`), consumed once or
  retired through `dialysis.scrub`. PRD section 5, M3 requires negative compile tests proving that
  an unconsumed token fails compilation.
- The usual leak is a buffer forgotten on an error path. Under Blood 0.0.27 the linear check
  covers failure exits: holding a linear value across a `?` without a registered cleanup is
  rejected, and the diagnostic points at the `?`. The leak becomes a compile error.
- Zeroization must survive optimisation. A plain loop of zero stores into a dying buffer is a dead
  store. The standard library offers `std.mem.volatile_zero` and `volatile_zero_slice`, which need
  no unsafe code.
- The guarantee is narrow. Stating its limits in the same document keeps it from being over-read.

## Goals

- G1. Every long-lived secret byte has one owner, and the owner must be consumed.
- G2. Every sink wipes with a primitive the optimiser may not remove, and only `sanguine.dialysis`
  calls that primitive.
- G3. Error paths are covered by construction.
- G4. Secret types cannot be printed, compared with `==`, copied or serialised.
- G5. Tests observe wiping without unsafe code.
- G6. The limits are explicit.

## Non-Goals

- A machine-level constant-time guarantee ([spec 06](../spec/06-security.md#side-channels)).
- Wiping registers, stack spill slots or copies made by the compiler.
- Protection against a host that reads process memory or Wasm linear memory.
- Memory locking, guard pages or encrypted storage of keys at rest.
- The meaning of `clot.LeafToken`: [RFC-0013](RFC-0013-veinstate-and-safe-fallback.md).

## Proposed Design

### Decisions

| # | Decision |
|---|---|
| 1 | `WholeBlood` owns one heap cell of fixed length. Its interface is six functions. |
| 2 | The linear set is the table under [The linear set](#the-linear-set) (LN-1). |
| 3 | Secret bytes become linear before they can be lost: written into a `zeroed` cell through `expose_mut` or `fill`, or drawn into a fresh vector and adopted with `from_bytes` in the next statement (WB-1). |
| 4 | Six sinks. They are the only code that calls `std.mem.volatile_zero` or `volatile_zero_slice` (ZU-7 in [RFC-0002](RFC-0002-workspace-layout-and-zero-unsafe-policy.md#zero-unsafe-policy)). |
| 5 | `scrub` is the private function `drain` followed by release of the cell. `drain` returns the wiped cell so that a test can look at it. |
| 6 | `pulse.SecretKey<P>` and `pulse.SharedSecret` wrap a `WholeBlood`; their `retire` functions call `dialysis.scrub`. |
| 7 | Four constant-time helpers, each marked `@overflow(wrap)`. |
| 8 | Four cleanup patterns, P1 to P4, built on `defer` and `errdefer`. |
| 9 | Secret types derive nothing. For linear types the compiler enforces this. |
| 10 | Wiping is observed at three levels: unit test, error-path test, and a check of generated code. |

### The container and the sinks

Compiled and tested with Blood 0.0.27, in development and release modes.

```blood
namespace sanguine.dialysis

pub linear struct WholeBlood { priv cell: Vec<u8> }

pub fn WholeBlood.zeroed(len: u64) -> WholeBlood { WholeBlood { cell: Vec.filled<u8>(len, 0u8) } }
pub fn WholeBlood.from_bytes(move bytes: Vec<u8>) -> WholeBlood { WholeBlood { cell: move bytes } }
pub fn WholeBlood.len(w: WholeBlood) -> u64 { w.cell.len() }
pub fn WholeBlood.expose(w: WholeBlood) -> [u8] from { w } { w.cell.view_of() }
pub fn WholeBlood.expose_mut(mut w: WholeBlood) -> [u8] from { w } { w.cell.view_of_mut() }
pub fn WholeBlood.fill(mut w: WholeBlood, f: (mut [u8]) -> () from { f }) { f(mut w.cell) }

priv fn drain(move w: WholeBlood) -> Vec<u8> {
    let WholeBlood { cell } = move w
    std.mem.volatile_zero(mut cell)
    cell
}
pub fn scrub(move w: WholeBlood) { let _ = drain(move w) }

pub fn scrub_bytes(mut b: [u8]) { std.mem.volatile_zero(mut b) }
pub fn scrub_u16(mut v: [u16]) { std.mem.volatile_zero_slice<u16>(mut v) }
pub fn scrub_i32(mut v: [i32]) { std.mem.volatile_zero_slice<i32>(mut v) }
pub fn scrub_u32(mut v: [u32]) { std.mem.volatile_zero_slice<u32>(mut v) }
pub fn scrub_u64(mut v: [u64]) { std.mem.volatile_zero_slice<u64>(mut v) }
```

| Function | Contract |
|---|---|
| `zeroed(len)` | Allocates `len` zero bytes. Allocation failure traps ([spec 04](../spec/04-error-model.md#traps)). |
| `from_bytes(move bytes)` | Takes ownership of the vector without copying. The caller no longer holds the bytes. |
| `len(w)` | The length, which is public. |
| `expose(w)` | A read view tied to `w` by `from { w }`; it cannot outlive `w`. |
| `expose_mut(mut w)` | A write view, for passing the cell to a callee that takes `mut out: [u8]` and may fail, such as `Scheme.derive` or an engine's `derand` function. Element assignment through the call result is rejected by the compiler (`invalid_place`); local writes use `fill`. |
| `fill(mut w, f)` | Runs `f` on a write view. The closure type has no `fails` clause, so `f` cannot fail. |
| `scrub(move w)` | Consumes `w`, overwrites every byte of its cell with zero through a volatile store, then releases the cell. |
| `scrub_bytes`, `scrub_u16`, `scrub_i32`, `scrub_u32`, `scrub_u64` | Overwrite the given cell with zeros in place. They accept a vector or a fixed array. They are the building blocks of every other sink and of the cleanup of non-linear working storage. |

| Id | Rule |
|---|---|
| WB-1 | Linear before loss. Library code that produces or receives secret bytes uses one of two shapes. (a) It allocates a `WholeBlood` with `zeroed` and writes through `expose_mut` or `fill`. (b) It fills a fresh vector of final length and adopts it with `from_bytes`, with every exit between allocation and adoption leaving the vector zero; the draw patterns DP-1 and DP-2 of [RFC-0005](RFC-0005-marrow-entropy-service.md#call-site-patterns) are the only uses of shape (b) in the library. Code outside the library may adopt any vector it owns. |
| WB-2 | Fixed length. No function changes the length of a cell, so a cell is never reallocated and growth leaves no stale copy. |
| WB-3 | Views stay in place. The result of `expose` is passed to a callee or read element by element. Library code does not copy it into non-linear storage. Checked by review (item 2 of the checklist in [spec 06](../spec/06-security.md#review-checklist-for-changes)). |
| WB-4 | Only `sanguine.dialysis` touches the field `cell` of a `WholeBlood`. The compiler seals the field against other packages (`sealed_field_read`) and against construction or destructuring from other namespaces (`privacy_violation`); a read from another namespace of the same package is accepted by the compiler and is forbidden by this rule. |

A failure-polymorphic `fill`, whose closure could fail, was tried first so that a fallible writer
could run inside it. The declaration compiled and every call site was rejected with
`type_argument`. `expose_mut` replaced it.

### The linear set

| Type | Holds | Created by | Sink | Sink is built on |
|---|---|---|---|---|
| `dialysis.WholeBlood` | Seeds, encapsulation messages, signing randomness, derived secret buffers | `zeroed`, `from_bytes` | `dialysis.scrub` | `std.mem.volatile_zero` |
| `pulse.SecretKey<P>` | The standard's secret-key encoding | `marrow.keygen`, `marrow.keygen_vein`, `SecretKey.from_bytes` | `SecretKey.retire` | `dialysis.scrub` |
| `pulse.SharedSecret` | 32 bytes | `pulse.transfuse`, `pulse.absorb` | `SharedSecret.retire` | `dialysis.scrub` |
| Engine workspaces: one private record per `derand` call in `mlkem`, `mldsa` and `slhdsa`, and `sanguine.shrincs.Workspace` | In `mlkem` and `mldsa`: secret, error and masking polynomials (`Vec<u16>`, `Vec<i32>`) and byte scratch. In `slhdsa`: secret chain values, tree nodes, digests and digit words. In `shrincs`: chain values and tree nodes of the stateful component. Every field is a separate heap cell | Engine code, on entry | Workspace sink, registered with `defer` | `dialysis.scrub_u16`, `scrub_i32`, `scrub_u32`, `scrub_bytes` |
| `wasm.abi.Session`, `wasm.abi.Held`, `wasm.abi.HeldKey` | The pending replay script and the SHRINCS secret keys of a Wasm session ([RFC-0018](RFC-0018-wasm-abi-and-build.md)) | `sg_session_new`, `sg_keygen_vein` | `retire_session`, `retire_held` | `dialysis.scrub_bytes`, `SecretKey.retire` |
| `clot.LeafToken` | One reserved counter; no secret bytes | `clot`, from a `Reserved` answer | One stateful signature, or a burn | Nothing to wipe |

A sink of a wrapper destructures and delegates, and a sink of an engine workspace wipes each of
its cells in place. Both shapes compiled; the second is shown with the probe's one-field record:

```blood
pub fn SecretKey.retire<P>(move sk: SecretKey<P>) {
    let SecretKey { cell } = move sk
    sanguine.dialysis.scrub(move cell)
}

linear struct SecretPolys { priv c: Vec<u16> }

fn SecretPolys.retire(move p: SecretPolys) {
    let SecretPolys { c } = move p
    sanguine.dialysis.scrub_u16(mut c)
}
```

The engine workspaces are declared by [RFC-0009](RFC-0009-ml-kem.md),
[RFC-0010](RFC-0010-ml-dsa.md), [RFC-0011](RFC-0011-slh-dsa.md) under rules SLH-7 and SLH-10, and
[RFC-0012](RFC-0012-shrincs-baseline.md#secret-values); this RFC fixes only that they are linear and how they are wiped. SLH-DSA and SHRINCS keep
their secret seeds inside the `SecretKey` cell and pass views of it. What the SLH-DSA engine
derives from the seeds while it runs, such as chain values and tree nodes, is held in its
workspace.
Working storage that is not linear, namely hash states and fixed blocks that absorb secret bytes,
is wiped with `scrub_bytes`, `scrub_u32` and `scrub_u64` under pattern P3
([RFC-0007](RFC-0007-hash-and-xof-primitives.md)).

Lifecycle rules, with the statements of [spec 06](../spec/06-security.md#secret-lifecycle):

| Id | Rule | Enforced by |
|---|---|---|
| LN-1 | Every type in the table is declared `linear`. | Review; fixtures per type |
| LN-2 | A linear secret is consumed by exactly one sink, and every sink that holds bytes overwrites them with `std.mem.volatile_zero` or `volatile_zero_slice` before releasing the cell. | Compiler (`linear_not_consumed`, `use_after_move`); ZU-7; scrub witness |
| LN-3 | A function that owns linear secrets arranges their cleanup before the first operation that can fail. | Compiler: `linear_not_consumed` at the `?` |
| LN-4 | Output buffers that may hold partial secret-derived data are zeroed on failure. | Pattern P4; `dialysis.errdefer_observed`; per-engine tests |
| LN-5 | Secret types derive nothing: no `Show`, `Eq`, `Copy` or JSON encoding. Secret bytes are compared with `dialysis.ct_eq`. | Compiler: `derive_attr`, `invalid_copy`, `trait_impl` |
| LN-6 | Secret bytes are stored in heap cells, so that there is one authoritative copy. Fixed arrays passed by value are avoided for secrets. | Review |

### Cleanup rules

`defer { .. }` runs when the enclosing function exits, on success or on failure. `errdefer { .. }`
runs only when it exits by failure. A trap runs neither (NT-3).

```blood
// P1  A secret that leaves the function on success: errdefer, then move it out.
let secret = sanguine.dialysis.WholeBlood.zeroed(sizes.secret_key)
errdefer { sanguine.dialysis.scrub(move secret) }

// P2  Scratch that never leaves: one defer covers both exits.
let seed = draw_keygen_seed(sanguine.pulse.Encoding.id<P>(), sizes.seed)?
defer { sanguine.dialysis.scrub(move seed) }

// P3  A fixed working array that absorbs secret bytes: wiped on both exits, never passed by value.
let block: [u8; 64] = [0u8; 64]
defer { sanguine.dialysis.scrub_bytes(mut block) }

// P4  A caller's output buffer that may hold partial secret-derived data (LN-4).
fn write_then_fail(mut out: [u8], ok: bool) fails { Boom } {
    errdefer { scrub_bytes(mut out) }
    for i in 0..out.len() { out[i] = 0xa5u8 }
    if !ok { fail Boom { at: 1 } }
}
```

P1 and P2 together are the body of `marrow.keygen`, listed in
[RFC-0003](RFC-0003-profile-dispatch.md#typed-values). P4 is the test function behind
`dialysis.errdefer_observed`: after a failed call the caller reads zeros, after a successful call
it reads the data.

The compiler makes P1 and P2 mandatory. Three variants of one function were compiled; `risky`
can fail:

```blood
// Rejected: [access] rejected linear_not_consumed: linear value `sk` must be consumed before scope exit
let (sk, pk) = keygen()?
let n = risky(3)?                        // reported here
Secret.retire(move sk)

// Accepted: cleanup for the failure exit, explicit retire on the success exit.
let (sk, pk) = keygen()?
errdefer { Secret.retire(move sk) }
let n = risky(3)?
Secret.retire(move sk)

// Accepted, and run: one defer retires on both exits.
let (sk, pk) = keygen()?
defer { Secret.retire(move sk) }
let n = risky(3)?
```

P3 and P4 concern storage that is not linear, so the compiler does not demand them. They are
review items, and LN-6 exists to keep such storage rare.

### What the compiler enforces

Each row is a fixture under `tests/negative/`
([RFC-0002](RFC-0002-workspace-layout-and-zero-unsafe-policy.md#negative-compile-fixtures)); all
were run against 0.0.27 as separate packages, and each produced one diagnostic with the listed
code.

| Misuse | Fixture | Diagnostic |
|---|---|---|
| A `WholeBlood` is never consumed | `linear_unconsumed_wholeblood` | `linear_not_consumed` |
| A `SecretKey` is never retired | `linear_unconsumed_secret_key` | `linear_not_consumed` |
| A `SharedSecret` is never retired | `linear_unconsumed_shared_secret` | `linear_not_consumed` |
| A secret is live across a fallible call with no cleanup registered | `secret_held_across_failure` | `linear_not_consumed` |
| A secret is moved into an `Option` that is then dropped | `secret_in_dropped_option` | `linear_not_consumed` |
| A secret is used after its sink | `secret_used_after_scrub` | `use_after_move` |
| `.clone()` on a secret | `secret_clone` | `not_copyable` |
| A linear type with `@derive(Copy)` | `secret_derive_copy` | `invalid_copy` |
| A linear type with `@derive(Show)` or `@derive(Eq)` | `secret_derive_show`, `secret_derive_eq` | `derive_attr` |
| A secret interpolated into a string | `secret_format` | `trait_impl` |
| Two secrets compared with `==` | `secret_compare` | `trait_impl` |
| A `WholeBlood` destructured outside `sanguine.dialysis` | `wholeblood_destructure_outside` | `privacy_violation` |
| The field `cell` read from another package | `wholeblood_read_cell_outside` | `sealed_field_read` |
| A secret passed to an unconstrained generic function, which could drop it | `wholeblood_into_generic` | `type_argument` |
| `drain` called from another package | `drain_outside_namespace` | `unbound_name` |

LN-5 needs no lint rule for linear types: the derive attributes themselves do not compile.

### What linearity does not guarantee

| # | Limit |
|---|---|
| L1 | Copies through views. `expose` returns bytes that code can read and copy. The compiler does not track where they go. WB-3 and review cover this. |
| L2 | Copies made by generated code. Registers, stack spill slots and vector temporaries are not wiped. |
| L3 | Traps. A trap skips `defer` and `errdefer`, so secrets live at that moment stay in memory until the process or Wasm instance is discarded. NT-1 keeps untrusted input from causing traps ([spec 04](../spec/04-error-model.md#traps)). |
| L4 | History of adopted vectors. `from_bytes` wipes the cell it adopts when scrubbed. It cannot wipe earlier cells if the vector was grown before adoption. |
| L5 | Non-linear working storage. P3 and P4 are conventions; forgetting one is not a compile error. |
| L6 | Reads inside the library package (WB-4). |
| L7 | The host. A Wasm host can read all of linear memory at any time; a debugger, a core dump or swap can expose a native process. |
| L8 | Timing. The helpers below avoid branches on secret data at source level. The compiler may still emit a branch; no measurement is made in 0.1. |
| L9 | Whether a sink ran. Linearity proves that every structured exit consumes the value through some sink. That the sink's body wipes is shown by tests and the scrub witness, not by the type system. |

### Constant-time helpers

```blood
/// 1 if a and b have equal length and equal contents, else 0. Lengths are public.
@overflow(wrap)
pub fn ct_eq(a: [u8], b: [u8]) -> u8 {
    if a.len() != b.len() { return 0u8 }
    let acc: u8 = 0u8
    for i in 0..a.len() { acc = acc | (a[i] ^ b[i]) }
    let wide: u32 = acc.to_u32()
    (((wide | (0u32 - wide)) >> 31u32) ^ 1u32).to_u8()
}

/// dst = a if bit is 1, b if bit is 0. The three views have the same public length.
@overflow(wrap)
pub fn ct_select_bytes(bit: u8, mut dst: [u8], a: [u8], b: [u8]) {
    let mask: u8 = 0u8 - (bit & 1u8)
    for i in 0..dst.len() { dst[i] = (a[i] & mask) | (b[i] & (mask ^ 0xffu8)) }
}

/// 1 if a < b, else 0.
@overflow(wrap)
pub fn ct_lt_u32(a: u32, b: u32) -> u32 {
    let wide: u64 = a.to_u64() - b.to_u64()
    (wide >> 63u64).to_u32()
}

/// 0xFFFFFFFF if the low bit of bit is 1, else 0.
@overflow(wrap)
pub fn ct_mask_u32(bit: u32) -> u32 { 0u32 - (bit & 1u32) }
```

| Helper | Used for | Precondition and response |
|---|---|---|
| `ct_eq` | Ciphertext comparison in decapsulation (MK-1 in [RFC-0009](RFC-0009-ml-kem.md)); any comparison of secret bytes (LN-5) | None. Unequal lengths return 0 at once, because lengths are public |
| `ct_select_bytes` | Selecting the shared secret or the implicit-rejection value (MK-1) | `bit` is 0 or 1 and the three views have equal length. The body reads only the low bit of `bit`, so no value of it selects a mixture of the inputs. A shorter `a` or `b` is a library defect and traps on the bounds check |
| `ct_lt_u32`, `ct_mask_u32` | Coefficient-wise conditional operations in the engines (CT-1, CT-4 in [spec 06](../spec/06-security.md#side-channels)) | None |

All four need `@overflow(wrap)`: arithmetic is checked by default, and a probe of `ct_eq` without
the attribute trapped with `integer_overflow` on `0u32 - wide`. `sanguine.ntt` depends on nothing
and does not use these helpers; its reductions are specified in
[RFC-0008](RFC-0008-ring-arithmetic-and-ntt.md).

For the review that CT-1 requires, the function list of this RFC is the four helpers above. The
sinks write zeros whatever the cell holds, and no other function of the namespace computes on the
contents of a cell.

### How tests observe wiping

Safe code cannot read memory it has released, so observation happens before release or in the
generated code.

1. Unit level, `dialysis.scrub_observed`. A test in namespace `sanguine.dialysis` calls the
   private `drain`, which performs the wipe and hands back the cell. `scrub` is `drain` plus the
   drop of the returned vector, so the test sees the bytes `scrub` leaves behind. The slice sinks
   are observed directly, since their argument stays in scope.

   ```blood
   test "dialysis.scrub_observed: drain returns an all-zero cell of the same length" {
       let w = WholeBlood.zeroed(48)
       w.fill { mut b => for i in 0..b.len() { b[i] = 0xa5u8 } }
       assert w.expose()[47] == 0xa5u8
       let cell = drain(move w)
       assert cell.len() == 48
       for i in 0..cell.len() { assert cell[i] == 0u8 }
   }
   ```

2. Error-path level, `dialysis.errdefer_observed` and `dialysis.defer_observed`. Pattern P4 on a
   caller-owned buffer: the caller inspects the buffer after a failing and after a succeeding
   call.

3. Generated-code level, the scrub witness (ZU-8). The program
   `sanguine.assay.harness.witness.main` calls each sink once on non-zero data, reads the cells
   back, and exits with status 0 only if every byte is zero. The zero-unsafe gate runs it, then
   builds it with `blood build sanguine.assay.harness.witness.main --release --emit ir` and
   requires, in the definition of each of `drain`, `scrub_bytes`, `scrub_u16`, `scrub_i32`,
   `scrub_u32` and `scrub_u64`, at least one `llvm.memset` call whose volatile flag is `i1 true`,
   and in `scrub` a call to `drain`. On the authoring machine (macOS, Apple Silicon, release mode)
   each of the six definitions contained exactly one such call, followed by an
   `asm sideeffect` barrier.

   A sink without a definition in the generated code is a violation too: the witness no longer
   calls it, or it was inlined.

RISK: the shape of the generated code is a toolchain detail. Resolution: the gate accepts one
pattern, a call of `llvm.memset` whose last argument is `i1 true`. The gate checks it on Linux
x86-64 in CI. The code for macOS on Apple Silicon and for `wasm32-unknown-unknown` was inspected
under 0.0.27 and has the same form; the gate does not build the witness for Wasm. A later change of
shape is handled by the breakage table of
[RFC-0001](RFC-0001-toolchain-and-language-mapping.md#upstream-breakage-detection-and-response).

### Failure modes

| Condition | Detected | System response |
|---|---|---|
| A function can exit while holding a linear secret | Compile time | `linear_not_consumed`; nothing is built |
| An operation fails after secrets were allocated | Run time | Registered `errdefer` and `defer` blocks wipe scratch and partial outputs; the failure then propagates unchanged |
| A trap while secrets are live | Run time | Cleanup is skipped (L3). The process or Wasm instance terminates and the host discards the instance (NT-4). sanguine persists nothing |
| Allocation failure in `zeroed` | Run time | Trap, as above |
| A sink no longer contains a volatile store after a toolchain change | Scrub witness | The zero-unsafe gate fails; the pin does not move |
| `ct_select_bytes` called with views of different lengths | Run time | Trap on the bounds check; a library defect, reachable only from library code |

## Alternatives Considered

### The standard library's secret types

`std.crypto` offers `Secret<T>`, `Wipe` and `ct_eq`. Considered because they exist and are made
for this purpose. Rejected: upstream marks `std.crypto` as pre-alpha and unaudited, and LAY-3 bans
it from library code so that sanguine's behaviour depends on code this project specifies and
tests. Tests may use it as an oracle.

### A non-linear container that wipes when it goes out of scope

Considered because it removes explicit sinks from call sites. Rejected: PRD FR2 asks for
consumption to be checked, and an implicit wipe leaves no visible point in the source where a
secret dies. A trap would skip it as well, so it buys no extra coverage.

### Public adopting constructors on the typed secrets

`SecretKey.adopt(move cell: Vec<u8>)`, callable by `marrow.keygen` across namespaces. Considered
because it is the shortest way to build a typed key outside `sanguine.pulse`. Rejected: any caller
could mint a typed key from unvalidated bytes, which breaks PD-5 in
[RFC-0003](RFC-0003-profile-dispatch.md#typed-values), and the secret would sit in a non-linear
vector between derivation and adoption, across fallible engine code, which breaks WB-1. The bridge
function `mint` keeps construction private and takes a `WholeBlood`.

### A generic `WholeBlood<T>`

Considered so that one container could hold bytes and polynomial coefficients. Rejected: the
element types besides bytes (`u16`, `i32` and `u32`) are needed only in engine workspaces, which
hold several cells and are wiped whole ([RFC-0009](RFC-0009-ml-kem.md),
[RFC-0010](RFC-0010-ml-dsa.md), [RFC-0011](RFC-0011-slh-dsa.md)), and a concrete byte container
is simpler to read and to wipe.

### Fixed arrays on the stack for all secrets

Considered because the kernels are allocation-free (MEM-1). Rejected: an array passed by value
may be copied by the compiler, and then there is no single location to wipe (LN-6). The facade
allocates; the kernels do not.

### Scanning Wasm linear memory for residue as a gate

Considered because it would observe copies made by generated code. Rejected for 0.1:
residue on the shadow stack is outside the guarantee (L2), so the scan would fail by design or need
an allowlist that defeats it.

## Drawbacks

- Every function that holds a secret carries cleanup lines.
- Each secret costs a heap allocation in the facade.
- `expose` hands out bytes; L1 is covered by review only.
- `drain` exists because of testing, and `scrub` is written in terms of it.
- The guarantee is easy to overstate. Documentation must repeat L1 to L9 wherever it mentions
  zeroization.

## Migration / Rollout

1. `sanguine.dialysis` is tier 0 and `sanguine.hash` depends on it, so the container, the sinks,
   their unit tests and the scrub witness are implemented at the start of
   `v0.1-M2 Hash and lattice core`, before the first hash kernel. The same pull request adds rule
   ZU-8 to the zero-unsafe gate; ZU-7 is in force from M0.
2. `v0.1-M3 Effects, linearity, state safety` adds the constant-time helpers with their tests,
   the typed secrets of [RFC-0003](RFC-0003-profile-dispatch.md) and the fixtures of this RFC,
   which join the `negative` job that has run since M0
   ([RFC-0021](RFC-0021-ci-gates-and-change-isolation.md#migration--rollout)).
3. The engine workspaces arrive with their engines in `v0.1-M4 FIPS 203/204/205 compliance`, and
   that of SHRINCS in `v0.1-M5 SHRINCS and differential gate`.

Nothing is migrated: no earlier secret-handling code exists.

## Testing Strategy

| Test | Input | Expected |
|---|---|---|
| `dialysis.wholeblood_api` | `zeroed(48)`; `fill` with `0xA5`; `from_bytes` of a 16-byte vector of `0x5A` | Lengths 48 and 16; reads return the written bytes; both values scrubbed |
| `dialysis.scrub_observed` | `drain` on a 48-byte cell of `0xA5`; each slice sink on a non-zero `Vec<u16>` of 256, `Vec<i32>` of 256, `[u16; 4]`, `[i32; 4]`, `[u32; 8]`, `[u64; 25]`, `[u8; 32]` | Same lengths; every element zero |
| `dialysis.errdefer_observed` | P4 with `ok = false`, then `ok = true`, on an 8-byte buffer | Failure: the call fails and the buffer is all zero. Success: the buffer holds `0xA5` |
| `dialysis.defer_observed` | The same function with `defer` | The buffer is all zero after both calls |
| `dialysis.write_view` | `scrub_bytes(mut w.expose_mut())` on a filled value | `expose` reads zeros; the value is still live and is then scrubbed |
| `dialysis.ct_eq` | Equal strings; strings differing in one bit at the first, middle and last byte; lengths 3 and 2; two empty strings | 1; 0, 0, 0; 0; 1 |
| `dialysis.ct_select_bytes` | `bit` 1, 0, `0xFF`, `0xFE` with distinct `a` and `b` | `a`, `b`, `a`, `b` |
| `dialysis.ct_lt_mask` | `ct_lt_u32` on (3, 4), (4, 4), (`0xFFFFFFFF`, 0), (0, `0xFFFFFFFF`); `ct_mask_u32` on 1 and 0 | 1, 0, 0, 1; `0xFFFFFFFF`, 0 |
| `dialysis.ct_model` | Property test with the `verify` package: random byte strings up to 64 bytes, fixed seed | `ct_eq` agrees with `==`; `ct_select_bytes` agrees with a branching model |
| `dialysis.release_mode` | All of the above with `blood test --release` | Same results; no `integer_overflow` trap |
| `negative.*` | The 16 fixtures of [What the compiler enforces](#what-the-compiler-enforces) | The listed codes |
| `gate.zero_unsafe.scrub_witness` | The witness program at the current commit | Exit status 0; each sink definition contains a volatile store |
| `gate.zero_unsafe.scrub_witness_detects` | Gate self-tests: a tree in which `scrub_bytes` is a plain loop of zero stores; `drain` without its wipe; `scrub` without `drain`; `scrub_u16` with an empty body; a witness that does not call `scrub_u64`; no witness | The gate exits 1 and names `scrub_bytes`; `drain`; `scrub`; the exit status of the witness; `scrub_u64`; the missing witness |

The behaviour in every `dialysis.*` row except `ct_model` was exercised by probe tests in both
modes; input sizes in the probe differed in places. The typed secrets are covered by
`negative.linear_unconsumed_secret_key`, `negative.linear_unconsumed_shared_secret` and the
round-trip test of [RFC-0003](RFC-0003-profile-dispatch.md#testing-strategy), in which every
secret is retired.

## Open Questions

None.

## References

- `PRD.md` section 3 (FR2, FR5), section 5 (M3), section 6 (side-channel risk).
- [spec 03 — Data model](../spec/03-data-model.md#linear-values).
- [spec 04 — Error model](../spec/04-error-model.md#cleanup-on-failure): LN-3, LN-4, NT-1 to NT-4.
- [spec 06 — Security](../spec/06-security.md#secret-lifecycle): LN-1 to LN-6, CT-1 to CT-5.
- [spec 07 — Testing strategy](../spec/07-testing-strategy.md#typing-linearity-and-services).
- [RFC-0001](RFC-0001-toolchain-and-language-mapping.md),
  [RFC-0002](RFC-0002-workspace-layout-and-zero-unsafe-policy.md),
  [RFC-0003](RFC-0003-profile-dispatch.md), [RFC-0007](RFC-0007-hash-and-xof-primitives.md),
  [RFC-0009](RFC-0009-ml-kem.md), [RFC-0010](RFC-0010-ml-dsa.md),
  [RFC-0011](RFC-0011-slh-dsa.md), [RFC-0013](RFC-0013-veinstate-and-safe-fallback.md).
- Blood 0.0.27 ownership and traps guides (`blood guide ownership`, `blood guide traps`);
  `std.mem.volatile_zero`, `std.mem.volatile_zero_slice`.
