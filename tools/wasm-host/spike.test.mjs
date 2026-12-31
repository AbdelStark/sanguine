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
  return { sg: instance.exports, calls };
}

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

test("wasm.spike.roundtrip: the import fills memory of the module, and its status is the end of the call", () => {
  const { sg, calls } = instantiate();
  const h = sg.sg_session_new();
  assert.equal(sg.sg_marrow_mode(h, 0), 0);
  assert.deepEqual(calls, []);
  const [pk, sk] = [sg.blood_alloc(32, 16), sg.blood_alloc(64, 16)];
  assert.equal(sg.sg_keygen(h, 0x0303, pk, 32, sk, 64), 0);
  assert.deepEqual(calls, [16, 16, 16]);
  // The three seeds stand at the start of the secret key, and nothing stretched or mixed them (WA-6).
  assert.deepEqual(new Uint8Array(sg.memory.buffer, sk, 48), Uint8Array.from({ length: 48 }, (_, i) => PATTERN[i % 16]));

  const failing = instantiate(7).sg;
  const other = failing.sg_session_new();
  const out = failing.blood_alloc(32 + 64, 16);
  assert.equal(failing.sg_keygen(other, 0x0303, out, 32, out + 32, 64), -18);
  assert.equal(failing.sg_marrow_mode(other, 1), 0);
});
