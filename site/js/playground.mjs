// The page of the playground: it reads the controls, asks the Worker through the controller, and shows the replies.
// No cryptography runs on this thread (UI-1).
import { Controller, missingFeature } from './controller.mjs'
import { demonstrationSeed, parseSeed, toHex } from './hex.mjs'
import { REPLAYS, VeinExample, equal, flipped, kemExchange, kemOpen, replay, replayFields, sign, text, verify } from './examples.mjs'
import { el, show } from './bytes.mjs'

const $ = (id) => document.getElementById(id)
const number = (n) => n.toLocaleString('en')
const seconds = (ms) => (ms < 1000 ? `${ms.toFixed(ms < 10 ? 1 : 0)} ms` : `${(ms / 1000).toFixed(1)} s`)
const code = (id) => Number($(id).value)
const chosen = (name) => document.querySelector(`input[name="${name}"]:checked`).value

let running = false
let log = []
const invalid = new Set()

const controller = new Controller({ spawn: () => new Worker(new URL('worker.mjs', import.meta.url), { type: 'module' }), tell })

// ---- The instruments ----

function tell(event) {
  if (event.type === 'tick') return void ($('timer').textContent = `${(event.ms / 1000).toFixed(1)} s`)
  if (event.type === 'restart') return say(event.message, true)
  if (event.type !== 'state') return
  $('step').textContent = { starting: 'Loading', ready: 'Ready', busy: event.step, failed: 'Not loaded', stopped: 'Idle' }[event.state]
  if (event.state === 'ready') describe(controller.module)
  if (event.state === 'failed') failed(controller.failure)
  refresh()
}

function refresh() {
  const free = controller.state === 'ready' && !running
  for (const button of document.querySelectorAll('.run')) button.disabled = !free || (button.closest('form')?.id === 'replay-form' && invalid.size > 0)
  for (const select of [$('marrow'), $('assay')]) select.disabled = !free
  $('cancel').disabled = !running || controller.state === 'starting'
  $('dsa-again').disabled ||= !signed
}

function say(message, loud = false) {
  $('status').textContent = loud ? '' : message
  $('alert').textContent = loud ? message : ''
}

function describe(module) {
  $('module-state').textContent = 'Loaded, and the hash agrees with the build.'
  $('module').hidden = false
  $('module-commit').textContent = module.commit.slice(0, 12)
  $('module-size').textContent = `${number(module.bytes)} bytes`
  $('module-hash').textContent = module.sha256
  $('module-match').textContent = module.matches_build ? 'the two hashes agree' : 'the two hashes differ'
  $('retry').hidden = true
}

function failed(failure) {
  $('module').hidden = true
  $('module-state').textContent = failure.kind === 'reload' ? 'The module was not started, because it does not belong to this page.' : 'The module was not started.'
  say(`${failure.message} ${failure.kind === 'reload' ? 'Reload the page to get files of one deployment.' : 'Try again.'}`, true)
  $('retry').textContent = failure.kind === 'reload' ? 'Reload the page' : 'Try again'
  $('retry').hidden = false
}

const line = ({ purpose, len }) => `${purpose}, ${len} bytes`
const refusal = (r) => `${r.tag} (${r.class}), a=${r.a} b=${r.b} c=${r.c}`

function showLog() {
  const cell = (items, none) => el('td', {}, items.length ? items.join('; ') : none)
  $('log').tBodies[0].replaceChildren(...log.map(({ step, ms, draws, audit, error }) => el('tr', {},
    el('th', { scope: 'row' }, step), el('td', {}, error ? `refused, ${error}` : seconds(ms)),
    cell(draws.map(line), $('marrow').value === 'live' ? 'not kept' : 'none'), cell(audit.map(refusal), 'none'))))
}

async function send(op, args, step) {
  try {
    const reply = await controller.request(op, args, step)
    if (op !== 'configure' && op !== 'feed' && op !== 'vein_peek') log.push({ step, ms: reply.elapsed_ms, draws: reply.draws, audit: reply.audit })
    return reply
  } catch (failure) {
    log.push({ step, draws: failure.draws ?? [], audit: failure.audit ?? [], error: failure.status ?? failure.code })
    throw failure
  } finally {
    showLog()
  }
}

const configure = () => send('configure', { marrow: $('marrow').value, assay: $('assay').value }, 'choosing the layers')

/** Runs the requests of one experiment. `problem` is the element next to the field that a refusal concerns. */
async function run(work, { problem, layers = true } = {}) {
  if (running || controller.state !== 'ready') return
  running = true
  log = []
  const start = performance.now()
  for (const p of document.querySelectorAll('.experiment .problem:not(.seeds *)')) p.textContent = ''
  say('')
  refresh()
  try {
    if (layers) await configure()
    const outcome = await work()
    say(`${outcome ?? 'Done.'} It took ${seconds(performance.now() - start)}.`)
  } catch (failure) {
    if (!('kind' in failure)) throw failure
    if (failure.kind !== 'restarted') {
      const detail = failure.audit.map(refusal).join('; ')
      const status = failure.status == null ? '' : ` (status ${failure.status})`
      if (failure.code === 'rejected' && problem) $(problem).textContent = `Refused: ${detail || failure.message}`
      say(failure.code === 'marrow' ? `No output: ${failure.message}${status}. ${$('marrow').value === 'replay' ? 'The script of KatReplay has no bytes for this draw.' : 'Your browser did not supply entropy.'}`
        : `Refused: ${failure.message}${status}. ${detail ? `The audit says ${detail}.` : 'Choose Audit to see the detail.'}`, true)
    }
  } finally {
    running = false
    refresh()
  }
}

const on = (id, event, f) => $(id).addEventListener(event, (e) => { e.preventDefault(); f(e) })

// ---- Key exchange ----

let exchange
let hit = 0

on('kem-form', 'submit', () => run(async () => {
  $('kem-result').hidden = true
  exchange = await kemExchange(send, { profile: code('kem-profile') })
  hit = 0
  $('kem-at').value = 0
  $('kem-at').max = exchange.sent.ciphertext.length - 1
  document.querySelector('input[name="tamper"][value="none"]').checked = true
  show($('kem-public'), 'Public key', exchange.keys.public)
  return open({ kind: 'none' })
}))
on('kem-tamper', 'submit', () => exchange && run(() => open({ kind: chosen('tamper'), at: hit })))
on('kem-at', 'input', () => aim($('kem-at').valueAsNumber))

function aim(at) {
  if (!exchange || !(at >= 0 && at < exchange.sent.ciphertext.length)) return
  hit = Math.floor(at)
  $('kem-at').value = hit
  document.querySelector('input[name="tamper"][value="flip"]').checked = true
  drawCiphertext(flipped(exchange.sent.ciphertext, hit), hit)
}
function pick(at) {
  if (running) return
  aim(at)
  run(() => open({ kind: 'flip', at }))
}
const drawCiphertext = (bytes, marked = -1) => show($('kem-ciphertext'), 'Ciphertext', bytes, { marked, onpick: pick })

async function open(change) {
  const secret = (who, bytes) => show(el('div', { class: 'value', id: `kem-${who.toLowerCase()}` }), `Secret of ${who}`, bytes)
  $('kem-result').hidden = false
  try {
    const { ciphertext, shared, same } = await kemOpen(send, exchange, change)
    drawCiphertext(ciphertext, change.kind === 'flip' ? change.at : -1)
    $('kem-secrets').replaceChildren(secret('Bob', exchange.sent.shared), secret('Alice', shared))
    return $('kem-verdict').textContent = same ? 'Both have the same secret.'
      : `The secrets differ, because bit 0 of byte ${number(change.at)} changed. Alice gets no error: ML-KEM answers a damaged ciphertext with a secret that is useless, so that an attacker learns nothing from a refusal. This is implicit rejection.`
  } catch (failure) {
    drawCiphertext(change.kind === 'drop' ? exchange.sent.ciphertext.slice(0, -1) : exchange.sent.ciphertext)
    $('kem-secrets').replaceChildren(secret('Bob', exchange.sent.shared))
    $('kem-verdict').textContent = 'Alice has no secret. A ciphertext of the wrong length is malformed, and it is refused before any key is used.'
    throw failure
  }
}

// ---- ML-DSA ----

let signed
let signature
let wound = -1

const dsaText = () => [text($('dsa-message').value), text($('dsa-context').value)]
on('dsa-form', 'submit', () => signLattice(false))
on('dsa-again', 'click', () => signLattice(true))

const signLattice = (again) => run(async () => {
  const deterministic = chosen('dsa-mode') === 'deterministic'
  const before = signature
  if (again) {
    const [message, context] = dsaText()
    signed.input = { message, context }
    signed.seal = await send('seal', { profile: signed.profile, secret: signed.keys.secret, message, context, deterministic }, 'signing')
    signed.signature = signed.seal.value.signature
  } else {
    $('dsa-result').hidden = true
    signed = null
    signed = await sign(send, { profile: code('dsa-profile'), message: $('dsa-message').value, context: $('dsa-context').value, deterministic })
  }
  signature = signed.signature
  wound = -1
  $('dsa-result').hidden = false
  const drawn = signed.seal.draws.length ? `Signing drew ${signed.seal.draws.map(line).join(', ')}.` : ''
  $('dsa-note').textContent = [
    again && equal(before, signature) ? 'The same bytes as before: nothing random went in.' : again ? 'Other bytes than before.' : '',
    deterministic ? 'Deterministic signing draws nothing.' : 'Hedged signing mixes 32 fresh bytes into each signature.',
    drawn,
  ].filter(Boolean).join(' ')
  show($('dsa-public'), 'Public key', signed.keys.public)
  return verifyLattice()
}, { problem: 'dsa-context-problem' })

const again = () => run(() => verifyLattice(), { problem: 'dsa-context-problem' })
on('dsa-verify', 'click', again)
on('dsa-alter', 'click', () => {
  $('dsa-message').value += ' Not.'
  again()
})
on('dsa-restore', 'click', () => {
  signature = signed.signature
  wound = -1
  again()
})

function damage(at) {
  if (running) return
  signature = flipped(signature, at)
  wound = at
  again()
}

async function verifyLattice() {
  const [message, context] = dsaText()
  show($('dsa-signature'), 'Signature', signature, { marked: wound, onpick: damage })
  const valid = await verify(send, signed, signature, message, context)
  const why = [[message, signed.input.message, 'the message'], [context, signed.input.context, 'the context'], [signature, signed.signature, 'the signature']]
    .filter(([a, b]) => !equal(a, b)).map(([, , what]) => what)
  return $('dsa-verdict').textContent = `The signature is ${valid ? 'valid' : 'not valid'}.${why.length ? ` Changed since signing: ${why.join(' and ')}.` : ''}`
}

// ---- SLH-DSA ----

on('slh-form', 'submit', () => run(async () => {
  $('slh-result').hidden = true
  const made = await sign(send, { profile: code('slh-profile') })
  const valid = await verify(send, made, made.signature)
  $('slh-result').hidden = false
  show($('slh-public'), 'Public key', made.keys.public)
  show($('slh-signature'), 'Signature', made.signature)
  const signing = log.find((entry) => entry.step === 'signing')
  return $('slh-verdict').textContent = `The signature is ${valid ? 'valid' : 'not valid'}. It has ${number(made.signature.length)} bytes, and signing took ${seconds(signing.ms)} here.`
}))

// ---- SHRINCS ----

const vein = new VeinExample(send)
const svg = (name, attributes, ...children) => {
  const e = document.createElementNS('http://www.w3.org/2000/svg', name)
  for (const [key, value] of Object.entries(attributes)) e.setAttribute(key, value)
  e.append(...children)
  return e
}

controller.onReset(() => {
  vein.reset()
  $('vein-result').hidden = true
  $('vein-table').tBodies[0].replaceChildren()
})

on('vein-form', 'submit', () => run(async () => {
  $('vein-result').hidden = true
  await vein.generate({ profile: code('vein-profile'), shape: $('vein-shape').value, depth: code('vein-depth') })
  $('vein-note').textContent = ''
  $('vein-result').hidden = false
  drawVein()
  return `The key has ${number(vein.capacity)} one-time keys.`
}, { problem: 'vein-depth-problem' }))

on('vein-sign', 'click', () => run(async () => {
  const s = await vein.sign()
  const why = { missing: 'there is no record of the counter', uncertain: 'the record cannot be trusted', exhausted: 'every one-time key is used', out_of_range: 'the record lies outside of the tree' }[s.reason]
  $('vein-note').textContent = s.path === 'stateful' ? `Signed with leaf ${s.counter}.` : `Signed without a counter, because ${why}.`
  drawVein()
  return $('vein-note').textContent
}))
const fault = (kind, counter) => run(async () => {
  const applied = await vein.fault(kind, counter)
  $('vein-note').textContent = !applied ? `Seek to ${counter}: not applied. The counter only moves forward.` : {
    lose: 'The record of the counter is gone.', mark_uncertain: 'The record is marked as uncertain.', exhaust: 'The record says that every leaf is used.',
    fail_next_write: 'The next write of the counter will fail. The signer writes before it signs.', seek: `The counter moved to ${counter}. The leaves before it are given up.`,
  }[kind]
  drawVein()
  return $('vein-note').textContent
})
for (const button of document.querySelectorAll('[data-fault]')) button.addEventListener('click', () => fault(button.dataset.fault))
on('vein-seek', 'submit', () => {
  const counter = $('vein-counter').value
  if (/^\d{1,19}$/.test(counter)) fault('seek', counter)
  else $('vein-note').textContent = 'Seek needs a number of 0 or more.'
})

// The tree of one-time keys: a vine for the unbalanced shape, a row otherwise.
function leaves() {
  const shown = Math.min(vein.capacity, 32)
  const used = new Set(vein.counters)
  const next = vein.next === null ? -1 : Number(vein.next)
  const vine = vein.shape === 'unbalanced'
  const gap = vine ? 62 : Math.min(62, 640 / shown)
  const marks = []
  for (let i = 0; i < shown; i++) {
    const x = 30 + i * gap
    const last = vine && i === shown - 1 && shown === vein.capacity
    if (vine && i < shown - (last ? 1 : 0)) marks.push(svg('path', { d: `M${x + gap * .5} 24L${x} 78${last ? '' : `M${x + gap * .5} 24h${i < shown - 2 ? gap : gap * .5}`}`, class: 'twig' }))
    const state = used.has(String(i)) ? 'used' : i === next ? 'next' : next >= 0 && i > next ? 'free' : 'lost'
    const leaf = svg('g', { class: `leaf ${state}` }, svg('circle', { cx: x, cy: 88, r: 10 }))
    if (state === 'used') leaf.append(svg('path', { d: `M${x - 5} 83l10 10m0 -10l-10 10` }))
    if (gap >= 24) leaf.append(svg('text', { x, y: 122 }, String(i)))
    marks.push(leaf)
  }
  const width = 60 + (shown - 1) * gap + (vine ? 20 : 0)
  return svg('svg', { viewBox: `0 0 ${width} 132`, width, role: 'img', 'aria-label': `${vein.capacity} one-time keys. Used: ${vein.counters.join(', ') || 'none'}. Next: ${vein.next ?? 'none, the record is not active'}.` }, ...marks)
}

function drawVein() {
  const more = vein.capacity > 32 ? ` The first 32 of ${number(vein.capacity)} are drawn.` : ''
  $('vein-leaves').replaceChildren(leaves(), el('figcaption', {}, el('b', {}, vein.next === null ? 'Next counter: null. ' : `Next counter: ${vein.next}. `),
    vein.next === null ? 'The store has no active record, so the next signature is stateless.' : 'Crossed leaves are used, and the filled one is next.', more))
  $('vein-table').tBodies[0].replaceChildren(...vein.signatures.map((s, i) => el('tr', {}, el('th', { scope: 'row' }, String(i + 1)), el('td', {}, s.path),
    el('td', {}, s.counter ?? s.reason), el('td', {}, number(s.signature.length)), el('td', {}, s.valid ? 'yes' : 'no'))))
  const counters = vein.counters
  $('vein-verdict').textContent = counters.length === 0 ? 'No counter was used yet.'
    : vein.repeats ? `Counters used: ${counters.join(', ')}. One of them repeats. This is a defect: please report it.` : `Counters used: ${counters.join(', ')}. None repeats.`
}

// ---- Replay ----

const NAMES = { 1: 'ML-KEM', 2: 'ML-DSA', 3: 'SLH-DSA', 4: 'SHRINCS' }
const everyProfile = [...document.querySelectorAll('#kem-profile option, #dsa-profile option, #slh-profile option, #vein-profile option')].map((o) => [Number(o.value), o.textContent])

function offerProfiles() {
  const { families } = REPLAYS[$('replay-operation').value]
  const before = $('replay-profile').value
  $('replay-profile').replaceChildren(...families.map((f) => el('optgroup', { label: NAMES[f] }, ...everyProfile.filter(([p]) => p >> 8 === f).map(([p, name]) => el('option', { value: p }, name)))))
  if ([...$('replay-profile').options].some((o) => o.value === before)) $('replay-profile').value = before
  offerSeeds()
}

const fields = () => replayFields($('replay-operation').value, code('replay-profile'))

function offerSeeds() {
  $('replay-seeds').replaceChildren(...fields().map(({ step, purpose, len }, i) => el('div', { class: 'field wide' },
    el('label', { for: `seed-${i}` }, `${purpose}, ${len} bytes, for ${step}`),
    el('input', { type: 'text', id: `seed-${i}`, value: toHex(demonstrationSeed(len)), spellcheck: 'false', autocomplete: 'off', 'aria-describedby': `seed-${i}-problem`, oninput: () => checkSeed(i, len) }),
    el('p', { class: 'problem', id: `seed-${i}-problem` }))))
  invalid.clear()
  refresh()
}

function checkSeed(i, len) {
  const { bytes, problem } = parseSeed($(`seed-${i}`).value, len)
  $(`seed-${i}-problem`).textContent = problem ?? ''
  $(`seed-${i}`).setAttribute('aria-invalid', Boolean(problem))
  if (problem) invalid.add(i)
  else invalid.delete(i)
  refresh()
  return bytes
}

const replayed = new Map()
on('replay-operation', 'change', offerProfiles)
on('replay-profile', 'change', offerSeeds)
on('replay-fill', 'click', () => fields().forEach(({ len }, i) => { $(`seed-${i}`).value = toHex(demonstrationSeed(len)); checkSeed(i, len) }))
on('replay-form', 'submit', () => {
  const seeds = fields().map(({ len }, i) => checkSeed(i, len))
  if (invalid.size) return
  const [operation, profile] = [$('replay-operation').value, code('replay-profile')]
  $('marrow').value = 'replay'
  $('replay-result').hidden = true
  run(async () => {
    const replies = await replay(send, { operation, profile, seeds, omitLast: $('replay-omit').checked, assay: $('assay').value })
    const last = replies.at(-1)
    $('replay-result').hidden = false
    $('replay-draws').tBodies[0].replaceChildren(...replies.flatMap(({ op, draws }) => (draws.length ? draws : [null]).map((d) => el('tr', {}, el('th', { scope: 'row' }, op),
      ...(d ? [d.purpose, String(d.len), String(d.offset)] : ['draws nothing', '', '']).map((x) => el('td', {}, x))))))
    const values = Object.entries(last.value).filter(([, v]) => v instanceof Uint8Array)
    const names = { public: 'Public key', secret: 'Secret key', key: 'Key id', ciphertext: 'Ciphertext', shared: 'Shared secret', signature: 'Signature' }
    $('replay-values').replaceChildren(...values.map(([key, bytes]) => show(el('div', { class: 'value', id: `replay-${key}` }), names[key], bytes)))
    const key = [operation, profile, ...seeds.map(toHex)].join()
    const output = values.map(([, bytes]) => toHex(bytes)).join()
    const before = replayed.get(key)
    replayed.set(key, output)
    $('replay-note').textContent = last.value.path ? `Path ${last.value.path}, ${last.value.counter === null ? `reason ${last.value.reason}` : `counter ${last.value.counter}`}. The store keeps the counter of this key while the Worker lives, so a second run does not sign with the same leaf.` : ''
    return $('replay-verdict').textContent = before === undefined ? 'Run it again: the same script gives the same bytes.'
      : before === output ? 'Byte for byte the same as the last run with this script.' : 'Other bytes than the last run with this script.'
  }, { layers: false })
})

// ---- Start ----

for (const id of ['marrow', 'assay']) $(id).addEventListener('change', () => run(async () => `The layers are ${$('marrow').selectedOptions[0].textContent.split(':')[0]} and ${$('assay').selectedOptions[0].textContent.split(':')[0]}.`))
on('cancel', 'click', () => controller.cancel())
on('retry', 'click', () => { if (controller.failure?.kind === 'reload') location.reload(); else { say(''); controller.start() } })

offerProfiles()
const missing = missingFeature()
if (missing) {
  $('module-state').textContent = missing
  say(missing, true)
  refresh()
} else {
  $('module-state').textContent = 'Loading the module.'
  controller.start()
}
