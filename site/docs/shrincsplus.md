# ShrincsPlusRef

This profile is experimental. It is outside all stability tiers, and it may change or disappear in any release.

It sits in a slot that sanguine keeps for other members of the SHRINCS family. It joins the stateful half of SHRINCS, unchanged, to the reference parameter set of the [shrincspl.us](https://shrincspl.us) challenge contract.

## What it is not

- It is not a challenge submission, and the contract has not accepted it.
- It is not byte-compatible with a challenge artefact. The contract uses keys of 32 and 16 bytes and messages of 32 bytes. This profile uses the key layout, the context and the indicator byte of BIP-363.
- It is not a security claim. The contract aims at 127 bits after 2^40 signatures. sanguine has not evaluated this parameter set and claims no NIST category for it.

## The pin

The contract is `github.com/Layr-Labs/shrincs.golf` at commit `717265a6f14290c18a60cbd96e591e47cb477032`. No file of it is in this repository. [RFC-0014](../../docs/rfcs/RFC-0014-shrincsplus-profile-slot-and-checker.md#contract-pin) lists the constants that were copied and the hashes of their files.

## Sizes and costs

| Quantity | SHRINCS | ShrincsPlusRef |
|---|---|---|
| Hypertree: `h`, `d`, `h'` | 45, 5, 9 | 40, 5, 8 |
| FORS: `a`, `k` | 13, 10 | 16, 9 |
| Winternitz `w` | 16 | 64 |
| Stateless signature | 5,777 bytes | 5,025 bytes |
| Stateful signature | 548 to 4,615 bytes | the same |
| Public key, secret key, seed | 48, 82, 48 bytes | the same |
| Verification, stateful, in SHA-256 compressions | 255 to 509 | 255 to 509 |
| Verification, stateless, in SHA-256 compressions | 467 to 2,792 | 865 to 7,480 |

Signing on the stateless path costs about 3.7 million hash calls by the [cost model](../../docs/spec/08-performance-budget.md#cost-model-for-hash-based-schemes). The contract's own budget, `BUDGET_SIGN`, is 3,744,996 compressions. These counts come from formulas, for a message of 32 bytes and an empty context. They are not measured.

## The checker

`sanguine-harness golf` checks verification vectors for size, for the agreement of three implementations, and against the inequality of the contract: `5024 * compressions <= 4121 * signature bytes`.

```sh
blood build sanguine.assay.harness.main -o sanguine-harness
./sanguine-harness golf vectors/shrincs/golf.ndjson --report golf-report.json
```

It exits with 0 if every enforced check holds, with 1 if one fails and with 2 if it could not run. Its report for the committed vectors:

| Profile | Path | Enforced | Records | In scope | Within | Above the ceiling | Least compressions | Most compressions |
|---|---|---|---|---|---|---|---|---|
| SHRINCS | stateful | yes | 13 | 13 | 13 | 0 | 255 | 509 |
| SHRINCS | stateless | yes | 17 | 17 | 17 | 0 | 1,457 | 1,697 |
| ShrincsPlusRef | stateful | yes | 4 | 4 | 4 | 0 | 255 | 257 |
| ShrincsPlusRef | stateless | no | 17 | 17 | 1 | 16 | 3,826 | 4,708 |

The last row is reported and not enforced. The ceiling of the contract is the average of this very parameter set, and the contract applies it to every run. So most honest signatures are above it: by the model, about 40 percent are within.

## Overlap with SHRINCS

The stateful half and the key layout are the same, so some bytes fit both profiles:

| Bytes of ShrincsPlusRef, imported as SHRINCS | Result |
|---|---|
| Secret key | Refused, because the stateless root differs |
| Public key | Accepted, because BIP-363 keys carry no profile |
| Stateless signature | Not valid, because the length is wrong |
| Stateful signature | Valid, because the computation is identical |

An application that uses both must store the profile code next to the key. Both keys made from one seed also share one counter record, so they never sign with the same leaf.

## Is AD-4 met?

AD-4 is the item of the admission checklist that asks for equal vectors from two independent implementations. It is met for the bytes: the Lean model and the pinned BIP-363 reference, run with this parameter set, give the same keys, signatures and verdicts. No implementation outside of this project signs with this set in the format of BIP-363.

## The slot

An occupant is data. It adds a marker type, one parameter record, vectors and this page. It adds no engine code.

| Rule | In short |
|---|---|
| XP-1 | It has its own type and its own code, so its keys do not fit another profile |
| XP-2 | It adds data only |
| XP-3 | It changes no byte of the SHRINCS baseline |
| XP-4 | It is marked as experimental everywhere |
| XP-5 | The first byte and the length of a signature identify the path |
| XP-6 | Keys from one seed share one counter |
| XP-7 | A retired code is never given out again |
