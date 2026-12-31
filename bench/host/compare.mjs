// The comparison of benchmark documents (RFC-0019, "Gates and regression policy"). Timing gives warnings only.
// Exit codes: 0 pass, 1 a gate failed, 2 missing or invalid input.
import { appendFileSync, readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { violations } from './validate.mjs'

const USAGE = 'usage: compare.mjs --baseline FILE --current FILE [--summary FILE] | --cross NATIVE WASM'

class BadInput extends Error {}

function load(file) {
  let document
  try {
    document = JSON.parse(readFileSync(file, 'utf8'))
  } catch (error) {
    throw new BadInput(`${file}: ${error.message}`)
  }
  const invalid = violations(document)
  if (invalid.length > 0) throw new BadInput(`${file} is not valid:\n${invalid.join('\n')}`)
  return document
}

const whole = (n) => Math.round(n).toLocaleString('en-US')
const signed = (n, text) => (n < 0 ? `-${text(-n)}` : `+${text(n)}`)

// The size gate, for two Wasm documents. The products of integers stand for the factor 1.05 without a binary fraction.
function moduleSize(baseline, current) {
  const [before, now] = [baseline.module.gzip_bytes, current.module.gzip_bytes]
  const passed = 100 * now <= 105 * before
  return { passed, line: `Module size gate ${passed ? 'passed' : 'FAILED'}: ${whole(now)} bytes gzipped, baseline ${whole(before)}, limit ${whole(Math.floor((105 * before) / 100))}.` }
}

function note(before, now, sameMachine) {
  if (!before) return 'not in the baseline'
  if (before.class !== now.class) return 'another class in the baseline'
  if (!sameMachine) return 'informational'
  const slower = 100 * now.median_ns > 115 * before.median_ns && now.median_ns - before.median_ns > now.iqr_ns + before.iqr_ns
  return slower ? 'WARNING: slower' : ''
}

function row(before, now, sameMachine) {
  const cells = [`\`${now.id}\``]
  if (before) {
    const shift = now.median_ns - before.median_ns
    const percent = before.median_ns > 0 ? ` (${signed((100 * shift) / before.median_ns, (n) => n.toFixed(1))} %)` : ''
    cells.push(whole(before.median_ns), whole(now.median_ns), signed(shift, whole) + percent, whole(before.iqr_ns + now.iqr_ns))
  } else cells.push('', whole(now.median_ns), '', '')
  cells.push(note(before, now, sameMachine))
  return `| ${cells.join(' | ')} |`
}

function compare(baseline, current) {
  if (baseline.plan !== 'full') throw new BadInput('the baseline has not the plan full (BL-1)')
  if (baseline.target !== current.target) throw new BadInput(`the baseline is for ${baseline.target}, the current document for ${current.target}`)
  if (current.target === 'wasm32' && !(baseline.module && current.module)) throw new BadInput('a wasm32 document has no module')
  const size = current.target === 'wasm32' ? moduleSize(baseline, current) : null
  const sameMachine = ['label', 'arch', 'cpu_model'].every((field) => baseline.runner[field] === current.runner[field])
  const earlier = new Map(baseline.cases.map((item) => [item.id, item]))
  const lines = [`### Benchmarks on ${current.target} against the baseline`, '']
  if (size) lines.push(size.line, '')
  if (!sameMachine) lines.push('The two documents come from different machines, so the times are informational.', '')
  lines.push('Times are medians in nanoseconds. The spread is the sum of the two quartile ranges.', '')
  lines.push('| Case | Baseline | Current | Difference | Spread | Note |', '|---|---|---|---|---|---|')
  lines.push(...current.cases.map((item) => row(earlier.get(item.id), item, sameMachine)))
  return { text: `${lines.join('\n')}\n`, passed: size === null || size.passed }
}

function cross(native, wasm) {
  if (native.target !== 'native' || wasm.target !== 'wasm32') throw new BadInput('--cross takes a native and a wasm32 document, in this order')
  const digests = new Map(native.cases.map((item) => [item.id, item.fixture_digest]))
  const shared = wasm.cases.filter((item) => digests.has(item.id))
  if (shared.length === 0) throw new BadInput('the two documents have no case in common')
  const different = shared.filter((item) => item.fixture_digest !== digests.get(item.id))
  const lines = different.map((item) => `${item.id}: the outputs of the two targets differ`)
  return { text: `${[...lines, `${shared.length - different.length} of ${shared.length} cases have equal outputs on both targets.`].join('\n')}\n`, passed: different.length === 0 }
}

function run(args) {
  let parsed
  try {
    const string = { type: 'string' }
    parsed = parseArgs({ args, allowPositionals: true, options: { baseline: string, current: string, summary: string, cross: { type: 'boolean' } } })
  } catch (error) {
    throw new BadInput(`${error.message}\n${USAGE}`)
  }
  const { values: { baseline, current, summary, cross: outputs }, positionals } = parsed
  if (outputs ? positionals.length !== 2 || baseline || current || summary : positionals.length !== 0 || !baseline || !current) throw new BadInput(USAGE)
  const { text, passed } = outputs ? cross(...positionals.map(load)) : compare(load(baseline), load(current))
  process.stdout.write(text)
  // A job summary collects the output of several commands.
  if (summary) appendFileSync(summary, text)
  return passed ? 0 : 1
}

if (import.meta.main) {
  try {
    process.exitCode = run(process.argv.slice(2))
  } catch (error) {
    console.error(`compare.mjs: ${error.message}`)
    process.exitCode = 2
  }
}
