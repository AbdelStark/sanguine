// The peak of the shadow stack on Wasm, measured with a fill pattern (RFC-0019, "Stack peak").

/** The top of the stack: the initial value of the stack pointer, which is the only global of the module. */
export function stackTop(bytes) {
  let at = 8
  const leb = (signed) => {
    let [value, shift, byte] = [0, 0, 0]
    do {
      byte = bytes[at++]
      value |= (byte & 127) << shift
      shift += 7
    } while (byte & 128)
    return signed && shift < 32 && byte & 64 ? value | (-1 << shift) : value >>> 0
  }
  while (at < bytes.length) {
    const [id, size] = [bytes[at++], leb()]
    if (id === 6) {
      // One entry: a mutable i32 with the initial value of an `i32.const`.
      const [count, , mutable, opcode, value] = [leb(), bytes[at++], bytes[at++], bytes[at++], leb(true)]
      if (count === 1 && mutable === 1 && opcode === 0x41 && value > 0) return value
      break
    }
    at += size
  }
  throw new Error('the global section is not one stack pointer')
}

/**
 * Makes a host with `create` and returns it with `peak(next)`: the depth in bytes that the exports `sg_*` reach in the
 * calls `next(0)` and `next(1)`. Each has a pattern of its own, because a byte that is written can equal one of them.
 * The wrapper hides its instance, so this wraps the exports of the instance that `create` makes.
 */
export function watched(top, create) {
  const { Instance } = WebAssembly
  let [pattern, deepest] = [0, 0]
  WebAssembly.Instance = function (module, imports) {
    const { exports } = new Instance(module, imports)
    const watch = (run) => (...args) => {
      new Uint8Array(exports.memory.buffer, 0, top).fill(pattern)
      const result = run(...args)
      const lowest = new Uint8Array(exports.memory.buffer, 0, top).findIndex((byte) => byte !== pattern)
      if (lowest >= 0) deepest = Math.max(deepest, top - lowest)
      return result
    }
    return { exports: Object.fromEntries(Object.entries(exports).map(([name, item]) => [name, name.startsWith('sg_') ? watch(item) : item])) }
  }
  let host
  try {
    host = create()
  } finally {
    WebAssembly.Instance = Instance
  }
  return {
    host,
    peak(next) {
      return Math.max(...[0xaa, 0x55].map((value, unit) => {
        const call = next(unit)
        ;[pattern, deepest] = [value, 0]
        call()
        return deepest
      }))
    },
  }
}
