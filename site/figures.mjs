// Drawings for the landing page, made when the site is built.
const [a, b] = [[78, -18], [18, 78]]
const f = (n) => n.toFixed(1)

/// A piece of the lattice of the mark. The red point sits a little off the point (i, j).
export function lattice() {
  const at = (i, j) => [430 + i * a[0] + j * b[0], 340 + i * a[1] + j * b[1]]
  const inside = ([x, y]) => x > -40 && x < 940 && y > -40 && y < 720
  let lines = ''
  let points = ''
  for (let k = -8; k <= 8; k++) {
    for (const [p, q] of [[at(-8, k), at(8, k)], [at(k, -8), at(k, 8)]]) lines += `<path d="M${p.map(f)}L${q.map(f)}"/>`
    for (let i = -8; i <= 8; i++) if (inside(at(i, k))) points += `<circle cx="${f(at(i, k)[0])}" cy="${f(at(i, k)[1])}" r="8"${i === 0 && k === 0 ? ' id="origin"' : ''}/>`
  }
  return `<svg class="lattice" viewBox="0 0 900 680" preserveAspectRatio="xMidYMid slice" role="img" aria-label="A lattice of points. One red point sits a little off its place." id="lattice"><g class="lines">${lines}</g><g class="points">${points}</g><circle class="live" id="live" r="11" cx="462" cy="318"/></svg>`
}

/// A hash tree with sixteen leaves and the path that a signature carries.
export function tree() {
  const x = (level, i) => 20 + (i + .5) * 560 / 2 ** level
  const y = (level) => 30 + level * 66
  const leaf = 5
  let edges = ''
  let nodes = ''
  for (let level = 0; level <= 4; level++) {
    for (let i = 0; i < 2 ** level; i++) {
      const onPath = i === leaf >> (4 - level)
      const given = level > 0 && i === (leaf >> (4 - level) ^ 1)
      if (level) edges += `<path${onPath ? ' class="path"' : ''} d="M${f(x(level, i))} ${y(level)}L${f(x(level - 1, i >> 1))} ${y(level - 1)}"/>`
      nodes += `<circle class="${given ? 'given' : onPath ? 'path' : 'node'}" cx="${f(x(level, i))}" cy="${y(level)}" r="8"/>`
    }
  }
  return `<svg class="tree" viewBox="0 0 600 325" role="img" aria-label="A binary hash tree with sixteen leaves. One leaf, its path to the root and the four neighbours of that path are marked."><g class="edges">${edges}</g>${nodes}</svg>`
}

/// The profiles of RFC-0003, one well for each. The area of a circle is its number of bytes.
export function card(rfc) {
  const rows = new Map()
  for (const line of rfc.split('\n')) {
    const cells = line.split('|').map((c) => c.trim().replaceAll('`', ''))
    if (!/^0x0/.test(cells[1] ?? '')) continue
    const [, , profile, tier, scheme, category, key, , ciphertext, , signature] = cells
    const row = rows.get(scheme) ?? rows.set(scheme, new Map()).get(scheme)
    row.set(tier, { profile: profile.replace(/ \(.*/, ''), category, key: Number(key), sent: Number(ciphertext) || Number(signature), kind: Number(ciphertext) ? 'ciphertext' : 'signature' })
  }
  const label = { MlKem: 'ML-KEM', MlDsa: 'ML-DSA', SlhSha2S: 'SLH-DSA SHA2 small', SlhSha2F: 'SLH-DSA SHA2 fast', SlhShakeS: 'SLH-DSA SHAKE small', SlhShakeF: 'SLH-DSA SHAKE fast', Shrincs: 'SHRINCS (draft)', ShrincsPlusRef: 'ShrincsPlusRef (experimental)' }
  const count = [...rows.values()].reduce((n, r) => n + r.size, 0)
  if (count !== 20 || [...rows.keys()].some((s) => !label[s])) throw new Error(`RFC-0003 has ${count} profiles that the card can read, not 20`)
  const number = (n) => n.toLocaleString('en')
  const radius = (bytes) => Math.sqrt(bytes) * .205
  const well = (p) => {
    const [key, sent] = [radius(p.key), radius(p.sent)]
    return `<td><svg viewBox="-50 -48 100 96" aria-hidden="true"><circle class="well" r="47"/><circle class="sent" r="${f(sent)}"/><circle class="key" r="${f(Math.max(key, .8))}"/></svg><b>${p.profile}</b><span>key ${number(p.key)}</span><span>${p.kind} ${number(p.sent)}</span></td>`
  }
  return `<table class="card"><thead><tr><td></td>${[['TypeO', 'categories 1 and 2'], ['TypeA', 'category 3'], ['TypeAB', 'category 5']].map(([t, c]) => `<th scope="col"><b>${t}</b> ${c}</th>`).join('')}</tr></thead><tbody>${[...rows].map(([scheme, tiers]) => `<tr><th scope="row">${label[scheme]}</th>${['TypeO', 'TypeA', 'TypeAB'].map((t) => (tiers.has(t) ? well(tiers.get(t)) : '<td class="none">none</td>')).join('')}</tr>`).join('')}</tbody></table>`
}

/// The public signatures of the facade, from `blood map --sig`, one block for each namespace.
const FACADE = ['marrow', 'pulse', 'clot', 'assay', 'dialysis']
export function signatures(map) {
  const items = map.split('\n').filter((line) => line.startsWith('  ')).map((line) => line.trim())
  const out = {}
  for (const name of [...FACADE, 'fault']) {
    const own = name === 'fault' ? /^sanguine\.Fault\b/ : new RegExp(`^sanguine\\.${name}\\.(?!harness\\b)`)
    const mine = items.filter((line) => own.test(line.match(/^pub (?:linear )?(?:service|trait|enum|struct|const|fn|layer) (\S+)/)?.[1] ?? line.match(/^impl.* for (\S+)$/)?.[1] ?? ''))
      .map((line) => line.replaceAll(/\bsanguine\.(?=[a-zA-Z])/g, '').replace(/\( /, '(').replace(/, \)/g, ')').replace(/, >/g, '>'))
    if (!mine.length) throw new Error(`signatures.txt has nothing of ${name}`)
    const order = (line) => ['pub service', 'pub trait', 'pub enum', 'pub linear', 'pub struct', 'pub const', 'pub fn', 'pub layer'].findIndex((k) => line.startsWith(k)) >>> 0
    const text = [...new Set(mine)].sort((x, y) => order(x) - order(y) || (x < y ? -1 : 1)).map((line) => wrap(line)).join('\n')
    out[`signatures_${name}`] = `<pre tabindex="0"><code>${text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')}</code></pre>`
  }
  return out
}

// A long signature gets its `needs` and `fails` on lines of their own.
const wrap = (line) => (line.length <= 88 ? line : line.replace(/ (needs|fails) /g, '\n    $1 '))
