# Profiles

A profile is one parameter set of one scheme. It is a type with three parts:

```blood
pub struct Profile<A, R, S> {}
```

| Part | Meaning | Values |
|---|---|---|
| `A` | Tier, named after ABO groups | `TypeO` for NIST categories 1 and 2, `TypeA` for 3, `TypeAB` for 5 |
| `R` | Rh marker | `RhNeg`: post-quantum only. `RhPos` is reserved for hybrids and not defined |
| `S` | Scheme | `MlKem`, `MlDsa`, four markers for SLH-DSA, `Shrincs`, `ShrincsPlusRef` |

The type has no values and costs nothing when the program runs. Its only job is to make wrong combinations fail to compile.

## Why this helps

ML-KEM-768 and ML-KEM-1024 both use byte arrays for their keys. If a library passes them around as bytes, a mix-up is found at run time, or not at all. Here `PublicKey<P>` and `SecretKey<P>` carry the profile, and every operation asks for matching ones.

Some operations do not exist for some profiles. A signature scheme has no decapsulation. SHRINCS keys need a counter, so they do not fit the plain signing function. The compiler refuses those calls too.

## The twenty profiles

[The front page](https://abdelstark.github.io/sanguine/#profiles) draws them with their sizes, and [RFC-0003](../../docs/rfcs/RFC-0003-profile-dispatch.md#profiles) has the exact table. Exactly 20 combinations are valid.

## A tier is not a category

ML-DSA-44 is in NIST category 2. It shares `TypeO` with the category 1 sets, so that every profile has a tier. Read the category from the table when you compare security levels.

## In a program

You write the full type once, where a key is made or where bytes come in. Keep the rest of your code generic in `P`. [Examples](examples.md) shows both.

A program that receives the profile as a number, like the WebAssembly interface, selects it with a `match`. The codes are in [section 03](../../docs/spec/03-data-model.md#profile-identifiers).
