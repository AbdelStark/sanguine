import assert from 'node:assert/strict'
import { test } from 'node:test'
import { caseFigures, quantile, quartileRange, runFigures } from './stats.mjs'

const upTo = (n) => Array.from({ length: n }, (_, i) => i + 1)

test('bench.selftest.stats', () => {
  assert.deepEqual(runFigures(upTo(20)), { median_ns: 10, p95_ns: 19 })
  const five = [5, 1, 4, 2, 3]
  assert.equal(runFigures(five).median_ns, 3)
  assert.equal(quartileRange(five), 2)
  assert.deepEqual(five, [5, 1, 4, 2, 3], 'the samples keep their order')
  assert.deepEqual(runFigures([7, 9]), { median_ns: 7, p95_ns: null })
})

test('the values are sorted as numbers, and the rank is exact', () => {
  assert.equal(quantile([10, 9, 100], 50), 10)
  assert.equal(runFigures(upTo(19)).p95_ns, null)
  // `0.07 * 100` is a little above 7, so its ceiling is the wrong rank.
  assert.equal(quantile(upTo(100), 7), 7)
  assert.equal(quantile(upTo(10000), 95), 9500)
  assert.throws(() => quantile([], 50), RangeError)
})

test('a case takes its figures from the runs', () => {
  const runs = [50, 10, 40, 20, 30].map((median_ns) => ({ median_ns, p95_ns: 2 * median_ns }))
  assert.deepEqual(caseFigures(runs), { ops_per_sec: 1e9 / 30, median_ns: 30, p95_ns: 60, iqr_ns: 20 })
  runs[4].p95_ns = null
  assert.equal(caseFigures(runs).p95_ns, null)
})
