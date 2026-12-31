// The checks of the documents that `run.mjs` left in `bench/out/`.
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { catalogue, wrongSizes } from './run.mjs'
import { violations } from './validate.mjs'

const folder = new URL('../out/', import.meta.url)
const names = existsSync(folder) ? readdirSync(folder).filter((name) => name.endsWith('.json')) : []
const documents = names.map((name) => [name, JSON.parse(readFileSync(new URL(name, folder), 'utf8'))])

test('bench.schema', () => {
  assert.notEqual(documents.length, 0, 'bench/out/ has no document; run bench/host/run.mjs first')
  for (const [name, document] of documents) {
    assert.deepEqual(violations(document), [], name)
    const planned = catalogue.cases.filter((item) => document.plan === 'full' || item.pr)
    assert.deepEqual(document.cases.map((item) => item.id), planned.map((item) => item.id), name)
  }
})

test('bench.sizes', () => {
  assert.notEqual(documents.length, 0, 'bench/out/ has no document; run bench/host/run.mjs first')
  for (const [name, document] of documents) for (const item of document.cases) assert.deepEqual(wrongSizes(item, item.sizes), [], name)
})
