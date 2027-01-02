# Profiles

A profile is one parameter set, written as a type:

```blood
sanguine.pulse.Profile<sanguine.pulse.TypeA, sanguine.pulse.RhNeg, sanguine.pulse.MlKem>   // ML-KEM-768
```

| Part | Meaning | Values |
|---|---|---|
| Tier | How strong | `TypeO` for NIST categories 1 and 2, `TypeA` for 3, `TypeAB` for 5 |
| Rh marker | Post-quantum alone, or a hybrid | `RhNeg` for post-quantum alone. `RhPos` is reserved for hybrids and does not exist yet |
| Scheme | Which algorithm | `MlKem`, `MlDsa`, `SlhSha2S`, `SlhSha2F`, `SlhShakeS`, `SlhShakeF`, `Shrincs`, `ShrincsPlusRef` |

The type exists only while compiling. It costs nothing when the program runs.

## Why a type

Keys of ML-KEM-768 and ML-KEM-1024 are both byte strings. A library that passes them around as bytes finds a mix-up when the program runs, or never. Here a `PublicKey<P>` carries its profile, and every operation asks for values that match.

Some calls make no sense at all, and those do not compile either. A signature scheme has no decapsulation. A SHRINCS key cannot go to the signing function that has no counter.

## The twenty profiles

Twenty combinations exist. [The API reference](api-reference.md#profiles) lists them with their names and codes, and [the front page](https://abdelstark.github.io/sanguine/#profiles) draws their sizes.

## A tier is not a category

ML-DSA-44 is in NIST category 2, and ML-KEM-512 in category 1. Both are `TypeO`. When you compare security levels, compare the categories in [RFC-0003](../../docs/rfcs/RFC-0003-profile-dispatch.md#profiles), not the tiers.

## In your code

Write the full type where a key is made or where bytes come in. Keep everything else generic in `P`, and the algorithm stays easy to replace. [Signing](examples.md#sign) shows such a function.

If the profile arrives as a number, as in the WebAssembly interface, select it with a `match` over [the codes](api-reference.md#profiles).
