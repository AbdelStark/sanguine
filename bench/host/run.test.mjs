import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { drawByte, message } from './case.mjs'
import { catalogue, expectedSize, machine } from './run.mjs'
import { violations } from './validate.mjs'

const ROOT = fileURLToPath(new URL('../../', import.meta.url))
const BIN = join(ROOT, 'sanguine-bench')
const folder = mkdtempSync(join(tmpdir(), 'bench-host-'))
after(() => rmSync(folder, { recursive: true }))

const WASM = join(ROOT, 'sanguine.wasm')
const native = (...args) => spawnSync(BIN, args, { encoding: 'utf8' })
const wasm = (...args) => spawnSync(process.execPath, [join(ROOT, 'bench/host/case.mjs'), ...args], { encoding: 'utf8' })
// Both runners, each as a function of a case and its counts.
const runners = [native, (...args) => wasm('--wasm', WASM, ...args)].map((run) => (id, warmup, iterations) => run('--case', id, '--warmup', String(warmup), '--iterations', String(iterations)))
const count = (items, key) => Object.fromEntries(Object.entries(Object.groupBy(items, key)).map(([name, group]) => [name, group.length]))

test('bench.selftest.catalogue', () => {
  const ids = catalogue.cases.map((item) => item.id)
  for (const run of [native, wasm]) assert.deepEqual(run('--list').stdout.trimEnd().split('\n').toSorted(), ids.toSorted())
  assert.equal(new Set(ids).size, 72)
  assert.deepEqual(count(catalogue.cases, (item) => item.class), { kernel: 10, fast: 33, slow: 13, very_slow: 16 })
  assert.equal(catalogue.cases.filter((item) => item.pr).length, 49)
  assert.deepEqual(catalogue.cases.filter((item) => item.experimental).map((item) => item.group), Array(3).fill('shrincsplusref'))
})

test('the sizes of the catalogue are those of the data model', () => {
  const text = readFileSync(join(ROOT, 'docs/spec/03-data-model.md'), 'utf8').split('### Profile sizes')[1].split('\n### ')[0]
  const rows = [...text.matchAll(/^\| ((?:ML-|SLH-|SHRINCS|Shrincs).*) \|$/gm)].flatMap(([, row]) => {
    const [names, ...cells] = row.split(' | ')
    return names.split(', ').map((name) => [name, cells.slice(0, 4).map((cell) => cell.replaceAll(',', ''))])
  })
  assert.deepEqual(rows.map(([name]) => name).toSorted(), Object.keys(catalogue.sizes).toSorted())
  for (const [name, cells] of rows) {
    const size = catalogue.sizes[name]
    const signature = size.signature !== null && typeof size.signature === 'object' ? `548 to 4615 stateful; ${size.signature.stateless} stateless` : size.signature
    assert.deepEqual([size.public_key, size.secret_key, size.ciphertext, signature].map((n) => String(n ?? '—')), cells, name)
    assert.equal(size.shared_secret, name.startsWith('ML-KEM') ? 32 : null, name)
  }
  assert.equal(expectedSize({ id: 'shrincs.seal.stateful', profile: 'SHRINCS' }, 'signature'), 660)
  assert.equal(expectedSize({ id: 'shrincs.verify.stateless', profile: 'SHRINCS' }, 'signature'), 5777)
  assert.equal(expectedSize({ id: 'hash.sha256', profile: null }, 'signature'), null)
})

test('bench.fixture.bytes: wasm32', () => {
  assert.equal(Buffer.from([0, 1, 2, 3].map((i) => drawByte(1, 0, i))).toString('hex'), '1194179a')
  assert.equal(Buffer.from(message(1).subarray(0, 4)).toString('hex'), '5add60e3')
  assert.equal(message(1).length, 32)
})

test('bench.fixture.determinism, and equal outputs of both runners (BN-2)', () => {
  const output = (run, id, warmup, iterations) => {
    const child = run(id, warmup, iterations)
    assert.equal(child.status, 0, child.stderr)
    return JSON.parse(child.stdout).output_hex
  }
  const keys = [...runners, ...runners].map((run) => output(run, 'mlkem.768.keygen', 20, 200))
  assert.equal(new Set(keys).size, 1)
  assert.equal(keys[0].length, 2 * (1184 + 2400))
  for (const id of ['hash.sha256', 'ntt.8380417.inverse']) {
    const records = runners.map((run) => JSON.parse(run(id, 1000, 10000).stdout))
    assert.equal(records[0].output_hex, records[1].output_hex, id)
    for (const { batch, samples_ns } of records) assert.deepEqual([batch, samples_ns.length], [100, 100], id)
  }
  // The warmup moves the first measured iteration to another draw.
  assert.notEqual(output(runners[1], 'mlkem.768.keygen', 0, 1), keys[0])
})

test('both runners refuse an unknown case and wrong counts', () => {
  for (const run of runners) {
    assert.equal(run('mlkem.768.encaps', 20, 200).status, 2)
    assert.equal(run('hash.sha256', 0, 150).status, 2)
    assert.equal(run('hash.sha256', 50, 100).status, 2)
    assert.equal(run('mlkem.768.keygen', 0, 0).status, 2)
    assert.equal(run('mlkem.768.keygen', 'a', 1).status, 2)
  }
  assert.equal(native().status, 2)
  assert.equal(wasm().status, 2)
  assert.equal(wasm('--quick').status, 2)
})

test('both runners stop at a failed operation', () => {
  for (const run of runners) {
    // The 257th signature of a key with 256 leaves is stateless, and the script has no draw for it.
    const last = run('shrincs.seal.stateful', 256, 1)
    assert.deepEqual([last.status, last.stdout], [1, ''])
    assert.match(last.stderr, /shrincs\.seal\.stateful: /)
  }
})

test('bench.selftest.load_failure', () => {
  const load = (bytes) => {
    const file = join(folder, 'module.wasm')
    writeFileSync(file, bytes)
    return wasm('--wasm', file, '--case', 'hash.sha256', '--warmup', '0', '--iterations', '100')
  }
  assert.equal(load('no module').status, 2)
  // A module with the one export `sg_abi_version`, which returns 2.
  const other = load(Buffer.from('0061736d010000000105016000017f030201000712010e73675f6162695f76657273696f6e00000a0601040041020b', 'hex'))
  assert.equal(other.status, 2)
  assert.match(other.stderr, /ABI version 2, not 1/)
  assert.equal(wasm('--wasm', join(folder, 'none.wasm'), '--case', 'hash.sha256', '--warmup', '0', '--iterations', '100').status, 2)
})

test('only a wasm32 document names the compiler and the linker', () => {
  Object.assign(process.env, { BENCH_CLANG: 'clang 1', BENCH_WASM_LD: 'lld 2', BENCH_LABEL: 'here' })
  const of = (target) => { const { clang, wasm_ld, label } = machine(target, new Date()); return [clang, wasm_ld, label] }
  assert.deepEqual([of('wasm32'), of('native')], [['clang 1', 'lld 2', 'here'], [null, null, 'here']])
  for (const name of ['BENCH_CLANG', 'BENCH_WASM_LD', 'BENCH_LABEL']) delete process.env[name]
  assert.deepEqual(of('wasm32'), [null, null, 'local'])
})

// A stand-in for the runner: a shell script that prints a file of its own for each case. `$2` is the id.
const program = join(folder, 'stand-in')
const out = join(folder, 'out', 'document.json')
function orchestrate({ change = () => {}, script = 'cat "$0-$2"', plan = 'pr' } = {}) {
  for (const item of catalogue.cases) {
    const { warmup, iterations, batch } = catalogue.classes[item.class]
    const sizes = Object.fromEntries(['public_key', 'secret_key', 'ciphertext', 'shared_secret', 'signature'].map((field) => [field, expectedSize(item, field)]))
    const record = { case: item.id, warmup, iterations, batch, samples_ns: Array(iterations / batch).fill(8), output_hex: '01', sizes, heap_bytes_per_op: 3, peak_rss_bytes: 4, linear_memory_bytes: null }
    change(record)
    writeFileSync(`${program}-${item.id}`, JSON.stringify(record))
  }
  writeFileSync(program, `#!/bin/sh\n${script}\n`, { mode: 0o755 })
  rmSync(`${program}.count`, { force: true })
  return spawnSync(process.execPath, [join(ROOT, 'bench/host/run.mjs'), '--target', 'native', '--plan', plan, '--out', out, '--bin', program], { encoding: 'utf8' })
}
const only = (id, change) => (record) => { if (record.case === id) change(record) }
// Runs `command` for the case in its n-th repeat only.
const inRepeat = (id, n, command) => `if [ "$2" = "${id}" ]; then echo >> "$0.count"; if [ "$(wc -l < "$0.count")" -eq ${n} ]; then ${command}; exit; fi; fi; cat "$0-$2"`

test('run.mjs writes a valid document from the records', () => {
  const write = (plan) => {
    const run = orchestrate({ plan })
    assert.equal(run.status, 0, run.stderr)
    const document = JSON.parse(readFileSync(out, 'utf8'))
    assert.deepEqual(violations(document), [])
    assert.equal(document.plan, plan)
    return document
  }
  assert.deepEqual(write('full').cases.map((item) => item.id), catalogue.cases.map((item) => item.id))
  const document = write('pr')
  assert.deepEqual(document.cases.map((item) => item.id), catalogue.cases.filter((item) => item.pr).map((item) => item.id))
  const { ops_per_sec, median_ns, p95_ns, iqr_ns, memory, fixture_digest } = document.cases.find((item) => item.id === 'mldsa.44.seal')
  assert.deepEqual({ ops_per_sec, median_ns, p95_ns, iqr_ns }, { ops_per_sec: 1.25e8, median_ns: 8, p95_ns: 8, iqr_ns: 0 })
  assert.deepEqual(memory, { heap_bytes_per_op: 3, peak_rss_bytes: 4, linear_memory_bytes: null, stack_peak_bytes: null, stack_peak_reason: 'not measured on native' })
  // SHA-256 of the two characters `01`.
  assert.equal(fixture_digest, '938db8c9f82c8cb58d3f3ef4fd250036a48d26a712753d2fde5abd03a85cabf4')
})

test('a wrong size names the case, the field and both values', () => {
  const run = orchestrate({ change: only('shrincs.verify.stateful', (record) => { record.sizes.signature = 661 }) })
  assert.equal(run.status, 1)
  assert.match(run.stderr, /shrincs\.verify\.stateful: signature is 661 bytes, expected 660/)
  assert.equal(existsSync(out), false, 'the document of the earlier run is gone')
  assert.equal(orchestrate({ change: only('hash.sha256', (record) => { record.sizes.signature = 0 }) }).status, 1)
})

test('an output that differs in one repeat names the case', () => {
  const run = orchestrate({ script: inRepeat('mlkem.512.keygen', 4, 'sed s/\\"01\\"/\\"02\\"/ "$0-$2"') })
  assert.equal(run.status, 1)
  assert.match(run.stderr, /mlkem\.512\.keygen: the output of repeat 4 differs from the first/)
})

test('a runner that cannot run or prints no record names the case and the repeat', () => {
  for (const command of ['exit 2', 'exit 0', 'echo null', 'kill -9 $$', 'cat "$0-$2"; exit 3', 'cat "$0-mlkem.512.absorb"']) {
    const run = orchestrate({ script: inRepeat('mlkem.512.keygen', 2, command) })
    assert.equal(run.status, 2, command)
    assert.match(run.stderr, /mlkem\.512\.keygen, repeat 2: /, command)
  }
  for (const change of [(r) => { r.samples_ns.pop() }, (r) => { r.samples_ns[0] = null }, (r) => { r.output_hex = '' }, (r) => { r.iterations = 100 }, (r) => { r.warmup = 0 }, (r) => { r.batch = 2 }, (r) => { delete r.sizes }]) {
    assert.equal(orchestrate({ change: only('mlkem.512.keygen', change) }).status, 2, String(change))
  }
  rmSync(program)
  const missing = spawnSync(process.execPath, [join(ROOT, 'bench/host/run.mjs'), '--target', 'native', '--plan', 'pr', '--out', out, '--bin', program], { encoding: 'utf8' })
  assert.deepEqual([missing.status, /hash\.sha256, repeat 1: /.test(missing.stderr)], [2, true])
})

test('a failed operation stops the run without a document', () => {
  const run = orchestrate({ script: inRepeat('mldsa.65.verify', 1, 'exit 1') })
  assert.equal(run.status, 1)
  assert.match(run.stderr, /mldsa\.65\.verify, repeat 1: an operation failed/)
  assert.equal(existsSync(out), false)
})

test('a document that breaks the schema is not written', () => {
  const run = orchestrate({ change: only('hash.sha256', (record) => { record.heap_bytes_per_op = 0.5 }) })
  assert.equal(run.status, 2)
  assert.match(run.stderr, /heap_bytes_per_op must be integer/)
  assert.equal(existsSync(out), false)
})

test('wrong options are a usage error', () => {
  const run = (...args) => spawnSync(process.execPath, [join(ROOT, 'bench/host/run.mjs'), ...args], { encoding: 'utf8' }).status
  assert.equal(run('--target', 'native', '--plan', 'nightly', '--out', out), 2)
  assert.equal(run('--target', 'wasm', '--plan', 'pr', '--out', out), 2)
  assert.equal(run('--target', 'native', '--plan', 'pr'), 2)
  assert.equal(run('--target', 'native', '--plan', 'pr', '--out', out, '--wasm', WASM), 2)
  assert.equal(run('--target', 'wasm32', '--plan', 'pr', '--out', out, '--bin', BIN), 2)
  assert.equal(run('--target', 'wasm32', '--plan', 'pr', '--out', out, '--wasm', join(folder, 'none.wasm')), 2)
  assert.equal(run('--quick'), 2)
})
