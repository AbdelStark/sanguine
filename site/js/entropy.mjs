// Runs sanguine.wasm. The page never calls an export itself (UI-1 of docs/spec/08-performance-budget.md).
const hex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')
let drawn = null
let module

async function open() {
  const [bytes, build] = await Promise.all([
    fetch('../wasm/sanguine.wasm').then((r) => r.arrayBuffer()),
    fetch('../data/build.json').then((r) => r.json()),
  ])
  const sha256 = hex(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)))
  if (sha256 !== build.modules['wasm/sanguine.wasm'].sha256) throw new Error('The module and this page are from different builds. Reload the page.')
  const { instance } = await WebAssembly.instantiate(bytes, { env: { sg_host_entropy(at, length) {
    try {
      drawn = crypto.getRandomValues(new Uint8Array(instance.exports.memory.buffer, at >>> 0, length)).slice()
      return 0
    } catch { return 1 }
  } } })
  const e = instance.exports
  e.__wasm_call_ctors?.()
  const abi = e.sg_abi_version()
  if (abi !== 1) throw new Error(`This page knows interface version 1, and the module has ${abi}.`)
  return { e, session: e.sg_session_new(), sha256, size: bytes.byteLength, commit: build.commit }
}

onmessage = async () => {
  try {
    module ??= await open()
    drawn = null
    // A key pair of SLH-DSA-SHA2-128f. Its last draw is `PK.seed`, a part of the public key. The key pair is wiped.
    const keys = module.e.blood_alloc(96, 16) >>> 0
    if (keys === 0) throw new Error('The module has no memory left.')
    const status = module.e.sg_keygen(module.session, 0x0303, keys, 32, keys + 32, 64)
    new Uint8Array(module.e.memory.buffer, keys, 96).fill(0)
    module.e.blood_free(keys, 96)
    if (status !== 0 || drawn?.length !== 16) throw new Error(`The module answered with status ${status}.`)
    postMessage({ bytes: drawn, sha256: module.sha256, size: module.size, commit: module.commit })
  } catch (error) {
    postMessage({ problem: error.message })
  }
}
