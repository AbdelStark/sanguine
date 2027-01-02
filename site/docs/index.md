# sanguine

sanguine is a post-quantum cryptography library in [Blood](https://github.com/anomalyco/blood). It is written from the standards, without unsafe code or foreign bindings, and tested against the official NIST vectors and a model in Lean 4.

| Scheme | What it does | Source | Parameter sets |
|---|---|---|---|
| ML-KEM | Two parties agree on a secret | FIPS 203 | 512, 768, 1024 |
| ML-DSA | Signs, on lattices | FIPS 204 | 44, 65, 87 |
| SLH-DSA | Signs, on hashes alone | FIPS 205 | All 12 |
| SHRINCS | Signs with a counter, for small signatures | Draft BIP-363, version 0.2.0 | One, and one experimental variant |

It is for study and testing. Version 0.1 has had no audit and must not protect real data, keys or funds. [Status](status.md) says what is missing.

## Where to start

- To see it run, open [the playground](../playground.html). There is nothing to install.
- To use it in a program, read [Installation](installation.md) and then [Examples](examples.md).
- To judge it, read [How it is checked](lean-architecture.md), [what the compiler can and cannot guarantee](wholeblood.md) and [the threat model](../../docs/spec/06-security.md).

## Three ideas

**A parameter set is a type.** An ML-KEM-768 key does not fit an ML-KEM-1024 ciphertext, and the mistake is a compile error. See [Profiles](profiles.md).

**Needs are in the signature.** A function that draws random bytes, or uses a signing counter, says so. The caller decides who provides them. See [Services and layers](services-and-layers.md).

**A secret has to be wiped.** It has one owner, and a program that can lose it does not compile. See [Secrets](wholeblood.md).

## The names

The library borrows its names from blood typing, where you also check the type before you mix. This is all you need to read the code:

| In sanguine | In a textbook |
|---|---|
| `marrow.keygen` | Key generation |
| `pulse.transfuse`, `pulse.absorb` | Encapsulation, decapsulation |
| `clot.seal`, `clot.verify` | Signing, verification |
| `Marrow` | The source of randomness |
| `Assay` | The check of untrusted input, and how much it reports |
| `VeinState` | The store of the SHRINCS counters |
| `WholeBlood`, `dialysis.scrub` | A buffer of secret bytes, and the function that wipes it |
| `TypeO`, `TypeA`, `TypeAB` | Security tiers, from low to high |

The [glossary](../../docs/spec/10-glossary.md) has the rest.
