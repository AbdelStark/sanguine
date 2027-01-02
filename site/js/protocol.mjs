// The request handler of `sanguine.playground/v1` (RFC-0020). It is the only caller of the module on the site. It runs
// in the Worker, and in Node for the tests, so everything that differs between the two is an argument.
import { AbiError, InstanceLost, PROFILES, Sanguine, StatusError } from './sanguine.mjs'

export const VERSION = 1

// By code (RFC-0018, "Selectors and records").
export const PURPOSES = [, 'MlKemD', 'MlKemZ', 'MlKemM', 'MlDsaXi', 'MlDsaRnd', 'SlhSkSeed', 'SlhSkPrf', 'SlhPkSeed', 'SlhAddRnd', 'ShrincsSeed', 'ShrincsOptRand']
const TAGS = [, 'PublicKeyLength', 'SecretKeyLength', 'CiphertextLength', 'SignatureLength', 'EncapsKeyModulus', 'DecapsKeyHash', 'SecretKeyInconsistent', 'ContextLength', 'StructureShape', 'StructureDepth']
const CLASSES = [, 'Length', 'Encoding', 'Range', 'Structure']
const REASONS = [, 'missing', 'uncertain', 'exhausted', 'out_of_range']
const FAULTS = { lose: 1, mark_uncertain: 2, exhaust: 3, fail_next_write: 4, seek: 5 }
const SHAPES = { unbalanced: 0, balanced: 1 }
const [DRAW, REJECTION, SHARED, KEY_ID] = [16, 32, 32, 16]

class Refused extends Error {
  constructor(code, message, status = null) {
    super(message)
    this.code = code
    this.status = status
  }
}

/** The entropy import: the source fills a view of the module memory. It may throw, and the wrapper answers 1 then. */
export const entropyFrom = (source) => (view) => {
  if (view.length > 65536) throw new RangeError('more than 65,536 bytes in one draw')
  source.getRandomValues(view)
}

const bytes = (x) => x instanceof Uint8Array
const u32 = (x) => Number.isInteger(x) && x >= 0 && x <= 0xffffffff
const flag = (x) => typeof x === 'boolean'
const oneOf = (...values) => (x) => values.includes(x)
const counter = (x) => typeof x === 'string' && /^\d{1,20}$/.test(x) && BigInt(x) < 2n ** 64n
const segments = (x) => Array.isArray(x) && x.every((s) => PURPOSES.indexOf(s?.purpose) > 0 && bytes(s.bytes))

// The arguments of each operation, and what it does.
const OPERATIONS = {
  configure: [{ marrow: oneOf('live', 'replay'), assay: oneOf('strict', 'audit') }, ({ host, h }, { marrow, assay }) => {
    host.marrowMode(h, marrow === 'replay' ? 1 : 0)
    host.assayMode(h, assay === 'audit' ? 1 : 0)
    return {}
  }],
  feed: [{ segments }, ({ host, h }, { segments }) => {
    for (const { purpose, bytes } of segments) host.marrowFeed(h, PURPOSES.indexOf(purpose), bytes)
    return { fed: segments.length }
  }],
  keygen: [{ profile: u32 }, ({ host, h }, { profile }) => {
    const sizes = host.profileSizes(profile)
    const pair = { public: new Uint8Array(sizes.publicKey), secret: new Uint8Array(sizes.secretKey) }
    host.keygen(h, profile, pair.public, pair.secret)
    return pair
  }],
  transfuse: [{ profile: u32, public: bytes }, ({ host, h }, { profile, public: key }) => {
    const out = { ciphertext: new Uint8Array(host.profileSizes(profile).ciphertext), shared: new Uint8Array(SHARED) }
    host.transfuse(h, profile, key, out.ciphertext, out.shared)
    return out
  }],
  absorb: [{ profile: u32, secret: bytes, ciphertext: bytes }, ({ host, h }, { profile, secret, ciphertext }) => {
    const shared = new Uint8Array(SHARED)
    host.absorb(h, profile, secret, ciphertext, shared)
    return { shared }
  }],
  seal: [{ profile: u32, secret: bytes, context: bytes, message: bytes, deterministic: flag }, ({ host, h }, { profile, secret, context, message, deterministic }) => {
    const signature = new Uint8Array(host.profileSizes(profile).signatureMax)
    const written = deterministic ? host.sealDeterministic(h, profile, secret, context, message, signature) : host.seal(h, profile, secret, context, message, signature)
    return { signature: signature.slice(0, written) }
  }],
  verify: [{ profile: u32, public: bytes, context: bytes, message: bytes, signature: bytes }, ({ host, h }, { profile, public: key, context, message, signature }) =>
    ({ valid: host.verify(h, profile, key, context, message, signature) })],
  keygen_vein: [{ profile: u32, shape: oneOf(...Object.keys(SHAPES)), depth: u32 }, ({ host, h }, { profile, shape, depth }) => {
    const sizes = host.profileSizes(profile)
    const out = { public: new Uint8Array(sizes.publicKey), secret: new Uint8Array(sizes.secretKey), key: new Uint8Array(KEY_ID) }
    host.keygenVein(h, profile, SHAPES[shape], depth, out.public, out.secret, out.key)
    return out
  }],
  seal_vein: [{ profile: u32, key: bytes, context: bytes, message: bytes }, ({ host, h }, { profile, key, context, message }) => {
    const signature = new Uint8Array(host.profileSizes(profile).signatureMax)
    const { written, path, counter } = host.sealVein(h, profile, key, context, message, signature)
    return {
      signature: signature.slice(0, written), path: path === 0 ? 'stateful' : 'stateless',
      counter: path === 0 ? String(counter) : null, reason: path === 0 ? null : REASONS[path],
    }
  }],
  vein_fault: [{ key: bytes, kind: oneOf(...Object.keys(FAULTS)), counter }, ({ host, h }, { key, kind, counter }) => {
    // Only a seek reports whether it had an effect. The others always have one.
    const applied = host.veinFault(h, kind === 'fail_next_write' ? new Uint8Array() : key, FAULTS[kind], kind === 'seek' ? BigInt(counter) : 0n)
    return { applied: kind === 'seek' ? applied : true }
  }],
  vein_peek: [{ key: bytes }, ({ host, h }, { key }) => ({ next: host.veinPeek(h, key)?.toString() ?? null })],
}

function records(size, drain, read) {
  const out = new Uint8Array(size * 1024)
  const view = new DataView(out.buffer, 0, drain(out))
  return Array.from({ length: view.byteLength / size }, (_, i) => read(view, i * size))
}

// What the layers of the session kept of the operation. The draw log is empty under live entropy.
const logs = ({ host, h }) => ({
  draws: records(DRAW, (out) => host.marrowLog(h, out), (v, at) => ({ purpose: PURPOSES[v.getUint32(at, true)], len: v.getUint32(at + 4, true), offset: Number(v.getBigUint64(at + 8, true)) })),
  audit: records(REJECTION, (out) => host.assayDrain(h, out), (v, at) => ({
    tag: TAGS[v.getUint32(at, true)], class: CLASSES[v.getUint32(at + 4, true)],
    ...Object.fromEntries(['a', 'b', 'c'].map((name, i) => [name, String(v.getBigUint64(at + 8 + 8 * i, true))])),
  })),
})

const nothing = { draws: [], audit: [] }
const hex = (b) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('')

function codeOf(error) {
  if (error instanceof Refused) return error
  if (error instanceof StatusError) {
    const s = error.code
    return new Refused(s >= -4 ? 'rejected' : s >= -18 ? 'marrow' : s >= -33 ? 'fault' : 'abi', error.message, s)
  }
  if (error instanceof InstanceLost) return new Refused('trap', error.message)
  return new Refused('abi', error.message) // The wrapper got no session, no memory or another ABI version.
}

/**
 * `load` gives `{ bytes, build }`: the module and the record of the build. `post` sends a reply, and `close` ends the
 * Worker after a trap. The result handles one request at a time, in the order of arrival.
 */
export function createHandler({ load, post, close = () => {}, random = globalThis.crypto, now = () => performance.now(), Host = Sanguine }) {
  let session
  let lost = false
  let queue = Promise.resolve()

  async function init() {
    let loaded
    try {
      loaded = await load()
    } catch (e) {
      throw new Refused('load', `The module could not be loaded: ${e.message}`)
    }
    const { bytes, build } = loaded
    const sha256 = hex(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)))
    if (sha256 !== build.wasm_sha256) throw new Refused('integrity', `The module has the SHA-256 ${sha256}, and this page was built for ${build.wasm_sha256}.`)
    let host
    try {
      host = new Host(await WebAssembly.compile(bytes), entropyFrom(random))
    } catch (e) {
      if (e instanceof AbiError || e instanceof InstanceLost) throw e
      throw new Refused('load', `The module could not be started: ${e.message}`)
    }
    session = { host, h: host.sessionNew() }
    const profiles = Object.entries(PROFILES).map(([name, code]) => ({ code, name, sizes: host.profileSizes(code) }))
    return { abi: 1, sha256, bytes: bytes.byteLength, commit: build.commit, matches_build: true, profiles }
  }

  async function answer(request) {
    const id = request?.id ?? null
    const reply = (message) => post({ v: VERSION, id, ...message })
    const refuse = (error, kept = nothing) => reply({ type: 'error', code: error.code, status: error.status, message: error.message, ...kept })
    const { v, op, args } = request ?? {}
    if (lost) return refuse(new Refused('trap', 'The instance is lost.'))
    if (v !== VERSION) return refuse(new Refused('bad_request', `protocol version ${v}, not ${VERSION}`))
    if (!Number.isInteger(id) || id < 1) return refuse(new Refused('bad_request', 'id is no positive integer'))
    if (op !== 'init' && !Object.hasOwn(OPERATIONS, op)) return refuse(new Refused('bad_request', `unknown operation ${op}`))
    if (op === 'init' ? session : !session) return refuse(new Refused('bad_request', op === 'init' ? 'init was already done' : `${op} before init`))
    const [shape, run] = OPERATIONS[op] ?? [{}, init]
    for (const [name, valid] of Object.entries(shape)) if (!valid(args?.[name])) return refuse(new Refused('bad_request', `${op}: ${name} is missing or has another type`))

    reply({ type: 'progress', phase: op === 'init' ? 'loading' : 'running' })
    const start = now()
    try {
      const value = await run(session, args)
      const elapsed_ms = now() - start
      reply({ type: 'result', value, ...(op === 'init' ? nothing : logs(session)), elapsed_ms })
    } catch (e) {
      const error = codeOf(e)
      if (error.code === 'trap') {
        lost = true
        refuse(error)
        return close()
      }
      // After a failed start there is no session, and `init` can be sent again.
      refuse(error, session ? logs(session) : nothing)
    }
  }

  return (request) => (queue = queue.then(() => answer(request)))
}
