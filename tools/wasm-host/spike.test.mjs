// wasm.spike.roundtrip (RFC-0018): needs sanguine.wasm at the repository root, or its path in SANGUINE_WASM.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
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

test("wasm.spike.roundtrip: the module imports sg_host_entropy only and exports the functions of its manifest", () => {
  assert.deepEqual(WebAssembly.Module.imports(module).map((i) => i.name), ["sg_host_entropy"]);
  const exported = WebAssembly.Module.exports(module).map((e) => e.name).filter((n) => n.startsWith("sg_")).sort();
  assert.deepEqual(exported, ["sg_abi_version", "sg_hash", "sg_marrow_mode", "sg_ntt", "sg_session_free", "sg_session_new", "sg_trace_point"]);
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

test("the kernel exports run in the module: sg_hash, sg_ntt and sg_trace_point", () => {
  const { sg, memory } = instantiate();
  const alloc = (bytes) => {
    const p = sg.blood_alloc(bytes.length, 16) >>> 0;
    new Uint8Array(sg.memory.buffer, p, bytes.length).set(bytes);
    return [p, bytes.length];
  };
  const read = ([p, n]) => memory().subarray(p, p + n);
  const digest = alloc(new Uint8Array(32));
  assert.equal(sg.sg_hash(1, ...alloc(Buffer.from("abc")), ...digest), 0);
  assert.deepEqual(read(digest), createHash("sha256").update("abc").digest());

  // The constant polynomial 1 modulo 3329: its transform is 1 + 0 X in each of the 128 quotients.
  const one = Buffer.alloc(512);
  one[0] = 1;
  const transformed = Buffer.alloc(512);
  for (let i = 0; i < 128; i++) transformed[4 * i] = 1;
  const coeffs = alloc(one);
  assert.equal(sg.sg_ntt(1, 1, ...coeffs, 0, 0), 0);
  assert.deepEqual(read(coeffs), transformed);

  const length = Buffer.from([0, 2, 0, 0]); // 512
  const out = alloc(new Uint8Array(516));
  const written = alloc(new Uint8Array(4));
  assert.equal(sg.sg_trace_point(201, 0, ...alloc(Buffer.concat([length, one])), ...out, written[0]), 0);
  assert.deepEqual(read(out), Buffer.concat([length, transformed]));
  assert.equal(read(written).readUInt32LE(), 516);
});
