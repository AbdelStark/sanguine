// What the tests of the site share. They need site/in (site/stage.mjs) and site/dist (site/build.mjs).
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { createHandler } from '../dist/js/protocol.mjs'

export const root = join(import.meta.dirname, '../..')
export const dist = join(root, 'site/dist')
export const read = (path) => readFileSync(join(root, path), 'utf8')
export const hex = (s) => new Uint8Array(Buffer.from(s, 'hex'))
export const files = (folder, end) => readdirSync(join(root, folder), { recursive: true }).filter((f) => f.endsWith(end)).sort()
export const pages = () => files('site/dist', '.html').map((path) => ({ path, html: read(`site/dist/${path}`) }))

const wasm = () => new Uint8Array(readFileSync(join(root, 'site/in/sanguine.wasm')))
export const loaded = () => ({ bytes: wasm(), build: JSON.parse(read('site/in/build.json')) })

/** The handler with the real module. `send` has the signature that the page uses, and rejects with the error reply. */
export function session(options = {}) {
  const replies = []
  const handle = createHandler({ load: async () => loaded(), post: (m) => replies.push(m), ...options })
  let id = 0
  const raw = async (request) => {
    const from = replies.length
    await handle(request)
    return replies.slice(from)
  }
  const send = async (op, args = {}) => {
    const reply = (await raw({ v: 1, id: ++id, op, args })).at(-1)
    if (reply.type === 'error') throw Object.assign(new Error(reply.message), reply)
    return reply
  }
  return { raw, send }
}

export async function ready(options) {
  const { send } = session(options)
  await send('init')
  return send
}
