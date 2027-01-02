# WebAssembly

`sanguine.wasm` is the same library behind a small interface. It imports one function, which supplies random bytes. It cannot reach files, the network or a clock.

[The playground](../playground.html) is built on it.

## Calling it from JavaScript

Copy [`tools/wasm-host/sanguine.mjs`](../../tools/wasm-host/sanguine.mjs). It is one file without dependencies, for Node and for browsers. This program agrees on a secret:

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

- **The host sees everything.** JavaScript can read the whole memory of the module, secrets included. WebAssembly does not protect them from the page.
- **Random bytes come from you.** The wrapper uses `crypto.getRandomValues`. If you pass your own function and it throws, the call fails and returns nothing.
- **A SHRINCS key lives as long as its session.** So does its counter. Nothing is stored.
- **Errors are exceptions.** The wrapper throws `StatusError` with the code. After a trap the instance is unusable, and every further call throws `InstanceLost`.
- **Calls block.** Signing with an SLH-DSA set whose name ends in `s` can take seconds. In a browser, use a Worker.

[RFC-0018](../../docs/rfcs/RFC-0018-wasm-abi-and-build.md) has every export, status code and record.
