// The operation exports (RFC-0018): needs sanguine.wasm at the repository root, or its path in SANGUINE_WASM.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PROFILES, Sanguine } from "./sanguine.mjs";
import { frame, unframe } from "./trace.mjs";

const module = new WebAssembly.Module(readFileSync(process.env.SANGUINE_WASM ?? join(import.meta.dirname, "../../sanguine.wasm")));
const status = (code) => (e) => e.code === code;
const [REPLAY, AUDIT] = [1, 1];
const [ML_KEM_D, ML_KEM_Z] = [1, 2];
const KEM = { 0x0101: [800, 1632, 768], 0x0102: [1184, 2400, 1088], 0x0103: [1568, 3168, 1568] };
const zero = (b) => b.every((x) => x === 0);
const filled = (n) => Buffer.alloc(n, 0xee);

// Records of 16 bytes: purpose, length, offset.
function draws(host, h) {
  const out = Buffer.alloc(1024);
  return Array.from({ length: host.marrowLog(h, out) / 16 }, (_, i) => [out.readUInt32LE(16 * i), out.readUInt32LE(16 * i + 4), Number(out.readBigUInt64LE(16 * i + 8))]);
}

// Records of 32 bytes: tag, class and three values.
function rejections(host, h) {
  const out = Buffer.alloc(8192);
  return Array.from({ length: host.assayDrain(h, out) / 32 }, (_, i) => [out.readUInt32LE(32 * i), out.readUInt32LE(32 * i + 4), ...[8, 16, 24].map((at) => Number(out.readBigUInt64LE(32 * i + at)))]);
}

test("wasm.sizes: the 20 profiles have the sizes of the data model, and no other code has one", () => {
  const host = new Sanguine(module);
  const table = readFileSync(join(import.meta.dirname, "../../docs/spec/03-data-model.md"), "utf8").split("\n### Profile sizes\n")[1].split("\n## ")[0];
  const seen = [];
  for (const line of table.split("\n").filter((l) => l.startsWith("| ") && !l.startsWith("| Profile "))) {
    const [names, ...cells] = line.split("|").slice(1, -1).map((c) => c.trim());
    const [[publicKey], [secretKey], [ciphertext = 0], signature, [seed]] = cells.map((c) => (c.match(/[\d,]+/g) ?? []).map((n) => Number(n.replace(",", ""))));
    for (const name of names.split(", ")) {
      seen.push(name);
      assert.deepEqual(host.profileSizes(PROFILES[name]), { publicKey, secretKey, ciphertext, signatureMin: signature[0] ?? 0, signatureMax: signature.at(-1) ?? 0, seed }, name);
    }
  }
  assert.deepEqual(seen.sort(), Object.keys(PROFILES).sort());
  for (const code of [0x0104, 0, 0x10001]) assert.throws(() => host.profileSizes(code), status(-66));
});

test("wasm.entropy.live: key generation asks the import for its two seeds and uses them unchanged", () => {
  const seeds = [];
  let next = 0;
  const host = new Sanguine(module, (view) => {
    for (let i = 0; i < view.length; i++) view[i] = next++;
    seeds.push(Buffer.from(view));
  });
  const h = host.sessionNew();
  const [ek, dk] = [Buffer.alloc(1184), Buffer.alloc(2400)];
  host.keygen(h, 0x0102, ek, dk);
  assert.deepEqual(seeds.map((s) => s.length), [32, 32]);
  const out = Buffer.alloc(8 + 1184 + 2400);
  host.tracePoint(306, 0x0102, frame({ d: seeds[0], z: seeds[1] }), out);
  const record = unframe(["ek", "dk"], out);
  assert.ok(record.ek.equals(ek) && record.dk.equals(dk));
  assert.deepEqual(draws(host, h), []);
});

test("wasm.trace.wipe: no copy of a secret output stays in the memory of the module", () => {
  let memory;
  const host = new Sanguine(module, (view) => void (memory = Buffer.from(view.buffer.slice(0))));
  const z = Buffer.from("thirty-two bytes that end the dk");
  const out = Buffer.alloc(8 + 800 + 1632);
  host.tracePoint(306, 0x0101, frame({ d: Buffer.alloc(32, 5), z }), out);
  assert.ok(out.includes(z));
  host.keygen(host.sessionNew(), 0x0101, Buffer.alloc(800), Buffer.alloc(1632));
  assert.equal(memory.includes(z.subarray(16)), false);
});

test("wasm.marrow.replay: the script is used in its order, and a failure leaves zeros", () => {
  const host = new Sanguine(module, () => assert.fail("replay mode calls the import"));
  const h = host.sessionNew();
  const segments = { [ML_KEM_D]: Buffer.alloc(32, 1), [ML_KEM_Z]: Buffer.alloc(32, 2) };
  for (const [code, [pk, sk]] of Object.entries(KEM)) {
    const profile = Number(code);
    const run = (...purposes) => {
      host.marrowMode(h, REPLAY);
      for (const p of purposes) host.marrowFeed(h, p, segments[p]);
      const out = [filled(pk), filled(sk)];
      return [out, () => host.keygen(h, profile, ...out)];
    };
    const [[ek, dk], keygen] = run(ML_KEM_D, ML_KEM_Z);
    keygen();
    assert.ok(!zero(ek) && !zero(dk));
    assert.deepEqual(draws(host, h), [[1, 32, 0], [2, 32, 32]]);
    // Both segments are used up.
    assert.throws(() => host.keygen(h, profile, ek, dk), status(-16));
    for (const [purposes, code, log] of [[[ML_KEM_Z, ML_KEM_D], -17, []], [[ML_KEM_D], -16, [[1, 32, 0]]], [[], -16, []]]) {
      const [out, failing] = run(...purposes);
      assert.throws(failing, status(code));
      assert.ok(out.every(zero));
      assert.deepEqual(draws(host, h), log);
    }
    // A buffer that is too short stops the call before a draw. The script and the log stay.
    run(ML_KEM_D, ML_KEM_Z);
    const short = filled(sk - 1);
    assert.throws(() => host.keygen(h, profile, ek, short), status(-65));
    assert.ok(short.equals(filled(sk - 1)));
    host.keygen(h, profile, ek, dk);
    assert.throws(() => host.keygen(h, profile, ek, short), status(-65));
    assert.throws(() => host.keygen(h, 0x0401, ek, dk), status(-66));
    assert.throws(() => host.absorb(h, 0x0401, dk, ek, ek), status(-66));
    assert.deepEqual(draws(host, h), [[1, 32, 0], [2, 32, 32]]);
  }
});

test("wasm.marrow.replay: the log is that of the last operation, also of one that draws nothing", () => {
  const host = new Sanguine(module);
  const h = host.sessionNew();
  const [pk, sk, sig, m] = [Buffer.alloc(1312), Buffer.alloc(2560), Buffer.alloc(2420), Buffer.from("message")];
  const generate = () => {
    host.marrowMode(h, REPLAY);
    host.marrowFeed(h, 4, Buffer.alloc(32, 7));
    host.keygen(h, 0x0201, pk, sk);
    assert.deepEqual(draws(host, h), [[4, 32, 0]]);
  };
  generate();
  assert.equal(host.sealDeterministic(h, 0x0201, sk, m, m, sig), 2420);
  assert.deepEqual(draws(host, h), []);
  generate();
  assert.equal(host.verify(h, 0x0201, pk, m, m, sig), true);
  assert.deepEqual(draws(host, h), []);
  assert.equal(host.verify(h, 0x0201, pk, m, pk, sig), false);
  host.marrowFeed(h, 5, Buffer.alloc(32, 9));
  assert.equal(host.seal(h, 0x0201, sk, m, m, sig), 2420);
  assert.deepEqual(draws(host, h), [[5, 32, 0]]);
  assert.equal(host.verify(h, 0x0201, pk, m, m, sig), true);
  assert.throws(() => host.seal(h, 0x0201, sk, m, m, sig), (e) => e.code === -16 && e.required === 0);
  assert.ok(zero(sig));
  assert.throws(() => host.seal(h, 0x0201, sk, m, m, sig.subarray(1)), (e) => e.code === -65 && e.required === 2420);
});

test("wasm.assay.audit: the log holds a rejection in Audit mode and none in Strict mode", () => {
  const host = new Sanguine(module);
  const h = host.sessionNew();
  const [c, k] = [filled(768), filled(32)];
  const refused = () => assert.throws(() => host.transfuse(h, 0x0101, new Uint8Array(799), c, k), status(-1));
  host.assayMode(h, AUDIT);
  refused();
  assert.ok(zero(c) && zero(k));
  assert.deepEqual(rejections(host, h), [[1, 1, 799, 800, 0]]);
  assert.deepEqual(rejections(host, h), []);
  host.assayMode(h, 0);
  refused();
  assert.deepEqual(rejections(host, h), []);

  // Every export that imports a value keeps what it refused, in replay mode as well.
  host.marrowMode(h, REPLAY);
  host.assayMode(h, AUDIT);
  const empty = Buffer.alloc(0);
  refused();
  assert.throws(() => host.absorb(h, 0x0101, empty, c, k), status(-1));
  assert.throws(() => host.seal(h, 0x0201, empty, empty, empty, Buffer.alloc(2420)), status(-1));
  assert.throws(() => host.sealDeterministic(h, 0x0201, Buffer.alloc(2560), Buffer.alloc(256), empty, Buffer.alloc(2420)), status(-3));
  assert.throws(() => host.verify(h, 0x0201, Buffer.alloc(1312), empty, empty, empty), status(-1));
  assert.deepEqual(rejections(host, h), [[1, 1, 799, 800, 0], [2, 1, 0, 1632, 0], [2, 1, 0, 2560, 0], [8, 3, 256, 0, 0], [4, 1, 0, 2420, 2420]]);
});

test("wasm.kem.implicit_rejection: a changed ciphertext gives the secret of FIPS 203 Algorithm 18 and no rejection", () => {
  const host = new Sanguine(module);
  const h = host.sessionNew();
  host.assayMode(h, AUDIT);
  for (const [code, [pk, sk, ct]] of Object.entries(KEM)) {
    const profile = Number(code);
    const [ek, dk, c, shared, secret, expected] = [pk, sk, ct, 32, 32, 32].map((n) => Buffer.alloc(n));
    host.keygen(h, profile, ek, dk);
    host.transfuse(h, profile, ek, c, shared);
    host.absorb(h, profile, dk, c, secret);
    assert.ok(secret.equals(shared) && !zero(shared));
    c[ct >> 1] ^= 0x10;
    host.absorb(h, profile, dk, c, secret);
    host.hash(6, Buffer.concat([dk.subarray(-32), c]), expected);
    assert.ok(secret.equals(expected) && !secret.equals(shared));
  }
  assert.deepEqual(rejections(host, h), []);
});
