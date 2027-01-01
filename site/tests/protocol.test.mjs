// The protocol of the Worker, and the five examples, against the real module.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { VeinExample, kemExchange, kemOpen, replay, replayFields, sign, verify } from '../dist/js/examples.mjs'
import { demonstrationSeed, parseSeed, toHex } from '../dist/js/hex.mjs'
import { entropyFrom } from '../dist/js/protocol.mjs'
import { draws } from '../dist/js/schedule.mjs'
import { PROFILES } from '../../tools/wasm-host/sanguine.mjs'
import { hex, loaded, read, ready, session } from './helpers.mjs'

const same = (a, b) => assert.equal(toHex(a), toHex(b))
const replayMode = { marrow: 'replay', assay: 'audit' }

/** The first official case of a set whose group has the given members. */
function official(set, members) {
  const [prompt, expected] = ['prompt', 'expectedResults'].map((f) => JSON.parse(read(`vectors/cache/${set}/${f}.json`)))
  const group = prompt.testGroups.find((g) => Object.entries(members).every(([k, v]) => g[k] === v))
  const [input] = group.tests
  const output = expected.testGroups.find((g) => g.tgId === group.tgId).tests.find((t) => t.tcId === input.tcId)
  return Object.fromEntries(Object.entries({ ...input, ...output }).map(([k, v]) => [k, typeof v === 'string' ? hex(v) : v]))
}

test('playground.protocol: ML-KEM equals the official vectors', async () => {
  const send = await ready()
  const profile = PROFILES['ML-KEM-768']
  await send('configure', replayMode)
  const key = official('ML-KEM-keyGen-FIPS203', { parameterSet: 'ML-KEM-768' })
  assert.equal((await send('feed', { segments: [{ purpose: 'MlKemD', bytes: key.d }, { purpose: 'MlKemZ', bytes: key.z }] })).value.fed, 2)
  const pair = await send('keygen', { profile })
  same(pair.value.public, key.ek)
  same(pair.value.secret, key.dk)
  const enc = official('ML-KEM-encapDecap-FIPS203', { parameterSet: 'ML-KEM-768', function: 'encapsulation' })
  await send('feed', { segments: [{ purpose: 'MlKemM', bytes: enc.m }] })
  const sent = (await send('transfuse', { profile, public: enc.ek })).value
  same(sent.ciphertext, enc.c)
  same(sent.shared, enc.k)
  const dec = official('ML-KEM-encapDecap-FIPS203', { parameterSet: 'ML-KEM-768', function: 'decapsulation' })
  const opened = await send('absorb', { profile, secret: dec.dk, ciphertext: dec.c })
  same(opened.value.shared, dec.k)
  assert.deepEqual([opened.draws, opened.audit], [[], []])
})

test('playground.protocol: ML-DSA and SLH-DSA equal the official vectors', async () => {
  const send = await ready()
  await send('configure', replayMode)
  for (const [name, standard, purpose, length] of [['ML-DSA-65', 'FIPS204', 'MlDsaRnd', 'rnd'], ['SLH-DSA-SHA2-128f', 'FIPS205', 'SlhAddRnd', 'additionalRandomness']]) {
    const family = name.slice(0, name.indexOf('DSA') + 3)
    const profile = PROFILES[name]
    for (const deterministic of [true, false]) {
      const c = official(`${family}-sigGen-${standard}`, { parameterSet: name, signatureInterface: 'external', preHash: 'pure', deterministic })
      if (!deterministic) await send('feed', { segments: [{ purpose, bytes: c[length] }] })
      const sealed = await send('seal', { profile, secret: c.sk, context: c.context, message: c.message, deterministic })
      same(sealed.value.signature, c.signature)
      assert.deepEqual(sealed.draws, deterministic ? [] : [{ purpose, len: c[length].length, offset: 0 }])
    }
    const v = official(`${family}-sigVer-${standard}`, { parameterSet: name, signatureInterface: 'external', preHash: 'pure' })
    assert.equal((await send('verify', { profile, public: v.pk, context: v.context, message: v.message, signature: v.signature })).value.valid, v.testPassed)
  }
})

test('playground.protocol: SHRINCS equals the reference vectors', async () => {
  const records = read('vectors/shrincs/baseline.ndjson').trim().split('\n').map((l) => JSON.parse(l))
  const key = records.find((r) => r.point === 'shrincs.keygen' && r.in.shape === 0 && records.some((s) => s.point === 'shrincs.sign' && s.in.sk === r.out.sk && s.in.counter === 0))
  const signature = records.find((r) => r.point === 'shrincs.sign' && r.in.sk === key.out.sk && r.in.counter === 0)
  const profile = PROFILES.SHRINCS
  const send = await ready()
  await send('configure', replayMode)
  await send('feed', { segments: [{ purpose: 'ShrincsSeed', bytes: hex(key.in.seed) }] })
  const made = (await send('keygen_vein', { profile, shape: 'unbalanced', depth: key.in.depth })).value
  assert.equal(toHex(made.public), key.out.pk)
  assert.equal(toHex(made.secret), key.out.sk)
  const sealed = (await send('seal_vein', { profile, key: made.key, context: hex(signature.in.ctx), message: hex(signature.in.msg) })).value
  assert.equal(toHex(sealed.signature), signature.out.sig)
  assert.deepEqual([sealed.path, sealed.counter, sealed.reason], ['stateful', '0', null])
  assert.equal((await send('vein_peek', { key: made.key })).value.next, '1')
  assert.equal((await send('vein_fault', { key: made.key, kind: 'lose', counter: '0' })).value.applied, true)
  assert.equal((await send('vein_peek', { key: made.key })).value.next, null)
})

test('playground.errors: one request for each code', async () => {
  const { raw, send } = session()
  const error = async (request, code, status = null) => {
    const replies = await raw(request)
    assert.equal(replies.filter((r) => r.type !== 'progress').length, 1)
    assert.deepEqual([replies.at(-1).type, replies.at(-1).code, replies.at(-1).status], ['error', code, status])
  }
  const ask = (op, args = {}) => ({ v: 1, id: 1, op, args })
  await error(ask('keygen', { profile: 0x0102 }), 'bad_request')
  await send('init')
  await error(ask('init'), 'bad_request')
  await error(ask('toString'), 'bad_request')
  await error({ ...ask('vein_peek'), v: 2 }, 'bad_request')
  await error(null, 'bad_request')
  await error(ask('keygen', { profile: '258' }), 'bad_request')
  await error(ask('vein_fault', { key: new Uint8Array(16), kind: 'seek', counter: '18446744073709551616' }), 'bad_request')
  await error(ask('transfuse', { profile: 0x0102, public: new Uint8Array(3) }), 'rejected', -1)
  await error(ask('keygen', { profile: 0x0999 }), 'abi', -66)
  await send('configure', { marrow: 'replay', assay: 'strict' })
  await error(ask('keygen', { profile: 0x0102 }), 'marrow', -16)
  await error(ask('init'), 'bad_request')
  const broken = (load) => session({ load }).raw(ask('init')).then((r) => r.at(-1).code)
  assert.equal(await broken(async () => { throw new Error('/wasm/missing.wasm gave the status 404') }), 'load')
  assert.equal(await broken(async () => ({ ...loaded(), build: { ...loaded().build, wasm_sha256: '0'.repeat(64) } })), 'integrity')
})

test('playground.entropy_import: a failure is a status, and the session stays usable', async () => {
  let works = false
  const random = { getRandomValues(view) { if (!works) throw new Error('no entropy'); crypto.getRandomValues(view) } }
  const send = await ready({ random })
  await assert.rejects(send('keygen', { profile: 0x0102 }), { code: 'marrow', status: -18 })
  works = true
  assert.equal((await send('keygen', { profile: 0x0102 })).value.public.length, 1184)
  assert.throws(() => entropyFrom(crypto)(new Uint8Array(65537)), RangeError)
  assert.throws(() => entropyFrom({ getRandomValues() { throw new Error() } })(new Uint8Array(1)))
})

test('playground.schedule: every entry equals the draw log of the module', async () => {
  let send
  const log = (fields) => fields.map(({ purpose, len }, i) => ({ purpose, len, offset: fields.slice(0, i).reduce((n, f) => n + f.len, 0) }))
  const feed = (fields) => send('feed', { segments: fields.map(({ purpose, len }) => ({ purpose, bytes: demonstrationSeed(len) })) })
  const slow = (code) => code >> 8 === 3 && /s$/.test(Object.entries(PROFILES).find(([, c]) => c === code)[0])
  for (const profile of Object.values(PROFILES)) {
    // A session for each profile: two SHRINCS profiles share the counter of a seed (XP-6 of RFC-0014).
    send = await ready()
    await send('configure', { marrow: 'replay', assay: 'strict' })
    const generate = profile >> 8 === 4 ? 'keygen_vein' : 'keygen'
    await feed(draws(generate, profile))
    const made = await send(generate, { profile, shape: 'unbalanced', depth: 1 })
    assert.deepEqual(made.draws, log(draws(generate, profile)))
    // A signature of a small set takes seconds, and its schedule is that of the fast set of the same size.
    if (slow(profile)) continue
    const rest = { context: new Uint8Array(), message: new Uint8Array(1) }
    const steps = { 1: [['transfuse', { public: made.value.public }]], 2: [['seal', { secret: made.value.secret, deterministic: false, ...rest }]], 3: [['seal', { secret: made.value.secret, deterministic: false, ...rest }]],
      4: [['seal_vein', { key: made.value.key, ...rest }], ['seal_vein_stateless', { key: made.value.key, ...rest }]] }[profile >> 8]
    for (const [entry, args] of steps) {
      if (entry.endsWith('stateless')) await send('vein_fault', { key: made.value.key, kind: 'lose', counter: '0' })
      const fields = draws(entry, profile)
      if (fields.length) await feed(fields)
      assert.deepEqual((await send(entry.replace('_stateless', ''), { profile, ...args })).draws, log(fields), `${entry} ${profile}`)
    }
  }
})

test('playground.seed_validation', () => {
  assert.equal(parseSeed('zz', 32).problem, 'Use hexadecimal digits 0-9 and a-f only.')
  assert.equal(parseSeed('abc', 32).problem, 'A byte needs two digits.')
  assert.equal(parseSeed('00'.repeat(31), 32).problem, 'This draw needs 32 bytes; you entered 31.')
  assert.deepEqual(parseSeed(' 00 01\n0A ', 3), { bytes: Uint8Array.of(0, 1, 10) })
})

test('example: a key exchange, untouched, flipped and short', async () => {
  const send = await ready()
  for (const assay of ['strict', 'audit']) {
    await send('configure', { marrow: 'live', assay })
    const made = await kemExchange(send, { profile: 0x0102 })
    const clean = await kemOpen(send, made)
    assert.deepEqual([clean.same, clean.shared.length], [true, 32])
    const flip = await kemOpen(send, made, { kind: 'flip', at: 700 })
    assert.deepEqual([flip.same, flip.audit], [false, []])
    const audit = assay === 'strict' ? [] : [{ tag: 'CiphertextLength', class: 'Length', a: '1087', b: '1088', c: '0' }]
    await assert.rejects(kemOpen(send, made, { kind: 'drop' }), (e) => { assert.deepEqual([e.code, e.status, e.audit], ['rejected', -1, audit]); return true })
  }
})

test('example: signatures with lattices and with hashes', async () => {
  const send = await ready()
  const a = await sign(send, { profile: 0x0202, message: 'a', context: 'b', deterministic: true })
  assert.equal(a.signature.length, 3309)
  assert.equal(await verify(send, a, a.signature), true)
  assert.equal(await verify(send, a, a.signature, Uint8Array.of(1)), false)
  assert.equal(await verify(send, a, a.signature, a.input.message, Uint8Array.of(1)), false)
  same((await send('seal', { profile: 0x0202, secret: a.keys.secret, ...a.input, deterministic: true })).value.signature, a.signature)
  const b = await sign(send, { profile: 0x0303 })
  assert.equal(b.signature.length, 17088)
  assert.equal(await verify(send, b, b.signature), true)
})

test('example: no fault makes SHRINCS use a counter twice', async () => {
  const send = await ready()
  const vein = new VeinExample(send)
  const signs = async (...want) => { for (const w of want) { const s = await vein.sign(); assert.deepEqual([s.path, s.counter ?? s.reason, s.valid], w) } }
  const used = (n) => ['stateful', String(n), true]
  const fallback = (reason) => ['stateless', reason, true]
  const fresh = () => vein.generate({ profile: 0x0401 })

  assert.equal(await fresh(), '0')
  await signs(used(0), used(1), used(2), used(3), used(4), fallback('exhausted'))
  assert.equal(vein.repeats, false)
  await fresh(); await signs(used(0)); await vein.fault('lose'); await signs(fallback('missing')); assert.equal(vein.next, null)
  await fresh(); await vein.fault('mark_uncertain'); await signs(fallback('uncertain'))
  await fresh(); await vein.fault('exhaust'); await signs(fallback('exhausted'))
  await fresh(); await vein.fault('fail_next_write'); await signs(fallback('uncertain'), fallback('uncertain'))
  await fresh(); assert.equal(await vein.fault('seek', '3'), true); await signs(used(3)); assert.equal(await vein.fault('seek', '1'), false)
  vein.signatures = [{ path: 'stateful', counter: '0' }, { path: 'stateful', counter: '0' }]
  assert.equal(vein.repeats, true)
})

test('example: the same script gives the same bytes, and a short script gives nothing', async () => {
  const send = await ready()
  const run = (operation, profile, extra) => replay(send, { operation, profile, seeds: replayFields(operation, profile).map((f) => demonstrationSeed(f.len)), ...extra })
  const [[one], [two]] = [await run('keygen', 0x0102), await run('keygen', 0x0102)]
  same(one.value.public, two.value.public)
  same(one.value.secret, two.value.secret)
  assert.deepEqual(one.draws, [{ purpose: 'MlKemD', len: 32, offset: 0 }, { purpose: 'MlKemZ', len: 32, offset: 32 }])
  for (const [operation, profile] of [['transfuse', 0x0101], ['seal', 0x0201], ['keygen_vein', 0x0401], ['seal_vein', 0x04f1]]) assert.equal((await run(operation, profile)).at(-1).op, operation)
  await assert.rejects(run('keygen', 0x0102, { omitLast: true }), { code: 'marrow', status: -16 })
})
