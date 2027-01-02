// The request controller with a stand-in Worker and a stand-in clock.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Controller, missingFeature } from '../dist/js/controller.mjs'

function setup() {
  const workers = []
  const told = []
  const timers = new Set()
  let now = 0
  let resets = 0
  const clock = {
    now: () => now,
    every: (f, ms) => { const t = { f, ms, at: now + ms, every: true }; timers.add(t); return t },
    after: (f, ms) => { const t = { f, at: now + ms }; timers.add(t); return t },
    stop: (t) => timers.delete(t),
  }
  const advance = (ms) => {
    for (const end = now + ms; now < end;) {
      now += 100
      for (const t of [...timers]) if (timers.has(t) && t.at <= now) { if (t.every) t.at += t.ms; else timers.delete(t); t.f() }
    }
  }
  const spawn = () => {
    const w = { sent: [], ended: false, postMessage: (m) => w.sent.push(m), terminate: () => { w.ended = true } }
    workers.push(w)
    return w
  }
  const controller = new Controller({ spawn, tell: (e) => told.push(e), clock })
  controller.onReset(() => resets++)
  const reply = (message, w = workers.at(-1)) => w.onmessage({ data: { v: 1, id: w.sent.at(-1).id, ...message } })
  const start = async () => { const s = controller.start(); reply({ type: 'result', value: { abi: 1 } }); await s }
  return { controller, workers, told, advance, reply, start, resets: () => resets }
}

test('a request gives a result, one completion and a running timer', async () => {
  const { controller, told, advance, reply, start } = setup()
  await start()
  assert.equal(controller.state, 'ready')
  const answer = controller.request('seal', {}, 'signing')
  await assert.rejects(controller.request('verify', {}), { code: 'busy' })
  advance(300)
  reply({ type: 'progress', phase: 'running' })
  reply({ type: 'result', value: 7 })
  assert.equal((await answer).value, 7)
  assert.deepEqual(told.filter((e) => e.type === 'tick').map((e) => e.ms), [100, 200, 300])
  assert.deepEqual(told.filter((e) => e.type === 'done'), [{ type: 'done', step: 'signing', ms: 300 }])
  advance(500)
  assert.equal(told.filter((e) => e.type === 'tick').length, 3)
})

test('an error reply leaves the session usable', async () => {
  const { controller, workers, told, reply, start } = setup()
  await start()
  const answer = controller.request('keygen', {})
  reply({ type: 'error', code: 'marrow', status: -18, message: 'no entropy', draws: [], audit: [] })
  await assert.rejects(answer, { code: 'marrow', status: -18, kind: 'none' })
  assert.equal(told.some((e) => e.type === 'done'), false)
  const next = controller.request('keygen', {})
  reply({ type: 'result', value: 1 })
  assert.equal((await next).value, 1)
  assert.equal(workers.length, 1)
})

test('a failed start asks for a reload or for another try', async () => {
  for (const [message, kind] of [[{ code: 'integrity' }, 'reload'], [{ code: 'abi' }, 'reload'], [{ code: 'load' }, 'retry'], [{ v: 2 }, 'reload']]) {
    const { controller, workers, reply } = setup()
    const s = controller.start()
    reply({ type: 'error', message: 'x', ...message })
    await s
    assert.deepEqual([controller.state, controller.failure.kind, workers[0].ended], ['failed', kind, true])
  }
  const late = setup()
  const s = late.controller.start()
  late.advance(29_900)
  assert.equal(late.controller.state, 'starting')
  late.advance(100)
  await s
  assert.deepEqual([late.controller.state, late.controller.failure.kind], ['failed', 'retry'])
  await late.start()
  assert.equal(late.controller.state, 'ready')
})

test('a trap, a Worker error and Cancel restart the Worker once', async () => {
  const events = {
    trap: ({ reply }) => reply({ type: 'error', code: 'trap', message: 'lost' }),
    error: ({ workers }) => workers[0].onerror(),
    messageerror: ({ workers }) => workers[0].onmessageerror(),
    cancel: ({ controller }) => controller.cancel(),
  }
  for (const [name, cause] of Object.entries(events)) {
    const s = setup()
    await s.start()
    const answer = s.controller.request('seal', {}, 'signing')
    cause(s)
    await assert.rejects(answer, { kind: 'restarted' })
    s.workers[0].onmessage({ data: { v: 1, id: 2, type: 'result', value: 'late' } })
    s.reply({ type: 'result', value: {} })
    await s.controller.started
    assert.equal(s.controller.state, 'ready', name)
    assert.deepEqual([s.workers.length, s.workers[1].sent.map((m) => m.op), s.resets()], [2, ['init'], 1], name)
    const told = s.told.filter((e) => e.type === 'restart')
    assert.equal(told.length, 1)
    assert.match(told[0].message, /signing.*The replay script, the counter state and the SHRINCS keys of the session are gone\./)
  }
})

test('the feature test names what is missing', () => {
  class Worker { constructor(_, options) { void options.type } }
  const env = { WebAssembly: {}, Worker, BigInt, crypto: { subtle: {} } }
  assert.equal(missingFeature(env), null)
  assert.match(missingFeature({ ...env, BigInt: undefined }), /BigInt/)
  assert.match(missingFeature({ ...env, Worker: class {} }), /module Workers/)
  assert.match(missingFeature({ ...env, crypto: {} }), /crypto\.subtle/)
})
