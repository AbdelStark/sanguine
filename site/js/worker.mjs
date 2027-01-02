// The Worker of the site: it loads the module of this deployment and answers the requests of the page.
import { createHandler } from './protocol.mjs'

async function found(response) {
  if (!response.ok) throw new Error(`${new URL(response.url).pathname} gave the status ${response.status}`)
  return response
}

const load = async () => ({
  bytes: await (await found(await fetch('../wasm/sanguine.wasm'))).arrayBuffer(),
  build: await (await found(await fetch('../data/build.json'))).json(),
})
const handle = createHandler({ load, post: (reply) => postMessage(reply), close: () => close() })
onmessage = ({ data }) => handle(data)
