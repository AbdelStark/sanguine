// The figures of the comparison page, drawn from the documents in bench/versus/results when the site is built.
import { FAMILIES, caseTitle, control, readResults, rows, standings, time } from '../bench/versus/lib/tables.mjs'
import { escape } from './markdown.mjs'

const ROW = 22
const NAME = 178
const PANEL = 186
const GAP = 10
const VALUE = 62
const WIDTH = NAME + 3 * PANEL + 2 * GAP
const f = (n) => n.toFixed(1)

/** One lane of one scheme: a row for each library and a column for each operation. Times are on a log scale. */
function figure(document, scheme, operations, lane) {
  const columns = operations.map((operation) => rows(document, `${scheme}.${operation}`, lane))
  const names = new Map(columns.flatMap((list) => list.map((row) => [row.entry.id, row])))
  // Sorted by the geometric mean of what a library has, relative to sanguine.
  const score = (id) => {
    const own = columns.flatMap((list) => list.filter((row) => row.entry.id === id).map((row) => Math.log(row.relative.ratio)))
    return own.reduce((a, b) => a + b, 0) / own.length
  }
  const ids = [...names.keys()].sort((a, b) => score(a) - score(b))
  const top = 30
  const height = top + ids.length * ROW + 26
  const y = (id) => top + ids.indexOf(id) * ROW + ROW / 2
  let body = ids.map((id) => {
    const { entry, own } = names.get(id)
    return `<text class="${own ? 'name own' : 'name'}" x="0" y="${y(id) + 4}">${escape(entry.library.replace(/ \(.*/, ''))} <tspan class="language">${escape(entry.language.replace(' and assembly', ', asm').replace('WebAssembly', 'Wasm').replace('JavaScript', 'JS').replace('Blood (Wasm)', 'Wasm'))}</tspan></text>`
  }).join('')
  columns.forEach((list, c) => {
    const left = NAME + c * (PANEL + GAP)
    const plot = PANEL - VALUE - 8
    const [low, high] = [Math.min(...list.map((row) => row.interval[0])) / 1.15, Math.max(...list.map((row) => row.interval[1])) * 1.15]
    const x = (ns) => left + 4 + (Math.log(ns / low) / Math.log(high / low)) * plot
    body += `<text class="head" x="${left + 4}" y="14">${caseTitle(`${scheme}.${operations[c]}`).replace(/^\S+ /, '')}</text>`
    for (let exponent = Math.ceil(Math.log10(low)); 10 ** exponent <= high; exponent++) {
      body += `<path class="grid" d="M${f(x(10 ** exponent))} ${top - 6}V${height - 20}"/><text class="tick" x="${f(x(10 ** exponent))}" y="${height - 6}">${time(10 ** exponent).replace(/\.0+ /, ' ')}</text>`
    }
    const own = list.find((row) => row.own)
    if (own) body += `<path class="reference" d="M${f(x(own.time))} ${top - 6}V${height - 20}"/>`
    for (const row of list) {
      const at = y(row.entry.id)
      const [from, to] = row.interval.map(x)
      body += `<g class="${row.own ? 'mark own' : 'mark'}"><title>${escape(`${row.entry.library}: ${time(row.time)}, 95% interval ${time(row.interval[0])} to ${time(row.interval[1])}`)}</title>`
        + `<rect class="hit" x="${left}" y="${at - ROW / 2}" width="${PANEL}" height="${ROW}"/><path d="M${f(from)} ${at}H${f(to)}"/><circle cx="${f(x(row.time))}" cy="${at}" r="4.5"/><text x="${left + PANEL}" y="${at + 4}">${time(row.time)}</text></g>`
    }
  })
  const label = `${caseTitle(`${scheme}.${operations[0]}`).replace(/ .*/, '')}, ${lane}. ${operations.map((operation, c) => `${caseTitle(`${scheme}.${operation}`).replace(/^\S+ /, '')}: ${columns[c].map((row) => `${row.entry.library} ${time(row.time)}`).join(', ')}`).join('. ')}.`
  return `<div class="versus" tabindex="0" role="region" aria-label="Times of ${escape(scheme)}, ${lane}"><svg viewBox="0 0 ${WIDTH} ${height}" role="img" aria-label="${escape(label)}">${body}</svg></div>`
}

const KEM = ['keygen', 'encaps', 'decaps']
const SIGNATURE = ['keygen', 'sign', 'verify']

/** The fragments of site/docs/comparison.md. */
export function versus() {
  const documents = readResults(new URL('../bench/versus/results', import.meta.url).pathname)
  const holding = (id) => documents.find((document) => document.cases[id])
  const out = {}
  for (const [name, scheme, operations] of [['mlkem', 'mlkem.768', KEM], ['mldsa', 'mldsa.65', SIGNATURE], ['slhdsa_sha2', 'slhdsa.sha2-128s', SIGNATURE], ['slhdsa_shake', 'slhdsa.shake-128f', SIGNATURE]]) {
    for (const lane of ['portable', 'native', 'javascript']) out[`versus_${name}_${lane}`] = figure(holding(`${scheme}.keygen`), scheme, operations, lane)
  }
  // The place of sanguine and its distance from the fastest library, per family and lane.
  const places = FAMILIES.map(([name, prefix]) => {
    const cells = ['portable', 'native', 'javascript'].map((lane) => {
      const list = standings(documents, prefix, lane)
      const first = list[0]
      return `<td>${list.findIndex((row) => row.own) + 1} of ${list.length}</td><td>${first.own ? 'is the fastest' : `${(1 / first.score).toFixed(1)}× ${escape(first.entry.library)}`}</td>`
    })
    return `<tr><th scope="row">${name}</th>${cells.join('')}</tr>`
  })
  out.versus_places = `<div class="table" tabindex="0" role="region" aria-label="The place of sanguine"><table><thead><tr><td></td>${['Portable code', 'Best of each', 'From JavaScript'].map((title) => `<th scope="col">${title}: place</th><th scope="col">time against the fastest</th>`).join('')}</tr></thead><tbody>${places.join('')}</tbody></table></div>`
  const facts = documents.map((document) => {
    const { typical, largest } = control(document)
    return `<li>${escape(document.label)}: ${Object.keys(document.cases).length} cases, ${document.settings.rounds} rounds. sanguine against itself differs by ${(100 * typical).toFixed(1)} percent in the typical case and ${(100 * largest).toFixed(1)} percent in the worst.</li>`
  })
  out.versus_control = `<ul>${facts.join('')}</ul>`
  return out
}
