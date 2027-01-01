// The build, and every page that it writes.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import { test } from 'node:test'
import { HtmlValidate } from 'html-validate'
import { FIGURES, figure, theorems } from '../dist/js/landing.mjs'
import { rows, time } from '../dist/js/bench.mjs'
import { signatures } from '../figures.mjs'
import { render } from '../markdown.mjs'
import site from '../site.mjs'
import { dist, files, pages, read, root } from './helpers.mjs'

const policy = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; font-src 'self'; base-uri 'none'; form-action 'none'">`

test('site.build.markdown_fixture', () => {
  const { title, html } = render('# One\n\n## Two words\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n```sh\nls <x>\n```\n\n[there](a.md) and <script>alert(1)</script>\n', { link: (h) => h.replace('.md', '.html') })
  assert.equal(title, 'One')
  for (const part of ['<table', '<td>1</td>', '<code', 'ls &lt;x&gt;', 'id="two-words"', '<a href="a.html">there</a>', '&lt;script&gt;']) assert.ok(html.includes(part), part)
  assert.ok(!html.includes('<script'))
})

/** A copy of the repository without what is big and not needed. */
function copy() {
  const to = mkdtempSync(join(tmpdir(), 'site-'))
  const out = /^(vectors\/cache|site\/dist|site\/node_modules|bench\/out|bench\/host\/node_modules|spec\/\.lake|\.blood|sanguine[.-].*|sanguine-.*)$/
  cpSync(root, to, { recursive: true, filter: (from) => !out.test(relative(root, from)) })
  return to
}
const build = (tree) => spawnSync(process.execPath, [join(tree, 'site/build.mjs')], { encoding: 'utf8' })

test('site.build.inputs and site.build.deterministic', () => {
  const tree = copy()
  try {
    assert.equal(build(tree).status, 0)
    for (const file of files('site/dist', '')) if (/\.\w+$/.test(file)) assert.ok(readFileSync(join(dist, file)).equals(readFileSync(join(tree, 'site/dist', file))), file)
    const change = (file, edit, message) => {
      const path = join(tree, file)
      const before = readFileSync(path)
      edit(path)
      const { status, stderr } = build(tree)
      assert.equal(status, 1)
      assert.match(stderr, message)
      writeFileSync(path, before)
    }
    change('site/in/build.json', rmSync, /site\/in\/build\.json is missing/)
    change('site/pages/index.html', (p) => writeFileSync(p, '{{nothing}}'), /unknown placeholder nothing/)
    change('site/docs/status.md', (p) => writeFileSync(p, '# A\n\n{{nothing}}\n'), /unknown placeholder nothing/)
    change('site/docs/status.md', (p) => writeFileSync(p, 'No heading\n'), /no first-level heading/)
    change('site/docs/status.md', (p) => writeFileSync(p, '# A\n\n[x](nowhere.md)\n'), /does not exist/)
  } finally {
    rmSync(tree, { recursive: true, force: true })
  }
})

test('the staged files are published unchanged', () => {
  for (const [from, to] of site.copy) assert.ok(readFileSync(join(root, from)).equals(readFileSync(join(dist, to))), to)
})

test('site.banner and site.csp: every page carries both', () => {
  const text = site.warning.join(' ')
  assert.ok(read('docs/rfcs/RFC-0020-site-docs-and-playground.md').replaceAll(/\n> ?/g, ' ').includes(text))
  for (const { path, html } of pages()) {
    assert.equal(html.replaceAll(/<\/?strong>/g, '').split(text).length, 2, path)
    assert.ok(html.includes(`<meta charset="utf-8">\n${policy}\n`), path)
    const markup = html.replaceAll(/<(pre|code)>[\s\S]*?<\/\1>/g, '')
    assert.doesNotMatch(markup, /<style|\sstyle=|\son[a-z]+=|<script(?![^>]*\ssrc=)|role="button"/, path)
  }
})

// site/build.mjs resolves every internal link. This test covers what leaves the site.
test('site.links: no page loads from elsewhere, and a link out gives nothing away', () => {
  for (const { path, html } of pages()) {
    assert.doesNotMatch(html, /\ssrc="(https?:)?\/\/|<link rel="(?!canonical)[^"]*" href="(https?:)?\/\//, path)
    for (const [a] of html.matchAll(/<a [^>]*href="https?:[^>]*>/g)) assert.ok(a.includes('rel="noopener noreferrer"'), `${path}: ${a}`)
  }
  for (const file of files('site/dist/assets', '.css')) assert.doesNotMatch(read(`site/dist/assets/${file}`), /url\("?(https?:)?\/\//, file)
})

test('site.html.valid', async () => {
  const validator = new HtmlValidate({ extends: ['html-validate:standard'], rules: {
    'no-trailing-whitespace': 'off', 'long-title': 'off', 'doctype-style': 'off', 'void-style': 'off', 'require-sri': 'off',
    'no-implicit-button-type': 'error', 'valid-id': ['error', { relaxed: true }], 'tel-non-breaking': 'off',
  } })
  const problems = []
  for (const { path, html } of pages()) {
    for (const { messages } of (await validator.validateString(html)).results) problems.push(...messages.map((m) => `${path}:${m.line} ${m.ruleId}: ${m.message}`))
  }
  assert.deepEqual(problems, [])
})

const NETWORK = /\b(XMLHttpRequest|WebSocket|EventSource|WebTransport|sendBeacon|RTCPeerConnection|importScripts|serviceWorker)\b/
const STORAGE = /\b(localStorage|sessionStorage|indexedDB|cookie|cookieStore|caches)\b/
/** What a script of the site does that it must not. `worker` scripts may fetch two files. */
function scan(source) {
  const fetches = [...source.matchAll(/\bfetch\(([^)]*)\)/g)].map((m) => m[1])
  return [
    ...fetches.filter((a) => !/^'(?!\/\/|[a-z]+:)[^']+'$/.test(a)).map((a) => `fetch(${a})`),
    ...[NETWORK, STORAGE].flatMap((r) => source.match(r)?.[0] ?? []),
    ...[...source.matchAll(/\bcrypto\??\.(\w+(?:\.\w+)?)/g)].map((m) => m[1]).filter((u) => !['subtle', 'subtle.digest', 'getRandomValues'].includes(u)),
  ]
}

test('site.worker.static', () => {
  const scripts = Object.fromEntries(files('site/dist/js', '.mjs').map((f) => [f, read(`site/dist/js/${f}`).replaceAll(/^\s*(\/\/|\*|\/\*).*$/gm, '')]))
  for (const [name, source] of Object.entries(scripts)) assert.deepEqual(scan(source), [], name)
  const worker = ['worker.mjs', 'protocol.mjs', 'sanguine.mjs'].map((f) => scripts[f]).join('\n')
  assert.deepEqual([...worker.matchAll(/\bfetch\('([^']*)'\)/g)].map((m) => m[1]).sort(), ['../data/build.json', '../wasm/sanguine.wasm'])
  for (const [name, source] of Object.entries(scripts)) {
    if (!['worker.mjs', 'protocol.mjs', 'sanguine.mjs'].includes(name)) assert.doesNotMatch(source, /WebAssembly\.(instantiate|compile)|new WebAssembly\.|\bsg_|from '\.\/(sanguine|protocol)\.mjs'/, name)
  }
  assert.deepEqual(scan("fetch(url)"), ['fetch(url)'])
  assert.deepEqual(scan("fetch('https://x.org/a')"), ["fetch('https://x.org/a')"])
  assert.deepEqual(scan('localStorage.a = 1'), ['localStorage'])
  assert.deepEqual(scan('crypto.subtle.encrypt()'), ['subtle.encrypt'])
})

test('the playground has one live region, and a label for every control', () => {
  const html = read('site/dist/playground.html')
  assert.equal(html.match(/aria-live="polite"/g).length, 1)
  assert.ok(html.includes('role="alert"'))
  for (const [tag] of html.matchAll(/<(?:input|select|textarea)\b[^>]*>/g)) {
    const id = tag.match(/\sid="([^"]+)"/)?.[1]
    if (id && !/type="checkbox"/.test(tag)) assert.ok(html.includes(`<label for="${id}">`), tag)
    else assert.ok(new RegExp(`<label class="choice">${tag.replace(/[[\]()]/g, '\\$&')}`).test(html), tag)
  }
  assert.match(html, /<option value="replay">[^<]*test layer/)
  assert.match(html, /<option value="1265">ShrincsPlusRef, experimental<\/option>/)
  assert.equal(html.match(/<option[^>]*>SLH-DSA-\w+-\d+s \(slow\)/g).length, 6)
  assert.match(html, /<option[^>]* selected>SLH-DSA-SHA2-128f</)
  assert.match(html, /do not use a key from here anywhere else, and do not protect real data, keys or funds with it/)
})

test('the front page names the twenty profiles, the theorems and the figures', () => {
  const html = read('site/dist/index.html')
  const ids = read('docs/spec/03-data-model.md').split('### Profile identifiers')[1].split('### ')[0]
  const names = [...ids.matchAll(/`0x0\w{3}` \| ([\w-]+)/g)].map((m) => m[1])
  assert.equal(names.length, 20)
  const card = html.slice(html.indexOf('<table class="card">'), html.indexOf('</table>'))
  assert.deepEqual([...card.matchAll(/<b>([\w-]+)<\/b><span>key/g)].map((m) => m[1]).sort(), names.sort())
  assert.match(card, /ShrincsPlusRef \(experimental\)/)
  for (const file of ['axioms', 'bench-native', 'bench-wasm32']) assert.ok(html.includes(`href="data/${file}.json"`))

  const required = read('tools/gate/axioms.theorems').trim().split('\n').filter((l) => l && !l.startsWith('#'))
  const report = JSON.stringify(required.map((name) => ({ name, axioms: ['propext', 'Quot.sound'] })))
  assert.deepEqual(theorems(report), required.map((name) => [name.split('.').at(-1), 'propext, Quot.sound']))
  for (const bad of ['[]', '[', '{}']) assert.deepEqual(theorems(bad), [])
  assert.equal(FIGURES.length, 6)
  const document = JSON.stringify({ cases: [{ id: 'mlkem.768.transfuse', median_ns: 55700 }] })
  assert.equal(figure(document, 'mlkem.768.transfuse'), '55.7 µs')
  for (const [source, id] of [[document, 'mldsa.65.seal'], ['{', 'mldsa.65.seal']]) assert.equal(figure(source, id), 'no data')
})

test('the benchmark page shows every case, and never a 0 for a missing number', () => {
  const html = read('site/dist/benchmarks.html')
  for (const part of ['href="data/bench-native.json"', 'href="data/bench-wasm32.json"', 'shared CI runner']) assert.ok(html.includes(part))
  const { cases } = JSON.parse(read('bench/cases.json'))
  const document = { target: 'native', runner: {}, cases: cases.map(({ id, experimental = false }, i) => ({ id, experimental, group: 'hash', ops_per_sec: 1, median_ns: 10 ** (i % 9 + 1), p95_ns: null, iqr_ns: 0.5, memory: { stack_peak_bytes: null, stack_peak_reason: 'not measured on native' }, sizes: { signature: null } })) }
  const found = rows(JSON.stringify(document)).rows
  assert.deepEqual(found.map((r) => r.id), cases.map((c) => c.id))
  assert.ok(found.every((r) => r.p95 === 'not measured' && r.memory === 'stack peak: not measured on native' && r.bar > 0 && r.bar <= 1))
  for (const bad of ['', '{"cases": [', '{}', '[]']) assert.equal(rows(bad), null)
  assert.deepEqual([null, 213.4, 55700, 23.4e6, 2.5e9].map(time), ['not measured', '213 ns', '55.7 µs', '23.4 ms', '2.50 s'])
})

test('the documentation has its headings, and the signatures come from the compiler', () => {
  const headings = {
    installation: ['Toolchain pin', 'Adding the dependency', 'Building for native', 'Building for Wasm'],
    'services-and-layers': ['Marrow', 'Assay', 'VeinState', 'Capability rows'],
    wholeblood: ['Linear secrets', 'Sinks', 'What the compiler rejects', 'What linearity does not guarantee'],
    'api-reference': ['Profiles', 'Entry points', 'Signing functions', 'Typed values', 'Compile-time guarantees', 'Signatures'],
    'lean-architecture': ['Models', 'Theorems', 'Traces', 'What the proofs do not say'],
  }
  for (const [page, want] of Object.entries(headings)) {
    const html = read(`site/dist/docs/${page}.html`)
    assert.equal(html.match(/<h1/g).length, 1)
    for (const h of want) assert.match(html, new RegExp(`<h2 id="[^"]+">${h}[ <]`), `${page}: ${h}`)
  }
  assert.doesNotMatch(read('site/docs/api-reference.md'), /pub (fn|service|layer)/)
  const api = read('site/dist/docs/api-reference.html')
  for (const f of ['marrow.keygen', 'marrow.keygen_vein', 'pulse.transfuse', 'pulse.absorb', 'clot.seal', 'clot.seal_deterministic', 'clot.seal_vein', 'clot.verify']) assert.match(api, new RegExp(`pub fn ${f}[(&]`))
  const map = ['marrow', 'pulse', 'clot', 'assay', 'dialysis'].map((n) => `  pub fn sanguine.${n}.x()`).join('\n') + '\n  pub enum sanguine.Fault\n  pub fn sanguine.mlkem.y(a: sanguine.clot.Z)\n  pub fn sanguine.assay.harness.z()\n'
  assert.doesNotMatch(Object.values(signatures(map)).join(), /mlkem|harness/)
})

test('the documentation quotes the repository', () => {
  const doc = (name) => read(`site/docs/${name}.md`)
  const command = (text, start) => text.slice(text.indexOf(start)).split('\n```')[0]
  const rfc18 = read('docs/rfcs/RFC-0018-wasm-abi-and-build.md')
  assert.ok(doc('installation').includes(command(rfc18, 'BLOOD_CC=clang-18 BLOOD_WASM_LD')))
  assert.ok(doc('installation').includes(read('docs/spec/09-release-and-versioning.md').match(/`(blood pkg add[^`]+)`/)[1]))
  const table = (text, start) => command(text, start).split('\n\n')[0]
  assert.ok(doc('services-and-layers').includes(table(read('docs/spec/02-public-api.md'), '| Function | Type bounds')))
  // Every program that a page names must exist and must expect the code beside its name.
  for (const page of ['wholeblood', 'api-reference']) {
    const named = [...doc(page).matchAll(/^\| [^|]+ \| ((?:`\w+`(?:, )?)+) \| `(\w+)` \|$/gm)]
    assert.ok(named.length > 10)
    for (const [, programs, code] of named) for (const [, name] of programs.matchAll(/`(\w+)`/g)) assert.ok(read(`tests/negative/${name}/case.blood`).startsWith(`// expect: ${code}\n`), name)
  }
  for (let i = 1; i <= 9; i++) assert.ok(doc('wholeblood').includes(`| L${i} |`))
  for (const name of read('tools/gate/axioms.theorems').match(/\b(ntt|mlkem|shrincs)_\w+/g)) assert.ok(doc('lean-architecture').includes(`\`${name}\``), name)
  assert.match(doc('shrincsplus').split('\n')[2], /experimental/)
})
