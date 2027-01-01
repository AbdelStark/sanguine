# RFC-0010: ML-DSA (FIPS 204)

- Status: Accepted
- Authors: AbdelStark
- Created: 2026-12-30
- Target milestone: v0.1-M4 FIPS 203/204/205 compliance

## Summary

This RFC fixes how sanguine implements ML-DSA-44, ML-DSA-65 and ML-DSA-87 in pure mode: one engine
driven by a parameter record, a derandomised conformance surface that maps onto FIPS 204
Algorithms 6 to 48, and the facade operations `marrow.keygen`, `clot.seal`,
`clot.seal_deterministic` and `clot.verify`. It bounds the four unbounded loops of the standard
with the limits of FIPS 204 Appendix C, states what verification returns for every malformed
input, lists the secret values and the rule that destroys them, and maps the official vectors to
named tests.

## Motivation

`PRD.md` section 2 puts pure ML-DSA key generation, hedged and deterministic signing and
verification in scope for three parameter sets with context strings of at most 255 bytes.
Section 3 requires exact effect rows (FR1) and linear handling of signing nonces and intermediate
polynomials (FR2). Section 5 (M4) requires every in-scope official vector to pass through
`Marrow.KatReplay` with no library edits.

FIPS 204 is long and leaves room for silent divergence:

- Four loops have no deterministic bound: the signing loop, `RejNTTPoly`, `RejBoundedPoly` and
  `SampleInBall`. The Lean model must be total and Blood must agree with it on every input.
- Verification has several ways to be wrong without failing a round trip: accepting a malformed
  hint, skipping a length check, or reporting why a signature failed.
- `Decompose` and the coefficient samplers invite `/` and `%` on secret values.
- Hedged and deterministic signing differ in one 32-byte input and must have different effect rows.
- Signing produces values (`y`, `w`, `c s1`, `c s2`) whose leakage breaks the key, and FIPS 204
  section 3.6.3 requires their destruction, in verification as well.

This RFC settles these points so that the engine, the Lean model `Sanguine.MlDsa` and the harness
are written against one contract.

## Goals

- One engine for the three parameter sets, selected by a value of `sanguine.mldsa.Params`.
- A grouped map from FIPS 204 Algorithms 1 to 49 to Blood functions, Lean definitions and trace
  points.
- Hedged signing that draws exactly `(MlDsaRnd, 32)` and deterministic signing with no capability.
- Verification that is total: `true` or `false` for every byte input, never a failure or a trap.
- Bounded loops with the limits of FIPS 204 Appendix C and one fault site per loop.
- A complete inventory of secret values and the rule that destroys them.
- Named tests, including the mapping of the pinned ACVP files with in-scope and skipped counts.

## Non-Goals

- HashML-DSA (FIPS 204 Algorithms 4 and 5) and the external-mu signing interface. Both are out of
  scope for 0.1; their vector groups are counted as skipped by scope.
- Messages that are bit strings of a length not divisible by 8. sanguine signs byte strings.
- The seed form of the private key (ACVP `-tr1` revision); see Open Questions.
- Fault-attack countermeasures and machine-level constant-time guarantees
  ([06 — Security](../spec/06-security.md#side-channels)).

## Proposed Design

### Placement

| Namespace | Contents | Visibility |
|---|---|---|
| `sanguine.mldsa` | `Params`, its three constructors, size accessors, constants | public, tier B |
| `sanguine.mldsa.derand` | Every algorithm of FIPS 204 sections 6 and 7 | public functions are tier B; bounded cores, limits and the workspace are `priv` |
| `sanguine.clot` | Implementations of `SigProfile` and `VerifyProfile`, message binding, `seal`, `seal_deterministic`, `verify` | tier A |

The implementations of `Encoding` and `Scheme` for the three profiles are in `sanguine.pulse`,
where [RFC-0003](RFC-0003-profile-dispatch.md) places the implementations of the `pulse` traits.

The engine depends on `sanguine.hash`, `sanguine.ntt` and `sanguine.dialysis` only. All algorithm
code sits in the `derand` namespace for the reason given in
[RFC-0009](RFC-0009-ml-kem.md#placement): `priv` makes an item visible in the declaring file and
in every block of the declaring namespace, and the bounded cores, the limits record and the
workspace must be private and reachable by their callers whatever the file split. That nothing
else in the library reaches them holds on the condition stated there, applied to
`sanguine.mldsa`, `sanguine.mldsa.derand` and `pkg/sanguine/mldsa/`: rule BR-1 of the `visibility`
gate ([RFC-0021](RFC-0021-ci-gates-and-change-isolation.md#visibility-checks)) checks it, and
this RFC defines no bridge block.

### Parameter sets

| Profile | `ProfileId` | `(k, l)` | `eta` | `tau` | `lambda` | `gamma1` | `gamma2` | `beta` | `omega` | pk | sk | sig | Category |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| ML-DSA-44, `Profile<TypeO, RhNeg, MlDsa>` | `0x0201` | (4, 4) | 2 | 39 | 128 | 2^17 | 95,232 | 78 | 80 | 1,312 | 2,560 | 2,420 | 2 |
| ML-DSA-65, `Profile<TypeA, RhNeg, MlDsa>` | `0x0202` | (6, 5) | 4 | 49 | 192 | 2^19 | 261,888 | 196 | 55 | 1,952 | 4,032 | 3,309 | 3 |
| ML-DSA-87, `Profile<TypeAB, RhNeg, MlDsa>` | `0x0203` | (8, 7) | 2 | 60 | 256 | 2^19 | 261,888 | 120 | 75 | 2,592 | 4,896 | 4,627 | 5 |

Values are FIPS 204 Tables 1 and 2; `gamma2` is `(q - 1) / 88` and `(q - 1) / 32`. Fixed for all
sets: `n = 256`, `q = 8380417`, `d = 13`. Sizes in bytes.

| Signature component | Offset | Length |
|---|---|---|
| `c_tilde` | 0 | `lambda / 4`: 32, 48, 64 |
| `z` | `lambda / 4` | `32 * l * (1 + bitlen(gamma1 - 1))`: 2,304; 3,200; 4,480 |
| `h` | end minus `omega + k` | `omega + k`: 84, 61, 83 |

```blood
namespace sanguine.mldsa

@derive(Copy, Eq, Show)
pub struct Params {
    priv k: u64, priv l: u64, priv eta: u64, priv tau: u64, priv lambda: u64, priv gamma1: u64,
    priv gamma2: u64, priv beta: u64, priv omega: u64,
    priv c_tilde_len: u64, priv gamma1_bits: u64,      // derived: lambda / 4 and log2(gamma1)
}

pub fn ml_dsa_44() -> Params
pub fn ml_dsa_65() -> Params
pub fn ml_dsa_87() -> Params

pub fn Params.pk_len(p: Params) -> u64
pub fn Params.sk_len(p: Params) -> u64
pub fn Params.sig_len(p: Params) -> u64

pub const SEED_BYTES: u64 = 32
pub const RND_BYTES: u64 = 32
pub const MLDSA_REJ_NTT_POLY_MAX_BYTES: u64 = 894
pub const MLDSA_REJ_BOUNDED_POLY_MAX_BYTES: u64 = 481
pub const MLDSA_SAMPLE_IN_BALL_MAX_BYTES: u64 = 221
pub const MLDSA_SIGN_MAX_ITERATIONS: u64 = 814
```

The fields are private and the three constructors are the only way to obtain a `Params` outside
`pkg/sanguine/mldsa/` (the condition under [Placement](#placement)). The engine in
`sanguine.mldsa.derand` reads the fields directly, as in
[RFC-0009](RFC-0009-ml-kem.md#parameter-sets). The first nine fields are those of
[03 — Data model](../spec/03-data-model.md#parameter-records). The constructors also store
`lambda / 4` and the exponent of `gamma1`, and write the two `gamma2` values as literals, so that
the engine contains no division (see Source-level timing rules).

### Representation rules

| Id | Rule |
|---|---|
| MD-1 | A polynomial is 256 coefficients of type `i32`, each the canonical residue in `[0, q)` of the value FIPS 204 defines. This holds for every argument and result of a public function in `sanguine.mldsa.derand` and for workspace storage, extending NTT-CANON to the engine. A signed value `x` of the standard (coefficients of `s1`, `s2`, `t0`, `y`, `z`, `c`, low bits) is stored as `x mod q`; its centred form is computed where an algorithm needs it (norm checks, packing, rounding) by one masked subtraction and is never stored. |
| MD-2 | A hint polynomial is 256 bytes, each 0 or 1. |
| MD-3 | Vectors and matrices are contiguous `[i32]` storage, 256 coefficients per polynomial, row-major, held in heap cells and passed as windows. No call receives two windows of one buffer when one is mutable (the compiler rejects it with `live_view`). |

MD-1 and MD-2 are the encodings of trace records in
[RFC-0016](RFC-0016-traces-and-differential-conformance.md), so kernel outputs compare with the
Lean model without conversion. MD-3 is met by the window form of
[RFC-0008](RFC-0008-ring-arithmetic-and-ntt.md) (its rule RA-1): `forward_8380417` and
`inverse_8380417` run in place on a `mut [i32]` window of 256 coefficients, and
`multiply_ntt_8380417`, `add_assign_8380417` and `sub_assign_8380417` write to a destination
window in a different buffer. A signed value becomes its residue with `residue_8380417`, and a
residue becomes its centred value with `center_8380417`.

### Function map

Blood functions are in `sanguine.mldsa.derand` unless a namespace is given; Lean definitions are in
`Sanguine.MlDsa` ([RFC-0015](RFC-0015-lean-spec-architecture-and-proofs.md)).

| FIPS 204 | Blood function | Lean definition | Trace point |
|---|---|---|---|
| Alg. 1 ML-DSA.KeyGen | `sanguine.marrow.keygen<P>` through `Scheme.derive<P>` | none: randomness is an argument | `marrow.draws` |
| Alg. 2 ML-DSA.Sign | `sanguine.clot.seal<P>`, `sanguine.clot.seal_deterministic<P>` | `signPure` | `marrow.draws` |
| Alg. 3 ML-DSA.Verify | `sanguine.clot.verify<P>` | `verifyPure` | none |
| Alg. 4, 5 HashML-DSA | none: out of scope | none | none |
| Alg. 6 KeyGen_internal | `keygen` | `keyGenInternal` | `mldsa.keygen` |
| Alg. 7 Sign_internal | `sign` | `signInternal` | `mldsa.sign` |
| Alg. 8 Verify_internal | `verify` | `verifyInternal` | `mldsa.verify` |
| Alg. 9 to 13 bit and byte conversions | none; packers work on bytes, least-significant bit first | `integerToBits` and the like | none |
| Alg. 14 CoeffFromThreeBytes, Alg. 15 CoeffFromHalfByte | private helpers of the samplers | `coeffFromThreeBytes`, `coeffFromHalfByte` | through the sampler points |
| Alg. 16 to 19 SimpleBitPack, BitPack and inverses | `simple_bit_pack`, `bit_pack`, `simple_bit_unpack`, `bit_unpack` | same names in camel case | through `mldsa.keygen`, `mldsa.sign` |
| Alg. 20 HintBitPack, Alg. 21 HintBitUnpack | `hint_bit_pack`, `hint_bit_unpack` | `hintBitPack`, `hintBitUnpack` | through `mldsa.sign`, `mldsa.verify` |
| Alg. 22 to 27 key and signature encodings | `pk_encode`, `pk_decode`, `sk_encode`, `sk_decode`, `sig_encode`, `sig_decode` | same names in camel case | through the end-to-end points |
| Alg. 28 w1Encode | `w1_encode` | `w1Encode` | through `mldsa.sign`, `mldsa.verify` |
| Alg. 29 SampleInBall | `sample_in_ball` | `sampleInBall` | `mldsa.sample_in_ball` |
| Alg. 30 RejNTTPoly, Alg. 32 ExpandA | `rej_ntt_poly`, `expand_a` | `rejNTTPoly`, `expandA` | `mldsa.expand_a` |
| Alg. 31 RejBoundedPoly, Alg. 33 ExpandS | `rej_bounded_poly`, `expand_s` | `rejBoundedPoly`, `expandS` | `mldsa.expand_s` |
| Alg. 34 ExpandMask | `expand_mask` | `expandMask` | `mldsa.expand_mask` |
| Alg. 35 Power2Round | `power2round` | `power2Round` | `mldsa.power2round` |
| Alg. 36 Decompose, Alg. 37 HighBits, Alg. 38 LowBits | `decompose`, `high_bits`, `low_bits` | `decompose`, `highBits`, `lowBits` | `mldsa.decompose` |
| Alg. 39 MakeHint, Alg. 40 UseHint | `make_hint`, `use_hint` | `makeHint`, `useHint` | `mldsa.make_hint`, `mldsa.use_hint` |
| Alg. 41 NTT, Alg. 42 inverse NTT | `sanguine.ntt.forward_8380417`, `sanguine.ntt.inverse_8380417` | `Ring.ntt8380417`, `Ring.intt8380417` | `ntt.8380417.forward`, `ntt.8380417.inverse` |
| Alg. 43 BitRev8 | none in Blood; the zeta table is generated by `sanguine-spec zetas` | `bitRev8` | none |
| Alg. 44 to 48 arithmetic under the transform | pointwise kernels of `sanguine.ntt` and private vector loops | `Ring.*` | through `mldsa.keygen`, `mldsa.sign`, `mldsa.verify` |
| Alg. 49 MontgomeryReduce | not used: reduction is Barrett under NTT-CANON | none | none |
| Section 3.7 functions H and G | SHAKE256 and SHAKE128, incremental, from `sanguine.hash` | `Hash.*` | `hash.*` |

Transcription hazards the trace points exist to catch: `ExpandA` seeds polynomial `(r, s)` with
`rho || s || r` (column byte first); `ExpandS` and `ExpandMask` append a two-byte little-endian
counter; Alg. 6 line 1 hashes `xi || k || l`; `MakeHint` in Alg. 7 line 26 takes
`(-c t0, w - c s2 + c t0)`.

### Conformance surface

```blood
namespace sanguine.mldsa.derand

// FIPS 204 Algorithms 6, 7, 8
pub fn keygen(params: sanguine.mldsa.Params, xi: [u8], mut pk: [u8], mut sk: [u8]) fails { sanguine.Fault }
pub fn sign(params: sanguine.mldsa.Params, sk: [u8], m_prime: [u8], rnd: [u8], mut sig: [u8]) fails { sanguine.Fault }
pub fn verify(params: sanguine.mldsa.Params, pk: [u8], m_prime: [u8], sig: [u8]) -> bool

// FIPS 204 Algorithms 29, 32, 33, 34
pub fn sample_in_ball(params: sanguine.mldsa.Params, c_tilde: [u8], mut c: [i32]) fails { sanguine.Fault }
pub fn expand_a(params: sanguine.mldsa.Params, rho: [u8], mut a_hat: [i32]) fails { sanguine.Fault }
pub fn expand_s(params: sanguine.mldsa.Params, rho_prime: [u8], mut s1: [i32], mut s2: [i32]) fails { sanguine.Fault }
pub fn expand_mask(params: sanguine.mldsa.Params, rho_pp: [u8], kappa: u64, mut y: [i32])

// FIPS 204 Algorithms 35, 36, 39, 40, applied to one polynomial
pub fn power2round(t: [i32], mut t1: [i32], mut t0: [i32])
pub fn decompose(params: sanguine.mldsa.Params, r: [i32], mut r1: [i32], mut r0: [i32])
pub fn make_hint(params: sanguine.mldsa.Params, z: [i32], r: [i32], mut h: [u8]) -> u64
pub fn use_hint(params: sanguine.mldsa.Params, h: [u8], r: [i32], mut r1: [i32])
```

The packers and codecs of Algorithms 16 to 28 are public in the same namespace. Polynomials are
windows of canonical residues (MD-1, MD-3) and hints are bytes of 0 or 1 (MD-2); `key_seed` is
the 32-byte value the standard writes `K`.

```blood
// FIPS 204 Algorithms 16 to 19, one polynomial of 256 coefficients
pub fn simple_bit_pack(w: [i32], b: u64, mut out: [u8])          // out: 32 * bitlen(b) bytes
pub fn bit_pack(w: [i32], a: u64, b: u64, mut out: [u8])         // out: 32 * bitlen(a + b) bytes
pub fn simple_bit_unpack(v: [u8], b: u64, mut w: [i32])
pub fn bit_unpack(v: [u8], a: u64, b: u64, mut w: [i32])

// FIPS 204 Algorithms 20 and 21: h holds 256 * k bytes, y holds omega + k bytes
pub fn hint_bit_pack(params: sanguine.mldsa.Params, h: [u8], mut y: [u8])
pub fn hint_bit_unpack(params: sanguine.mldsa.Params, y: [u8], mut h: [u8]) -> bool

// FIPS 204 Algorithms 22 to 28
pub fn pk_encode(params: sanguine.mldsa.Params, rho: [u8], t1: [i32], mut pk: [u8])
pub fn pk_decode(params: sanguine.mldsa.Params, pk: [u8], mut rho: [u8], mut t1: [i32])
pub fn sk_encode(params: sanguine.mldsa.Params, rho: [u8], key_seed: [u8], tr: [u8],
                 s1: [i32], s2: [i32], t0: [i32], mut sk: [u8])
pub fn sk_decode(params: sanguine.mldsa.Params, sk: [u8], mut rho: [u8], mut key_seed: [u8], mut tr: [u8],
                 mut s1: [i32], mut s2: [i32], mut t0: [i32])
pub fn sig_encode(params: sanguine.mldsa.Params, c_tilde: [u8], z: [i32], h: [u8], mut sig: [u8])
pub fn sig_decode(params: sanguine.mldsa.Params, sig: [u8], mut c_tilde: [u8], mut z: [i32], mut h: [u8]) -> bool
pub fn w1_encode(params: sanguine.mldsa.Params, w1: [i32], mut out: [u8])
```

`hint_bit_unpack` and `sig_decode` return `bool`, `false` standing for the symbol the standard
writes for a malformed hint; `h` is then zero. Lengths are the standard's and are asserted under
DER-1. The functions the map above names and neither listing declares (`rej_ntt_poly`,
`rej_bounded_poly`, `high_bits`, `low_bits`, the two coefficient helpers) are `priv`. The first
listing of this section was not compiled. The second one is in `encode.blood`.

| Function | Preconditions (lengths in bytes or coefficients) | Postcondition | Failure |
|---|---|---|---|
| `keygen` | `xi` 32; `pk` = `pk_len`; `sk` = `sk_len` | `(pk, sk)` equal Alg. 6 on `xi` | `LoopBound` at `MlDsaRejNttPoly` or `MlDsaRejBoundedPoly`; outputs zero |
| `sign` | `sk` = `sk_len`; `rnd` 32; `sig` = `sig_len`; `m_prime` any length | `sig` equals Alg. 7 on `(sk, M', rnd)` | `LoopBound` at `MlDsaRejNttPoly`, `MlDsaSampleInBall` or `MlDsaSignLoop`; `sig` zero |
| `verify` | none | The Boolean of Alg. 8; `false` if a length differs from the parameter set | none (MD-5) |
| `sample_in_ball` | `c_tilde` = `lambda / 4`; `c` 256 | `c` equals Alg. 29: `tau` coefficients equal to 1 or `q - 1`, zero elsewhere | `LoopBound { site: MlDsaSampleInBall }`; `c` zero |
| `expand_a` | `rho` 32; `a_hat` = `256 * k * l` | `a_hat` equals Alg. 32 | `LoopBound { site: MlDsaRejNttPoly }`; output zero |
| `expand_s` | `rho_prime` 64; `s1` = `256 * l`; `s2` = `256 * k` | Residues of the values of Alg. 33, which lie in `[-eta, eta]` | `LoopBound { site: MlDsaRejBoundedPoly }`; outputs zero |
| `expand_mask` | `rho_pp` 64; `kappa + l <= 65536`; `y` = `256 * l` | Residues of the values of Alg. 34 | none |
| `power2round` | 256 coefficients each | `t1`, and the residue of `t0`, of Alg. 35 | none |
| `decompose` | 256 coefficients each | `r1`, and the residue of `r0`, of Alg. 36 | none |
| `make_hint` | `z`, `r` 256 coefficients; `h` 256 bytes | `h` equals Alg. 39 per coefficient; the result is the number of ones | none |
| `use_hint` | `h` 256 bytes of 0 or 1; `r`, `r1` 256 coefficients | `r1` equals Alg. 40 per coefficient | none |

Length preconditions follow rule DER-1 of [RFC-0009](RFC-0009-ml-kem.md#conformance-surface): they
are asserted on entry; a violation is a bug in the caller. `verify` has no precondition, because
FIPS 204 section 3.6.2 requires `false` for a public key or signature of another length.

`m_prime` is the formatted message of Alg. 7 as bytes. It is absorbed into the hash that produces
`mu` in one pass and is never copied by the engine.

### Loop bounds

| Site | Algorithm | Constant | Value and unit | Counted |
|---|---|---|---|---|
| `MlDsaRejNttPoly` | Alg. 30 | `MLDSA_REJ_NTT_POLY_MAX_BYTES` | 894 bytes of G output (298 squeezes of 3 bytes) | per polynomial |
| `MlDsaRejBoundedPoly` | Alg. 31 | `MLDSA_REJ_BOUNDED_POLY_MAX_BYTES` | 481 bytes of H output | per polynomial |
| `MlDsaSampleInBall` | Alg. 29 | `MLDSA_SAMPLE_IN_BALL_MAX_BYTES` | 221 bytes of H output, the 8 sign bytes included | per call |
| `MlDsaSignLoop` | Alg. 7 lines 10 to 32 | `MLDSA_SIGN_MAX_ITERATIONS` | 814 iterations | per signature |

The values are the minimum limits of FIPS 204 Appendix C, Table 3, each reached with probability
about 2^-256 or less. A sampler that has not finished after its byte limit, or a signing loop that
has not produced a signature after 814 iterations, wipes its state and fails
`Fault.LoopBound { site }`. The fault carries the site only, the same value for every execution
that reaches the bound, as Appendix C requires.

Consequence used by `expand_mask`: the counter passed to it is at most `813 * l`, so `kappa + r`
is at most `814 * 7 - 1 = 5,697` and always fits the two-byte encoding of Alg. 34.

As in RFC-0009, each public fallible function is a one-line wrapper over a private core. The cores
take a private record `Limits` with the four values; the wrappers pass the constants above. Tests
in the same namespace pass reduced limits to force each site: 765 bytes for `RejNTTPoly` (256
coefficients need at least 768), 127 for `RejBoundedPoly` (at least 128), `7 + tau` for
`SampleInBall` (at least `8 + tau`), and 0 iterations for the signing loop.

### Signing

`sign` follows Alg. 7 with these fixed points.

1. Assert lengths. Create the workspace; register its destruction and the zeroing of `sig` for the
   failure path.
2. Decode `sk`. Expand `A` from `rho` before any other computation; a fault here depends on public
   data only.
3. `mu = H(tr || M', 64)`, then `rho'' = H(K || rnd || mu, 64)`.
4. Run at most `MLDSA_SIGN_MAX_ITERATIONS` iterations of lines 11 to 31, with `kappa` increasing
   by `l`.
5. On the first accepted iteration, `sig_encode` writes `sig`.

| Id | Invariant |
|---|---|
| MD-4 | `sig` is written once, by `sig_encode`, after an iteration passed all four checks of Alg. 7 lines 23 and 28. A rejected iteration writes nothing outside the workspace. On failure `sig` is zero. |
| MD-6 | When `keygen`, `sign` or `verify` returns, every value it computed other than its designated output has been overwritten with zeros. One private linear workspace per call holds all polynomial and byte scratch in separate heap cells; its sink is registered with `defer` before the first fallible step, and the compiler rejects a path that skips it. |
| MD-7 | For every `sk` of the right length, `sign` returns a signature or a `Fault.LoopBound`; it does not trap. `sk_decode` is total: every field value maps to a residue, including values outside `[-eta, eta]`, which Alg. 25 notes a malformed key can contain. |

Hedged and deterministic signing differ only in `rnd`: 32 bytes drawn through `Marrow`, or 32 zero
bytes (FIPS 204 section 3.4, Alg. 2 line 5).

### Verification

`verify` follows Alg. 8 and returns `false` in each of these cases, without distinguishing them:

| Case | Reference |
|---|---|
| `pk` or `sig` length differs from the parameter set | FIPS 204 section 3.6.2 |
| Hint encoding malformed: a per-polynomial counter below the running index or above `omega`; positions inside one polynomial not strictly increasing; a non-zero byte after the last used position | Alg. 21 lines 4, 9, 17; Alg. 8 line 3 |
| Infinity norm of `z` is `gamma1 - beta` or more | Alg. 8 line 13 |
| Recomputed `c_tilde` differs from the one in the signature | Alg. 8 line 13 |
| A sampling bound is reached while expanding `A` or the challenge | this RFC |

| Id | Invariant |
|---|---|
| MD-5 | `verify` is total: for arbitrary bytes it returns `true` or `false`, has no `fails` and no `needs` clause, and does not trap. Every 10-bit field of `t1` and every field of `z` decodes to a value in range, so decoding cannot fail; only the hint can be malformed. |

The comparison of `c_tilde` uses `sanguine.dialysis.ct_eq`. The workspace is wiped in verification
too (MD-6): FIPS 204 section 3.6.3 treats verification intermediates as sensitive for some uses.

### Secret values

| Value | FIPS 204 origin | Storage | Destroyed by |
|---|---|---|---|
| `xi` | Alg. 1 | Facade scratch (`WholeBlood`) | Facade, after `Scheme.derive` returns, on every path (MR-4) |
| `rho'`, `K` | Alg. 6 line 1 | Workspace; `K` also inside `sk` | Workspace sink |
| `s1`, `s2`, their transforms | Alg. 6 line 4; Alg. 7 lines 1 to 3 | Workspace | Workspace sink |
| `t`, `t0` and its transform | Alg. 6 lines 5, 6; Alg. 7 line 4 | Workspace | Workspace sink. `t0` is wiped although section 6.1 notes its low-order bits need not be regarded as secret |
| `sk` bytes | Alg. 6 line 10 | Caller's `sk` buffer (designated output) | `SecretKey.retire` |
| `rnd` | Alg. 2 line 5 | Facade scratch | Facade |
| `mu`, `rho''` | Alg. 7 lines 6, 7 | Workspace | Workspace sink |
| `y`, `w`, `w1`, `c_tilde` and `c` of rejected iterations | Alg. 7 lines 11 to 17 | Workspace | Workspace sink |
| `c s1`, `c s2`, `c t0`, `z`, `r0`, `h` before acceptance | Alg. 7 lines 18 to 26 | Workspace | Workspace sink |
| Verification intermediates `w'`, `w1'`, `mu` | Alg. 8 | Workspace | Workspace sink |
| XOF values that absorbed any value above: `H` of Alg. 6 line 1, `ExpandS`, `mu`, `rho''`, `ExpandMask`, the commitment hash, `SampleInBall` | `sanguine.hash` | Local `Shake256` values | `Shake256.wipe` on every exit path (HS-4 of [RFC-0007](RFC-0007-hash-and-xof-primitives.md)) |

### Source-level timing rules

ML-DSA instances of CT-1 to CT-5 ([06 — Security](../spec/06-security.md#side-channels)). The
division gate `tools/gate/division` (CT-2, [RFC-0021](RFC-0021-ci-gates-and-change-isolation.md))
scans this engine with an empty allowlist: quotients by public constants are shifts,
multiply-and-shift, or values stored in `Params`.

| Function | Secret operand | Rule |
|---|---|---|
| `decompose`, `high_bits`, `low_bits`, `make_hint` | `w`, `w - c s2`, `w - c s2 + c t0` | Division-free: the quotient by `2 * gamma2` is a multiply-and-shift with public constants, one pair per `gamma2`. The special case `r+ - r0 = q - 1` of Alg. 36 is a masked selection. |
| `power2round` | `t` | Shifts and masks. |
| Norm checks | `z`, `r0`, `c t0` | Scan all coefficients; combine with masks; one branch on the aggregate of each check. |
| `bit_pack`, `bit_unpack`, `sk_decode` | `s1`, `s2`, `t0`, `y`, `z` | Shifts and masks; no table. |
| `coeff_from_half_byte` | sampler output for `s1`, `s2` | The reduction modulo 5 for `eta = 2` is a multiply-and-shift. The acceptance is a number that advances the index, not a branch. |
| Sums, products, reductions | all secret polynomials | Barrett multiply-and-shift from RFC-0008; centring by masked subtraction (MD-1). |

By design of FIPS 204 and therefore unchanged (CT-5): the number of signing iterations depends on
the secret key and the message; `RejBoundedPoly` rejects bytes derived from `rho'`; `SampleInBall`
has running time and memory accesses that depend on its seed. A branch on an aggregate norm check
reveals only that an iteration was rejected. Verification handles public data and may be variable
time.

### Facade

Signatures are fixed in [02 — Public API](../spec/02-public-api.md#signing-and-verification).

```blood
namespace sanguine.clot
priv fn bind_message(ctx: Context, message: [u8]) -> Vec<u8>     // 0x00 || len(ctx) || ctx || message
```

`bind_message` implements the formatting of FIPS 204 Alg. 2 line 10 and Alg. 3 line 5. FIPS 205
uses the same formatting, so [RFC-0011](RFC-0011-slh-dsa.md) uses the same helper. `Context`
guarantees at most 255 bytes, which is the check of Alg. 2 line 1 and Alg. 3 line 1.

| Operation | Bounds on `P` | `needs` | `fails` | Draws | Engine call for an ML-DSA profile |
|---|---|---|---|---|---|
| `marrow.keygen<P>` | `pulse.Encoding + pulse.Scheme` | `Marrow` | `marrow.Error`, `sanguine.Fault` | `(MlDsaXi, 32)` | `Scheme.derive<P>(xi, mut sk, mut pk)`, which calls `derand.keygen(params, xi, mut pk, mut sk)` |
| `clot.seal<P>` | `pulse.Encoding + clot.SigProfile` | `Marrow` | `marrow.Error`, `sanguine.Fault` | `(MlDsaRnd, 32)` | `derand.sign(params, sk, bind_message(ctx, message), rnd, mut sig)` |
| `clot.seal_deterministic<P>` | `pulse.Encoding + clot.SigProfile` | none | `sanguine.Fault` | none | the same call with `rnd` equal to 32 zero bytes |
| `clot.verify<P>` | `pulse.Encoding + clot.VerifyProfile` | none | none | none | `derand.verify(params, vk, bind_message(ctx, message), sig)` |

`seal` and `seal_deterministic` match on `SigProfile.sig<P>()` and `verify` on
`VerifyProfile.verifier<P>()`; the arm `.MlDsa { params }` is specified here.

| Trait function | ML-DSA behaviour |
|---|---|
| `Encoding.id()` | `0x0201`, `0x0202`, `0x0203` |
| `Encoding.sizes()` | `public_key = pk_len`, `secret_key = sk_len`, `ciphertext = 0`, `signature_min = signature_max = sig_len`, `seed = 32` |
| `Encoding.check_public(bytes)` | Length differs from `pk_len`: `PublicKeyLength { got, want }`; otherwise `.None` |
| `Encoding.check_secret(bytes)` | Length differs from `sk_len`: `SecretKeyLength { got, want }`; otherwise `.None` |
| `SigProfile.sig()`, `VerifyProfile.verifier()` | `.MlDsa { params }` with the matching constructor |

`Signature.from_bytes<P>` rejects a length other than `sig_len` with
`SignatureLength { got, min, max }`. Key import checks length only: FIPS 204 defines no validity
check for an encoded private key, and MD-7 makes a malformed one harmless to memory safety.

### Failure modes

| Condition | Detected by | System response |
|---|---|---|
| Key or signature bytes of wrong length | `from_bytes` constructors | `assay.Rejected`; the engine is never reached |
| Context longer than 255 bytes | `Context.from_bytes` | `assay.Rejected` with `ContextLength` |
| Signature invalid for any reason in the Verification table | `derand.verify` | `clot.verify` returns `false` |
| Entropy unavailable or script mismatch in `seal` | `Marrow` layer | `marrow.Error`; no signature; scratch scrubbed |
| A loop bound reached in `keygen`, `seal` or `seal_deterministic` | bounded cores | `Fault.LoopBound { site }`; workspace destroyed; outputs zero. A hedged retry draws fresh randomness; a deterministic retry with the same inputs fails the same way |
| Length precondition violated by a direct caller of the conformance surface | DER-1 assertion | Trap; a bug in that caller |

### Decisions locked by this RFC

| Id | Decision | Reason |
|---|---|---|
| DSA-D1 | All algorithm code lives in `sanguine.mldsa.derand`; private fields and three constructors for `Params`. | Same as KEM-D1 and KEM-D2. |
| DSA-D2 | Canonical residues in `i32` storage at every boundary; centred values are transient (MD-1). Hints are bytes (MD-2). | NTT-CANON without exceptions; trace records of RFC-0016 compare without conversion. |
| DSA-D3 | Limits are the Appendix C minimums; samplers are bounded in bytes, the signing loop in iterations; limits enter through private cores. | Interoperability; a testable fault path without a public knob. |
| DSA-D4 | The facade builds `M'` in one buffer with `bind_message`. | One engine entry point per operation with the standard's shape; costs one copy of the message. |
| DSA-D5 | Key import checks length only. | FIPS 204 defines no other check; no vector exercises one. |
| DSA-D6 | The workspace is wiped in verification as well. | FIPS 204 section 3.6.3. |
| DSA-D7 | Messages are byte strings. | No in-scope vector or use case needs a partial byte. |

## Alternatives Considered

### Unbounded loops

FIPS 204 Appendix C advises against bounds. Rejected for the reasons given in
[RFC-0009](RFC-0009-ml-kem.md#alternatives-considered): the Lean model needs fuel, and Blood must
agree with it on every input.

### External-mu split to avoid copying the message

The facade could hash `tr || M'` itself and pass the 64-byte `mu` to the engine. FIPS 204 allows
`mu` to be computed in another module, and the split removes the message copy of DSA-D4. Rejected:
it is the external-mu interface, which 0.1 scopes out together with its vector groups, and it
would move a key-dependent hash into the facade.

### Two-part message argument

`sign` and `verify` could take a prefix and a message and absorb both, which also avoids the copy.
Rejected for 0.1: the internal functions would no longer have the argument list of Alg. 7 and 8,
which the harness and the Lean model mirror. The change stays possible later without touching
tier A.

### Range check of `s1`, `s2` on import

Rejecting private keys with coefficients outside `[-eta, eta]` would catch some corrupted keys.
Rejected: FIPS 204 defines no such check, the check cannot show that a key matches any public key,
and it would need a rejection variant that no vector exercises.

### A verification result with a reason

Returning which check failed helps debugging. Rejected: verification has one bit of output
(EM-3); reasons help an attacker craft inputs. The harness localises failures with trace points.

### Montgomery arithmetic (Alg. 49)

FIPS 204 Appendix A describes it and reference code uses it. Rejected for engine storage:
NTT-CANON keeps every trace record comparable with the Lean model. RFC-0008 allows Montgomery form
inside a kernel.

## Drawbacks

- `seal` and `verify` copy the message once to build `M'`.
- The conformance surface exposes the internal functions, although FIPS 204 section 6 says they
  should not be available to applications other than for testing. They are tier B and are not
  re-exported by the facade.
- `seal_deterministic` can fail with a fault that repeats for the same inputs. The probability is
  about 2^-256.
- Signing time depends on secret data by design of the standard (CT-5).
- Each call allocates and wipes a workspace; the expanded matrix alone is `1024 * k * l` bytes.
- Verification pays for wiping public intermediates.
- The timing rules are source-level only.

## Migration / Rollout

Nothing exists to migrate. [RFC-0003](RFC-0003-profile-dispatch.md#migration--rollout) puts
everything that is type-level or data in `v0.1-M3`: `sanguine.mldsa.Params` with its three
constructors and length functions; the `Encoding`, `SigProfile` and `VerifyProfile` instances of
the three profiles (identifier, sizes, length checks, `.MlDsa { params }`); their `Scheme`
instances; and `seal`, `seal_deterministic` and `verify`, declared with their final signatures.
Until this engine is merged, `derive` and the `.MlDsa` arms end in stand-ins that trap. This
milestone delivers the engine and replaces the stand-in bodies; it declares none of those items
again. Order of work, each step checked by the one before:

1. Lean model `Sanguine.MlDsa` and its ACVP oracle run; golden records for the `mldsa.*` points.
2. Packers, codecs and rounding functions with exhaustive and round-trip tests.
3. Samplers and expanders with private cores and limits.
4. `keygen`, `verify`, then `sign`; workspace sink.
5. Replacement of the stand-ins of the three profiles: the body of `Scheme.derive`, and
   `bind_message` with the `.MlDsa` arms of `seal`, `seal_deterministic` and `verify`.
   `check_public` and `check_secret` keep the length checks of M3; this RFC adds no scheme check.
6. Known-answer run; no-trap fuzzing; Wasm exports ([RFC-0018](RFC-0018-wasm-abi-and-build.md)).

After merge, a change that alters a byte at an `mldsa.*` trace point is a specification change
([RFC-0021](RFC-0021-ci-gates-and-change-isolation.md)). Release rules are in
[RFC-0022](RFC-0022-versioning-licensing-and-release-policy.md).

## Testing Strategy

Test names extend [07 — Testing strategy](../spec/07-testing-strategy.md#named-tests).

### Official vectors

ACVP files at the pinned tag ([RFC-0017](RFC-0017-kat-harness-and-vector-provenance.md)).

| Test | File | In scope | Skipped by scope | Harness action | Expected |
|---|---|---|---|---|---|
| `mldsa.kat.keygen` | `ML-DSA-keyGen-FIPS204` | 75 | 0 | Feed `(MlDsaXi, seed)`; `marrow.keygen<P>()` | `pk`, `sk` byte-equal |
| `mldsa.kat.siggen.external` | `ML-DSA-sigGen-FIPS204`, interface `external`, pure | 90 | 90 (pre-hash) | Deterministic groups: `seal_deterministic`. Hedged groups: feed `(MlDsaRnd, rnd)`; `seal`. Context through `Context.from_bytes` | `signature` byte-equal |
| `mldsa.kat.siggen.internal` | same file, interface `internal`, `externalMu` false | 90 | 90 (`externalMu` true) | `derand.sign` with `message` as `M'` and `rnd`, or 32 zero bytes for deterministic groups | `signature` byte-equal |
| `mldsa.kat.sigver.external` | `ML-DSA-sigVer-FIPS204`, interface `external`, pure | 45 | 45 (pre-hash) | `PublicKey.from_bytes`, `Signature.from_bytes`, `clot.verify` | Result equals `testPassed` |
| `mldsa.kat.sigver.internal` | same file, interface `internal`, `externalMu` false | 45 | 45 (`externalMu` true) | `derand.verify` | Result equals `testPassed` |

Totals: 345 cases in scope, 270 skipped by scope. The verification file modifies the message, the
commitment, the hint and `z`; every key and signature in it has the correct length, so wrong
lengths are covered by the engine tests below. The Lean model runs the same in-scope cases.

### Engine tests

| Test | Input | Expected |
|---|---|---|
| `mldsa.tamper` | Per set, a valid signature with one bit flipped in the first and last byte of `c_tilde`, of `z` and of `h`; a changed message; a changed context; empty versus non-empty context | `verify` returns `false` |
| `mldsa.hint.malformed` | Hint bytes violating each condition of Alg. 21: counter below the running index; counter above `omega`; equal positions; decreasing positions; non-zero padding | `false`; no trap |
| `mldsa.context_limit` | Contexts of 0, 255 and 256 bytes | Sign and verify succeed for 0 and 255; `ContextLength { got: 256 }` |
| `mldsa.lengths` | `Signature.from_bytes` and key constructors one byte short and long; `derand.verify` with the same inputs | `SignatureLength`, `PublicKeyLength`, `SecretKeyLength`; `false` |
| `mldsa.modes` | `seal_deterministic` twice on one input; `seal` with two scripted `rnd` values | Identical signatures; different signatures; all verify; draw log is `(MlDsaRnd, 32)` or empty |
| `mldsa.decompose.exhaustive` (slow) | Every `r` in `[0, q)` for both `gamma2` | `r1` and the residue of `r0` equal Alg. 36 computed with integer division in the test |
| `mldsa.power2round.exhaustive` (slow) | Every `r` in `[0, q)` | `r = t1 * 2^13 + t0` for the centred `t0`, which lies in `(-4096, 4096]` |
| `mldsa.hint.roundtrip` | Random `r` and `z` with infinity norm at most `gamma2` | `use_hint(make_hint(z, r), r)` equals `high_bits(r + z)` |
| `mldsa.codec.roundtrip` | Generated keys and signatures; every `(a, b)` pair used with `bit_pack` | Decode of encode is the identity |
| `mldsa.half_byte.all` | All 16 inputs of `coeff_from_half_byte` for `eta` 2 and 4 | Equal to Alg. 15 |
| `mldsa.fault.sites` | Each sampler core with the reduced limit above; `sign` core with 0 iterations | `LoopBound` with the matching site; outputs zero |
| `mldsa.fault.boundary` | A fixed input, with the bytes consumed `N` per sampler and the iterations `I` of signing obtained once by evaluating the Lean model and committed in the test file beside the input | Success at `N` and `I`; fault at `N - 1` (or `N - 3` for `RejNTTPoly`) and `I - 1` |
| `mldsa.fault.verify_false` | `verify` core with reduced limits on a valid signature | `false` |
| `mldsa.kappa.range` | Constants | `MLDSA_SIGN_MAX_ITERATIONS * 7 - 1 < 65536` |
| `mldsa.sk.malformed` | Per set, zeros, ones and ten arbitrary keys of length `sk_len` to `seal_deterministic` | A signature or `Fault.LoopBound`; no trap (MD-7) |
| `mldsa.sk.malformed.search` | `blood test --fuzz`: arbitrary bytes of length `sk_len` to the `sign` core of ML-DSA-44 with one iteration. The interpreter that runs the search has a step limit, which the full loop exceeds for some keys | As above, and a zero signature after the fault |
| `mldsa.no_trap` | `blood test --fuzz`: arbitrary bytes to the constructors and to `derand.verify` | No trap (NT-1, MD-5) |
| `mldsa.workspace.wiped` | As `mlkem.workspace.wiped`, for the three cores | Every element of every field is zero |
| `mldsa.bound.constants` | The Blood constants | 894, 481, 221, 814. Equality with the Lean constants is checked by `sanguine-harness check` on the golden manifest (rule LM-2 of [RFC-0015](RFC-0015-lean-spec-architecture-and-proofs.md)) |
| `mldsa.sizes` | `Encoding.sizes<P>()` for the three profiles | Equal to the parameter table |

### Differential and structural checks

- Trace replay and fuzzing at the eleven `mldsa.*` points and the two `ntt.8380417.*` points
  ([RFC-0016](RFC-0016-traces-and-differential-conformance.md)), which fixes the content of the
  `mldsa` suite and of the golden file `mldsa.ndjson`.
- A signature mismatch is reported with the component names `c_tilde`, `z[i]` and `h` of
  [RFC-0016](RFC-0016-traces-and-differential-conformance.md#differential-report), located with
  the offsets table.
- `marrow.schedule` asserts the draw rows; the signature gate asserts that `seal_deterministic` and
  `verify` have no `needs` clause and that `verify` has no `fails` clause.
- Proof check for `ntt_inverse_8380417` ([RFC-0015](RFC-0015-lean-spec-architecture-and-proofs.md)).
- `wasm.parity.kat` and `wasm.parity.traces` run the same vectors through `sanguine.wasm`.

## Open Questions

- OPEN QUESTION (OQ-3, owner AbdelStark): should the 32-byte seed form of the private key, used by
  the ACVP `-tr1` revision, be importable? Resolution: revisit when planning v0.2; adopting it
  changes `SecretKey<P>` for ML-DSA and needs a successor RFC
  ([00 — Overview](../spec/00-overview.md#open-questions)).

## References

- FIPS 204, Module-Lattice-Based Digital Signature Standard, 2024-08-13,
  https://doi.org/10.6028/NIST.FIPS.204: sections 3.4, 3.6, 3.7, 4, 5, 6, 7; Algorithms 1 to 49;
  Appendix C.
- NIST ACVP-Server, tag `v1.1.0.44`, `gen-val/json-files/ML-DSA-keyGen-FIPS204`,
  `ML-DSA-sigGen-FIPS204`, `ML-DSA-sigVer-FIPS204`.
- `PRD.md` section 2; section 3, FR1, FR2, FR4, FR7; section 5, M4.
- [02 — Public API](../spec/02-public-api.md), [03 — Data model](../spec/03-data-model.md#parameter-records),
  [04 — Error model](../spec/04-error-model.md), [06 — Security](../spec/06-security.md).
- [RFC-0003](RFC-0003-profile-dispatch.md), [RFC-0004](RFC-0004-wholeblood-and-dialysis.md),
  [RFC-0005](RFC-0005-marrow-entropy-service.md), [RFC-0006](RFC-0006-assay-rejection-service.md),
  [RFC-0007](RFC-0007-hash-and-xof-primitives.md), [RFC-0008](RFC-0008-ring-arithmetic-and-ntt.md),
  [RFC-0009](RFC-0009-ml-kem.md), [RFC-0011](RFC-0011-slh-dsa.md),
  [RFC-0015](RFC-0015-lean-spec-architecture-and-proofs.md),
  [RFC-0016](RFC-0016-traces-and-differential-conformance.md),
  [RFC-0017](RFC-0017-kat-harness-and-vector-provenance.md).
