# sanguine

sanguine is a clean-room reference library for post-quantum cryptography, written in [Blood](https://github.com/anomalyco/blood) from the standards. A package in Lean 4 stands next to it as an executable specification, as the place for proofs, and as the oracle for tests.

| Scheme | Standard | Profiles |
|---|---|---|
| ML-KEM | FIPS 203 | 512, 768, 1024 |
| ML-DSA | FIPS 204 | 44, 65, 87 |
| SLH-DSA | FIPS 205 | All 12 approved parameter sets |
| SHRINCS | Draft BIP-363, version 0.2.0 | One, and one experimental variant |

## Start

- [Installation](installation.md) has the pinned tools and the commands.
- [Examples](examples.md) has three programs that you can run.
- [The playground](../playground.html) runs the same library in your browser.

## The three ideas

1. **A profile is a type.** Keys, ciphertexts and signatures carry their parameter set in their type. Mixing two profiles is a compile error. See [Profiles](profiles.md).
2. **An effect is part of a signature.** A function that needs randomness, or a signing counter, says so. The caller chooses who provides it. See [Services and layers](services-and-layers.md).
3. **A secret is a linear value.** It has one owner, and the owner must consume it. See [WholeBlood](wholeblood.md).

The names come from blood typing because the rule is the same: check the type before you mix.

## What it is not

sanguine is for study and testing. It makes no constant-time claim, nobody outside the project has reviewed it, and version 0.1 must not protect real data, keys or funds. [Section 06](../../docs/spec/06-security.md#non-production-status) gives the reasons.
