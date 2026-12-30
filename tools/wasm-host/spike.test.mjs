// wasm.spike.roundtrip (RFC-0018): needs sanguine.wasm at the repository root, or its path in SANGUINE_WASM.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const module = new WebAssembly.Module(readFileSync(process.env.SANGUINE_WASM ?? join(import.meta.dirname, "../../sanguine.wasm")));
const PATTERN = Uint8Array.from({ length: 16 }, (_, i) => 0xa0 + i);

function instantiate(status = 0) {
  const calls = [];
  const instance = new WebAssembly.Instance(module, {
    env: {
      sg_host_entropy(pointer, length) {
        calls.push(length);
        new Uint8Array(instance.exports.memory.buffer, pointer >>> 0, length).set(PATTERN.subarray(0, length));
        return status;
      },
    },
  });
  instance.exports.__wasm_call_ctors?.();
  return { sg: instance.exports, calls, memory: () => Buffer.from(instance.exports.memory.buffer) };
}

test("wasm.spike.roundtrip: the module imports sg_host_entropy only and exports the four functions", () => {
  assert.deepEqual(WebAssembly.Module.imports(module).map((i) => i.name), ["sg_host_entropy"]);
  const exported = WebAssembly.Module.exports(module).map((e) => e.name).filter((n) => n.startsWith("sg_")).sort();
  assert.deepEqual(exported, ["sg_abi_version", "sg_marrow_mode", "sg_session_free", "sg_session_new"]);
});

test("wasm.spike.roundtrip: a session outlives the call that made it and ends with sg_session_free", () => {
  const { sg } = instantiate();
  assert.equal(sg.sg_abi_version() >>> 0, 1);
  const a = sg.sg_session_new();
  const b = sg.sg_session_new();
  assert.notEqual(a, 0n);
  assert.notEqual(a, b);
  assert.equal(sg.sg_marrow_mode(a, 1), 0);
  assert.equal(sg.sg_marrow_mode(a, 2), -67);
  assert.equal(sg.sg_session_free(a), 0);
  assert.equal(sg.sg_session_free(a), -64);
  assert.equal(sg.sg_marrow_mode(a, 1), -64);
  assert.equal(sg.sg_marrow_mode(b, 1), 0);
  assert.equal(sg.sg_marrow_mode(0n, 1), -64);
});

test("wasm.spike.roundtrip: bytes from the import stay in the session record across calls", () => {
  const { sg, calls, memory } = instantiate();
  const h = sg.sg_session_new();
  assert.equal(memory().indexOf(PATTERN), -1);
  assert.equal(sg.sg_marrow_mode(h, 0), 0);
  assert.deepEqual(calls, [16]);
  assert.equal(sg.sg_marrow_mode(h, 1), 0);
  assert.notEqual(memory().indexOf(PATTERN), -1);
});

test("wasm.spike.roundtrip: a failing import gives -18 and the session stays usable", () => {
  const { sg } = instantiate(7);
  const h = sg.sg_session_new();
  assert.equal(sg.sg_marrow_mode(h, 0), -18);
  assert.equal(sg.sg_marrow_mode(h, 1), 0);
});
