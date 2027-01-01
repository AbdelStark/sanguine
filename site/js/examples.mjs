// The five examples as sequences of requests. `send(op, args, step)` is the controller on the page and the handler in the
// tests. Nothing here computes cryptography (SITE-2).
import { draws } from './schedule.mjs'

export const text = (s) => new TextEncoder().encode(s)
export const DEMONSTRATION_MESSAGE = 'sanguine demonstration message'
const NONE = new Uint8Array()
export const equal = (a, b) => a.length === b.length && a.every((x, i) => x === b[i])

/** A copy of `bytes` with the lowest bit of the byte at `at` inverted. */
export function flipped(bytes, at) {
  const copy = bytes.slice()
  copy[at] ^= 1
  return copy
}

/** What arrives after a change: `none`, `flip` (one bit of the byte `at`) or `drop` (without the last byte). */
export const changed = (bytes, { kind, at = 0 }) => (kind === 'flip' ? flipped(bytes, at) : kind === 'drop' ? bytes.slice(0, -1) : bytes)

export async function kemExchange(send, { profile }) {
  const keys = (await send('keygen', { profile }, 'key generation')).value
  const sent = (await send('transfuse', { profile, public: keys.public }, 'encapsulation')).value
  return { profile, keys, sent }
}

/** Opens what arrived. A refused ciphertext rejects. */
export async function kemOpen(send, { profile, keys, sent }, change = { kind: 'none' }) {
  const ciphertext = changed(sent.ciphertext, change)
  const reply = await send('absorb', { profile, secret: keys.secret, ciphertext }, 'decapsulation')
  return { ciphertext, shared: reply.value.shared, same: equal(reply.value.shared, sent.shared), audit: reply.audit }
}

/** `seal` is the whole reply, because the draws of signing are in it. */
export async function sign(send, { profile, message = DEMONSTRATION_MESSAGE, context = '', deterministic = false }) {
  const keys = (await send('keygen', { profile }, 'key generation')).value
  const input = { context: text(context), message: text(message) }
  const seal = await send('seal', { profile, secret: keys.secret, ...input, deterministic }, 'signing')
  return { profile, keys, input, seal, signature: seal.value.signature }
}

export const verify = async (send, { profile, keys, input }, signature, message = input.message, context = input.context) =>
  (await send('verify', { profile, public: keys.public, context, message, signature }, 'verification')).value.valid

/** A SHRINCS key and everything that the page shows about it. */
export class VeinExample {
  key = null
  signatures = []

  constructor(send) {
    this.send = send
  }

  async generate({ profile, shape = 'unbalanced', depth = 4 }) {
    const { value } = await this.send('keygen_vein', { profile, shape, depth }, 'key generation')
    Object.assign(this, { key: value, profile, shape, depth, capacity: shape === 'unbalanced' ? depth + 1 : 2 ** depth, signatures: [] })
    return this.peek()
  }

  async sign() {
    const input = { context: NONE, message: text(DEMONSTRATION_MESSAGE) }
    const reply = await this.send('seal_vein', { profile: this.profile, key: this.key.key, ...input }, 'signing')
    const { value } = await this.send('verify', { profile: this.profile, public: this.key.public, ...input, signature: reply.value.signature }, 'verification')
    this.signatures.push({ ...reply.value, draws: reply.draws, valid: value.valid })
    await this.peek()
    return this.signatures.at(-1)
  }

  async fault(kind, counter = '0') {
    const { value } = await this.send('vein_fault', { key: this.key.key, kind, counter }, kind.replaceAll('_', ' '))
    await this.peek()
    return value.applied
  }

  async peek() {
    this.next = (await this.send('vein_peek', { key: this.key.key }, 'reading the counter')).value.next
    return this.next
  }

  get counters() {
    return this.signatures.filter((s) => s.path === 'stateful').map((s) => s.counter)
  }

  /** Whether a counter was used twice. Computed, so that a defect would show. */
  get repeats() {
    return new Set(this.counters).size !== this.counters.length
  }

  reset() {
    this.key = null
    this.signatures = []
    this.next = null
  }
}

/** The operations of the replay example. An operation that needs a key has the key generation before it. */
export const REPLAYS = {
  keygen: { label: 'Key generation', families: [1, 2, 3], steps: ['keygen'] },
  transfuse: { label: 'Encapsulation', families: [1], steps: ['keygen', 'transfuse'] },
  seal: { label: 'Signing, hedged', families: [2, 3], steps: ['keygen', 'seal'] },
  keygen_vein: { label: 'Key generation, SHRINCS', families: [4], steps: ['keygen_vein'] },
  seal_vein: { label: 'Signing, SHRINCS', families: [4], steps: ['keygen_vein', 'seal_vein'] },
}

/** One entry for each field: the step that draws, the purpose and the length. */
export const replayFields = (operation, profile) => REPLAYS[operation].steps.flatMap((op) => draws(op, profile).map((draw) => ({ step: op, ...draw })))

/** Runs an operation on the bytes of the fields. `seeds` has one entry for each of `replayFields`. */
export async function replay(send, { operation, profile, seeds, omitLast = false, assay = 'strict' }) {
  const fields = replayFields(operation, profile).map((field, i) => ({ ...field, bytes: seeds[i] }))
  const fed = omitLast ? fields.slice(0, -1) : fields
  await send('configure', { marrow: 'replay', assay }, 'choosing the layers')
  const replies = []
  let made
  for (const op of REPLAYS[operation].steps) {
    const script = fed.filter((f) => f.step === op).map(({ purpose, bytes }) => ({ purpose, bytes }))
    if (script.length) await send('feed', { segments: script }, 'feeding the script')
    const input = { context: NONE, message: text(DEMONSTRATION_MESSAGE) }
    const args = {
      keygen: () => ({ profile }),
      transfuse: () => ({ profile, public: made.public }),
      seal: () => ({ profile, secret: made.secret, ...input, deterministic: false }),
      keygen_vein: () => ({ profile, shape: 'unbalanced', depth: 4 }),
      seal_vein: () => ({ profile, key: made.key, ...input }),
    }[op]()
    const reply = await send(op, args, REPLAYS[op].label.toLowerCase())
    made ??= reply.value
    replies.push({ op, ...reply })
  }
  return replies
}
