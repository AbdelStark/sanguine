# 02 — Public API

This section is the normative statement of sanguine's public surface: every stable type and
function with its signature, capabilities, failures and contract; the unstable conformance
surface; the Wasm ABI; and the command-line programs.

Signatures are written in Blood 0.0.27 syntax. Constructs shown here were compiled with that
toolchain during specification work unless marked otherwise. Names from another namespace are
written fully qualified, because the language has no imports and no type aliases.

## Stability

| Tier | Contents | Promise |
|---|---|---|
| A — facade | `sanguine.marrow`, `sanguine.pulse`, `sanguine.clot`, `sanguine.dialysis`, `sanguine.assay`, `sanguine.Fault` | Deprecation policy in [09](09-release-and-versioning.md#deprecation-policy) |
| B — conformance surface | `sanguine.hash`, `sanguine.ntt`, engines and their `derand` namespaces | None before 1.0 |
| C — Wasm ABI | Exports of `sanguine.wasm` | Versioned by `sg_abi_version()` |

## Capability rows

This table is the contract PRD FR1 asks for. The signature gate compares it with the output of
`blood map --sig` on every pull request; a difference fails the build.

| Function | Type bounds | `needs` | `fails` |
|---|---|---|---|
| `sanguine.marrow.keygen` | `P: pulse.Encoding + pulse.Scheme` | `Marrow` | `marrow.Error`, `sanguine.Fault` |
| `sanguine.marrow.keygen_vein` | `P: pulse.Encoding + clot.VeinProfile` | `Marrow`, `VeinState` | `marrow.Error` |
| `sanguine.pulse.transfuse` | `P: Encoding + KemProfile` | `Marrow` | `marrow.Error`, `sanguine.Fault` |
| `sanguine.pulse.absorb` | `P: Encoding + KemProfile` | none | `sanguine.Fault` |
| `sanguine.clot.seal` | `P: pulse.Encoding + SigProfile` | `Marrow` | `marrow.Error`, `sanguine.Fault` |
| `sanguine.clot.seal_deterministic` | `P: pulse.Encoding + SigProfile` | none | `sanguine.Fault` |
| `sanguine.clot.seal_vein` | `P: pulse.Encoding + VeinProfile` | `Marrow`, `VeinState` | `marrow.Error`, `sanguine.Fault` |
| `sanguine.clot.verify` | `P: pulse.Encoding + VerifyProfile` | none | none |
| `pulse.PublicKey.from_bytes`, `pulse.SecretKey.from_bytes` | `P: Encoding` | `Assay` | `assay.Rejected` |
| `pulse.Ciphertext.from_bytes` | `P: Encoding + KemProfile` | `Assay` | `assay.Rejected` |
| `clot.Signature.from_bytes` | `P: pulse.Encoding + VerifyProfile` | `Assay` | `assay.Rejected` |
| `clot.Context.from_bytes`, `clot.Structure.unbalanced`, `clot.Structure.balanced` | none | `Assay` | `assay.Rejected` |
| Every `to_bytes`, `as_bytes`, `expose`, `retire`; `dialysis.scrub*`; `dialysis.ct_*` | as declared | none | none |
| `pulse.ProfileId.from_code`, `pulse.sizes_of`, `clot.Context.empty`, `clot.Structure.capacity`, `assay.Rejection.class`; `dialysis.WholeBlood.zeroed`, `from_bytes`, `len`, `expose_mut`, `fill` | none | none | none |

Consequences that follow from the rows alone:

- `pulse.absorb` and `clot.verify` cannot call `Assay` (invariant AS-3). This is the mechanical
  form of PRD FR5.
- No stable function needs `VeinState` except the two SHRINCS entry points.
- No function needs a clock, the file system or the network. The library manifest declares
  `caps: []`.

With more than one bound on `P`, static trait functions are called with the trait named, for
example `sanguine.pulse.Encoding.sizes<P>()`.

## `sanguine` — root

```blood
namespace sanguine

@derive(Copy, Eq, Show)
pub enum Site { MlKemSampleNtt, MlDsaRejNttPoly, MlDsaRejBoundedPoly, MlDsaSampleInBall, MlDsaSignLoop }

@derive(Copy, Eq, Show)
pub enum Fault { LoopBound { site: Site }, GrindExhausted }
```

Meaning and system response: [04 — Error model](04-error-model.md#sanguinefault--negligible-probability-event).

## `sanguine.pulse` — profiles, typed values, key encapsulation

### Profile tags

```blood
namespace sanguine.pulse

@derive(Copy) pub struct TypeO {}      // NIST categories 1 and 2
@derive(Copy) pub struct TypeA {}      // NIST category 3
@derive(Copy) pub struct TypeAB {}     // NIST category 5
@derive(Copy) pub struct RhNeg {}      // pure post-quantum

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

A profile is the type `Profile<A, R, S>` for one of the 20 valid triples listed in
[03 — Data model](03-data-model.md#profiles). A triple outside that list has no trait
implementations, so every entry point rejects it at compile time with `trait_impl`.

### Profile traits

```blood
@derive(Copy, Eq, Show) pub struct ProfileId { pub code: u32 }
pub fn ProfileId.from_code(code: u32) -> Option<ProfileId>

@derive(Copy, Eq, Show)
pub struct Sizes {
    pub public_key: u64,
    pub secret_key: u64,
    pub ciphertext: u64,        // 0 for signature profiles
    pub signature_min: u64,     // 0 for key-encapsulation profiles
    pub signature_max: u64,     // equals signature_min for fixed-size signatures
    pub seed: u64,              // bytes drawn by key generation
}
pub fn sizes_of(id: ProfileId) -> Option<Sizes>     // for a profile that is known at run time only
pub const SHARED_SECRET_BYTES: u64 = 32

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
```

Signature-side traits (`SigProfile`, `VeinProfile`, `VerifyProfile`) are declared in
`sanguine.clot`. Which profile implements which trait:

| Scheme family | `Encoding` | `Scheme` | `KemProfile` | `clot.SigProfile` | `clot.VeinProfile` | `clot.VerifyProfile` |
|---|---|---|---|---|---|---|
| ML-KEM (3) | yes | yes | yes | no | no | no |
| ML-DSA (3) | yes | yes | no | yes | no | yes |
| SLH-DSA (12) | yes | yes | no | yes | no | yes |
| SHRINCS, ShrincsPlusRef (2) | yes | no | no | no | yes | yes |

### Typed values

```blood
pub struct PublicKey<P>        { priv bytes: Vec<u8> }
pub linear struct SecretKey<P> { priv cell: sanguine.dialysis.WholeBlood }
pub struct Ciphertext<P>       { priv bytes: Vec<u8> }
pub linear struct SharedSecret { priv cell: sanguine.dialysis.WholeBlood }

pub fn PublicKey.from_bytes<P: Encoding>(bytes: [u8]) -> PublicKey<P> needs { sanguine.assay.Assay } fails { sanguine.assay.Rejected }
pub fn PublicKey.to_bytes<P>(pk: PublicKey<P>) -> Vec<u8>
pub fn PublicKey.as_bytes<P>(pk: PublicKey<P>) -> [u8] from { pk }

pub fn SecretKey.from_bytes<P: Encoding>(bytes: [u8]) -> SecretKey<P> needs { sanguine.assay.Assay } fails { sanguine.assay.Rejected }
pub fn SecretKey.expose<P>(sk: SecretKey<P>) -> [u8] from { sk }
pub fn SecretKey.retire<P>(move sk: SecretKey<P>)

pub fn Ciphertext.from_bytes<P: Encoding + KemProfile>(bytes: [u8]) -> Ciphertext<P> needs { sanguine.assay.Assay } fails { sanguine.assay.Rejected }
pub fn Ciphertext.to_bytes<P>(ct: Ciphertext<P>) -> Vec<u8>
pub fn Ciphertext.as_bytes<P>(ct: Ciphertext<P>) -> [u8] from { ct }

pub fn SharedSecret.expose(ss: SharedSecret) -> [u8] from { ss }
pub fn SharedSecret.retire(move ss: SharedSecret)
```

Contracts:

| Function | Precondition | Postcondition | Failure |
|---|---|---|---|
| `PublicKey.from_bytes` | none | The value holds exactly `sizes().public_key` bytes that passed `check_public` | `Rejected` with `PublicKeyLength` or `EncapsKeyModulus` |
| `SecretKey.from_bytes` | none | The value holds exactly `sizes().secret_key` bytes that passed `check_secret`. For SHRINCS the roots were recomputed and matched. No state is enrolled | `Rejected` with `SecretKeyLength`, `DecapsKeyHash`, `SecretKeyInconsistent`, `StructureShape` or `StructureDepth` |
| `Ciphertext.from_bytes` | none | Exactly `sizes().ciphertext` bytes | `Rejected` with `CiphertextLength` |
| `expose` | none | A read view tied to the argument. The caller must not copy it into a non-linear location that outlives the secret | none |
| `retire` | none | The value is consumed and its cell is overwritten with zeros | none |

`SecretKey<P>` and `SharedSecret` are linear. A function that binds one and can fail afterwards
must arrange cleanup, or the compiler rejects it with `linear_not_consumed` at the first fallible
call. Both accepted forms were compiled:

```blood
let (sk, pk) = sanguine.marrow.keygen<P>()?
defer { sanguine.pulse.SecretKey.retire(move sk) }     // runs on success and on failure
```

### Key encapsulation

```blood
pub fn transfuse<P: Encoding + KemProfile>(ek: PublicKey<P>) -> (Ciphertext<P>, SharedSecret)
    needs { sanguine.marrow.Marrow } fails { sanguine.marrow.Error, sanguine.Fault }

pub fn absorb<P: Encoding + KemProfile>(dk: SecretKey<P>, ct: Ciphertext<P>) -> SharedSecret
    fails { sanguine.Fault }
```

| Function | Behaviour | Draws | Failure |
|---|---|---|---|
| `transfuse` | FIPS 203 `ML-KEM.Encaps` (Algorithm 20). The input checks of section 7.2 were performed when `ek` was constructed | `(MlKemM, 32)` | `marrow.Error`; `Fault.LoopBound { MlKemSampleNtt }` |
| `absorb` | FIPS 203 `ML-KEM.Decaps` (Algorithm 21) with implicit rejection: always returns 32 bytes; on re-encryption mismatch the bytes are `J(z ‖ c)`, selected without branching on the comparison (MK-1). Does not consume `dk` | none | `Fault.LoopBound { MlKemSampleNtt }` only, which depends on the key's public seed and never on `ct` (MK-2) |

Locked by [RFC-0009](../rfcs/RFC-0009-ml-kem.md).

## `sanguine.marrow` — entropy service and key generation

### Services

```blood
namespace sanguine.marrow

@derive(Copy, Eq, Show)
pub enum Purpose {
    MlKemD, MlKemZ, MlKemM,
    MlDsaXi, MlDsaRnd,
    SlhSkSeed, SlhSkPrf, SlhPkSeed, SlhAddRnd,
    ShrincsSeed, ShrincsOptRand,
}

@derive(Copy, Eq, Show)
pub enum Error {
    Exhausted { wanted: u64, left: u64 },
    Mismatch { wanted: Purpose, scripted: Purpose },
    Unavailable { code: i32 },
}
pub const SHORT_READ: i32 = -1   // code of `Unavailable` when the platform returns the wrong byte count

@derive(Copy, Eq, Show) pub struct Draw { pub purpose: Purpose, pub len: u64, pub offset: u64 }

pub service Marrow {
    fn draw(purpose: Purpose, mut out: [u8]) fails { Error };
}
pub service Marrow.ReplayControl {
    fn feed(purpose: Purpose, bytes: [u8]);
    fn remaining() -> u64;
    fn log() -> Vec<Draw>;
}

pub layer Marrow.Live: Marrow needs { std.sys.Random }
pub layer Marrow.KatReplay: Marrow, Marrow.ReplayControl
```

Contract of `draw`: fills all of `out` or fails; on failure `out` is zero and no scripted byte is
consumed (MR-1). Each operation draws exactly the sequence in the schedule below (MR-2).

| Operation | Draws, in order |
|---|---|
| `keygen`, ML-KEM | `(MlKemD, 32)`, `(MlKemZ, 32)` |
| `keygen`, ML-DSA | `(MlDsaXi, 32)` |
| `keygen`, SLH-DSA with security parameter `n` | `(SlhSkSeed, n)`, `(SlhSkPrf, n)`, `(SlhPkSeed, n)` |
| `keygen_vein` | `(ShrincsSeed, 48)` |
| `transfuse` | `(MlKemM, 32)` |
| `seal`, ML-DSA | `(MlDsaRnd, 32)` |
| `seal`, SLH-DSA | `(SlhAddRnd, n)` |
| `seal_vein`, stateful path | none |
| `seal_vein`, stateless path | `(ShrincsOptRand, 16)` |
| `absorb`, `seal_deterministic`, `verify` | none |

Locked by [RFC-0005](../rfcs/RFC-0005-marrow-entropy-service.md).

### Key generation

```blood
pub fn keygen<P: sanguine.pulse.Encoding + sanguine.pulse.Scheme>()
    -> (sanguine.pulse.SecretKey<P>, sanguine.pulse.PublicKey<P>)
    needs { Marrow } fails { Error, sanguine.Fault }

pub fn keygen_vein<P: sanguine.pulse.Encoding + sanguine.clot.VeinProfile>(structure: sanguine.clot.Structure)
    -> (sanguine.pulse.SecretKey<P>, sanguine.pulse.PublicKey<P>)
    needs { Marrow, sanguine.clot.VeinState } fails { Error }
```

| Function | Behaviour | Postcondition |
|---|---|---|
| `keygen` | Draws the seeds in schedule order into linear scratch, calls `Scheme.derive<P>`, scrubs the scratch | A key pair of profile `P` in the standard's encoding |
| `keygen_vein` | Draws 48 bytes, derives the SHRINCS key pair for `structure`, then calls `VeinState.enroll(key, capacity)` exactly once | The key pair exists whatever the layer answered. `Enrolled`: the store holds counter 0 for this key. `Known`: a record for this key existed; it is unchanged and governs the key (VS-6, and rule XP-6 of [RFC-0014](../rfcs/RFC-0014-shrincsplus-profile-slot-and-checker.md) for two profiles on one seed). `Refused`: no record exists and the key signs statelessly in this store. The answer is not returned; it shows as the path of the first signature |

Call sites name the profile explicitly:

```blood
let (dk, ek) = sanguine.marrow.keygen<sanguine.pulse.Profile<sanguine.pulse.TypeA, sanguine.pulse.RhNeg, sanguine.pulse.MlKem>>()?
```

## `sanguine.clot` — state service, signing, verification

### State service

```blood
namespace sanguine.clot

@derive(Copy, Eq, Show) pub struct KeyId { pub raw: [u8; 16] }
@derive(Copy, Eq, Show) pub enum Enrollment { Enrolled, Known, Refused }
@derive(Copy, Eq, Show) pub enum Reservation { Reserved { counter: u64 }, Missing, Uncertain, Exhausted }

pub service VeinState {
    fn enroll(key: KeyId, capacity: u64) -> Enrollment;
    fn reserve(key: KeyId) -> Reservation;
}
pub service VeinState.VolatileControl {
    fn lose(key: KeyId);
    fn mark_uncertain(key: KeyId);
    fn exhaust(key: KeyId);
    fn fail_next_write();
    fn seek(key: KeyId, counter: u64) -> bool;     // forward only
    fn peek(key: KeyId) -> Option<u64>;
}

pub layer VeinState.Volatile: VeinState, VeinState.VolatileControl
pub layer VeinState.Absent: VeinState
```

A layer author must satisfy obligations VS-1 to VS-7
([RFC-0013](../rfcs/RFC-0013-veinstate-and-safe-fallback.md)). In summary: `reserve` returns
`Reserved { counter }` only after the advance past `counter` is durable; counters for a key
strictly increase and never repeat; any doubt yields `Missing` or `Uncertain`; once `Uncertain` or
`Exhausted`, a key never receives `Reserved` again; `enroll` never resets an existing record.

`KeyId` is the 16-byte stateful root of the SHRINCS public key. `capacity` is the number of leaves
of the key's structure.

`VeinState.Volatile` keeps its records in memory and is for tests, demonstrations and the
playground. `VeinState.Absent` holds nothing: it answers `Refused` and `Missing`, so every
signature is stateless. The control service of `Volatile` is test equipment
([RFC-0013](../rfcs/RFC-0013-veinstate-and-safe-fallback.md#layers-shipped-in-01)):

| Control operation | Effect |
|---|---|
| `lose(key)` | An existing record becomes `Lost`, a tombstone: `reserve` answers `Missing` and `enroll` answers `Known` |
| `mark_uncertain(key)`, `exhaust(key)` | An existing record becomes `Uncertain` or `Exhausted` |
| `fail_next_write()` | The next `enroll` or `reserve` that would write fails: `enroll` answers `Refused` and creates no record; `reserve` answers `Uncertain` and the record becomes `Uncertain` |
| `seek(key, counter)` | For an `Active` record and `counter >= next`: `next` becomes `counter`, the record becomes `Exhausted` if `counter >= capacity`, and the result is `true`. Otherwise nothing changes and the result is `false` |
| `peek(key)` | `.Some(next)` for an `Active` record, `.None` otherwise |

`lose`, `mark_uncertain` and `exhaust` act on a record in any status and do nothing without one.
No operation returns a record to `Active` ([03](03-data-model.md#veinstate-record)).

### Inputs

```blood
pub struct Context { priv bytes: Vec<u8> }
pub fn Context.empty() -> Context
pub fn Context.from_bytes(bytes: [u8]) -> Context needs { sanguine.assay.Assay } fails { sanguine.assay.Rejected }
pub fn Context.as_bytes(ctx: Context) -> [u8] from { ctx }

@derive(Copy, Eq, Show) pub struct Structure { priv shape: u8, priv depth: u8 }
pub fn Structure.unbalanced(depth: u8) -> Structure needs { sanguine.assay.Assay } fails { sanguine.assay.Rejected }
pub fn Structure.balanced(depth: u8) -> Structure needs { sanguine.assay.Assay } fails { sanguine.assay.Rejected }
pub fn Structure.capacity(s: Structure) -> u64

pub struct Signature<P> { priv bytes: Vec<u8> }
pub fn Signature.from_bytes<P: sanguine.pulse.Encoding + VerifyProfile>(bytes: [u8]) -> Signature<P> needs { sanguine.assay.Assay } fails { sanguine.assay.Rejected }
pub fn Signature.to_bytes<P>(sig: Signature<P>) -> Vec<u8>
pub fn Signature.as_bytes<P>(sig: Signature<P>) -> [u8] from { sig }
```

| Constructor | Accepts | Failure |
|---|---|---|
| `Context.from_bytes` | 0 to 255 bytes | `ContextLength` |
| `Structure.unbalanced` | depth 1 to 255; capacity `depth + 1` | `StructureDepth` |
| `Structure.balanced` | depth 1 to 20 (`sanguine.shrincs.BXMSS_ACCEPTED_DEPTH`; the scheme defines depths up to 32, see [03](03-data-model.md#sanguineshrincsparams)); capacity `2^depth` | `StructureDepth` |
| `Signature.from_bytes` | A length in `[signature_min, signature_max]` of the profile | `SignatureLength` |

`Signature.from_bytes` checks length only. Every other property of a signature is decided by
`verify`.

### Signing traits and results

```blood
@derive(Copy) pub enum SigEngine { MlDsa { params: sanguine.mldsa.Params }, SlhDsa { params: sanguine.slhdsa.Params } }
@derive(Copy) pub enum Verifier  { MlDsa { params: sanguine.mldsa.Params }, SlhDsa { params: sanguine.slhdsa.Params }, Shrincs { params: sanguine.shrincs.Params } }

pub trait SigProfile    { fn sig() -> SigEngine; }                 // ML-DSA, SLH-DSA: 15 profiles
pub trait VeinProfile   { fn vein() -> sanguine.shrincs.Params; }  // SHRINCS family: 2 profiles
pub trait VerifyProfile { fn verifier() -> Verifier; }             // all 17 signature profiles

@derive(Copy, Eq, Show) pub enum FallbackReason { Missing, Uncertain, Exhausted, OutOfRange }
@derive(Copy, Eq, Show) pub enum Path { Stateful { counter: u64 }, Stateless { reason: FallbackReason } }
pub struct Sealed<P> { pub signature: Signature<P>, pub path: Path }

pub linear struct LeafToken { priv key: KeyId, priv counter: u64 }   // one reserved counter; built and consumed only inside `clot`
```

### Signing and verification

```blood
pub fn seal<P: sanguine.pulse.Encoding + SigProfile>(sk: sanguine.pulse.SecretKey<P>, message: [u8], ctx: Context)
    -> Signature<P> needs { sanguine.marrow.Marrow } fails { sanguine.marrow.Error, sanguine.Fault }

pub fn seal_deterministic<P: sanguine.pulse.Encoding + SigProfile>(sk: sanguine.pulse.SecretKey<P>, message: [u8], ctx: Context)
    -> Signature<P> fails { sanguine.Fault }

pub fn seal_vein<P: sanguine.pulse.Encoding + VeinProfile>(sk: sanguine.pulse.SecretKey<P>, message: [u8], ctx: Context)
    -> Sealed<P> needs { sanguine.marrow.Marrow, VeinState } fails { sanguine.marrow.Error, sanguine.Fault }

pub fn verify<P: sanguine.pulse.Encoding + VerifyProfile>(vk: sanguine.pulse.PublicKey<P>, message: [u8], ctx: Context, sig: Signature<P>) -> bool
```

| Function | Behaviour | Failure |
|---|---|---|
| `seal` | ML-DSA: FIPS 204 `ML-DSA.Sign` (Algorithm 2), hedged, with `rnd` drawn as `(MlDsaRnd, 32)`. SLH-DSA: FIPS 205 `slh_sign` (Algorithm 22), hedged, with `addrnd` drawn as `(SlhAddRnd, n)`. Pure mode: the message is bound as `0x00 ‖ len(ctx) ‖ ctx ‖ M` | `marrow.Error`; ML-DSA only: `Fault.LoopBound` |
| `seal_deterministic` | Same algorithms with `rnd` set to 32 zero bytes (ML-DSA) or `opt_rand` set to the public seed (SLH-DSA) | ML-DSA only: `Fault.LoopBound` |
| `seal_vein` | Reserves a counter. On `Reserved` with a counter that selects a leaf: stateful SHRINCS signature at that leaf. Otherwise: stateless SHRINCS signature with `opt_rand` drawn as `(ShrincsOptRand, 16)`. The returned `path` says which. Never signs statefully without a fresh reservation (OT-2) | `marrow.Error` (stateless path only); `Fault.GrindExhausted` (stateful path only; the reserved counter is burned) |
| `verify` | The standard's verification for the profile. Returns `false` for every invalid signature, including a SHRINCS signature whose length does not match its indicator byte and any internal fault | none |

Signing functions take the key by view and do not consume it. A SHRINCS key cannot be passed to
`seal` or `seal_deterministic` (no `SigProfile` implementation), so `seal_vein` is the only facade
function that produces a SHRINCS signature. The conformance surface adds stateless signing with
explicit randomness and no stateful signing (OT-1).

Locked by [RFC-0010](../rfcs/RFC-0010-ml-dsa.md), [RFC-0011](../rfcs/RFC-0011-slh-dsa.md),
[RFC-0012](../rfcs/RFC-0012-shrincs-baseline.md) and
[RFC-0013](../rfcs/RFC-0013-veinstate-and-safe-fallback.md).

## `sanguine.assay` — rejection service

```blood
namespace sanguine.assay

@derive(Copy, Eq, Show) pub enum Class { Length, Encoding, Range, Structure }

@derive(Copy, Eq, Show)
pub enum Rejection {
    PublicKeyLength { got: u64, want: u64 },
    SecretKeyLength { got: u64, want: u64 },
    CiphertextLength { got: u64, want: u64 },
    SignatureLength { got: u64, min: u64, max: u64 },
    EncapsKeyModulus { coefficient: u64 },
    DecapsKeyHash,
    SecretKeyInconsistent,
    ContextLength { got: u64 },
    StructureShape { shape: u8 },
    StructureDepth { shape: u8, depth: u8 },
}

@derive(Copy, Eq, Show) pub struct Rejected { pub class: Class, pub detail: Option<Rejection> }

pub fn Rejection.class(why: Rejection) -> Class
pub const AUDIT_CAPACITY: u64 = 1024   // rejections `Assay.Audit` retains between drains (AS-6)

pub service Assay { fn reject(why: Rejection) -> Rejected; }
pub service Assay.AuditControl { fn drain() -> Vec<Rejection>; fn count() -> u64; }

pub layer Assay.Strict: Assay
pub layer Assay.Audit: Assay, Assay.AuditControl
```

`reject` returns a value; every call site is `fail Assay.reject(why)`. A layer therefore decides
what is recorded and what detail is returned, and cannot decide that a malformed input continues
(AS-1). Semantics of each variant: [04 — Error model](04-error-model.md#assayrejected--malformed-public-input).
Locked by [RFC-0006](../rfcs/RFC-0006-assay-rejection-service.md).

## `sanguine.dialysis` — secret container and sinks

```blood
namespace sanguine.dialysis

pub linear struct WholeBlood { priv cell: Vec<u8> }
pub fn WholeBlood.zeroed(len: u64) -> WholeBlood
pub fn WholeBlood.from_bytes(move bytes: Vec<u8>) -> WholeBlood
pub fn WholeBlood.len(w: WholeBlood) -> u64
pub fn WholeBlood.expose(w: WholeBlood) -> [u8] from { w }
pub fn WholeBlood.expose_mut(mut w: WholeBlood) -> [u8] from { w }
pub fn WholeBlood.fill(mut w: WholeBlood, f: (mut [u8]) -> () from { f })

pub fn scrub(move w: WholeBlood)
pub fn scrub_bytes(mut b: [u8])
pub fn scrub_u16(mut v: [u16])
pub fn scrub_i32(mut v: [i32])
pub fn scrub_u32(mut v: [u32])
pub fn scrub_u64(mut v: [u64])

pub fn ct_eq(a: [u8], b: [u8]) -> u8                                   // 1 if equal, else 0
pub fn ct_select_bytes(bit: u8, mut dst: [u8], a: [u8], b: [u8])       // dst = a if bit == 1 else b
pub fn ct_lt_u32(a: u32, b: u32) -> u32                                // 1 if a < b, else 0
pub fn ct_mask_u32(bit: u32) -> u32                                    // 0xFFFFFFFF if bit == 1, else 0
```

| Function | Contract |
|---|---|
| `WholeBlood.from_bytes` | Takes ownership of the vector; no copy is made. The caller no longer holds the bytes |
| `WholeBlood.expose_mut` | A write view tied to the value, for passing the cell to a callee that takes `mut out: [u8]` and may fail |
| `WholeBlood.fill` | Runs a closure on a write view; the closure cannot fail. Used for local writes |
| `scrub` | Consumes the value and overwrites its cell with zeros using `std.mem.volatile_zero`, which the optimiser may not remove |
| `scrub_*` | Overwrite the given cell with zeros using the volatile primitives |
| `ct_eq` | Requires equal lengths; unequal lengths return 0 without inspecting contents. Run time depends on length only, at source level |
| `ct_select_bytes` | Requires `bit` in {0, 1} and three views of equal length; no branch on `bit` |
| `ct_lt_u32`, `ct_mask_u32` | No precondition and no branch; used for coefficient-wise conditional operations in the engines |

Locked by [RFC-0004](../rfcs/RFC-0004-wholeblood-and-dialysis.md).

## Usage examples

### Key encapsulation round trip

```blood
fn kem_roundtrip() -> bool needs { sanguine.marrow.Marrow } fails { sanguine.marrow.Error, sanguine.Fault } {
    let (dk, ek) = sanguine.marrow.keygen<sanguine.pulse.Profile<sanguine.pulse.TypeA, sanguine.pulse.RhNeg, sanguine.pulse.MlKem>>()?
    defer { sanguine.pulse.SecretKey.retire(move dk) }
    let (ct, sent) = sanguine.pulse.transfuse(ek)?
    defer { sanguine.pulse.SharedSecret.retire(move sent) }
    let received = sanguine.pulse.absorb(dk, ct)?
    defer { sanguine.pulse.SharedSecret.retire(move received) }
    sanguine.dialysis.ct_eq(sanguine.pulse.SharedSecret.expose(sent), sanguine.pulse.SharedSecret.expose(received)) == 1u8
}
```

A root chooses the entropy layer:

```blood
provide { sanguine.marrow.Marrow.Live } {
    let ok = kem_roundtrip() catch { _ => false }
}
```

### SHRINCS signing that reports its path

```blood
fn sign_and_report<P: sanguine.pulse.Encoding + sanguine.clot.VeinProfile>(sk: sanguine.pulse.SecretKey<P>, message: [u8])
    -> bool needs { sanguine.marrow.Marrow, sanguine.clot.VeinState } fails { sanguine.marrow.Error, sanguine.Fault } {
    let sealed = sanguine.clot.seal_vein(sk, message, sanguine.clot.Context.empty())?
    match sealed.path {
        .Stateful { .. } => true,
        .Stateless { .. } => false,
    }
}
```

Under `provide { sanguine.marrow.Marrow.Live, sanguine.clot.VeinState.Absent }` the function
always returns `false`: every signature is stateless. Under `VeinState.Volatile` it returns `true`
until the store is degraded through its control service or the key's capacity is used up.

### Known-answer replay

```blood
test "ML-KEM-768 keygen vector" {
    provide { sanguine.marrow.Marrow.KatReplay } {
        sanguine.marrow.Marrow.ReplayControl.feed(.MlKemD, d)
        sanguine.marrow.Marrow.ReplayControl.feed(.MlKemZ, z)
        let (dk, ek) = sanguine.marrow.keygen<sanguine.pulse.Profile<sanguine.pulse.TypeA, sanguine.pulse.RhNeg, sanguine.pulse.MlKem>>()?
        defer { sanguine.pulse.SecretKey.retire(move dk) }
        assert sanguine.pulse.PublicKey.as_bytes(ek) == expected_ek
        assert sanguine.marrow.Marrow.ReplayControl.remaining() == 0
    }
}
```

The library code that runs here is the code that runs under `Marrow.Live`. There is no test-only
path (PRD section 5, M4).

Every construct in these examples was compiled with Blood 0.0.27 against stand-in definitions:
multi-line signatures, a deferred `retire` registered before later uses of the key, leading-dot enum
arguments, and comparison of a byte view with expected bytes. The examples themselves become
compiled documentation tests when the facade exists.

## Conformance surface (tier B)

Public so that the harness, a separate package, can reach it. Not covered by compatibility
promises. Restricted by rule OT-1: nothing here emits one-time or few-time signature material at
a caller-chosen position.

| Namespace | Public items | Specified in |
|---|---|---|
| `sanguine.hash` | One-shot digests, incremental hashers, XOF absorb and squeeze, HMAC, MGF1, compression and permutation kernels | [RFC-0007](../rfcs/RFC-0007-hash-and-xof-primitives.md) |
| `sanguine.ntt` | Polynomial types, forward and inverse transforms, pointwise multiplication, reductions | [RFC-0008](../rfcs/RFC-0008-ring-arithmetic-and-ntt.md) |
| `sanguine.mlkem` | `Params`; `derand.keygen`, `derand.encaps`, `derand.decaps`; samplers, encoders, K-PKE functions | [RFC-0009](../rfcs/RFC-0009-ml-kem.md) |
| `sanguine.mldsa` | `Params`; `derand.keygen`, `derand.sign`, `derand.verify`; expanders, samplers, rounding and hint functions | [RFC-0010](../rfcs/RFC-0010-ml-dsa.md) |
| `sanguine.slhdsa` | `Params`, `Family`, `Adrs`; `derand.keygen`, `derand.sign`, `derand.verify`; chain, node and public-key kernels; verification-side `*_pk_from_sig` kernels | [RFC-0011](../rfcs/RFC-0011-slh-dsa.md) |
| `sanguine.shrincs` | `Params`; `derand.keygen`; stateless signing; verification; leaf selection; grind; node and `*_pk_from_sig` kernels | [RFC-0012](../rfcs/RFC-0012-shrincs-baseline.md) |

For each scheme the parameter record, its constructors and accessors (and for SLH-DSA the address
type `Adrs`) are in the namespace named in the table. For ML-KEM, ML-DSA and SLH-DSA every
algorithm function is in the sub-namespace `derand`, for example
`sanguine.slhdsa.derand.xmss_node`. SHRINCS keeps its WOTS+C and FXMSS kernels in
`sanguine.shrincs` and its three entry functions in `sanguine.shrincs.derand`.

The `derand` functions are the standards' internal interfaces with randomness as an explicit
argument. FIPS 203, 204 and 205 state that these interfaces are for testing; the same applies here.

## Wasm ABI (tier C)

`sanguine.wasm` exports C-style functions returning an `i32` status
([04](04-error-model.md#wasm-status-codes)), with two exceptions: `sg_abi_version` returns the ABI
version, `1`, and `sg_session_new` returns a session handle, or `0` when no session could be
created. Buffers are `(pointer, length)` pairs in the module's linear memory, allocated by the
host with `blood_alloc` and released with `blood_free`. A null pointer with a nonzero length, or
two buffers of one call that overlap when one is writable, is a trap and not a status code; the
host keeps pointers valid. Profiles are passed as `ProfileId` codes.

| Group | Exports |
|---|---|
| Meta | `sg_abi_version`, `sg_profile_sizes` |
| Session | `sg_session_new`, `sg_session_free`, `sg_marrow_mode`, `sg_marrow_feed`, `sg_marrow_log`, `sg_assay_mode`, `sg_assay_drain`, `sg_vein_fault`, `sg_vein_peek` |
| Key encapsulation | `sg_keygen`, `sg_transfuse`, `sg_absorb` |
| Signatures | `sg_seal`, `sg_seal_deterministic`, `sg_keygen_vein`, `sg_seal_vein`, `sg_verify` |
| Kernels | `sg_hash`, `sg_ntt` |
| Trace replay | `sg_trace_point` |

The module imports one function, `sg_host_entropy(pointer, length) -> i32`, which must fill the
buffer and return 0, or return nonzero. Parameter lists, per-export status codes and the session
model are fixed by [RFC-0018](../rfcs/RFC-0018-wasm-abi-and-build.md).

## Command-line programs

| Program | Built from | Commands | Specified in |
|---|---|---|---|
| `sanguine-harness` | `sanguine.assay.harness` | `kat DIR`, `check INPUT...` (trace files, manifests or directories), `golf FILE` | [RFC-0016](../rfcs/RFC-0016-traces-and-differential-conformance.md), [RFC-0017](../rfcs/RFC-0017-kat-harness-and-vector-provenance.md), [RFC-0014](../rfcs/RFC-0014-shrincsplus-profile-slot-and-checker.md) |
| `sanguine-spec` | `spec/` | `gen`, `kat`, `golden`, `zetas`, `cost` | [RFC-0015](../rfcs/RFC-0015-lean-spec-architecture-and-proofs.md) |
| `sanguine-bench` | `sanguine.bench` | Runs one native benchmark case and prints its run record | [RFC-0019](../rfcs/RFC-0019-benchmark-harness-and-schema.md) |
| `bench/host/run.mjs` | Node | Runs the case catalogue for the native or the Wasm target and writes `sanguine.bench/v1` | same |
| `bench/host/case.mjs`, `bench/host/compare.mjs` | Node | Runs one Wasm case; compares documents with baselines and across targets | same |
| `tools/wasm-host/kat.mjs`, `check.mjs`, `surface.mjs` | Node | Known-answer run, trace replay and export-surface check against `sanguine.wasm` | [RFC-0017](../rfcs/RFC-0017-kat-harness-and-vector-provenance.md), [RFC-0016](../rfcs/RFC-0016-traces-and-differential-conformance.md), [RFC-0018](../rfcs/RFC-0018-wasm-abi-and-build.md) |
| `tools/vectors` | script | `fetch`, `verify`, `lock` | [RFC-0017](../rfcs/RFC-0017-kat-harness-and-vector-provenance.md) |
| `vectors/shrincs/generate.py` | Python, run as `python3 -I` | Writes the SHRINCS vector files from the vendored reference; `--check` compares without writing | [RFC-0012](../rfcs/RFC-0012-shrincs-baseline.md), [RFC-0017](../rfcs/RFC-0017-kat-harness-and-vector-provenance.md) |
| Site builder | `sanguine.site`, run as `blood run sanguine.site.main -- site site/dist` | Builds the static site from `site/` and the staged inputs | [RFC-0020](../rfcs/RFC-0020-site-docs-and-playground.md) |
| `tools/gate/*` | scripts | One per gate | [RFC-0021](../rfcs/RFC-0021-ci-gates-and-change-isolation.md) |

Exit codes: [04 — Error model](04-error-model.md#exit-codes-of-command-line-programs).

## Deliberately absent

| Not provided | Reason |
|---|---|
| A public function that signs SHRINCS statefully with a caller-supplied counter | OT-1, OT-2 |
| Counter export, import, backup or reset | BIP-363 state rules |
| Pre-hash signing, external-mu signing | Out of scope for 0.1 |
| Deriving a public key from a secret key | Not required by any PRD item; each standard's key generation returns both |
| Serialisation beyond the standards' byte encodings | Wire formats are out of scope |
| A default entropy layer chosen by the library | A root must choose; hidden global randomness is what PRD FR1 forbids |
| Type aliases such as `MlKem768` | The language has no plain aliases |
