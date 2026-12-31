# RFC-0007: Hash and XOF Primitives

- Status: Accepted
- Authors: AbdelStark
- Created: 2026-12-30
- Target milestone: v0.1-M2 Hash and lattice core

## Summary

`sanguine.hash` implements, in Blood with no foreign code, SHA-256 and SHA-512 (FIPS 180-4),
Keccak-f[1600] with SHA3-256, SHA3-512, SHAKE128 and SHAKE256 (FIPS 202), HMAC over both SHA-2
functions (RFC 2104) and MGF1 over both (RFC 8017). This RFC fixes the public interface (kernels,
incremental hashers, extendable-output objects, one-shot functions), the byte-level contracts,
the rules for erasing hash states that saw secret data (HS-1 to HS-8), the compression counter
used by cost checks, the trace points, and which official vectors are in scope. Every scheme in
the library is built on these functions and the hash-based schemes spend nearly all their time in
them, so their interface, allocation behaviour and erasure rules constrain every engine.

## Motivation

- PRD section 2 puts "Pure-Blood SHA-2 (SHA-256, SHA-512) and Keccak-f (SHA3-256, SHA3-512,
  SHAKE128, SHAKE256)" in scope, and PRD section 4 names the module `hash`.
- PRD section 5, M2 requires the module to pass standard vectors and trace parity with the Lean
  executable on native and `wasm32-unknown-unknown`.
- PRD section 6 requires inner compression routines "with zero heap allocation per call", because
  SLH-DSA and SHRINCS signing run millions of them
  ([08 — Performance budget](../spec/08-performance-budget.md#cost-model-for-hash-based-schemes)).
- FIPS 205 section 11.2 defines the SHA-2 instantiation of SLH-DSA with HMAC and MGF1, and BIP-363
  uses the same constructions. Without them SLH-DSA and SHRINCS cannot be implemented; this is
  deviation DEV-5 in [00 — Overview](../spec/00-overview.md#reconciliation-with-the-prd).
- [RFC-0009](RFC-0009-ml-kem.md) requires digests written into a caller window and an erase
  operation on every hasher, because `G` outputs the shared secret and the encryption randomness.

Scenarios: an engine hashes a secret seed and must leave no copy of the state behind; a verifier
hashes thousands of public nodes without allocating; the checker harness counts compressions of a
SHRINCS verification; a differential run localises a defect to one compression call.

## Goals

- Byte-exact agreement with the standards on every in-scope official vector and with the Lean
  model at four trace points, on both targets.
- No heap allocation in any function of the namespace.
- A form of every digest that writes into a caller buffer and erases the hash state.
- An exact count of compression calls per SHA-2 hasher.
- No `needs` clause, no `fails` clause, no reference to `std.crypto` in library code.

## Non-Goals

- Bit-oriented messages or outputs. Lengths are whole bytes.
- SHA-224, SHA-384, the truncated SHA-512 variants, SHA3-224, SHA3-384, cSHAKE, KMAC, HKDF.
- Speed beyond what clear code gives. Unrolling, lane-width tricks and platform instructions are
  later optimisations under the policy of
  [08 — Performance budget](../spec/08-performance-budget.md#optimisation-policy).
- The domain separation and tweakable-hash constructions of the schemes
  ([RFC-0009](RFC-0009-ml-kem.md), [RFC-0010](RFC-0010-ml-dsa.md), [RFC-0011](RFC-0011-slh-dsa.md),
  [RFC-0012](RFC-0012-shrincs-baseline.md)).
- A machine-level constant-time claim ([06 — Security](../spec/06-security.md#side-channels)).

## Proposed Design

### Functions and their standards

| Function | Standard | Block or rate, bytes | Output, bytes | Used by |
|---|---|---|---|---|
| SHA-256 | FIPS 180-4 section 6.2 | 64 | 32 | SLH-DSA SHA2 sets, SHRINCS |
| SHA-512 | FIPS 180-4 section 6.4 | 128 | 64 | SLH-DSA SHA2 sets of categories 3 and 5 |
| Keccak-f[1600] | FIPS 202 sections 3.2 to 3.4, 24 rounds | — | — | the four functions below |
| SHA3-256 | FIPS 202 section 6.1 | 136 | 32 | ML-KEM `H` |
| SHA3-512 | FIPS 202 section 6.1 | 72 | 64 | ML-KEM `G` |
| SHAKE128 | FIPS 202 section 6.2 | 168 | any | ML-KEM and ML-DSA matrix expansion |
| SHAKE256 | FIPS 202 section 6.2 | 136 | any | ML-KEM `PRF`, `J`; ML-DSA; SLH-DSA SHAKE sets |
| HMAC-SHA-256, HMAC-SHA-512 | RFC 2104 section 2, the construction of FIPS 198-1 | 64, 128 | 32, 64 | `PRF_msg` of FIPS 205 section 11.2; BIP-363 |
| MGF1-SHA-256, MGF1-SHA-512 | RFC 8017 appendix B.2.1 | — | any | `H_msg` of FIPS 205 section 11.2; BIP-363 |

### Public interface

```blood
namespace sanguine.hash

// Kernels
pub fn sha256_compress(mut state: [u32; 8], block: [u8]) requires block.len() == 64
pub fn sha512_compress(mut state: [u64; 8], block: [u8]) requires block.len() == 128
pub fn keccak_f1600(mut state: [u64; 25])

// Incremental SHA-2. Sha512 has the same seven functions with [u64; 8], a 128-byte buffer
// and a 64-byte digest.
pub struct Sha256 { priv state: [u32; 8], priv buf: [u8; 64], priv buf_len: u64, priv total: u64, priv blocks: u64 }
pub fn Sha256.new() -> Sha256
pub fn Sha256.update(mut h: Sha256, data: [u8])
pub fn Sha256.finish(mut h: Sha256) -> [u8; 32]
pub fn Sha256.finish_into(mut h: Sha256, mut out: [u8]) requires out.len() <= 32
pub fn Sha256.fork(h: Sha256) -> Sha256
pub fn Sha256.compressions(h: Sha256) -> u64
pub fn Sha256.wipe(mut h: Sha256)

// Extendable output. Shake128 has the same four functions.
pub struct Shake256 { priv s: Sponge }
pub fn Shake256.new() -> Shake256
pub fn Shake256.absorb(mut x: Shake256, data: [u8])
pub fn Shake256.squeeze(mut x: Shake256, mut out: [u8])
pub fn Shake256.wipe(mut x: Shake256)

// Incremental SHA-3. Sha3_512 has the same five functions with a 64-byte digest.
pub struct Sha3_256 { priv s: Sponge }
pub fn Sha3_256.new() -> Sha3_256
pub fn Sha3_256.update(mut h: Sha3_256, data: [u8])
pub fn Sha3_256.finish(mut h: Sha3_256) -> [u8; 32]
pub fn Sha3_256.finish_into(mut h: Sha3_256, mut out: [u8]) requires out.len() <= 32
pub fn Sha3_256.wipe(mut h: Sha3_256)

// HMAC. HmacSha512 has the same five functions with a 64-byte tag.
pub struct HmacSha256 { priv inner: Sha256, priv outer: Sha256 }
pub fn HmacSha256.new(key: [u8]) -> HmacSha256
pub fn HmacSha256.update(mut m: HmacSha256, data: [u8])
pub fn HmacSha256.finish_into(mut m: HmacSha256, mut out: [u8]) requires out.len() <= 32
pub fn HmacSha256.compressions(m: HmacSha256) -> u64
pub fn HmacSha256.wipe(mut m: HmacSha256)

// One-shot, value form: public data only
pub fn sha256(data: [u8]) -> [u8; 32]
pub fn sha512(data: [u8]) -> [u8; 64]
pub fn sha3_256(data: [u8]) -> [u8; 32]
pub fn sha3_512(data: [u8]) -> [u8; 64]

// One-shot, writing form: erases its internal state before returning
pub fn sha256_into(data: [u8], mut out: [u8]) requires out.len() <= 32
pub fn sha512_into(data: [u8], mut out: [u8]) requires out.len() <= 64
pub fn sha3_256_into(data: [u8], mut out: [u8]) requires out.len() <= 32
pub fn sha3_512_into(data: [u8], mut out: [u8]) requires out.len() <= 64
pub fn shake128(data: [u8], mut out: [u8])
pub fn shake256(data: [u8], mut out: [u8])
pub fn hmac_sha256(key: [u8], data: [u8], mut out: [u8]) requires out.len() <= 32
pub fn hmac_sha512(key: [u8], data: [u8], mut out: [u8]) requires out.len() <= 64
pub fn mgf1_sha256(seed: [u8], mut out: [u8])
pub fn mgf1_sha512(seed: [u8], mut out: [u8])
```

`Sponge` is a private struct (25 lanes, rate, domain suffix, position, phase) shared by the two
XOF types and the two SHA-3 types. It is not public, so a caller cannot build a sponge with a
rate and suffix that no standard defines. The sponge types have neither `fork` nor a counter, and
HMAC has no `fork`: no caller in the library needs them.

No function has a `needs` or a `fails` clause (LAY-2). Functions are called in qualified form,
`Sha256.update(mut h, data)`. SHA-256 with its hasher, the sponge with both XOF types, `Sha3_256`,
`finish_into`, `sha256_into` and `sha3_512_into` were compiled in these shapes with Blood 0.0.27
and agree with `std.crypto` on every message length from 0 to 199 bytes (SHA-256) and 0 to 299
bytes (the sponge functions).
That covers kernels on fixed arrays, fields passed as `mut` views
(`sha256_compress(mut h.state, h.buf)`), `requires` clauses on lengths, a private struct inside
public ones, budgeted wrappers, and wipes of fields through functions with the bodies that
[RFC-0004](RFC-0004-wholeblood-and-dialysis.md) gives its sinks (`scrub_u32(mut h.state)`,
`scrub_bytes(mut h.buf)`, `scrub_u64` on the lanes).

### Contracts

| Function | Precondition | Effect |
|---|---|---|
| `sha256_compress`, `sha512_compress` | Block of exactly one block length | `state` becomes the next chaining value (FIPS 180-4 sections 6.2.2, 6.4.2). No padding, no length handling |
| `keccak_f1600` | none | Applies the 24 rounds to the 25 lanes in place |
| `new` | none | A hasher in the initial state of the standard with counter 0 |
| `update`, `absorb` | Total input below 2^61 bytes for SHA-2. `absorb` only before the first `squeeze` | Appends `data`. Any split of a message into calls gives the same result as one call |
| `finish` | none | Pads, returns the digest and resets the hasher to the initial state. Gives no erasure guarantee |
| `finish_into` | `out` no longer than the digest | Pads, writes the leading `out.len()` bytes of the digest, then erases and resets the hasher (HS-3). `out.len() == 0` is allowed and only erases |
| `squeeze` | none | On the first call pads and switches to the squeezing phase. Writes the next `out.len()` output bytes. Any split of the output into calls gives the same bytes as one call |
| `fork` | none | A copy of chaining state, buffer and length with counter 0. The original is unchanged |
| `compressions` | none | Compression calls executed through this value since `new` or `fork` (HS-7). `finish`, `finish_into` and `wipe` do not reset it |
| `wipe` | none | Overwrites state and buffer through the sinks `scrub_u32` or `scrub_u64` and `scrub_bytes` of `sanguine.dialysis`, then resets to the initial state |
| `HmacSha256.new` | Any key length | Keys longer than the block are hashed first; shorter keys are zero-padded. The padded key block is erased before returning |
| `mgf1_*` | none | Writes the leading `out.len()` bytes of `Hash(seed ‖ C(0)) ‖ Hash(seed ‖ C(1)) ‖ ...` with `C(i)` the 4-byte big-endian counter |
| Writing one-shots | `out` no longer than the digest where one exists | Equal to the incremental sequence `new`, one `update` or `absorb`, `finish_into` or `squeeze` and `wipe` |

Truncation by `finish_into` and the writing one-shots is the `Trunc_n` of FIPS 205 section 11.2
and the tag truncation of the HMAC vectors.

Preconditions are on lengths only. A violated `requires` clause (trap `requires_violation`, which
names the caller), `absorb` after `squeeze` or HMAC after its erasure (a failed `assert`) is a
defect in the calling engine. Lengths at call sites are constants or come from parameter records,
never from untrusted bytes, so no input can reach these traps (NT-1). Exports that pass host-chosen lengths validate
them first ([RFC-0018](RFC-0018-wasm-abi-and-build.md)). After `finish`, `finish_into` or `wipe`
a hasher is in its initial state and may be used again; no value of these types is ever in a
state where a call returns a wrong digest. An HMAC value is the exception: its key is erased with
the rest, so it cannot be used again. A second `finish_into` is a defect in the calling engine and
fails an `assert`, since the outer hasher of a keyed value has absorbed exactly one block.

### Invariants

| Id | Invariant | Enforced by |
|---|---|---|
| HS-1 | Byte exactness. Each function equals its standard on every byte string within the length limit | Vector tests; trace replay; oracle test |
| HS-2 | No function in `sanguine.hash` allocates on the heap (rule MEM-1 extended from kernels to the whole namespace) | `hash.zero_alloc` |
| HS-3 | Erasing writers. `finish_into` and every one-shot function that writes into a caller buffer erase, through the sinks of `sanguine.dialysis`, the hash states they finished or created, before returning. `squeeze` does not: an XOF value stays live until `wipe` | `hash.erasure` |
| HS-4 | Engine obligation. A hasher or XOF value that absorbed secret-dependent data is erased on every exit path, by `finish_into` or by `wipe`. The value forms `finish`, `sha256`, `sha512`, `sha3_256`, `sha3_512` are used for public data only | Review against the lists in the engine RFCs; hashers are not linear, so the compiler does not check this |
| HS-5 | Data-independent control flow. No branch, loop bound or index in the namespace depends on the value of a data byte, a key byte or a state word; only on lengths | Review; rules CT-1 and CT-3 |
| HS-6 | Wrapping is confined. `@overflow(wrap)` appears on `sha256_compress` and `sha512_compress` only. Length counters use checked arithmetic (NT-2) | Review (rule SR-4 of [RFC-0001](RFC-0001-toolchain-and-language-mapping.md)) |
| HS-7 | Counter exactness. `compressions` equals the number of calls to the compression function made through the value | `hash.compressions.formula` |
| HS-8 | No oracle in library code. `std.crypto` is referenced only in test files (LAY-3) | `tools/gate/zero-unsafe`, rule ZU-6 of [RFC-0002](RFC-0002-workspace-layout-and-zero-unsafe-policy.md) |

A length counter that would exceed 2^61 bytes traps on checked arithmetic. No reachable input has
that size.

### Encodings and padding

| Topic | Rule | Reference |
|---|---|---|
| SHA-2 words | Big-endian in blocks, digests and the length field | FIPS 180-4 sections 3.1, 5.1, 5.2 |
| SHA-2 padding | `0x80`, zeros, then the bit length in 8 bytes (SHA-256) or 16 bytes (SHA-512) | FIPS 180-4 sections 5.1.1, 5.1.2 |
| Keccak lanes | Lane `(x, y)` is element `x + 5y` of the state array; byte `i` of the rate is byte `i mod 8`, least significant first, of lane `i / 8` | FIPS 202 section 3.1.2, appendix B.1 |
| SHA-3 and SHAKE padding | Suffix byte `0x06` (SHA-3) or `0x1F` (SHAKE) is XORed at the current position and `0x80` at the last byte of the rate; when both land on one byte they combine by XOR | FIPS 202 section 5.1, appendix B.2 |
| HMAC | Inner pad `0x36`, outer pad `0x5C`, block length of the underlying hash | RFC 2104 section 2 |
| MGF1 | Counter starts at 0, 4 bytes, big-endian | RFC 8017 appendix B.2.1 |

Round constants, initial values and rotation offsets are not restated here. Their sources are
FIPS 180-4 sections 4.2.2, 4.2.3, 5.3.3 and 5.3.5 and FIPS 202 sections 3.2.2 and 3.2.5. The Lean
model holds the reference tables, checked there by the official vectors
([RFC-0015](RFC-0015-lean-spec-architecture-and-proofs.md)); the Blood tables are `pub const`
arrays that mirror them. A single wrong round constant changes the output of every record
replayed at the kernel points, because each round is a bijection on the state for fixed inputs.
Rotation offsets are covered by the same records and initial values by every digest test.

### Erasure in practice

Hash states are plain structs of fixed arrays, held where the caller puts them. Two rules keep
secret-bearing states from outliving their use:

1. HS-3: the forms an engine uses for secret data end in an erasing writer. `G(m ‖ H(ek))` in
   ML-KEM is two `Sha3_512.update` calls and one `finish_into` on a window of the workspace,
   which leaves neither a sponge nor a concatenation buffer behind.
2. HS-4: a state that is abandoned early, or an XOF that was squeezed for secret output, is
   erased with `wipe`. An engine that holds such a value across a call that can fail registers
   the wipe with `defer`, as pattern P3 of [RFC-0004](RFC-0004-wholeblood-and-dialysis.md) does
   for fixed blocks. The engine RFCs list these sites.

The compression kernels erase their message schedule before they return, because the block can be
computed from any 16 consecutive words of it. For SHA-256 this made no measurable difference to the
205 ns of a call on the authoring machine. No test observes it, since the schedule is a local array.
For the same reason `keccak_f1600` erases the column parities of its last round, which are a linear
function of the state. The cost is recorded in the
[review of the secret lifecycle](../reviews/secret-lifecycle.md#findings).

Every erasure in the namespace is a call of `sanguine.dialysis.scrub_u32`, `scrub_u64` or
`scrub_bytes` on a field of the state or on such a local array: the chaining words, the block
buffer, the sponge lanes, the message schedule, the column parities, the padded key block of HMAC. The token `std.mem.volatile_zero` does not occur under
`pkg/sanguine/hash/` (rule ZU-7 of
[RFC-0002](RFC-0002-workspace-layout-and-zero-unsafe-policy.md#zero-unsafe-policy)). These calls
are the edge from `hash` to `dialysis` that the tier table permits.

`fork` copies a state by value. It exists for public midstates: FIPS 205 section 11.2 pads
`PK.seed` to a full block so that the state after that block can be computed once and reused.
A forked copy that then absorbs secret data is erased by its own `finish_into`.

Limit: erasure covers the struct the caller holds. A copy that the compiler placed in a register
or a spill slot is outside it ([06 — Security](../spec/06-security.md#secret-lifecycle)).

### Cost formulas

For a message of `L` bytes, with `ceil` and `floor` on exact quotients:

| Operation | Compression or permutation calls |
|---|---|
| SHA-256 | `ceil((L + 9) / 64)` |
| SHA-512 | `ceil((L + 17) / 128)` |
| HMAC-SHA-256, key of at most 64 bytes | `ceil((L + 9) / 64) + 3` |
| HMAC-SHA-512, key of at most 128 bytes | `ceil((L + 17) / 128) + 3` |
| MGF1-SHA-256, seed of `s` bytes, `m` output bytes | `ceil(m / 32) * ceil((s + 13) / 64)` without midstate reuse |
| Sponge with rate `r`, `m >= 1` output bytes | `floor(L / r) + ceil(m / r)` |

`Sha256.compressions` reports executed calls, so an engine that reuses a midstate reports fewer
than the first formula summed over its hashes. Cost accounting across a whole operation belongs
to the engines and to [RFC-0014](RFC-0014-shrincsplus-profile-slot-and-checker.md).

### Trace points

Lean emits the records; Blood replays each through the function bound to the point. The
catalogue, the member names and the byte encodings are fixed by
[RFC-0016](RFC-0016-traces-and-differential-conformance.md#trace-point-catalogue); this table
states the binding.

| Point | Bound function | Inputs | Output |
|---|---|---|---|
| `hash.sha256.compress` | `sha256_compress` | `state` (32 bytes: eight words, big-endian), `block` (64) | `state` |
| `hash.sha512.compress` | `sha512_compress` | `state` (64 bytes), `block` (128) | `state` |
| `hash.keccak.f1600` | `keccak_f1600` | `state` (200 bytes: 25 lanes in array order, little-endian) | `state` |
| `hash.shake.squeeze` | `Shake128` or `Shake256`: one `absorb` of `data`, then `squeeze` calls of `first` and `total − first` bytes | `bits` (128 or 256), `data`, `total`, `first` | `out`, of `total` bytes |

The squeeze point exercises the carry of the output position across calls and across rate
boundaries. The same records run against the Wasm module through `sg_trace_point` ids 101 to 104.

### Official vectors in scope

The eight hash and HMAC directories pinned at NIST ACVP-Server tag `v1.1.0.44` are run by the
known-answer harness of [RFC-0017](RFC-0017-kat-harness-and-vector-provenance.md), which owns the
field mapping, the Monte Carlo procedures and the scope classification. Two of its skip classes
follow from decisions made here: the interface is byte-oriented, so a case with a length that is
not a multiple of 8 bits cannot be expressed (rule KS-6, reason `bit_length`), and large-data
cases of 1 GiB and more are not run (rule KS-5, reason `large_data`).

| Directory | In scope | Skipped |
|---|---|---|
| `SHA2-256-1.0` | AFT 512, MCT 1 | LDT 4 |
| `SHA2-512-1.0` | AFT 1,024, MCT 1 | LDT 4 |
| `SHA3-256-2.0` | AFT 151, MCT 1 | AFT 1,043 (`bit_length`), LDT 4 |
| `SHA3-512-2.0` | AFT 86, MCT 1 | AFT 596 (`bit_length`), LDT 4 |
| `SHAKE-128-1.0` | AFT 174, VOT 62, MCT 1 | AFT 1,218 and VOT 450 (`bit_length`) |
| `SHAKE-256-1.0` | AFT 143, VOT 67, MCT 1 | AFT 1,005 and VOT 445 (`bit_length`) |
| `HMAC-SHA2-256-1.0` | AFT 975 | none |
| `HMAC-SHA2-512-1.0` | AFT 975 | none |

AFT is the algorithm functional test, VOT the variable-output test, MCT the Monte Carlo test and
LDT the large-data test. The counts were taken from the pinned files with rules KS-5 to KS-7 and
are informative: the lock file written by `tools/vectors lock` is the normative record, and the
pull request that adds it corrects this table if a count differs.

What the vectors exercise follows from the files. HMAC keys range from 8 to 2,048 bits, so the
short-key and the hashed-key path both run for both block lengths; every HMAC message is 16 bytes
and tags are compared on their leading 10 to 20 bytes. Rule KAT-6 feeds each AFT and VOT message a
second time through the incremental types in chunks of 1, 7, 64 and 137 bytes. Long HMAC
messages, MGF1 and the lengths around every block and rate boundary are covered by the tests
below, not by vectors. MGF1 has no ACVP directory and no trace point; beyond `hash.mgf1.lengths`,
every SLH-DSA SHA2 signature vector exercises it through `H_msg`.

### Failure modes

| Failure | Detection | System response |
|---|---|---|
| Wrong digest on some input | Vector, oracle, boundary or trace test | Test fails; merging and deployment are blocked |
| A change makes a function allocate | `hash.zero_alloc` traps on the budget | Test fails |
| A kernel is called with a wrong block length, a writer with an over-long `out`, or `absorb` after `squeeze` | `requires` clause or `assert` | Trap: a defect in the caller. Unreachable from untrusted bytes |
| Input of 2^61 bytes or more to a SHA-2 hasher | Checked arithmetic | Trap. Not reachable in practice |
| An engine forgets to erase a secret-bearing state | Review only (HS-4) | A copy of the state stays on the stack until overwritten. Mitigation: the erasing writers make the common path safe without action |
| A constant table entry is wrong | Replay at the kernel points; every digest test | Test fails |

## Alternatives Considered

### Use `std.crypto`

The standard library already ships SHA-2, SHA-3 and HMAC, so the namespace could be a thin
wrapper. Rejected: PRD section 2 asks for pure-Blood implementations, and those are what the
Lean model is compared with; the standard library's module is marked pre-alpha and unaudited
upstream; and kernel-level replay, the compression counter and the zero-allocation budget are
contracts this library must own, not properties of another package's interface. The module is
kept as an independent oracle in tests.

### Linear hasher types

Declaring `Sha256` and the XOF types `linear` would make the compiler enforce HS-4: every exit
path would have to consume the state. This is a defensible design and was considered for that
reason. Rejected for 0.1: hashers are stored inside other values (`HmacSha256`, an engine's
workspace, the SLH-DSA context that keeps the seeded midstate for a whole operation), and a
linear field makes every containing type linear with its own sink, including the ones that hold
only public midstates. Secret-bearing states already end in an erasing writer or sit inside a
linear workspace that is wiped whole ([RFC-0009](RFC-0009-ml-kem.md)), so linearity would add a
second mechanism for the same bytes. The cost of the choice is that HS-4 rests on review.

### A public generic sponge

`Sponge.new(rate, suffix)` as the public type, with the six standard functions as thin wrappers,
would remove four type definitions. Rejected: it lets callers construct functions no standard
defines, and the private `Sponge` already gives the code sharing.

### A bit-oriented interface

Lengths in bits would let every ACVP SHA-3 and SHAKE case run; most cases in the pinned SHA-3
files are bit-oriented. Rejected: no consumer in FIPS 203, 204, 205 or BIP-363 hashes a partial
byte, so the bit-level padding paths would be library code reached only by vectors. The skipped
cases are counted and reported, and length coverage around every block and rate boundary comes
from `hash.boundaries` and `hash.oracle.random` instead.

### Digests by value only

One form per function, returning a fixed array, is the smallest interface. Rejected: a secret
digest returned by value may be copied by the compiler (rule LN-6), truncation would need a
second copy, and the caller could not erase the internal state of a one-shot call.

### No midstate reuse

Without `fork` the hasher needs no copy operation. Rejected: every tweakable hash of the SLH-DSA
SHA2 sets and of SHRINCS starts with the same padded block, and recomputing it doubles the
compression count of the dominant operation.

## Drawbacks

- HS-4 is enforced by review, not by the compiler.
- 3,862 bit-oriented functional cases, 895 variable-output cases and 16 large-data cases of the
  pinned files do not run.
- The large-data vectors are skipped, so no test hashes a message of 2^32 bits or more and the
  upper half of the length field is zero in every test.
- SHA-256 and SHA-512 are two copies of the same structure; the language has no way to abstract
  over word width without cost.
- Every erasing writer pays a volatile wipe, including on public data.
- The namespace is tier B: its interface may change in any release.

## Migration / Rollout

All steps are in `v0.1-M2 Hash and lattice core`.

1. Kernels and constant tables; golden trace replay at the three kernel points.
2. `Sha256`, `Sha512`, their one-shots; oracle, boundary, split and counter tests.
3. The sponge, both XOF types, both SHA-3 types and their one-shots; the squeeze trace point.
4. HMAC and MGF1.
5. The eight vector directories in the known-answer harness with the classification of RFC-0017;
   Wasm parity through `sg_hash` and `sg_trace_point`.

Later changes that keep every output byte are optimisations: they carry the `optimization` label
and may not touch `spec/` or the golden traces
([RFC-0021](RFC-0021-ci-gates-and-change-isolation.md)). Interface changes follow the tier B rule
of [RFC-0022](RFC-0022-versioning-licensing-and-release-policy.md#stability-tiers).

## Testing Strategy

| Test | Input | Expected |
|---|---|---|
| `hash.acvp.aft` | Every in-scope AFT and VOT case of the eight directories, one-shot and through the incremental types (rule KAT-6 of RFC-0017) | Byte-equal digests and outputs; for HMAC the leading `macLen / 8` bytes; counts equal the lock file |
| `hash.acvp.mct` | The six Monte Carlo cases, by the procedures of RFC-0017 | Every checkpoint digest equal |
| `hash.oracle.random` | 1,000 messages per hash function, lengths 0 to 1,024, fixed seed; XOF outputs of 1 to 400 bytes | Equal to `std.crypto` |
| `hash.boundaries` | SHA-256 lengths 0, 55, 56, 63, 64, 65, 119, 120; SHA-512 lengths 0, 111, 112, 127, 128, 129, 239, 240; for each sponge function with rate `r`: input lengths 0, `r - 1`, `r`, `r + 1`, `2r - 1`, `2r`; for each XOF output lengths 1, `r - 1`, `r`, `r + 1`, `2r + 1` | Equal to `std.crypto` |
| `hash.incremental.split` | A 300-byte message fed to each incremental type in every two-way split and in chunks of 1, 63, 64, 65 and 107 bytes | Equal to the one-shot result |
| `hash.shake.resqueeze` | 300 output bytes taken as `(7, 293)`, `(168, 132)`, `(136, 164)` and as 300 single bytes | Equal to one 300-byte squeeze |
| `hash.finish_into.truncates` | `out` lengths 0, 16, 24, 32 (and 48, 64 for the 64-byte digests) | Equal to the leading bytes of `finish`; untouched bytes beyond `out` |
| `hash.hmac.definition` | Per function: 200 random pairs with keys of 0 to 300 bytes and messages of 0 to 1,024 bytes, plus keys of exactly one block and one block plus 1 byte; incremental and one-shot | Equal to `H((K0 ^ opad) ‖ H((K0 ^ ipad) ‖ m))` of RFC 2104 built in the test from one-shot digests |
| `hash.mgf1.lengths` | 64-byte seed; output lengths 0, 1, 32, 33, 64, 100, for both functions | Equal to the leading bytes of `Hash(seed ‖ C(0)) ‖ Hash(seed ‖ C(1)) ‖ ...` built in the test from one-shot digests |
| `hash.compressions.formula` | `L` in 0, 55, 56, 64, 119, 120, 1,000 for both SHA-2 types; HMAC with a 32-byte key; a fork taken after one block | Counter equals the formula; the fork reports 0 before use and only its own calls after |
| `hash.erasure` | In-package test: after `finish_into` and after `wipe` on a hasher that absorbed `0xFF` bytes, read every field; same for the XOF, SHA-3 and HMAC types | State equals the initial state; buffer bytes are zero; lengths are 0 |
| `hash.zero_alloc` | Each kernel, `update`, `finish`, `finish_into`, `absorb`, `squeeze`, both HMAC one-shots and both MGF1 functions inside a wrapper marked `@budget(max_heap_allocs: 0)` | No trap |
| Trace replay | Golden and generated records of the four points, native and Wasm | Zero mismatches; each point has a nonzero record count |

`hash.acvp.aft`, `hash.acvp.mct`, `hash.oracle.random`, `hash.boundaries` and `hash.zero_alloc`
refine the tests of the same names in
[07 — Testing strategy](../spec/07-testing-strategy.md#named-tests). `hash.boundaries` compares
with `std.crypto` because no trace point carries a whole digest; agreement with the Lean model on
whole messages comes from both implementations passing the same vector files (RFC-0017).

## Open Questions

None.

## References

- `PRD.md` section 2 (hash and XOF primitives), section 4 (module `hash`), section 5 (M2),
  section 6 (compiler gaps and run-time speed).
- [01 — Architecture](../spec/01-architecture.md#memory-model),
  [06 — Security](../spec/06-security.md#side-channels),
  [07 — Testing strategy](../spec/07-testing-strategy.md#named-tests),
  [08 — Performance budget](../spec/08-performance-budget.md#allocation).
- [RFC-0001](RFC-0001-toolchain-and-language-mapping.md),
  [RFC-0002](RFC-0002-workspace-layout-and-zero-unsafe-policy.md),
  [RFC-0004](RFC-0004-wholeblood-and-dialysis.md), [RFC-0009](RFC-0009-ml-kem.md),
  [RFC-0010](RFC-0010-ml-dsa.md), [RFC-0011](RFC-0011-slh-dsa.md),
  [RFC-0012](RFC-0012-shrincs-baseline.md),
  [RFC-0015](RFC-0015-lean-spec-architecture-and-proofs.md),
  [RFC-0016](RFC-0016-traces-and-differential-conformance.md),
  [RFC-0017](RFC-0017-kat-harness-and-vector-provenance.md),
  [RFC-0018](RFC-0018-wasm-abi-and-build.md).
- FIPS 180-4: sections 4.1.2, 4.1.3 (functions), 4.2.2, 4.2.3 (constants), 5.1 (padding), 5.3.3,
  5.3.5 (initial values), 6.2, 6.4 (hash computation).
- FIPS 202: sections 3.2 to 3.4 (Keccak-p and Keccak-f), 4 (sponge), 5.1 (padding), 6.1, 6.2;
  appendix B.
- RFC 2104, section 2; FIPS 198-1. RFC 8017, appendix B.2.1.
- FIPS 203 section 4.1; FIPS 205 section 11.2; BIP-363 draft 0.2.0 (hash constructions).
- NIST ACVP-Server tag `v1.1.0.44`: the eight hash and HMAC vector directories.
