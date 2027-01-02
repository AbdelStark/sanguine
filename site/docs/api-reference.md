# API reference

Five namespaces and one error type. New to the names? [This table](index.md#the-names) maps them to the usual terms. The [signatures](#signatures) at the end are printed by the compiler.

| Tier | Contents | Promise |
|---|---|---|
| A, facade | `sanguine.marrow`, `sanguine.pulse`, `sanguine.clot`, `sanguine.dialysis`, `sanguine.assay`, `sanguine.Fault` | Deprecation policy in [09](../../docs/spec/09-release-and-versioning.md#deprecation-policy) |
| B, conformance surface | `sanguine.hash`, `sanguine.ntt`, engines and their `derand` namespaces | None before 1.0 |
| C, Wasm ABI | Exports of `sanguine.wasm` | Versioned by `sg_abi_version()` |

Experimental profiles carry no promise.

## Profiles

A profile is the type `sanguine.pulse.Profile<A, R, S>`. Twenty combinations exist, all with `RhNeg`.

| Scheme marker `S` | `TypeO` (categories 1 and 2) | `TypeA` (category 3) | `TypeAB` (category 5) |
|---|---|---|---|
| `MlKem` | ML-KEM-512 | ML-KEM-768 | ML-KEM-1024 |
| `MlDsa` | ML-DSA-44 | ML-DSA-65 | ML-DSA-87 |
| `SlhSha2S` | SLH-DSA-SHA2-128s | SLH-DSA-SHA2-192s | SLH-DSA-SHA2-256s |
| `SlhSha2F` | SLH-DSA-SHA2-128f | SLH-DSA-SHA2-192f | SLH-DSA-SHA2-256f |
| `SlhShakeS` | SLH-DSA-SHAKE-128s | SLH-DSA-SHAKE-192s | SLH-DSA-SHAKE-256s |
| `SlhShakeF` | SLH-DSA-SHAKE-128f | SLH-DSA-SHAKE-192f | SLH-DSA-SHAKE-256f |
| `Shrincs` | SHRINCS (BIP-363 draft 0.2.0) | none | none |
| `ShrincsPlusRef` | SHRINCS with the shrincspl.us contract reference stateless set (experimental) | none | none |

Programs that receive the profile as a number use these codes:

| Code | Profile | Code | Profile |
|---|---|---|---|
| `0x0101` | ML-KEM-512 | `0x0305` | SLH-DSA-SHA2-192s |
| `0x0102` | ML-KEM-768 | `0x0306` | SLH-DSA-SHAKE-192s |
| `0x0103` | ML-KEM-1024 | `0x0307` | SLH-DSA-SHA2-192f |
| `0x0201` | ML-DSA-44 | `0x0308` | SLH-DSA-SHAKE-192f |
| `0x0202` | ML-DSA-65 | `0x0309` | SLH-DSA-SHA2-256s |
| `0x0203` | ML-DSA-87 | `0x030A` | SLH-DSA-SHAKE-256s |
| `0x0301` | SLH-DSA-SHA2-128s | `0x030B` | SLH-DSA-SHA2-256f |
| `0x0302` | SLH-DSA-SHAKE-128s | `0x030C` | SLH-DSA-SHAKE-256f |
| `0x0303` | SLH-DSA-SHA2-128f | `0x0401` | SHRINCS |
| `0x0304` | SLH-DSA-SHAKE-128f | `0x04F1` | ShrincsPlusRef (experimental) |

## Entry points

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

Name the profile where no argument carries it: in `keygen<P>()` and in `from_bytes<P>(bytes)`. Everywhere else the compiler infers it.

## Signing functions

There are three, because a function in Blood declares its needs up front and the schemes need different things:

| Function | Row | Accepts | Result |
|---|---|---|---|
| `clot.seal` | `needs { Marrow }` | `SigProfile`: ML-DSA, SLH-DSA | `Signature<P>` |
| `clot.seal_deterministic` | none | `SigProfile` | `Signature<P>` |
| `clot.seal_vein` | `needs { Marrow, VeinState }` | `VeinProfile`: SHRINCS family | `Sealed<P>`, which reports the path taken |

A SHRINCS key does not fit `clot.seal`. `seal_vein`, which counts, is the only public way to sign with one.

## Typed values

| Type | Holds | Bytes in | Bytes out |
|---|---|---|---|
| `pulse.PublicKey<P>` | A public key | `from_bytes`, checked | `as_bytes`, `to_bytes` |
| `pulse.SecretKey<P>` | A secret key, linear | `from_bytes`, checked | `expose`. End it with `retire` |
| `pulse.Ciphertext<P>` | An ML-KEM ciphertext | `from_bytes`, checked | `as_bytes`, `to_bytes` |
| `pulse.SharedSecret` | 32 bytes, linear | None | `expose`. End it with `retire` |
| `clot.Signature<P>` | A signature | `from_bytes`, checked | `as_bytes`, `to_bytes` |
| `clot.Context` | 0 to 255 bytes that keep two applications apart | `from_bytes`, `empty` | `as_bytes` |
| `clot.Structure` | The shape and depth of a SHRINCS key | `unbalanced`, `balanced` | `capacity` |

`expose` lends you the bytes of a secret for as long as the secret lives. Compare secrets with `dialysis.ct_eq`, not with `==`.

## Compile-time guarantees

Each row is a program in [`tests/negative/`](../../tests/negative) that CI tries to compile. It has to fail, with exactly this code.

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

## Signatures

The public signatures of this commit, printed by `blood map --sig`. The prefix `sanguine.` is left out.

### sanguine.marrow

{{signatures_marrow}}

### sanguine.pulse

{{signatures_pulse}}

### sanguine.clot

{{signatures_clot}}

### sanguine.assay

{{signatures_assay}}

### sanguine.dialysis

{{signatures_dialysis}}

### sanguine.Fault

{{signatures_fault}}
