// The orchestrator of the benchmarks (RFC-0019, "Runner architecture"): five repeats, one process per case and repeat.
// Exit codes: 0 the document is written and valid, 1 a gate failed, 2 it could not run.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { cpus } from 'node:os'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { gzipSync } from 'node:zlib'
import { caseFigures, median, runFigures } from './stats.mjs'
import { violations } from './validate.mjs'

const ROOT = fileURLToPath(new URL('../../', import.meta.url))
const REPEATS = 5
const USAGE = 'usage: run.mjs --target native|wasm32 --plan pr|full --out FILE [--bin FILE] [--wasm FILE]'

export const catalogue = JSON.parse(readFileSync(new URL('../cases.json', import.meta.url), 'utf8'))

/** The size that the catalogue gives for a field of a case. */
export function expectedSize({ id, profile }, field) {
  const size = catalogue.sizes[profile]?.[field] ?? null
  // The length of a SHRINCS signature depends on the path, which is the end of the id.
  return size !== null && typeof size === 'object' ? size[id.split('.').at(-1)] ?? null : size
}

/** The sizes of a case that differ from the catalogue, one line each. */
export const wrongSizes = (item, sizes) =>
  Object.entries(sizes)
    .filter(([field, observed]) => observed !== null && observed !== expectedSize(item, field))
    .map(([field, observed]) => `${item.id}: ${field} is ${observed} bytes, expected ${expectedSize(item, field)}`)

class Stop extends Error {
  constructor(code, message) {
    super(message)
    this.code = code
  }
}

// Whether the output of a runner is the record that it was asked for.
function isRecordOf(record, id, { warmup, iterations, batch }) {
  return record?.case === id && record.warmup === warmup && record.iterations === iterations && record.batch === batch &&
    Array.isArray(record.samples_ns) && record.samples_ns.length === iterations / batch && record.samples_ns.every((ns) => Number.isFinite(ns) && ns >= 0) &&
    typeof record.output_hex === 'string' && /^([0-9a-f]{2})+$/.test(record.output_hex) && record.sizes !== null && typeof record.sizes === 'object'
}

// Runs a case in a process of its own and returns the record that it prints.
function runCase([program, ...first], at, args, isRecord) {
  const child = spawnSync(program, [...first, ...args].map(String), { encoding: 'utf8' })
  const said = child.error?.message ?? (child.stderr.trim() || 'no message')
  if (child.status === 1) throw new Stop(1, `${at}: an operation failed: ${said}`)
  if (child.status !== 0) throw new Stop(2, `${at}: the runner stopped with ${child.status ?? child.signal ?? 'no exit code'}: ${said}`)
  let record = null
  try {
    record = JSON.parse(child.stdout)
  } catch {
    // Handled below, with the other records that are none.
  }
  if (!isRecord(record)) throw new Stop(2, `${at}: no run record`)
  return record
}

function timedRun(command, { id, class: name }, repeat) {
  const counts = catalogue.classes[name]
  const args = ['--case', id, '--warmup', counts.warmup, '--iterations', counts.iterations]
  return runCase(command, `${id}, repeat ${repeat}`, args, (record) => isRecordOf(record, id, counts))
}

const stackPeak = (command, { id }) =>
  runCase(command, `${id}, stack`, ['--case', id, '--stack'], (record) => record?.case === id && Number.isInteger(record.stack_peak_bytes) && record.stack_peak_bytes > 0).stack_peak_bytes

function caseEntry(stack, { id, group, profile, class: name, experimental }, records) {
  const runs = records.map((record) => runFigures(record.samples_ns))
  const figure = (field, of) => (records.some((record) => record[field] === null) ? null : of(records.map((record) => record[field])))
  return {
    id, group, profile, class: name, experimental, ...catalogue.classes[name], ...caseFigures(runs), runs,
    memory: {
      heap_bytes_per_op: figure('heap_bytes_per_op', median),
      peak_rss_bytes: figure('peak_rss_bytes', median),
      linear_memory_bytes: figure('linear_memory_bytes', (sizes) => Math.max(...sizes)),
      stack_peak_bytes: stack,
      stack_peak_reason: stack === null ? 'not measured on native' : null,
    },
    sizes: records[0].sizes,
    fixture_digest: createHash('sha256').update(records[0].output_hex).digest('hex'),
  }
}

// The first line that a program prints.
function ask(program, args) {
  const child = spawnSync(program, args, { cwd: ROOT, encoding: 'utf8' })
  if (child.status !== 0) throw new Stop(2, `${program} ${args.join(' ')} failed`)
  return child.stdout.split('\n')[0]
}

/** The `runner` object. The compiler and the linker belong to the module, so a native document has neither. */
export function machine(target, started) {
  const tool = (name) => (target === 'wasm32' && process.env[name]) || null
  return {
    commit: ask('git', ['rev-parse', 'HEAD']),
    blood: ask('blood', ['--version']).split(' ')[1],
    node: process.version,
    clang: tool('BENCH_CLANG'),
    wasm_ld: tool('BENCH_WASM_LD'),
    os: process.platform,
    arch: process.arch,
    cpu_model: cpus()[0]?.model ?? null,
    label: process.env.BENCH_LABEL || 'local',
    started_at: started.toISOString(),
  }
}

function moduleFigures(file) {
  const bytes = readFileSync(file)
  return { bytes: bytes.length, gzip_bytes: gzipSync(bytes, { level: 9 }).length, sha256: createHash('sha256').update(bytes).digest('hex') }
}

function options(args) {
  let values
  try {
    const string = { type: 'string' }
    ;({ values } = parseArgs({ args, options: { target: string, plan: string, out: string, bin: string, wasm: string } }))
  } catch (error) {
    throw new Stop(2, `${error.message}\n${USAGE}`)
  }
  // The file of the other target would have no effect.
  if (!(values.target === 'native' ? values.wasm === undefined : values.target === 'wasm32' && values.bin === undefined)) throw new Stop(2, USAGE)
  if (!['pr', 'full'].includes(values.plan) || !values.out) throw new Stop(2, USAGE)
  return values
}

function run(args) {
  const { target, plan, out, bin = `${ROOT}sanguine-bench`, wasm = `${ROOT}sanguine.wasm` } = options(args)
  // A run that fails leaves no document of an earlier one behind.
  rmSync(out, { force: true })
  const runner = machine(target, new Date())
  const module = target === 'wasm32' ? moduleFigures(wasm) : null
  const command = target === 'wasm32' ? [process.execPath, fileURLToPath(new URL('case.mjs', import.meta.url)), '--wasm', resolve(wasm)] : [resolve(bin)]
  const cases = catalogue.cases.filter((item) => plan === 'full' || item.pr)
  const records = new Map(cases.map((item) => [item.id, []]))
  const failures = new Set()
  for (let repeat = 1; repeat <= REPEATS; repeat += 1) {
    for (const item of cases) {
      const record = timedRun(command, item, repeat)
      const earlier = records.get(item.id)
      for (const line of wrongSizes(item, record.sizes)) failures.add(line)
      if (earlier.length > 0 && earlier[0].output_hex !== record.output_hex) failures.add(`${item.id}: the output of repeat ${repeat} differs from the first`)
      earlier.push(record)
    }
    console.log(`repeat ${repeat} of ${REPEATS}: ${cases.length} cases`)
  }
  if (failures.size > 0) throw new Stop(1, [...failures].join('\n'))
  const document = { schema: 'sanguine.bench/v1', target, plan, repeats: REPEATS, runner, module, cases: cases.map((item) => caseEntry(target === 'wasm32' ? stackPeak(command, item) : null, item, records.get(item.id))) }
  const invalid = violations(document)
  if (invalid.length > 0) throw new Stop(2, `the document is not valid:\n${invalid.join('\n')}`)
  mkdirSync(dirname(resolve(out)), { recursive: true })
  writeFileSync(out, `${JSON.stringify(document, null, 1)}\n`)
  console.log(`${out}: ${cases.length} cases`)
}

if (import.meta.main) {
  try {
    run(process.argv.slice(2))
  } catch (error) {
    console.error(`run.mjs: ${error.message}`)
    process.exitCode = error instanceof Stop ? error.code : 2
  }
}
