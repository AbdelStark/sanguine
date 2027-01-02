# Status

sanguine 0.1 is for study and testing. It must not protect real data, keys or funds.

## What is missing

- **An audit.** Nobody outside the project has reviewed the code.
- **Evidence about timing.** The source avoids branches, indices and divisions on secrets. Nobody has measured what the compiler makes of it, so there is no claim of constant time.
- **A counter that survives a restart.** SHRINCS has a store in memory, and a store that is always empty.
- **The pre-hash modes** of ML-DSA and SLH-DSA, and the external `mu` of ML-DSA.
- **Hybrids.** `RhPos` is reserved for them and does not exist yet.
- **A second look at five loop bounds.** Only their author has compared them with the standards. [Issue 201](https://github.com/AbdelStark/sanguine/issues/201) asks for somebody else.

## What works

| Part | State |
|---|---|
| ML-KEM, ML-DSA, SLH-DSA | All 18 parameter sets |
| SHRINCS | Draft BIP-363, version 0.2.0, with and without the counter |
| ShrincsPlusRef | One [experimental](shrincsplus.md) variant |
| Hash functions | SHA-256, SHA-512, SHA3-256, SHA3-512, SHAKE, HMAC and MGF1 |
| Secrets | Containers that must be wiped, within [these limits](wholeblood.md#what-linearity-does-not-guarantee) |
| Proofs | [Eight theorems](lean-architecture.md#theorems), about the models |
| WebAssembly | [One module](webassembly.md) with all twenty profiles |

## What was tested

Version 0.1.0 passes all 5,552 official NIST cases that it covers, with no failure:

| Family | Passed | Skipped |
|---|---|---|
| ML-KEM | 240 | 0 |
| ML-DSA | 345 | 270 |
| SLH-DSA | 792 | 456 |
| SHA-2, SHA-3, SHAKE, HMAC | 4,175 | 4,773 |

The skipped cases test the modes that are missing, messages that are not whole bytes, and very large inputs. SHRINCS has no NIST vectors. It agrees with 270 records from the pinned reference of its draft.

The nightly run takes all of these. Pull requests leave out 168 slow cases of SLH-DSA. [How it is checked](lean-architecture.md) describes the other tests, and [section 07](../../docs/spec/07-testing-strategy.md) the exact scope.

The [changelog](../../CHANGELOG.md) says what changed, and the [issues](https://github.com/AbdelStark/sanguine/issues) what comes next.
