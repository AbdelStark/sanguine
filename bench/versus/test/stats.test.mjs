import assert from "node:assert/strict";
import { test } from "node:test";
import { generator, geometricMean, median, plan, quartile, ratio, shuffled, summary } from "../lib/stats.mjs";

const noisy = (centre, n, seed) => {
  const random = generator(seed);
  return Array.from({ length: n }, () => centre * (0.97 + 0.06 * random()));
};

test("median of odd and even lists", () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 2, 3]), 2.5);
  assert.throws(() => median([]));
});

test("first quartile by nearest rank", () => {
  assert.equal(quartile([4, 1, 3, 2]), 1);
  assert.equal(quartile([7, 6, 5, 4, 3, 2, 1]), 2);
  assert.equal(quartile([10, 9, 8, 7, 6, 5, 4, 3, 2, 1]), 3);
  assert.throws(() => quartile([]));
});

test("the same seed gives the same order and the same interval", () => {
  const list = [1, 2, 3, 4, 5, 6, 7];
  assert.deepEqual(shuffled(list, generator(7)), shuffled(list, generator(7)));
  assert.deepEqual([...shuffled(list, generator(7))].sort(), list);
  assert.deepEqual(summary(noisy(100, 10, 1)), summary(noisy(100, 10, 1)));
});

test("an interval contains its time and grows with the noise", () => {
  const { time: m, interval: [low, high] } = summary(noisy(100, 12, 3));
  assert.ok(low <= m && m <= high && low > 96 && high < 104);
  assert.deepEqual(summary([5, 5, 5]).interval, [5, 5]);
});

test("the interval of a ratio covers the true ratio about as often as it says", () => {
  let covered = 0;
  for (let seed = 1; seed <= 200; seed += 1) {
    const { interval: [low, high] } = ratio(noisy(200, 10, seed), noisy(100, 10, seed + 1000), seed);
    if (low <= 2 && 2 <= high) covered += 1;
  }
  assert.ok(covered >= 180, `${covered} of 200`);
});

test("disturbed runs do not move the ratio, even if they are the majority", () => {
  const a = noisy(100, 11, 5);
  for (const i of [0, 2, 3, 5, 8, 9]) a[i] *= 2;
  const { ratio: r } = ratio(a, noisy(100, 11, 6));
  assert.ok(Math.abs(r - 1) < 0.04);
});

test("a ratio needs equal rounds", () => assert.throws(() => ratio([1, 2], [1])));

test("geometric mean", () => assert.ok(Math.abs(geometricMean([1, 4]) - 2) < 1e-12));

test("the plan keeps batches whole and slow operations few", () => {
  const settings = { cycle: 1, warmupMs: 100, sampleMs: 1, budgetMs: 50 };
  assert.deepEqual(plan(1000, settings), { batch: 1000, samples: 50, warmupMs: 100 });
  assert.deepEqual(plan(2e9, settings), { batch: 1, samples: 1, warmupMs: 0 });
  assert.equal(plan(1000, { ...settings, cycle: 64 }).batch % 64, 0);
  assert.equal(plan(3e5, { ...settings, cycle: 64 }).batch, 64);
});
