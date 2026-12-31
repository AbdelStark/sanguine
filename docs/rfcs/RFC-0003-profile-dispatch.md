# RFC-0003: Profile Dispatch

- Status: Accepted
- Authors: AbdelStark
- Created: 2026-12-30
- Target milestone: v0.1-M3 Effects, linearity, state safety

## Summary

A profile is one parameter set of one scheme, named at the type level by
`sanguine.pulse.Profile<A, R, S>`: an ABO tier, an Rh marker and a scheme marker. Twenty profiles
exist. Six traits with static functions state what a profile can do, and every facade entry point
is a generic function bounded by those traits. A call that mixes profiles, or applies an operation
to a profile that lacks it, does not compile. This RFC fixes the markers, the profile table with
identifiers and sizes, the traits, the bounds of every entry point, the typed value wrappers, and
the diagnostic codes that tests assert.

## Motivation

- PRD section 3, FR4 requires `marrow.keygen`, `pulse.transfuse`, `pulse.absorb`, `clot.seal` and
  `clot.verify` to dispatch on (ABO, Rh, Scheme), and PRD section 5, M3 requires that mismatched
  profile calls fail compilation.
- Blood 0.0.27 has no multiple dispatch, overloading, type aliases, associated types or trait
  objects ([RFC-0001](RFC-0001-toolchain-and-language-mapping.md#prd-assumptions-that-do-not-hold),
  A3 to A6). Static dispatch over a phantom type with trait bounds is what remains, and it gives
  the compile-time rejection the PRD asks for.
- SHRINCS has a different capability row and a different key generation from every other scheme.
  The dispatch design is what keeps a SHRINCS key out of `clot.seal`.
- The Wasm ABI, trace records and benchmark documents need a run-time name for a profile.

## Goals

- G1. Exactly 20 profiles; no other triple is usable.
- G2. Every invalid combination is a compile error with a known diagnostic code.
- G3. One set of typed values for all schemes.
- G4. One exact capability row per entry point (PRD section 3, FR1).
- G5. Stable numeric identifiers and exact sizes, available at compile time and at run time.
- G6. Adding a profile touches impl blocks and tables, not entry points.

## Non-Goals

- The algorithms behind the traits: [RFC-0009](RFC-0009-ml-kem.md) to
  [RFC-0012](RFC-0012-shrincs-baseline.md).
- The state service and the fallback rule: [RFC-0013](RFC-0013-veinstate-and-safe-fallback.md).
- Hybrid combiners. The marker `RhPos` is reserved and not defined.
- Pre-hash signature variants and a run-time registry of profiles.
- A library function that returns a profile's name. The name strings of
  [spec 03](../spec/03-data-model.md#profile-identifiers) are written by the harness and tools.

## Proposed Design

### Decisions

| # | Decision |
|---|---|
| 1 | A profile is the type `Profile<A, R, S>`; it has no values and no run-time cost. |
| 2 | Twenty triples are valid, all with `RhNeg`. The SHRINCS family exists only at `TypeO`. |
| 3 | `ProfileId` is a struct with a public `code: u32`; codes are fixed below and never reused. |
| 4 | Sizes are a record returned by a static trait function; unused fields are 0. |
| 5 | Six traits: `Encoding` for all profiles, `Scheme` for key generation by `marrow.keygen`, and four capability traits that return parameter records. |
| 6 | `seal` is three functions, one per capability row. |
| 7 | Typed values are built only inside their own namespace (PD-5). Key generation uses the bridge function `mint`. |
| 8 | Static trait functions are called with the trait named, everywhere in the library. |
| 9 | The draw schedule of `marrow.keygen` is a function of `Encoding.id<P>()` and `Encoding.sizes<P>().seed` ([RFC-0005](RFC-0005-marrow-entropy-service.md)); no trait function carries it. |

### Markers and the profile tag

```blood
namespace sanguine.pulse

@derive(Copy) pub struct TypeO {}      // ABO tier: NIST categories 1 and 2
@derive(Copy) pub struct TypeA {}      // NIST category 3
@derive(Copy) pub struct TypeAB {}     // NIST category 5
@derive(Copy) pub struct RhNeg {}      // pure post-quantum; RhPos is reserved and not defined

@derive(Copy) pub struct MlKem {}
@derive(Copy) pub struct MlDsa {}
@derive(Copy) pub struct SlhSha2S {}
@derive(Copy) pub struct SlhSha2F {}
@derive(Copy) pub struct SlhShakeS {}
@derive(Copy) pub struct SlhShakeF {}
@derive(Copy) pub struct Shrincs {}
@derive(Copy) pub struct ShrincsPlusRef {}   // experimental

@derive(Copy) pub struct Profile<A, R, S> {}
```

ABO is a tier, not a NIST category. ML-DSA-44 is category 2 and belongs to `TypeO` with the
category 1 sets, which keeps the mapping total (DEV-12 in
[spec 00](../spec/00-overview.md#reconciliation-with-the-prd)).

### Profiles

All sizes are bytes and are exact. `S` is the scheme marker; `R` is `RhNeg` in every row. "Cat."
is the NIST security category.

| Code | Profile | `A` | `S` | Cat. | `public_key` | `secret_key` | `ciphertext` | `signature_min` | `signature_max` | `seed` |
|---|---|---|---|---|---|---|---|---|---|---|
| `0x0101` | ML-KEM-512 | `TypeO` | `MlKem` | 1 | 800 | 1632 | 768 | 0 | 0 | 64 |
| `0x0102` | ML-KEM-768 | `TypeA` | `MlKem` | 3 | 1184 | 2400 | 1088 | 0 | 0 | 64 |
| `0x0103` | ML-KEM-1024 | `TypeAB` | `MlKem` | 5 | 1568 | 3168 | 1568 | 0 | 0 | 64 |
| `0x0201` | ML-DSA-44 | `TypeO` | `MlDsa` | 2 | 1312 | 2560 | 0 | 2420 | 2420 | 32 |
| `0x0202` | ML-DSA-65 | `TypeA` | `MlDsa` | 3 | 1952 | 4032 | 0 | 3309 | 3309 | 32 |
| `0x0203` | ML-DSA-87 | `TypeAB` | `MlDsa` | 5 | 2592 | 4896 | 0 | 4627 | 4627 | 32 |
| `0x0301` | SLH-DSA-SHA2-128s | `TypeO` | `SlhSha2S` | 1 | 32 | 64 | 0 | 7856 | 7856 | 48 |
| `0x0302` | SLH-DSA-SHAKE-128s | `TypeO` | `SlhShakeS` | 1 | 32 | 64 | 0 | 7856 | 7856 | 48 |
| `0x0303` | SLH-DSA-SHA2-128f | `TypeO` | `SlhSha2F` | 1 | 32 | 64 | 0 | 17088 | 17088 | 48 |
| `0x0304` | SLH-DSA-SHAKE-128f | `TypeO` | `SlhShakeF` | 1 | 32 | 64 | 0 | 17088 | 17088 | 48 |
| `0x0305` | SLH-DSA-SHA2-192s | `TypeA` | `SlhSha2S` | 3 | 48 | 96 | 0 | 16224 | 16224 | 72 |
| `0x0306` | SLH-DSA-SHAKE-192s | `TypeA` | `SlhShakeS` | 3 | 48 | 96 | 0 | 16224 | 16224 | 72 |
| `0x0307` | SLH-DSA-SHA2-192f | `TypeA` | `SlhSha2F` | 3 | 48 | 96 | 0 | 35664 | 35664 | 72 |
| `0x0308` | SLH-DSA-SHAKE-192f | `TypeA` | `SlhShakeF` | 3 | 48 | 96 | 0 | 35664 | 35664 | 72 |
| `0x0309` | SLH-DSA-SHA2-256s | `TypeAB` | `SlhSha2S` | 5 | 64 | 128 | 0 | 29792 | 29792 | 96 |
| `0x030A` | SLH-DSA-SHAKE-256s | `TypeAB` | `SlhShakeS` | 5 | 64 | 128 | 0 | 29792 | 29792 | 96 |
| `0x030B` | SLH-DSA-SHA2-256f | `TypeAB` | `SlhSha2F` | 5 | 64 | 128 | 0 | 49856 | 49856 | 96 |
| `0x030C` | SLH-DSA-SHAKE-256f | `TypeAB` | `SlhShakeF` | 5 | 64 | 128 | 0 | 49856 | 49856 | 96 |
| `0x0401` | SHRINCS (BIP-363 draft 0.2.0) | `TypeO` | `Shrincs` | 1 | 48 | 82 | 0 | 548 | 5777 | 48 |
| `0x04F1` | ShrincsPlusRef (experimental) | `TypeO` | `ShrincsPlusRef` | none claimed | 48 | 82 | 0 | 548 | 5025 | 48 |

Notes on the table:

- `seed` is the number of bytes key generation draws, concatenated in schedule order: `d ‖ z` for
  ML-KEM, `ξ` for ML-DSA, `SK.seed ‖ SK.prf ‖ PK.seed` for SLH-DSA (three values of `n` bytes),
  and `sk_seed ‖ sk_prf ‖ pk_seed` for the SHRINCS family.
- SHRINCS signatures vary in length: 548 to 4615 bytes on the stateful path, 5777 on the
  stateless path (5025 for the experimental profile). Only the lengths defined in
  [spec 03](../spec/03-data-model.md#shrincs-encodings) are valid inside the range.
- The PRD's "up to 4,619 B" matches an earlier draft; the pinned draft gives 4615 (DEV-4).
- ShrincsPlusRef pairs the SHRINCS stateful component with the shrincspl.us contract's reference
  stateless parameter set. It targets the contract's 127-bit level and claims no NIST category
  ([RFC-0014](RFC-0014-shrincsplus-profile-slot-and-checker.md)).

### Profile identifiers

```blood
@derive(Copy, Eq, Show) pub struct ProfileId { pub code: u32 }

pub fn ProfileId.from_code(code: u32) -> Option<ProfileId> {
    let known = (code >= 0x0101u32 && code <= 0x0103u32)
        || (code >= 0x0201u32 && code <= 0x0203u32)
        || (code >= 0x0301u32 && code <= 0x030cu32)
        || code == 0x0401u32
        || code == 0x04f1u32
    if known { .Some(ProfileId { code }) } else { .None }
}
```

The high byte is the scheme family (1 ML-KEM, 2 ML-DSA, 3 SLH-DSA, 4 SHRINCS family). Codes
`0x04F0` to `0x04FF` are reserved for experimental SHRINCS-family profiles. An enum was not
possible: explicit discriminants are a syntax error under the pin. The field is public so that the
value is plain data for ABI and report code. A literal with an undefined code names nothing; code
that receives a number from outside calls `from_code` and treats `.None` as an error.

### Sizes

```blood
@derive(Copy, Eq, Show) pub struct Sizes {
    pub public_key: u64,
    pub secret_key: u64,
    pub ciphertext: u64,        // 0 for signature profiles
    pub signature_min: u64,     // 0 for key-encapsulation profiles
    pub signature_max: u64,     // equals signature_min for fixed-size signatures
    pub seed: u64,              // bytes drawn by key generation
}

pub const SHARED_SECRET_BYTES: u64 = 32
```

### Traits

```blood
namespace sanguine.pulse

pub trait Encoding {                       // all 20 profiles
    fn id() -> ProfileId;
    fn sizes() -> Sizes;
    fn check_public(bytes: [u8]) -> Option<sanguine.assay.Rejection>;
    fn check_secret(bytes: [u8]) -> Option<sanguine.assay.Rejection>;
}
pub trait Scheme {                         // ML-KEM, ML-DSA, SLH-DSA: 18 profiles
    fn derive(seed: [u8], mut secret: [u8], mut public: [u8]) fails { sanguine.Fault };
}
pub trait KemProfile {                     // ML-KEM: 3 profiles
    fn kem() -> sanguine.mlkem.Params;
}

namespace sanguine.clot

@derive(Copy) pub enum SigEngine {
    MlDsa { params: sanguine.mldsa.Params },
    SlhDsa { params: sanguine.slhdsa.Params },
}
@derive(Copy) pub enum Verifier {
    MlDsa { params: sanguine.mldsa.Params },
    SlhDsa { params: sanguine.slhdsa.Params },
    Shrincs { params: sanguine.shrincs.Params },
}

pub trait SigProfile    { fn sig() -> SigEngine; }                 // ML-DSA, SLH-DSA: 15 profiles
pub trait VeinProfile   { fn vein() -> sanguine.shrincs.Params; }  // SHRINCS family: 2 profiles
pub trait VerifyProfile { fn verifier() -> Verifier; }             // 17 signature profiles
```

The split between `Encoding` and `Scheme` exists for one reason: a SHRINCS key must be importable
and verifiable (`Encoding`, `VerifyProfile`) without being accepted by `marrow.keygen` (`Scheme`).
The derive on the two enums requires the `mldsa`, `slhdsa` and `shrincs` parameter records to
derive `Copy`. The enums derive nothing else because `sanguine.shrincs.Params` derives only `Copy`
([RFC-0012](RFC-0012-shrincs-baseline.md)); the probe compiled them with `Copy`, `Eq` and `Show`
over stand-in records.

| Scheme family | `Encoding` | `Scheme` | `KemProfile` | `SigProfile` | `VeinProfile` | `VerifyProfile` |
|---|---|---|---|---|---|---|
| ML-KEM (3) | yes | yes | yes | no | no | no |
| ML-DSA (3) | yes | yes | no | yes | no | yes |
| SLH-DSA (12) | yes | yes | no | yes | no | yes |
| SHRINCS, ShrincsPlusRef (2) | yes | no | no | no | yes | yes |
| Implementations | 20 | 18 | 3 | 15 | 2 | 17 |

| Function | Contract |
|---|---|
| `id`, `sizes`, `kem`, `sig`, `vein`, `verifier` | Constants. Equal to the profile table and to the parameter records in [spec 03](../spec/03-data-model.md#parameter-records). |
| `check_public(bytes)` | Total; no capability; no failure. Returns `.None` if and only if `bytes` is a well-formed public key of the profile: exact length, then the scheme's own checks. Reports the first failed check. |
| `check_secret(bytes)` | The same for secret keys. The payload of a returned `Rejection` carries no secret-derived value (AS-4). |
| `derive(seed, mut secret, mut public)` | Precondition: the three lengths equal `sizes().seed`, `sizes().secret_key` and `sizes().public_key`. The only caller is `marrow.keygen`; a violation is a library defect and traps. Postcondition: both buffers hold the standard's encodings of the key pair determined by `seed`. Fails only with `Fault.LoopBound`; both buffers are zero on failure (LN-4). |

`check_public` and `check_secret` have a default body in the trait: the length check, with the size
from `sizes`. A profile with further checks writes its own body, which checks the length first.

Implementations of the three `pulse` traits live in `pkg/sanguine/pulse/`; those of the three
`clot` traits live in `pkg/sanguine/clot/` and name the type in full:

```blood
impl Encoding for Profile<TypeA, RhNeg, MlKem> {
    fn id() -> ProfileId { ProfileId { code: 0x0102u32 } }
    fn sizes() -> Sizes {
        Sizes { public_key: 1184, secret_key: 2400, ciphertext: 1088, signature_min: 0, signature_max: 0, seed: 64 }
    }
    fn check_public(bytes: [u8]) -> Option<sanguine.assay.Rejection> {
        if bytes.len() != 1184 { return .Some(.PublicKeyLength { got: bytes.len(), want: 1184 }) }
        .None    // RFC-0009 adds the modulus check of FIPS 203 section 7.2
    }
    fn check_secret(bytes: [u8]) -> Option<sanguine.assay.Rejection> {
        if bytes.len() != 2400 { return .Some(.SecretKeyLength { got: bytes.len(), want: 2400 }) }
        .None    // RFC-0009 adds the hash check of FIPS 203 section 7.3
    }
}

impl VerifyProfile for sanguine.pulse.Profile<sanguine.pulse.TypeA, sanguine.pulse.RhNeg, sanguine.pulse.MlDsa> {
    fn verifier() -> Verifier { .MlDsa { params: sanguine.mldsa.ml_dsa_65() } }
}
```

`sanguine.mldsa.ml_dsa_65` is the constructor declared in [RFC-0010](RFC-0010-ml-dsa.md). The
parameter records have private fields, so a record literal in this position is rejected with
`privacy_violation`; the constructor form compiled.

| Id | Invariant |
|---|---|
| PD-1 | In the non-test code of this repository exactly 20 instantiations of `Profile<A, R, S>` implement `Encoding`, and no other type implements any of the six traits. |
| PD-2 | The implementation matrix is exactly the table above. |
| PD-3 | `Encoding.id<P>().code` is unique per profile and equals the profile table. `ProfileId.from_code` returns `.Some` for exactly those 20 codes. A code is never reassigned. |
| PD-4 | `Encoding.sizes<P>()` equals the profile table. A typed value of profile `P` holds exactly `public_key`, `secret_key` or `ciphertext` bytes, or a signature length in `[signature_min, signature_max]`. |
| PD-5 | A typed value is constructed only by code in its own namespace: by a checked `from_bytes` constructor, by a facade operation, or by `mint`. No public function builds a typed value from unchecked bytes. |
| PD-6 | Every argument and result of one facade call carries the same `P`. |

A package outside this repository can implement these traits for a type of its own. It can then run
an engine with another valid parameter record, which the conformance surface permits already and
[spec 06](../spec/06-security.md#not-claimed) excludes from every claim. It cannot implement them
for an instantiation of `Profile`, defined here or not: Blood 0.0.27 reports `orphan_impl`, which
the fixture `foreign_profile_impl` pins. The first half has no fixture, because it compiles.

### Entry points and bounds

The capability rows are those of [spec 02](../spec/02-public-api.md#capability-rows); the
signature gate compares both with `blood map --sig`.

| Entry point | Bounds on `P` | `needs` | `fails` | Profiles |
|---|---|---|---|---|
| `marrow.keygen<P>()` | `pulse.Encoding + pulse.Scheme` | `Marrow` | `marrow.Error`, `sanguine.Fault` | 18 |
| `marrow.keygen_vein<P>(structure)` | `pulse.Encoding + clot.VeinProfile` | `Marrow`, `VeinState` | `marrow.Error` | 2 |
| `pulse.transfuse(ek)` | `Encoding + KemProfile` | `Marrow` | `marrow.Error`, `sanguine.Fault` | 3 |
| `pulse.absorb(dk, ct)` | `Encoding + KemProfile` | none | `sanguine.Fault` | 3 |
| `clot.seal(sk, message, ctx)` | `pulse.Encoding + SigProfile` | `Marrow` | `marrow.Error`, `sanguine.Fault` | 15 |
| `clot.seal_deterministic(sk, message, ctx)` | `pulse.Encoding + SigProfile` | none | `sanguine.Fault` | 15 |
| `clot.seal_vein(sk, message, ctx)` | `pulse.Encoding + VeinProfile` | `Marrow`, `VeinState` | `marrow.Error`, `sanguine.Fault` | 2 |
| `clot.verify(vk, message, ctx, sig)` | `pulse.Encoding + VerifyProfile` | none | none | 17 |
| `PublicKey.from_bytes`, `SecretKey.from_bytes` | `Encoding` | `Assay` | `assay.Rejected` | 20 |
| `Ciphertext.from_bytes` | `Encoding + KemProfile` | `Assay` | `assay.Rejected` | 3 |
| `Signature.from_bytes` | `pulse.Encoding + VerifyProfile` | `Assay` | `assay.Rejected` | 17 |

Inside an entry point the capability trait selects the engine by a `match` on plain data:

```blood
pub fn verify<P: sanguine.pulse.Encoding + VerifyProfile>(vk: sanguine.pulse.PublicKey<P>, message: [u8], ctx: Context, sig: Signature<P>) -> bool {
    match VerifyProfile.verifier<P>() {
        .MlDsa { params } => sanguine.mldsa.derand.verify(params, vk.as_bytes(), bind_message(ctx, message), sig.bytes),
        .SlhDsa { params } => sanguine.slhdsa.derand.verify(params, bind_message(ctx, message), sig.bytes, vk.as_bytes()),
        .Shrincs { params } => sanguine.shrincs.derand.verify(params, vk.as_bytes(), message, ctx.as_bytes(), sig.bytes),
    }
}
```

The shape of this function compiled against stand-in engines. The three calls are written with
the names and the argument order that [RFC-0010](RFC-0010-ml-dsa.md),
[RFC-0011](RFC-0011-slh-dsa.md) and [RFC-0012](RFC-0012-shrincs-baseline.md) fix, and
`bind_message` is the private helper of `sanguine.clot` declared in
[RFC-0010](RFC-0010-ml-dsa.md#facade). The calls in this form were not compiled, because the
engines arrive in later milestones.

### Why `seal` is three functions

The PRD names one `clot.seal`. Three facts prevent it. Blood rejects two functions of one name
(`duplicate_definition`). A generic function has one `needs` row. The schemes need different
rows: hedged ML-DSA and SLH-DSA draw randomness, their deterministic variants draw nothing, and
SHRINCS needs a state service as well. PRD FR1 (exact rows) therefore takes precedence over the
single name:

| Function | Row | Accepts | Result |
|---|---|---|---|
| `clot.seal` | `needs { Marrow }` | `SigProfile`: ML-DSA, SLH-DSA | `Signature<P>` |
| `clot.seal_deterministic` | none | `SigProfile` | `Signature<P>` |
| `clot.seal_vein` | `needs { Marrow, VeinState }` | `VeinProfile`: SHRINCS family | `Sealed<P>`, which reports the path taken |

SHRINCS profiles implement `VeinProfile` and `VerifyProfile` and not `SigProfile`. A SHRINCS key
passed to `clot.seal` is a compile error, so the state-governed entry point is the only public way
to sign with one. A single `seal` with the union row was rejected because every ML-DSA signer
would then have to provide a `VeinState` layer it never uses.

### Typed values

```blood
namespace sanguine.pulse

pub struct PublicKey<P>        { priv bytes: Vec<u8> }
pub linear struct SecretKey<P> { priv cell: sanguine.dialysis.WholeBlood }
pub struct Ciphertext<P>       { priv bytes: Vec<u8> }
pub linear struct SharedSecret { priv cell: sanguine.dialysis.WholeBlood }

pub fn SecretKey.from_bytes<P: Encoding>(bytes: [u8]) -> SecretKey<P>
    needs { sanguine.assay.Assay } fails { sanguine.assay.Rejected } {
    if Encoding.check_secret<P>(bytes) is .Some(why) { fail sanguine.assay.Assay.reject(why) }
    let cell = sanguine.dialysis.WholeBlood.zeroed(bytes.len())
    cell.fill { mut b => for i in 0..b.len() { b[i] = bytes[i] } }
    SecretKey { cell: move cell }
}
pub fn SecretKey.expose<P>(sk: SecretKey<P>) -> [u8] from { sk } { sk.cell.expose() }
pub fn SecretKey.retire<P>(move sk: SecretKey<P>) {
    let SecretKey { cell } = move sk
    sanguine.dialysis.scrub(move cell)
}
```

`clot.Signature<P>` has the same shape as `PublicKey<P>`. The full list of constructors and
accessors is in [spec 02](../spec/02-public-api.md#typed-values). The two secret types wrap
`dialysis.WholeBlood`, so their bytes are owned by a linear value throughout and are wiped by the
one sink that the dialysis tests observe ([RFC-0004](RFC-0004-wholeblood-and-dialysis.md)).

`marrow.keygen` lives in another namespace and must still produce typed keys. It does so through a
bridge block (BR-2 in [RFC-0002](RFC-0002-workspace-layout-and-zero-unsafe-policy.md#visibility-and-bridge-blocks)):

```blood
// pkg/sanguine/marrow/keygen.blood
namespace sanguine.pulse

priv fn mint<P>(move cell: sanguine.dialysis.WholeBlood, move bytes: Vec<u8>) -> (SecretKey<P>, PublicKey<P>) {
    (SecretKey { cell: move cell }, PublicKey { bytes: move bytes })
}

namespace sanguine.marrow

pub fn keygen<P: sanguine.pulse.Encoding + sanguine.pulse.Scheme>()
    -> (sanguine.pulse.SecretKey<P>, sanguine.pulse.PublicKey<P>)
    needs { Marrow } fails { Error, sanguine.Fault } {
    let sizes = sanguine.pulse.Encoding.sizes<P>()
    let seed = draw_keygen_seed(sanguine.pulse.Encoding.id<P>(), sizes.seed)?   // RFC-0005, DP-2
    defer { sanguine.dialysis.scrub(move seed) }
    let secret = sanguine.dialysis.WholeBlood.zeroed(sizes.secret_key)
    errdefer { sanguine.dialysis.scrub(move secret) }
    let public: Vec<u8> = Vec.filled<u8>(sizes.public_key, 0u8)
    sanguine.pulse.Scheme.derive<P>(seed.expose(), mut secret.expose_mut(), mut public)?
    sanguine.pulse.mint<P>(move secret, move public)
}
```

`priv` makes an item visible in the declaring file and in every block of the declaring namespace
(A8 of [RFC-0001](RFC-0001-toolchain-and-language-mapping.md#prd-assumptions-that-do-not-hold)).
The block of `sanguine.pulse` in this file can therefore fill the private fields of the two
structs, and `keygen`, which stands in the same file, can call `mint`. `keygen_vein` is declared
in this file for the same reason (BR-3). A call from another package is `unbound_name`, and a
struct literal written outside the namespace is `privacy_violation`, so PD-5 holds against every
consumer of the library. Inside the library it holds by BR-1 and BR-2: no other file opens
`sanguine.pulse`, and code of another namespace in another file cannot name `mint`.

### Call sites

- The profile is written as an explicit type argument when no argument carries it:
  `keygen<P>()`, `from_bytes<P>(bytes)`. Elsewhere it is inferred from the typed values.
- There are no aliases. A consumer writes the full type once at a root and keeps the rest of its
  code generic in `P`.
- A static trait function is called with the trait named. With more than one bound, `P.sizes()`
  is rejected with `type_argument`; the library uses the qualified form everywhere.
- A secret is given its cleanup before the next operation that can fail, or the compiler rejects
  the function with `linear_not_consumed`.
- Run-time selection, needed by the Wasm ABI and the harness, is a `match` on the code with one
  monomorphic call per arm.

```blood
fn kem_roundtrip() -> bool needs { sanguine.marrow.Marrow } fails { sanguine.marrow.Error, sanguine.Fault } {
    let (dk, ek) = sanguine.marrow.keygen<sanguine.pulse.Profile<sanguine.pulse.TypeA, sanguine.pulse.RhNeg, sanguine.pulse.MlKem>>()?
    defer { sanguine.pulse.SecretKey.retire(move dk) }
    let (ct, sent) = sanguine.pulse.transfuse(ek)?          // P is inferred from ek
    defer { sanguine.pulse.SharedSecret.retire(move sent) }
    let received = sanguine.pulse.absorb(dk, ct)?           // dk and ct must carry the same P
    defer { sanguine.pulse.SharedSecret.retire(move received) }
    sanguine.dialysis.ct_eq(sanguine.pulse.SharedSecret.expose(sent), sanguine.pulse.SharedSecret.expose(received)) == 1u8
}

pub fn sizes_of(id: ProfileId) -> Option<Sizes> {
    match id.code {
        0x0101u32 => .Some(Encoding.sizes<Profile<TypeO, RhNeg, MlKem>>()),
        0x0102u32 => .Some(Encoding.sizes<Profile<TypeA, RhNeg, MlKem>>()),
        _ => .None,     // the real function has one arm per profile
    }
}
```

### Compile-time guarantees

Each row is a fixture under `tests/negative/`
([RFC-0002](RFC-0002-workspace-layout-and-zero-unsafe-policy.md#negative-compile-fixtures)). All
were run against Blood 0.0.27, and each produced one diagnostic with the listed code.

| Guarantee | Fixture | Diagnostic |
|---|---|---|
| A key and a ciphertext of different profiles cannot meet | `profile_mix_key_ciphertext` | `type_mismatch` |
| A signature of one profile cannot be verified under a key of another | `verify_signature_of_other_profile` | `type_mismatch` |
| A KEM operation is not available on a signature profile | `kem_on_signature_profile` | `trait_impl` |
| Verification is not available on a KEM profile | `verify_on_kem_profile` | `trait_impl` |
| `clot.seal` does not accept a SHRINCS key | `seal_on_shrincs_profile` | `trait_impl` |
| `marrow.keygen` does not accept a SHRINCS profile | `keygen_on_shrincs_profile` | `trait_impl` |
| A triple outside the table has no operations | `undefined_profile_triple` | `trait_impl` |
| `RhPos` does not exist | `rhpos_reserved` | `unbound_name` |
| A profile must be named where it cannot be inferred | `keygen_without_profile_argument` | `type_argument` |
| A typed value cannot be written as a literal | `forge_public_key_literal`, `forge_secret_key_literal` | `privacy_violation` |
| `mint` cannot be called from outside | `mint_outside_bridge` | `unbound_name` |
| Another package cannot add an operation to a profile of the library | `foreign_profile_impl` | `orphan_impl` |
| A static call without the trait name under two bounds | `bare_static_call_two_bounds` | `type_argument` |

### Stability and one-time material

Markers, `Profile`, `ProfileId`, `Sizes`, the six traits and the typed values are tier A
([RFC-0022](RFC-0022-versioning-licensing-and-release-policy.md#stability-tiers)). The parameter
records returned by `kem`, `sig`, `vein` and `verifier` are tier B types with private fields: a
consumer can pass one on and cannot build an invalid one or alter one. Experimental profiles are
outside all tiers.

No profile trait exposes a signing function. Rule OT-1
([spec 06](../spec/06-security.md#one-time-material)) makes every engine function that emits
one-time or few-time material at a caller-chosen position private; `VeinProfile` yields a
parameter record only, and the stateful SHRINCS kernel is reached solely by `clot.seal_vein`
through its bridge block. Dispatch therefore cannot be used to obtain a raw-counter signature.

### Failure modes

| Condition | Where | System response |
|---|---|---|
| Wrong or mixed profile, missing capability | Compile time | Diagnostic from the table above; nothing is built |
| Bytes of the wrong length or failing a scheme check | `from_bytes` | `fail Assay.reject(why)`: `assay.Rejected` with the class, and the detail under `Assay.Audit` |
| Unknown numeric code from a host | `ProfileId.from_code` | `.None`; the Wasm ABI returns status -66 ([spec 04](../spec/04-error-model.md#wasm-status-codes)) |
| Loop bound exceeded during `derive` | `marrow.keygen` | `Fault.LoopBound`; seed and partial key are scrubbed by the registered cleanups |

## Alternatives Considered

### Run-time dispatch on a profile value

One `keygen(profile)` taking an enum and branching inside. Considered because call sites are
short and the Wasm ABI needs run-time selection anyway. Rejected: a 768 key meeting a 512
ciphertext becomes a run-time error, contrary to FR4, and every function would carry the union of
all capability rows, contrary to FR1. Run-time selection is kept at the edge, as a `match` that
calls the typed functions.

### One namespace of concrete functions per parameter set

`mlkem768.keygen()`, `mldsa65.sign()` and so on. Considered because it needs no generics and
mirrors common libraries. Rejected: twenty copies of the facade and of its tests, no way to write
code generic over profiles, and it abandons the dispatch model PRD FR4 names.

### One trait with every operation

Every profile implements `keygen`, `encaps`, `sign` and `verify`, and unsupported operations fail
at run time. Considered because it is the smallest trait set. Rejected: `transfuse` on an ML-DSA
key would compile.

### `Scheme` carrying identity, sizes and checks

The first design had one base trait implemented by the 18 FIPS profiles. Rejected: SHRINCS keys
could then not use `PublicKey.from_bytes` or `clot.verify` without also being accepted by
`marrow.keygen`. Splitting `Encoding` from `Scheme` removes the conflict.

### Associated types, constants or aliases

A trait with `type Secret` and `const PK_LEN`, plus `type MlKem768 = Profile<...>`. Considered
because it is the idiomatic shape in other languages. Rejected: none of the three compiles under
the pin (`syntax_error`, `unsupported_type`). Static functions returning records give the same
information.

### Engine functions stored in a record

A trait function returning a record of function values, to avoid the `match` on `SigEngine`.
Considered because it removes one branch per call. Rejected: function values with `needs` and
`fails` rows inside records are unverified under the pin, and they would hide capability rows from
`blood map --sig`. A `match` on plain data is visible to every gate.

## Drawbacks

- Call sites are long: a profile type is about 100 characters when fully qualified.
- Three sealing functions where the PRD names one.
- A new profile needs up to four impl blocks and rows in two documents.
- Each signing or verifying call executes one `match` on an engine enum.
- Diagnostics print the full profile types and are hard to read.

## Migration / Rollout

1. `v0.1-M3 Effects, linearity, state safety` delivers everything that is type-level or data:
   the markers, `ProfileId`, `Sizes`, the six traits, the engine parameter records with their
   constructors, the typed values with their `from_bytes` constructors, and the profile instances
   that are data: `Encoding` for the 20 profiles (identifier, sizes, length checks) and the
   capability instances that return a parameter record. The two capability instances of
   `ShrincsPlusRef` arrive with its record in step 4. The entry points of this RFC are declared
   with their final signatures and the 18 `Scheme` instances exist, so that the fixtures of this
   RFC and the signature gate work from this milestone.
2. Stand-in rule. Until the engine of a scheme family is merged, no code path of that family
   returns output. Where an entry point, an arm of its `match` or a `Scheme.derive` instance
   would call an engine that is not merged, it calls a stand-in instead: a private function with
   the final argument list whose body traps (`assertion_failed`) before it returns. A stand-in
   never produces a key, a ciphertext, a shared secret, a signature or a verdict. `keygen_vein`
   and `seal_vein` follow
   [RFC-0013](RFC-0013-veinstate-and-safe-fallback.md#migration--rollout) instead, whose routing
   tests need a kernel that returns in M3.
3. `v0.1-M4 FIPS 203/204/205 compliance` replaces the stand-ins of the 18 FIPS profiles: the
   scheme checks inside `check_public` and `check_secret`, `Scheme.derive`, the bodies of
   `transfuse` and `absorb`, and the `.MlDsa` and `.SlhDsa` arms of `seal`, `seal_deterministic`
   and `verify` ([RFC-0009](RFC-0009-ml-kem.md), [RFC-0010](RFC-0010-ml-dsa.md),
   [RFC-0011](RFC-0011-slh-dsa.md)).
4. `v0.1-M5 SHRINCS and differential gate` replaces the remaining ones: `keygen_vein`,
   `seal_vein` and the `.Shrincs` arm of `verify` ([RFC-0012](RFC-0012-shrincs-baseline.md)). It
   also adds the parameter record and the two capability instances of `ShrincsPlusRef`
   ([RFC-0014](RFC-0014-shrincsplus-profile-slot-and-checker.md)). No stand-in is left after
   this step, and version 0.1.0 is tagged only then: the known-answer and differential jobs of
   [RFC-0021](RFC-0021-ci-gates-and-change-isolation.md) cannot pass for a profile that a
   stand-in serves.
5. Adding a profile later: define the marker if the scheme is new; take the next free code in the
   family; add the `Encoding` implementation and the capability implementations; add the rows to
   this RFC and to spec 03; add one fixture per operation the profile must not have; extend the
   `dispatch.*` tests. Removing a profile retires its code permanently.

The accepted form of a stand-in body is `assert false` and nothing else. Blood 0.0.27 compiles it for
every result type, typed and linear values included, and it stops with `assertion_failed` in debug
and release builds. `transfuse` and `absorb` have this body themselves until their engine is merged,
because their real bodies arrive with it; so has each arm in `seal`, `seal_deterministic` and
`verify`. The 18 `Scheme` instances call one private stand-in per
family, with the parameter record of the profile. While a stand-in exists, `blood lint` advises that
its `needs` and `fails` rows are unused; the advice ends with the stand-in.

## Testing Strategy

| Test | Input | Expected |
|---|---|---|
| `dispatch.ids` | `Encoding.id<P>()` for each of the 20 profiles | Codes equal the table; 20 distinct values |
| `dispatch.from_code` | The 20 codes; then `0x0000`, `0x0104`, `0x0204`, `0x030D`, `0x0402`, `0x04F0`, `0x04F2`, `0xFFFFFFFF` | `.Some` for the 20; `.None` for the rest |
| `dispatch.sizes_table` | `Encoding.sizes<P>()` for each profile | Equal to the table; unused fields 0; `signature_min == signature_max` for the 15 fixed-size signature profiles; `SHARED_SECRET_BYTES == 32` |
| `dispatch.sizes_from_params` | The length functions of each profile's parameter record: `ek_len`, `dk_len`, `ct_len` ([RFC-0009](RFC-0009-ml-kem.md)); `pk_len`, `sk_len`, `sig_len` ([RFC-0010](RFC-0010-ml-dsa.md), [RFC-0011](RFC-0011-slh-dsa.md)); `signature_len` ([RFC-0012](RFC-0012-shrincs-baseline.md)) | Equal to `Encoding.sizes<P>()`; every length that `signature_len` defines lies in `[signature_min, signature_max]` |
| `dispatch.select_by_code` | The run-time selector for each code | The selected arm's `Encoding.id` has the same code (detects a copied arm) |
| `dispatch.lengths` | For each profile, public key, secret key and ciphertext inputs one byte short and one byte long, under `Assay.Audit` | `Rejected` with class `Length`; detail `PublicKeyLength`, `SecretKeyLength` or `CiphertextLength` with the table's numbers |
| `dispatch.signature_lengths` | For each profile that implements `VerifyProfile` (16 in M3, 17 from M5), signature inputs one byte below `signature_min` and one byte above `signature_max`, under `Assay.Audit` | `Rejected` with class `Length`; detail `SignatureLength { got, min, max }` with the table's numbers |
| `dispatch.explicit_argument` | `kem_roundtrip` of [Call sites](#call-sites) under `Marrow.KatReplay`, fed `d`, `z` and `m` of one ML-KEM-768 vector | Returns `true`; `ReplayControl.remaining()` is 0 |
| `negative.*` | The 13 fixtures of [Compile-time guarantees](#compile-time-guarantees) | The listed codes |
| `negative.<operation>_on_<family>` | One fixture for each remaining pair of family and missing trait, added with the entry points | `trait_impl` |

`dispatch.sizes_from_params` is the check that the table was transcribed correctly: the constants
of this RFC and the formulas of the engines are written independently.
`dispatch.explicit_argument` needs the ML-KEM engine and runs from M4; every other row runs from
M3.

## Open Questions

- OQ-4, admitting a construction-level shrincspl.us entry. It would add a profile whose
  operations are not an SLH-DSA parameter set, so PD-1, PD-2 and the experimental code range
  would change. Owner: AbdelStark. Resolution: a successor to
  [RFC-0014](RFC-0014-shrincsplus-profile-slot-and-checker.md) after v0.1.0, once the challenge
  contract and leaderboard are stable.

## References

- `PRD.md` section 3 (FR1, FR4), section 4 (module layout), section 5 (M3).
- [spec 00 — Overview](../spec/00-overview.md#reconciliation-with-the-prd): DEV-2, DEV-3, DEV-4,
  DEV-10, DEV-12.
- [spec 02 — Public API](../spec/02-public-api.md), [spec 03 — Data model](../spec/03-data-model.md#profiles).
- [RFC-0001](RFC-0001-toolchain-and-language-mapping.md),
  [RFC-0002](RFC-0002-workspace-layout-and-zero-unsafe-policy.md),
  [RFC-0004](RFC-0004-wholeblood-and-dialysis.md), [RFC-0005](RFC-0005-marrow-entropy-service.md),
  [RFC-0006](RFC-0006-assay-rejection-service.md), [RFC-0013](RFC-0013-veinstate-and-safe-fallback.md),
  [RFC-0014](RFC-0014-shrincsplus-profile-slot-and-checker.md).
- FIPS 203 Table 3; FIPS 204 Table 2; FIPS 205 Table 2 (sizes). BIP-363 draft, version 0.2.0
  (SHRINCS sizes and encodings).
