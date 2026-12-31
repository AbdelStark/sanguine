import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'

const folder = mkdtempSync(join(tmpdir(), 'bench-compare-'))
after(() => rmSync(folder, { recursive: true }))

const program = join(import.meta.dirname, 'compare.mjs')
const execute = (...args) => spawnSync(process.execPath, [program, ...args], { encoding: 'utf8' })
const write = (name, document) => {
  const file = join(folder, name)
  writeFileSync(file, typeof document === 'string' ? document : JSON.stringify(document))
  return file
}

// A valid document with two cases of the class `fast`.
function synthetic(change = () => {}, target = 'wasm32') {
  const entry = (id) => ({
    id, group: 'mlkem', profile: 'ML-KEM-768', class: 'fast', experimental: false, warmup: 20, iterations: 200, batch: 1,
    ops_per_sec: 1e7, median_ns: 100, p95_ns: 100, iqr_ns: 0, runs: Array(5).fill({ median_ns: 100, p95_ns: 100 }),
    memory: { heap_bytes_per_op: null, peak_rss_bytes: null, linear_memory_bytes: 65536, stack_peak_bytes: null, stack_peak_reason: null },
    sizes: { public_key: null, secret_key: null, ciphertext: null, shared_secret: null, signature: null }, fixture_digest: '0'.repeat(64),
  })
  const document = {
    schema: 'sanguine.bench/v1', target, plan: 'full', repeats: 5,
    runner: { commit: '0'.repeat(40), blood: '0.0.27', node: 'v24.0.0', clang: null, wasm_ld: null, os: 'linux', arch: 'x64', cpu_model: 'model 1', label: 'ubuntu-24.04', started_at: '2026-12-31T00:00:00Z' },
    module: target === 'wasm32' ? { bytes: 200000, gzip_bytes: 100000, sha256: '0'.repeat(64) } : null,
    cases: [entry('mlkem.768.keygen'), entry('mlkem.768.absorb')],
  }
  change(document)
  return document
}

const compare = (current, baseline = synthetic(), ...more) => execute('--baseline', write('baseline.json', baseline), '--current', write('current.json', current), ...more)
const rowOf = (run, id) => run.stdout.split('\n').find((line) => line.startsWith(`| \`${id}\``))
const slower = (median_ns, more = () => {}) => synthetic((d) => { d.cases[0].median_ns = median_ns; more(d) })

test('bench.selftest.slow_case_warns', () => {
  const warned = compare(slower(116))
  assert.equal(warned.status, 0)
  assert.equal(rowOf(warned, 'mlkem.768.keygen'), '| `mlkem.768.keygen` | 100 | 116 | +16 (+16.0 %) | 0 | WARNING: slower |')
  assert.equal(warned.stdout.match(/WARNING/g).length, 1)
  // At exactly 15 percent, on another machine, and with a spread that is not smaller than the shift.
  assert.equal(rowOf(compare(slower(115)), 'mlkem.768.keygen'), '| `mlkem.768.keygen` | 100 | 115 | +15 (+15.0 %) | 0 |  |')
  for (const [field, value] of [['cpu_model', 'model 2'], ['label', 'local'], ['arch', 'arm64']]) {
    const run = compare(slower(116, (d) => { d.runner[field] = value }))
    assert.deepEqual([run.status, rowOf(run, 'mlkem.768.keygen')], [0, '| `mlkem.768.keygen` | 100 | 116 | +16 (+16.0 %) | 0 | informational |'], field)
  }
  const spread = (iqr_ns) => compare(slower(116, (d) => { d.cases[0].iqr_ns = iqr_ns }), synthetic((d) => { d.cases[0].iqr_ns = 6 })).stdout.includes('WARNING')
  assert.deepEqual([spread(9), spread(10), spread(20)], [true, false, false])
})

test('a faster case, a new case and a case of another class give no warning', () => {
  assert.equal(rowOf(compare(slower(80)), 'mlkem.768.keygen'), '| `mlkem.768.keygen` | 100 | 80 | -20 (-20.0 %) | 0 |  |')
  const other = synthetic((d) => { d.cases[0].id = 'mlkem.512.keygen'; Object.assign(d.cases[1], { class: 'slow', warmup: 1, iterations: 5 }) })
  const run = compare(slower(116, (d) => { d.cases[1].median_ns = 300 }), other)
  assert.equal(rowOf(run, 'mlkem.768.keygen'), '| `mlkem.768.keygen` |  | 116 |  |  | not in the baseline |')
  assert.match(rowOf(run, 'mlkem.768.absorb'), /another class in the baseline/)
  assert.equal(run.status, 0)
})

test('bench.selftest.gzip_gate', () => {
  const size = (gzip_bytes, ...more) => compare(synthetic((d) => { d.module.gzip_bytes = gzip_bytes }), undefined, ...more)
  assert.deepEqual([size(105000).status, size(105001).status, size(90000).status], [0, 1, 0])
  assert.match(size(105001).stdout, /^Module size gate FAILED: 105,001 bytes gzipped, baseline 100,000, limit 105,000\.$/m)
  const native = synthetic(() => {}, 'native')
  const run = compare(native, native)
  assert.deepEqual([run.status, run.stdout.includes('gate')], [0, false])
})

test('the summary file gets the table and the size gate after what it holds', () => {
  const summary = write('summary.md', 'before\n')
  const run = compare(slower(116), undefined, '--summary', summary)
  assert.equal(readFileSync(summary, 'utf8'), `before\n${run.stdout}`)
  assert.match(run.stdout, /Module size gate passed[^]*WARNING: slower/)
})

test('bench.selftest.baseline_rules', () => {
  const current = write('current.json', synthetic())
  assert.equal(execute('--baseline', join(folder, 'none.json'), '--current', current).status, 2)
  const partial = compare(synthetic(), synthetic((d) => { d.plan = 'pr' }))
  assert.equal(partial.status, 2)
  assert.match(partial.stderr, /BL-1/)
  assert.equal(compare(synthetic((d) => { d.plan = 'pr' })).status, 0, 'the current document may have the plan pr')
  assert.equal(compare(synthetic(), 'no document').status, 2)
  assert.equal(compare(synthetic(), synthetic((d) => { d.repeats = 4 })).status, 2)
  assert.equal(compare(synthetic((d) => { d.repeats = 4 })).status, 2)
  assert.equal(compare(synthetic(), synthetic(() => {}, 'native')).status, 2)
  assert.equal(compare(synthetic(() => {}, 'native')).status, 2)
  assert.equal(compare(synthetic((d) => { d.module = null })).status, 2)
  for (const args of [[], ['--baseline', current], ['--cross', current], ['--quick'], ['--cross', current, current]]) assert.equal(execute(...args).status, 2, args.join(' '))
})

test('bench.fixture.cross_target', () => {
  const out = join(import.meta.dirname, '../out')
  const documents = readdirSync(out).filter((name) => name.endsWith('.json')).map((name) => JSON.parse(readFileSync(join(out, name), 'utf8')))
  const [native, wasm] = ['native', 'wasm32'].map((target) => documents.find((document) => document.target === target))
  assert.ok(native && wasm, 'bench/out/ needs a native and a wasm32 document')
  const crossed = (change) => {
    const other = structuredClone(wasm)
    change(other)
    return execute('--cross', write('native.json', native), write('wasm32.json', other))
  }
  const equal = crossed(() => {})
  assert.equal(equal.status, 0, equal.stdout)
  const changed = crossed((d) => { d.cases[3].fixture_digest = 'f'.repeat(64) })
  assert.equal(changed.status, 1)
  assert.match(changed.stdout, new RegExp(`^${RegExp.escape(wasm.cases[3].id)}: the outputs`, 'm'))
  assert.equal(execute('--cross', join(folder, 'native.json'), join(folder, 'wasm32.json'), '--summary', join(folder, 'none.md')).status, 2)
  assert.equal(crossed((d) => { d.cases = [{ ...d.cases[0], id: 'hash.none' }] }).status, 2)
})
