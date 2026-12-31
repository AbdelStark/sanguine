# RFC-0019: Benchmark Harness and Schema

- Status: Accepted
- Authors: AbdelStark
- Created: 2026-12-30
- Target milestone: v0.1-M6 Benchmarks, docs, playground

## Summary

sanguine measures itself with a runner owned by this repository. A fixed catalogue of 72 cases
runs with fixed warmup and iteration counts, once per operating-system process, five times per
case, on the native target and through `sanguine.wasm` under Node. Both targets write one
`sanguine.bench/v1` JSON document. Byte sizes, deterministic outputs and the growth of the
compressed module are gates; timing is reported with median and interquartile range and can only
warn. This RFC fixes the runner architecture, the case catalogue, the fixtures, the metric
definitions, the document schema, the baseline files and the regression policy.

## Motivation

PRD section 3, FR9 requires operations per second, median and p95 latency, peak stack and
linear-memory bytes, signature and ciphertext sizes and the gzipped module size, measured with
fixed warmup and iteration counts and emitted as versioned JSON for CI summaries and the site.
PRD section 6 names the obstacle: shared CI runners are noisy, so timing must not block a merge
while correctness and size must.

Three things make an own runner necessary. The toolchain's benchmark command chooses iteration
counts by elapsed time. The Wasm target has no clock inside the module. And the published numbers
must be comparable from run to run, which requires that every run performs exactly the same work.

## Goals

- Fixed counts per case class, identical work in every run and on both targets.
- One schema, one statistics implementation, one catalogue file.
- Hard gates only on facts that do not depend on the machine: sizes, output equality, module size.
- Timing changes surfaced as warnings with enough context to judge them.
- No benchmark-only code path in the library.

## Non-Goals

- Comparing sanguine with other implementations, or publishing a ranking.
- Timing gates, performance targets, or absolute time budgets
  ([08 — Performance budget](../spec/08-performance-budget.md)).
- Browser-side timing. The playground shows elapsed time per call; it is not a benchmark.
- Side-channel measurement. Nothing here supports a constant-time claim.
- Measuring peak stack on native in 0.1.

## Proposed Design

### Components

| Path | Kind | Role |
|---|---|---|
| `bench/` (`*.blood`, `package.blood`) | Blood package `sanguine.bench`, binary `sanguine-bench`, capabilities `[.Fs, .Stdio, .Env, .Clock]`, no `ffi` | Native case runner: one case, one repeat, one process |
| `bench/cases.json` | Data | The catalogue: case ids, group, profile, class, `pr` flag, `experimental` flag; the class counts; expected sizes |
| `bench/host/run.mjs` | Node 24 ES module | Orchestrator for both targets: spawns case processes, aggregates, validates, applies the gates, writes the document |
| `bench/host/case.mjs` | Node 24 ES module | Wasm case runner; uses `tools/wasm-host/sanguine.mjs` ([RFC-0018](RFC-0018-wasm-abi-and-build.md)) |
| `bench/host/stats.mjs` | Node 24 ES module | Quantiles and aggregation; the only statistics code |
| `bench/host/validate.mjs` | Node 24 ES module | The violations of a document against the schema |
| `bench/host/compare.mjs` | Node 24 ES module | Baseline comparison, module-size gate, cross-target check, summary table |
| `bench/schema/sanguine.bench.v1.schema.json` | JSON Schema | The schema below |
| `bench/baselines/native.json`, `bench/baselines/wasm32.json` | Committed documents | Reference for the module-size gate and the timing warnings |
| `bench/out/` | Ignored directory | Output of local and CI runs |

Schema validation uses one development dependency, the JSON Schema validator `ajv`, pinned to an
exact version with a lock file in `bench/host/`. It is never shipped.

### Why not `blood bench`

| Property of `blood bench` | Consequence |
|---|---|
| Calibrates the iteration count by time (`--min-ms`, `--warmup-ms`, `--samples`) | Violates the fixed-count requirement of FR9; two runs do different work |
| Runs functions of the form `bench_*(mut b: std.perf.Bencher) -> u64` with no `needs` clause | Setup that provides layers would sit inside the measured function |
| Uses the in-process clock | `std.perf.now_ns()` returns 0 on the Wasm target |
| Has its own output format | Not `sanguine.bench/v1` |

`blood bench` remains useful for local kernel work. No published number comes from it.

### Runner architecture

`run.mjs` reads the catalogue, and for each repeat 1 to 5, for each selected case in
catalogue order, starts one child process that runs that case once. The child prints one run
record. `run.mjs` aggregates the five records of each case, applies the gates, validates the
document and writes it. `compare.mjs` then reads a document and its baseline. Repeats are the
outer loop, so a slow drift of the machine spreads over all cases instead of landing on one.
`run.mjs` removes an older file at `--out` first and writes a document only when it exits 0.

| Program | Command line | Standard output | Exit codes |
|---|---|---|---|
| Native runner | `sanguine-bench --case ID --warmup W --iterations N`; `sanguine-bench --list` | One run record; or the case ids, one per line | 0; 1 an operation failed; 2 usage or unknown case |
| Wasm runner | `node bench/host/case.mjs --wasm FILE --case ID --warmup W --iterations N`; `--wasm FILE --case ID --stack`; `--list` | Same; with `--stack`, one line with the case and its `stack_peak_bytes` | Same; 2 also when the module does not load |
| Orchestrator | `node bench/host/run.mjs --target native\|wasm32 --plan pr\|full --out FILE [--bin FILE] [--wasm FILE]` | Progress lines | 0 document written and valid; 1 a gate failed; 2 usage, load failure, child exit 2 or invalid document |
| Comparison | `node bench/host/compare.mjs --baseline FILE --current FILE [--summary FILE]`; `node bench/host/compare.mjs --cross NATIVE WASM` | Markdown table | 0 pass, with or without warnings; 1 gate failed; 2 missing or invalid input |

Run record (one JSON line; internal to the harness, not a published format):

```json
{"case":"mlkem.768.keygen","warmup":20,"iterations":200,"batch":1,"samples_ns":[0],"output_hex":"00","sizes":{"public_key":1184,"secret_key":2400,"ciphertext":null,"shared_secret":null,"signature":null},"heap_bytes_per_op":0,"peak_rss_bytes":null,"linear_memory_bytes":null}
```

`samples_ns` has one entry per timed unit, in nanoseconds per operation: the case runner divides
the time of a batch by `batch`. `output_hex` is the output of the first measured iteration.
Several outputs are concatenated in the order of the export's parameters: public key then secret
key for `keygen` (the SHRINCS Key id is left out), ciphertext then shared secret for `transfuse`.
A verification case prints `01`. The values `0`, `"00"` and `null` above are placeholders, not measurements.

The measurement boundary differs by target and the documents say so:

| Target | Clock | What one sample covers |
|---|---|---|
| native | `std.perf.now_ns()` | The facade or kernel call on typed values. Keys and ciphertexts are imported during setup |
| wasm32 | `performance.now()` in Node, converted to nanoseconds | One export call: argument checks, import of keys through the constructors, the operation, encoding and copying of outputs |

Native and Wasm figures are never merged into one document, and no ratio between them is
published as a property of the library.

### Case classes

Counts depend on the class only ([08 — Performance budget](../spec/08-performance-budget.md)).

| Class | Warmup | Iterations | Timed unit | Samples per run | Members |
|---|---|---|---|---|---|
| `kernel` | 1,000 | 10,000 | Batch of 100 operations | 100 | Hash and transform cases |
| `fast` | 20 | 200 | One operation | 200 | ML-KEM and ML-DSA operations, all verification, SHRINCS stateful signing |
| `slow` | 1 | 5 | One operation | 5 | SLH-DSA `f` key generation and signing, SHRINCS key generation |
| `very_slow` | 0 | 2 | One operation | 2 | SLH-DSA `s` key generation and signing, SHRINCS stateless signing, the experimental profile |

Kernel operations are shorter than a reliable clock reading, so they are timed in fixed batches
and the batch time is divided by 100. Warmup iterations perform the same operation on the next
inputs of the fixture sequence and are not timed.

### Case catalogue

| Group | Case ids | Count | Class |
|---|---|---|---|
| `hash` | `hash.sha256`, `hash.sha512`, `hash.sha3_256`, `hash.sha3_512`, `hash.shake128`, `hash.shake256` | 6 | `kernel` |
| `ntt` | `ntt.3329.forward`, `ntt.3329.inverse`, `ntt.8380417.forward`, `ntt.8380417.inverse` | 4 | `kernel` |
| `mlkem` | `mlkem.<512\|768\|1024>.<keygen\|transfuse\|absorb>` | 9 | `fast` |
| `mldsa` | `mldsa.<44\|65\|87>.<keygen\|seal\|verify>` | 9 | `fast` |
| `slhdsa` | `slhdsa.<set>.<keygen\|seal\|verify>` for the 12 parameter sets, `<set>` as in `sha2-128s` | 36 | `verify`: `fast`. `keygen`, `seal`: `slow` for `f` sets, `very_slow` for `s` sets |
| `shrincs` | `shrincs.keygen`, `shrincs.seal.stateful`, `shrincs.seal.stateless`, `shrincs.verify.stateful`, `shrincs.verify.stateless` | 5 | `slow`, `fast`, `very_slow`, `fast`, `fast` |
| `shrincsplusref` | `shrincsplusref.keygen`, `shrincsplusref.seal.stateless`, `shrincsplusref.verify.stateless` | 3 | `very_slow`; `experimental: true` |

Totals: 72 cases; 10 `kernel`, 33 `fast`, 13 `slow`, 16 `very_slow`. The stateful path of the
experimental profile is not repeated, because it equals the baseline profile's.

| Plan | Used by | Cases | Repeats |
|---|---|---|---|
| `pr` | Pull requests | The 49 cases with `pr: true` | 5 |
| `full` | Pushes to `main`, the nightly workflow, a pull request labelled `bench-full` | All 72 | 5 |

A case has `pr: false` when its measured operation or its fixture setup runs a `very_slow`
operation: the 16 `very_slow` cases, the six SLH-DSA `s` verification cases and
`shrincs.verify.stateless`. Moving a case between plans is an edit of the catalogue; a case is
never removed from both ([08](../spec/08-performance-budget.md#ci-time-budgets)).

Operations per case kind:

| Kind | Native call | Wasm export |
|---|---|---|
| `keygen` | `marrow.keygen`; for SHRINCS `marrow.keygen_vein` with `Structure.balanced(8)` | `sg_keygen`; `sg_keygen_vein` |
| `transfuse`, `absorb` | `pulse.transfuse`, `pulse.absorb` on a fixture key pair and a valid ciphertext | `sg_transfuse`, `sg_absorb` |
| `seal` | `clot.seal` (hedged, with scripted randomness) | `sg_seal` |
| `seal.stateful` | `clot.seal_vein` on a key that `marrow.keygen_vein` enrolled in `VeinState.Volatile` | `sg_seal_vein` |
| `seal.stateless` | `clot.seal_vein` after `VolatileControl.lose` | `sg_seal_vein` after `sg_vein_fault` kind 1 |
| `verify` | `clot.verify` on a fixture signature; the result must be `true` | `sg_verify`; the status must be 0 |
| Cases `hash.*` | One-shot digest | `sg_hash` |
| Cases `ntt.*` | Transform in place | `sg_ntt` |

### Fixtures

All inputs are fixed functions of small integers, so that both runners produce them without a
shared file and without a hash function. Randomness is scripted through `Marrow.KatReplay`
([RFC-0005](RFC-0005-marrow-entropy-service.md)); no case uses live entropy.

| Fixture | Definition |
|---|---|
| Draw bytes | For purpose number `p` (selector table of [RFC-0018](RFC-0018-wasm-abi-and-build.md#selectors-and-records)) and the `k`-th draw of that purpose in the process, counting from 0: byte `i` is `(17·p + 29·k + 131·i) mod 256` |
| Message set | 16 messages of 32 bytes; byte `i` of message `j` is `(89·j + 131·i + 1) mod 256`. Iteration `t`, counting warmup iterations from 0, uses message `t mod 16` |
| Context | Empty |
| Keys | Generated during setup by key generation under `Marrow.KatReplay` |
| Ciphertext and signature fixtures | Produced during setup from the fixture key and message 0 |
| Hash input | Message 0. Outputs: 32, 64, 32, 64 bytes for the fixed digests, 32 for SHAKE128, 64 for SHAKE256. Each operation is one compression or one permutation |
| Transform input | Coefficient `i` is `(131·i + 1) mod q`. A transform works in place, so each operation of a batch has its own copy, made before the clock starts |
| SHRINCS key | `Structure.balanced(8)`: 256 leaves, enough for the 220 signatures of a `fast` run. Every stateful signature is at depth 8 and is 660 bytes long by the formula in [03 — Data model](../spec/03-data-model.md#shrincs-encodings) |

The fixed message set matters for ML-DSA: the number of rejection-loop rounds depends on the
message and the randomness, so fixed inputs give every run the same loop counts. Feeding the
script is setup and is not timed.

### Metrics

| Field | Definition |
|---|---|
| Per-run `median_ns`, `p95_ns` | Quantiles of the run's samples (per operation). `p95_ns` is `null` with fewer than 20 samples |
| Case `median_ns` | Median of the five per-run medians |
| Case `iqr_ns` | Third quartile minus first quartile of the five per-run medians |
| Case `p95_ns` | Median of the per-run `p95_ns` values, or `null` |
| `ops_per_sec` | `1e9 / median_ns` |
| `sizes` | Observed lengths in bytes of the outputs the case produces or consumes; `null` where not applicable |
| `memory.heap_bytes_per_op` | Native: growth of `std.perf.heap_bytes()` across the first measured iteration. This is the number of bytes allocated, an upper bound on the heap high-water mark of one operation. `null` on Wasm |
| `memory.peak_rss_bytes` | Native: `std.perf.peak_rss_bytes()` at the end of the process, median of five; `null` if the platform reports none, and on Wasm |
| `memory.linear_memory_bytes` | Wasm: `memory.buffer.byteLength` after the last iteration, maximum of five. The instance is fresh, so this is the high-water mark for the case, including static data and the shadow stack. `null` on native |
| `memory.stack_peak_bytes`, `memory.stack_peak_reason` | See [Stack peak](#stack-peak) |
| `fixture_digest` | SHA-256, computed by `run.mjs`, of the text `output_hex` of the first measured iteration |
| `module` | Wasm only: file size, size after `zlib.gzipSync` at level 9, SHA-256 |

Quantiles use the nearest-rank rule on the sorted samples: the `q` quantile of `n` values is the
value at position `ceil(q·n)`, counting from 1. One rule serves the median, the quartiles and p95.

RISK: PRD FR9 asks for peak memory figures, which for native suggests a heap peak, and `std.perf`
offers a cumulative allocation counter and a process-level peak, not a heap peak. Resolution: the
two fields above are reported under their exact meaning; a true heap peak is added as an optional
field if a later toolchain provides a counter.

### Document schema

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "title": "sanguine.bench/v1",
  "type": "object",
  "additionalProperties": false,
  "required": ["schema", "target", "plan", "repeats", "runner", "module", "cases"],
  "properties": {
    "schema": { "const": "sanguine.bench/v1" },
    "target": { "enum": ["native", "wasm32"] },
    "plan": { "enum": ["pr", "full"] },
    "repeats": { "const": 5 },
    "runner": {
      "type": "object",
      "additionalProperties": false,
      "required": ["commit", "blood", "node", "clang", "wasm_ld", "os", "arch", "cpu_model", "label", "started_at"],
      "properties": {
        "commit": { "type": "string", "pattern": "^[0-9a-f]{40}$" },
        "blood": { "type": "string" }, "node": { "type": "string" }, "os": { "type": "string" },
        "arch": { "type": "string" }, "label": { "type": "string" },
        "clang": { "type": ["string", "null"] }, "wasm_ld": { "type": ["string", "null"] },
        "cpu_model": { "type": ["string", "null"] },
        "started_at": { "type": "string", "format": "date-time" }
      }
    },
    "module": {
      "type": ["object", "null"],
      "additionalProperties": false,
      "required": ["bytes", "gzip_bytes", "sha256"],
      "properties": {
        "bytes": { "type": "integer", "minimum": 0 },
        "gzip_bytes": { "type": "integer", "minimum": 0 },
        "sha256": { "type": "string", "pattern": "^[0-9a-f]{64}$" }
      }
    },
    "cases": { "type": "array", "minItems": 1, "items": { "$ref": "#/$defs/case" } }
  },
  "$defs": {
    "ns": { "type": "number", "minimum": 0 },
    "ns_or_null": { "type": ["number", "null"], "minimum": 0 },
    "bytes_or_null": { "type": ["integer", "null"], "minimum": 0 },
    "case": {
      "type": "object",
      "additionalProperties": false,
      "required": ["id", "group", "profile", "class", "experimental", "warmup", "iterations", "batch", "ops_per_sec", "median_ns", "p95_ns", "iqr_ns", "runs", "memory", "sizes", "fixture_digest"],
      "properties": {
        "id": { "type": "string", "pattern": "^[a-z0-9_.-]+$" },
        "group": { "enum": ["hash", "ntt", "mlkem", "mldsa", "slhdsa", "shrincs", "shrincsplusref"] },
        "profile": { "type": ["string", "null"] }, "experimental": { "type": "boolean" },
        "class": { "enum": ["kernel", "fast", "slow", "very_slow"] },
        "warmup": { "type": "integer" }, "iterations": { "type": "integer" }, "batch": { "type": "integer" },
        "ops_per_sec": { "$ref": "#/$defs/ns" }, "median_ns": { "$ref": "#/$defs/ns" },
        "p95_ns": { "$ref": "#/$defs/ns_or_null" }, "iqr_ns": { "$ref": "#/$defs/ns" },
        "runs": {
          "type": "array", "minItems": 5, "maxItems": 5,
          "items": {
            "type": "object", "additionalProperties": false, "required": ["median_ns", "p95_ns"],
            "properties": { "median_ns": { "$ref": "#/$defs/ns" }, "p95_ns": { "$ref": "#/$defs/ns_or_null" } }
          }
        },
        "memory": {
          "type": "object", "additionalProperties": false,
          "required": ["heap_bytes_per_op", "peak_rss_bytes", "linear_memory_bytes", "stack_peak_bytes", "stack_peak_reason"],
          "properties": {
            "heap_bytes_per_op": { "$ref": "#/$defs/bytes_or_null" }, "peak_rss_bytes": { "$ref": "#/$defs/bytes_or_null" },
            "linear_memory_bytes": { "$ref": "#/$defs/bytes_or_null" }, "stack_peak_bytes": { "$ref": "#/$defs/bytes_or_null" },
            "stack_peak_reason": { "type": ["string", "null"] }
          }
        },
        "sizes": {
          "type": "object", "additionalProperties": false,
          "required": ["public_key", "secret_key", "ciphertext", "shared_secret", "signature"],
          "properties": {
            "public_key": { "$ref": "#/$defs/bytes_or_null" }, "secret_key": { "$ref": "#/$defs/bytes_or_null" },
            "ciphertext": { "$ref": "#/$defs/bytes_or_null" }, "shared_secret": { "$ref": "#/$defs/bytes_or_null" },
            "signature": { "$ref": "#/$defs/bytes_or_null" }
          }
        },
        "fixture_digest": { "type": "string", "pattern": "^[0-9a-f]{64}$" }
      },
      "allOf": [
        { "if": { "properties": { "class": { "const": "kernel" } } }, "then": { "properties": { "warmup": { "const": 1000 }, "iterations": { "const": 10000 }, "batch": { "const": 100 } } } },
        { "if": { "properties": { "class": { "const": "fast" } } }, "then": { "properties": { "warmup": { "const": 20 }, "iterations": { "const": 200 }, "batch": { "const": 1 } } } },
        { "if": { "properties": { "class": { "const": "slow" } } }, "then": { "properties": { "warmup": { "const": 1 }, "iterations": { "const": 5 }, "batch": { "const": 1 } } } },
        { "if": { "properties": { "class": { "const": "very_slow" } } }, "then": { "properties": { "warmup": { "const": 0 }, "iterations": { "const": 2 }, "batch": { "const": 1 } } } }
      ]
    }
  }
}
```

Example. Every `0`, every all-zero hexadecimal string and the timestamp are placeholders that show
the shape; they are not measurements. The sizes are the constants of
[03 — Data model](../spec/03-data-model.md#profile-sizes).

```json
{
  "schema": "sanguine.bench/v1",
  "target": "wasm32",
  "plan": "full",
  "repeats": 5,
  "runner": {
    "commit": "0000000000000000000000000000000000000000",
    "blood": "0.0.27", "node": "v24.0.0", "clang": "placeholder", "wasm_ld": "placeholder",
    "os": "linux", "arch": "x64", "cpu_model": null, "label": "ubuntu-24.04",
    "started_at": "2026-12-30T00:00:00Z"
  },
  "module": { "bytes": 0, "gzip_bytes": 0, "sha256": "0000000000000000000000000000000000000000000000000000000000000000" },
  "cases": [
    {
      "id": "mlkem.768.transfuse", "group": "mlkem", "profile": "ML-KEM-768", "class": "fast", "experimental": false,
      "warmup": 20, "iterations": 200, "batch": 1,
      "ops_per_sec": 0, "median_ns": 0, "p95_ns": 0, "iqr_ns": 0,
      "runs": [{ "median_ns": 0, "p95_ns": 0 }, { "median_ns": 0, "p95_ns": 0 }, { "median_ns": 0, "p95_ns": 0 }, { "median_ns": 0, "p95_ns": 0 }, { "median_ns": 0, "p95_ns": 0 }],
      "memory": { "heap_bytes_per_op": null, "peak_rss_bytes": null, "linear_memory_bytes": 0, "stack_peak_bytes": 0, "stack_peak_reason": null },
      "sizes": { "public_key": 1184, "secret_key": null, "ciphertext": 1088, "shared_secret": 32, "signature": null },
      "fixture_digest": "0000000000000000000000000000000000000000000000000000000000000000"
    },
    {
      "id": "slhdsa.sha2-128s.seal", "group": "slhdsa", "profile": "SLH-DSA-SHA2-128s", "class": "very_slow", "experimental": false,
      "warmup": 0, "iterations": 2, "batch": 1,
      "ops_per_sec": 0, "median_ns": 0, "p95_ns": null, "iqr_ns": 0,
      "runs": [{ "median_ns": 0, "p95_ns": null }, { "median_ns": 0, "p95_ns": null }, { "median_ns": 0, "p95_ns": null }, { "median_ns": 0, "p95_ns": null }, { "median_ns": 0, "p95_ns": null }],
      "memory": { "heap_bytes_per_op": null, "peak_rss_bytes": null, "linear_memory_bytes": 0, "stack_peak_bytes": 0, "stack_peak_reason": null },
      "sizes": { "public_key": null, "secret_key": 64, "ciphertext": null, "shared_secret": null, "signature": 7856 },
      "fixture_digest": "0000000000000000000000000000000000000000000000000000000000000000"
    }
  ]
}
```

`runner.commit` is the output of `git rev-parse HEAD`. `runner.label`, `runner.clang` and
`runner.wasm_ld` come from the environment variables `BENCH_LABEL`, `BENCH_CLANG` and
`BENCH_WASM_LD`, which the `bench` job sets. Without them the label is `local` and the two
versions are `null`. `runner.cpu_model` is the first model string of
`os.cpus()` or `null`. `clang` and `wasm_ld` are always `null` in native documents. Benchmark documents
carry a timestamp and machine data by design; they are exempt from the determinism rule OB-4
([05 — Observability](../spec/05-observability.md#invariants)).

### Gates and regression policy

| Check | Rule | On violation |
|---|---|---|
| Schema (`bench.schema`) | The document validates against the schema file | `run.mjs` exits 2; nothing is published |
| Sizes (`bench.sizes`) | Every non-null entry of `sizes` equals the expected size for the case: the profile table of `bench/cases.json`, transcribed from [03](../spec/03-data-model.md#profile-sizes), with 660 for the stateful SHRINCS cases and the stateless size for the stateless ones | `run.mjs` exits 1 and names the case and field |
| Operation result | Every iteration succeeds; every verification is valid | The case runner exits 1; `run.mjs` exits 1 |
| Fixture determinism | The five runs of a case produce the same `output_hex` | `run.mjs` exits 1 |
| Cross-target determinism | For every case present in both documents of one CI run, `fixture_digest` is equal | `compare.mjs --cross` exits 1 |
| Module size | `module.gzip_bytes` of the current Wasm document is at most `floor(1.05 × baseline)` | `compare.mjs` exits 1 |
| Timing | The current median is within the warning rule stated after this table | Warning in the job summary; exit 0 |

A timing warning is raised for a case when all of the following hold: the case exists in both
documents with the same class; `runner.label`, `runner.arch` and `runner.cpu_model` are equal in
both; the current median exceeds 1.15 times the baseline median; and the difference of the medians
exceeds the sum of the two `iqr_ns` values. When the runner fields differ, the row is printed and
marked informational. Timing never changes an exit code (PRD section 6).

Noise handling, in summary: process-level repeats; repeats as the outer loop; warmup; batches for
kernels; median and quartiles instead of mean and deviation; fixed inputs; one
job that runs the two targets one after the other with no other work on the runner; comparison only between like machines; and the spread printed next
to every difference.

### Baselines

| Rule | Statement |
|---|---|
| BL-1 | A baseline is a `full`-plan document produced by the `bench` job, committed unchanged. `compare.mjs` exits 2 for a missing, invalid or `pr`-plan baseline |
| BL-2 | The first baselines are committed by the pull request that first produces all 72 cases on both targets. That pull request also adds the comparison step to the workflow |
| BL-3 | A baseline changes only in a pull request labelled `bench-full`, whose `bench` job runs the full plan. The author commits the two documents of that run and states the reason in the description |
| BL-4 | A toolchain pin change, a change of build flags and a change of the case catalogue each require BL-3 in the same pull request |

A pull request that grows the compressed module by more than 5 percent fails the module-size gate
until it follows BL-3. The gate does not forbid growth; it makes growth an explicit, reviewed edit.

### Stack peak

On Wasm the figure is the depth of the shadow stack, in bytes, and it is measured with a fill pattern (method A of
the spike):

1. The stack is the lowest region of the linear memory. Its top is the initial value of the stack pointer, which is the
   only entry of the global section of `sanguine.wasm`: 1,048,576 in the shipped build. The global is not exported. The
   host reads it from the bytes of the module, so no export is added (WA-1).
2. Between two calls the whole region is free. The host fills it with one byte value, calls the export, and looks for
   the lowest byte that changed. The figure is the distance from that byte to the top. A written byte can equal the
   pattern, so this is done with two values, and the larger distance counts.
3. The call that is measured is not a call that is timed. After the repeats, `run.mjs` starts `case.mjs --stack` once for
   each case. It makes the setup of the case and measures its first two units, each with one of the two values. The
   allocations that the wrapper makes around an export are not part of the figure.

Error bound: the figure is at most 15 bytes below the smallest linked stack with which the operation completes. The
pattern shows the deepest byte that was written, and the linker takes stack sizes in steps of 16 bytes. The bound was
checked against method B, which links the module with smaller and smaller values of `--wasm-stack-size`: for nine
operations of ML-KEM-768, ML-DSA-65 and SLH-DSA-SHA2-128f its result was the figure of method A, rounded up to a
multiple of 16. With 16 bytes less each operation trapped. The figures were between 2,712 and 4,368 bytes.
Method B costs one build for each probe and is not used.

The figure leaves out the call stack and the locals that the WebAssembly engine keeps outside the linear memory; no
interface shows them. `linear_memory_bytes` includes the whole stack region already.

No native figure is reported in 0.1: `stack_peak_bytes` is `null` there, with the reason `"not measured on native"`.
A Wasm document has the figure and `null` as the reason.

### Publication

- The `bench` job uploads `bench-native.json` and `bench-wasm32.json` and writes the comparison
  table and the gate results to the job summary
  ([RFC-0021](RFC-0021-ci-gates-and-change-isolation.md)).
- The `site` job copies both documents into `site/dist/data/`; the pages read them at load time
  ([RFC-0020](RFC-0020-site-docs-and-playground.md)). The site shows the runner label, the CPU
  model, the commit and a statement that the numbers come from a shared CI runner.
- A release attaches both documents of the release commit
  ([RFC-0022](RFC-0022-versioning-licensing-and-release-policy.md)).

### Invariants

| Id | Invariant |
|---|---|
| BN-1 | Counts are a function of the class. No program in the harness chooses a count from elapsed time |
| BN-2 | Every run of a case performs the same operations on the same inputs, on both targets |
| BN-3 | One case and one repeat per process; a Wasm case runs in a fresh instance |
| BN-4 | Timing never fails a build. Sizes, operation results, output equality and module growth do |
| BN-5 | The library has no benchmark-only code path. Runners use the facade and the conformance surface |
| BN-6 | Numbers in the repository are CI artefacts committed unchanged. No file contains a hand-entered measurement |

### Failure modes

| Failure | Detection | Response |
|---|---|---|
| Child process exits 2 or prints no record | `run.mjs` | Exit 2, naming the case and repeat |
| An operation fails inside a case | Case runner | Exit 1; `run.mjs` exits 1; no document is written |
| Document invalid | Schema check | Exit 2; the job fails |
| Size mismatch | Size gate | Exit 1, naming case, field, observed and expected value |
| Outputs differ between repeats or targets | Determinism checks | Exit 1, naming the case; this is a correctness defect and is handled as one |
| Baseline missing or not `full` | `compare.mjs` | Exit 2 |
| Runner machine differs from the baseline's | Runner fields | Comparison printed as informational; no warning |
| Wasm module does not load, or its ABI version is unexpected | Wrapper | Exit 2 |

## Alternatives Considered

| Alternative | Why considered | Why rejected |
|---|---|---|
| `blood bench` for published numbers | Already in the toolchain | Time-calibrated counts; no layers in setup; no clock on Wasm |
| Repeats inside one process | Fewer process starts | Allocator and engine state carry over; peak memory figures become cumulative |
| Time-based iteration counts with a minimum duration | Better statistics for fast cases | Contradicts FR9; two runs would do different work |
| A hard timing gate | Catches regressions before merge | PRD section 6: shared runners fluctuate; a noisy gate is switched off sooner or later |
| A self-hosted runner for stable timing | Removes most noise | Operating cost, and the exposure of a self-hosted runner on a public repository |
| Timing in a headless browser | Closer to the playground | Browsers coarsen `performance.now()`; a heavier job; Node runs the same module |
| One document for both targets | One file to publish | The measurement boundaries differ; a merged table invites a wrong comparison |
| Mean and standard deviation | Familiar | Latency distributions are skewed; FR9 asks for median and p95 |
| Random messages per run | Avoids tuning to a message set | ML-DSA loop counts would differ between runs |
| Statistics in each runner | Runner-local output | Two implementations of the same rule |

## Drawbacks

- A full run of both targets starts 720 processes, and the native runner needs Node to be
  orchestrated.
- Wasm kernel figures include decoding, validation and the call boundary; they are upper bounds on
  kernel cost. Wasm stateful signing includes the journal replay of RFC-0018, which grows with the
  number of signatures in the session.
- `slow` and `very_slow` cases have 5 and 2 samples per run: no p95, and a coarse median.
- GitHub-hosted runners do not guarantee a CPU model, so many timing rows will be informational.
- `heap_bytes_per_op` bounds the heap peak from above and can overstate it.
- The expected-size table in `bench/cases.json` is one more transcription of the size constants.

## Migration / Rollout

1. Schema, `stats.mjs`, the catalogue with the `hash` and `ntt` cases, the native runner and the
   `bench.selftest.*` tests. Documents are produced and validated; nothing is compared.
2. Each engine issue adds its cases to the catalogue and both registries in the same pull request.
3. The Wasm runner is added when the module exports the kernels; cases follow the exports.
4. With 72 cases on both targets, BL-2: first baselines, comparison step, module-size gate.
5. Stack spike (OQ-2), then publication on the site.

The schema version changes only under the rule in
[09 — Release and versioning](../spec/09-release-and-versioning.md#versioned-things): removing or
redefining a field is `v2`; adding an optional field is not a new version.

## Testing Strategy

Tests run with `node --test` in `bench/host/` and need no network. `bench.schema` and
`bench.sizes` read the documents that `run.mjs` left in `bench/out/`. The native half of
`bench.fixture.bytes` is a Blood test of the same name in the package `sanguine.bench`.

| Test | Input | Expected |
|---|---|---|
| `bench.schema` | The documents of the current run | Valid against the schema file |
| `bench.sizes` | The documents of the current run | Every size equals its expected value |
| `bench.selftest.schema_rejects` | The example of this RFC; then copies with `iterations` 201 on a `fast` case, without `runner.commit`, with four `runs`, with `target` `"wasm"` | The example validates; each copy is rejected |
| `bench.selftest.stats` | `1..20`; `[5, 1, 4, 2, 3]`; `[7, 9]` | Median 10 and p95 19; median 3 and quartile range 2; median 7 and p95 `null` |
| `bench.selftest.catalogue` | `sanguine-bench --list`, `case.mjs --list`, `bench/cases.json` | Identical id sets; 72 ids; class totals 10, 33, 13, 16; 49 cases with `pr: true` |
| `bench.fixture.bytes` | Draw bytes for `p = 1`, `k = 0`, length 4; message 1, first 4 bytes | `11 94 17 9a` and `5a dd 60 e3`, in both runners |
| `bench.fixture.determinism` | `mlkem.768.keygen` run twice in separate processes on each target | Identical `output_hex` within a target |
| `bench.fixture.cross_target` | `compare.mjs --cross` on the two documents of one run; then on a pair with one digest changed | Exit 0; exit 1 naming the case |
| `bench.selftest.slow_case_warns` | Synthetic baseline and current documents: one case 16 percent slower with zero spread; the same at exactly 15 percent; at 16 percent with a different `cpu_model`; at 16 percent with a spread larger than the shift | One warning naming the case and exit 0; no warning; informational row; no warning |
| `bench.selftest.gzip_gate` | Synthetic documents with baseline `gzip_bytes` 100,000 and current 105,000, then 105,001 | Exit 0; exit 1 |
| `bench.selftest.baseline_rules` | Missing baseline file; a `pr`-plan baseline | Exit 2 in both cases |
| `bench.selftest.load_failure` | `case.mjs` with a path that is not a module | Exit 2 |

Check of the fixture bytes above: `17·1 + 131·i` for `i = 0..3` gives 17, 148, 23, 154 after
reduction modulo 256, which is `11 94 17 9a`; `89 + 131·i + 1` gives 90, 221, 96, 227, which is
`5a dd 60 e3`.

## Open Questions

| Id | Question | Owner | Resolution path |
|---|---|---|---|
| OQ-2 | How is peak stack measured on Wasm, and is any native figure reported? | AbdelStark | Resolved by the stack spike: with a fill pattern, as [Stack peak](#stack-peak) says. No native figure is reported in 0.1 |

## References

- PRD section 2 (benchmark scope); section 3, FR9; section 4 (`bench/`); section 5, M6; section 6
  (noisy runners).
- [03 — Data model](../spec/03-data-model.md#benchmark-document),
  [05 — Observability](../spec/05-observability.md#benchmark-documents),
  [08 — Performance budget](../spec/08-performance-budget.md),
  [04 — Error model](../spec/04-error-model.md#exit-codes-of-command-line-programs).
- [RFC-0005](RFC-0005-marrow-entropy-service.md), [RFC-0018](RFC-0018-wasm-abi-and-build.md),
  [RFC-0020](RFC-0020-site-docs-and-playground.md),
  [RFC-0021](RFC-0021-ci-gates-and-change-isolation.md),
  [RFC-0022](RFC-0022-versioning-licensing-and-release-policy.md).
- JSON Schema, draft 2020-12.
- Blood 0.0.27 toolchain documentation: `std.perf`, `blood bench --help`, `blood build --help`.
