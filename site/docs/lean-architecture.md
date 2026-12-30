# The Lean package

`spec/` is a Lean 4 package with no dependency outside the Lean core distribution. It has three jobs: it is the reference for outputs, the home of the proofs, and the generator of traces.

## What is there today

Executable models of the hash functions: SHA-256, SHA-512, SHA-3, SHAKE, HMAC and MGF1. The models of the schemes come next.

## How it will be connected to the Blood code

No tool translates Blood to Lean. The argument has steps of different kinds:

1. The models are checked against the official test vectors.
2. Selected properties of the models are proved.
3. The Blood code is compared with the models, byte for byte, on many inputs.

Steps 1 and 3 are tests. A theorem about a model is not a theorem about the library.

## The required theorems

All eight are proved. The gate `tools/gate/axioms` checks them on every change, and it accepts only three standard axioms.

| Theorem | What it says |
|---|---|
| `ntt_inverse_3329` | The transform of ML-KEM can be undone |
| `ntt_inverse_8380417` | The same for ML-DSA |
| `mlkem_decaps_deterministic` | Decapsulation always gives the same answer for the same input |
| `mlkem_implicit_rejection` | A bad ciphertext gives the rejection secret |
| `shrincs_counter_monotonic` | The counter never goes back |
| `shrincs_no_reuse` | No counter is used twice |
| `shrincs_fallback_on_degraded` | Without a sound state, the signer uses the stateless path |
| `shrincs_leaf_select_injective` | Different counters select different leaves |

[RFC-0015](../../docs/rfcs/RFC-0015-lean-spec-architecture-and-proofs.md) has the exact statements, and [what they leave out](../../docs/rfcs/RFC-0015-lean-spec-architecture-and-proofs.md#what-is-not-proven).
