# RFC-0011: SLH-DSA (FIPS 205)

- Status: Accepted
- Authors: AbdelStark
- Created: 2026-12-30
- Target milestone: v0.1-M4 FIPS 203/204/205 compliance

## Summary

This RFC fixes how sanguine implements the twelve SLH-DSA parameter sets in pure mode: one generic
engine over a parameter record and a hash-family switch, a derandomised conformance surface that
maps onto FIPS 205 Algorithms 1 to 20, and the facade operations `marrow.keygen`, `clot.seal`,
`clot.seal_deterministic` and `clot.verify`. It fixes which functions are private under the
one-time material rule, how memory is bounded, which records outside FIPS 205 Table 2 the engine
accepts and why, and how the official vectors map to named tests.

## Motivation

`PRD.md` section 2 puts SLH-DSA in scope for all twelve SHA2 and SHAKE sets, section 5 (M4)
requires every in-scope official vector to pass through `Marrow.KatReplay` with no library edits,
and section 6 names hash-based signing in a browser as a key risk, to be met with hash calls that
do not allocate and execution off the main thread.

Three properties of the scheme shape the design:

- The twelve sets differ only in eight integers and in how six hash functions are instantiated.
  Twelve copies of the code would be twelve things to keep equal to one Lean model.
- SHRINCS ([RFC-0012](RFC-0012-shrincs-baseline.md)) uses the FIPS 205 construction with a record
  that is not in Table 2, and the experimental slot
  ([RFC-0014](RFC-0014-shrincsplus-profile-slot-and-checker.md)) uses another. A signature costs
  about 0.11 million hash calls with a 128f set and 2.2 million with a 128s set
  ([08 — Performance budget](../spec/08-performance-budget.md#cost-model-for-hash-based-schemes)),
  so differential tests need small records too.
- WOTS+ and FORS values are safe only if each is revealed at most once, or a bounded number of
  times, per position. A public function that signs at a caller-chosen position is a way to break
  a key by calling it twice.

## Goals

- One engine for all records, selected by a value of `sanguine.slhdsa.Params`.
- A map from FIPS 205 Algorithms 1 to 25 to Blood functions, their visibility, Lean definitions and
  trace points.
- The instantiation of `H_msg`, `PRF`, `PRF_msg`, `F`, `H` and `T_l` for both families.
- Rule OT-1 applied: signing-side component functions are private.
- Memory that is a function of the parameter record only, and hashing loops that do not allocate.
- Verification that is total.
- Named tests, including the mapping of the pinned ACVP files with in-scope and skipped counts.

## Non-Goals

- HashSLH-DSA (FIPS 205 Algorithms 23 and 25); its vector groups are counted as skipped by scope.
- Fault-attack countermeasures; see Fault considerations.
- Faster signing through cached subtrees, multi-buffer hashing, threads, or memory-constrained
  tree traversal ([08 — Performance budget](../spec/08-performance-budget.md#non-goals)).
- The private-key possession check by regeneration of FIPS 205 section 3.1 at import.
- New profiles for records outside FIPS 205 Table 2. Such records are reachable only on the
  conformance surface and through `sanguine.shrincs`.

## Proposed Design

### Placement

| Namespace | Contents | Visibility |
|---|---|---|
| `sanguine.slhdsa` | `Params`, `Family`, `Adrs`, constructors, accessors | public, tier B |
| `sanguine.slhdsa.derand` | Every algorithm of FIPS 205 sections 4 to 9 | eleven public functions, listed in the function map; all others `priv` |

The facade functions are in `sanguine.marrow` and `sanguine.clot`. The implementations of the
twelve profiles are where [RFC-0003](RFC-0003-profile-dispatch.md) places them: `Encoding` and
`Scheme` in `sanguine.pulse`, `SigProfile` and `VerifyProfile` in `sanguine.clot` (tier A). The
engine depends on `sanguine.hash` ([RFC-0007](RFC-0007-hash-and-xof-primitives.md)) and
`sanguine.dialysis` only, and has no `needs` clause (LAY-2).

`priv` in Blood 0.0.27 makes an item visible in the declaring file and in every block of the
declaring namespace ([RFC-0001](RFC-0001-toolchain-and-language-mapping.md),
[RFC-0002](RFC-0002-workspace-layout-and-zero-unsafe-policy.md#visibility-and-bridge-blocks)). A
private function of `sanguine.slhdsa.derand` is therefore out of reach of `sanguine.shrincs`,
`sanguine.clot` and every namespace other than the two of this RFC on one condition: no file
holds a block of `sanguine.slhdsa` or `sanguine.slhdsa.derand` together with a block of another
namespace, and no file outside `pkg/sanguine/slhdsa/` opens either. The `visibility` gate of
[RFC-0021](RFC-0021-ci-gates-and-change-isolation.md#visibility-checks) checks the condition on
the non-test files of the library (rule BR-1; this RFC defines no bridge block) and, through its
private list, that the functions named under the function map exist and are not `pub` (rule
OT-1 (a)). Under the condition the scope is narrower than the package-private visibility LAY-4
asks for, and only a file of `pkg/sanguine/slhdsa/` can build a `Params`, which is what makes
SLH-1 hold for every record a caller obtains. Other packages, the harness included, cannot reach
a private item at all.

### Parameter sets

| Sets (Sha2, Shake) | `ProfileId` | Profile markers | `n` | `h` | `d` | `h'` | `a` | `k` | `lg_w` | `m` | `len` | pk | sk | sig | Category |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 128s | `0x0301`, `0x0302` | `TypeO`; `SlhSha2S`, `SlhShakeS` | 16 | 63 | 7 | 9 | 12 | 14 | 4 | 30 | 35 | 32 | 64 | 7,856 | 1 |
| 128f | `0x0303`, `0x0304` | `TypeO`; `SlhSha2F`, `SlhShakeF` | 16 | 66 | 22 | 3 | 6 | 33 | 4 | 34 | 35 | 32 | 64 | 17,088 | 1 |
| 192s | `0x0305`, `0x0306` | `TypeA`; `SlhSha2S`, `SlhShakeS` | 24 | 63 | 7 | 9 | 14 | 17 | 4 | 39 | 51 | 48 | 96 | 16,224 | 3 |
| 192f | `0x0307`, `0x0308` | `TypeA`; `SlhSha2F`, `SlhShakeF` | 24 | 66 | 22 | 3 | 8 | 33 | 4 | 42 | 51 | 48 | 96 | 35,664 | 3 |
| 256s | `0x0309`, `0x030A` | `TypeAB`; `SlhSha2S`, `SlhShakeS` | 32 | 64 | 8 | 8 | 14 | 22 | 4 | 47 | 67 | 64 | 128 | 29,792 | 5 |
| 256f | `0x030B`, `0x030C` | `TypeAB`; `SlhSha2F`, `SlhShakeF` | 32 | 68 | 17 | 4 | 9 | 35 | 4 | 49 | 67 | 64 | 128 | 49,856 | 5 |

Values are FIPS 205 Table 2; sizes in bytes. A profile is `Profile<A, RhNeg, S>` with the markers
shown. `len = len1 + len2` is the number of WOTS+ chains (`len2 = 3` for every row).

```blood
namespace sanguine.slhdsa

@derive(Copy, Eq, Show)
pub enum Family { Sha2, Shake }

@derive(Copy, Eq, Show)
pub struct Params {
    priv family: Family, priv n: u64, priv h: u64, priv d: u64, priv hp: u64, priv a: u64,
    priv k: u64, priv lg_w: u64, priv m: u64, priv len1: u64, priv len2: u64,
}

pub fn slh_dsa_sha2_128s() -> Params        // and eleven more, one per row and family
pub fn shrincs_stateless() -> Params
pub fn Params.checked(family: Family, n: u64, d: u64, hp: u64, a: u64, k: u64, lg_w: u64) -> Option<Params>

pub fn Params.pk_len(p: Params) -> u64      // 2n
pub fn Params.sk_len(p: Params) -> u64      // 4n
pub fn Params.sig_len(p: Params) -> u64     // n (1 + k (a + 1) + h + d len)
```

One read accessor exists per field, plus `Params.len`. The thirteen named constructors return the
rows above and the first row of the next table. `Params.checked` is the only other way to obtain
a record; it derives `h`, `m`, `len1` and `len2` and returns `.None` unless SLH-1 holds.

| Id | Rule |
|---|---|
| SLH-1 | A `Params` value satisfies: `n` in {16, 24, 32}; `lg_w` in {4, 6}; `d >= 2`; `1 <= hp <= 16`; `1 <= a <= 16`; `1 <= k <= 64`; `h = d * hp` with `h - hp <= 64`; `len1 = ceil(8n / lg_w)`; `len2` as computed by FIPS 205 Algorithm 1; `m = ceil((h - hp) / 8) + ceil(hp / 8) + ceil(k * a / 8)`. |

The bounds are what the engine relies on: tree indices fit `u64`, FORS indices and tree heights
fit the 4-byte address words, and the explicit stack has at most 17 nodes.

Records outside Table 2 that the engine serves:

| Record | Family | `n` | `d` | `h'` | `a` | `k` | `lg_w` | Derived `h`, `m`, `len`, signature bytes | Obtained by |
|---|---|---|---|---|---|---|---|---|---|
| SHRINCS stateless component ([RFC-0012](RFC-0012-shrincs-baseline.md)) | Sha2 | 16 | 5 | 9 | 13 | 10 | 4 | 45, 24, 35, 5,776 | `shrincs_stateless()` |
| Contract reference set ([RFC-0014](RFC-0014-shrincsplus-profile-slot-and-checker.md)) | Sha2 | 16 | 5 | 8 | 16 | 9 | 6 | 40, 23, 24, 5,024 | `Params.checked` in `sanguine.shrincs.plus_ref()` |
| `TOY-SLH-SHA2-16`, `TOY-SLH-SHAKE-16` | Sha2, Shake | 16 | 2 | 3 | 4 | 4 | 4 | 6, 4, 35, 1,552 | `Params.checked` in test files and in the harness |
| `TOY-SLH-SHA2-24`, `TOY-SLH-SHAKE-24` | Sha2, Shake | 24 | 2 | 3 | 4 | 4 | 4 | 6, 4, 51, 3,096 | `Params.checked` in test files and in the harness |
| `TOY-SLH-SHA2-32`, `TOY-SLH-SHAKE-32` | Sha2, Shake | 32 | 2 | 3 | 4 | 4 | 4 | 6, 4, 67, 5,152 | `Params.checked` in test files and in the harness |

The `TOY-` records are the test-only records of
[RFC-0016](RFC-0016-traces-and-differential-conformance.md#test-only-parameter-records). The
engine accepts records outside Table 2 for two reasons: SHRINCS reuses the engine instead of
carrying a second copy of the construction, and a `TOY-` record signs in 9,000 to 18,000 hash
calls depending on `n`, which makes per-commit differential testing possible; the 24-byte and
32-byte ones exercise the SHA-512 paths. Signatures under these records are not SLH-DSA
signatures, and the facade has no SLH-DSA profile for them.

### Hash instantiation

FIPS 205 section 11 selects the functions by family and security category. The engine selects by
family and `n`, which is the same choice for the twelve approved sets and defines it for the other
records: a Sha2 record with `n = 16` uses section 11.2.1; a Sha2 record with `n` in {24, 32} uses
section 11.2.2; a Shake record uses section 11.1.

| Function | Shake | Sha2, `n = 16` | Sha2, `n` in {24, 32} |
|---|---|---|---|
| `H_msg(R, PK.seed, PK.root, M)` | SHAKE256(`R ‖ PK.seed ‖ PK.root ‖ M`, `8m`) | MGF1-SHA-256(`R ‖ PK.seed ‖` SHA-256(`R ‖ PK.seed ‖ PK.root ‖ M`), `m`) | the same with SHA-512 and MGF1-SHA-512 |
| `PRF_msg(SK.prf, opt_rand, M)` | SHAKE256(`SK.prf ‖ opt_rand ‖ M`, `8n`) | first `n` bytes of HMAC-SHA-256(`SK.prf`, `opt_rand ‖ M`) | first `n` bytes of HMAC-SHA-512 |
| `PRF(PK.seed, SK.seed, ADRS)` | SHAKE256(`PK.seed ‖ ADRS ‖ SK.seed`, `8n`) | first `n` bytes of SHA-256(`PK.seed ‖ 0^(64-n) ‖ ADRSc ‖ SK.seed`) | as for `n = 16` |
| `F(PK.seed, ADRS, M1)` | SHAKE256(`PK.seed ‖ ADRS ‖ M1`, `8n`) | first `n` bytes of SHA-256(`PK.seed ‖ 0^(64-n) ‖ ADRSc ‖ M1`) | as for `n = 16` |
| `H`, `T_l` on `M` | SHAKE256(`PK.seed ‖ ADRS ‖ M`, `8n`) | as `F` | first `n` bytes of SHA-512(`PK.seed ‖ 0^(128-n) ‖ ADRSc ‖ M`) |

`0^j` is `j` zero bytes. All functions come from `sanguine.hash`: incremental `Sha256`, `Sha512`,
`Shake256`, `HmacSha256` and `HmacSha512`, and `mgf1_sha256`, `mgf1_sha512`. Truncation to `n`
bytes is `finish_into` on an `n`-byte window. The message is streamed with `update` or `absorb`.

In the Sha2 family `PK.seed ‖ 0^(64-n)` is exactly one SHA-256 block and `PK.seed ‖ 0^(128-n)`
exactly one SHA-512 block. The engine absorbs each block once per public call and uses
`Sha256.fork` and `Sha512.fork` for every later hash, which halves the compression count of `F`
and `PRF`. The Lean model hashes the full input; equality is tested. Every hash value used by the
engine ends in `finish_into` or, for SHAKE, in `wipe`, so a state that absorbed `SK.seed`,
`SK.prf` or a secret chain value is erased (HS-3 and HS-4 of RFC-0007).

### Addresses

One address value serves both families. It is a record of scalars, not a byte array:

```blood
namespace sanguine.slhdsa

@derive(Copy, Eq, Show)
pub struct Adrs { priv layer: u32, priv tree: u64, priv kind: u32, priv w1: u32, priv w2: u32, priv w3: u32 }

pub fn Adrs.zero() -> Adrs
pub fn Adrs.from_full(bytes: [u8]) -> Adrs                     // 32 bytes with bytes[4..8] zero
pub fn Adrs.set_layer_address(a: Adrs, layer: u32) -> Adrs
pub fn Adrs.set_tree_address(a: Adrs, tree: u64) -> Adrs
pub fn Adrs.set_type_and_clear(a: Adrs, kind: u32) -> Adrs     // w1, w2, w3 become zero
pub fn Adrs.set_key_pair_address(a: Adrs, i: u32) -> Adrs      // w1
pub fn Adrs.set_chain_address(a: Adrs, i: u32) -> Adrs         // w2
pub fn Adrs.set_tree_height(a: Adrs, i: u32) -> Adrs           // w2
pub fn Adrs.set_hash_address(a: Adrs, i: u32) -> Adrs          // w3
pub fn Adrs.set_tree_index(a: Adrs, i: u32) -> Adrs            // w3
pub fn Adrs.key_pair_address(a: Adrs) -> u32
pub fn Adrs.tree_index(a: Adrs) -> u32
pub fn Adrs.write_full(a: Adrs, mut out: [u8])                 // 32 bytes
pub fn Adrs.write_compressed(a: Adrs, mut out: [u8])           // 22 bytes
```

| Serialisation | Layout (big-endian fields) | Used by |
|---|---|---|
| Full, 32 bytes | `layer` (4) ‖ zero (4) ‖ `tree` (8) ‖ `kind` (4) ‖ `w1` (4) ‖ `w2` (4) ‖ `w3` (4) | Shake; trace records |
| Compressed, 22 bytes | low byte of `layer` ‖ `tree` (8) ‖ low byte of `kind` ‖ `w1` ‖ `w2` ‖ `w3` | Sha2 |

The compressed form is `ADRS[3] ‖ ADRS[8:16] ‖ ADRS[19] ‖ ADRS[20:32]` of FIPS 205 section 11.2.
The tree address of the standard is 12 bytes; SLH-1 keeps it below 2^64, so its top 4 bytes are
always zero. The setters and the two getters are the member functions of FIPS 205 Table 1; a
setter returns the new value.

| `kind` | Value | `w1` | `w2` | `w3` |
|---|---|---|---|---|
| `WOTS_HASH` | 0 | key pair | chain | hash |
| `WOTS_PK` | 1 | key pair | 0 | 0 |
| `TREE` | 2 | 0 | tree height | tree index |
| `FORS_TREE` | 3 | key pair | tree height | tree index |
| `FORS_ROOTS` | 4 | key pair | 0 | 0 |
| `WOTS_PRF` | 5 | key pair | chain | 0 |
| `FORS_PRF` | 6 | key pair | 0 | tree index |

### Function map

Blood functions are in `sanguine.slhdsa.derand`; Lean definitions are in `Sanguine.SlhDsa`
([RFC-0015](RFC-0015-lean-spec-architecture-and-proofs.md)). Trace points are those of
[RFC-0016](RFC-0016-traces-and-differential-conformance.md); each record names its parameter
record.

| FIPS 205 | Blood function | Visibility | Lean definition | Trace point |
|---|---|---|---|---|
| Alg. 1 gen_len2 | inside `sanguine.slhdsa.Params.checked` | n/a | `genLen2` | none |
| Alg. 2 toInt, Alg. 3 toByte | `to_int`, `to_byte` | `priv` | `toInt`, `toByte` | none |
| Alg. 4 base_2b | `base_2b` | `priv` | `base2b` | none |
| Section 11: `F`, `H`, `T_l`, `H_msg` | `hash_f`, `hash_h`, `hash_t`, `h_msg` | `priv` | `f`, `h`, `tl`, `hMsg` | through the points below |
| Section 11: `PRF`, `PRF_msg` | `prf`, `prf_msg` | `priv` (secret-keyed) | `prf`, `prfMsg` | none |
| Alg. 5 chain | `chain` | public | `chain` | `slh.wots.chain` |
| Alg. 6 wots_pkGen | `wots_pkgen` | public | `wotsPkGen` | `slh.wots.pkgen` |
| Alg. 7 wots_sign | `wots_sign` | `priv` (OT-1) | `wotsSign` | none |
| Alg. 8 wots_pkFromSig | `wots_pk_from_sig` | public | `wotsPkFromSig` | `slh.wots.pk_from_sig` |
| Alg. 9 xmss_node | `xmss_node` | public | `xmssNode` | `slh.xmss.node` |
| Alg. 10 xmss_sign | `xmss_sign` | `priv` (OT-1) | `xmssSign` | none |
| Alg. 11 xmss_pkFromSig | `xmss_pk_from_sig` | public | `xmssPkFromSig` | `slh.xmss.pk_from_sig` |
| Alg. 12 ht_sign | `ht_sign` | `priv` (OT-1) | `htSign` | none |
| Alg. 13 ht_verify | `ht_verify` | public | `htVerify` | `slh.ht.verify` |
| Alg. 14 fors_skGen | `fors_sk_gen` | `priv` (OT-1) | `forsSkGen` | none |
| Alg. 15 fors_node | `fors_node` | public | `forsNode` | `slh.fors.node` |
| Alg. 16 fors_sign | `fors_sign` | `priv` (OT-1) | `forsSign` | none |
| Alg. 17 fors_pkFromSig | `fors_pk_from_sig` | public | `forsPkFromSig` | `slh.fors.pk_from_sig` |
| Alg. 18 slh_keygen_internal | `keygen` | public | `keygenInternal` | `slh.keygen` |
| Alg. 19 slh_sign_internal | `sign` | public | `signInternal` | `slh.sign` |
| Alg. 20 slh_verify_internal | `verify` | public | `verifyInternal` | `slh.verify` |
| Alg. 21 slh_keygen | `sanguine.marrow.keygen<P>` through `Scheme.derive<P>` | tier A | none | `marrow.draws` |
| Alg. 22 slh_sign | `sanguine.clot.seal<P>`, `sanguine.clot.seal_deterministic<P>` | tier A | `signPure` | `marrow.draws` |
| Alg. 24 slh_verify | `sanguine.clot.verify<P>` | tier A | `verifyPure` | none |
| Alg. 23, 25 HashSLH-DSA | none: out of scope | n/a | none | none |

The public kernels take a secret seed only to return a value that is public by construction
(`wots_pkgen`, `xmss_node`, `fors_node`), or take every input explicitly (`chain`, the
`*_pk_from_sig` functions, `ht_verify`). The five functions marked OT-1, `prf` and `prf_msg` emit
secret values or one-time signature material at a position given by their arguments. They are
private, reached only from `sign` and from in-namespace tests under the condition stated in
[Placement](#placement). Another package that opens a block of the namespace still cannot call
them: the compiler reports `unbound_name`, which fixture `negative.foreign_namespace_private_call`
of [RFC-0002](RFC-0002-workspace-layout-and-zero-unsafe-policy.md) records. The visibility gate of
[RFC-0021](RFC-0021-ci-gates-and-change-isolation.md#visibility-checks) reads two lists and asserts
rule OT-1 on them; its self-tests are `gate.visibility.*` of that RFC:

| File | SLH-DSA entries |
|---|---|
| `tools/gate/visibility.private` | `sanguine.slhdsa.derand.wots_sign`, `.xmss_sign`, `.ht_sign`, `.fors_sk_gen`, `.fors_sign`, `.prf`, `.prf_msg` |
| `tools/gate/visibility.allow` | `sanguine.slhdsa.derand.sign`: positions come from the digest (SLH-4). No other public function of the two namespaces has `sign` in its name |

A signature contains every value the private functions produce, so a `slh.sign` record still
localises a mismatch, with the component names of
[RFC-0016](RFC-0016-traces-and-differential-conformance.md#differential-report) (`r`,
`fors[i].sk`, `fors[i].auth[j]`, `ht[t].wots[c]`, `ht[t].auth[j]`):

| Signature component | Offset in units of `n` bytes | Length in units of `n` |
|---|---|---|
| `R` | 0 | 1 |
| FORS tree `i`: secret value, then authentication path | `1 + i (a + 1)` | `1`, then `a` |
| Hypertree layer `j`: WOTS+ signature, then authentication path | `1 + k (a + 1) + j (h' + len)` | `len`, then `h'` |

### Conformance surface

```blood
namespace sanguine.slhdsa.derand

// FIPS 205 Algorithms 18, 19, 20
pub fn keygen(params: sanguine.slhdsa.Params, sk_seed: [u8], sk_prf: [u8], pk_seed: [u8], mut sk: [u8], mut pk: [u8])
pub fn sign(params: sanguine.slhdsa.Params, m_prime: [u8], sk: [u8], addrnd: Option<[u8]>, mut sig: [u8])
pub fn verify(params: sanguine.slhdsa.Params, m_prime: [u8], sig: [u8], pk: [u8]) -> bool

// FIPS 205 Algorithms 5, 6, 8, 9, 11, 13, 15, 17, with the argument order of the standard
pub fn chain(params: sanguine.slhdsa.Params, x: [u8], i: u64, s: u64, pk_seed: [u8], adrs: sanguine.slhdsa.Adrs, mut out: [u8])
pub fn wots_pkgen(params: sanguine.slhdsa.Params, sk_seed: [u8], pk_seed: [u8], adrs: sanguine.slhdsa.Adrs, mut pk: [u8])
pub fn wots_pk_from_sig(params: sanguine.slhdsa.Params, sig: [u8], m: [u8], pk_seed: [u8], adrs: sanguine.slhdsa.Adrs, mut pk: [u8])
pub fn xmss_node(params: sanguine.slhdsa.Params, sk_seed: [u8], i: u64, z: u64, pk_seed: [u8], adrs: sanguine.slhdsa.Adrs, mut node: [u8])
pub fn xmss_pk_from_sig(params: sanguine.slhdsa.Params, idx: u64, sig_xmss: [u8], m: [u8], pk_seed: [u8], adrs: sanguine.slhdsa.Adrs, mut root: [u8])
pub fn fors_node(params: sanguine.slhdsa.Params, sk_seed: [u8], i: u64, z: u64, pk_seed: [u8], adrs: sanguine.slhdsa.Adrs, mut node: [u8])
pub fn fors_pk_from_sig(params: sanguine.slhdsa.Params, sig_fors: [u8], md: [u8], pk_seed: [u8], adrs: sanguine.slhdsa.Adrs, mut pk: [u8])
pub fn ht_verify(params: sanguine.slhdsa.Params, m: [u8], sig_ht: [u8], pk_seed: [u8], idx_tree: u64, idx_leaf: u64, pk_root: [u8]) -> bool
```

No function of this engine has a `fails` clause: FIPS 205 has no unbounded loop, and the engine
has no failure of its own.

| Function | Preconditions (lengths in bytes) | Postcondition |
|---|---|---|
| `keygen` | three seeds of `n`; `sk` = `4n`; `pk` = `2n` | `sk = SK.seed ‖ SK.prf ‖ PK.seed ‖ PK.root`, `pk = PK.seed ‖ PK.root` as Alg. 18 |
| `sign` | `sk` = `4n`; `sig` = `sig_len`; `addrnd` of `n` when present; `m_prime` any length | `sig` equals Alg. 19; `opt_rand` is `addrnd`, or `PK.seed` when `addrnd` is `.None` |
| `verify` | none | The Boolean of Alg. 20; `false` if `sig` or `pk` has another length |
| `chain` | `x`, `pk_seed`, `out` = `n`; `i + s < 2^lg_w` | Alg. 5 |
| `wots_pkgen`, `wots_pk_from_sig` | seeds, `m`, `pk` = `n`; `sig` = `len * n` | Alg. 6, Alg. 8 |
| `xmss_node`, `fors_node` | `z <= h'` and `i < 2^(h'-z)`; `z <= a` and `i < k * 2^(a-z)`; `node` = `n` | Alg. 9, Alg. 15 |
| `xmss_pk_from_sig`, `fors_pk_from_sig` | `sig_xmss` = `(len + h') * n`; `sig_fors` = `k (a + 1) n`; `md` = `ceil(k * a / 8)`; `idx < 2^h'` | Alg. 11, Alg. 17 |
| `ht_verify` | `sig_ht` = `(h + d * len) * n`; `m`, `pk_seed`, `pk_root` = `n` | Alg. 13 |

Preconditions follow rule DER-1 of [RFC-0009](RFC-0009-ml-kem.md#conformance-surface): asserted on
entry; a violation is a bug in the caller. `m_prime` is streamed into `PRF_msg` and into `H_msg`;
the engine never copies it. Each public function is a wrapper that creates a workspace, calls a
private core and destroys the workspace (see Memory).

### Signing

`sign` follows Alg. 19 with these fixed points.

1. Assert lengths. Create the workspace from `PK.seed = sk[2n..3n]` and register its destruction.
2. `R = PRF_msg(SK.prf, opt_rand, M')`, written to `sig[0..n]`.
3. `digest = H_msg(R, PK.seed, PK.root, M')`, `m` bytes.
4. Split `digest` into `md`, `idx_tree` and `idx_leaf` (SLH-2).
5. `fors_sign` writes its part of `sig`; the FORS public key is recomputed from those bytes.
6. `ht_sign`: for each layer, `xmss_sign` writes the WOTS+ signature and the authentication path,
   and the root that the next layer signs is recomputed from those bytes (Alg. 12 lines 5 and 14).
7. Destroy the workspace.

| Id | Invariant |
|---|---|
| SLH-2 | `idx_tree` is the big-endian integer of its digest bytes reduced modulo `2^(h - h')`, as a `u64`; when `h - h' = 64` no mask is applied, because a 64-bit shift traps in Blood. `idx_leaf` is reduced modulo `2^h'`. |
| SLH-3 | `base_2b` is total: it returns the result of FIPS 205 Algorithm 4 on its input followed by zero bytes. It equals Algorithm 4 on every input the standard permits, and keeps only the low bits of its accumulator. |
| SLH-4 | Every position used in signing (`idx_tree`, `idx_leaf`, the FORS indices from `md`) is computed in steps 3 and 4 from the message digest. No public function takes a position and returns signing-side material (OT-1, OT-3). |
| SLH-5 | The engine keeps no state between calls. Every signature recomputes every tree it needs; signing the same inputs twice gives the same bytes. |

Zero extension in SLH-3 occurs only where `lg_w` does not divide `8n`: the WOTS+ message digits of
the contract reference record (22 digits of 6 bits from 16 bytes; the last digit is two message
bits followed by four zero bits). It never occurs for the twelve approved sets, the SHRINCS record
or the `TOY-` records. The pinned BIP-363 reference zero-extends in the same way.

RISK: the challenge contract fixes a parameter tuple, not a byte-level reference, so the digit
convention for `lg_w = 6` cannot be compared with a challenge artefact. Resolution:
[RFC-0014](RFC-0014-shrincsplus-profile-slot-and-checker.md#digit-convention-for-lg_w--6) owns the
convention, and its section
[Vector sources](RFC-0014-shrincsplus-profile-slot-and-checker.md#vector-sources) owns the sources
of the occupant's vectors and the fallback between them; if a byte-level reference with another
convention is published, the occupant gets its own digit function through an amendment of that
RFC and SLH-3 is unchanged.

RISK (R-7): equality of this engine under the SHRINCS record with the stateless path of the
pinned reference is established by inspection only. Resolution: test
`shrincs.stateless_engine_crosscheck` of
[RFC-0012](RFC-0012-shrincs-baseline.md#stateless-component) calls this engine with that record
on `M'` for each stateless reference vector and compares the output with the vector's signature
after its indicator byte; if it fails, SHRINCS gets its own hash instantiation in this engine.

### Verification

`verify` returns `false`, without distinguishing the cases, when `sig` or `pk` has the wrong
length (Alg. 20 line 1; FIPS 205 section 3.1 for the key) or when the root recomputed by
`ht_verify` differs from `PK.root`. The comparison uses `sanguine.dialysis.ct_eq`.

| Id | Invariant |
|---|---|
| SLH-6 | `verify` is total: for arbitrary bytes it returns `true` or `false`, has no `fails` and no `needs` clause, and does not trap. Every byte string of the right length decodes; there is no malformed encoding. |

### Memory

| Id | Invariant |
|---|---|
| SLH-7 | Each public function of `sanguine.slhdsa.derand` creates one private linear workspace, whose size depends on the parameter record only, and makes no other heap allocation. The private cores (`chain_core`, `wots_pkgen_core`, `xmss_node_core`, `fors_node_core` and the others), which receive workspace fields as arguments and contain every hash call, make none. |
| SLH-8 | The tree cores are iterative: leaves are produced left to right and merged on an explicit stack of at most `z + 1` nodes held in the workspace. Call depth is constant (ST-1, ST-2, MEM-4). |
| SLH-9 | No call receives two windows of one buffer when one is mutable (the compiler rejects it with `live_view`). Workspace fields are separate heap cells, and signature parts are written directly into windows of the caller's `sig`. |
| SLH-10 | When a public function returns, its workspace has been overwritten with zeros by a sink registered with `defer` at creation ([RFC-0004](RFC-0004-wholeblood-and-dialysis.md#the-linear-set)). |

The zero-allocation budget of
[08 — Performance budget](../spec/08-performance-budget.md#allocation) for chain, tree-node and
FORS-node kernels is asserted on the cores. `sign` creates one workspace for the whole signature,
so no allocation occurs between its first and last hash call. A kernel called directly, which
only the harness does, pays one workspace per call.

| Workspace field | Size | Holds |
|---|---|---|
| seeded states | fixed | SHA-256 and SHA-512 states after the seed block, or a copy of `PK.seed` for Shake |
| `stack` | `17 * n` bytes | Tree nodes of the explicit stack |
| `chains` | `len * n` bytes | Chain ends before `T_len`; secret chain values while they are advanced |
| `roots` | `k * n` bytes | FORS roots before `T_k` |
| `pair`, `node`, `msg` | `2n`, `n`, `n` bytes | Children for `H`; current node; value signed by the next layer |
| `digest` | `m` bytes | Output of `H_msg` |
| `mgf_seed` | `2n + 64` bytes | `R ‖ PK.seed ‖` inner digest, the single input of `mgf1_sha256` or `mgf1_sha512` (Sha2 family) |
| `digits` | `max(len, k)` words of `u32` | Output of `base_2b` |

For the 256f sets, the largest, the buffers total 4,381 bytes, to which the seeded states add a
few hundred. A serialised address is public and is written to a local 32-byte array. Authentication
paths are computed as written in Alg. 10 and Alg. 16, one node computation per level, which costs
`2^h' - 1` and `2^a - 1` leaves per tree; a single pass over all leaves would cost about the same.

### Secret values and timing

| Value | Origin | Storage | Destroyed by |
|---|---|---|---|
| `SK.seed`, `SK.prf`, `PK.seed` at key generation | Alg. 21 | Facade scratch (`WholeBlood`) | Facade, on every path (MR-4) |
| `sk` bytes | Alg. 18 | Caller's buffer (designated output) | `SecretKey.retire` |
| `addrnd` | Alg. 22 | Facade scratch | Facade |
| WOTS+ secret values and chain values below the signed digit | Alg. 6, 7 | Workspace `chains` | Workspace sink |
| FORS secret values not revealed | Alg. 14 to 16 | Workspace `node` | Workspace sink |
| Hash, HMAC and XOF states keyed with `SK.seed`, `SK.prf` or a secret chain value | section 11 | Local hasher values | `finish_into` or `wipe` (HS-4) |
| Verification intermediates | Alg. 20 | Workspace | Workspace sink (FIPS 205 section 3.1) |

Control flow and memory addresses depend only on the parameter record, input lengths and values
that appear in the signature (digest digits, tree and leaf indices). Secret data enters only as
hash input. The engine contains no secret-dependent branch, index or division (CT-1, CT-3).

### Fault considerations

FIPS 205 section 3.2 asks implementers to consider fault attacks. BIP-363 ("Computation Faults")
describes the mechanism: a corrupted intermediate value during signing can make a WOTS+ key in the
hypertree sign a value other than the one it signs in a correct run, and two signatures by one
WOTS+ key over different values enable forgeries. It also notes that verifying the signature
before releasing it does not detect such a fault, because the root signed by the next layer is
derived from the signature bytes themselves (Alg. 12 lines 5 and 14).

sanguine 0.1 implements no countermeasure, in line with
[06 — Security](../spec/06-security.md#adversaries). SLH-5 removes one fault surface, a cache that
persists between signatures. Computing each intermediate root twice, the countermeasure BIP-363
names, roughly doubles signing cost and is left to a later RFC.

### Facade

Signatures are fixed in [02 — Public API](../spec/02-public-api.md#signing-and-verification); the
message is bound by `bind_message` as in [RFC-0010](RFC-0010-ml-dsa.md#facade), which is the
formatting of FIPS 205 Alg. 22 line 8.

| Operation | Bounds on `P` | `needs` | `fails` | Draws, in order | Engine call for an SLH-DSA profile |
|---|---|---|---|---|---|
| `marrow.keygen<P>` | `pulse.Encoding + pulse.Scheme` | `Marrow` | `marrow.Error`, `sanguine.Fault` | `(SlhSkSeed, n)`, `(SlhSkPrf, n)`, `(SlhPkSeed, n)` | `Scheme.derive<P>(seed, mut sk, mut pk)` with `seed = SK.seed ‖ SK.prf ‖ PK.seed`, which calls `derand.keygen` |
| `clot.seal<P>` | `pulse.Encoding + clot.SigProfile` | `Marrow` | `marrow.Error`, `sanguine.Fault` | `(SlhAddRnd, n)` | `derand.sign(params, bind_message(ctx, message), sk, .Some(addrnd), mut sig)` |
| `clot.seal_deterministic<P>` | `pulse.Encoding + clot.SigProfile` | none | `sanguine.Fault` | none | the same call with `.None` |
| `clot.verify<P>` | `pulse.Encoding + clot.VerifyProfile` | none | none | none | `derand.verify(params, bind_message(ctx, message), sig, vk)` |

`sanguine.Fault` is in these rows because a row belongs to the function, not to the profile; no
SLH-DSA path raises it. The `.SlhDsa { params }` arm of `SigProfile.sig<P>()` and
`VerifyProfile.verifier<P>()` selects this engine.

| Trait function | SLH-DSA behaviour |
|---|---|
| `Encoding.id()` | `0x0301` to `0x030C` |
| `Encoding.sizes()` | `public_key = 2n`, `secret_key = 4n`, `ciphertext = 0`, `signature_min = signature_max = sig_len`, `seed = 3n` |
| `Encoding.check_public(bytes)` | Length differs from `2n`: `PublicKeyLength { got, want }`; otherwise `.None` |
| `Encoding.check_secret(bytes)` | Length differs from `4n`: `SecretKeyLength { got, want }`; otherwise `.None` |
| `SigProfile.sig()`, `VerifyProfile.verifier()` | `.SlhDsa { params }` with the matching constructor |

`Signature.from_bytes<P>` rejects a length other than `sig_len` with
`SignatureLength { got, min, max }`.

### Failure modes

| Condition | Detected by | System response |
|---|---|---|
| Key or signature bytes of wrong length | `from_bytes` constructors | `assay.Rejected`; the engine is never reached |
| Context longer than 255 bytes | `Context.from_bytes` | `assay.Rejected` with `ContextLength` |
| Signature invalid for any reason | `derand.verify` | `clot.verify` returns `false` |
| Entropy unavailable or script mismatch | `Marrow` layer | `marrow.Error`; scratch scrubbed; no output |
| Secret key whose `PK.root` does not match its seeds | nothing | Not detected. Signing succeeds; the signature does not verify under the true public key |
| Inconsistent parameter record | `Params.checked` | `.None`; no `Params` value exists |
| Length precondition violated by a direct caller of the conformance surface | DER-1 assertion | Trap; a bug in that caller |
| Computation fault while signing | nothing | Not detected; see Fault considerations |

### Performance posture

The engine is a reference implementation. Its cost is the number of tweakable-hash calls given in
[08 — Performance budget](../spec/08-performance-budget.md#cost-model-for-hash-based-schemes):
about 2.2 million per signature for the 128s sets and 0.11 million for the 128f sets. This RFC
contributes what `PRD.md` section 6 asks of the library: no allocation inside the hashing loop
(SLH-7), memory independent of tree size (SLH-8), and no long-lived state. Running the operation
off the main thread is specified in [RFC-0020](RFC-0020-site-docs-and-playground.md). Permitted
later optimisations keep every `slh.*` trace point byte-identical and keep SLH-5.

### Decisions locked by this RFC

| Id | Decision | Reason |
|---|---|---|
| SLH-D1 | Algorithms live in `sanguine.slhdsa.derand`; signing-side component functions, `prf` and `prf_msg` are `priv`. | OT-1. The compiler enforces it against other packages and against blocks of other namespaces in other files; rule BR-1 of the visibility gate covers the files (see Placement). |
| SLH-D2 | `Params` has private fields, thirteen named constructors and one checked constructor under SLH-1. | No code outside `pkg/sanguine/slhdsa/` can build a record, so an invalid one cannot reach the engine (see Placement); other records stay possible for tests and for the slot of RFC-0014, which adds no function here. |
| SLH-D3 | One address record of scalars with two serialisations. | One code path for both families. |
| SLH-D4 | Seeded SHA-2 states are computed once per call and forked. | Halves compressions for `F` and `PRF`; matches the cost model. |
| SLH-D5 | Public functions have the argument lists of the standard; each creates one private workspace and calls a core that allocates nothing. | The harness binds trace points directly; SLH-7. |
| SLH-D6 | `base_2b` is total with zero extension (SLH-3). | One function for every record; agrees with the pinned reference. |
| SLH-D7 | Import checks length only. | FIPS 205 requires no more for a public key; regeneration costs a full tree. |
| SLH-D8 | No fault countermeasure in 0.1. | Scope; cost. |

## Alternatives Considered

### One monomorphic engine per parameter set

Constants instead of a record let the compiler size arrays and unroll loops. Rejected: SHRINCS,
the slot and the differential tests need records outside Table 2, and twelve instances multiply
review work for a speed gain the project does not seek.

### Recursive `xmss_node` and `fors_node`

FIPS 205 writes Alg. 9 and Alg. 15 recursively, and the Lean model keeps that form. Recursion depth
is the tree height, at most 16. Rejected for Blood: MEM-4 and ST-1 require an explicit stack; stack
use on WebAssembly cannot yet be measured (risk R-3); and the explicit stack makes peak memory a
stated function of the record.

### Public WOTS+, FORS and XMSS signing kernels

Exposing Alg. 7, 10, 12, 14 and 16 would give five more trace points and simpler unit tests.
Rejected by OT-1: each of them, called twice at one position with different inputs, reveals enough
to forge. Signature bytes already contain their outputs.

### A workspace passed by the caller

Kernels that take a caller-created workspace would allocate nothing even when called directly.
Rejected: it adds a public linear type to the conformance surface and moves the kernels away from
the argument lists of the standard, to save an allocation that only harness calls pay.

### Caching the top subtrees or XMSS roots between signatures

A cache of the upper hypertree layers removes most of the signing cost for repeated use of a key.
Rejected: it needs state with a lifetime beyond the call, a corrupted cache entry is exactly the
fault of the section above, and the cached values would need their own wiping rule.

### Possession check at import

FIPS 205 section 3.1 describes recomputing `PK.root` from the seeds when assurance of possession
is obtained by regeneration. Performing it in `SecretKey.from_bytes` would catch corrupted keys.
Rejected: it costs a full top-layer tree (about 290,000 hash calls for the 128s sets) on every
import, and a caller who wants it can run `derand.keygen` on the seeds and compare.

### Strict `base_2b` with a separate digit function for `lg_w = 6`

Keeping Alg. 4 partial, with an assertion on short input, matches the standard's text literally.
Rejected: it needs a second function for one record, while the total function equals Alg. 4
wherever the standard defines it.

## Drawbacks

- Signing an `s` set takes millions of hash calls with no acceleration; in a browser this is a
  long Worker task whose duration is unknown until the Wasm build is measured (`PRD.md`
  section 6).
- A run-time record costs a family branch per hash call and bounds checks that constants avoid.
- The conformance surface exposes component functions, which FIPS 205 section 3.2 advises against
  for applications. The exposed ones are position-free or verification-side, and tier B.
- A caller of the conformance surface can sign with a `TOY-` record of no security value. No
  facade path reaches such a record.
- The message is hashed twice, and the facade copies it once to build `M'`.
- A secret key with inconsistent contents is not detected at import.
- No fault countermeasure.

## Migration / Rollout

Nothing exists to migrate. [RFC-0003](RFC-0003-profile-dispatch.md#migration--rollout) puts
everything that is type-level or data in `v0.1-M3`: `Family` and `Params` with the thirteen named
constructors and the three length functions; the `Encoding`, `SigProfile` and `VerifyProfile`
instances of the twelve profiles (identifier, sizes, length checks, `.SlhDsa { params }`); their
`Scheme` instances; and `seal`, `seal_deterministic` and `verify`, declared with their final
signatures. Until this engine is merged, `derive` and the `.SlhDsa` arms end in stand-ins that
trap. This milestone delivers the engine and replaces the stand-in bodies; it declares none of
those items again. Order of work:

1. Lean model `Sanguine.SlhDsa` and its ACVP oracle run.
2. `Params.checked` under SLH-1 and the read accessors, added to the record of M3; `Adrs`; their
   tests. The accessors `family` and `n` exist since M3, because `sanguine.shrincs.Params.checked`
   reads them (SH-4 of [RFC-0012](RFC-0012-shrincs-baseline.md)).
3. Byte and digit helpers, the six hash functions for the three instantiations, the workspace;
   seeded-state equality tests.
4. WOTS+, then XMSS with the hypertree, and FORS: each group with its private signing function,
   its public kernels and its identity test between the signing and the verification side.
5. `keygen`, `sign` and `verify`.
6. Replacement of the stand-ins of the twelve profiles: the body of `Scheme.derive` and the
   `.SlhDsa` arms of `seal`, `seal_deterministic` and `verify`. `check_public` and `check_secret`
   keep the length checks of M3 (SLH-D7).
7. Known-answer runs (pull-request subset and nightly), tamper and no-trap tests, Wasm exports
   ([RFC-0018](RFC-0018-wasm-abi-and-build.md)).
8. Trace bindings: golden replay at the eleven points and the randomised suite over the `TOY-`
   records ([RFC-0016](RFC-0016-traces-and-differential-conformance.md)).

Steps 2 to 5 are tested without the Lean model: by identities, by the hash layer's own vectors
and, from step 7, by the official vectors. Step 8 adds equality with the model at kernel level.

After merge, a change that alters a byte at an `slh.*` trace point is a specification change
([RFC-0021](RFC-0021-ci-gates-and-change-isolation.md)). Release rules are in
[RFC-0022](RFC-0022-versioning-licensing-and-release-policy.md).

## Testing Strategy

Test names extend [07 — Testing strategy](../spec/07-testing-strategy.md#named-tests). Tests that
sign with an `s` set, a 256-bit set or the SHRINCS record carry the tag `slow`. The pull-request
subset of the vectors is the one recorded in the lock file by
[RFC-0017](RFC-0017-kat-harness-and-vector-provenance.md): signature generation runs the six `f`
sets on pull requests and all twelve nightly (risk R-5).

### Official vectors

ACVP files at the pinned tag.

| Test | File | In scope | Skipped by scope | Harness action | Expected |
|---|---|---|---|---|---|
| `slhdsa.kat.keygen` | `SLH-DSA-keyGen-FIPS205` | 120 | 0 | Feed `(SlhSkSeed, skSeed)`, `(SlhSkPrf, skPrf)`, `(SlhPkSeed, pkSeed)`; `marrow.keygen<P>()` | `sk`, `pk` byte-equal |
| `slhdsa.kat.siggen.external` | `SLH-DSA-sigGen-FIPS205`, interface `external`, pure | 168 | 288 (pre-hash) | Deterministic groups: `seal_deterministic`. Hedged groups: feed `(SlhAddRnd, additionalRandomness)`; `seal` | `signature` byte-equal |
| `slhdsa.kat.siggen.internal` | same file, interface `internal` | 168 | 0 | `derand.sign` with `message` as `M'` and `additionalRandomness` or `.None` | `signature` byte-equal |
| `slhdsa.kat.sigver.external` | `SLH-DSA-sigVer-FIPS205`, interface `external`, pure | 168 | 168 (pre-hash) | `PublicKey.from_bytes`, `Signature.from_bytes`, `clot.verify`; a `Rejected` from a constructor is the verdict "not accepted" (rule KAT-4 of RFC-0017) | Result equals `testPassed` |
| `slhdsa.kat.sigver.internal` | same file, interface `internal` | 168 | 0 | `derand.verify` | Result equals `testPassed` |

Totals: 792 cases in scope, 456 skipped by scope. Each group of the verification file holds two
cases each of: valid; modified message; modified `R`; modified `SIG_FORS`; modified `SIG_HT`;
signature too large; signature too small. Wrong-length signatures are therefore rejected by
`Signature.from_bytes` on the external path and return `false` from `derand.verify` on the
internal path. The Lean model runs the same in-scope cases.

### Engine tests

| Test | Input | Expected |
|---|---|---|
| `slhdsa.params.table` | The thirteen named constructors | Fields, `m`, `len` and the three sizes equal the parameter table and the SHRINCS row; each equals `Params.checked` on the same inputs |
| `slhdsa.params.checked` | One record per violated clause of SLH-1 (`n` 20; `lg_w` 5; `d` 1; `hp` 0 and 17; `a` 0 and 17; `k` 0 and 65; `d * hp - hp` of 65); the contract reference record and the six `TOY-` records | `.None` for each violation; `.Some` with the derived values of the records table |
| `slhdsa.adrs.serialise` | Each `kind` with distinct non-zero field values; `set_type_and_clear` after setting all words; `from_full` of `write_full` | Full and compressed bytes equal the layout tables; the three words are zero after the call; the round trip is the identity |
| `slhdsa.hash.instantiation` | In-namespace: the six functions for Shake and for Sha2 with `n` 16, 24, 32, with forked seeded states | Equal to the instantiation table computed with one-shot `sanguine.hash` calls on the concatenated input |
| `slhdsa.base_2b.permitted` | `b` in {4, 6, 8, 9, 12, 13, 14, 16} with inputs of exactly `ceil(out_len * b / 8)` bytes | Equal to a bit-serial reference in the test: the input read most significant bit first in groups of `b` bits |
| `slhdsa.base_2b.zero_extension` | 16 bytes of `0xFF`, `b = 6`, `out_len = 22` | 21 digits of 63, then 48 |
| `slhdsa.wots.identity` | In-namespace, the six `TOY-` records and the contract reference record (`lg_w` 6): `wots_sign` of a random `n`-byte value, then `wots_pk_from_sig`; the same with one chain value altered | Equal to `wots_pkgen` for the same address; different |
| `slhdsa.xmss.identity` | In-namespace, the six `TOY-` records: `xmss_sign` at every leaf index, then `xmss_pk_from_sig`; `ht_sign` at random indices, then `ht_verify`, also with one signature byte altered | Equal to `xmss_node` at height `h'`; `true`; `false` |
| `slhdsa.fors.identity` | In-namespace, the six `TOY-` records: `fors_sign` on random `md`, then `fors_pk_from_sig` | Equal to `T_k` over the `k` roots given by `fors_node` at height `a` |
| `slhdsa.derand.roundtrip` | The six `TOY-` records and SLH-DSA-SHAKE-128f: `keygen` from random seeds; `sign` with `addrnd` and with `.None`; `verify` | `pk` equals `sk[2n..4n]`; `sig` has `sig_len` bytes; `true` |
| `slhdsa.idx.width` | Index extraction with all digest bytes `0xFF` for 128s (54 bits), 128f (63 bits), 256f (64 bits) | `2^54 - 1`, `2^63 - 1`, `2^64 - 1`; no trap |
| `slhdsa.wots.zero_alloc` | In-namespace: `chain_core` and `wots_pkgen_core` under `@budget(max_heap_allocs: 0)` with a prepared workspace, for `TOY-SLH-SHA2-16`, `TOY-SLH-SHA2-24` and SLH-DSA-SHAKE-128f | Pass |
| `slhdsa.xmss.zero_alloc` | The same for `xmss_node_core` at height `h'` | Pass |
| `slhdsa.fors.zero_alloc` | The same for `fors_node_core` at height `a` | Pass |
| `slhdsa.tamper` | Per `TOY-` record and per 128f set: a valid signature with one bit flipped in `R`, in a FORS secret value, in a FORS path node, and in the WOTS+ part and path of each hypertree layer; changed message; changed context | `false` |
| `slhdsa.lengths` | Signature and public key one byte short and long | `SignatureLength`, `PublicKeyLength` from the constructors; `false` from `derand.verify` |
| `slhdsa.modes` | `seal_deterministic` twice; `seal` with scripted `addrnd` equal to `PK.seed`; `seal` with another `addrnd` | Identical; identical to the deterministic signature; different `R`; all verify; draw log is `(SlhAddRnd, n)` or empty |
| `slhdsa.sk.arbitrary` | Zeros, ones and ten arbitrary keys of length `4n` for two `TOY-` records | A signature of `sig_len` bytes; no trap |
| `slhdsa.sk.arbitrary.search` | `blood test --fuzz`: the same with arbitrary bytes for a SHA-2 record with two trees of height 1. The interpreter that runs the search has a step limit, which a signature of a `TOY-` record can exceed | As above |
| `slhdsa.no_trap` | `blood test --fuzz`: arbitrary bytes to the constructors of four profiles, and to `derand.verify` with the `TOY-` records | No trap (NT-1, SLH-6) |
| `slhdsa.workspace.wiped` | As `mlkem.workspace.wiped`, for the cores of `keygen`, `sign`, `verify` on `TOY-SLH-SHA2-16` | Every element of every field is zero |
| `slhdsa.sizes` | `Encoding.sizes<P>()` for the twelve profiles | Equal to the parameter table |
| `slhdsa.nonapproved.roundtrip` (slow) | `shrincs_stateless()` and the contract reference record: key generation, signing, verification | `true`; signature lengths 5,776 and 5,024 |

### Differential and structural checks

- `slhdsa.toy.differential`, defined in RFC-0016: the randomised `slhdsa` suite over the six
  `TOY-` records with zero mismatches at every `slh.*` point. RFC-0016 fixes the content of a
  case, the boundary cases 0 to 23 (extreme seeds, empty and 10,000-byte messages, first and last
  leaf) and the case counts.
- Trace replay at the eleven `slh.*` points on golden records: the `TOY-` records and the six `f`
  sets on pull requests; the six `s` sets and `slh.sign` under the two non-approved records
  nightly.
- The visibility gate asserts the two lists given under the function map; `marrow.schedule`
  asserts the draw rows; the signature gate asserts the capability rows of `seal`,
  `seal_deterministic` and `verify` and that no engine function has a `needs` clause. The listing
  of `blood map --sig` shows no `fails` clause in `sanguine.slhdsa.derand`.
- `wasm.parity.kat` and `wasm.parity.traces` run the same vectors through `sanguine.wasm`.
- `shrincs.stateless_engine_crosscheck` (RFC-0012) covers risk R-7.

## Open Questions

None. The unknowns that affect this RFC are recorded above as RISK lines with resolutions: the
digit convention for `lg_w = 6`, and risk R-7.

## References

- FIPS 205, Stateless Hash-Based Digital Signature Standard, 2024-08-13,
  https://doi.org/10.6028/NIST.FIPS.205: sections 3.1, 3.2, 4 to 11; Algorithms 1 to 25; Tables 1
  and 2.
- FIPS 198-1, The Keyed-Hash Message Authentication Code; RFC 8017, appendix B.2.1 (MGF1).
- BIP-363 draft 0.2.0, sections "Relation to SLH-DSA", "Computation Faults" and "Implementation
  Notes", and its reference implementation `shrincs.py`, at the commit pinned in
  [RFC-0012](RFC-0012-shrincs-baseline.md).
- NIST ACVP-Server, tag `v1.1.0.44`, `gen-val/json-files/SLH-DSA-keyGen-FIPS205`,
  `SLH-DSA-sigGen-FIPS205`, `SLH-DSA-sigVer-FIPS205`.
- `PRD.md` section 2; section 3, FR1, FR2, FR4; section 5, M4; section 6.
- [01 — Architecture](../spec/01-architecture.md#memory-model), [02 — Public API](../spec/02-public-api.md),
  [03 — Data model](../spec/03-data-model.md#parameter-records), [06 — Security](../spec/06-security.md#one-time-material),
  [08 — Performance budget](../spec/08-performance-budget.md).
- [RFC-0003](RFC-0003-profile-dispatch.md), [RFC-0004](RFC-0004-wholeblood-and-dialysis.md),
  [RFC-0005](RFC-0005-marrow-entropy-service.md), [RFC-0007](RFC-0007-hash-and-xof-primitives.md),
  [RFC-0009](RFC-0009-ml-kem.md), [RFC-0010](RFC-0010-ml-dsa.md),
  [RFC-0012](RFC-0012-shrincs-baseline.md), [RFC-0014](RFC-0014-shrincsplus-profile-slot-and-checker.md),
  [RFC-0016](RFC-0016-traces-and-differential-conformance.md),
  [RFC-0017](RFC-0017-kat-harness-and-vector-provenance.md),
  [RFC-0021](RFC-0021-ci-gates-and-change-isolation.md).
