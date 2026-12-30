# Services and layers

A Blood function says in its signature which outside services it needs. The program that calls it chooses a layer for each one. sanguine is designed around three services.

> [!NOTE]
> This page describes the design. The WebAssembly module already asks its host for entropy. The three services are not in the library yet.

## Marrow, for entropy

All randomness comes in through one operation, `Marrow.draw`. It fills the whole buffer, or it fails and leaves the buffer zero.

| Layer | What it does |
|---|---|
| `Marrow.Live` | Asks the platform. If the platform cannot answer, the operation fails and nothing weaker takes its place |
| `Marrow.KatReplay` | Returns bytes from a script. It fails if the purpose or the length differs from what the script expects |

The second layer is why the official test vectors can check the same code that applications call. The library has no test-only branch. Design: [RFC-0005](../../docs/rfcs/RFC-0005-marrow-entropy-service.md).

## Assay, for rejected input

Malformed public input is refused in the constructors that turn bytes into typed values, and only there.

| Layer | What the caller learns |
|---|---|
| `Assay.Strict` | The class of the problem: length, encoding, range or structure |
| `Assay.Audit` | The detail, and a bounded log |

A layer decides how much is reported. It cannot decide to accept the input.

ML-KEM decapsulation is a special case. FIPS 203 requires it to return a different secret for a bad ciphertext, without an error. In sanguine that function does not declare `Assay`, so it has no way to report the difference. Design: [RFC-0006](../../docs/rfcs/RFC-0006-assay-rejection-service.md).

## VeinState, for counters

SHRINCS can sign with one-time keys. If one of them signs twice, an observer can forge signatures. `VeinState` owns the counter of each key:

1. The signer reserves a position. The layer stores the new counter before it answers.
2. The position arrives as a linear `LeafToken`, which can be used once.
3. If the state is missing, uncertain or used up, the signer takes the stateless path. The signature is longer and still valid.

Design: [RFC-0013](../../docs/rfcs/RFC-0013-veinstate-and-safe-fallback.md).
