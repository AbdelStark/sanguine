// The benchmark page: one table for each document, with bars that are scaled within that table only.

/** Nanoseconds in a unit that reads well. `null` is text, never 0. */
export function time(ns) {
  if (ns == null) return 'not measured'
  const [unit, size] = ns < 1e3 ? ['ns', 1] : ns < 1e6 ? ['µs', 1e3] : ns < 1e9 ? ['ms', 1e6] : ['s', 1e9]
  return `${(ns / size).toLocaleString('en', { maximumSignificantDigits: 3, minimumSignificantDigits: 3 })} ${unit}`
}
const count = (n, unit = '') => (n == null ? 'not measured' : `${n.toLocaleString('en', { maximumFractionDigits: n < 100 ? 1 : 0 })}${unit}`)
const words = (o, unit) => Object.entries(o ?? {}).filter(([, v]) => v !== null && typeof v === 'number').map(([k, v]) => `${k.replace(/_bytes.*$/, '').replaceAll('_', ' ')} ${v.toLocaleString('en')}${unit}`).join(', ')

/** One row for each case, in the order of the document, or `null` if the text is no benchmark document. */
export function rows(source) {
  let document
  try { document = JSON.parse(source) } catch { return null }
  if (!Array.isArray(document?.cases) || !document.cases.length || !document.runner) return null
  const longest = Math.log10(Math.max(...document.cases.map((c) => c.median_ns ?? 1), 10))
  return {
    document,
    rows: document.cases.map((c) => ({
      id: c.id, group: c.group, experimental: c.experimental ? 'experimental' : '',
      median: time(c.median_ns), p95: time(c.p95_ns), iqr: time(c.iqr_ns), rate: count(c.ops_per_sec, '/s'),
      memory: [words(c.memory, ' B'), c.memory?.stack_peak_bytes == null ? `stack peak: ${c.memory?.stack_peak_reason ?? 'not measured'}` : ''].filter(Boolean).join('; '),
      sizes: words(c.sizes, ' B') || 'none',
      // Times span six orders of magnitude, so the scale is logarithmic and starts at 10 ns.
      bar: c.median_ns == null ? 0 : Math.max(.01, (Math.log10(c.median_ns) - 1) / (longest - 1)),
    })),
  }
}

const GROUPS = { hash: 'Hash functions, one block', ntt: 'Number theoretic transform', mlkem: 'ML-KEM', mldsa: 'ML-DSA', slhdsa: 'SLH-DSA', shrincs: 'SHRINCS', shrincsplusref: 'ShrincsPlusRef' }

function render(area, source, file, { el, svg }) {
  const found = rows(source)
  if (!found) return area.replaceChildren(el('p', {}, 'no data. ', el('a', { href: file }, `Open ${file}`)))
  const { runner, module, plan, repeats } = found.document
  const fact = (name, value) => el('div', {}, el('dt', {}, name), el('dd', {}, value))
  const body = el('tbody')
  let group
  for (const r of found.rows) {
    if (r.group !== group) body.append(el('tr', { class: 'group' }, el('th', { colspan: 8, scope: 'colgroup' }, GROUPS[group = r.group] ?? group)))
    const bar = svg('svg', { viewBox: '0 0 100 6', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, svg('rect', { width: (r.bar * 100).toFixed(1), height: 6 }))
    body.append(el('tr', {}, el('th', { scope: 'row' }, r.id, r.experimental && ` (${r.experimental})`), el('td', { class: 'n' }, r.median), el('td', {}, bar),
      el('td', { class: 'n' }, r.p95), el('td', { class: 'n' }, r.iqr), el('td', { class: 'n' }, r.rate), el('td', {}, r.sizes), el('td', {}, r.memory)))
  }
  area.replaceChildren(
    el('dl', {}, fact('Runner', runner.label), fact('Processor', runner.cpu_model ?? 'the platform reported none'), fact('Commit', runner.commit.slice(0, 12)),
      fact('Toolchain', ['blood', 'node', 'clang', 'wasm_ld'].filter((t) => runner[t]).map((t) => `${t} ${runner[t]}`).join(', ')), fact('Plan', `${plan}, ${found.rows.length} cases, ${repeats} runs each`),
      ...(module ? [fact('Module', `${count(module.bytes, ' bytes')}, ${count(module.gzip_bytes, ' bytes')} with gzip`)] : [])),
    el('div', { class: 'table', tabindex: 0, role: 'region', 'aria-label': `Cases, ${found.document.target}` }, el('table', { class: 'figures' },
      el('thead', {}, el('tr', {}, ...[['Case'], ['Median', 'n'], ['Logarithmic'], ['95th percentile', 'n'], ['Interquartile', 'n'], ['Rate', 'n'], ['Sizes'], ['Memory']].map(([h, c]) => el('th', { scope: 'col', class: c }, h)))), body)))
}

if (typeof document !== 'undefined' && document.getElementById('native')) {
  const { el } = await import('./bytes.mjs')
  const svg = (name, attributes, ...children) => {
    const e = document.createElementNS('http://www.w3.org/2000/svg', name)
    for (const [key, value] of Object.entries(attributes)) e.setAttribute(key, value)
    e.append(...children)
    return e
  }
  const text = (reply) => reply.then((r) => (r.ok ? r.text() : ''), () => '')
  const show = async (id, file, source) => render(document.getElementById(id), await source, file, { el, svg })
  show('native', 'data/bench-native.json', text(fetch('data/bench-native.json')))
  show('wasm32', 'data/bench-wasm32.json', text(fetch('data/bench-wasm32.json')))
}
