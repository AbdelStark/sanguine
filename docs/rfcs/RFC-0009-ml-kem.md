# RFC-0009: ML-KEM (FIPS 203)

- Status: Accepted
- Authors: AbdelStark
- Created: 2026-12-30
- Target milestone: v0.1-M4 FIPS 203/204/205 compliance

## Summary

This RFC fixes how sanguine implements ML-KEM-512, ML-KEM-768 and ML-KEM-1024: one engine driven
by a parameter record, a derandomised conformance surface that maps one-to-one onto FIPS 203
Algorithms 5 to 18, and the facade operations `marrow.keygen`, `pulse.transfuse` and `pulse.absorb`
with their exact capability rows. It names the invariants that make decapsulation an
implicit-rejection function with no path to `Assay`, bounds the one unbounded loop of the
standard, lists every secret value with its storage and its point of destruction, and maps the
official vectors to named tests.

## Motivation

`PRD.md` section 2 puts ML-KEM for three parameter sets in scope, section 3 requires exact effect
rows (FR1), linear secrets (FR2), profile-typed entry points (FR4) and implicit rejection that
cannot leak through `Assay` (FR5), and section 5 (M4) requires every official vector to pass
through `Marrow.KatReplay` with no test-only library path.

FIPS 203 leaves an implementer several places to go wrong without failing a round-trip test:

- The matrix index order in `SampleNTT(rho || j || i)`, the rounding in `Compress`, and the bit
  order of the coders are transcription hazards that only vectors or an oracle catch.
- Three constructions leak in common implementations: division by `q` on secret values
  (the KyberSlash class), a branch on the re-encryption comparison, and an early exit that makes
  failure depend on the ciphertext.
- `SampleNTT` has no deterministic bound, while the Lean model must be a total function and the
  Blood code must behave identically on every input.
- FIPS 203 section 3.3 requires that only the designated output survives an operation.

An implementation issue cannot settle these case by case. This RFC settles them once, so that
the engine, the Lean model `Sanguine.MlKem` and the harness are written against one contract.

## Goals

- One engine for the three parameter sets, selected by a value of `sanguine.mlkem.Params`.
- A function-by-function map from FIPS 203 to Blood functions, Lean definitions and trace points.
- Decapsulation that always returns 32 bytes, selects without branching, has no `needs` clause,
  and whose only failure cannot depend on the ciphertext (MK-1, MK-2, MK-3).
- Input checks of FIPS 203 sections 7.2 and 7.3 performed when bytes become typed values.
- A bounded `SampleNTT` with the limit of FIPS 203 Appendix B.
- A complete inventory of secret values and the rule that destroys them.
- Named tests, including the mapping of the pinned ACVP files.

## Non-Goals

- Hybrid combiners (`RhPos`), key transport formats and protocol integration.
- The seed form of the decapsulation key (ACVP `-tr1` revision); see Open Questions.
- The optional key-pair consistency checks of FIPS 203 section 7.1 beyond what section 7.3
  requires.
- Machine-level constant-time guarantees. The rules here constrain source code only
  ([06 — Security](../spec/06-security.md#side-channels)).
- Speed parity with optimised implementations
  ([08 — Performance budget](../spec/08-performance-budget.md#non-goals)).

## Proposed Design

### Placement

| Namespace | Contents | Visibility |
|---|---|---|
| `sanguine.mlkem` | `Params`, its three constructors, size accessors, constants | public, tier B |
| `sanguine.mlkem.derand` | Every algorithm of FIPS 203 sections 4 to 6 | public functions are tier B; bounded cores and the workspace are `priv` |
| `sanguine.pulse` | Profile implementations, `transfuse`, `absorb` | tier A |

The engine depends on `sanguine.hash` ([RFC-0007](RFC-0007-hash-and-xof-primitives.md)),
`sanguine.ntt` ([RFC-0008](RFC-0008-ring-arithmetic-and-ntt.md)) and `sanguine.dialysis`
([RFC-0004](RFC-0004-wholeblood-and-dialysis.md)) and on nothing else. No function below the
facade has a `needs` clause (LAY-2).

All algorithm code sits in the `derand` namespace. `priv` in Blood 0.0.27 makes an item visible in
the declaring file and in every block of the declaring namespace
([RFC-0001](RFC-0001-toolchain-and-language-mapping.md),
[RFC-0002](RFC-0002-workspace-layout-and-zero-unsafe-policy.md#visibility-and-bridge-blocks)), so
a function in `sanguine.mlkem.derand` can call a private function of `sanguine.mlkem` only if both
blocks are in one file. With the private bounded cores described under [Loop bound](#loop-bound)
in the namespace of their callers, the three internal functions and the in-namespace tests reach
them whatever the file split. That nothing else in the library reaches them holds on one
condition: no file holds a block of `sanguine.mlkem` or `sanguine.mlkem.derand` together with a
block of another namespace, and no file outside `pkg/sanguine/mlkem/` opens either. Rule BR-1 of
the `visibility` gate ([RFC-0021](RFC-0021-ci-gates-and-change-isolation.md#visibility-checks))
checks it on the non-test files of the library; this RFC defines no bridge block.

### Parameter sets

| Profile | `ProfileId` | `k` | `eta1` | `eta2` | `du` | `dv` | ek bytes | dk bytes | ct bytes | NIST category |
|---|---|---|---|---|---|---|---|---|---|---|
| ML-KEM-512, `Profile<TypeO, RhNeg, MlKem>` | `0x0101` | 2 | 3 | 2 | 10 | 4 | 800 | 1,632 | 768 | 1 |
| ML-KEM-768, `Profile<TypeA, RhNeg, MlKem>` | `0x0102` | 3 | 2 | 2 | 10 | 4 | 1,184 | 2,400 | 1,088 | 3 |
| ML-KEM-1024, `Profile<TypeAB, RhNeg, MlKem>` | `0x0103` | 4 | 2 | 2 | 11 | 5 | 1,568 | 3,168 | 1,568 | 5 |

Values are FIPS 203 Tables 2 and 3. Fixed for all sets: `n = 256`, `q = 3329`, shared secret 32
bytes, seeds `d`, `z`, `m` 32 bytes each.

```blood
namespace sanguine.mlkem

@derive(Copy, Eq, Show)
pub struct Params { priv k: u64, priv eta1: u64, priv eta2: u64, priv du: u64, priv dv: u64 }

pub fn ml_kem_512() -> Params
pub fn ml_kem_768() -> Params
pub fn ml_kem_1024() -> Params

pub fn Params.ek_len(p: Params) -> u64      // 384k + 32
pub fn Params.dk_len(p: Params) -> u64      // 768k + 96
pub fn Params.ct_len(p: Params) -> u64      // 32 (du * k + dv)

pub const SEED_BYTES: u64 = 32
pub const SHARED_SECRET_BYTES: u64 = 32
pub const MLKEM_SAMPLE_NTT_MAX_BYTES: u64 = 840
```

The fields are private and the three constructors are the only way to obtain a `Params` outside
`pkg/sanguine/mlkem/` (the condition under [Placement](#placement)), so no caller holds a record
outside FIPS 203 Table 2. The engine in `sanguine.mlkem.derand` reads the fields directly: Blood
0.0.27 accepts a read of a private field from another namespace of the same package (rule WB-4 of
[RFC-0004](RFC-0004-wholeblood-and-dialysis.md)). FIPS 203 section 7 requires that the parameter set
in use matches the inputs; the type parameter `P` of the facade and this closed record set
discharge that requirement.

### Representation rules

| Id | Rule |
|---|---|
| MK-6 | A polynomial is 256 coefficients of type `u16` holding canonical residues in `[0, 3329)`. This holds for every argument and result of a public function in `sanguine.mlkem.derand`, extending NTT-CANON to engine storage. |
| MK-7 | A vector or matrix is a contiguous `[u16]` of 256 coefficients per polynomial, row-major. Functions receive windows of it (`v[256 * i..256 * (i + 1)]`). Polynomial storage is heap cells, never stack locals (ST-3). |
| MK-8 | No call receives two windows of one buffer when one of them is mutable. Blood rejects such a call (`live_view`), so every kernel reads from one buffer and writes to another, or works in place on a single window. |

MK-7 and MK-8 are met by the window form of
[RFC-0008](RFC-0008-ring-arithmetic-and-ntt.md) (its rule RA-1): `forward_3329` and
`inverse_3329` run in place on a `mut [u16]` window of 256 coefficients, and `multiply_ntts_3329`,
`add_assign_3329` and `sub_assign_3329` write to a destination window that belongs to a different
buffer from their operands. The workspace keeps one scratch polynomial for products. Secret
polynomials are never held in the value type `Poly3329` (LN-6).

### Function map

Blood functions are in `sanguine.mlkem.derand` unless a namespace is given. Lean definitions are in
`Sanguine.MlKem` unless a namespace is given; module layout is owned by
[RFC-0015](RFC-0015-lean-spec-architecture-and-proofs.md). Trace points are those of
[RFC-0016](RFC-0016-traces-and-differential-conformance.md).

| FIPS 203 | Blood function | Lean definition | Trace point |
|---|---|---|---|
| Alg. 3 BitsToBytes, Alg. 4 BytesToBits | none; the coders work on bytes, least-significant bit first | `bitsToBytes`, `bytesToBits` | none |
| Alg. 5 ByteEncode_d | `encode_poly` | `byteEncode` | through `mlkem.kpke.*` |
| Alg. 6 ByteDecode_d | `decode_poly` | `byteDecode` | through `mlkem.kpke.*` |
| Eq. 4.7 Compress_d, Eq. 4.8 Decompress_d | `compress_poly`, `decompress_poly` | `compress`, `decompress` | through `mlkem.kpke.*` |
| Alg. 7 SampleNTT | `sample_ntt` | `sampleNTT` | `mlkem.sample_ntt` |
| Alg. 8 SamplePolyCBD | `sample_cbd` | `samplePolyCBD` | `mlkem.sample_cbd` |
| Alg. 9 NTT | `sanguine.ntt.forward_3329` | `Ring.ntt3329` | `ntt.3329.forward` |
| Alg. 10 inverse NTT | `sanguine.ntt.inverse_3329` | `Ring.intt3329` | `ntt.3329.inverse` |
| Alg. 11 MultiplyNTTs, Alg. 12 BaseCaseMultiply | `sanguine.ntt.multiply_ntts_3329` | `Ring.multiplyNTTs3329` | `ntt.3329.multiply` |
| Alg. 13 K-PKE.KeyGen | `kpke_keygen` | `KPke.keyGen` | `mlkem.kpke.keygen` |
| Alg. 14 K-PKE.Encrypt | `kpke_encrypt` | `KPke.encrypt` | `mlkem.kpke.encrypt` |
| Alg. 15 K-PKE.Decrypt | `kpke_decrypt` | `KPke.decrypt` | `mlkem.kpke.decrypt` |
| Alg. 16 ML-KEM.KeyGen_internal | `keygen` | `keyGenInternal` | `mlkem.keygen` |
| Alg. 17 ML-KEM.Encaps_internal | `encaps` | `encapsInternal` | `mlkem.encaps` |
| Alg. 18 ML-KEM.Decaps_internal | `decaps` | `decapsInternal` | `mlkem.decaps` |
| Alg. 19 ML-KEM.KeyGen | `sanguine.marrow.keygen<P>` through `Scheme.derive<P>` | none: randomness is an argument in Lean | `marrow.draws` |
| Alg. 20 ML-KEM.Encaps | `sanguine.pulse.transfuse<P>` | none | `marrow.draws` |
| Alg. 21 ML-KEM.Decaps | `sanguine.pulse.absorb<P>` | none | none |
| Section 7.2 encapsulation key check | `first_unreduced_coefficient`, length comparison in `Encoding.check_public` | `checkEk` | negative records with `expect` |
| Section 7.3 decapsulation input check | `embedded_hash_matches`, length comparisons in `Encoding.check_secret` and `Ciphertext.from_bytes` | `checkDk`, `checkCt` | negative records with `expect` |
| Section 4.1 PRF, H, J, G, XOF | SHAKE256, SHA3-256, SHAKE256 with 32-byte output, SHA3-512, SHAKE128 from `sanguine.hash` | `Hash.*` | `hash.*` |

Transcription hazards that the trace points exist to catch:

- Alg. 13 line 5 and Alg. 14 line 6 sample `A[i, j]` from `rho || j || i`: byte 32 of the seed is
  the column index, byte 33 the row index. Covered by `mlkem.sample_ntt` and `mlkem.kpke.keygen`.
- Alg. 13 line 1 hashes `d || k`, where `k` is one byte.
- Alg. 14 uses the transpose of `A` for `u`; Alg. 13 does not.
- The PRF counter `N` runs across `s` then `e` in Alg. 13, and across `y`, `e1`, `e2` in Alg. 14.

### Conformance surface

```blood
namespace sanguine.mlkem.derand

// FIPS 203 Algorithms 16, 17, 18
pub fn keygen(params: sanguine.mlkem.Params, d: [u8], z: [u8], mut ek: [u8], mut dk: [u8]) fails { sanguine.Fault }
pub fn encaps(params: sanguine.mlkem.Params, ek: [u8], m: [u8], mut ct: [u8], mut ss: [u8]) fails { sanguine.Fault }
pub fn decaps(params: sanguine.mlkem.Params, dk: [u8], ct: [u8], mut ss: [u8]) fails { sanguine.Fault }

// FIPS 203 Algorithms 13, 14, 15
pub fn kpke_keygen(params: sanguine.mlkem.Params, d: [u8], mut ek_pke: [u8], mut dk_pke: [u8]) fails { sanguine.Fault }
pub fn kpke_encrypt(params: sanguine.mlkem.Params, ek_pke: [u8], m: [u8], r: [u8], mut ct: [u8]) fails { sanguine.Fault }
pub fn kpke_decrypt(params: sanguine.mlkem.Params, dk_pke: [u8], ct: [u8], mut m: [u8])

// FIPS 203 Algorithms 5 to 8, equations 4.7 and 4.8
pub fn sample_ntt(seed: [u8], mut a_hat: [u16]) fails { sanguine.Fault }
pub fn sample_cbd(eta: u64, bytes: [u8], mut f: [u16])
pub fn encode_poly(d: u64, f: [u16], mut out: [u8])
pub fn decode_poly(d: u64, bytes: [u8], mut f: [u16])
pub fn compress_poly(d: u64, mut f: [u16])
pub fn decompress_poly(d: u64, mut f: [u16])

// predicates behind the input checks of FIPS 203 sections 7.2 and 7.3
pub fn first_unreduced_coefficient(encoded: [u8]) -> Option<u64>
pub fn embedded_hash_matches(params: sanguine.mlkem.Params, dk: [u8]) -> bool
```

| Function | Length preconditions | Postcondition | Failure |
|---|---|---|---|
| `keygen` | `d`, `z` 32; `ek` = `ek_len`; `dk` = `dk_len` | `ek`, `dk` equal Alg. 16 on `(d, z)` | `LoopBound { site: MlKemSampleNtt }`; `ek` and `dk` are zero |
| `encaps` | `ek` = `ek_len`; `m` 32; `ct` = `ct_len`; `ss` 32 | `(ss, ct)` equal Alg. 17 on `(ek, m)` | same fault; `ct` and `ss` are zero |
| `decaps` | `dk` = `dk_len`; `ct` = `ct_len`; `ss` 32 | `ss` equals Alg. 18 on `(dk, ct)` | same fault; `ss` is zero |
| `kpke_keygen`, `kpke_encrypt` | as FIPS 203 Alg. 13, 14 | outputs equal the algorithm | same fault; outputs are zero |
| `kpke_decrypt` | as Alg. 15 | `m` equals Alg. 15 | none |
| `sample_ntt` | `seed` 34; `a_hat` 256 | `a_hat` equals Alg. 7 | same fault; `a_hat` is zero |
| `sample_cbd` | `eta` in {2, 3}; `bytes` = `64 * eta`; `f` 256 | `f` equals Alg. 8 | none |
| `encode_poly`, `decode_poly` | `d` in {1, 4, 5, 10, 11, 12}; byte length `32 * d`; 256 coefficients | Alg. 5, Alg. 6; `decode_poly` with `d = 12` reduces modulo `q` | none |
| `compress_poly`, `decompress_poly` | `d` in {1, 4, 5, 10, 11}; 256 coefficients | Eq. 4.7, Eq. 4.8, in place | none |
| `first_unreduced_coefficient` | length a multiple of 3 | index of the first 12-bit field that is 3329 or more, else `.None` | none |
| `embedded_hash_matches` | `dk` = `dk_len` | `true` exactly when SHA3-256 of `dk[384k..768k + 32]` equals `dk[768k + 32..768k + 64]` | none |

Rule DER-1: every function above asserts its length preconditions on entry. A violation is a bug
in the caller and traps at that assertion, before any output is written. The facade sizes every
buffer from the same `Params` accessors and passes only typed values, and the harness sizes its
buffers the same way, so no path from untrusted bytes reaches a failing assertion (NT-1). The
assertion on the ciphertext in `decaps` is also the ciphertext type check that FIPS 203 section
7.3 requires on every execution; on a `Ciphertext<P>` it cannot fail.

These functions are the standard's internal interfaces. FIPS 203 section 3.3 states that they are
for testing; applications use the facade.

### Loop bound

`SampleNTT` is the only loop in FIPS 203 without a deterministic bound. sanguine bounds it.

| Item | Value |
|---|---|
| Site | `sanguine.Site.MlKemSampleNtt` |
| Constant | `MLKEM_SAMPLE_NTT_MAX_BYTES = 840` output bytes of SHAKE128 per polynomial |
| Source | FIPS 203 Appendix B, Table 4: 280 iterations, each consuming one 3-byte squeeze (Alg. 7 line 5); probability of reaching the limit 2^-261 |
| Behaviour at the bound | If fewer than 256 coefficients were accepted after 840 bytes: wipe the XOF state and the partial polynomial, fail `Fault.LoopBound { site: MlKemSampleNtt }` |

The value is the minimum FIPS 203 permits. Appendix B advises against bounding; the bound is kept
because the Lean model needs fuel to be total and both implementations must agree on every input
(see Alternatives). The fault value is the same for every execution that reaches the bound, as
Appendix B requires.

Each public fallible function is a one-line wrapper over a private core that takes the byte limit
as its last argument (`sample_ntt_core`, `expand_matrix_core`, `kpke_keygen_core`,
`kpke_encrypt_core`, `keygen_core`, `encaps_core`, `decaps_core`). The wrappers pass
`MLKEM_SAMPLE_NTT_MAX_BYTES`. Tests in the same namespace call a core with a limit below 384, the
least number of bytes that can yield 256 coefficients, which forces the fault deterministically.
No public function accepts a limit, so no caller can lower it.

### Implicit rejection

`decaps` executes these steps in this order.

1. Assert lengths (DER-1). Create the workspace. Register its destruction and the zeroing of `ss`
   for the failure path.
2. Expand the matrix from `rho = dk[768k..768k + 32]`. This is the only step that can fail.
3. `m' = kpke_decrypt(dk[0..384k], ct)`.
4. `(K', r') = G(m' || dk[768k + 32..768k + 64])`.
5. `K_bar = J(dk[768k + 64..768k + 96] || ct)`. Always computed.
6. `c'` = K-PKE.Encrypt of `m'` with `r'` under `dk[384k..768k + 32]`, using the matrix of step 2.
7. `bit = sanguine.dialysis.ct_eq(ct, c')`.
8. `sanguine.dialysis.ct_select_bytes(bit, mut ss, K', K_bar)`.
9. Destroy the workspace.

| Id | Invariant | Mechanism |
|---|---|---|
| MK-1 | A re-encryption mismatch yields `J(z || c)`; no branch, early exit or failure depends on the comparison. | Steps 5 to 8: both candidates always exist; selection is a mask operation; `bit` is passed to nothing but `ct_select_bytes`. |
| MK-2 | The only failure of `decaps`, and therefore of `pulse.absorb`, is `Fault.LoopBound { site: MlKemSampleNtt }`, and it is independent of the ciphertext. | Step 2 runs before the ciphertext is read and depends only on `rho`, a public value stored in the key. Steps 3 to 9 cannot fail. |
| MK-3 | For every `dk` and `ct` of the right lengths, `decaps` writes exactly 32 bytes or fails as in MK-2. It has no `needs` clause, so it cannot call `Assay`. | Total coders (`decode_poly` reduces), DER-1, signature gate (AS-3). |
| MK-4 | When a `derand` function returns, normally or by failure, every value it computed other than its designated outputs has been overwritten with zeros; on failure the outputs are zero as well. | One linear workspace per call, see Secret values. |
| MK-5 | The functions listed under Source-level timing rules contain no `/`, no `%`, no secret-indexed lookup and no secret-dependent branch. | Review; gate CT-2. |

For a key produced by `marrow.keygen` the expansion of step 2 already succeeded during key
generation with the same `rho`, so the fault of MK-2 is unreachable for generated keys.

FIPS 203 section 6.3 forbids returning the comparison result in any form and requires its
destruction. `bit` is a local `u8`; it is never written to the heap, never returned and never
compared. Copies the compiler keeps in a register or stack slot are outside what sanguine can
wipe (MEM-3).

### Secret values

Each `derand` call owns one private linear workspace record whose fields are separate heap cells
for polynomial storage (`Vec<u16>`) and byte storage (`Vec<u8>`), sized from `Params`. Separate
fields satisfy MK-8. The record is created on entry and consumed by a sink that overwrites every
field with `sanguine.dialysis.scrub_u16` and `scrub_bytes`. The sink is registered with `defer`
before the first fallible step, so it runs on success and on failure, and the compiler rejects a
path that skips it (`linear_not_consumed`). The whole record is wiped, public intermediates
included: FIPS 203 section 3.3 lets only the designated output survive, and wiping everything
removes the need to classify each buffer.

| Value | FIPS 203 origin | Storage | Destroyed by |
|---|---|---|---|
| `d`, `z` | Alg. 19 | Facade scratch (`WholeBlood`), passed as views | Facade, after `Scheme.derive` returns, on every path (MR-4) |
| `sigma`, PRF outputs | Alg. 13 lines 1, 9, 13 | Workspace | Workspace sink |
| `s`, `e`, their transforms, partial sums of `A s` | Alg. 13 lines 8 to 18 | Workspace | Workspace sink |
| `dk_pke`, `z` inside `dk` | Alg. 13 line 20, Alg. 16 line 3 | Caller's `dk` buffer (designated output) | `SecretKey.retire` |
| `m` | Alg. 20 | Facade scratch | Facade |
| `r`, PRF outputs | Alg. 17 line 1, Alg. 14 | Workspace | Workspace sink |
| `y`, `e1`, `e2`, `mu`, `u` and `v` before compression | Alg. 14 lines 9 to 21 | Workspace | Workspace sink |
| `s_hat` decoded from `dk`, `w`, `m'` | Alg. 15 lines 5 to 7 | Workspace | Workspace sink |
| `K'`, `r'`, `K_bar`, `c'` | Alg. 18 lines 6 to 8 | Workspace | Workspace sink |
| `K` | Alg. 17, Alg. 18 | Caller's `ss` buffer (designated output) | `SharedSecret.retire` |

Secret digests and XOF outputs are written into workspace windows with the writing forms of
[RFC-0007](RFC-0007-hash-and-xof-primitives.md), which erase their own state (HS-3); no secret
digest is returned as a by-value array (LN-6). The calls that absorb secret data (obligation HS-4
of that RFC):

| Call | FIPS 203 | Form |
|---|---|---|
| `G(d ‖ k)` | Alg. 13 line 1 | `sha3_512_into`; the 33 input bytes are assembled in the workspace |
| `PRF(sigma, N)`, `PRF(r, N)` | Alg. 13, Alg. 14 | `shake256` writing form on `s ‖ N` |
| `G(m ‖ H(ek))`, `G(m' ‖ h)` | Alg. 17 line 1, Alg. 18 line 6 | `sha3_512_into` |
| `J(z ‖ c)` | Alg. 18 line 7 | `Shake256`: absorb `z`, absorb `c`, squeeze 32 bytes, `wipe` |

`H(ek)` and the matrix XOF take public input.

### Source-level timing rules

These are the ML-KEM instances of CT-1 to CT-4. The division gate `tools/gate/division` (CT-2,
[RFC-0021](RFC-0021-ci-gates-and-change-isolation.md)) scans this engine; its allowlist for
ML-KEM is empty, because every division by a public constant is also written as a shift or a
multiply-and-shift.

| Function | Secret operand | Rule |
|---|---|---|
| `compress_poly` | `u`, `v`, `w` | Division-free: `(sanguine.ntt.quotient_3329((x << (d + 1)) + 3329) >> 1)` masked to `d` bits. Definition tested against: `floor((2^(d+1) * x + q) / (2q)) mod 2^d`. |
| `decompress_poly` | `mu` (from `m`) | `(q * y + 2^(d-1)) >> d`; no branch. |
| `decode_poly`, `d = 12` | `s_hat` | `sanguine.ntt.reduce_3329` on each 12-bit field. |
| `sample_cbd` | PRF output | Bit sums by masks and shifts; `x - y` computed as `reduce_3329(x + q - y)`. |
| `encode_poly` | `s_hat`, `w` | Shifts and masks only. |
| Reductions inside products and sums | all secret polynomials | Barrett multiply-and-shift from RFC-0008. |
| Comparison and selection | `c'`, `K'`, `K_bar` | `ct_eq`, `ct_select_bytes`. |

Variable-time behaviour that depends only on public data is accepted: rejection sampling of the
matrix from `rho`, and `first_unreduced_coefficient` on an encapsulation key.

### Facade

Signatures are fixed in [02 — Public API](../spec/02-public-api.md#key-encapsulation) and
[RFC-0003](RFC-0003-profile-dispatch.md); this RFC fixes what the ML-KEM profiles do behind them.

| Operation | Bounds on `P` | `needs` | `fails` | Draws, in order | Engine call |
|---|---|---|---|---|---|
| `marrow.keygen<P>` | `pulse.Encoding + pulse.Scheme` | `Marrow` | `marrow.Error`, `sanguine.Fault` | `(MlKemD, 32)`, `(MlKemZ, 32)` | `Scheme.derive<P>(seed, mut dk, mut ek)` with `seed = d || z`, which calls `derand.keygen` |
| `pulse.transfuse<P>` | `pulse.Encoding + pulse.KemProfile` | `Marrow` | `marrow.Error`, `sanguine.Fault` | `(MlKemM, 32)` | `derand.encaps(KemProfile.kem<P>(), ek, m, mut ct, mut ss)` |
| `pulse.absorb<P>` | `pulse.Encoding + pulse.KemProfile` | none | `sanguine.Fault` | none | `derand.decaps(KemProfile.kem<P>(), dk, ct, mut ss)` |

Profile implementations, one set per parameter set:

| Trait function | ML-KEM behaviour |
|---|---|
| `Encoding.id()` | `0x0101`, `0x0102`, `0x0103` |
| `Encoding.sizes()` | `public_key = ek_len`, `secret_key = dk_len`, `ciphertext = ct_len`, `signature_min = signature_max = 0`, `seed = 64` |
| `Encoding.check_public(bytes)` | Length differs from `ek_len`: `PublicKeyLength { got, want }`. Otherwise `first_unreduced_coefficient(bytes[0..384k])` is `.Some(i)`: `EncapsKeyModulus { coefficient: i }`. Otherwise `.None` |
| `Encoding.check_secret(bytes)` | Length differs from `dk_len`: `SecretKeyLength { got, want }`. Otherwise `embedded_hash_matches` is false: `DecapsKeyHash`. Otherwise `.None` |
| `Scheme.derive(seed, mut secret, mut public)` | `derand.keygen(params, seed[0..32], seed[32..64], mut public, mut secret)` |
| `KemProfile.kem()` | The matching constructor of `sanguine.mlkem` |

`Ciphertext.from_bytes<P>` rejects a length other than `ct_len` with `CiphertextLength`. The
classes of these rejections are assigned in
[RFC-0006](RFC-0006-assay-rejection-service.md). The predicates return plain values because the
engine may not depend on `sanguine.assay` (LAY-1); the profile implementations in `sanguine.pulse`
build the `Rejection`. The modulus check scans the 12-bit fields directly; this accepts exactly
the keys that the encode-of-decode comparison of FIPS 203 equation 7.1 accepts.

`transfuse` draws `m` into linear scratch, calls the engine, wraps `ct` and `ss`, and scrubs `m`
on every path. `absorb` allocates the 32-byte cell of the result, calls the engine and wraps the
cell. Neither consumes the key.

### Failure modes

| Condition | Detected by | System response |
|---|---|---|
| Key or ciphertext bytes of wrong length | `from_bytes` constructors | `assay.Rejected`; no typed value exists; the engine is never reached |
| Encapsulation key with a coefficient of 3329 or more | `PublicKey.from_bytes` | `Rejected` with `EncapsKeyModulus` under `Assay.Audit` |
| Decapsulation key whose stored hash does not match | `SecretKey.from_bytes` | `Rejected` with `DecapsKeyHash` under `Assay.Audit` |
| Ciphertext that does not re-encrypt to itself | `decaps` steps 7 and 8 | Not a failure: 32 bytes equal to `J(z || c)` (MK-1) |
| Decapsulation key with correct length and hash but arbitrary other bytes | nothing | Not a failure: `decaps` is total (MK-3) and returns 32 bytes |
| Entropy unavailable or script mismatch | `Marrow` layer | `marrow.Error`; drawn seeds scrubbed; no output |
| Sampling bound reached | `sample_ntt_core` | `Fault.LoopBound { site: MlKemSampleNtt }`; workspace destroyed; outputs zero (MK-4). `keygen` and `transfuse` may be retried by the caller with fresh randomness |
| Length precondition violated by a direct caller of the conformance surface | DER-1 assertion | Trap; a bug in that caller |

### Lean obligations

The Lean model mirrors the function map with randomness as arguments and results in
`Except Fault`. It follows the order of the standard, so it samples the matrix inside
re-encryption, while Blood samples it first (KEM-D4). The expansion reads only `rho`, so both are
the same function of `(params, dk, c)`.

Two theorems are required by name. Their statements are fixed in
[RFC-0015](RFC-0015-lean-spec-architecture-and-proofs.md#decapsulation-theorems) over three
projections of the model: `reencrypt` (the recomputed ciphertext `c'`, or a fault), `acceptKey`
(`K'`) and `rejectKey` (`J(z ‖ c)`).

- `Sanguine.Proofs.mlkem_decaps_deterministic`: `decapsInternal p dk c` equals `reencrypt p dk c`
  mapped to `acceptKey p dk c` when `c' = c` and to `rejectKey p dk c` otherwise. The result is
  one of two keys selected by one equality, and the only failure is the fault of MK-2.
- `Sanguine.Proofs.mlkem_implicit_rejection`: if `reencrypt p dk c` succeeds with `c' ≠ c`, then
  `decapsInternal p dk c` returns `rejectKey p dk c`.

Both hold for every parameter record and all byte strings `dk`, `c`.

The constant `MLKEM_SAMPLE_NTT_MAX_BYTES` is defined in `spec/` with a citation of Appendix B and
mirrored in Blood; the harness compares the two through the golden manifest (rule LM-2 of
[RFC-0015](RFC-0015-lean-spec-architecture-and-proofs.md); risk R-6,
[00 — Overview](../spec/00-overview.md#risk-register)).

### Decisions locked by this RFC

| Id | Decision | Reason |
|---|---|---|
| KEM-D1 | All algorithm code lives in `sanguine.mlkem.derand`; `sanguine.mlkem` holds the parameter record and constants. | A private item is visible in every block of its namespace, so the bounded cores stay private and reachable by their callers whatever the file split (see Placement). |
| KEM-D2 | `Params` has private fields and three constructors. | No code outside `pkg/sanguine/mlkem/` can build a record, so an invalid one cannot reach the engine (see Placement). |
| KEM-D3 | Buffers are slices; polynomials are 256-coefficient windows; MK-8. | Secrets stay in heap cells; the compiler's aliasing rule. |
| KEM-D4 | Matrix expansion is the first step of every `derand` function. | MK-2 holds by construction. |
| KEM-D5 | One linear workspace per call, wiped whole. | FIPS 203 section 3.3 without per-buffer classification. |
| KEM-D6 | The bound is 840 bytes, the FIPS minimum, and enters through private cores. | Interoperability; a testable fault path without a public knob. |
| KEM-D7 | Length preconditions are asserted (DER-1). | Deterministic failure for caller bugs; no fourth failure type. |
| KEM-D8 | Input-check predicates live in the engine; `Rejection` values are built in `sanguine.pulse`. | Layering. |

## Alternatives Considered

### Unbounded `SampleNTT`

FIPS 203 Appendix B recommends not bounding the loop, and an unbounded loop would let
`pulse.absorb` have no `fails` clause at all. Rejected: the Lean model must be total, so it needs
fuel; with fuel in Lean and none in Blood the two implementations would differ on some inputs,
which the differential design forbids. A bound also gives every operation a worst-case running
time. The cost is one unreachable failure on `absorb`, made harmless by MK-2.

### One monomorphic copy per parameter set

Three copies of the engine with constants for `k`, `eta1`, `du`, `dv` would let the compiler unroll
loops and size arrays statically. Rejected: three times the code to review and to keep equal to
one Lean model, for a speed gain the project does not seek. The parameter record is also what the
Wasm ABI needs, where the profile arrives as a run-time code.

### Explicit rejection

Returning `Option<SharedSecret>` or failing with `Rejected` on mismatch is simpler to explain and
is what callers of older KEM interfaces expect. Rejected: FIPS 203 Algorithm 18 defines implicit
rejection, and `PRD.md` section 3, FR5 forbids reporting validity.

### Checking inputs inside `absorb`

FIPS 203 section 7.3 describes the checks as part of decapsulation. Performing them in `absorb`
would need `needs { Assay }` there, or a second failure type. Rejected: it would give
decapsulation a channel that depends on its input, which FR5 exists to prevent. Checking at
construction gives the same assurance, because a typed value cannot be built or altered without
passing the check.

### Montgomery representation in engine storage

Keeping coefficients in Montgomery form between kernels saves reductions. Rejected for 0.1: trace
records would have to convert representations at every point, and NTT-CANON makes every trace
record directly comparable with the Lean model. RFC-0008 allows Montgomery form inside a kernel.

### Fixed-size array parameters

`[u8; 32]` and `[u16; 256]` parameters would move length checks to compile time. Rejected: key and
ciphertext lengths depend on the parameter record, so most buffers cannot be fixed arrays, and
by-value arrays of secret data are what LN-6 avoids.

## Drawbacks

- `pulse.absorb` carries a `fails` clause for an event that cannot happen for generated keys.
  Callers must handle it.
- The conformance surface makes K-PKE and the derandomised functions callable, although FIPS 203
  section 3.3 says such interfaces should not be available to applications. They are tier B,
  documented as test interfaces, and no facade function re-exports them.
- A parameter record at run time costs bounds checks and loop overhead that monomorphic code
  avoids.
- Each call allocates and wipes a workspace, including public intermediates.
- Precondition violations on the conformance surface trap instead of failing with a value.
- The private cores double the number of function definitions in the engine.
- The timing rules are source-level. The compiler may still emit a branch or a division.

## Migration / Rollout

Nothing exists to migrate. [RFC-0003](RFC-0003-profile-dispatch.md#migration--rollout) puts
everything that is type-level or data in `v0.1-M3`: `sanguine.mlkem.Params` with its three
constructors and length functions; the `Encoding` and `KemProfile` instances of the three
profiles (identifier, sizes, length checks, parameter record); their `Scheme` instances; and
`transfuse` and `absorb`, declared with their final signatures. Until this engine is merged,
`derive`, `transfuse` and `absorb` end in stand-ins that trap. This milestone delivers the engine
and replaces the stand-in bodies; it declares none of those items again. Work is ordered so that
each step is checked by the previous one:

1. Lean model `Sanguine.MlKem` and its ACVP oracle run (M1 and M4); golden records for the
   `mlkem.*` trace points.
2. Coders, compression and samplers with their unit tests and trace replay.
3. K-PKE functions against `mlkem.kpke.*` records.
4. Internal functions, private cores and the workspace sink.
5. Replacement of the stand-ins of the three profiles: the scheme checks inside `check_public`
   and `check_secret`, the body of `Scheme.derive`, and the bodies of `transfuse` and `absorb`.
   The signature gate rows, in force since M3, hold for the real bodies.
6. Known-answer run through the harness; no-trap fuzzing; Wasm exports `sg_keygen`,
   `sg_transfuse`, `sg_absorb` ([RFC-0018](RFC-0018-wasm-abi-and-build.md)).

After the engine is merged, a change that alters any byte at an `mlkem.*` trace point is a
specification change and follows the spec-lock rule of
[RFC-0021](RFC-0021-ci-gates-and-change-isolation.md). Optimisations keep every trace point
byte-identical and keep MK-5. Release rules are in
[RFC-0022](RFC-0022-versioning-licensing-and-release-policy.md).

## Testing Strategy

Test names extend the list in [07 — Testing strategy](../spec/07-testing-strategy.md#named-tests).

### Official vectors

ACVP files at the pinned tag ([RFC-0017](RFC-0017-kat-harness-and-vector-provenance.md)). All
cases are in scope; the expected `skipped_by_scope` count is 0 for both files.

| Test | File and group | Cases | Harness action | Expected |
|---|---|---|---|---|
| `mlkem.kat.keygen` | `ML-KEM-keyGen-FIPS203`, 3 groups | 75 | Feed `(MlKemD, d)`, `(MlKemZ, z)`; `marrow.keygen<P>()` | `ek`, `dk` byte-equal; script fully consumed |
| `mlkem.kat.encaps` | `ML-KEM-encapDecap-FIPS203`, function `encapsulation` | 75 | `PublicKey.from_bytes(ek)`; feed `(MlKemM, m)`; `pulse.transfuse` | `c`, `k` byte-equal |
| `mlkem.kat.decaps` | same file, function `decapsulation` | 30 | `SecretKey.from_bytes(dk)`, `Ciphertext.from_bytes(c)`, `pulse.absorb` | `k` byte-equal, including modified ciphertexts |
| `mlkem.kat.ek_check` | same file, function `encapsulationKeyCheck` | 30 | `PublicKey.from_bytes(ek)` under `Assay.Audit` | Accepted exactly when `testPassed`; the 15 failing cases log `EncapsKeyModulus` |
| `mlkem.kat.dk_check` | same file, function `decapsulationKeyCheck` | 30 | `SecretKey.from_bytes(dk)` under `Assay.Audit` | Accepted exactly when `testPassed`; the 15 failing cases log `DecapsKeyHash` |

The Lean model runs the same 240 cases (`sanguine-spec kat`).

### Engine tests

| Test | Input | Expected |
|---|---|---|
| `mlkem.implicit_rejection` | For each set: a valid `(dk, c)`; `c` with one bit flipped at the first and last byte of `c1` and of `c2`, and at 16 sampled positions | `absorb` succeeds; result equals SHAKE256 of `z || c*` computed in the test from the key bytes; differs from the valid secret |
| `mlkem.decaps.total` | 1,000 random ciphertexts per set against one key, fixed seed | 32 bytes each; no failure; equal to the Lean model |
| `mlkem.import_checks` | Lengths one below and one above each of `ek_len`, `dk_len`, `ct_len`; empty input; `ek` with coefficient 0, 255 and `256k - 1` set to 3329 and to 4095; `dk` with one flipped bit in the stored hash and in the embedded key | `PublicKeyLength`, `SecretKeyLength`, `CiphertextLength`, `EncapsKeyModulus` with the matching index, `DecapsKeyHash` |
| `mlkem.modulus_check.equivalence` | 10,000 random 384-byte strings and all strings with one field in {3328, 3329, 4095} | `first_unreduced_coefficient` is `.None` exactly when encode of decode returns the input |
| `mlkem.compress.exhaustive` | Every `x` in `[0, 3329)` for `d` in {1, 4, 5, 10, 11} | Equal to the definition in the timing table; `decompress_poly` equal to its definition for every `y` in `[0, 2^d)` |
| `mlkem.codec.roundtrip` | Random canonical polynomials, all-zero, all-maximum, for each `d` | Decode of encode is the identity; encode of decode is the identity for `d < 12` |
| `mlkem.decode12.reduces` | All 4,096 field values | Result equals the value modulo 3329 |
| `mlkem.cbd.extremes` | All-zero and all-`0xFF` input (every coefficient 0); inputs giving `+eta` and `-eta` | Equal to the Lean model; all outputs canonical |
| `mlkem.sample_ntt.index_order` | `rho` fixed, `(i, j)` over a `4 x 4` matrix | `A[i, j]` differs from `A[j, i]` for `i != j` and equals the Lean record for seed `rho || j || i` |
| `mlkem.fault.sample_ntt_bound` | `sample_ntt_core` on a fixed seed whose consumption of `N` bytes was obtained once by evaluating the Lean model and is committed in the test file beside the seed, with limits `N`, `N - 3` and 381 | At `N`: success, equal to the Lean record. At `N - 3` and at 381: `LoopBound { site: MlKemSampleNtt }` and zero output |
| `mlkem.fault.decaps_independent` | `decaps_core` with limit 381, one key, 100 different ciphertexts | Same fault for all; `ss` zero (MK-2, MK-4) |
| `mlkem.fault.outputs_zeroed` | `keygen_core`, `encaps_core` with limit 381 and output buffers pre-filled with `0xAA` | Fault; all output bytes zero |
| `mlkem.workspace.wiped` | In-namespace test: run each core body against a workspace the test keeps, call the wipe step of the sink, read every field before the record is released (the method of `dialysis.scrub_observed`, [RFC-0004](RFC-0004-wholeblood-and-dialysis.md#testing-strategy)) | Every element of every field is zero |
| `mlkem.bound.constant` | The Blood constant `MLKEM_SAMPLE_NTT_MAX_BYTES` | 840. Equality with the Lean constant is checked by `sanguine-harness check` on the golden manifest (rule LM-2 of [RFC-0015](RFC-0015-lean-spec-architecture-and-proofs.md)) |
| `mlkem.sizes` | `Encoding.sizes<P>()` for the three profiles; the engine constant `sanguine.mlkem.SHARED_SECRET_BYTES` and the facade constant `sanguine.pulse.SHARED_SECRET_BYTES` of [RFC-0003](RFC-0003-profile-dispatch.md) | Equal to the parameter table; the two constants are equal |
| `mlkem.no_trap` | `blood test --fuzz` over `PublicKey.from_bytes`, `SecretKey.from_bytes`, `Ciphertext.from_bytes`, and `absorb` with a key whose hash field is recomputed over random bytes | No trap (NT-1) |

### Differential and structural checks

- Trace replay and fuzzing at the eight `mlkem.*` points and the three `ntt.3329.*` points
  ([RFC-0016](RFC-0016-traces-and-differential-conformance.md)), which fixes the content of the
  `mlkem` suite and of the golden file `mlkem.ndjson`, including the negative records.
- `marrow.schedule` asserts the draw rows of the facade table; `negative.absorb_calls_assay` and
  the signature gate assert that `absorb` has no `needs` clause.
- Proof checks for `mlkem_implicit_rejection` and `mlkem_decaps_deterministic`.
- `wasm.parity.kat` and `wasm.parity.traces` run the same vectors through `sanguine.wasm`.

## Open Questions

- OPEN QUESTION (OQ-3, owner AbdelStark): should the 64-byte seed form `d || z` of the
  decapsulation key, used by the ACVP `-tr1` revision, be importable? Resolution: revisit when
  planning v0.2; adopting it changes `SecretKey<P>` for ML-KEM and needs a successor RFC
  ([00 — Overview](../spec/00-overview.md#open-questions)).

## References

- FIPS 203, Module-Lattice-Based Key-Encapsulation Mechanism Standard, 2024-08-13,
  https://doi.org/10.6028/NIST.FIPS.203: sections 3.3, 4.1, 4.2, 6.3, 7.2, 7.3, 8; Algorithms 3 to
  21; Appendix B.
- NIST ACVP-Server, tag `v1.1.0.44`, `gen-val/json-files/ML-KEM-keyGen-FIPS203` and
  `ML-KEM-encapDecap-FIPS203`.
- KyberSlash: division timings depending on secrets in Kyber software, https://kyberslash.cr.yp.to.
- `PRD.md` section 2; section 3, FR1, FR2, FR4, FR5, FR7; section 5, M4.
- [02 — Public API](../spec/02-public-api.md), [03 — Data model](../spec/03-data-model.md#parameter-records),
  [04 — Error model](../spec/04-error-model.md), [06 — Security](../spec/06-security.md).
- [RFC-0003](RFC-0003-profile-dispatch.md), [RFC-0004](RFC-0004-wholeblood-and-dialysis.md),
  [RFC-0005](RFC-0005-marrow-entropy-service.md), [RFC-0006](RFC-0006-assay-rejection-service.md),
  [RFC-0007](RFC-0007-hash-and-xof-primitives.md), [RFC-0008](RFC-0008-ring-arithmetic-and-ntt.md),
  [RFC-0015](RFC-0015-lean-spec-architecture-and-proofs.md),
  [RFC-0016](RFC-0016-traces-and-differential-conformance.md),
  [RFC-0017](RFC-0017-kat-harness-and-vector-provenance.md).
