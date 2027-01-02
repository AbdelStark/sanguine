// The Wasm case runner (RFC-0019): one case in one instance, timed from outside, one run record on standard output.
// Exit codes: 0, 1 an operation failed, 2 usage, an unknown case, or a module that does not load.
import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { PROFILES, Sanguine } from '../../tools/wasm-host/sanguine.mjs'
import { stackTop, watched } from './stack.mjs'

const USAGE = 'usage: case.mjs --wasm FILE --case ID --warmup W --iterations N | --wasm FILE --case ID --stack | --list'
const NONE = new Uint8Array()
const [REPLAY, BALANCED, LOSE, STATEFUL] = [1, 1, 1, 0]
const LEAF_DEPTH = 8
// The purposes of the selector table of RFC-0018.
const [ML_KEM_D, ML_KEM_Z, ML_KEM_M, ML_DSA_XI, ML_DSA_RND, SLH_SK_SEED, SLH_SK_PRF, SLH_PK_SEED, SLH_ADD_RND, SHRINCS_SEED, SHRINCS_OPT_RAND] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]

/** Byte `i` of the `k`-th draw of purpose `p`. */
export const drawByte = (p, k, i) => (17 * p + 29 * k + 131 * i) % 256

export const message = (j) => Uint8Array.from({ length: 32 }, (_, i) => (89 * j + 131 * i + 1) % 256)

const HASHES = { sha256: 32, sha512: 64, sha3_256: 32, sha3_512: 64, shake128: 32, shake256: 64 }
const RINGS = { 3329: { ring: 1, width: 2 }, 8380417: { ring: 2, width: 4 } }
const TRANSFORMS = { forward: 1, inverse: 2 }

// A kind of case makes its setup and returns a function of the unit. That gives the timed call, and the outputs with
// their sizes for the record.
function hashKind(alg, length) {
  return ({ host, batch }) => {
    const [input, out] = [message(0), new Uint8Array(length)]
    return () => ({
      call: () => { for (let i = 0; i < batch; i += 1) host.hash(alg, input, out) },
      result: () => ({ outputs: [out] }),
    })
  }
}

function transformKind(q, { ring, width }, op) {
  const input = new Uint8Array(256 * width)
  const view = new DataView(input.buffer)
  for (let i = 0; i < 256; i += 1) {
    const c = (131 * i + 1) % q
    if (width === 2) view.setUint16(2 * i, c, true)
    else view.setUint32(4 * i, c, true)
  }
  return ({ host, batch }) => () => {
    const copies = Array.from({ length: batch }, () => input.slice())
    return { call: () => { for (const copy of copies) host.ntt(ring, op, copy) }, result: () => ({ outputs: [copies[0]] }) }
  }
}

const pair = (public_key, secret_key) => ({ outputs: [public_key, secret_key], sizes: { public_key, secret_key } })

function verifyKind({ host, h }, profile, publicKey, signature) {
  const text = message(0)
  return () => ({
    call: () => { if (!host.verify(h, profile, publicKey, NONE, text, signature)) throw new Error('the signature of the fixture is not valid') },
    result: () => ({ outputs: [Uint8Array.of(1)], sizes: { public_key: publicKey, signature } }),
  })
}

// The operations of ML-KEM, ML-DSA and SLH-DSA.
function schemeKind(profile, op) {
  return (context) => {
    const { host, h, feed } = context
    const sizes = host.profileSizes(profile)
    const n = sizes.seed / 3
    const family = profile >> 8
    const seeds = { 1: [[ML_KEM_D, 32], [ML_KEM_Z, 32]], 2: [[ML_DSA_XI, 32]], 3: [[SLH_SK_SEED, n], [SLH_SK_PRF, n], [SLH_PK_SEED, n]] }[family]
    const [purpose, length] = { 1: [ML_KEM_M, 32], 2: [ML_DSA_RND, 32], 3: [SLH_ADD_RND, n] }[family]
    const keygen = () => {
      for (const [p, bytes] of seeds) feed(p, bytes)
      const [publicKey, secretKey] = [new Uint8Array(sizes.publicKey), new Uint8Array(sizes.secretKey)]
      return { call: () => host.keygen(h, profile, publicKey, secretKey), result: () => pair(publicKey, secretKey) }
    }
    if (op === 'keygen') return keygen
    const made = keygen()
    made.call()
    const [publicKey, secretKey] = made.result().outputs
    const transfuse = () => {
      feed(purpose, length)
      const [ciphertext, shared_secret] = [new Uint8Array(sizes.ciphertext), new Uint8Array(32)]
      return {
        call: () => host.transfuse(h, profile, publicKey, ciphertext, shared_secret),
        result: () => ({ outputs: [ciphertext, shared_secret], sizes: { public_key: publicKey, ciphertext, shared_secret } }),
      }
    }
    const seal = (unit) => {
      feed(purpose, length)
      const [text, buffer] = [message(unit % 16), new Uint8Array(sizes.signatureMax)]
      let written
      return {
        call: () => { written = host.seal(h, profile, secretKey, NONE, text, buffer) },
        result: () => ({ outputs: [buffer.subarray(0, written)], sizes: { secret_key: secretKey, signature: buffer.subarray(0, written) } }),
      }
    }
    if (op === 'transfuse') return transfuse
    if (op === 'seal') return seal
    const fixture = op === 'absorb' ? transfuse() : seal(0)
    fixture.call()
    const [first] = fixture.result().outputs
    if (op === 'verify') return verifyKind(context, profile, publicKey, first)
    return () => {
      const shared_secret = new Uint8Array(32)
      return {
        call: () => host.absorb(h, profile, secretKey, first, shared_secret),
        result: () => ({ outputs: [shared_secret], sizes: { secret_key: secretKey, ciphertext: first, shared_secret } }),
      }
    }
  }
}

function veinKind(profile, op) {
  return (context) => {
    const { host, h, feed } = context
    const sizes = host.profileSizes(profile)
    const key = new Uint8Array(16)
    const keygen = () => {
      feed(SHRINCS_SEED, 48)
      const [publicKey, secretKey] = [new Uint8Array(sizes.publicKey), new Uint8Array(sizes.secretKey)]
      return { call: () => host.keygenVein(h, profile, BALANCED, LEAF_DEPTH, publicKey, secretKey, key), result: () => pair(publicKey, secretKey) }
    }
    if (op === 'keygen') return keygen
    const made = keygen()
    made.call()
    const [publicKey, secretKey] = made.result().outputs
    const stateful = op.endsWith('.stateful')
    if (!stateful) host.veinFault(h, key, LOSE)
    const seal = (unit) => {
      if (!stateful) feed(SHRINCS_OPT_RAND, 16)
      const [text, buffer] = [message(unit % 16), new Uint8Array(sizes.signatureMax)]
      let sealed
      return {
        call: () => {
          sealed = host.sealVein(h, profile, key, NONE, text, buffer)
          if ((sealed.path === STATEFUL) !== stateful) throw new Error('the signer took the other path')
        },
        result: () => ({ outputs: [buffer.subarray(0, sealed.written)], sizes: { secret_key: secretKey, signature: buffer.subarray(0, sealed.written) } }),
      }
    }
    if (op.startsWith('seal.')) return seal
    const fixture = seal(0)
    fixture.call()
    return verifyKind(context, profile, publicKey, fixture.result().outputs[0])
  }
}

const REGISTRY = new Map([
  ...Object.entries(HASHES).map(([name, length], i) => [`hash.${name}`, hashKind(i + 1, length)]),
  ...Object.entries(RINGS).flatMap(([q, ring]) => Object.entries(TRANSFORMS).map(([name, op]) => [`ntt.${q}.${name}`, transformKind(Number(q), ring, op)])),
  ...Object.entries(PROFILES).flatMap(([name, code]) => {
    if (name === 'SHRINCS') return ['keygen', 'seal.stateful', 'seal.stateless', 'verify.stateful', 'verify.stateless'].map((op) => [`shrincs.${op}`, veinKind(code, op)])
    if (name === 'ShrincsPlusRef') return ['keygen', 'seal.stateless', 'verify.stateless'].map((op) => [`shrincsplusref.${op}`, veinKind(code, op)])
    const id = name.toLowerCase().replace(/^(ml|slh)-(kem|dsa)-/, '$1$2.')
    return ['keygen', ...(name.startsWith('ML-KEM') ? ['transfuse', 'absorb'] : ['seal', 'verify'])].map((op) => [`${id}.${op}`, schemeKind(code, op)])
  }),
])

const hex = (parts) => Buffer.concat(parts).toString('hex')

// Makes the setup of a case and returns its function of the unit.
function prepare(host, id, batch) {
  const h = host.sessionNew()
  host.marrowMode(h, REPLAY)
  const fed = new Map()
  const feed = (purpose, length) => {
    const k = fed.get(purpose) ?? 0
    fed.set(purpose, k + 1)
    host.marrowFeed(h, purpose, Uint8Array.from({ length }, (_, i) => drawByte(purpose, k, i)))
  }
  return REGISTRY.get(id)({ host, h, batch, feed })
}

function measureStack({ host, peak }, id, batch) {
  const next = prepare(host, id, batch)
  return { case: id, stack_peak_bytes: peak((unit) => next(unit).call) }
}

function measure(host, id, { warmup, iterations, batch }) {
  const next = prepare(host, id, batch)
  const samples_ns = []
  let first
  for (let unit = 0; unit < (warmup + iterations) / batch; unit += 1) {
    const { call, result } = next(unit)
    const began = performance.now()
    call()
    const ns = ((performance.now() - began) * 1e6) / batch
    if (unit * batch === warmup) {
      const { outputs, sizes = {} } = result()
      const size = (field) => sizes[field]?.length ?? null
      first = { output_hex: hex(outputs), sizes: { public_key: size('public_key'), secret_key: size('secret_key'), ciphertext: size('ciphertext'), shared_secret: size('shared_secret'), signature: size('signature') } }
    }
    if (unit * batch >= warmup) samples_ns.push(ns)
  }
  return { case: id, warmup, iterations, batch, samples_ns, ...first, heap_bytes_per_op: null, peak_rss_bytes: null, linear_memory_bytes: host.memoryBytes }
}

function refuse(code, message) {
  console.error(`case.mjs: ${message}`)
  process.exitCode = code
}

function main(args) {
  let values
  try {
    const string = { type: 'string' }
    ;({ values } = parseArgs({ args, options: { list: { type: 'boolean' }, stack: { type: 'boolean' }, wasm: string, case: string, warmup: string, iterations: string } }))
  } catch (error) {
    return refuse(2, error.message)
  }
  if (values.list) return console.log([...REGISTRY.keys()].join('\n'))
  const { wasm, stack, case: id } = values
  // The stack is measured apart from the timed calls and has no counts.
  if (stack && (values.warmup ?? values.iterations) !== undefined) return refuse(2, USAGE)
  const [warmup, iterations] = (stack ? ['0', '100'] : [values.warmup, values.iterations]).map((text) => (/^\d{1,7}$/.test(text) ? Number(text) : NaN))
  if (!wasm || !id || Number.isNaN(warmup + iterations)) return refuse(2, USAGE)
  if (!REGISTRY.has(id)) return refuse(2, `unknown case ${id}`)
  const batch = /^(hash|ntt)\./.test(id) ? 100 : 1
  if (iterations === 0 || warmup % batch !== 0 || iterations % batch !== 0) return refuse(2, `${id}: the counts are multiples of ${batch}, and there is at least one iteration`)
  let host
  try {
    const bytes = readFileSync(wasm)
    const create = () => new Sanguine(new WebAssembly.Module(bytes))
    host = stack ? watched(stackTop(bytes), create) : create()
  } catch (error) {
    return refuse(2, `${wasm}: ${error.message}`)
  }
  try {
    console.log(JSON.stringify(stack ? measureStack(host, id, batch) : measure(host, id, { warmup, iterations, batch })))
  } catch (error) {
    refuse(1, `${id}: ${error.message}`)
  }
}

if (import.meta.main) main(process.argv.slice(2))
