// The only statistics code of the benchmarks (RFC-0019, "Metrics"). Samples are nanoseconds per operation.

/** The nearest-rank quantile for a whole `percent`: the value at position `ceil(q * n)`, from 1. */
export function quantile(values, percent) {
  if (values.length === 0) throw new RangeError('a quantile needs a value')
  // The product of two integers comes first, so that no binary fraction moves the rank.
  return values.toSorted((a, b) => a - b)[Math.ceil((percent * values.length) / 100) - 1]
}

export const median = (values) => quantile(values, 50)

/** The third quartile less the first one. */
export const quartileRange = (values) => quantile(values, 75) - quantile(values, 25)

/** The figures of one process. Fewer than 20 samples have no 95th percentile. */
export function runFigures(samples) {
  return { median_ns: median(samples), p95_ns: samples.length < 20 ? null : quantile(samples, 95) }
}

/** The figures of a case from those of its runs. */
export function caseFigures(runs) {
  const medians = runs.map((run) => run.median_ns)
  const tails = runs.map((run) => run.p95_ns)
  const median_ns = median(medians)
  return { ops_per_sec: 1e9 / median_ns, median_ns, p95_ns: tails.includes(null) ? null : median(tails), iqr_ns: quartileRange(medians) }
}
