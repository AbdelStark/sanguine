# Services and layers

A function in Blood says in its signature what it needs from outside. Whoever calls it picks the provider, called a layer, with `provide`. sanguine has three such services: randomness, refusals and counters.

## Marrow

`Marrow` is where random bytes come from. It has one operation, `draw`, which fills the whole buffer or fails and leaves it zero.

| Layer | What it does |
|---|---|
| `Marrow.Live` | Asks the operating system or the browser. If that fails, the call fails. There is no weaker source to fall back to |
| `Marrow.KatReplay` | Returns bytes that a test wrote down. It fails if the library asks for anything the script does not expect |

The library cannot tell the two apart. That is the point: the official test vectors fix the random bytes, and they check the same code that applications call.

Tests control the script with `Marrow.ReplayControl`: `feed` adds bytes, `remaining` counts what is left, and `log` lists what was drawn. [The playground](../playground.html#replay) lets you write a script yourself.

> [!WARNING]
> `Marrow.KatReplay` is for tests only. Whoever knows the script knows the key.

Design: [RFC-0005](../../docs/rfcs/RFC-0005-marrow-entropy-service.md).

## Assay

`Assay` decides what you learn when input is refused. Refusal happens in one kind of place only: the constructors that turn bytes into typed values, such as `PublicKey.from_bytes`.

| Layer | What the caller learns |
|---|---|
| `Assay.Strict` | The kind of problem: length, encoding, range or structure |
| `Assay.Audit` | The detail as well, and a log of up to 1,024 entries |

Neither layer can accept what the constructor refused. `Assay.AuditControl` reads the log: `drain` empties it and `count` gives its length.

ML-KEM decapsulation is different. For a damaged ciphertext of the right length, FIPS 203 wants another secret and no error. An error would tell an attacker something. So `pulse.absorb` does not declare `Assay`, and has no way to report the difference. Design: [RFC-0006](../../docs/rfcs/RFC-0006-assay-rejection-service.md).

## VeinState

A SHRINCS key holds many one-time keys. If one of them signs twice, an observer can forge signatures. `VeinState` keeps count, with two operations:

1. `enroll` starts the record of a new key. It never resets an existing one.
2. `reserve` hands out the next one-time key. It stores the new count first and answers second, so a crash wastes a key instead of using it twice.

If the record is missing, uncertain or used up, the signer does not guess. It signs on a path that needs no counter. That signature is longer, and just as valid.

| Layer | What it keeps |
|---|---|
| `VeinState.Volatile` | Counters in memory, gone when the program ends. For tests and demonstrations |
| `VeinState.Absent` | Nothing. Every signature is stateless |

Version 0.1 has no layer that survives a restart. If you need one, write it, and let the [conformance kit](../../docs/rfcs/RFC-0013-veinstate-and-safe-fallback.md#layer-conformance-kit) test it.

To see what happens when a counter breaks, use `VeinState.VolatileControl`. It can `lose` the record, `mark_uncertain`, `exhaust` it, make the next write fail or `seek` forward. [The playground](../playground.html#counter) has a button for each. Design: [RFC-0013](../../docs/rfcs/RFC-0013-veinstate-and-safe-fallback.md).

## Capability rows

What each public function asks for and how it can fail. A gate compares this table with the compiler on every pull request.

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

You can read three facts from it without opening the code:

- `pulse.absorb` and `clot.verify` have no way to say why an input is bad.
- Only the two SHRINCS functions touch a counter.
- Nothing needs a clock, the file system or the network.
