# Services and layers

A Blood function says in its signature which outside services it needs. The program that calls it chooses a layer for each one with `provide`. sanguine has three services.

## Marrow

All randomness comes in through one operation, `Marrow.draw`. It fills the whole buffer, or it fails and leaves the buffer zero.

| Layer | What it does |
|---|---|
| `Marrow.Live` | Asks the platform. If the platform cannot answer, the operation fails and nothing weaker takes its place |
| `Marrow.KatReplay` | Returns bytes from a script. It fails if the purpose or the length differs from what the script expects |

`Marrow.ReplayControl` belongs to the second layer. `feed` adds a segment, `remaining` counts what is left, and `log` lists the draws.

> [!WARNING]
> `Marrow.KatReplay` is a test layer. Whoever knows the script knows the key. Use it for nothing but tests.

The second layer is why the official test vectors can check the same code that applications call. The library has no test-only branch. [Replay in the playground](../playground.html#replay) lets you write a script yourself. Design: [RFC-0005](../../docs/rfcs/RFC-0005-marrow-entropy-service.md).

## Assay

Malformed public input is refused in the constructors that turn bytes into typed values, and only there. They call `Assay.reject`.

| Layer | What the caller learns |
|---|---|
| `Assay.Strict` | The class of the problem: length, encoding, range or structure |
| `Assay.Audit` | The detail, and a log of at most 1,024 entries |

`Assay.AuditControl` belongs to the second layer: `drain` empties the log and `count` gives its length. A layer decides how much is reported. It cannot decide to accept the input.

ML-KEM decapsulation is a special case. FIPS 203 requires it to return a different secret for a bad ciphertext, without an error. That function does not declare `Assay`, so it has no way to report the difference. Design: [RFC-0006](../../docs/rfcs/RFC-0006-assay-rejection-service.md).

## VeinState

SHRINCS signs with one-time keys. If one of them signs twice, an observer can forge. `VeinState` owns the counter of each key and has two operations:

1. `enroll` creates the record of a new key. It never resets an existing one.
2. `reserve` gives out the next position. The layer stores the new counter before it answers.

If the record is missing, uncertain or used up, the signer takes the stateless path. The signature is longer and still valid.

| Layer | What it keeps |
|---|---|
| `VeinState.Volatile` | Records in memory. For tests, demonstrations and the playground |
| `VeinState.Absent` | Nothing. Every signature is stateless |

`VeinState.VolatileControl` belongs to the first layer and injects faults: `lose`, `mark_uncertain`, `exhaust`, `fail_next_write`, `seek` and `peek`. [The playground](../playground.html#counter) has a button for each.

Version 0.1 has no durable layer. A program that must keep the counter on disk writes its own, and the [conformance kit](../../docs/rfcs/RFC-0013-veinstate-and-safe-fallback.md#layer-conformance-kit) tests it. Design: [RFC-0013](../../docs/rfcs/RFC-0013-veinstate-and-safe-fallback.md).

## Capability rows

This table is a contract. A gate compares it with the output of the compiler on every pull request.

| Function | Type bounds | `needs` | `fails` |
|---|---|---|---|
| `sanguine.marrow.keygen` | `P: pulse.Encoding + pulse.Scheme` | `Marrow` | `marrow.Error`, `sanguine.Fault` |
| `sanguine.marrow.keygen_vein` | `P: pulse.Encoding + clot.VeinProfile` | `Marrow`, `VeinState` | `marrow.Error` |
| `sanguine.pulse.transfuse` | `P: Encoding + KemProfile` | `Marrow` | `marrow.Error`, `sanguine.Fault` |
| `sanguine.pulse.absorb` | `P: Encoding + KemProfile` | none | `sanguine.Fault` |
| `sanguine.clot.seal` | `P: pulse.Encoding + SigProfile` | `Marrow` | `marrow.Error`, `sanguine.Fault` |
| `sanguine.clot.seal_deterministic` | `P: pulse.Encoding + SigProfile` | none | `sanguine.Fault` |
| `sanguine.clot.seal_vein` | `P: pulse.Encoding + VeinProfile` | `Marrow`, `VeinState` | `marrow.Error`, `sanguine.Fault` |
| `sanguine.clot.verify` | `P: pulse.Encoding + VerifyProfile` | none | none |
| `pulse.PublicKey.from_bytes`, `pulse.SecretKey.from_bytes` | `P: Encoding` | `Assay` | `assay.Rejected` |
| `pulse.Ciphertext.from_bytes` | `P: Encoding + KemProfile` | `Assay` | `assay.Rejected` |
| `clot.Signature.from_bytes` | `P: pulse.Encoding + VerifyProfile` | `Assay` | `assay.Rejected` |
| `clot.Context.from_bytes`, `clot.Structure.unbalanced`, `clot.Structure.balanced` | none | `Assay` | `assay.Rejected` |
| Every `to_bytes`, `as_bytes`, `expose`, `retire`; `dialysis.scrub*`; `dialysis.ct_*` | as declared | none | none |
| `pulse.ProfileId.from_code`, `pulse.sizes_of`, `clot.Context.empty`, `clot.Structure.capacity`, `assay.Rejection.class`; `dialysis.WholeBlood.zeroed`, `from_bytes`, `len`, `expose_mut`, `fill` | none | none | none |

Three things follow from the rows alone:

- `pulse.absorb` and `clot.verify` cannot call `Assay`. They have no way to say why an input is bad.
- No stable function needs `VeinState` except the two entry points of SHRINCS.
- No function needs a clock, the file system or the network.
