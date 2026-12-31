// wasm.session.* (RFC-0018): needs sanguine.wasm at the repository root, or its path in SANGUINE_WASM.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Sanguine } from "./sanguine.mjs";

const module = new WebAssembly.Module(readFileSync(process.env.SANGUINE_WASM ?? join(import.meta.dirname, "../../sanguine.wasm")));
const status = (code) => (e) => e.code === code;
const key = (byte) => new Uint8Array(16).fill(byte);
const NONE = new Uint8Array();
const [LIVE, REPLAY] = [0, 1];
const [LOSE, MARK_UNCERTAIN, EXHAUST, FAIL_NEXT_WRITE, SEEK] = [1, 2, 3, 4, 5];

test("wasm.session.lifecycle: a freed session is gone, and a new one does not bring its handle back", () => {
  const host = new Sanguine(module);
  const old = host.sessionNew();
  host.sessionFree(old);
  assert.throws(() => host.sessionFree(old), status(-64));
  const h = host.sessionNew();
  assert.notEqual(h, old);
  const calls = [
    (s) => host.marrowMode(s, REPLAY), (s) => host.marrowFeed(s, 1, key(1)), (s) => host.marrowLog(s, NONE), (s) => host.assayMode(s, 1),
    (s) => host.assayDrain(s, NONE), (s) => host.veinFault(s, NONE, FAIL_NEXT_WRITE), (s) => host.veinPeek(s, key(1)), (s) => host.sessionFree(s),
  ];
  for (const s of [old, 0n, h ^ (1n << 40n)]) for (const call of calls) assert.throws(() => call(s), status(-64));
  for (const call of calls) call(h);
});

test("wasm.session.lifecycle: a new session has no draws, no rejections and no counters", () => {
  const host = new Sanguine(module);
  const h = host.sessionNew();
  assert.equal(host.marrowLog(h, NONE), 0);
  assert.equal(host.assayDrain(h, NONE), 0);
  assert.equal(host.veinPeek(h, key(1)), undefined);
  assert.throws(() => host.marrowFeed(h, 1, key(1)), status(-67));
});

test("wasm.session.isolation: neither session sees the mode or the script of the other", () => {
  const host = new Sanguine(module);
  const [a, b] = [host.sessionNew(), host.sessionNew()];
  host.marrowMode(a, REPLAY);
  assert.throws(() => host.marrowFeed(b, 1, key(1)), status(-67));
  for (let i = 0; i < 64; i++) host.marrowFeed(a, 1, key(1));
  host.marrowMode(b, REPLAY);
  for (let i = 0; i < 64; i++) host.marrowFeed(b, 2, key(2));
  assert.throws(() => host.marrowFeed(b, 2, key(2)), status(-67));
  host.sessionFree(a);
  host.marrowMode(b, REPLAY);
  host.marrowFeed(b, 2, key(2));
  assert.equal(host.veinFault(b, key(1), LOSE), true);
});

test("wasm.session.limits: an argument past a limit is refused and changes nothing", () => {
  const host = new Sanguine(module);
  const h = host.sessionNew();
  host.marrowMode(h, REPLAY);
  for (let i = 0; i < 64; i++) host.marrowFeed(h, 11, key(i));
  assert.throws(() => host.marrowFeed(h, 11, key(0)), status(-67));
  // The mode starts a new script. 96 bytes are left after the first segment, and they still are after the refusals.
  host.marrowMode(h, REPLAY);
  host.marrowFeed(h, 10, new Uint8Array(4000));
  assert.throws(() => host.marrowFeed(h, 10, new Uint8Array(97)), status(-67));
  assert.throws(() => host.marrowFeed(h, 10, new Uint8Array(1 << 20)), status(-67));
  host.marrowFeed(h, 10, new Uint8Array(96));
  assert.throws(() => host.marrowFeed(h, 10, new Uint8Array(1)), status(-67));

  for (let i = 0; i < 4096; i++) assert.equal(host.veinFault(h, NONE, FAIL_NEXT_WRITE), true);
  assert.throws(() => host.veinFault(h, NONE, FAIL_NEXT_WRITE), status(-67));
  assert.throws(() => host.veinFault(h, key(1), SEEK, 1n), status(-67));
  assert.equal(host.veinPeek(h, key(1)), undefined);
  const other = host.sessionNew();
  assert.equal(host.veinFault(other, NONE, FAIL_NEXT_WRITE), true);
});

test("wasm.session.arguments: an unknown number or a key of another length is refused", () => {
  const host = new Sanguine(module);
  const h = host.sessionNew();
  const refused = [
    () => host.marrowMode(h, 2), () => host.assayMode(h, 2),
    ...[0, 6, 0xffffffff].map((kind) => () => host.veinFault(h, key(1), kind)),
    ...[15, 17, 0].map((n) => () => host.veinFault(h, new Uint8Array(n), LOSE)),
    ...[15, 17, 0].map((n) => () => host.veinPeek(h, new Uint8Array(n))),
    () => host.veinFault(h, key(1), FAIL_NEXT_WRITE), () => host.veinFault(h, key(1), EXHAUST, 1n),
  ];
  for (const call of refused) assert.throws(call, status(-67));
  host.marrowMode(h, REPLAY);
  for (const purpose of [0, 12]) assert.throws(() => host.marrowFeed(h, purpose, key(1)), status(-67));
  // A key without a record is no error, and a seek does not make one.
  assert.equal(host.veinFault(h, key(1), MARK_UNCERTAIN), true);
  assert.equal(host.veinFault(h, key(1), SEEK, 3n), false);
  assert.equal(host.veinPeek(h, key(1)), undefined);
});

test("wasm.session.lifecycle: a script is wiped with its session and with a change of the mode", () => {
  let memory;
  const host = new Sanguine(module, (view) => void (memory = Buffer.from(view.buffer.slice(0))));
  const marker = Buffer.from("a seed that no other part of the memory holds");
  // A key generation in another session calls the import, which sees the memory.
  const other = host.sessionNew();
  const remains = () => {
    host.keygen(other, 0x0101, new Uint8Array(800), new Uint8Array(1632));
    return memory.includes(marker.subarray(16));
  };
  const end = [(h) => host.sessionFree(h), (h) => host.marrowMode(h, REPLAY), (h) => host.marrowMode(h, LIVE)];
  for (const wipe of end) {
    const h = host.sessionNew();
    host.marrowMode(h, REPLAY);
    host.marrowFeed(h, 1, marker);
    assert.equal(remains(), true);
    wipe(h);
    assert.equal(remains(), false);
  }
});

test("wasm.session.lifecycle: a call from the import on its own session is refused, and the outer call goes on", () => {
  const inner = [];
  const instance = new WebAssembly.Instance(module, {
    env: {
      sg_host_entropy() {
        inner.push(sg.sg_marrow_mode(h, REPLAY), sg.sg_session_free(h), sg.sg_marrow_mode(other, REPLAY));
        return 0;
      },
    },
  });
  const sg = instance.exports;
  sg.__wasm_call_ctors?.();
  const [h, other] = [sg.sg_session_new(), sg.sg_session_new()];
  const [pk, sk] = [sg.blood_alloc(800, 16), sg.blood_alloc(1632, 16)];
  assert.equal(sg.sg_keygen(h, 0x0101, pk, 800, sk, 1632), 0);
  assert.deepEqual(inner, [-64, -64, 0, -64, -64, 0]);
  assert.equal(sg.sg_marrow_mode(h, REPLAY), 0);
  assert.equal(sg.sg_session_free(h), 0);
});
