# Status

As of 2026-12-30. If this page and the [issues](https://github.com/AbdelStark/sanguine/issues) differ, the issues are right.

## Exists

| Part | State |
|---|---|
| Specification | Complete: 11 sections and 22 design records |
| Workspace and pins | Blood 0.0.27 and Lean 4.37.0, checked by script |
| Gates | No unsafe code, specification lock, release metadata, axioms, and 14 programs that must not compile |
| Hash functions in Blood | SHA-256, SHA-512, SHA3-256, SHA3-512, SHAKE, HMAC and MGF1. The hashes, SHAKE and HMAC pass every official NIST vector in their scope |
| Ring arithmetic in Blood | Polynomials and NTT for the moduli 3329 and 8380417, equal to the traces of the Lean model |
| Secrets | `WholeBlood`, a linear container, and the functions that wipe it, within [these limits](../../docs/rfcs/RFC-0004-wholeblood-and-dialysis.md#what-linearity-does-not-guarantee) |
| Schemes in Blood | ML-KEM, ML-DSA and SLH-DSA. They pass every official NIST vector in their scope |
| WebAssembly module | The same three schemes, sessions, the entropy import, hashes and NTT |
| Lean models | SHA-256, SHA-512, SHA-3, SHAKE, HMAC and MGF1, the rings of ML-KEM and ML-DSA, ML-KEM, and the state of the SHRINCS signer |
| Proofs | The eight required theorems, about the models |

## Does not exist yet

| Part | Milestone |
|---|---|
| SHRINCS signatures in Blood | [Implementation tracker](../../docs/roadmap/IMPLEMENTATION.md) |
| Benchmarks | No speed is claimed until they exist |
| The playground | The last milestone |

## Licence

sanguine is under the [Apache License 2.0](../../LICENSE). Contributions are accepted under the same terms. [NOTICE](../../NOTICE) lists the third-party material.

## What will not change

Version 0.1 is for study and testing. It must not protect real data, keys or funds.
