# RFC-0023: Comparison With Other Implementations

- Status: Accepted
- Authors: AbdelStark
- Created: 2027-01-02
- Target milestone: after 0.1

## Summary

`bench/versus/` measures sanguine next to other implementations of ML-KEM, ML-DSA, SLH-DSA and the hash functions, in other languages. It is separate from the harness of [RFC-0019](RFC-0019-benchmark-harness-and-schema.md), which follows sanguine from commit to commit. This RFC replaces the non-goal of RFC-0019 that excluded comparisons.

## Motivation

A time without a reference does not tell a reader whether it is good. People who read a new cryptographic library ask how it compares with the ones they know. An answer helps only if they can check it, and if it also shows where sanguine is slow.

## Goals

- The same operation, inputs and machine for every library, and results that are compared byte by byte.
- Each library as its authors mean it to be built and called.
- Numbers with their error, and a control that shows the error of the method.
- A suite that anybody can run again, with every download pinned.

## Non-Goals

- One overall ranking or score. The tables are per operation.
- Claims about safety, constant time or memory use.
- A gate. No pull request fails because of a time.
- SHRINCS. There is no second implementation of the same draft that is made to be fast.

## Proposed Design

### Parts

| Path in `bench/versus/` | Role |
|---|---|
| `PROTOCOL.md` | The contract between the orchestrator and a harness: commands, cases, rules |
| `harness/LANGUAGE/` | The harnesses, each with a `build` script, pins and `implementations.json` |
| `fixtures.mjs`, `fixtures.sha256` | The inputs and expected results, made with noble, and their digests |
| `check-harness.mjs` | Every case of every library once. Compares results, ignores times |
| `run.mjs` | The measurement. Writes one document of schema `sanguine.versus/v1` |
| `lib/stats.mjs`, `lib/agree.mjs`, `lib/tables.mjs` | Statistics, comparison of results, rows of the tables |
| `results/`, `RESULTS.md`, `report.mjs` | Committed documents, and the tables made from them |

### Decisions

| Id | Decision | Reason |
|---|---|---|
| VS-1 | Every run is checked against fixtures from a library that shares no code with sanguine | A fast wrong answer must not count. Results from sanguine would only show that others agree with it |
| VS-2 | Encoded keys in, encoded results out. Prepared keys are separate cases | Libraries draw the line between reading a key and using it in different places |
| VS-3 | Lanes `portable`, `native` and `javascript`, never in one table | Assembly against compiled code measures the assembly |
| VS-4 | One compiler target, `x86-64-v3`, is the floor of both compiled lanes | It is the default of Blood 0.0.27 on x86-64. A lower one would handicap the others |
| VS-5 | The process is the unit of the statistics, and rounds are in random order | Samples of one process share its memory layout and its moment |
| VS-6 | Batch sizes are calibrated. RFC-0019 has fixed counts | The same operation takes microseconds in one library and milliseconds in another |
| VS-7 | sanguine takes part twice | The distance between the two is a measured error, not an assumed one |
| VS-8 | The time of a library is the first quartile over the rounds | Interference only adds time. In the first SLH-DSA run the median put the control up to 76 percent off, and the first quartile 4 percent |
| VS-9 | Results are committed with the tree id of `pkg/sanguine`, not made in CI | Shared runners are too noisy for ratios, and a tree id stays valid after a squash |

### Document

`sanguine.versus/v1` holds the label, the tree ids of `pkg/sanguine` and `bench/versus`, the machine, the stolen processor time, the settings with the seed, the `implementations` entries, and `cases`: for each case and library the kind of check, the batch, the number of samples, the warmup and `runs_ns`, the time of one operation in each round. Quartiles and intervals are not stored. `report.mjs` computes them from `runs_ns`, so a reader can too.

### CI

The job `versus` tests the statistics, regenerates the fixtures, compares `RESULTS.md` with the documents, and runs the sanguine harness once on every case. In the nightly run, and on a pull request with the label `bench-full`, it builds all harnesses and compares the results of all libraries.

## Alternatives Considered

- **SUPERCOP or liboqs.** Both compare implementations well, but in C only, and neither has a harness for Blood, Go, Java, Zig or JavaScript.
- **The published numbers of each library.** They come from different machines, compilers and definitions of an operation.
- **The benchmark tool of each language.** Each has its own warmup and statistics, so the differences between tools would be part of the result.
- **Cycle counts.** The reference machine is virtual and does not expose the counters. Time on one machine gives the same ratios.

## Drawbacks

- The suite depends on many toolchains and on downloads.
- Results go stale. They name the versions and the date, and nothing updates them by itself.

## Testing Strategy

`bench/versus/test/` covers the quartile, the intervals (including how often they contain a known ratio), the plan of batches and the comparison of results. `check-harness.mjs` covers the harnesses.
