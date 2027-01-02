// The checks of the documents that `run.mjs` left in `bench/out/`.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { gzipSync } from 'node:zlib'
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

test('a document has the module and the memory figures of its target', () => {
  const module = readFileSync(new URL('../../sanguine.wasm', import.meta.url))
  for (const [name, document] of documents) {
    const native = document.target === 'native'
    const figures = { bytes: module.length, gzip_bytes: gzipSync(module, { level: 9 }).length, sha256: createHash('sha256').update(module).digest('hex') }
    assert.deepEqual(document.module, native ? null : figures, name)
    for (const { id, memory } of document.cases) {
      const { heap_bytes_per_op: heap, peak_rss_bytes: peak, linear_memory_bytes: linear } = memory
      assert.deepEqual([heap !== null, linear !== null, peak !== null && !native], [native, !native, false], `${name}: ${id}`)
      assert.equal(memory.stack_peak_reason, native ? 'not measured on native' : null)
      // The linked stack has 1 MiB.
      assert.ok(native ? memory.stack_peak_bytes === null : memory.stack_peak_bytes > 0 && memory.stack_peak_bytes < 1048576, `${name}: ${id}`)
    }
  }
})
