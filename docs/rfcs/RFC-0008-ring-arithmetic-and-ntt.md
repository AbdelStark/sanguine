# RFC-0008: Ring Arithmetic and NTT

- Status: Accepted
- Authors: AbdelStark
- Created: 2026-12-30
- Target milestone: v0.1-M2 Hash and lattice core

## Summary

`sanguine.ntt` implements arithmetic in the two polynomial rings of the lattice schemes:
`Z_q[X]/(X^256 + 1)` with `q = 3329` (ML-KEM, FIPS 203) and with `q = 8380417` (ML-DSA, FIPS 204).
This RFC fixes the kernel interface (in place on windows of 256 coefficients), the invariant
NTT-CANON (every coefficient crossing the interface is the canonical residue in `[0, q)`), the
reduction method (Barrett multiply-and-shift with one masked subtraction, no division), the zeta
tables and where they come from, the trace points, and the tests. The namespace depends on
nothing, allocates nothing and has no capability clause.

## Motivation

- PRD section 4 names the module: "Ring arithmetic and forward/inverse NTT for ML-KEM (q = 3329)
  and ML-DSA (q = 8380417)".
- PRD section 3, FR7 requires a proof that the inverse transform undoes the forward transform for
  both moduli. The proof is about the Lean model
  ([RFC-0015](RFC-0015-lean-spec-architecture-and-proofs.md)); the Blood kernels must therefore
  agree with that model on every intermediate value that can be compared (FR8, and PRD section 5,
  M2: trace parity on native and `wasm32-unknown-unknown`).
- PRD section 3, FR2 makes intermediate polynomials part of the secret lifecycle. Rules LN-6 and
  ST-3 keep them in heap cells with one authoritative copy
  ([06 — Security](../spec/06-security.md#secret-lifecycle),
  [08 — Performance budget](../spec/08-performance-budget.md#recursion-and-stack)), so the kernels
  must work on views of those cells.
- PRD section 6 names side-channel timing as a risk. Division by `q` of a secret-dependent value
  is the best-known source-level instance of it in ML-KEM implementations; rule CT-2 forbids it
  ([06 — Security](../spec/06-security.md#side-channels)).

Scenarios: an engine multiplies a matrix by a secret vector held in one linear workspace; the
differential job reports a mismatch at `ntt.3329.forward` and the defect is confined to one
kernel; a host calls `sg_ntt` with arbitrary bytes and must get a status, not a trap.

## Goals

- One representation at the interface, equal to the Lean model's, for both rings.
- Kernels that run on views of caller storage, with no copy of a polynomial and no allocation.
- No `/` and no `%` in the namespace outside tests.
- Reduction bounds that are machine-checked, not argued informally.
- Tables that are generated from the model and recomputed by a test.

## Non-Goals

- Sampling, compression, encoding, rounding, hints and norm checks: these belong to the engines
  ([RFC-0009](RFC-0009-ml-kem.md), [RFC-0010](RFC-0010-ml-dsa.md)).
- Vector and matrix operations. The engines loop over polynomials and call the kernels.
- Speed beyond what clear code gives. Montgomery form, lazy reduction and platform instructions
  are later optimisations under
  [08 — Performance budget](../spec/08-performance-budget.md#optimisation-policy).
- A proof about the Blood code. The theorems cover the Lean functions; parity is by replay.
- A machine-level constant-time claim.

## Proposed Design

### Rings and constants

| | ML-KEM ring | ML-DSA ring |
|---|---|---|
| Modulus | `q = 3329` | `q = 8380417` |
| Standard | FIPS 203 section 4.3 | FIPS 204 section 7.5 |
| Root | `17`, of order 256 | `1753`, of order 512 |
| Layers | 7; the transform of a polynomial is 128 polynomials of degree 1 | 8; the transform is 256 residues |
| Scale applied by the inverse | `3303`, the inverse of 128 | `8347681`, the inverse of 256 |
| Coefficient type | `u16` | `i32` |
| Zeta table | 128 entries, `17^BitRev7(i) mod q` | 256 entries, `1753^BitRev8(i) mod q` |
| Barrett bound and constants | `x < 2^24`; multiplier `5039`, shift 24 | `x < 2^46`; pre-shift 22, multiplier `8396807`, shift 24 |

`5039 = floor(2^24 / 3329)` and `8396807 = floor(2^46 / 8380417)`. The bounds cover a product of
two canonical coefficients: `3328^2 < 2^24` and `8380416^2 < 2^46`.

### Public interface

```blood
namespace sanguine.ntt

pub const Q_KYBER: u16 = 3329u16
pub const Q_DILITHIUM: i32 = 8380417i32
pub const ZETAS_3329: [u16; 128]       // values in zetas.blood
pub const ZETAS_8380417: [i32; 256]    // values in zetas.blood

pub struct Poly3329 { pub c: [u16; 256] }
pub struct Poly8380417 { pub c: [i32; 256] }
pub fn Poly3329.zero() -> Poly3329
pub fn Poly8380417.zero() -> Poly8380417

// Scalars
pub fn reduce_3329(x: u32) -> u16 requires x < 16777216u32
pub fn quotient_3329(x: u32) -> u32 requires x < 16777216u32
pub fn reduce_8380417(x: u64) -> i32 requires x < 70368744177664u64
pub fn residue_8380417(x: i32) -> i32 requires x > -8380417i32 && x < 8380417i32
pub fn center_8380417(a: i32) -> i32 requires a >= 0i32 && a < 8380417i32

// Kernels. Every window parameter carries `requires <name>.len() == 256`.
pub fn forward_3329(mut f: [u16])
pub fn inverse_3329(mut f: [u16])
pub fn multiply_ntts_3329(mut h: [u16], a: [u16], b: [u16])
pub fn add_assign_3329(mut acc: [u16], a: [u16])
pub fn sub_assign_3329(mut acc: [u16], a: [u16])
pub fn forward_8380417(mut w: [i32])
pub fn inverse_8380417(mut w: [i32])
pub fn multiply_ntt_8380417(mut h: [i32], a: [i32], b: [i32])
pub fn add_assign_8380417(mut acc: [i32], a: [i32])
pub fn sub_assign_8380417(mut acc: [i32], a: [i32])

// Predicates for boundaries that receive coefficients from outside the library
pub fn is_canonical_3329(f: [u16]) -> bool
pub fn is_canonical_8380417(w: [i32]) -> bool
```

| Function | Standard | Effect |
|---|---|---|
| `forward_3329`, `inverse_3329` | FIPS 203 Algorithms 9, 10 | In place |
| `multiply_ntts_3329` | FIPS 203 Algorithms 11, 12 | `h` becomes the product of `a` and `b` in the transform domain |
| `forward_8380417`, `inverse_8380417` | FIPS 204 Algorithms 41, 42 | In place |
| `multiply_ntt_8380417` | The product used by FIPS 204 Algorithms 44 to 48 | `h[i] = a[i] * b[i] mod q` |
| `add_assign_*`, `sub_assign_*` | Ring addition and subtraction | `acc` becomes `acc + a` or `acc - a`, coefficient-wise |
| `reduce_*` | — | The canonical residue of `x` |
| `quotient_3329` | — | `floor(x / 3329)`. Gives the rounding of FIPS 203 `Compress_d` as `quotient_3329((x << (d + 1)) + 3329) >> 1`, whose argument is below `2^24` for `d <= 11` |
| `residue_8380417` | — | Canonical residue of a signed integer of absolute value below `q`: one masked addition |
| `center_8380417` | `mod±` of FIPS 204 section 2.3 | The representative in `[-(q-1)/2, (q-1)/2]` of a canonical residue: one masked subtraction |
| `is_canonical_*` | — | `true` when every element is in `[0, q)`. Reads every element |

The destination window is always the first parameter. A violated `requires` clause traps with
`requires_violation` and names the caller; this was observed with Blood 0.0.27 for clauses on
integer ranges and on window lengths. No function has a `needs` or a `fails` clause.

Every Blood listing in this RFC was compiled as published with Blood 0.0.27, together with the
ten kernels and reduced forms of the tests in Testing Strategy that need no Lean record; the two
lemmas were compiled as published with Lean 4.37.0.

### Invariants

| Id | Invariant | Enforced by |
|---|---|---|
| NTT-CANON | Every coefficient passed to or returned by a function of `sanguine.ntt` is the canonical residue in `[0, q)`. Exceptions, stated in the signatures: the argument of `reduce_*` and `quotient_3329` is any value below the bound, the argument of `residue_8380417` is a signed integer, and `center_8380417` returns a signed integer | `ntt.canonical`; trace replay |
| RA-1 | Window form. A polynomial is passed as a `[u16]` or `[i32]` view of exactly 256 coefficients. No kernel takes or returns a polynomial by value | `requires` clauses; review of the signature list |
| RA-2 | Division-free. No non-test file of the namespace contains `/` or `%`, and `tools/gate/division.allow` has no entry for `pkg/sanguine/ntt/` | Division gate (CT-2, [RFC-0021](RFC-0021-ci-gates-and-change-isolation.md#gate-scripts)) |
| RA-3 | Data-independent control. Loop bounds and table indices are constants and counters; no branch tests a coefficient; conditional subtraction is a mask. `is_canonical_*` are exempt: they take public data | Review (CT-1, CT-3) |
| RA-4 | Reduction bound. Under NTT-CANON every argument of `reduce_*` inside the namespace is below the bound of its `requires` clause | Lean lemmas below; the clause itself in every test |
| RA-5 | Tables from the model. `zetas.blood` holds the output of `sanguine-spec zetas` and nothing else | `ntt.zeta_tables` |
| RA-6 | No allocation (MEM-1), no capability clause (LAY-2), no dependency on another namespace of the library | `ntt.zero_alloc`; signatures and layering gates |
| RA-7 | Wrapping is confined to the reduction helpers, the block functions, the products and the last loop of `forward_8380417`, which carry `@overflow(wrap)`. The bounds in [Transforms](#transforms) say why no coefficient wraps. Every other function uses checked arithmetic (NT-2) | Review (rule SR-4 of [RFC-0001](RFC-0001-toolchain-and-language-mapping.md)) |

A kernel does not check NTT-CANON on its inputs. Given a non-canonical coefficient the result is
unspecified and the call may trap on a `requires` clause. Callers inside the library produce
canonical values by construction: decoding reduces, samplers reject or reduce, and every kernel
output is canonical. Code that receives coefficients from outside (the exports `sg_ntt` and
`sg_trace_point` of [RFC-0018](RFC-0018-wasm-abi-and-build.md), and the replay harness of
[RFC-0016](RFC-0016-traces-and-differential-conformance.md)) calls `is_canonical_*` first and
refuses other input. This is the input range that RFC-0018 refers to: `u16` values 0 to 3328 for
ring 1 and `i32` values 0 to 8380416 for ring 2.

### Reduction

```blood
/// Canonical residue of `x` modulo 3329.
@overflow(wrap)
pub fn reduce_3329(x: u32) -> u16 requires x < 16777216u32 {
    let t = ((x.to_u64() * 5039u64) >> 24u64).to_u32()
    let r = x - t * 3329u32
    let d = r - 3329u32
    let mask = 0u32 - (d >> 31u32)
    (d + (3329u32 & mask)).to_u16()
}

/// floor(x / 3329).
@overflow(wrap)
pub fn quotient_3329(x: u32) -> u32 requires x < 16777216u32 {
    let t = ((x.to_u64() * 5039u64) >> 24u64).to_u32()
    let d = x - t * 3329u32 - 3329u32
    t + 1u32 - (d >> 31u32)
}

@overflow(wrap)
priv fn csub_8380417(r: u64) -> u64 {
    let d = r - 8380417u64
    let mask = 0u64 - (d >> 63u64)
    d + (8380417u64 & mask)
}

/// Canonical residue of `x` modulo 8380417.
pub fn reduce_8380417(x: u64) -> i32 requires x < 70368744177664u64 {
    let t = ((x >> 22u64) * 8396807u64) >> 24u64
    csub_8380417(x - t * 8380417u64).to_i32()
}

/// Canonical residue of a signed integer in (-q, q).
pub fn residue_8380417(x: i32) -> i32 requires x > -8380417i32 && x < 8380417i32 {
    x + (8380417i32 & (x >> 31i32))
}

/// Representative in [-(q-1)/2, (q-1)/2] of a canonical residue.
pub fn center_8380417(a: i32) -> i32 requires a >= 0i32 && a < 8380417i32 {
    a - (8380417i32 & ((4190208i32 - a) >> 31i32))
}
```

`t` is an estimate of the quotient that is never too large and at most one too small, so
`x - t * q` lies in `[0, 2q)` and one masked subtraction gives the residue. Both facts are stated
as lemmas of the Lean package, in `Sanguine/Ring/`, and proved by `omega`:

```lean
theorem barrett_3329 (x : Nat) (h : x < 16777216) :
    (x * 5039 / 16777216) * 3329 ≤ x ∧ x - (x * 5039 / 16777216) * 3329 < 2 * 3329 := by
  omega

theorem barrett_8380417 (x : Nat) (h : x < 70368744177664) :
    ((x / 4194304) * 8396807 / 16777216) * 8380417 ≤ x ∧
    x - ((x / 4194304) * 8396807 / 16777216) * 8380417 < 2 * 8380417 := by
  omega
```

They are supporting lemmas: `lake build` fails if either breaks, and they are not among the eight
theorems the axiom gate audits. The lemmas are about natural numbers; that the Blood expressions
compute the same naturals follows from the absence of overflow (`5039 x < 2^37`,
`8396807 * (x >> 22) < 2^48`, `t * q <= x`) and is checked exhaustively for `q = 3329`.

A scalar call evaluates its `requires` clause and uses a 64-bit product. The first benchmarks showed
that this dominated the transforms, so the kernels use private helpers without clauses. Every
product in them fits 32 bits for `q = 3329`, which lets a compiler use vector lanes.

| Helper | Input | Result |
|---|---|---|
| `csub_3329`, `csub_32_8380417` | `x < 2q` | The canonical residue: one masked subtraction |
| `shoup_3329(zeta, quotient, b)` | Any `b < 2^16`; `quotient = floor(zeta * 2^16 / q)` | `zeta * b - floor(quotient * b / 2^16) * q`, which is congruent to `zeta * b` and below `2q` |
| `shoup_8380417(zeta, quotient, b)` | Any `b < 2^32`; `quotient = floor(zeta * 2^32 / q)` | The same with `2^32` |
| `reduce_wide_3329` | `x < 2^25`, a sum of two products | The canonical residue, from the estimate `((x >> 11) * 161270) >> 18` |

The bound of Shoup's method: with `w = 2^16` or `2^32`, `quotient > zeta * w / q - 1`, so
`quotient * b / w > zeta * b / q - b / w > zeta * b / q - 1`. Rounding down loses less than one
more, so the estimate is the quotient or one less. These arguments are on paper, not in Lean. For
`q = 3329` two tests cover every input of both helpers: `ntt.shoup.exhaustive_3329` and
`ntt.reduce.wide_3329`. `quotients.blood` holds the quotients of both tables, and
`ntt.shoup_tables` computes them again.

### Transforms

The layers, the order of the roots and the final scale are those of FIPS 203 Algorithms 9 and 10
and FIPS 204 Algorithms 41 and 42. One private function per direction does one block of a layer:

```blood
@overflow(wrap)
priv fn forward_block_3329(mut f: [u16], half: u64, zeta: u32, quotient: u32) requires half <= 128 && f.len() == 2 * half {
    for j in 0..half {
        let (a, t) = (f[j], shoup_3329(zeta, quotient, f[j + half]))
        f[j + half] = a + 6658u16 - t
        f[j] = a + t
    }
}

@overflow(wrap)
priv fn inverse_block_3329(mut f: [u16], half: u64, zeta: u32, quotient: u32, bound: u16) requires half <= 128 && f.len() == 2 * half {
    for j in 0..half {
        let (a, b) = (f[j], f[j + half])
        f[j] = a + b
        f[j + half] = shoup_3329(zeta, quotient, b + bound - a)
    }
}
```

Between two layers the coefficients are residues that are not canonical. Their bounds are:

| Kernel | Growth | Largest value | Fits |
|---|---|---|---|
| `forward_3329` | Below `2q` more in each of 7 layers | `15q = 49935` | `u16` |
| `inverse_3329` | Doubles in each layer. Canonical again after 4 layers, then 3 more | `16q = 53264` | `u16` |
| `forward_8380417` | Below `2q` more in each of 8 layers | `17q` | `i32` |
| `inverse_8380417` | Doubles in each of 8 layers | `256q = 2145386752` | `i32`, below `2^31` |

The last step of each kernel makes every coefficient canonical, so NTT-CANON holds at the
interface and at each trace point. `ntt.bounds` runs the inputs that reach the largest sums.

| | `forward_8380417` (Algorithm 41) | `inverse_8380417` (Algorithm 42) |
|---|---|---|
| Table index `m` | 1 up to 255 | 255 down to 1 |
| Butterfly | As Algorithm 9 | The upper half becomes `-zeta * (a - b)`, computed as `zeta * (b + bound - a)` |
| Final step | One reduction | Multiply every coefficient by `8347681` |

`multiply_ntts_3329` adds the two products of a coefficient before the one reduction of their sum,
which is below `2q^2 < 2^25`.

Entry 0 of either table is read by no kernel. The multipliers `γ` of FIPS 203 Algorithm 11 are
not stored: for pair `2i` the multiplier is `ZETAS_3329[64 + i]` and for pair `2i + 1` its
negation, so one table per modulus is generated and checked.

The Lean model defines the transforms by recursion over layers, which is the form its proof
needs. Nothing proves that the Blood loops equal those functions; replay of generated records at
the five trace points is what ties them.

### Zeta tables

`sanguine-spec zetas` prints both tables as one JSON object
([RFC-0015](RFC-0015-lean-spec-architecture-and-proofs.md#command-line-contract)).
`pkg/sanguine/ntt/zetas.blood` holds exactly those integers as the two constants; producing the
file from the output is a formatting step with no arithmetic, and the file's header comment names
the command. Nothing regenerates the file at build time. Test `ntt.zeta_tables` recomputes every
entry from the root with its own modular exponentiation and bit reversal, so an edited or
mis-transcribed table fails a test even without the Lean toolchain.

### Windows, storage and the value types

Engines hold vectors and matrices as one heap cell each inside a linear workspace and pass
windows such as `mut cell[256 * i..256 * (i + 1)]` (MK-6 to MK-8 of
[RFC-0009](RFC-0009-ml-kem.md#representation-rules), MD-3 of
[RFC-0010](RFC-0010-ml-dsa.md#representation-rules)). Compiled and run with Blood 0.0.27:

- a kernel applied to the middle window of a 768-coefficient vector leaves the other 512
  coefficients unchanged;
- `multiply_ntts_3329` reads two windows of one vector while writing a window of another;
- a fixed array borrows as a window, so `forward_3329(mut p.c)` serves a `Poly3329`.

`h` and `acc` must not overlap the read operands. The compiler rejects a call that passes a
mutable window together with another window of the same buffer (rule MD-3), so an engine keeps
one scratch polynomial in its workspace for products.

`Poly3329` and `Poly8380417` are for public data, tests and exports that decode host bytes into a
local value. Engines do not hold secret polynomials in them (LN-6).

### Trace points

Lean emits the records; Blood replays them through the kernel. The catalogue, the member names
and the Lean counterparts are fixed by
[RFC-0016](RFC-0016-traces-and-differential-conformance.md#trace-point-catalogue); this table
states the binding and the operand encoding, which is the one RFC-0016 gives.

| Point | Function replayed | Operand encoding |
|---|---|---|
| `ntt.3329.forward` | `forward_3329` | 512 bytes: 256 coefficients, each `u16` little-endian |
| `ntt.3329.inverse` | `inverse_3329` | 512 bytes |
| `ntt.3329.multiply` | `multiply_ntts_3329` | Two operands and one result of 512 bytes each |
| `ntt.8380417.forward` | `forward_8380417` | 1,024 bytes: 256 coefficients, each `i32` little-endian |
| `ntt.8380417.inverse` | `inverse_8380417` | 1,024 bytes |

The same records run against the Wasm module through `sg_trace_point` ids 201 to 205. The
coefficient-wise kernels have no point of their own; they are covered by
`ntt.multiply.schoolbook`, `ntt.assign.identities` and the engine points that contain them.

### Failure modes

| Failure | Detection | System response |
|---|---|---|
| A kernel returns a wrong coefficient | Trace replay, round-trip and schoolbook tests | Test fails; merging and deployment are blocked |
| A kernel output is outside `[0, q)` | `ntt.canonical` | Test fails |
| A window of the wrong length, or a scalar argument outside its range | `requires` clause | Trap `requires_violation`: a defect in the caller. Unreachable from untrusted bytes, because lengths come from parameter records and boundaries check `is_canonical_*` (NT-1) |
| A host passes non-canonical coefficients to `sg_ntt` or `sg_trace_point` | `is_canonical_*` in the export | Status `-67`; no kernel runs ([RFC-0018](RFC-0018-wasm-abi-and-build.md)) |
| A trace record holds a non-canonical operand | `is_canonical_*` in the harness binding | Malformed input under the trace format, whose polynomial encoding is canonical: `sanguine-harness check` exits 2 with file and line ([RFC-0016](RFC-0016-traces-and-differential-conformance.md#failure-modes)) |
| `/` or `%` enters the namespace | Division gate | Gate fails; no allowlist entry is accepted for this namespace (RA-2) |
| A table entry is changed | `ntt.zeta_tables`; trace replay | Test fails |
| A change makes a kernel allocate | `ntt.zero_alloc` | Test fails on the budget trap |

## Alternatives Considered

### Montgomery reduction

Reference implementations use it, and FIPS 204 Appendix A describes it. It replaces the wide
multiplication by the reciprocal with word-sized operations. Rejected for 0.1: values and tables
live in a scaled domain, so either every interface converts or trace records carry a second
representation that the Lean model does not have. With Barrett reduction the committed tables and
every coefficient at every trace point equal the model's. Montgomery form inside a kernel remains
allowed later under NTT-CANON, as the optimisation policy states.

### Signed coefficients with lazy reduction

Keeping centred representatives and reducing only every few layers saves most reductions.
Rejected: each layer then has its own magnitude bound, each bound is a proof obligation that
changes with any reordering, and intermediate values stop matching the model. One invariant after
every operation is easier to review and to test.

### Kernels over polynomial values

`forward_3329(mut p: Poly3329)` and `multiply_ntts_3329(a, b) -> Poly3329` put the length in the
type, so no length clause is needed. This was the first shape considered. Rejected: a polynomial
returned or passed by value may be copied by the compiler, which rule LN-6 forbids for secrets,
and engines would move secret polynomials between heap cells and stack values on every call
(ST-3). The window form serves value types as well, because a fixed array borrows as a window.

### One generic ring type

A single implementation parameterised by a ring trait would remove the duplication between the
two sets of kernels. Rejected: the rings differ in coefficient type, in depth, in the base case of
multiplication and in reduction constants, so only the loop skeleton would be shared, and the
loops would no longer read like the algorithms of either standard.

### Reduction with the remainder operator

`x % q` with a constant modulus is the shortest code, and compilers often lower it to a
multiplication. Rejected: whether a division instruction is emitted depends on the compiler and
the target, and a division whose timing depends on a secret operand is a known defect class of
ML-KEM implementations. Rule CT-2 bans the operator, and writing the multiplication explicitly
makes the property visible in the source and checkable by a text scan.

### Special-form reduction for `q = 8380417`

`q = 2^23 - 2^13 + 1` allows reduction by shifts and additions. Rejected: a 46-bit input needs
several folding steps with their own range analysis, and the result would be a second reduction
technique beside the one used for `q = 3329`. One lemma shape covers both moduli.

## Drawbacks

- The bounds of the layers are an argument that a reader has to follow, and a wrong one would wrap
  without a trap. `ntt.bounds`, the exhaustive tests and the replay of records are the checks.
- No lazy accumulation: an inner product of `k` terms reduces after every addition.
- Window lengths are checked at run time, not by types.
- Two near-identical sets of kernels.
- RA-3 rests on review.
- The namespace is tier B: its interface may change in any release.

## Migration / Rollout

All steps are in `v0.1-M2 Hash and lattice core`.

1. `zetas.blood` from `sanguine-spec zetas`; `ntt.zeta_tables`.
2. Scalar functions with their exhaustive and edge tests. The two lemmas enter `spec/` by a pull
   request of their own with the label `spec-change`, at the latest here: rule SL-3 of
   [RFC-0021](RFC-0021-ci-gates-and-change-isolation.md#change-isolation) keeps `spec/` and
   library code in separate pull requests.
3. Kernels for `q = 3329`; golden replay at the three `ntt.3329.*` points.
4. Kernels for `q = 8380417`; golden replay at the two `ntt.8380417.*` points.
5. Division gate active for `pkg/sanguine/ntt/` with no allowlist entry.
6. `sg_ntt` and Wasm parity at ids 201 to 205.

Later changes that keep every output are optimisations: they carry the `optimization` label and
may not touch `spec/` or the golden traces
([RFC-0021](RFC-0021-ci-gates-and-change-isolation.md)). Interface changes follow the tier B rule
of [RFC-0022](RFC-0022-versioning-licensing-and-release-policy.md#stability-tiers).

## Testing Strategy

| Test | Input | Expected |
|---|---|---|
| `ntt.reduce.exhaustive_3329` | Every `x` in `[0, 2^24)` | `reduce_3329(x) == x % 3329` and `quotient_3329(x) == x / 3329`, computed in the test |
| `ntt.reduce.wide_3329` | Every `x` in `[0, 2^25)` | `reduce_wide_3329(x) == x % 3329` |
| `ntt.shoup.exhaustive_3329` | Every root of the table times every 16-bit value | Congruent to the product and below `2q` |
| `ntt.shoup.8380417` | Every root times the edges of the ranges and values of 1 to 32 bits | The same |
| `ntt.shoup_tables` | `quotients.blood` | Each entry is the quotient of its root |
| `ntt.bounds` | All `q - 1`, inverse and then forward | Canonical outputs; the input is restored |
| `ntt.reduce.edges_8380417` | `0`, `1`, `q - 1`, `q`, `2q - 1`, `(q - 1)^2`, `2^46 - 1`; and `kq - 1`, `kq`, `kq + 1` for `k` = 1,021, 2,042 and so on below 8,396,807 | Equal to `x % 8380417` |
| `ntt.center.round_trip` | `x` in `-4190208`, `-1000` to `1000`, `4190208` | `center_8380417(residue_8380417(x)) == x`; `residue_8380417(-1) == 8380416`; `center_8380417(4190209) == -4190208` |
| `ntt.roundtrip.3329`, `ntt.roundtrip.8380417` | All-zero; all `q - 1`; each of the 256 polynomials with a single coefficient 1; 1,000 random canonical polynomials, fixed seed | `inverse(forward(f)) == f` |
| `ntt.multiply.schoolbook` | Per ring: 100 random pairs, fixed seed; all `q - 1` times all `q - 1`; `X^255 * X^255` | `inverse(multiply(forward(a), forward(b)))` equals the negacyclic schoolbook product computed in the test; for the third pair the result is `q - 1` at index 254 and zero elsewhere |
| `ntt.assign.identities` | Random `a`, `b` per ring | `add_assign` then `sub_assign` of `b` restores `a`; `sub_assign(a, a)` gives zero; adding all `q - 1` to itself gives all `q - 2` |
| `ntt.zeta_tables` | Committed tables | `ZETAS_3329[i] == 17^BitRev7(i) mod 3329` for `i` in 0 to 127; `ZETAS_8380417[i] == 1753^BitRev8(i) mod 8380417` for `i` in 0 to 255; entries 1 to 8 equal those listed for `spec.ntt.zeta_tables` in RFC-0015 |
| `ntt.canonical` | Outputs of every kernel in `ntt.roundtrip.*`, `ntt.multiply.schoolbook` and `ntt.assign.identities` | Every coefficient in `[0, q)`; `is_canonical_*` returns `true`, and `false` for a window containing `q` |
| `ntt.windows.isolation` | 768-coefficient heap vector; transform, then invert, the window `256..512` | Coefficients outside the window never change; the vector is restored |
| `ntt.zero_alloc` | Each of the ten kernels and five scalar functions inside a wrapper marked `@budget(max_heap_allocs: 0)` | No trap |
| `ntt.division_free` | The tree | `tools/gate/division` exits 0 and `division.allow` has no line for `pkg/sanguine/ntt/` |
| Trace replay | Golden and generated records at the five points, native and Wasm | Zero mismatches; each point has a nonzero record count |
| Proof check | `ntt_inverse_3329`, `ntt_inverse_8380417`, `barrett_3329`, `barrett_8380417` | `lake build` succeeds; the axiom gate passes for the first two |

`ntt.roundtrip.*`, `ntt.multiply.schoolbook`, `ntt.zeta_tables` and `ntt.canonical` refine the
tests of the same names in [07 — Testing strategy](../spec/07-testing-strategy.md#named-tests).

## Open Questions

None.

## References

- `PRD.md` section 3 (FR2, FR7, FR8), section 4 (module `ntt`), section 5 (M1, M2), section 6
  (side-channel timing).
- [01 — Architecture](../spec/01-architecture.md#library-layering),
  [03 — Data model](../spec/03-data-model.md#invariant-index),
  [06 — Security](../spec/06-security.md#side-channels),
  [07 — Testing strategy](../spec/07-testing-strategy.md#named-tests),
  [08 — Performance budget](../spec/08-performance-budget.md#optimisation-policy).
- [RFC-0001](RFC-0001-toolchain-and-language-mapping.md), [RFC-0009](RFC-0009-ml-kem.md),
  [RFC-0010](RFC-0010-ml-dsa.md), [RFC-0015](RFC-0015-lean-spec-architecture-and-proofs.md),
  [RFC-0016](RFC-0016-traces-and-differential-conformance.md),
  [RFC-0018](RFC-0018-wasm-abi-and-build.md), [RFC-0019](RFC-0019-benchmark-harness-and-schema.md),
  [RFC-0021](RFC-0021-ci-gates-and-change-isolation.md),
  [RFC-0022](RFC-0022-versioning-licensing-and-release-policy.md).
- FIPS 203: section 4.3 (the transform), Algorithms 9 to 12, Appendix A (precomputed values);
  section 4.2.1 (`Compress`).
- FIPS 204: section 2.3 (`mod±`), section 7.5 (the transform), Algorithms 41 and 42, Appendix B
  (zetas).
