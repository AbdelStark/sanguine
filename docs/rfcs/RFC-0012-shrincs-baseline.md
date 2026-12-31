# RFC-0012: SHRINCS Baseline

- Status: Accepted
- Authors: AbdelStark
- Created: 2026-12-30
- Target milestone: v0.1-M5 SHRINCS and differential gate

## Summary

sanguine implements SHRINCS as specified by BIP-363 draft 0.2.0 at one pinned commit, as the
profile `Profile<TypeO, RhNeg, Shrincs>` with identifier `0x0401`. A SHRINCS key signs through two
components: a stateful one (FXMSS over WOTS+C one-time signatures, 548 to 4,615 bytes) and a
stateless one (the SLH-DSA algorithms of FIPS 205 with a non-standard parameter record, 5,777
bytes). This RFC fixes the pin and what is normative in it, the parameter record, the derived
sizes, the engine surface and its mapping to the BIP's functions, Lean definitions and trace
points, key validation, the verification procedure, the accepted balanced depth, and the vectors,
which are generated from the pinned reference because the BIP publishes none. State handling is
[RFC-0013](RFC-0013-veinstate-and-safe-fallback.md); the experimental profile is
[RFC-0014](RFC-0014-shrincsplus-profile-slot-and-checker.md).

## Motivation

- PRD section 2 puts SHRINCS dual-path signing in scope; PRD section 5, M5 requires both paths to
  match reference vectors.
- BIP-363 is a draft. Its section "Reference Implementation" names the script `shrincs.py` as the
  normative source of the algorithms and states that comprehensive test vectors do not exist yet.
  An implementation therefore needs a pin, a rule for which artefact decides a disagreement, and
  its own vectors.
- The PRD quotes a stateful maximum of 4,619 bytes; the pinned draft gives 4,615. Sizes copied
  from prose go stale; sizes derived from the parameter record do not (deviation DEV-4,
  [spec 00](../spec/00-overview.md#reconciliation-with-the-prd)).
- The BIP (section "Relation to SLH-DSA") states that an SLH-DSA implementation with custom
  parameter sets can serve as the stateless component behind a thin wrapper. sanguine has such an
  engine ([RFC-0011](RFC-0011-slh-dsa.md)); a second copy would double the code and the proofs.
- PRD section 6 requires the baseline to be locked behind a fixed profile type, so that work on
  compact variants cannot change it.

## Goals

- G1. Keys and signatures equal the pinned reference byte for byte, on both paths and for both
  tree shapes.
- G2. `clot.verify` accepts exactly the signatures the reference `shrincs_verify` accepts (SH-14).
- G3. Every size is a function of the parameter record; 548, 4,615 and 5,777 are test outcomes.
- G4. No public function emits WOTS+C or FXMSS signature material at a caller-chosen leaf (OT-1).
- G5. Every BIP function has a named Blood function, a Lean definition and, where the catalogue
  has one, a trace point.
- G6. The vectors can be regenerated from pinned inputs by one script.

## Non-Goals

- State management and the choice of signing path ([RFC-0013](RFC-0013-veinstate-and-safe-fallback.md)).
- Custom tree shapes (BIP section "Custom Shapes") and keys with a disabled component (BIP section
  "Disabling a Signing Component").
- Node caches, hypertree pruning, vectorised hashing and the other optimisations listed in the
  BIP's "Performance" section.
- Fault-injection countermeasures (BIP section "Computation Faults") and any security property the
  BIP does not claim.
- Bitcoin transaction or script encodings (PRD section 2, out of scope).
- Other parameter sets ([RFC-0014](RFC-0014-shrincsplus-profile-slot-and-checker.md)).

## Proposed Design

### Pin and authority

| Item | Value |
|---|---|
| Document | BIP-363, "SHRINCS: A Compact Hash-Based Signature Scheme", status Draft, version 0.2.0 |
| Repository | `github.com/SHRINCS/bips`, branch `shrincs-bip`, commit `19e39029f73ff8a1b096ec67798d8d9675955406` |
| `bip-0363.md` | SHA-256 `23cbc91d65e6e42c0313cf5f304dd85a869c4a985e6213a3f74c7eb6984e5e1b` |
| `bip-0363/impl/shrincs.py` | SHA-256 `cd481acc116bab3ada824498389e76735ca4a8f0beccfa7ee0fb8ab22228778a` |
| `bip-0363/docs/state.md` | SHA-256 `d06abc0f17f6ff53b45d482ba86ab5730907bacb6b995faa9999543d9f81964e` |
| Licence of the three files | CC0-1.0 OR MIT |

| Id | Rule |
|---|---|
| SH-1 authority | The reference script decides. Where the BIP text and the script differ, the script's behaviour is implemented and the difference is recorded in an issue. At the pin, the algorithm listings in the text equal the script's function bodies. |
| SH-2 oracle validation | The Lean model `Sanguine.Shrincs` is written from the pinned text and must pass every committed vector before it is used as an oracle for Blood code. |
| SH-3 frozen baseline | `sanguine.shrincs.baseline()` and the meaning of profile `0x0401` change only through a pin-change pull request ([RFC-0022](RFC-0022-versioning-licensing-and-release-policy.md#pin-changes)). If any committed vector would change, the new behaviour gets a new scheme marker instead (REL-2). |

### Security posture

| Topic | BIP statement | Consequence in sanguine |
|---|---|---|
| Unforgeability | EUF-CMA "provided that signers manage state as specified"; the analysis is work in progress (section "Security") | sanguine claims conformance to the draft (SP-1) and state safety under a conforming layer (SP-3, [spec 06](../spec/06-security.md#claimed)), not unforgeability itself. The BIP's condition on state is what [RFC-0013](RFC-0013-veinstate-and-safe-fallback.md) implements |
| Strong unforgeability, BUFF | Not claimed | Not claimed. Documentation repeats that a signature does not identify a single message |
| Message binding | A malicious signer can make one signature valid for two messages with about 2^70 compressions | Documented limit; no countermeasure |
| Stateless budget | 2^40 signatures per key (informational constant of the reference) | Not counted by the library. System response: none; documented limit |
| Computation faults | A fault during stateless signing can enable forgery and is not detected by verifying before release (section "Computation Faults") | Outside the threat model of 0.1 ([spec 06](../spec/06-security.md#adversaries)); no countermeasure |
| Category | NIST category 1; SHA-256 with 16-byte outputs | Profile carries `TypeO` |

### Parameters and sizes

The record and its baseline values are in
[spec 03](../spec/03-data-model.md#sanguineshrincsparams); encodings are in
[spec 03](../spec/03-data-model.md#shrincs-encodings). The fields are private, as
[RFC-0003](RFC-0003-profile-dispatch.md) requires of every parameter record.

```blood
namespace sanguine.shrincs

@derive(Copy)
pub struct Params {
    priv stateless: sanguine.slhdsa.Params,   // record passed to the SLH-DSA engine
    priv chain_bits: u8,                      // WOTS_C_CHAIN_BITS, 4
    priv chain_count: u8,                     // WOTS_C_CHAIN_COUNT, 32
    priv constant_sum: u16,                   // WOTS_C_CONSTANT_SUM, 240
    priv tree_height: u8,                     // FXMSS_HEIGHT, 255
    priv index_bits: u8,                      // FXMSS_INDEX_BITS, 32
    priv balanced_max_depth: u8,              // BXMSS_MAX_DEPTH, 32
    priv grind_range: u32,                    // 2^16
}
@derive(Copy, Eq, Show) pub struct Leaf { pub index: u32, pub height: u8 }

pub const HASH_BYTES: u64 = 16
pub const SHAPE_UNBALANCED: u8 = 0u8
pub const SHAPE_BALANCED: u8 = 1u8
pub const BXMSS_ACCEPTED_DEPTH: u8 = 20u8       // policy, not part of the scheme

pub fn baseline() -> Params
// The stateless record and the seven other members. .None unless SH-4 holds
pub fn Params.checked(stateless: sanguine.slhdsa.Params, chain_bits: u8, chain_count: u8, constant_sum: u16,
    tree_height: u8, index_bits: u8, balanced_max_depth: u8, grind_range: u32) -> Option<Params>
pub fn leaf_count(params: Params, shape: u8, depth: u8) -> u64            // 0 for an invalid structure
pub fn leaf_select(params: Params, shape: u8, depth: u8, counter: u64) -> Option<Leaf>
pub fn signature_len(params: Params, indicator: u8) -> Option<u64>
```

This block compiles with Blood 0.0.27 as it stands, with private fields. A caller cannot build an
invalid record: a literal outside the namespace is `privacy_violation`.

| Id | Invariant | Why |
|---|---|---|
| SH-4 record | Every record satisfies: `stateless` has family `Sha2` and `n = 16`; `1 <= chain_bits <= 8` and `chain_bits * chain_count == 128`; `constant_sum <= chain_count * (2^chain_bits - 1)`; `1 <= grind_range <= 65536`; `1 <= balanced_max_depth <= index_bits <= 32` and `balanced_max_depth <= tree_height`; `1 + (stateless signature length)` exceeds `signature_len(params, 0)` | Both components use 16-byte seeds and one `pk_seed`; the digits cover the 16-byte hash exactly and each fits one byte; the constant sum can be reached; the grind counter fits two bytes; the leaf index fits `u32` and every balanced leaf has an indicator; the two paths never share a length (the reference asserts the same) |
| SH-5 one size function | `signature_len` is the only source of signature sizes: `Encoding.sizes<P>()`, both signing functions and `derand.verify` obtain lengths from it | No size can drift from the record (G3) |

Records come only from `baseline()`, from `plus_ref()`
([RFC-0014](RFC-0014-shrincsplus-profile-slot-and-checker.md)) and from `Params.checked`, which
returns `.None` unless SH-4 holds: a caller cannot build an invalid record. Code that needs
another record, in a test, in the conformance harness or in the Wasm package, calls
`Params.checked`. Two such records are used by name in this corpus, both with the stateless
record of the baseline: the reduced-height record (`tree_height` 6, `balanced_max_depth` 6, the
other members as in `baseline()`) and the single-attempt record (`grind_range` 1, the other
members as in `baseline()`). No profile exists for either.

`signature_len` computes as follows (SH-5): for `indicator == tree_height` it is `1 +` the
stateless signature length; for a smaller indicator, with
`D = tree_height - indicator` and `w = ceil(min(D, index_bits) / 8)`, it is
`1 + 16 + w + 2 + 16 * (chain_count + D)`; for a larger indicator it is `.None`.
`Encoding.sizes<P>()` reports `signature_len(p, tree_height - 1)` as `signature_min` and the
stateless length as `signature_max`.

| Indicator | `D` | `w` | Length | | Indicator | `D` | `w` | Length |
|---|---|---|---|---|---|---|---|---|
| 254 | 1 | 1 | 548 | | 238 | 17 | 3 | 806 |
| 247 | 8 | 1 | 660 | | 231 | 24 | 3 | 918 |
| 246 | 9 | 2 | 677 | | 230 | 25 | 4 | 935 |
| 239 | 16 | 2 | 789 | | 0 | 255 | 4 | 4,615 |
| 255 | stateless | | 5,777 | | | | | |

The PRD's 4,619 is what the same layout gives with an 8-byte leaf index (4,615 + 4), consistent
with the PRD having been written against the earlier draft 0.1.0. RISK: the pinned text does not
describe the earlier encoding, so this explanation is an inference. Resolution: none needed; the
constants are derived from the pinned reference and checked by `shrincs.sizes` whatever the origin
of the PRD figure.

### Placement and engine surface

| Namespace | Contents | Visibility |
|---|---|---|
| `sanguine.shrincs`, files under `pkg/sanguine/shrincs/` | `Params`, `Leaf`, constants, `leaf_count`, `leaf_select`, `signature_len`; the stateful hash functions; WOTS+C and FXMSS kernels; `sign_leaf`; `Workspace` | Items declared `pub` in the code blocks of this RFC are public, tier B; everything else is `priv` |
| `sanguine.shrincs.derand`, in `pkg/sanguine/shrincs/derand.blood` | `keygen`, `sign_stateless`, `verify` | public, tier B |
| `sanguine.shrincs`, bridge block in `pkg/sanguine/clot/vein_seal.blood` | `sign_stateful`, which forwards to `sign_leaf` | `priv` (rule CO-1 of [RFC-0013](RFC-0013-veinstate-and-safe-fallback.md#signer-algorithm); rules BR-2 and BR-3 of [RFC-0002](RFC-0002-workspace-layout-and-zero-unsafe-policy.md#visibility-and-bridge-blocks)) |
| `sanguine.marrow`, `sanguine.clot` | `keygen_vein` in `pkg/sanguine/marrow/keygen.blood`; `Structure`, `seal_vein`, `verify` | tier A ([spec 02](../spec/02-public-api.md)) |
| Trait implementations of `Profile<TypeO, RhNeg, Shrincs>` | `Encoding` in `pkg/sanguine/pulse/`; `VeinProfile` and `VerifyProfile` in `pkg/sanguine/clot/` | [RFC-0003](RFC-0003-profile-dispatch.md) |

The engine depends on `sanguine.hash`, `sanguine.slhdsa` and `sanguine.dialysis`. No engine
function has a `needs` clause (LAY-2). The blocks below compile with Blood 0.0.27.

```blood
namespace sanguine.shrincs.derand

// shrincs_keygen. false, with nothing written, for an invalid structure (InvalidFxmssStructure)
pub fn keygen(params: sanguine.shrincs.Params, seed: [u8], shape: u8, depth: u8, mut sk: [u8], mut pk: [u8]) -> bool
// shrincs_sign, stateless branch. Returns the number of bytes written
pub fn sign_stateless(params: sanguine.shrincs.Params, sk: [u8], message: [u8], ctx: [u8], opt_rand: [u8], mut out: [u8]) -> u64
// shrincs_verify. Total: any byte strings, never traps, never fails
pub fn verify(params: sanguine.shrincs.Params, pk: [u8], message: [u8], ctx: [u8], sig: [u8]) -> bool
```

```blood
namespace sanguine.shrincs

// wots_c_map_digest: true, with one index per byte in `indexes`, iff `counter` gives the constant sum
pub fn wotsc_map_digest(params: Params, pk_seed: [u8], digest: [u8], leaf: Leaf, counter: u32, mut indexes: [u8]) -> bool
// wots_c_grind_to_constant_sum: the smallest valid counter below params.grind_range
pub fn wotsc_grind(params: Params, pk_seed: [u8], digest: [u8], leaf: Leaf, mut indexes: [u8]) -> u32 fails { sanguine.Fault }
// wots_c_pubkey_from_sig: false iff the counter in `sig` is not valid for `digest`
pub fn wotsc_pk_from_sig(params: Params, sig: [u8], digest: [u8], pk_seed: [u8], leaf: Leaf, mut pk: [u8]) -> bool
// fxmss_node: explicit stack, no recursion (ST-1)
pub fn fxmss_node(params: Params, sk_seed: [u8], index: u32, height: u8, pk_seed: [u8], shape: u8, depth: u8, mut node: [u8])
// fxmss_pubkey_from_sig
pub fn fxmss_pk_from_sig(params: Params, leaf: Leaf, sig: [u8], digest: [u8], pk_seed: [u8], mut root: [u8]) -> bool
```

```blood
// In a file under pkg/sanguine/shrincs/
namespace sanguine.shrincs

// shrincs_sign, stateful branch, at `leaf`. Private (OT-1). Returns the number of bytes written
priv fn sign_leaf(params: Params, sk: [u8], leaf: Leaf, message: [u8], ctx: [u8], mut out: [u8]) -> u64 fails { sanguine.Fault }

// In pkg/sanguine/clot/vein_seal.blood: the bridge block, one call (BR-2)
namespace sanguine.shrincs

priv fn sign_stateful(params: Params, sk: [u8], leaf: Leaf, message: [u8], ctx: [u8], mut out: [u8]) -> u64 fails { sanguine.Fault } {
    sanguine.shrincs.sign_leaf(params, sk, leaf, message, ctx, mut out)?
}
```

A `priv` item is visible in the file that declares it and in every block of its namespace
([RFC-0002](RFC-0002-workspace-layout-and-zero-unsafe-policy.md#visibility-and-bridge-blocks)).
Two layouts follow. `pkg/sanguine/shrincs/derand.blood` holds a block of `sanguine.shrincs` with
one private core per `derand` function and the block of `sanguine.shrincs.derand` with the three
public functions, each of which is one call to its core: a core sees every private helper of the
engine, and a public function sees its core because both stand in one file. `sign_leaf` is
reached from outside the engine's files by `sign_stateful` alone, whose block is the second entry
of rule BR-3, and `seal_vein` sees `sign_stateful` because both stand in `vein_seal.blood`.

The layout of `derand.blood` compiles with Blood 0.0.27 as described: `derand.keygen` reaches the
private `keygen_core` of the other namespace because both stand in one file. Public names and
argument lists are bound by the trace points of
[RFC-0016](RFC-0016-traces-and-differential-conformance.md#trace-point-catalogue) and stay.

Functions other than `verify` assert their length and position preconditions on entry (rule DER-1
of [RFC-0009](RFC-0009-ml-kem.md#conformance-surface)); a violation is a bug in the caller and
traps. `derand.keygen` accepts every structure the BIP accepts, balanced depths up to
`balanced_max_depth` included; the policy limit is applied by the facade.

### Function map

Blood names are in `sanguine.shrincs`, Lean names in `Sanguine.Shrincs` (module layout:
[RFC-0015](RFC-0015-lean-spec-architecture-and-proofs.md)); trace points are those of
[RFC-0016](RFC-0016-traces-and-differential-conformance.md).

| BIP-363 function | Blood | Public | Lean | Trace point |
|---|---|---|---|---|
| `T_sf`, `F`, `H`, `PRF` with stateful addresses; `H_grind`, `PRF_msg_sf`, `H_msg_sf` | `t_sf`, `f`, `h`, `prf`, `h_grind`, `prf_msg_sf`, `h_msg_sf`, over `sanguine.hash` SHA-256 and HMAC | no | `tSf`, `f`, `h`, `prf`, `hGrind`, `prfMsgSf`, `hMsgSf` | through the points below |
| `wots_c_chain_iter` | `wotsc_chain` | no | `wotscChain` | through `shrincs.wotsc.pk_from_sig` |
| `wots_c_map_digest` | `wotsc_map_digest` | yes | `wotscMapDigest` | `shrincs.wotsc.grind` |
| `wots_c_grind_to_constant_sum` | `wotsc_grind` | yes | `wotscGrind` | `shrincs.wotsc.grind` |
| `wots_c_pubkey_gen` | `wotsc_pk_gen` | no | `wotscPkGen` | through `shrincs.fxmss.node` at a leaf position |
| `wots_c_sign` | `wotsc_sign` | no (OT-1) | `wotscSign` | through `shrincs.sign` |
| `wots_c_pubkey_from_sig` | `wotsc_pk_from_sig` | yes | `wotscPkFromSig` | `shrincs.wotsc.pk_from_sig` |
| `fxmss_node` | `fxmss_node` | yes | `fxmssNode` | `shrincs.fxmss.node` |
| `fxmss_sign` | `fxmss_sign` | no (OT-1) | `fxmssSign` | through `shrincs.sign` |
| `fxmss_pubkey_from_sig` | `fxmss_pk_from_sig` | yes | `fxmssPkFromSig` | `shrincs.fxmss.pk_from_sig` |
| `wots_tw_*`, `xmss_*`, `hypertree_*`, `fors_*`, `slh_dsa_digest_message` | The SLH-DSA engine with `params.stateless`: FIPS 205 Algorithms 5 to 17 | per [RFC-0011](RFC-0011-slh-dsa.md) | `Sanguine.SlhDsa` | `slh.*` points with profile `SHRINCS` |
| `slh_dsa_sign`, `slh_dsa_verify` | Wrapper inside `derand.sign_stateless` and `derand.verify`: FIPS 205 Algorithms 22 and 24 through Algorithms 19 and 20 | per [RFC-0011](RFC-0011-slh-dsa.md) | `Sanguine.SlhDsa` | `slh.sign`, `slh.verify` |
| `shrincs_keygen` | `derand.keygen` | yes | `keygen` | `shrincs.keygen` |
| `shrincs_pubkey_from_seckey` | none: `pk = sk[32..64] ‖ sk[66..82]`, asserted by `shrincs.key_layout` | | `pubkeyFromSeckey` | none |
| `shrincs_sf_leaf_select` | `leaf_select` | yes | `leafSelect` | `shrincs.leaf_select` |
| `shrincs_sign`, stateless branch | `derand.sign_stateless` | yes | `sign` | `shrincs.sign` |
| `shrincs_sign`, stateful branch | `sign_leaf`; the facade reaches it through `sign_stateful` | no (OT-1) | `sign` | `shrincs.sign` |
| `shrincs_verify` | `derand.verify` | yes | `verify` | `shrincs.verify` |

Record members, replay bindings and the component map of a mismatch are defined in
[RFC-0016](RFC-0016-traces-and-differential-conformance.md#trace-point-catalogue). Rule OT-1 shows
there in two ways: the private kernels have no point of their own, and `shrincs.sign` is replayed
through `clot.seal_vein` on an imported key whose record the harness enrols and positions with
`VolatileControl.seek`, because no public function signs at a given counter.

The `visibility` gate
([RFC-0021](RFC-0021-ci-gates-and-change-isolation.md#visibility-checks)) reads three rule files.
This engine contributes the entries below; each enters its file in the pull request that adds
the function.

| File | Entries |
|---|---|
| `tools/gate/visibility.private` | `sanguine.shrincs.prf`, `sanguine.shrincs.prf_msg_sf`, `sanguine.shrincs.wotsc_sign`, `sanguine.shrincs.fxmss_sign`, `sanguine.shrincs.sign_leaf`, `sanguine.shrincs.sign_stateful` |
| `tools/gate/visibility.allow` | Kind `sign`: `sanguine.shrincs.derand.sign_stateless`, which emits no one-time material. No other public function of the two namespaces has the word `sign` in its name |
| `tools/gate/visibility.bridges` | `pkg/sanguine/clot/vein_seal.blood`, `sanguine.shrincs`, `sign_stateful` |

The gate checks that the private names exist and are not `pub` (OT-1), that the bridge block
holds `sign_stateful` and nothing else (BR-2), and that `sign_stateful` stands in the file of
`seal_vein` and is named in no other library file (CO-1). Two facts stay review items: the body
of `sign_stateful` is one call, and no function of the engine calls `sign_leaf`.

### Hashing and domain separation

All functions are SHA-256 based with outputs truncated to 16 bytes unless stated. "Block" is the
64-byte prefix `pk_seed ‖ zeros(48)`, whose compression state is computed once per key.
`leaf = leaf_height(1) ‖ leaf_index(8)`, big-endian.

| Function | Input | Notes |
|---|---|---|
| `F`, `H`, `T_sf`, `PRF` | Block `‖ ADRS(22) ‖` 16-byte value, two 16-byte nodes, 512 bytes of chain ends, or `sk_seed` | Same form as the FIPS 205 SHA2 category 1 functions |
| `H_grind` | Block `‖ ADRS[0..10] ‖ digest(32) ‖ zeros(8) ‖ counter(2)` | 52 bytes after the block: one compression per grind attempt |
| `PRF_msg_sf` | HMAC-SHA-256 with key `sk_prf ‖ 0xFF × 48` over `pk_seed ‖ leaf ‖ bound_message` | Gives `R`; no randomness, so the stateful path is deterministic (SH-11) |
| `H_msg_sf` | `SHA-256(R ‖ pk_seed ‖ SHA-256(R ‖ pk_seed ‖ sf_root ‖ leaf ‖ bound_message) ‖ leaf)` | 32-byte digest, not truncated |
| `PRF_msg_sl`, `H_msg_sl` | HMAC-SHA-256 with key `sk_prf` over `opt_rand ‖ M'`; `SHA-256(R ‖ pk_seed ‖ SHA-256(R ‖ pk_seed ‖ sl_root ‖ M') ‖ zeros(4))` | The FIPS 205 `PRF_msg` and the first MGF1 block of `H_msg`; computed by the SLH-DSA engine |

`ADRS` is `height(1) ‖ index(8) ‖ type(1) ‖ word1(4) ‖ word2(4) ‖ word3(4)`, big-endian, the layout
of the FIPS 205 compressed address.

| Stateful type | Value | `word1` | `word2` | `word3` |
|---|---|---|---|---|
| `WOTS_C_HASH` | 16 | 0 | chain index | hash index |
| `WOTS_C_PK` | 17 | 0 | 0 | 0 |
| `FXMSS_TREE` | 18 | 0 | 0 | 0 |
| `WOTS_C_PRF` | 21 | `shape << 24 \| depth << 16` | chain index | 0 |
| `WOTS_C_GRIND` | 22 | only the first 10 bytes are hashed | | |

| Id | Separation property | Checked by |
|---|---|---|
| SH-6 | Stateless address types are 0 to 6 and stateful types are 16, 17, 18, 21, 22: no tweakable-hash input of one component equals one of the other under the same `pk_seed` | Constant table test `shrincs.adrs.types` |
| SH-7 | The stateful digest binds `sf_root`, the leaf position and, through `bound_message`, `sl_root` and the context; the stateless digest binds `sl_root` and, through `M'`, `sf_root` and the context | `shrincs.verify.mutations`: either root changed in the public key makes signatures of both paths invalid |
| SH-8 | The WOTS+C secret-value address carries shape and depth, so one seed under two structures yields unrelated one-time keys | `shrincs.key_layout`: one seed under unbalanced depth 1 and under balanced depth 1 gives two values of `sf_root` |

### Stateless component

`M' = 0x00 ‖ len(ctx) ‖ ctx ‖ sf_root ‖ message` and
`bound_message = 0x00 ‖ len(ctx) ‖ ctx ‖ sl_root ‖ message` are assembled in one public buffer
each.

| Step | Engine call ([RFC-0011](RFC-0011-slh-dsa.md) owns the signatures) | Arguments |
|---|---|---|
| Root at key generation | FIPS 205 Algorithm 18 | record `params.stateless`; `sk_seed`, `sk_prf`, `pk_seed` from the seed; `sl_root` is the root it returns |
| Signing | FIPS 205 Algorithm 19 on `M'` | secret key `sk[0..64]`; additional randomness `opt_rand`; output written at `out[1..]` after the byte `tree_height` |
| Verification | FIPS 205 Algorithm 20 on `M'` | public key `pk[0..32]`; signature `sig[1..]` |

The BIP chose its key layouts so that these slices are an SLH-DSA key pair (section "SHRINCS
Keys"). A reference vector whose `opt_rand` is absent is replayed by feeding `pk_seed` as the
`ShrincsOptRand` draw ([RFC-0005](RFC-0005-marrow-entropy-service.md)).

Risk R-7 was that the engine under this record is not bit-compatible with the reference. Test
`shrincs.stateless_engine_crosscheck` compares it with a signature that the reference computed, and
the bytes are equal. The two lines the reference marks as diverging from FIPS 205 in `base_2b` (zero
extension of exhausted input) are never reached with this record: no call asks for more bits than its input holds (128 of
128 for chain digits, 130 of 136 for FORS indexes). If a later change of the engine makes the test
fail, the component map names the differing function and the engine gains a SHRINCS-specific hash
instantiation, with no change to this RFC's surface.

### Key generation and import

`marrow.keygen_vein<P>(structure)` ([spec 02](../spec/02-public-api.md#key-generation)) is
declared in `pkg/sanguine/marrow/keygen.blood` (rule BR-3 of
[RFC-0002](RFC-0002-workspace-layout-and-zero-unsafe-policy.md#visibility-and-bridge-blocks)).
Its steps: draw `(ShrincsSeed, 48)` by pattern DP-1 of
[RFC-0005](RFC-0005-marrow-entropy-service.md#call-site-patterns); call `derand.keygen` with
`VeinProfile.vein<P>()`; assert its result, which SH-9 makes always true; call `VeinState.enroll`
once with `KeyId = pk[32..48]` and `Structure.capacity(structure)`; build the typed keys with
`mint`. The fields of `Structure` are private, so a bridge block of `namespace sanguine.clot` in the
same file holds `structure_bytes`, which returns the shape and the depth (BR-2). A public accessor
would add to the facade what no caller needs. The seed splits as `sk_seed = seed[0..16]`, `sk_prf = seed[16..32]`,
`pk_seed = seed[32..48]`. No step raises `sanguine.Fault`: `derand.keygen` has no `fails` clause,
WOTS+C key generation does not grind, and FIPS 205 Algorithm 18 has no bounded loop.

| Constructor | Accepts | Otherwise |
|---|---|---|
| `Structure.unbalanced(depth)` | 1 to 255; capacity `depth + 1` | `StructureDepth { shape: 0, depth }` |
| `Structure.balanced(depth)` | 1 to `BXMSS_ACCEPTED_DEPTH` (20); capacity `2^depth` | `StructureDepth { shape: 1, depth }` |

`check_secret`, shared by both vein profiles, reports the first failing step:

| Step | Check | Rejection |
|---|---|---|
| 1 | Length is 82 | `SecretKeyLength { got, want: 82 }` |
| 2 | Byte 64 is 0 or 1 | `StructureShape { shape }` |
| 3 | Byte 65 is at least 1, and at most 20 when the shape is balanced | `StructureDepth { shape, depth }` |
| 4 | `derand.keygen` on `bytes[0..48]` and the structure reproduces `bytes[48..64]` and `bytes[66..82]` | `SecretKeyInconsistent` |

Step 4 is the BIP's import rule (section "SHRINCS Keys": an imported key MUST equal the output of
`shrincs_keygen` for its seed and structure). Its scratch copy is scrubbed. It costs as much as
key generation. `check_public` checks the length only (`PublicKeyLength { got, want: 48 }`).

| Id | Invariant | Established by |
|---|---|---|
| SH-9 valid structure | Every `clot.Structure` and the structure bytes of every vein `SecretKey<P>` have shape 0 or 1, depth at least 1, and balanced depth at most 20 | Private fields and the two constructors; `check_secret` steps 2 and 3 |
| SH-10 consistent key | Every vein `SecretKey<P>` equals the output of `shrincs_keygen` for its seed and structure | `keygen_vein` by construction; `check_secret` step 4 |

### Signing

Path selection, the counter and `LeafToken` belong to
[RFC-0013](RFC-0013-veinstate-and-safe-fallback.md). The engine contributes two functions.

| Function | Output | Failure |
|---|---|---|
| `sign_leaf(params, sk, leaf, message, ctx, mut out)`, private; `sign_stateful` forwards to it | `leaf_height ‖ R ‖ leaf_index(w) ‖ grind counter(2) ‖ chain values ‖ authentication path`; returns `signature_len(params, leaf.height)` | `Fault.GrindExhausted` when no counter below `grind_range` gives the constant sum |
| `derand.sign_stateless(params, sk, message, ctx, opt_rand, mut out)` | `tree_height ‖` SLH-DSA signature | none |

| Id | Invariant | Checked by |
|---|---|---|
| SH-11 determinism | The stateful signature is a function of `(params, sk, leaf, message, ctx)`; the stateless one of `(params, sk, message, ctx, opt_rand)` | `shrincs.determinism` |
| SH-12 smallest counter | `wotsc_grind` returns the smallest valid counter. The BIP requires it: two counters used with one leaf would reveal two sets of chain values | `shrincs.grind.smallest` |
| SH-13 message bound | The BIP caps messages at `2^61 - 384` bytes (section "Maximum Message Length"). No in-memory slice reaches it; no check is made | Review |

BIP errors map as follows.

| Reference error | Where it surfaces in sanguine |
|---|---|
| `ContextTooLong` | `Context.from_bytes` fails with `ContextLength { got }`; a `Context` value cannot hold more than 255 bytes |
| `InvalidFxmssStructure` | `Structure` constructors and `check_secret` (`StructureShape`, `StructureDepth`); `derand.keygen` returns `false` |
| `WotsCGrindExhausted` | `Fault.GrindExhausted`. The BIP bounds its probability below 2^-1450 per signature and allows implementations to treat it as impossible; it is a typed fault here so that Blood and Lean agree on every input, including reduced records where it is reachable |

### Verification

`derand.verify` decides as follows; every `false` is a normal result.

1. Empty `sig`, `len(pk) != 48`, `len(ctx) > 255`, or `signature_len(params, sig[0])` different
   from `len(sig)`: `false`.
2. `sig[0] == tree_height`: the result of the SLH-DSA verification above.
3. Otherwise, with `D` and `w` as in `signature_len`: read `R = sig[1..17]` and the big-endian
   leaf index from the next `w` bytes. If `D < index_bits` and the index is at least `2^D`:
   `false`. Compute the digest with `H_msg_sf` and the root with `fxmss_pk_from_sig`. If the grind
   counter does not give the constant sum: `false`. Otherwise the result is `root == sf_root`, a
   comparison of public values.

Verification does not use the key's structure: a signature at any leaf position whose path leads
to `sf_root` verifies, as the BIP specifies (section "Tree Shapes": "Verification is agnostic to
the tree shape").

| Id | Invariant | Checked by |
|---|---|---|
| SH-14 equivalence | For all byte strings: the reference `shrincs_verify(message, sig, ctx, pk)` is true exactly when `PublicKey.from_bytes(pk)`, `Context.from_bytes(ctx)` and `Signature.from_bytes(sig)` succeed and `clot.verify` returns `true` | `shrincs.verify.equivalence` |
| SH-15 totality | `derand.verify` and `clot.verify` return a `bool` for every input, with no `needs` clause, no failure and no trap (NT-1, AS-3) | `shrincs.verify.no_trap`; signature gate |

`Signature.from_bytes` checks only that the length lies in `[signature_min, signature_max]`
(`SignatureLength { got, min, max }`). A length inside that range that does not match the first
byte is not a rejection; `verify` returns `false`.

### Cost and accepted depth

SHA-256 compression counts published by the BIP (section "Performance"; signing and verification
for a 32-byte message and empty context):

| Stateful structure | Leaves | Key generation | Average stateful signature |
|---|---|---|---|
| Unbalanced, depth 31 | 32 | 309,054 | 16,510 |
| Unbalanced, depth 255 | 256 | 425,982 | 133,326 |
| Balanced, depth 5 | 32 | 309,054 | 16,522 |
| Balanced, depth 8 | 256 | 425,982 | 133,447 |
| Balanced, depth 10 | 1,024 | 826,878 | 534,341 |
| Balanced, depth 12 | 4,096 | 2,430,462 | 2,137,923 |
| Balanced, depth 16 | 65,536 | 34,502,142 | 34,209,599 |
| Balanced, depth 20 | 1,048,576 | 547,649,022 | 547,356,475 |

A stateless signature averages 1,707,229 compressions. Verification takes 255 to 509 (stateful)
and 467 to 2,792 (stateless). The eight key-generation totals equal `292,351 + 522 * L - 1` for
`L` leaves under the counting convention of
[RFC-0014](RFC-0014-shrincsplus-profile-slot-and-checker.md#cost-convention): 292,351 for the
stateless root, 521 per WOTS+C public key, one per tree node.

Locked decision: `BXMSS_ACCEPTED_DEPTH = 20`. Basis: the warnings in the BIP sections
"`shrincs_keygen(...)`" and "`shrincs_sign(...)`": a balanced tree of depth `d` needs `2**d`
WOTS+C public-key generations for its root and `(2**d) - 1` for an authentication path from
scratch, "so implementations should reject a depth they cannot afford to compute"; and section
"On Managing State": "Signers may restrict the tree depths and counter range they support". 20 is
the largest depth for which the BIP publishes a cost. The limit applies to `Structure.balanced`
and to secret-key import. Unbalanced depths 1 to 255 are accepted, their cost being linear in
depth. Verification is unaffected.

No node cache exists in 0.1: every stateful signature recomputes its authentication path, at the
cost in the last column.

### Secret values

| Value | Held in | End of life |
|---|---|---|
| Key-generation seed | Scratch in `keygen_vein` | Scrubbed by `defer` on every path (MR-4) |
| `sk_seed`, `sk_prf` | The cell of the linear `SecretKey<P>` | `SecretKey.retire` |
| WOTS+C secret chain values and chain intermediates that are not part of the signature | `sanguine.shrincs.Workspace` | Wiped by the workspace sink on every path, success and fault |
| `opt_rand` | Scratch in `seal_vein` | Scrubbed by `defer` |
| Recomputed key during import | Scratch in `check_secret` | Scrubbed before returning |
| Stateless intermediates | SLH-DSA engine workspace | [RFC-0011](RFC-0011-slh-dsa.md) |

`sanguine.shrincs.Workspace` is a private linear record and a member of the linear set
([RFC-0004](RFC-0004-wholeblood-and-dialysis.md#the-linear-set)), in the form that rules SLH-7
and SLH-10 of [RFC-0011](RFC-0011-slh-dsa.md) give the SLH-DSA workspace. Its fields are separate
heap cells whose sizes depend on the parameter record only: the chain buffer of
`chain_count * 16` bytes, the node stack of at most `tree_height + 1` nodes, hash input scratch,
and two public parts, the digits of a digest and the hash state after the block of `pk_seed`. One workspace is created by each core of the `derand` functions, by `sign_leaf` and by a
public kernel that is called directly; the functions below them receive its fields and allocate
nothing. Its sink is registered with `defer` at creation and overwrites every cell with
`dialysis.scrub_bytes`. The stateless component runs in the workspace of the SLH-DSA engine.

Public values: `pk_seed`, both roots, structure, counter, leaf, `R`, digest, grind counter, chain
indexes, authentication nodes. Loop counts and memory indexes in both paths depend only on these.

### Failure modes

| Failure | Detection | System response |
|---|---|---|
| Malformed key, structure, context or signature length | Constructors, as tabulated above | `Rejected` with the listed variant; nothing computed after the failing step |
| Invalid signature of acceptable length | `derand.verify` | `false` |
| Parameter values that violate SH-4 | `Params.checked` | `.None`; no record exists |
| Grind exhaustion | `wotsc_grind` | `Fault.GrindExhausted`; the workspace is wiped by its sink; the facade burns the counter ([RFC-0013](RFC-0013-veinstate-and-safe-fallback.md#failure-modes)) |
| Entropy failure in key generation or stateless signing | `Marrow` | `marrow.Error`; no key and no enrolment, or no signature |
| Precondition violated by a direct caller of tier B | Assertion | Trap; a bug in that caller |
| Key generation or import with a large accepted structure is slow | Not a fault | By design; cost table above. Callers choose the structure |
| Regenerated vectors differ from committed ones | CI comparison | Job fails; committed files are never updated automatically |
| Hash of the vendored reference differs from the manifest | Generator, before loading the file | Exit code 2; nothing is executed |

### Vectors

The BIP publishes no vectors; the pinned reference generates them. Container, manifest and replay
are those of [RFC-0017](RFC-0017-kat-harness-and-vector-provenance.md#shrincs-vectors): NDJSON
files of `sanguine.trace/v1` records at the points `shrincs.keygen`, `shrincs.sign` and
`shrincs.verify`, and a manifest of kind `shrincs`. This RFC owns the generator rules and the
cases.

| Path | Tier | Content |
|---|---|---|
| `vectors/shrincs/reference/shrincs.py` | | Unmodified copy of the pinned script; its SHA-256 is in the manifest and in `NOTICE` |
| `vectors/shrincs/generate.py` | | Generator; Python 3.11 or later, standard library only |
| `vectors/shrincs/baseline.ndjson` | `pr` | Key generation, signing and verification on structures of at most 32 leaves, two of the stateless signatures, the mutations and the sparse-tree cases |
| `vectors/shrincs/baseline-slow.ndjson` | `nightly` | The remaining cases |
| `plusref.ndjson`, `checker.ndjson`, `golf.ndjson` in the same directory | | Experimental profile and checker input ([RFC-0014](RFC-0014-shrincsplus-profile-slot-and-checker.md#vector-sources)); the generator does not write `golf.ndjson` |

| Id | Generator rule |
|---|---|
| GEN-1 | The generator computes the SHA-256 of the reference file, compares it with the manifest and exits with code 2 on a difference, before loading the file by explicit path. |
| GEN-2 | It runs only in the `kat` job, in a step that makes no network request, with Python isolated mode (`python3 -I`) and without secrets or write permission to the repository. |
| GEN-3 | Output is deterministic: every seed, message and `opt_rand` is `SHA-256("sanguine/shrincs/v1/" ‖ file ‖ "/" ‖ case ‖ "/" ‖ field)` truncated, or extended by the hashes of the same text with `/1`, `/2` and so on; no clock, no system randomness; records in the canonical form of RFC-0016. Every record is a case of its own. The files start at the case numbers 0, 1,000, 2,000 and 3,000, in the order of the table above, so that `--case` names one record in the whole directory. |
| GEN-4 | Every expected value is the return value of a reference function, and every hash is computed by calling one. The generator implements no primitive of its own. It may keep the results of the two tree functions `fxmss_node` and `xmss_node`, so that a tree is computed once for each key. |
| GEN-5 | Vectors for another profile of the SHRINCS family come from the same vendored file under a constant overlay. After the hash check of GEN-1 the generator replaces named assignments of base constants in the text held in memory, each of which must occur exactly once, executes the result as a separate module, and asserts named derived constants before use. A failed replacement or assertion ends the run with exit code 2. The file on disk is never modified. The RFC that admits the profile lists the replaced and the asserted constants ([RFC-0014](RFC-0014-shrincsplus-profile-slot-and-checker.md#vector-sources)). |

| Family | Cases |
|---|---|
| Key generation | Unbalanced depths 1, 2, 31, 255; balanced depths 1, 5, 8, 10, and 12 and 16 (nightly). Structures the reference rejects, with `expect` `StructureDepth` (depth 0; balanced depth 33); shape 2 has no record, because no `Structure` constructor takes a shape, and `shrincs.import_checks` covers it |
| Stateful signatures | First and last counter of every key; leaf depths 1, 2, 8, 9, 16, 17, 24, 25, 32, 33, 254, 255 of the unbalanced depth-255 key, which covers every index width; balanced indexes 0, 1, 127, 128, 255, 511, 1,023 |
| Stateless signatures | No counter, and a counter equal to the capacity, for which the reference falls back; `opt_rand` absent and explicit; contexts of 0, 1 and 255 bytes; messages of 0, 1, 32 and 1,000 bytes |
| Verification | Every signature above; the mutations and the length cases listed under Testing Strategy; sparse-tree cases |

A sparse-tree case is a public key whose `sf_root` the generator computes, with reference
functions only, from one WOTS+C public key and an arbitrary authentication path. It gives valid
signatures at leaf depths 17 to 255 with indexes that use every byte of the encoding, at a cost
independent of `2^D`, and is committed only if the reference `shrincs_verify` returns true. The
BIP allows such trees (sections "Tree Shapes" and "Custom Shapes"). Two more cases place
the leaf at index 8 of depth 3 and at index `2^31` of depth 31, one past the last leaf of a tree
of that depth. Their root fits the signature, so only the range check of the index makes the
answer false.

The Lean model runs the same files (`sanguine-spec kat`), which is how SH-2 is met.

RISK (R-5): no vector exercises key generation or signing at balanced depth 20 (5.5 × 10^8
compressions each), and the nightly regeneration time in Python is unmeasured. Resolution: the
first SHRINCS conformance issue measures both and either adds one depth-20 case to the release
run or records in this section that depths 17 to 20 are covered only by the depth-16 case and the
sparse-tree cases.

## Alternatives Considered

### A separate stateless implementation inside `sanguine.shrincs`

Considered because the BIP respecifies WOTS-TW, XMSS, the hypertree and FORS in full, and an
implementation written from that text alone would not carry risk R-7. Rejected: it duplicates
most of an SLH-DSA engine and its Lean model, trace points and tests, and the BIP itself states
that a custom-parameter SLH-DSA implementation can be used. The cross-check test bounds the risk.

### Public signing at a caller-chosen counter

`derand.sign(params, sk, message, ctx, counter, opt_rand)` would mirror `shrincs_sign` and the
`derand.sign` functions of the other engines, and would make vector replay a single call.
Rejected: it is the function rule OT-1 forbids. Replay goes through the facade with a forward
`seek`, at the price of one key generation per case.

### Accepting every balanced depth the BIP defines

Considered for completeness and so that any key valid elsewhere could be imported. Rejected: at
depth 32 the root alone needs `2^32` WOTS+C public keys, about 2.2 × 10^12 compressions, and each
signature as many. A lower limit of 12 or 16 was also considered, since depth 20 already costs
5.5 × 10^8 compressions per signature without a cache; rejected because a reference library
should exclude only what the BIP itself gives no cost for. Callers with tighter budgets choose
smaller structures.

### A node cache for FXMSS

Considered because the BIP reports speedups of orders of magnitude. Rejected for 0.1: a cache is
per-key mutable data whose corruption produces invalid signatures while counters are consumed,
and it would add a second stateful object next to the counter store. Speed is not a goal of the
reference.

### Exact length check by first byte in `Signature.from_bytes`

Considered because it rejects malformed input earlier and with a precise reason. Rejected: the
first byte is content, the rule would be stated twice (constructor and verifier), and the
reference returns false for these inputs; `verify` returning `false` keeps SH-14 simple.

## Drawbacks

- The baseline follows a draft. An incompatible revision becomes a new scheme marker, and the old
  profile remains until a major release removes it.
- Keys with balanced depth 21 to 32 generated elsewhere cannot be imported for signing. Keys with
  a disabled component cannot be imported at all, because their roots do not match the
  recomputation. Signatures made with such keys still verify.
- Without a cache, a stateful signature at balanced depth 20 costs as much as key generation, and
  importing any key costs a full key generation.
- The vectors come from the reference that defines the scheme and the Lean model is written from
  the same text: together they detect divergence from the reference, not errors in it.
- Reuse of the SLH-DSA engine couples SHRINCS to it; an engine change can break SHRINCS (R-7).
- Stateful vectors cannot be replayed with one engine call; each case pays a key generation. The
  accepted maximum depth has no end-to-end vector (RISK above).

## Migration / Rollout

1. `v0.1-M1`: `leafSelect` and `capacity` in the Lean package, with theorem
   `shrincs_leaf_select_injective` ([RFC-0015](RFC-0015-lean-spec-architecture-and-proofs.md)).
2. `v0.1-M3`: the parameter record with `baseline()`, `Params.checked` and `signature_len`; the
   trait implementations of the profile that are data ([RFC-0003](RFC-0003-profile-dispatch.md));
   `leaf_count` and `leaf_select` in their final form; `sign_leaf` as a stand-in
   ([RFC-0013](RFC-0013-veinstate-and-safe-fallback.md#migration--rollout)).
3. `v0.1-M5`, in this order: generator, vectors and manifest; the Lean model passes them (SH-2);
   hash helpers; WOTS+C; FXMSS and `sign_leaf`, which replaces its stand-in; `derand.keygen` and
   the key checks of the profile; `derand.verify`; `derand.sign_stateless` and the cross-check;
   the facade, which is the body of `keygen_vein`, the stateless branch of `seal_vein` and the
   `.Shrincs` arm of `verify`; harness `kat` for `vectors/shrincs`; Wasm exports
   ([RFC-0018](RFC-0018-wasm-abi-and-build.md)).

Switching to official vectors (OQ-5), when the BIP publishes them:

1. A pin-change pull request moves the pin to the commit that contains them, updates the three
   hashes and the vendored reference, and adds the official files as a further directory under
   the manifest scheme of RFC-0017.
2. The generator is run against the new reference. If any committed generated vector changes, the
   pull request adds a new scheme marker instead of changing the baseline (REL-2,
   [RFC-0022](RFC-0022-versioning-licensing-and-release-policy.md#pin-changes)).
3. The harness gains an adapter from the official file format to the record members of RFC-0016.
   The library does not change.
4. Official vectors become the required set of `shrincs.vectors`. Generated vectors stay for what
   the official set does not cover (fallback boundaries, mutations, sparse trees).

A BIP revision without vectors follows steps 1 and 2.

## Testing Strategy

Test names extend [spec 07](../spec/07-testing-strategy.md#schemes). Tests that sign statelessly
or use more than 1,024 leaves carry the tag `slow`.

| Test | Input | Expected |
|---|---|---|
| `shrincs.vectors` | `baseline.ndjson` on pull requests, both files nightly, through `sanguine-harness kat` | Keys and signatures byte-equal on both paths; the reported path as expected; the draw log empty (stateful) or `(ShrincsOptRand, 16)`; verdicts equal the reference's (SH-14); rejected structures give the recorded variant; counts equal the manifest |
| `shrincs.leaf_select.bounds` | Unbalanced depths 1, 2, 31, 255 and balanced depths 1, 5, 8, 10, 12, 16, 20 at counters `leaf_count - 1` and `leaf_count`; balanced depth 32 at `2^32 - 1`, `2^32` and `2^64 - 1`; shape 2, depth 0 and balanced depth 33 | `.Some` below `leaf_count` and `.None` from it upward; `leaf_count` is `depth + 1` or `2^depth`, and 0 for the three invalid structures. Equality with the Lean `leafSelect` is established by replay at trace point `shrincs.leaf_select` |
| `shrincs.sizes` | Signatures at leaf depth 1, at leaf depth 255, and stateless | 548, 4,615 and 5,777 bytes; `Encoding.sizes<P>()` is `{48, 82, 0, 548, 5777, 48}` |
| `shrincs.signature_len.table` | The nine indicators of the size table; the reduced-height record with indicators 0, 5, 6 and 7 | The tabulated lengths; 628, 548, 5,777 and `.None` |
| `shrincs.params.checked` | The eight values of `baseline()`; the two reduced records; one call per violated clause of SH-4: a `Shake` stateless record, one with `n = 24`, `chain_bits` 0, `chain_bits` 5 with `chain_count` 32, `constant_sum` 481, `grind_range` 0 and 65,537, `balanced_max_depth` 0, `index_bits` 33, `balanced_max_depth` 7 with `tree_height` 6, and `chain_bits` 1 with `chain_count` 128 and `constant_sum` 64, whose longest stateful signature of 6,151 bytes exceeds the stateless one | `.Some` with the fields of `baseline()`; `.Some` twice; `.None` in each of the eleven other calls |
| `shrincs.verify.mutations` | A stateful and a stateless signature made in the test, each with the changes its path allows: one bit flipped in `R`, leaf index, grind counter, first and last chain value, first and last authentication node, FORS part, each hypertree layer; wrong message; wrong context; `pk_seed`, `sl_root` or `sf_root` changed | `false` in every case. The vector files hold the same changes to the reference's signatures with the reference's verdict; those run under `shrincs.vectors` |
| `shrincs.path_confusion` | Stateful signature with first byte set to 255; stateless with first byte 254 and 0; each truncated and extended by one byte; leaf index 8 at leaf depth 3 | `false`; lengths outside 548 to 5,777 give `SignatureLength` |
| `shrincs.verify.sparse_tree` | Sparse-tree cases with (leaf depth, index): (17, `0x010203`), (24, `0x010203`), (25, `0x01020304`), (32, `0xFFFFFFFF`), (33, `0xFFFFFFFF`), (255, `0xFFFFFFFF`) | `true`; with the last index bit flipped, `false` |
| `shrincs.verify.equivalence` | All `shrincs.verify` records plus public keys of 47 and 49 bytes, a 256-byte context and an empty signature | Reference false; sanguine reports `PublicKeyLength`, `ContextLength { got: 256 }`, `SignatureLength` |
| `shrincs.verify.no_trap` | `blood test --fuzz`: random byte strings of 0 to 6,000 bytes as signature, and mutated valid signatures, through `Signature.from_bytes` and `clot.verify` | No trap (SH-15) |
| `shrincs.stateless_engine_crosscheck` | One stateless signature of `baseline.ndjson` with its key, message, context and `opt_rand`, transcribed into the test file; seeded inputs | `sanguine.slhdsa.derand.sign` with `params.stateless` on `M'` returns `signature[1..]` of the vector (R-7), and for the seeded inputs `out[1..]` of `derand.sign_stateless` |
| `shrincs.import_consistency` | A valid secret key with one bit flipped in `sk_seed`, `pk_seed`, `sl_root`, `sf_root`, and with depth 3 changed to 4 | `SecretKeyInconsistent` |
| `shrincs.import_checks` | Lengths 81 and 83; shape 2; depth 0; balanced depth 21 | `SecretKeyLength`, `StructureShape { shape: 2 }`, `StructureDepth`, `StructureDepth { shape: 1, depth: 21 }` with no hashing performed |
| `shrincs.accepted_depth` | `Structure.balanced` with 20, 21, 32; `Structure.unbalanced` with 0, 255 | Accepted with capacity `2^20`; two `StructureDepth`; `StructureDepth { shape: 0, depth: 0 }`; accepted with capacity 256 |
| `shrincs.key_layout` | Every generated key; one seed under unbalanced depth 1 and under balanced depth 1 | `pk == sk[32..64] ‖ sk[66..82]`; `KeyId.raw == sk[66..82]`; the two keys of the shared seed agree in `pk_seed` and `sl_root` and differ in `sf_root` (SH-8) |
| `shrincs.grind.smallest` | Seeded digests and leaf positions | The returned counter passes `wotsc_map_digest`; every smaller counter fails (SH-12) |
| `shrincs.grind.exhausted` | A digest whose counter 0 is invalid, with the single-attempt record and with `baseline()` | `GrindExhausted`; the smallest valid counter, which is the reference's by SH-12 |
| `shrincs.determinism` | One key, message and context: two fresh stores positioned at the same counter; two stateless signatures with equal and with different `opt_rand` | Identical bytes; identical bytes; different `R` (SH-11) |
| `shrincs.stateful.reduced` | In-namespace test: the reduced-height record, unbalanced depth 6 and balanced depth 6, every counter | The output of `sign_leaf` has length `signature_len` and verifies with `derand.verify` under the same record |
| `shrincs.adrs.types` | The address type constants | 16, 17, 18, 21, 22; disjoint from 0 to 6 |
| `shrincs.kernel.zero_alloc` | In-namespace test: the chain and node functions below the cores, with a prepared workspace, under `@budget(max_heap_allocs: 0)` | Pass (MEM-1); the root of an unbalanced depth-255 tree is computed with the explicit stack (ST-1) |
| `shrincs.scratch.wiped` | As `mlkem.workspace.wiped` of [RFC-0009](RFC-0009-ml-kem.md#testing-strategy), for the cores of key generation and verification and for `sign_leaf`, on the reduced-height record | Every element of every workspace field is zero |

`shrincs.vectors`, `shrincs.verify.sparse_tree` and `shrincs.verify.equivalence` read the vector
files and run in the conformance harness: the sparse-tree and the equivalence cases are records of
`baseline.ndjson`, and `sanguine-harness kat vectors/shrincs` compares their verdicts. The names of the
four refusals are checked by the harness test `harness.check.shrincs_refusals`. Every other test runs under `blood test` in the library
package, which has no file capability
([RFC-0002](RFC-0002-workspace-layout-and-zero-unsafe-policy.md#capability-sets)): it builds its
inputs or holds a transcribed record.

Differential and structural checks: trace replay and fuzzing at the eight `shrincs.*` engine
points and at the `slh.*` points with the SHRINCS record; `wasm.parity.kat` and
`wasm.parity.traces` through `sg_keygen_vein`, `sg_seal_vein` and `sg_verify`; the `visibility`
gate with the three lists named under Function map (self-tests `gate.visibility.kernels`,
`gate.visibility.bridge_block` and `gate.visibility.co_location` of
[RFC-0021](RFC-0021-ci-gates-and-change-isolation.md)); the negative fixtures of
[RFC-0013](RFC-0013-veinstate-and-safe-fallback.md#testing-strategy).

## Open Questions

- OQ-5, when sanguine switches from generated SHRINCS vectors to official ones. Owner: AbdelStark.
  Resolution: when BIP-363 publishes vectors, by the procedure under Migration / Rollout; until
  then every SHRINCS vector is generated from the pinned reference.

## References

- `PRD.md` section 2 (scope), section 5 (M5), section 6 (moving target, run time of hash-based
  schemes).
- BIP-363 draft 0.2.0, repository `SHRINCS/bips`, branch `shrincs-bip`, commit
  `19e39029f73ff8a1b096ec67798d8d9675955406`: sections "Relation to SLH-DSA", "Performance",
  "Security", "Parameters", "Derived Constants", "ADRS", "Hash and Pseudorandom Functions",
  "WOTS+C", "FXMSS", "SLH-DSA", "SHRINCS Keys", "On Managing State", "Maximum Message Length",
  "`shrincs_keygen(...)`", "`shrincs_sign(...)`", "`shrincs_verify(...)`", "On Signing
  Fallibility", "Usage Risks", "Reference Implementation"; reference `bip-0363/impl/shrincs.py`.
- FIPS 205, Stateless Hash-Based Digital Signature Standard, 2024-08-13: Algorithms 4 to 20, 22
  and 24; section 11.2.1 (SHA2 functions for category 1).
- [spec 02](../spec/02-public-api.md#conformance-surface-tier-b),
  [spec 03](../spec/03-data-model.md#shrincs-encodings),
  [spec 04](../spec/04-error-model.md#sanguinefault--negligible-probability-event),
  [spec 06](../spec/06-security.md#one-time-material), [spec 07](../spec/07-testing-strategy.md#schemes),
  [spec 08](../spec/08-performance-budget.md#cost-model-for-hash-based-schemes).
- [RFC-0002](RFC-0002-workspace-layout-and-zero-unsafe-policy.md),
  [RFC-0003](RFC-0003-profile-dispatch.md), [RFC-0004](RFC-0004-wholeblood-and-dialysis.md),
  [RFC-0005](RFC-0005-marrow-entropy-service.md), [RFC-0009](RFC-0009-ml-kem.md),
  [RFC-0011](RFC-0011-slh-dsa.md),
  [RFC-0013](RFC-0013-veinstate-and-safe-fallback.md),
  [RFC-0014](RFC-0014-shrincsplus-profile-slot-and-checker.md),
  [RFC-0015](RFC-0015-lean-spec-architecture-and-proofs.md),
  [RFC-0016](RFC-0016-traces-and-differential-conformance.md),
  [RFC-0017](RFC-0017-kat-harness-and-vector-provenance.md), [RFC-0018](RFC-0018-wasm-abi-and-build.md),
  [RFC-0021](RFC-0021-ci-gates-and-change-isolation.md),
  [RFC-0022](RFC-0022-versioning-licensing-and-release-policy.md).
