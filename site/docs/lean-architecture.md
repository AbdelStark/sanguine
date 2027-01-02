# How it is checked

Every scheme exists twice: once in Blood, to be used, and once in Lean 4, to be read next to the standard. Four separate checks connect the two with the standard. A mistake has to slip through every check that covers it:

1. The Lean models have to pass the official vectors.
2. Selected properties of the models are proved.
3. The Blood code has to equal the models byte for byte, on recorded traces and on random inputs.
4. The Blood code has to pass the official vectors too.

Nothing translates Blood to Lean. So a theorem is about a model, and only tests carry it over to the library.

## Models

The package `spec/` has an executable model of every hash function, of both rings and their transforms, of all four schemes, and of the state of the SHRINCS signer. It uses nothing outside the Lean core distribution. The models are slow, and written to be compared with the standard line by line.

Each claim rests on something different:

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

Every function in Lean is deterministic, so "decapsulation is deterministic" alone would say nothing. The theorem says more: there are exactly two possible results, and comparing two whole ciphertexts decides between them.

```lean
theorem mlkem_decaps_deterministic (p : MlKem.Params) (dk c : ByteArray) :
    MlKem.decapsInternal p dk c =
      (MlKem.reencrypt p dk c).map fun c' =>
        if c' = c then MlKem.acceptKey p dk c else MlKem.rejectKey p dk c
```

Two rules keep the proofs honest. A theorem may depend only on `propext`, `Classical.choice` and `Quot.sound`, the three standard axioms of Lean. And the ways to skip a proof, such as `sorry`, `native_decide` and `axiom`, are banned in every file. A gate checks both on every change, and [its report](../data/axioms.json) is published with this site.

## Traces

A trace records a point inside a computation, such as the output of a transform or the hint of a signature, with its inputs and its output. Lean writes the records. The Blood code replays them, native and as WebAssembly. When the two disagree, the trace names the step that caused it, not only the wrong result at the end. [RFC-0016](../../docs/rfcs/RFC-0016-traces-and-differential-conformance.md) lists the points.

## What the proofs do not say

- That the models transcribe the standards. The evidence is vectors and review.
- That Blood equals the models. The evidence is finitely many traces and vectors.
- That the tree form of the transforms equals the loops of the standards on all inputs. The evidence is a test and the vectors.
- Anything about multiplication in the transform domain, the hash functions, ML-DSA, SLH-DSA or the cryptographic strength of any scheme.
- That the compiled executable computes the definitions.
- That `seal_vein` implements the model of the signer. The evidence is the replay of scripts.
- Anything about a store that is replaced or rolled back.
- Anything about timing.
