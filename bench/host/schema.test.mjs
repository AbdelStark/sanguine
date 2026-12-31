import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { violations } from './validate.mjs'

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8')
const blocks = [...read('docs/rfcs/RFC-0019-benchmark-harness-and-schema.md').matchAll(/```json\n(.*?)```/gs)].map((m) => JSON.parse(m[1]))
const example = blocks.find((block) => block.schema === 'sanguine.bench/v1')

// The violations of the example after a change.
const changed = (change) => {
  const document = structuredClone(example)
  change(document)
  return violations(document).join('\n')
}

test('the committed schema is the one of RFC-0019', () => {
  const inText = blocks.filter((block) => block.title === 'sanguine.bench/v1')
  assert.equal(inText.length, 1)
  assert.deepEqual(JSON.parse(read('bench/schema/sanguine.bench.v1.schema.json')), inText[0])
})

test('bench.selftest.schema_rejects', () => {
  assert.deepEqual(violations(example), [])
  assert.equal(example.cases[0].class, 'fast')
  assert.match(changed((d) => { d.cases[0].iterations = 201 }), /^\/cases\/0\/iterations must be equal to constant/m)
  assert.match(changed((d) => { delete d.runner.commit }), /^\/runner must have required property 'commit'/m)
  assert.match(changed((d) => { d.cases[0].runs.pop() }), /^\/cases\/0\/runs must NOT have fewer than 5 items/m)
  assert.match(changed((d) => { d.target = 'wasm' }), /^\/target must be equal to one of the allowed values/m)
})

test('the counts of every class are fixed (BN-1)', () => {
  const counts = { kernel: [1000, 10000, 100], fast: [20, 200, 1], slow: [1, 5, 1], very_slow: [0, 2, 1] }
  for (const [name, [warmup, iterations, batch]] of Object.entries(counts)) {
    const as = (change) => changed((d) => Object.assign(d.cases[0], { class: name, warmup, iterations, batch }, change))
    assert.equal(as({}), '', name)
    for (const change of [{ warmup: warmup + 1 }, { iterations: iterations + 1 }, { batch: batch + 1 }]) assert.notEqual(as(change), '', name)
  }
})

test('an unknown field, a negative time and a wrong timestamp are refused', () => {
  assert.match(changed((d) => { d.note = '' }), /additional properties/)
  assert.equal(changed((d) => { d.plan = 'x'; d.repeats = 4 }).split('\n').length, 2, 'every violation is listed')
  assert.match(changed((d) => { d.cases[1].median_ns = -1 }), /^\/cases\/1\/median_ns must be >= 0/m)
  for (const text of ['2026-12-30', '2026-13-30T00:00:00Z']) assert.match(changed((d) => { d.runner.started_at = text }), /^\/runner\/started_at must match format/m)
})
