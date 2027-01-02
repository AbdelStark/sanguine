# WebAssembly

`sanguine.wasm` is the same library with a small interface for a host. It needs one import, a function that supplies entropy. It has no access to files, the network or a clock.

[The playground](../playground.html) is its largest user. The page shows the SHA-256 of the module that it runs.

## Calling it from JavaScript

[`tools/wasm-host/sanguine.mjs`](../../tools/wasm-host/sanguine.mjs) is the host side. It is one file without dependencies, and it runs in Node and in a browser. This program agrees on a secret:

```js
import { readFileSync } from 'node:fs'
import { PROFILES, Sanguine } from './tools/wasm-host/sanguine.mjs'

const host = new Sanguine(new WebAssembly.Module(readFileSync('sanguine.wasm')))
const session = host.sessionNew()
const profile = PROFILES['ML-KEM-768']
const sizes = host.profileSizes(profile)

const [publicKey, secretKey] = [new Uint8Array(sizes.publicKey), new Uint8Array(sizes.secretKey)]
host.keygen(session, profile, publicKey, secretKey)

const [ciphertext, bob, alice] = [new Uint8Array(sizes.ciphertext), new Uint8Array(32), new Uint8Array(32)]
host.transfuse(session, profile, publicKey, ciphertext, bob)
host.absorb(session, profile, secretKey, ciphertext, alice)

console.log(Buffer.compare(alice, bob) === 0)
host.sessionFree(session)
```

Save it in the root of the repository, after [building the module](installation.md#building-for-wasm), and Node 24 prints `true`.

## What to know before you use it

- **The host sees everything.** It can read the whole memory of the module, secrets included. The boundary is not a security boundary.
- **Entropy is your job.** The wrapper uses `crypto.getRandomValues`. If your own function throws, the operation fails and returns no output.
- **A session holds the layers and the SHRINCS keys.** Their counters end with the session, and the module has no durable store.
- **A status below zero is an error.** The wrapper throws `StatusError` with the code. If an exception leaves an export, the instance is lost, and the wrapper refuses further calls with `InstanceLost`.
- **A call is synchronous.** A signature with a small set of SLH-DSA takes seconds. In a browser, call the module from a Worker.

[RFC-0018](../../docs/rfcs/RFC-0018-wasm-abi-and-build.md) has every export, status code and record.
