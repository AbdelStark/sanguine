// The statistics of the comparison. A run is one process. The unit of every interval is the run, not the sample: the
// samples of one process share its memory layout and its moment, so they are not independent.

/** A small generator with a seed (mulberry32), so that a document can be computed again from its runs. */
export function generator(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffled(list, random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function median(values) {
  if (!values.length) throw new Error("no values");
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/** The first quartile by nearest rank. Interference from outside only ever makes a run slower, so the slow half of the runs
 * says more about the machine than about the library. */
export function quartile(values) {
  if (!values.length) throw new Error("no values");
  return [...values].sort((a, b) => a - b)[Math.ceil(values.length / 4) - 1];
}

const RESAMPLES = 2000;

/** The 2.5 and 97.5 percent points of `statistic` over resampled lists of round numbers. */
function interval(rounds, statistic, seed) {
  const random = generator(seed);
  const values = new Float64Array(RESAMPLES);
  const picked = new Array(rounds);
  for (let r = 0; r < RESAMPLES; r += 1) {
    for (let i = 0; i < rounds; i += 1) picked[i] = Math.floor(random() * rounds);
    values[r] = statistic(picked);
  }
  values.sort();
  return [values[Math.floor(0.025 * RESAMPLES)], values[Math.ceil(0.975 * RESAMPLES) - 1]];
}

/** The time of a library on a case: the first quartile of its runs, with a 95 percent bootstrap interval. */
export const summary = (runs, seed = 1) => ({
  time: quartile(runs),
  interval: interval(runs.length, (picked) => quartile(picked.map((i) => runs[i])), seed),
});

/** How many times the time of `b` is the time of `a`. Run `i` of both belongs to the same round and is resampled with it. */
export function ratio(a, b, seed = 1) {
  if (a.length !== b.length) throw new Error("a ratio needs the same rounds on both sides");
  const of = (picked) => quartile(picked.map((i) => a[i])) / quartile(picked.map((i) => b[i]));
  return { ratio: of([...a.keys()]), interval: interval(a.length, of, seed) };
}

export const geometricMean = (values) => Math.exp(values.reduce((sum, v) => sum + Math.log(v), 0) / values.length);

/** Batches and samples for an operation that takes `ns`, in steps of `cycle`. */
export function plan(ns, { cycle, warmupMs, sampleMs, budgetMs }) {
  const batch = Math.max(1, Math.ceil((sampleMs * 1e6) / (ns * cycle))) * cycle;
  const samples = Math.min(50, Math.max(ns * batch > 1e8 ? 1 : 3, Math.round((budgetMs * 1e6) / (ns * batch))));
  // The untimed first call already ran longer than the warmup of a slow operation.
  return { batch, samples, warmupMs: ns * cycle > warmupMs * 1e6 ? 0 : warmupMs };
}
