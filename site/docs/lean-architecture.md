# The Lean package

`spec/` is a Lean 4 package with no dependency outside the Lean core distribution. It has three jobs: it is the reference for outputs, the home of the proofs, and the generator of traces.

## Models

Executable models exist for SHA-2, SHA-3, SHAKE, HMAC and MGF1, for the two rings and their transforms, for ML-KEM, ML-DSA, SLH-DSA and SHRINCS, and for the state of the SHRINCS signer. They are written to be read next to the standard, not to be fast.

Each claim about them rests on something else:

| Claim | Established by | What is trusted |
|---|---|---|
| A required theorem holds of the Lean definitions | The Lean kernel checks the proof | The kernel, including its arithmetic for `decide +kernel`, and three axioms |
| The executable computes those definitions | The Lean compiler | The compiler and its runtime. This is not proven |
| The definitions transcribe the standards | Official vectors, and review | The coverage of the vectors |
| Blood equals the definitions | Traces, fuzzing and known answers | Finitely many inputs |

## Theorems

There are eight, in the namespace `Sanguine.Proofs`.

| Theorem | Statement |
|---|---|
| `ntt_inverse_3329` | For every polynomial `f` of the ring of ML-KEM, `intt3329 (ntt3329 f) = f` |
| `ntt_inverse_8380417` | The same for the ring of ML-DSA |
| `mlkem_decaps_deterministic` | Decapsulation equals a stated function of the parameters, the key and the ciphertext. See below |
| `mlkem_implicit_rejection` | If encrypting again succeeds with `c' ≠ c`, decapsulation returns `J(z ‖ c)` |
| `shrincs_counter_monotonic` | Along any sequence of events from the empty store, the counters issued for a key strictly increase |
| `shrincs_no_reuse` | The same list of counters has no duplicate |
| `shrincs_fallback_on_degraded` | A missing, uncertain or exhausted record gives the stateless path. The exact statement has [three parts](../../docs/rfcs/RFC-0015-lean-spec-architecture-and-proofs.md#signer-model-and-state-theorems) |
| `shrincs_leaf_select_injective` | Leaf selection is defined exactly on counters below the capacity, and is injective there |

Every Lean function is deterministic, so a bare statement of determinism would be empty. The theorem about decapsulation says more: the result is one of exactly two keys, and one equality of whole ciphertexts selects it.

```lean
theorem mlkem_decaps_deterministic (p : MlKem.Params) (dk c : ByteArray) :
    MlKem.decapsInternal p dk c =
      (MlKem.reencrypt p dk c).map fun c' =>
        if c' = c then MlKem.acceptKey p dk c else MlKem.rejectKey p dk c
```

Two rules keep the proofs honest. AX-1: a required theorem may depend only on `propext`, `Classical.choice` and `Quot.sound`. AX-2: `sorry`, `native_decide`, `bv_decide`, `axiom`, `unsafe` and a few more constructs are banned in every file. The gate `tools/gate/axioms` checks both on every change, and [its report](../data/axioms.json) is published with this site.

## Traces

No tool translates Blood to Lean. Four independent steps connect them, and a defect must survive all four:

1. The models are checked against the official vectors.
2. Selected properties of the models are proved.
3. Blood is compared with the models, byte for byte, on traces and on random inputs.
4. Blood is checked against the official vectors.

A trace record names a point inside a computation, such as the output of a transform or the hint of a signature, with its inputs and its output. Lean writes the records, and the Blood harness replays them. So a difference is found at the step that caused it, not at the end. `sanguine.wasm` replays the same files. [RFC-0016](../../docs/rfcs/RFC-0016-traces-and-differential-conformance.md) lists the points.

## What the proofs do not say

- That the models transcribe the standards. The evidence is vectors and review.
- That Blood equals the models. The evidence is finitely many traces and vectors.
- That the tree form of the transforms equals the loops of the standards on all inputs. The evidence is a test and the vectors.
- Anything about multiplication in the transform domain, the hash functions, ML-DSA, SLH-DSA or the cryptographic strength of any scheme.
- That the compiled executable computes the definitions.
- That `seal_vein` implements the model of the signer. The evidence is the replay of scripts.
- Anything about a store that is replaced or rolled back.
- Anything about timing.

A theorem is about a model. It is not a theorem about the library.
