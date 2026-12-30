# 05 — Observability

sanguine is a library with no network, no clock and no log sink. This section defines what can be
observed about its behaviour, through which channel, by whom, and what must never be observable.

## Model

The library emits nothing on its own. Every observation comes through one of six channels:

1. **Return values** of facade functions.
2. **Control services** of the diagnostic layers (`Marrow.KatReplay`, `Assay.Audit`,
   `VeinState.Volatile`).
3. **Reports** written by the conformance harness and the Lean oracle.
4. **Benchmark documents** written by the benchmark runners.
5. **CI job summaries** assembled from the reports.
6. **The playground**, which displays channels 1 and 2 for one Wasm session.

There is no logging framework, no metrics endpoint and no tracing hook in library code. Adding one
would require a capability on functions that PRD FR1 requires to have none.

## Invariants

| Id | Invariant |
|---|---|
| OB-1 | No channel carries secret key bytes, seeds, shared secrets, signing randomness or values derived from them, except where the channel's purpose is to return that value to its owner (for example `SecretKey.expose`) or to replay test vectors (`Marrow.ReplayControl.log` returns offsets and lengths, not bytes). |
| OB-2 | Under the production-shaped layers (`Marrow.Live`, `Assay.Strict`) the only information about a rejected input is its `Class`. |
| OB-3 | Observation never changes a cryptographic output. Swapping `Assay.Strict` for `Assay.Audit` changes what is recorded, not what is accepted, computed or returned. |
| OB-4 | Conformance artefacts are deterministic: a report generated twice from the same inputs is byte-identical. They contain no timestamps, host names or absolute paths. Benchmark documents are exempt and carry runner metadata by design. |
| OB-5 | Every failure report contains what is needed to reproduce it: suite, profile, case id, seed and the command line. |

OB-3 is checked by a property test that runs each facade operation under both Assay layers and
both Marrow layers with identical scripted randomness and compares outputs
([07 — Testing strategy](07-testing-strategy.md#named-tests)).

## Signals

### Return values

| Signal | Carrier | Meaning |
|---|---|---|
| Signing path | `clot.Sealed<P>.path` | `Stateful { counter }` or `Stateless { reason }` with `reason` in `Missing`, `Uncertain`, `Exhausted`, `OutOfRange`. This is how a caller, a test or the playground sees that a fallback happened |
| Enrolment outcome | Not returned by `marrow.keygen_vein`. Visible as the path of the first `seal_vein` call, and through `VolatileControl.peek` in tests | Whether the new key has stateful capacity in the provided store |
| Rejection class | `assay.Rejected.class` | Category of a malformed input |
| Rejection detail | `assay.Rejected.detail` | Present only under `Assay.Audit` |
| Entropy failure | `marrow.Error` | Which draw failed and why |
| Fault site | `sanguine.Fault` | Which bounded loop gave up |

### Control services

Control services exist only on diagnostic layers. A program that provides `Marrow.Live` and
`Assay.Strict` has no control service in scope and cannot call one; this is a compile-time fact.

| Service | Operation | Returns | Use |
|---|---|---|---|
| `Marrow.ReplayControl` | `feed(purpose, bytes)` | nothing | Script the next draw |
| | `remaining()` | `u64` | Bytes left in the script; a known-answer case asserts `0` after the operation (no under-consumption) |
| | `log()` | `Vec<Draw>` where `Draw { purpose, len, offset }` | The ordered draw sequence, compared with the schedule in the Lean model (trace point `marrow.draws`) |
| `Assay.AuditControl` | `drain()` | `Vec<Rejection>` | The retained rejections since the last drain, in order: at most `AUDIT_CAPACITY`. Resets the log and the count |
| | `count()` | `u64` | Number of rejections since the last drain, retained or not |
| `VeinState.VolatileControl` | `peek(key)` | `Option<u64>` | Next counter of an `Active` record, `.None` for any other key; used by reuse checks |
| | `lose`, `mark_uncertain`, `exhaust`, `fail_next_write`, `seek` | nothing or `bool` | Fault injection and forward positioning |

### Conformance reports

| Report | Producer | Schema | Content |
|---|---|---|---|
| Known-answer report | `sanguine-harness kat`, `sanguine-spec kat`, Node host for Wasm | `sanguine.kat-report/v1` | Per directory and parameter set: counts of `passed`, `failed`, `skipped_by_scope`; per failure: group, case, first differing byte offset |
| Differential report | `sanguine-harness check`, Node host for Wasm | `sanguine.diff-report/v1` | Per suite and trace point: records checked, mismatches; per mismatch: trace point, case, seed, first differing offset and, for signatures, the component containing that offset |
| Checker report | `sanguine-harness golf` | `sanguine.golf-report/v1` | Per profile and path: whether the contract inequality is enforced or only reported, and the counts within and above the ceiling. Per vector: signature length, validity under each implementation, compression count, inequality margin |
| Gate output | `tools/gate/*` | text, one violation per line as `path:line: gate: message`; the message starts with the rule id where the rule has one | What violated which rule |

Schemas are defined in [03 — Data model](03-data-model.md#artefact-schemas) and locked by
[RFC-0016](../rfcs/RFC-0016-traces-and-differential-conformance.md),
[RFC-0017](../rfcs/RFC-0017-kat-harness-and-vector-provenance.md) and
[RFC-0014](../rfcs/RFC-0014-shrincsplus-profile-slot-and-checker.md).

Coverage is itself observable: the differential report lists every trace point in the catalogue
with its record count, and a point with zero records fails the job. This prevents a trace point
from silently dropping out of the generator.

### Benchmark documents

`sanguine.bench/v1` documents carry, per case: operations per second, median and p95 latency,
iteration counts, byte sizes, memory figures (native: heap bytes allocated per operation and peak
resident set size; Wasm: linear-memory size), stack peak where available, and for the
Wasm target the module size raw and gzipped. Each document carries runner metadata: commit,
toolchain versions, target, runner label, CPU model string where the platform exposes it, and Node
version for Wasm runs. Defined in [RFC-0019](../rfcs/RFC-0019-benchmark-harness-and-schema.md).

### CI job summaries

Each CI job writes a Markdown summary assembled from the reports above.

| Job | Summary content |
|---|---|
| `lean` | Build result; the axiom list for each required theorem; golden-trace diff result |
| `blood` | Test counts from `blood --json test`; lint findings |
| `gates` | One line per gate: pass or the list of violations |
| `negative` | One line per fixture: expected diagnostic code, observed code |
| `kat` | Table per standard and parameter set: passed, failed, skipped by scope |
| `differential` | Seeds used, including every fresh seed; table per suite; reproduction command for any mismatch |
| `wasm` | Module size raw and gzipped; SHA-256 of the module; parity result |
| `bench` | Size gate result; table of timing changes against the baseline with warnings above the threshold |
| `site` | Link-check and worker-protocol test results |

Every fresh differential seed is printed in the summary of every run, passing or failing, so that
a later investigation can rerun it.

### Playground

The playground shows, for the current session: the selected layers; the draw log of each
operation under `Marrow.KatReplay` (the live layer keeps none); the audit log when Assay is in
Audit mode; the signing path and counter for SHRINCS; the next counter of the volatile store;
elapsed time per operation; the SHA-256 of the loaded module and its commit. Defined in
[RFC-0020](../rfcs/RFC-0020-site-docs-and-playground.md).

## What is never recorded

- Bytes drawn through `Marrow.Live`. The live layer has no control service and no log.
- Secret keys, seeds and shared secrets in any report. Known-answer vectors contain test secrets by
  nature; reports refer to them by case id and never copy them.
- Message contents in the audit log. `Rejection` variants carry lengths, small indices and public
  header bytes only (AS-4).
- Anything about site visitors. The site has no analytics, no cookies and makes no network request
  after its own static assets are loaded.

## Diagnosing a failure

| Symptom | First signal | Next step |
|---|---|---|
| Known-answer case fails | Report entry with first differing offset | Run `sanguine-spec kat` on the same file: if Lean also fails, the model or the field mapping is wrong; if Lean passes, replay the case's trace records to find the first diverging kernel |
| Differential mismatch at an inner trace point | Mismatch entry naming the point | The named kernel is wrong for that input; the record is a self-contained unit test |
| End-to-end mismatch with all inner points passing | Mismatch entry with component name | The fault is in composition code between kernels: encoding, ordering, domain separation |
| `Marrow.Error.Mismatch` in a known-answer case | Draw log | Draw schedule in Blood differs from the vector's fields; compare with the schedule table in [RFC-0005](../rfcs/RFC-0005-marrow-entropy-service.md) |
| Unexpected stateless signature | `Sealed.path.reason` | `Missing`: no record for the key in this store, or a lost one; `Uncertain` or `Exhausted`: store degraded; `OutOfRange`: store ahead of capacity |
| Wasm parity fails where native passes | `wasm` job summary | A target-specific defect: integer width, endianness helper or toolchain code generation; reduce with the failing trace record through `sg_trace_point` |

## Open items

None. Schema details are owned by the RFCs cited above.
