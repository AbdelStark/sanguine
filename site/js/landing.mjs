// The front page: one key exchange in the Worker, the theorems of the axiom report, and six figures of the benchmarks.
import { time } from './bench.mjs'

/** The six cases, and what they are called on the page. */
export const FIGURES = [
  ['mlkem.768.transfuse', 'ML-KEM-768, encapsulate'], ['mlkem.768.absorb', 'ML-KEM-768, decapsulate'],
  ['mldsa.65.seal', 'ML-DSA-65, sign'], ['mldsa.65.verify', 'ML-DSA-65, verify'],
  ['slhdsa.sha2-128f.seal', 'SLH-DSA-SHA2-128f, sign'], ['shrincs.seal.stateful', 'SHRINCS, sign with the counter'],
]

/** One `[name, axioms]` for each theorem of the report, or none if the text is no report. */
export function theorems(source) {
  try {
    const report = JSON.parse(source)
    return Array.isArray(report) ? report.map(({ name, axioms }) => [name.split('.').at(-1), axioms.join(', ')]) : []
  } catch { return [] }
}

/** The median of a case as text. */
export function figure(source, id) {
  try { return time(JSON.parse(source).cases.find((c) => c.id === id).median_ns) } catch { return 'no data' }
}

async function start() {
  const [{ el }, { Controller, missingFeature }, { kemExchange, kemOpen }, { toHex }] = await Promise.all([import('./bytes.mjs'), import('./controller.mjs'), import('./examples.mjs'), import('./hex.mjs')])
  const $ = (id) => document.getElementById(id)
  const text = (reply) => reply.then((r) => (r.ok ? r.text() : ''), () => '')
  const [axioms, native, wasm32] = [text(fetch('data/axioms.json')), text(fetch('data/bench-native.json')), text(fetch('data/bench-wasm32.json'))]

  const controller = new Controller({
    spawn: () => new Worker(new URL('worker.mjs', import.meta.url), { type: 'module' }),
    tell: ({ type }) => {
      if (type !== 'state') return
      $('again').disabled = controller.state !== 'ready'
      if (controller.state === 'failed') $('exchange').textContent = controller.failure.message
    },
  })
  const exchange = async () => {
    try {
      const made = await kemExchange((...request) => controller.request(...request), { profile: 0x0102 })
      const { shared, same } = await kemOpen((...request) => controller.request(...request), made)
      const spaced = (bytes) => toHex(bytes.subarray(0, 8)).replace(/../g, '$& ').trim()
      $('exchange').replaceChildren(el('span', {}, `Alice ${spaced(shared)} …`), el('span', {}, `Bob   ${spaced(made.sent.shared)} …`), el('span', {}, same ? 'The same 32 bytes.' : 'They differ. This is a defect: please report it.'))
      // At most 0.42 of a step along each edge, so the nearest lattice point stays the one that it left.
      const [s, t] = [made.sent.ciphertext[0], made.sent.ciphertext[1]].map((b) => (b / 127.5 - 1) * .42)
      $('live').setAttribute('cx', (430 + s * 78 + t * 18).toFixed(1))
      $('live').setAttribute('cy', (340 - s * 18 + t * 78).toFixed(1))
    } catch (failure) {
      $('exchange').textContent = failure.message
    }
  }
  const missing = missingFeature()
  if (missing) $('exchange').textContent = missing
  else {
    $('again').addEventListener('click', exchange)
    controller.start().then(() => {
      if (controller.state !== 'ready') return
      const { bytes, commit, sha256 } = controller.module
      $('module').textContent = `sanguine.wasm, ${bytes.toLocaleString('en')} bytes, commit ${commit.slice(0, 7)}, SHA-256 ${sha256}`
      return exchange()
    })
  }

  const list = theorems(await axioms)
  if (list.length) $('theorems').replaceChildren(...list.map(([name, uses]) => el('tr', {}, el('th', { scope: 'row' }, el('code', {}, name)), el('td', {}, uses))))
  const [a, b] = [await native, await wasm32]
  $('figures').replaceChildren(...FIGURES.map(([id, label]) => el('tr', {}, el('th', { scope: 'row' }, label, el('code', {}, id)), el('td', {}, figure(a, id)), el('td', {}, figure(b, id)))))
}

if (typeof document !== 'undefined') start()
