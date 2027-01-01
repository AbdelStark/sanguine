// The request controller of the page: one Worker, at most one request, a timer, and a restart as the only way to
// abandon a request (UI-1 to UI-3 of docs/spec/08-performance-budget.md). It touches neither the page nor the module.

export const VERSION = 1
const START_LIMIT_MS = 30_000
const GONE = 'The replay script, the counter state and the SHRINCS keys of the session are gone.'

/** A request that did not end with a result. `kind` says what the page offers: retry, reload, restarted or none. */
export class Failure extends Error {
  constructor({ code, status = null, message, draws = [], audit = [] }, kind = 'none') {
    super(message)
    Object.assign(this, { code, status, draws, audit, kind })
  }
}

/** The name of a feature that the playground needs and `env` lacks, or null. */
export function missingFeature(env = globalThis) {
  const has = {
    WebAssembly: () => typeof env.WebAssembly === 'object',
    'module Workers': () => {
      let asked = false
      // A browser that knows module Workers reads the option `type` before it makes the Worker. The throw stops it there.
      try { new env.Worker('', { get type() { asked = true; throw new Error() } }).terminate() } catch { /* only the question matters */ }
      return asked
    },
    BigInt: () => typeof env.BigInt === 'function',
    'crypto.subtle': () => Boolean(env.crypto?.subtle),
  }
  for (const [name, test] of Object.entries(has)) if (!test()) return `This browser has no ${name}, which the playground needs.`
  return null
}

/**
 * `spawn` makes a Worker. `tell` gets what the page has to show: `{ type: 'state', state, step }`, `{ type: 'tick', ms }`,
 * `{ type: 'done', step, ms }` and `{ type: 'restart', message }`.
 */
export class Controller {
  #worker
  #pending = null
  #id = 0
  #ticking
  #resets = []
  state = 'stopped'
  module = null

  constructor({ spawn, tell = () => {}, clock = { now: () => performance.now(), every: (f, ms) => setInterval(f, ms), after: (f, ms) => setTimeout(f, ms), stop: (t) => { clearInterval(t); clearTimeout(t) } } }) {
    Object.assign(this, { spawn, tell, clock })
  }

  /** `f` runs whenever the session is lost. */
  onReset(f) {
    this.#resets.push(f)
  }

  /** Makes a Worker and waits for the module. Never rejects: a failed start is the state `failed`. */
  async start() {
    this.#worker?.terminate()
    const worker = this.#worker = this.spawn()
    worker.onmessage = ({ data }) => worker === this.#worker && this.#receive(data)
    for (const event of ['onerror', 'onmessageerror']) {
      worker[event] = () => {
        if (worker !== this.#worker) return
        if (this.state === 'starting') this.#settle(new Failure({ code: 'load', message: 'The Worker did not start.' }, 'retry'))
        else this.#restart(`The Worker failed${this.#pending ? ` during ${this.#pending.step}` : ''} and was restarted.`, 'worker')
      }
    }
    this.#become('starting')
    const limit = this.clock.after(() => this.#settle(new Failure({ code: 'load', message: 'The module did not answer within 30 seconds.' }, 'retry')), START_LIMIT_MS)
    try {
      this.module = (await this.#send('init', {}, 'loading the module')).value
      if (worker === this.#worker) this.#become('ready')
    } catch (failure) {
      if (worker !== this.#worker) return
      worker.terminate()
      this.failure = failure
      this.#become('failed')
    } finally {
      this.clock.stop(limit)
    }
  }

  /** Resolves to `{ value, draws, audit, elapsed_ms }` or rejects with a `Failure`. `step` is its name on the page. */
  request(op, args, step = op) {
    if (this.#pending) return Promise.reject(new Failure({ code: 'busy', message: 'Another request is running.' }))
    if (this.state !== 'ready') return Promise.reject(new Failure({ code: 'busy', message: 'The module is not ready.' }))
    return this.#send(op, args, step)
  }

  /** Abandons the running request. */
  cancel() {
    if (this.#pending && this.state !== 'starting') this.#restart(`Cancelled ${this.#pending.step}. The Worker was restarted.`, 'cancelled')
  }

  #send(op, args, step) {
    return new Promise((resolve, reject) => {
      const start = this.clock.now()
      this.#pending = { id: ++this.#id, op, step, start, resolve, reject }
      if (op !== 'init') this.#become('busy')
      this.#ticking = this.clock.every(() => this.tell({ type: 'tick', ms: this.clock.now() - start }), 100)
      this.#worker.postMessage({ v: VERSION, id: this.#id, op, args })
    })
  }

  #receive(reply) {
    if (reply?.v !== VERSION) return this.#settle(new Failure({ code: 'abi', message: 'This page and its Worker are from different deployments.' }, 'reload'))
    if (reply.id !== this.#pending?.id || reply.type === 'progress') return
    if (reply.type === 'result') return this.#settle(null, reply)
    if (reply.code === 'trap') return this.#restart(`The module trapped during ${this.#pending.step}. The Worker was restarted.`, 'trap')
    const starting = this.#pending.op === 'init'
    const kind = reply.code === 'integrity' || (starting && reply.code === 'abi') ? 'reload' : starting ? 'retry' : 'none'
    this.#settle(new Failure(reply, kind))
  }

  // Every request ends here, once.
  #settle(failure, reply) {
    const pending = this.#pending
    if (!pending) return
    this.#pending = null
    this.clock.stop(this.#ticking)
    if (pending.op !== 'init') {
      this.#become('ready')
      if (!failure) this.tell({ type: 'done', step: pending.step, ms: this.clock.now() - pending.start })
    }
    if (failure) pending.reject(failure)
    else pending.resolve(reply)
  }

  #restart(message, code) {
    const text = `${message} ${GONE}`
    this.#settle(new Failure({ code, message: text }, 'restarted'))
    for (const reset of this.#resets) reset()
    this.tell({ type: 'restart', message: text })
    this.started = this.start()
  }

  #become(state) {
    this.state = state
    this.tell({ type: 'state', state, step: this.#pending?.step })
  }
}
