# Status

The code for version 0.1 is complete. The [releases](https://github.com/AbdelStark/sanguine/releases) show what has a tag, and the [issues](https://github.com/AbdelStark/sanguine/issues) show what is open.

## What exists

| Part | State |
|---|---|
| ML-KEM, ML-DSA, SLH-DSA | All 18 parameter sets, in Blood and in Lean |
| SHRINCS | Draft BIP-363, version 0.2.0, with a counter service and a path without a counter |
| ShrincsPlusRef | One [experimental](shrincsplus.md) variant |
| Hash functions | SHA-256, SHA-512, SHA3-256, SHA3-512, SHAKE, HMAC and MGF1 |
| Secrets | Linear containers that must be wiped, within [these limits](wholeblood.md#what-linearity-does-not-guarantee) |
| Proofs | [Eight theorems](lean-architecture.md#theorems), about the models |
| WebAssembly | One module with [a small host interface](webassembly.md) |
| Benchmarks | [Both targets](../benchmarks.html), made for each deployed commit |

## How it is tested

The library is compared with the official NIST vectors and with the traces of the Lean models. Programs that must not compile are tests too. Every pull request runs them, and a nightly run adds the slow cases.

NIST publishes more cases than version 0.1 covers. Messages that are not whole bytes, very large inputs, the pre-hash modes and the external `mu` are skipped, and each skip is counted in the report. [Section 07](../../docs/spec/07-testing-strategy.md) has the scope.

## What is missing

- **An audit.** Nobody outside the project has reviewed the code.
- **Evidence about timing.** The source avoids branches, indices and divisions on secrets. Nobody has measured the machine code.
- **A durable counter.** SHRINCS has a store in memory and a store that is always empty.
- **Hybrids.** `RhPos` is reserved and has no definition.

So version 0.1 is for study and testing. It must not protect real data, keys or funds.

## Licence

sanguine is under the [Apache License 2.0](../../LICENSE). Contributions are accepted under the same terms. [NOTICE](../../NOTICE) lists the third-party material.
