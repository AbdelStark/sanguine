// The site in headless Chromium, from a static server over site/dist.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { extname, join } from 'node:path'
import { after, before, test } from 'node:test'
import { chromium } from 'playwright'
import { dist } from './helpers.mjs'

const types = { '.html': 'text/html', '.css': 'text/css', '.mjs': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.woff2': 'font/woff2' }
const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8')
const changed = new Map() // A path, and the bytes to serve in place of the file.
let server, browser, base

before(async () => {
  server = createServer((request, response) => {
    const path = new URL(request.url, 'http://x').pathname.replace('/sanguine/', '/').replace(/\/$/, '/index.html')
    const found = existsSync(join(dist, path))
    response.writeHead(found ? 200 : 404, { 'content-type': types[extname(path)] ?? 'application/octet-stream' })
    response.end(changed.get(path) ?? (found ? readFileSync(join(dist, path)) : ''))
  })
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  base = `http://127.0.0.1:${server.address().port}/sanguine/`
  // On a machine that has a browser already, name it in CHROMIUM.
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined })
})
after(async () => {
  await browser?.close()
  server?.close()
})

async function open(path, options = {}) {
  const page = await browser.newPage(options)
  const problems = []
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()))
  page.on('pageerror', (e) => problems.push(e.message))
  page.on('request', (r) => !r.url().startsWith(base) && problems.push(`request to ${r.url()}`))
  await page.goto(base + path)
  return { page, problems }
}
const ready = (page) => page.waitForFunction(() => document.getElementById('step').textContent === 'Ready' && document.getElementById('cancel').disabled)
async function playground(options) {
  const found = await open('playground.html', options)
  await ready(found.page)
  return found
}
const press = async (page, selector) => {
  await page.click(selector)
  await ready(page)
}

test('playground.smoke', async () => {
  const { page, problems } = await playground()
  assert.equal(await page.textContent('#module-hash'), createHash('sha256').update(readFileSync(join(dist, 'wasm/sanguine.wasm'))).digest('hex'))
  assert.equal(await page.textContent('#module-match'), 'the two hashes agree')
  await press(page, '#kem-form .run')
  assert.equal(await page.textContent('#kem-verdict'), 'Both have the same secret.')
  assert.equal(await page.inputValue('#kem-alice textarea'), await page.inputValue('#kem-bob textarea'))
  await page.click('#kem-ciphertext canvas', { position: { x: 30, y: 10 } })
  await ready(page)
  assert.match(await page.textContent('#kem-verdict'), /implicit rejection/)
  await page.selectOption('#assay', 'audit')
  await ready(page)
  await page.check('input[value="drop"]')
  await press(page, '#kem-tamper .run')
  assert.match(await page.textContent('#alert'), /CiphertextLength/)
  await press(page, '#dsa-form .main')
  assert.equal(await page.textContent('#dsa-verdict'), 'The signature is valid.')
  await press(page, '#dsa-alter')
  assert.match(await page.textContent('#dsa-verdict'), /not valid\. Changed since signing: the message/)
  await page.fill('#dsa-context', 'x'.repeat(256))
  await press(page, '#dsa-form .main')
  assert.match(await page.textContent('#dsa-context-problem'), /ContextLength/)
  await press(page, '#replay-form .main')
  await press(page, '#replay-form .main')
  assert.match(await page.textContent('#replay-verdict'), /^Byte for byte the same/)
  await page.fill('#seed-0', 'zz')
  assert.equal(await page.isDisabled('#replay-form .main'), true)
  assert.deepEqual(problems, [])
  await page.close()
})

test('playground.cancel', async () => {
  const { page, problems } = await playground()
  await page.selectOption('#slh-profile', '769')
  await page.click('#slh-form .run')
  const timer = async () => parseFloat(await page.textContent('#timer'))
  await page.waitForFunction(() => parseFloat(document.getElementById('timer').textContent) > .2 && document.getElementById('step').textContent === 'signing')
  const first = await timer()
  await page.waitForFunction((t) => parseFloat(document.getElementById('timer').textContent) > t, first)
  await page.click('#cancel')
  await ready(page)
  assert.match(await page.textContent('#alert'), /^Cancelled signing\. The Worker was restarted\./)
  await press(page, '#kem-form .run')
  assert.equal(await page.textContent('#kem-verdict'), 'Both have the same secret.')
  assert.deepEqual(problems, [])
  await page.close()
})

test('playground.vein_loss', async () => {
  const { page, problems } = await playground()
  await press(page, '#vein-form .run')
  await press(page, '#vein-sign')
  await press(page, '[data-fault="lose"]')
  await press(page, '#vein-sign')
  const cells = await page.$$eval('#vein-table tbody tr', (rows) => rows.map((r) => [...r.cells].slice(1).map((c) => c.textContent)))
  assert.deepEqual(cells, [['stateful', '0', '548', 'yes'], ['stateless', 'missing', '5,777', 'yes']])
  assert.equal(await page.textContent('#vein-verdict'), 'Counters used: 0. None repeats.')
  assert.deepEqual(problems, [])
  await page.close()
})

test('a module from another deployment does not start', async () => {
  const path = '/data/build.json'
  changed.set(path, JSON.stringify({ ...JSON.parse(readFileSync(join(dist, path))), wasm_sha256: '0'.repeat(64) }))
  try {
    const { page } = await open('playground.html')
    await page.waitForFunction(() => document.getElementById('step').textContent === 'Not loaded')
    assert.match(await page.textContent('#alert'), /Reload the page/)
    assert.equal(await page.textContent('#retry'), 'Reload the page')
    assert.equal(await page.isDisabled('#kem-form .run'), true)
    await page.close()
  } finally {
    changed.delete(path)
  }
})

test('the front page and the benchmark page show their data, or say that there is none', async () => {
  const { page, problems } = await open('')
  await page.waitForFunction(() => document.getElementById('exchange').textContent.includes('The same 32 bytes.'))
  await page.waitForFunction(() => document.querySelectorAll('#figures tr').length === 6)
  assert.deepEqual(problems, [])
  await page.close()
  for (const [path, body, want] of [['/data/bench-native.json', undefined, /^(?!no data)/], ['/data/bench-native.json', '{', /^no data\. Open data\/bench-native\.json$/]]) {
    if (body === undefined && readFileSync(join(dist, path), 'utf8').length < 10) continue // A local build without benchmarks.
    if (body) changed.set(path, body)
    const bench = await open('benchmarks.html')
    await bench.page.waitForFunction(() => !document.getElementById('native').textContent.includes('needs JavaScript'))
    assert.match((await bench.page.textContent('#native')).trim(), want)
    await bench.page.close()
    changed.delete(path)
  }
})

test('site.a11y', async () => {
  for (const path of ['', 'docs/services-and-layers.html', 'benchmarks.html', 'playground.html']) {
    for (const width of [1280, 320]) {
      const { page } = await open(path, { viewport: { width, height: 900 }, bypassCSP: true })
      if (path === 'playground.html') {
        await ready(page)
        for (const form of ['kem', 'dsa', 'vein', 'replay']) await press(page, `#${form}-form .main`)
        await press(page, '#vein-sign')
      } else await page.waitForLoadState('networkidle')
      await page.evaluate(axe)
      const { violations } = await page.evaluate(() => globalThis.axe.run({ runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }))
      assert.deepEqual(violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target} ${n.failureSummary}`)), [], `${path} at ${width}`)
      const [content, screen] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth])
      assert.ok(content <= screen, `${path} at ${width}: the page is ${content} wide`)
      await page.close()
    }
  }
})

test('site.a11y: the keyboard alone runs an exchange', async () => {
  const { page } = await playground()
  await page.focus('.tabs a')
  const at = () => page.evaluate(() => document.activeElement.closest('#kem-form') && document.activeElement.textContent === 'Run the exchange')
  for (let i = 0; i < 20 && !await at(); i++) await page.keyboard.press('Tab')
  assert.ok(await at())
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => document.getElementById('status').textContent.startsWith('Both have the same secret.'))
  await page.close()
})
