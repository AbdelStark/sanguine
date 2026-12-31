// The SHRINCS exports and the counters of a session (RFC-0018): needs sanguine.wasm at the repository root, or its path in
// SANGUINE_WASM.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PROFILES, Sanguine } from "./sanguine.mjs";

const module = new WebAssembly.Module(readFileSync(process.env.SANGUINE_WASM ?? join(import.meta.dirname, "../../sanguine.wasm")));
const status = (code) => (e) => e.code === code;
const { SHRINCS, ShrincsPlusRef } = PROFILES;
const SIGNATURE = { [SHRINCS]: 5777, [ShrincsPlusRef]: 5025 };
const [UNBALANCED, BALANCED] = [0, 1];
const [STATEFUL, MISSING, UNCERTAIN, EXHAUSTED] = [0, 1, 2, 3];
const [LOSE, MARK_UNCERTAIN, EXHAUST, FAIL_NEXT_WRITE, SEEK] = [1, 2, 3, 4, 5];
const [REPLAY, AUDIT] = [1, 1];
const [SHRINCS_SEED, SHRINCS_OPT_RAND] = [10, 11];
const NONE = new Uint8Array();
const message = Buffer.from("message");
const filled = (n) => Buffer.alloc(n, 0xee);

function newKey(host, h, shape, depth, profile = SHRINCS) {
  const [publicKey, secretKey, key] = [filled(48), filled(82), filled(16)];
  host.keygenVein(h, profile, shape, depth, publicKey, secretKey, key);
  assert.ok(publicKey.subarray(32).equals(key) && secretKey.subarray(66).equals(key));
  return { profile, publicKey, secretKey, key };
}

// Signs, checks the signature, and gives the path and the counter.
function sign(host, h, { profile, key, publicKey }) {
  const signature = filled(SIGNATURE[profile]);
  const { written, path, counter } = host.sealVein(h, profile, key, NONE, message, signature);
  assert.equal(host.verify(h, profile, publicKey, NONE, message, signature.subarray(0, written)), true);
  assert.equal(written === signature.length, path !== STATEFUL);
  if (path !== STATEFUL) assert.equal(counter, 0n);
  return [path, Number(counter)];
}

test("wasm.vein.journal: the counters go up over the calls of a session until none is left", () => {
  const host = new Sanguine(module);
  for (const profile of [SHRINCS, ShrincsPlusRef]) {
    const h = host.sessionNew();
    const k = newKey(host, h, BALANCED, 2, profile);
    assert.equal(host.veinPeek(h, k.key), 0n);
    const next = [];
    const paths = [0, 1, 2, 3, 4].map(() => {
      const answer = sign(host, h, k);
      next.push(host.veinPeek(h, k.key));
      return answer;
    });
    assert.deepEqual(paths, [[STATEFUL, 0], [STATEFUL, 1], [STATEFUL, 2], [STATEFUL, 3], [EXHAUSTED, 0]]);
    assert.deepEqual(next, [1n, 2n, 3n, undefined, undefined]);
  }
});

test("wasm.vein.faults: each kind leads to its path", () => {
  const host = new Sanguine(module);
  const h = host.sessionNew();
  for (const [kind, path] of [[LOSE, MISSING], [MARK_UNCERTAIN, UNCERTAIN], [EXHAUST, EXHAUSTED]]) {
    const k = newKey(host, h, BALANCED, 2);
    assert.equal(host.veinFault(h, k.key, kind), true);
    assert.equal(host.veinPeek(h, k.key), undefined);
    assert.deepEqual(sign(host, h, k), [path, 0]);
  }
  const failing = newKey(host, h, BALANCED, 2);
  host.veinFault(h, NONE, FAIL_NEXT_WRITE);
  assert.deepEqual([sign(host, h, failing), sign(host, h, failing)], [[UNCERTAIN, 0], [UNCERTAIN, 0]]);

  const moved = newKey(host, h, UNBALANCED, 5);
  assert.equal(host.veinFault(h, moved.key, SEEK, 3n), true);
  assert.equal(host.veinFault(h, moved.key, SEEK, 2n), false);
  assert.equal(host.veinPeek(h, moved.key), 3n);
  assert.deepEqual(sign(host, h, moved), [STATEFUL, 3]);
  assert.equal(host.veinFault(h, moved.key, SEEK, 6n), true);
  assert.equal(host.veinPeek(h, moved.key), undefined);

  // A key whose enrolment fails exists all the same (EN-2).
  host.veinFault(h, NONE, FAIL_NEXT_WRITE);
  assert.deepEqual(sign(host, h, newKey(host, h, BALANCED, 1)), [MISSING, 0]);
});

test("wasm.vein.no_reuse: no counter of a key serves twice, whatever happens between the calls", () => {
  const host = new Sanguine(module);
  for (let seed = 1; seed <= 3; seed++) {
    let state = seed;
    const random = (n) => (state = (Math.imul(state, 1103515245) + 12345) >>> 0) % 65536 % n;
    const h = host.sessionNew();
    host.marrowMode(h, REPLAY);
    const seeds = [1, 2, 3].map((i) => Buffer.alloc(48, 16 * seed + i));
    const generate = (i) => {
      host.marrowFeed(h, SHRINCS_SEED, seeds[i]);
      return newKey(host, h, i % 2, [6, 3, 9][i]);
    };
    const keys = [0, 1, 2].map(generate);
    const used = new Set();
    let stateful = 0;
    for (let step = 0; step < 60; step++) {
      const i = random(3);
      const k = keys[i];
      const event = random(20);
      if (event === 0) host.veinFault(h, NONE, FAIL_NEXT_WRITE);
      else if (event === 1 && step > 30) host.veinFault(h, k.key, 1 + random(3));
      else if (event <= 3) host.veinFault(h, k.key, SEEK, BigInt(random(8)));
      // The same seed again: the store knows the key, so its counter does not start again.
      else if (event === 4) generate(i);
      else {
        const next = host.veinPeek(h, k.key);
        if (next === undefined && random(4) > 0) continue;
        // The draw of the stateless path. Where it is not used, the mode takes it away.
        host.marrowMode(h, REPLAY);
        host.marrowFeed(h, SHRINCS_OPT_RAND, Buffer.alloc(16, step));
        const [path, counter] = sign(host, h, k);
        host.marrowMode(h, REPLAY);
        if (path !== STATEFUL) continue;
        assert.equal(BigInt(counter), next);
        const pair = `${k.key.toString("hex")} ${counter}`;
        assert.ok(!used.has(pair), pair);
        used.add(pair);
        stateful++;
      }
    }
    assert.ok(stateful >= 5, `${stateful} stateful signatures`);
  }
});

test("wasm.vein.no_reuse: two profiles on one seed share the counter", () => {
  const host = new Sanguine(module);
  const h = host.sessionNew();
  host.marrowMode(h, REPLAY);
  const [a, b] = [SHRINCS, ShrincsPlusRef].map((profile) => {
    host.marrowFeed(h, SHRINCS_SEED, Buffer.alloc(48, 7));
    return newKey(host, h, BALANCED, 2, profile);
  });
  assert.ok(a.key.equals(b.key) && !a.publicKey.equals(b.publicKey));
  assert.deepEqual([a, b, a, b].map((k) => sign(host, h, k)), [0, 1, 2, 3].map((n) => [STATEFUL, n]));
});

test("wasm.vein.short_buffer: a misused call writes nothing and uses no counter", () => {
  const host = new Sanguine(module);
  const h = host.sessionNew();
  const k = newKey(host, h, BALANCED, 2);
  const [short, whole] = [filled(5776), filled(5777)];
  assert.throws(() => host.sealVein(h, SHRINCS, k.key, NONE, message, short), (e) => e.code === -65 && e.required === 5777);
  assert.throws(() => host.sealVein(h, ShrincsPlusRef, k.key, NONE, message, whole), status(-67));
  assert.throws(() => host.sealVein(h, SHRINCS, k.key.subarray(1), NONE, message, whole), status(-67));
  assert.throws(() => host.sealVein(h, PROFILES["ML-DSA-44"], k.key, NONE, message, whole), status(-66));
  assert.throws(() => host.sealVein(0n, SHRINCS, k.key, NONE, message, whole), status(-64));
  assert.ok(short.equals(filled(5776)) && whole.equals(filled(5777)));
  // A context that the facade refuses clears the output. It comes before the reservation too.
  assert.throws(() => host.sealVein(h, SHRINCS, k.key, new Uint8Array(256), message, whole), status(-3));
  assert.ok(whole.equals(Buffer.alloc(5777)));
  assert.equal(host.veinPeek(h, k.key), 0n);
});

test("wasm.vein.keygen: a refused call leaves the session as it was", () => {
  const host = new Sanguine(module);
  const h = host.sessionNew();
  host.marrowMode(h, REPLAY);
  host.assayMode(h, AUDIT);
  const call = (profile, shape, depth, sizes = [48, 82, 16]) => {
    const out = sizes.map(filled);
    return [() => host.keygenVein(h, profile, shape, depth, ...out), out];
  };
  for (const [code, ...args] of [
    [-66, PROFILES["SLH-DSA-SHA2-128s"], 0, 1], [-66, 0, 0, 1], [-67, SHRINCS, 2, 1], [-67, SHRINCS, 0, 256], [-67, SHRINCS, 1, 0xffffffff],
    [-65, SHRINCS, 0, 1, [47, 82, 16]], [-65, SHRINCS, 0, 1, [48, 81, 16]], [-65, SHRINCS, 0, 1, [48, 82, 15]],
  ]) {
    const [run, out] = call(...args);
    assert.throws(run, status(code));
    for (const b of out) assert.ok(b.equals(filled(b.length)));
  }
  // The constructors refuse a depth, and an empty script fails the draw. Both clear the outputs.
  for (const [code, shape, depth] of [[-4, UNBALANCED, 0], [-4, BALANCED, 21], [-16, BALANCED, 2]]) {
    const [run, out] = call(SHRINCS, shape, depth);
    assert.throws(run, status(code));
    for (const b of out) assert.ok(b.equals(Buffer.alloc(b.length)));
  }
  const log = Buffer.alloc(96);
  assert.equal(host.assayDrain(h, log), 64);
  assert.deepEqual([0, 8, 16, 32, 40, 48].map((at) => log.readUInt32LE(at)), [10, 0, 0, 10, 1, 21]);
});

test("wasm.session.limits: a session holds 16 keys, and one that it holds already does not count again", () => {
  const host = new Sanguine(module);
  const h = host.sessionNew();
  host.marrowMode(h, REPLAY);
  const generate = (i) => {
    host.marrowFeed(h, SHRINCS_SEED, Buffer.alloc(48, i));
    return newKey(host, h, BALANCED, 1);
  };
  const keys = Array.from({ length: 16 }, (_, i) => generate(i + 1));
  assert.throws(() => generate(17), status(-67));
  // The store does not know the refused key. Another session tells its name.
  const other = host.sessionNew();
  host.marrowMode(other, REPLAY);
  host.marrowFeed(other, SHRINCS_SEED, Buffer.alloc(48, 17));
  assert.equal(host.veinPeek(h, newKey(host, other, BALANCED, 1).key), undefined);
  // The refused call left its segment in the script, which starts again here.
  host.marrowMode(h, REPLAY);
  assert.deepEqual(sign(host, h, keys[0]), [STATEFUL, 0]);
  assert.ok(generate(1).secretKey.equals(keys[0].secretKey));
  assert.deepEqual([sign(host, h, keys[0]), sign(host, h, keys[15])], [[STATEFUL, 1], [STATEFUL, 0]]);
  assert.throws(() => generate(17), status(-67));

  // The journal: an operation that would add to a full one is refused before it draws or signs.
  const full = host.sessionNew();
  const k = newKey(host, full, BALANCED, 1);
  for (let i = 1; i < 4096; i++) host.veinFault(full, NONE, FAIL_NEXT_WRITE);
  assert.throws(() => host.sealVein(full, SHRINCS, k.key, NONE, message, filled(5777)), status(-67));
  assert.throws(() => newKey(host, full, BALANCED, 1), status(-67));
});

test("wasm.session.isolation: a key belongs to the session that made it", () => {
  const host = new Sanguine(module);
  const [a, b] = [host.sessionNew(), host.sessionNew()];
  const k = newKey(host, a, BALANCED, 1);
  assert.throws(() => host.sealVein(b, SHRINCS, k.key, NONE, message, filled(5777)), status(-67));
  assert.equal(host.veinPeek(b, k.key), undefined);
  host.veinFault(b, k.key, EXHAUST);
  assert.deepEqual(sign(host, a, k), [STATEFUL, 0]);
});

test("wasm.session.lifecycle: the keys of a session are wiped with it", () => {
  let memory;
  const host = new Sanguine(module, (view) => void (memory = Buffer.from(view.buffer.slice(0))));
  const seed = Buffer.from("a seed whose parts no other place in the memory holds".slice(0, 48));
  const other = host.sessionNew();
  const remains = () => {
    host.keygen(other, 0x0101, new Uint8Array(800), new Uint8Array(1632));
    return memory.includes(seed.subarray(16, 32));
  };
  const h = host.sessionNew();
  host.marrowMode(h, REPLAY);
  host.marrowFeed(h, SHRINCS_SEED, seed);
  const k = newKey(host, h, BALANCED, 1);
  sign(host, h, k);
  assert.equal(remains(), true);
  // The same name with another `sk_prf` is another key. It takes the place of the first one, which is wiped.
  const second = Buffer.concat([seed.subarray(0, 16), Buffer.alloc(16, 1), seed.subarray(32)]);
  host.marrowFeed(h, SHRINCS_SEED, second);
  assert.ok(newKey(host, h, BALANCED, 1).key.equals(k.key));
  assert.equal(remains(), false);
  host.marrowFeed(h, SHRINCS_SEED, seed);
  newKey(host, h, BALANCED, 1);
  assert.equal(remains(), true);
  host.sessionFree(h);
  assert.equal(remains(), false);
});
