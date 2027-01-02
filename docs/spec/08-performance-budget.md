# 08 — Performance budget

This section states which performance properties are exact and gated, which are measured and
reported, and which are explicitly not goals. It contains no measured timing: none exists yet, and
the specification does not invent any.

## Posture

sanguine 0.1 optimises for clarity and conformance. Performance work is welcome only when it
leaves every trace point byte-identical ([Optimisation policy](#optimisation-policy)). The PRD
asks for measurement and regression reporting (FR9), not for a speed target. How the library compares with
others is measured separately ([RFC-0023](../rfcs/RFC-0023-comparison-with-other-implementations.md)).

Budgets come in three kinds:

| Kind | Meaning | Enforcement |
|---|---|---|
| Exact | A value fixed by a standard or by this specification | CI fails on any difference |
| Relative | A bound against a recorded baseline | CI fails when exceeded without a baseline update in the same pull request |
| Reported | A measurement published for trend tracking | CI warns above a threshold; never fails |

## Exact budgets

### Sizes

Key, ciphertext and signature sizes for all 20 profiles are fixed constants, listed in
[03 — Data model](03-data-model.md#profile-sizes). The benchmark runner reports the sizes it
observes; the size gate compares them with the constants.

### Allocation

| Scope | Budget | Check |
|---|---|---|
| `hash` kernels: compress, permutation, `update`, `squeeze` | 0 heap allocations per call | Tests under `@budget(max_heap_allocs: 0)` (MEM-1) |
| `ntt` kernels: forward, inverse, pointwise multiply, add, subtract, reduce | 0 heap allocations per call | Same |
| WOTS chain, tree-node and FORS-node kernels in `slhdsa` and `shrincs` | 0 heap allocations per call of the private core, given a prepared workspace; a public wrapper allocates its one workspace | Same, on the cores |
| Engines | Allocate only scratch whose size is a function of the parameter record, never of the message length (messages are streamed into the hash) | Review; heap bytes allocated per operation are reported per benchmark case |
| Facade | Allocates the returned objects and linear scratch | Review |

The zero-allocation budget on hash kernels is what PRD section 6 relies on for the browser: the
inner loop of every hash-based scheme is a compression call, and a call that allocates would
dominate the run time.

### Recursion and stack

| Rule | Statement |
|---|---|
| ST-1 | No recursion whose depth depends on the number of leaves. Tree hashing uses an explicit stack of at most `height + 1` nodes (MEM-4). |
| ST-2 | Recursion depth elsewhere is bounded by a constant independent of input. |
| ST-3 | Large fixed arrays (polynomial vectors and matrices) are heap cells, not stack locals, in engines. |

Peak stack is a reported metric, not an exact budget. On Wasm it is measured with a fill pattern in the
stack region ([RFC-0019](../rfcs/RFC-0019-benchmark-harness-and-schema.md#stack-peak)). There is no
native figure in 0.1.

## Relative budgets

| Metric | Baseline | Gate |
|---|---|---|
| `sanguine.wasm` gzipped size | `bench/baselines/wasm32.json` | Growth above 5 percent fails unless the baseline file changes in the same pull request |

The first baseline is recorded by the issue that produces the first complete Wasm build. No
absolute size target is set before that measurement exists.

## Reported metrics

For every benchmark case the runners report operations per second, median and p95 latency, heap
bytes allocated per operation and peak resident set size (native: `heap_bytes_per_op`,
`peak_rss_bytes`), linear-memory size (Wasm: `linear_memory_bytes`), and stack peak where
available ([RFC-0019](../rfcs/RFC-0019-benchmark-harness-and-schema.md)). The standard library
exposes a cumulative allocation counter and the process peak, not a heap high-water mark, so the
first figure is an upper bound on the heap peak of one operation.

| Policy | Value |
|---|---|
| Timing regression warning | Median slower than baseline by more than 15 percent |
| Effect of a warning | Listed in the job summary; the job passes |
| Repeats | 5 process-level repeats per case; median and interquartile range across repeats are reported |
| Baseline update | A pull request that changes `bench/baselines/*.json` states why in its description |

Timing never gates merging: shared CI runners vary in CPU frequency and neighbour load
(`PRD.md` section 6).

### Fixed iteration classes

PRD FR9 requires fixed warmup and iteration counts. Each case belongs to one class.

| Class | Warmup iterations | Measured iterations | Typical members |
|---|---|---|---|
| Kernel | 1,000 | 10,000 | Compression functions, permutations, transforms |
| Fast operation | 20 | 200 | ML-KEM and ML-DSA operations; all verification; SHRINCS stateful signing |
| Slow operation | 1 | 5 | SLH-DSA `f` key generation and signing; SHRINCS key generation |
| Very slow operation | 0 | 2 | SLH-DSA `s` key generation and signing; SHRINCS stateless signing; the experimental slot profile |

The assignment of each case to a class is part of the case catalogue in RFC-0019 and is itself
versioned, so that results stay comparable.

## Cost model for hash-based schemes

Run time of SLH-DSA and SHRINCS is dominated by tweakable-hash calls. The counts follow from the
parameter record and are useful for predicting which cases are slow, for sizing CI subsets, and as
a sanity check on measurements.

With `w = 2^lg_w`, `len` the number of WOTS+ chains and `t = 2^a`:

| Quantity | Tweakable-hash calls |
|---|---|
| One WOTS+ public key | `len * (w - 1)` chain steps, `len` secret-value derivations, 1 compression of the chain ends |
| One XMSS tree of height `h'` | `2^h'` WOTS+ public keys and `2^h' - 1` node hashes |
| Key generation | One XMSS tree |
| FORS signature | `k * (2t + t - 1)` plus 1 |
| Signing | One FORS signature and `d` XMSS trees, plus `d` WOTS+ signatures of at most `len * (w - 1)` steps each |
| Verification | `k * (1 + a)` plus 1, plus `d` times at most `len * (w - 1) + 1 + h'` |

Derived totals for signing, to two significant figures, excluding message hashing and the WOTS+
signature chains:

| Parameter record | Calls per signature | Note |
|---|---|---|
| SLH-DSA-SHA2-128s and SHAKE-128s (`h'` 9, `d` 7, `a` 12, `k` 14, `len` 35, `w` 16) | 2.2 million | |
| SLH-DSA-SHA2-128f and SHAKE-128f (`h'` 3, `d` 22, `a` 6, `k` 33) | 0.11 million | |
| SHRINCS stateless component (`h'` 9, `d` 5, `a` 13, `k` 10) | 1.7 million | |
| Experimental slot occupant (`h'` 8, `d` 5, `a` 16, `k` 9, `len` 24, `w` 64) | 3.7 million | Consistent with the challenge contract's signing budget of 3,744,996 compressions |

These are derived from the formulas above, not measured. One tweakable-hash call is one or more
compression-function calls depending on input length.

For SHRINCS verification the draft BIP publishes compression counts for a 32-byte message and empty
context: 255 to 509 for the stateful path and 467 to 2,792 for the stateless path. The checker
harness asserts that the Lean cost model's counts for the baseline profile lie in these ranges
([RFC-0014](../rfcs/RFC-0014-shrincsplus-profile-slot-and-checker.md)). For the stateless path of
the experimental occupant the model gives 865 to 7,480. The checker enforces the contract
inequality `5024 * compressions <= 4121 * len(sig)` for every stateful signature and for baseline
stateless signatures. For the occupant's stateless signatures it reports the result without
enforcing it: the allowance of 4,121 is the reference set's average, and under the cost convention
about 40 percent of honest signatures are within it.

## Playground responsiveness

| Rule | Statement | Check |
|---|---|---|
| UI-1 | The main thread performs no cryptographic work and never calls a Wasm export | The page script contains no instantiation of the module outside the Worker; reviewed and covered by the smoke test |
| UI-2 | While an operation runs, the page shows elapsed time, updated by the main thread | `playground.cancel` observes the timer advancing during an SLH-DSA `s` signature |
| UI-3 | A running operation can be abandoned by terminating and recreating the Worker | `playground.cancel` presses Cancel and runs a further request |

No latency target is set for playground operations; slow parameter sets are expected to take
visibly long, and the page says which ones.

## CI time budgets

Targets, to be confirmed or revised when the first measurements exist (risk R-5). They size the
pull-request subset of slow vectors; they are not gates.

| Workflow | Target wall-clock time |
|---|---|
| Pull request, all required jobs | 30 minutes |
| Nightly, full vector sets and larger differential runs | 180 minutes |
| `lake build` of `spec/` from a cold cache | 15 minutes |

If a target cannot be met, the response is to move slow cases from the pull-request subset to the
nightly set in the lock file, never to drop a case from both.

## Optimisation policy

1. An optimisation is any change intended to alter speed, memory or size without altering bytes
   produced.
2. It carries the label `optimization`. The spec-lock gate rejects such a pull request if it
   touches `spec/` or `vectors/golden/` ([RFC-0021](../rfcs/RFC-0021-ci-gates-and-change-isolation.md)).
3. It must keep every exact budget and pass golden-trace replay and the differential job on native
   and Wasm.
4. It must not weaken the source-level side-channel rules CT-1 to CT-4
   ([06 — Security](06-security.md#side-channels)).
5. Representation changes inside a kernel (for example the lazy reduction in the transforms) are
   allowed only if the kernel's inputs and outputs keep their specified canonical form (NTT-CANON).
6. Platform-specific code paths (SIMD, intrinsics) are out of scope for 0.1: they would need
   unsafe code or foreign bindings, which rule SP-7 forbids.

## Non-goals

- Matching the throughput of optimised C or assembly implementations.
- Memory-constrained signing strategies for hash-based schemes (streaming tree traversal with
  small state). The reference approach recomputes subtrees.
- Batch or multi-threaded operation.
