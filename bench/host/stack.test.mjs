import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { stackTop, watched } from './stack.mjs'

const WASM = fileURLToPath(new URL('../../sanguine.wasm', import.meta.url))
// One page of memory, a stack pointer that starts at 256, and `sg_f(address, value)`, which stores one byte.
const GLOBAL = '0607017f014180020b'
const small = (global = GLOBAL) => Buffer.from(`0061736d0100000001060160027f7f00030201000503010001${global}071102066d656d6f727902000473675f6600000a0b010900200020013a00000b`, 'hex')

test('the top of the stack is the initial value of the only global', () => {
  assert.equal(stackTop(small()), 256)
  assert.equal(stackTop(small(`0040${'00'.repeat(64)}${GLOBAL}`)), 256, 'after a section whose size has bit 6 set')
  assert.equal(stackTop(readFileSync(WASM)), 1048576)
  // A section size of 2^32 - 6, no global, two globals, a constant one, an i64, and a negative value.
  for (const global of ['00faffffff0f', '', '060d027f014180020b7f014180020b', '0607017f004180020b', '0607017e014280020b', '0606017f01417f0b']) {
    assert.throws(() => stackTop(small(global)), /not one stack pointer/, global)
  }
})

test('the peak is the distance from the lowest changed byte to the top', () => {
  const { Instance } = WebAssembly
  const { host, peak } = watched(256, () => new WebAssembly.Instance(new WebAssembly.Module(small())).exports)
  assert.equal(WebAssembly.Instance, Instance)
  const depth = (...writes) => peak(() => () => writes.forEach(([address, value]) => host.sg_f(address, value)))
  assert.equal(depth([156, 1]), 100)
  assert.equal(depth([156, 1], [200, 1]), 100, 'the deepest of two calls')
  assert.equal(depth([255, 1]), 1, 'an earlier call leaves nothing behind')
  assert.equal(depth([0, 1]), 256)
  assert.equal(depth([256, 1]), 0, 'a byte above the stack')
  assert.deepEqual([depth([156, 0xaa]), depth([156, 0x55])], [100, 100], 'a byte that equals one pattern')
  assert.equal(peak((unit) => { host.sg_f(0, 1); return () => host.sg_f(200 + unit, 1) }), 56, 'the setup of a unit does not count')
  assert.throws(() => watched(256, () => { throw new Error('no host') }), /no host/)
  assert.equal(WebAssembly.Instance, Instance)
})

test('case.mjs --stack reports the peak of a case and takes no counts', () => {
  const run = (...args) => spawnSync(process.execPath, [fileURLToPath(new URL('case.mjs', import.meta.url)), '--wasm', WASM, '--stack', ...args], { encoding: 'utf8' })
  const of = (id) => {
    const child = run('--case', id)
    assert.equal(child.status, 0, child.stderr)
    const { stack_peak_bytes: bytes, ...rest } = JSON.parse(child.stdout)
    assert.deepEqual(rest, { case: id })
    return bytes
  }
  for (const id of ['hash.sha256', 'mlkem.768.keygen', 'shrincs.seal.stateless']) {
    const bytes = of(id)
    assert.ok(bytes > 0 && bytes < 65536, `${id}: ${bytes}`)
    assert.equal(of(id), bytes, id)
  }
  assert.equal(run('--case', 'hash.sha256', '--iterations', '100').status, 2)
  assert.equal(run('--case', 'hash.sha256', '--warmup', '0').status, 2)
  assert.equal(run('--case', 'hash.none').status, 2)
})
