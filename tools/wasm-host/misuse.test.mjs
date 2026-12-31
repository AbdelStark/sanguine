// Tests of WA-2 to WA-4 (RFC-0018): each misuse has its status and changes nothing, and only a pointer can trap. They
// need sanguine.wasm at the repository root, or its path in SANGUINE_WASM. All calls but one go through the wrapper.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { CODES, POINTS } from "./check.mjs";
import { PROFILES, Sanguine, StatusError } from "./sanguine.mjs";
import { CATALOGUE, frame, membersOf, needsProfile, parseRecord, u64 } from "./trace.mjs";

const root = resolve(import.meta.dirname, "../..");
const module = new WebAssembly.Module(readFileSync(resolve(process.env.SANGUINE_WASM ?? join(root, "sanguine.wasm"))));
const { "ML-KEM-512": KEM, "ML-DSA-44": DSA, SHRINCS } = PROFILES;
const NONE = new Uint8Array();
const filled = (n, byte = 7) => new Uint8Array(n).fill(byte);
const counting = (view) => view.forEach((_, i) => (view[i] = i));

/** The status of a call, and the error if there is one. Everything but a status leaves the test. */
function outcome(call) {
  try {
    call();
    return { code: 0 };
  } catch (e) {
    if (!(e instanceof StatusError)) throw e;
    return e;
  }
}

/** Coefficients in the encoding of `sg_ntt`: 2 bytes modulo 3329 and 4 bytes modulo 8380417. */
function polynomial(ring, values) {
  const b = Buffer.alloc(ring === 1 ? 512 : 1024);
  for (let i = 0; i < 256; i++) ring === 1 ? b.writeUInt16LE(values(i), 2 * i) : b.writeUInt32LE(values(i), 4 * i);
  return b;
}
// The smallest value outside the range, the largest of the type, and for the signed type the word of -1.
const OUTSIDE_RING = { 1: [3329, 0xffff], 2: [8380417, 0x7fffffff, 0xffffffff] };

test("wasm.abi.misuse: each misuse gives its status and changes no buffer and no session", () => {
  const host = new Sanguine(module, counting);
  const h = host.sessionNew();
  const freed = host.sessionNew();
  host.sessionFree(freed);
  // The session has a key of each kind, a pending script, a draw log and a kept rejection.
  const [vpk, vsk, key] = [filled(48), filled(82), filled(16)];
  host.keygenVein(h, SHRINCS, 0, 1, vpk, vsk, key);
  host.assayMode(h, 1);
  host.marrowMode(h, 1);
  const seeds = [filled(32, 1), filled(32, 2)];
  const feed = () => [1, 2].forEach((purpose, i) => host.marrowFeed(h, purpose, seeds[i]));
  assert.equal(outcome(() => host.transfuse(h, KEM, NONE, filled(768), filled(32))).code, -1);
  feed();
  const [ek, dk] = [filled(800), filled(1632)];
  host.keygen(h, KEM, ek, dk);
  feed();
  const [dpk, dsk] = [filled(1312), filled(2560)];
  const live = host.sessionNew();
  host.keygen(live, DSA, dpk, dsk);

  // Calls `use` with new output buffers of these sizes.
  const refuse = (code, use, sizes = [], required) => {
    const outs = sizes.map((n) => filled(n));
    const e = outcome(() => use(...outs));
    assert.deepEqual([e.code, e.required], [code, code === -65 ? required : e.required], `${use}`);
    outs.forEach((out, i) => assert.deepEqual(out, filled(sizes[i]), `${use}`));
  };
  const state = () => {
    const log = filled(64);
    return [host.marrowLog(h, log), log, host.veinPeek(h, key)];
  };
  const before = state();

  for (const bad of [0n, freed, 0x123456789abcdef0n, 2n ** 64n - 1n]) {
    refuse(-64, () => host.sessionFree(bad));
    refuse(-64, () => host.marrowMode(bad, 0));
    refuse(-64, () => host.marrowFeed(bad, 1, seeds[0]));
    refuse(-64, (out) => host.marrowLog(bad, out), [32]);
    refuse(-64, () => host.assayMode(bad, 0));
    refuse(-64, (out) => host.assayDrain(bad, out), [32]);
    refuse(-64, () => host.veinFault(bad, key, 1));
    refuse(-64, () => host.veinPeek(bad, key));
    refuse(-64, (a, b) => host.keygen(bad, KEM, a, b), [800, 1632]);
    refuse(-64, (a, b) => host.transfuse(bad, KEM, ek, a, b), [768, 32]);
    refuse(-64, (a) => host.absorb(bad, KEM, dk, filled(768), a), [32]);
    refuse(-64, (a) => host.seal(bad, DSA, dsk, NONE, NONE, a), [2420]);
    refuse(-64, (a) => host.sealDeterministic(bad, DSA, dsk, NONE, NONE, a), [2420]);
    refuse(-64, (a, b, c) => host.keygenVein(bad, SHRINCS, 0, 1, a, b, c), [48, 82, 16]);
    refuse(-64, (a) => host.sealVein(bad, SHRINCS, key, NONE, NONE, a), [5777]);
    refuse(-64, () => host.verify(bad, DSA, dpk, NONE, NONE, filled(2420)));
  }

  const small = Buffer.concat([Buffer.of(64, 0, 0, 0), Buffer.alloc(64), Buffer.of(32, 0, 0, 0), Buffer.alloc(32)]);
  refuse(-65, (out) => host.tracePoint(101, 0, small, out), [35], 36);
  refuse(-65, (out) => host.marrowLog(h, out), [31], 32); // two draws of 16 bytes each
  refuse(-65, (out) => host.assayDrain(h, out), [31], 32);
  refuse(-65, (a, b) => host.keygen(h, KEM, a, b), [799, 1632]);
  refuse(-65, (a, b) => host.keygen(h, KEM, a, b), [800, 1631]);
  refuse(-65, (a, b) => host.transfuse(h, KEM, ek, a, b), [767, 32]);
  refuse(-65, (a, b) => host.transfuse(h, KEM, ek, a, b), [768, 31]);
  refuse(-65, (a) => host.absorb(h, KEM, dk, filled(768), a), [31]);
  refuse(-65, (a) => host.seal(h, DSA, dsk, NONE, NONE, a), [2419], 2420);
  refuse(-65, (a) => host.sealDeterministic(h, DSA, dsk, NONE, NONE, a), [2419], 2420);
  for (const short of [0, 1, 2]) refuse(-65, (a, b, c) => host.keygenVein(h, SHRINCS, 0, 1, a, b, c), [48, 82, 16].map((n, i) => n - (i === short)));
  refuse(-65, (a) => host.sealVein(h, SHRINCS, key, NONE, NONE, a), [5776], 5777);
  for (const [alg, n] of [[1, 32], [2, 64], [3, 32], [4, 64]]) refuse(-65, (out) => host.hash(alg, NONE, out), [n - 1]);

  const kem = (profile) => {
    refuse(-66, (a, b) => host.transfuse(h, profile, ek, a, b), [1568, 32]);
    refuse(-66, (a) => host.absorb(h, profile, dk, filled(768), a), [32]);
  };
  const signature = (profile) => {
    refuse(-66, (a) => host.seal(h, profile, dsk, NONE, NONE, a), [5777]);
    refuse(-66, (a) => host.sealDeterministic(h, profile, dsk, NONE, NONE, a), [5777]);
  };
  const vein = (profile) => {
    refuse(-66, (a, b, c) => host.keygenVein(h, profile, 0, 1, a, b, c), [48, 82, 16]);
    refuse(-66, (a) => host.sealVein(h, profile, key, NONE, NONE, a), [5777]);
  };
  const fips = (profile) => refuse(-66, (a, b) => host.keygen(h, profile, a, b), [2592, 4896]);
  const verify = (profile) => refuse(-66, () => host.verify(h, profile, dpk, NONE, NONE, filled(2420)));
  // 0x10001 is a test-only record, which only the ids 501 to 511 of `sg_trace_point` know.
  for (const profile of [0, 0x0104, 0xffff, 0x10001]) {
    for (const group of [kem, signature, vein, fips, verify]) group(profile);
    assert.throws(() => host.profileSizes(profile), (e) => e.code === -66);
    refuse(-66, (out) => host.tracePoint(306, profile, NONE, out), [64]);
  }
  refuse(-66, (out) => host.tracePoint(301, 0x10001, frame({ b: filled(34) }), out), [516]);
  refuse(-66, (out) => host.tracePoint(101, KEM, small, out), [36]);
  for (const group of [kem, vein]) group(DSA);
  for (const group of [signature, vein, verify]) group(KEM);
  for (const group of [kem, signature, fips]) group(SHRINCS);

  for (const mode of [2, 0xffffffff]) {
    refuse(-67, () => host.marrowMode(h, mode));
    refuse(-67, () => host.assayMode(h, mode));
  }
  for (const purpose of [0, 12]) refuse(-67, () => host.marrowFeed(h, purpose, seeds[0]));
  refuse(-67, () => host.marrowFeed(live, 1, seeds[0]));
  for (const kind of [0, 6]) refuse(-67, () => host.veinFault(h, key, kind));
  for (const id of [key.subarray(1), filled(17), NONE]) {
    refuse(-67, () => host.veinFault(h, id, 3));
    refuse(-67, () => host.veinPeek(h, id));
    refuse(-67, (a) => host.sealVein(h, SHRINCS, id, NONE, NONE, a), [5777]);
  }
  refuse(-67, (a) => host.sealVein(h, SHRINCS, filled(16), NONE, NONE, a), [5777]);
  refuse(-67, (a) => host.sealVein(h, PROFILES.ShrincsPlusRef, key, NONE, NONE, a), [5777]);
  for (const [shape, depth] of [[2, 1], [0, 256]]) refuse(-67, (a, b, c) => host.keygenVein(h, SHRINCS, shape, depth, a, b, c), [48, 82, 16]);
  for (const alg of [0, 7]) refuse(-67, (out) => host.hash(alg, NONE, out), [64]);
  for (const [ring, op] of [[0, 1], [3, 1], [1, 0], [1, 4], [2, 3]]) refuse(-67, (c) => host.ntt(ring, op, c, NONE), [ring === 1 ? 512 : 1024]);
  for (const id of [0, 100, 105, 206, 0xffffffff]) refuse(-67, (out) => host.tracePoint(id, 0, NONE, out), [64]);
  for (const [ring, id] of [[1, 201], [2, 204]])
    for (const value of OUTSIDE_RING[ring])
      for (const values of [(i) => (i === 255 ? value : 0), () => value]) {
        const c = polynomial(ring, values);
        const copy = Buffer.from(c);
        refuse(-67, () => host.ntt(ring, 1, c));
        assert.deepEqual(c, copy);
        refuse(-67, (out) => host.tracePoint(id, 0, frame({ f: c }), out), [c.length + 4]);
      }

  assert.deepEqual(state(), before);
  assert.equal(host.assayDrain(h, filled(32)), 32);
  // The script is still pending: it gives the same key pair as at the start.
  const [again, secret] = [filled(800), filled(1632)];
  host.keygen(h, KEM, again, secret);
  assert.deepEqual([again, secret], [ek, dk]);
});

test("wasm.abi.check_order: the handle comes before the profile, the profile before the values, the buffer last", () => {
  const host = new Sanguine(module, counting);
  const h = host.sessionNew();
  const code = (...args) => outcome(() => host.keygen(...args, filled(1), filled(1))).code;
  assert.deepEqual([code(0n, 0xffff), code(h, 0xffff), code(h, KEM)], [-64, -66, -65]);
  const vein = (...args) => outcome(() => host.keygenVein(...args, filled(1), filled(1), filled(1))).code;
  assert.deepEqual([vein(0n, 0xffff, 2, 1), vein(h, 0xffff, 2, 1), vein(h, SHRINCS, 2, 1), vein(h, SHRINCS, 1, 1)], [-64, -66, -67, -65]);
  // A constructor of the facade sees its input after all of these checks.
  const seal = (profile, size) => outcome(() => host.seal(h, profile, NONE, NONE, NONE, filled(size))).code;
  assert.deepEqual([seal(0xffff, 1), seal(DSA, 1), seal(DSA, 2420)], [-66, -65, -1]);
});

test("wasm.abi.pointer_trap: overlapping buffers trap in a raw call, and the wrapper cannot make them", () => {
  // An instance after a trap is never called again (H-4), so each raw call has its own.
  const raw = (use) => {
    const { exports } = new WebAssembly.Instance(module, { env: { sg_host_entropy: () => 1 } });
    exports.__wasm_call_ctors();
    const pointer = exports.blood_alloc(64, 16);
    return use(exports, pointer);
  };
  assert.equal(raw((sg, p) => sg.sg_hash(1, p, 32, p + 32, 32)), 0);
  for (const use of [
    (sg, p) => sg.sg_hash(1, p, 32, p + 31, 32),
    (sg, p) => sg.sg_hash(1, p, 32, p, 32),
    (sg) => sg.sg_hash(1, 0, 4, sg.blood_alloc(32, 16), 32),
  ]) assert.throws(() => raw(use), WebAssembly.RuntimeError);

  const host = new Sanguine(module, counting);
  const bytes = filled(33);
  const digest = createHash("sha256").update(bytes.subarray(0, 32)).digest();
  host.hash(1, bytes.subarray(0, 32), bytes.subarray(1));
  assert.deepEqual(Buffer.from(bytes.subarray(1)), digest);
  host.hash(1, NONE, bytes.subarray(1));
  assert.deepEqual(Buffer.from(bytes.subarray(1)), createHash("sha256").digest());
});

test("wasm.entropy.failure: an import that returns 7 gives -18, zero outputs and an unchanged store", () => {
  // The wrapper turns an exception into 1. Here the import itself gives the value.
  let fail = false;
  const { Instance } = WebAssembly;
  let host;
  try {
    WebAssembly.Instance = function (m, { env }) {
      return new Instance(m, { env: { sg_host_entropy: (...args) => (fail ? 7 : env.sg_host_entropy(...args)) } });
    };
    host = new Sanguine(module, counting);
  } finally {
    WebAssembly.Instance = Instance;
  }
  const h = host.sessionNew();
  const [pk, sk, key] = [filled(48), filled(82), filled(16)];
  host.keygenVein(h, SHRINCS, 0, 2, pk, sk, key);
  const [ek, dsk] = [filled(800), filled(2560)];
  host.keygen(h, KEM, ek, filled(1632));
  host.keygen(h, DSA, filled(1312), dsk);
  // Without a record the signature is stateless, and draws.
  const other = [filled(48), filled(82), filled(16)];
  host.keygenVein(h, SHRINCS, 0, 1, ...other);
  host.veinFault(h, other[2], 1);

  for (const [use, sizes] of [
    [(a, b) => host.keygen(h, KEM, a, b), [800, 1632]],
    [(a, b) => host.transfuse(h, KEM, ek, a, b), [768, 32]],
    [(a) => host.seal(h, DSA, dsk, NONE, NONE, a), [2420]],
    [(a, b, c) => host.keygenVein(h, SHRINCS, 0, 3, a, b, c), [48, 82, 16]],
    [(a) => host.sealVein(h, SHRINCS, other[2], NONE, NONE, a), [5777]],
  ]) {
    const outs = sizes.map((n) => filled(n));
    fail = true;
    assert.equal(outcome(() => use(...outs)).code, -18, `${use}`);
    for (const out of outs) assert.ok(out.every((byte) => byte === 0), `${use}`);
    assert.deepEqual([host.veinPeek(h, key), host.veinPeek(h, other[2])], [0n, undefined]);
    fail = false;
    use(...outs);
    for (const out of outs) assert.ok(out.some((byte) => byte !== 0), `${use}`);
  }
});

// The fuzz test. Its seed and its counts are constants, and no plan of the workflow changes them (RFC-0021).
const SEED = "sanguine wasm.abi.no_trap_fuzz 1";
const CASES = 200; // for each export
const VALUES = 8; // for each checked field, of each of the two kinds

const pool = createHash("shake256", { outputLength: 1 << 25 }).update(SEED).digest();
let used = 0;
function random(n) {
  if (used + n > pool.length) throw new Error("the pool is too small");
  return new Uint8Array(pool.subarray(used, (used += n)));
}
const word = () => Buffer.from(random(4)).readUInt32LE();
const long = () => Buffer.from(random(8)).readBigUInt64LE();
const below = (n) => word() % n;
const pick = (list) => list[below(list.length)];
/** A value of a selector with the values up to `last`, one beside them, or any word. */
const selector = (last) => (below(8) ? below(last + 2) : word());
/** Bytes of the right number, most of the time. */
const about = (n) => random(pick([n, n, n, n, 0, Math.max(n - 1, 0), n + 1, below(2 * n + 64)]));

const REJECTED = [-1, -2, -3, -4];
const ENTROPY = [-16, -17, -18];
const FAULT = [-32, -33];

// The parameters of the records that the golden cases below use: the first test-only record, ML-DSA-44 and SHRINCS.
const [W, HP, A, K, L] = [16n, 3n, 4n, 4n, 4n];
const LEVEL = (v) => 255n - BigInt(v.height);
// For each integer field of a trace point the smallest value outside its range, given the other fields.
const OUTSIDE = {
  "hash.shake.squeeze": { bits: () => 129n, total: () => 2n ** 32n - 4n, first: (v) => BigInt(v.total) + 1n },
  "mlkem.sample_cbd": { eta: () => 4n },
  "mldsa.expand_mask": { kappa: () => 65537n - L },
  "slh.wots.chain": { i: () => W, s: (v) => W - BigInt(v.i) },
  "slh.xmss.node": { i: (v) => 1n << (HP - BigInt(v.z)), z: () => HP + 1n },
  "slh.xmss.pk_from_sig": { idx: () => 1n << HP },
  "slh.fors.node": { i: (v) => K << (A - BigInt(v.z)), z: () => A + 1n },
  "slh.ht.verify": { idx_leaf: () => 1n << HP },
  "shrincs.wotsc.grind": { index: () => 2n ** 32n, height: () => 255n },
  "shrincs.wotsc.pk_from_sig": { index: () => 2n ** 32n, height: () => 255n },
  "shrincs.fxmss.pk_from_sig": { index: () => 2n ** 32n, height: () => 255n },
  "shrincs.fxmss.node": { shape: () => 2n, depth: () => 256n, height: () => 256n, index: (v) => (LEVEL(v) === 0n ? 1n : BigInt(v.shape) === 0n ? 2n : 1n << LEVEL(v)) },
  "shrincs.leaf_select": { shape: () => 256n, depth: () => 256n },
};
const isPolynomial = (point, name) => /^ntt\./.test(point) || (/^mldsa\.(power2round|decompose|make_hint|use_hint)$/.test(point) && name !== "h");

/** A checked field with a value that breaks a precondition: any words, or a valid value with one element replaced. */
function broken(point, name, input, arbitrary) {
  const value = input[name];
  if (OUTSIDE[point]?.[name]) return u64(arbitrary ? long() : OUTSIDE[point][name](input));
  if (arbitrary) return random(value.length);
  const b = Buffer.from(value);
  if (isPolynomial(point, name)) {
    const ring = point.startsWith("ntt.3329.") ? 1 : 2;
    const outside = pick(OUTSIDE_RING[ring]);
    if (ring === 1) b.writeUInt16LE(outside, 2 * below(256));
    else b.writeUInt32LE(outside, 4 * below(256));
  } else if (name === "adrs") b[4 + below(4)] = 1 + below(255); // the upper half of the tree index
  else b[below(b.length)] = 2 + below(254); // a hint bit
  return b;
}

test("wasm.abi.no_trap_fuzz: no value of an argument traps, and a value outside a precondition gives -67", () => {
  const host = new Sanguine(module, (view) => view.set(random(view.length)));
  let h = host.sessionNew();
  const freed = [];
  const handle = () => (below(8) ? h : pick([0n, long(), ...freed]));
  const codes = Object.values(PROFILES);
  const profile = () => (below(8) ? pick(codes) : pick([0, 0x0104, 0x10001, word()]));
  const sizesOf = (p) => (codes.includes(p) ? host.profileSizes(p) : { publicKey: 32, secretKey: 64, ciphertext: 768, signatureMin: 2420, signatureMax: 2420 });
  // The twelve sets of SLH-DSA share their code. The small ones sign in seconds, so their secret keys have a wrong length.
  const small = Object.keys(PROFILES).filter((name) => /^SLH-DSA.*s$/.test(name)).map((name) => PROFILES[name]);
  const secret = (p, size) => (small.includes(p) ? random(size + 1) : about(size));
  const keys = [];
  const key = () => (below(8) && keys.length ? pick(keys) : about(16));
  const context = () => random(pick([0, 1, 255, 256, below(600)]));

  const seal = (method) => () => {
    const p = profile();
    const s = sizesOf(p);
    method(handle(), p, secret(p, s.secretKey), context(), random(below(300)), about(s.signatureMax));
  };
  // Records of the golden set whose call succeeds, one for each point, with the reduced records where there are some.
  const golden = new Map();
  for (const suite of ["hash", "ntt", "mlkem", "mldsa", "slhdsa", "shrincs"])
    for (const line of readFileSync(join(root, `vectors/golden/${suite}.ndjson`), "utf8").trimEnd().split("\n")) {
      const r = parseRecord(Buffer.from(line));
      if (POINTS[r.point] && !golden.has(r.point) && !(r.suite === "slhdsa" && r.profile !== "TOY-SLH-SHA2-16")) golden.set(r.point, r);
    }
  assert.equal(golden.size, 45);
  const records = [...golden.values()];
  const codeOf = (r) => (needsProfile(r.point) ? CODES[r.profile] : 0);
  const trace = (r, input, out) => host.tracePoint(POINTS[r.point].id, codeOf(r), frame(input), out);
  const roomFor = (r) => frame(r.output).length;

  // For each export its statuses other than 0 and one random call.
  const generators = {
    sg_abi_version: [[], () => new Sanguine(module)],
    sg_profile_sizes: [[-66], () => host.profileSizes(profile())],
    sg_session_new: [[], () => {
      freed.push(host.sessionNew());
      host.sessionFree(freed.at(-1));
    }],
    sg_session_free: [[-64], () => {
      const it = handle();
      host.sessionFree(it);
      freed.push(it);
      keys.length = 0;
      h = host.sessionNew();
    }],
    sg_marrow_mode: [[-64, -67], () => host.marrowMode(handle(), selector(1))],
    sg_marrow_feed: [[-64, -67], () => {
      if (below(2)) host.marrowMode(h, 1);
      host.marrowFeed(handle(), selector(11), about(32));
    }],
    sg_marrow_log: [[-64, -65], () => {
      host.marrowMode(h, 1);
      host.marrowFeed(h, 1, random(32));
      host.marrowFeed(h, 2, random(32));
      host.keygen(h, KEM, filled(800), filled(1632));
      host.marrowLog(handle(), about(32));
    }],
    sg_assay_mode: [[-64, -67], () => host.assayMode(handle(), selector(1))],
    sg_assay_drain: [[-64, -65], () => {
      host.assayMode(h, 1);
      outcome(() => host.absorb(h, KEM, random(below(1632)), NONE, filled(32)));
      host.assayDrain(handle(), about(32));
    }],
    sg_vein_fault: [[-64, -67], () => host.veinFault(handle(), key(), selector(5), pick([0n, 1n, 2n ** 64n - 1n, long()]))],
    sg_vein_peek: [[-64, -67], () => host.veinPeek(handle(), key())],
    sg_keygen: [[...ENTROPY, ...FAULT, -64, -65, -66], () => {
      if (below(2)) host.marrowMode(h, 0);
      const p = profile();
      const s = sizesOf(p);
      host.keygen(handle(), p, about(s.publicKey), about(s.secretKey));
    }],
    sg_transfuse: [[...REJECTED, ...ENTROPY, ...FAULT, -64, -65, -66], () => {
      const p = below(8) ? pick(codes.slice(0, 3)) : profile();
      const s = sizesOf(p);
      const [ek, dk] = [new Uint8Array(s.publicKey), new Uint8Array(s.secretKey)];
      host.marrowMode(h, 0);
      if (p <= 0x0103 && codes.includes(p)) host.keygen(h, p, ek, dk);
      host.transfuse(handle(), p, below(2) ? ek : about(s.publicKey), about(s.ciphertext), about(32));
    }],
    sg_absorb: [[...REJECTED, ...FAULT, -64, -65, -66], () => {
      const p = below(8) ? pick(codes.slice(0, 3)) : profile();
      const s = sizesOf(p);
      const [ek, dk] = [new Uint8Array(s.publicKey), new Uint8Array(s.secretKey)];
      host.marrowMode(h, 0);
      if (p <= 0x0103 && codes.includes(p)) host.keygen(h, p, ek, dk);
      host.absorb(handle(), p, below(2) ? dk : about(s.secretKey), about(s.ciphertext), about(32));
    }],
    sg_seal: [[...REJECTED, ...ENTROPY, ...FAULT, -64, -65, -66], seal((...a) => host.seal(...a))],
    sg_seal_deterministic: [[...REJECTED, ...FAULT, -64, -65, -66], seal((...a) => host.sealDeterministic(...a))],
    sg_keygen_vein: [[...REJECTED, ...ENTROPY, -64, -65, -66, -67], () => {
      if (below(2)) host.marrowMode(h, 0);
      const shape = selector(1);
      // A balanced tree of a larger valid depth takes minutes.
      const depth = shape === 1 ? pick([0, 1, 2, 3, 33 + below(300), 0x80000000 + below(9)]) : below(8) ? below(300) : word();
      const id = about(16);
      host.keygenVein(handle(), below(8) ? pick([SHRINCS, PROFILES.ShrincsPlusRef]) : profile(), shape, depth, about(48), about(82), id);
      keys.push(id.subarray(0, 16));
    }],
    sg_seal_vein: [[...REJECTED, ...ENTROPY, ...FAULT, -64, -65, -66, -67], () => {
      if (below(2)) host.marrowMode(h, 0);
      host.sealVein(handle(), below(8) ? pick([SHRINCS, PROFILES.ShrincsPlusRef]) : profile(), key(), context(), random(below(300)), about(5777));
    }],
    sg_verify: [[1, ...REJECTED, -64, -66], () => {
      const p = profile();
      const s = sizesOf(p);
      const signature = random(pick([s.signatureMin, s.signatureMax, below(s.signatureMax + 64)]));
      if (!host.verify(handle(), p, about(s.publicKey), context(), random(below(300)), signature)) throw new StatusError("sg_verify", 1);
    }],
    sg_hash: [[-65, -67], () => host.hash(selector(6), random(below(600)), about(64))],
    sg_ntt: [[-67], () => {
      const ring = selector(2);
      const c = below(2) ? polynomial(ring === 1 ? 1 : 2, () => below(3329)) : about(pick([512, 1024]));
      host.ntt(ring, selector(3), c, pick([NONE, about(512), polynomial(1, () => below(3329))]));
    }],
    sg_trace_point: [[...FAULT, -65, -66, -67], () => {
      const r = pick(records);
      // Any bytes; the members in their frame with any contents or a wrong length; or another point or profile.
      const input = Object.fromEntries(Object.entries(r.input).map(([name, value]) => [name, typeof value === "number" || name === "adrs" || isPolynomial(r.point, name) ? value : below(8) ? random(value.length) : about(value.length)]));
      const out = filled(below(8) ? roomFor(r) : below(roomFor(r)));
      if (below(8)) trace(r, input, out);
      else if (below(2)) host.tracePoint(POINTS[r.point].id, codeOf(r), random(below(300)), out);
      else host.tracePoint(below(2) ? word() : 100 * below(8) + below(13), below(2) ? pick(Object.values(CODES)) : word(), frame(r.input), out);
    }],
  };
  const names = WebAssembly.Module.exports(module).map((e) => e.name).filter((name) => name.startsWith("sg_"));
  assert.deepEqual(Object.keys(generators).sort(), names.sort());

  const run = (name, codes, call) => {
    const { code } = outcome(call);
    assert.ok(code === 0 || codes.includes(code), `${name} returned ${code}`);
    return code;
  };
  // The state of the session comes from the calls before, so the exports alternate.
  const seen = Object.fromEntries(names.map((name) => [name, new Set()]));
  for (let i = 0; i < CASES; i++) for (const [name, [codes, call]] of Object.entries(generators)) seen[name].add(run(name, codes, call));
  // Every export answered, and refused what it can refuse.
  for (const [name, [codes]] of Object.entries(generators)) {
    assert.ok(seen[name].has(0) || name === "sg_verify", `${name} never succeeded`);
    assert.deepEqual(codes.filter((code) => code <= -64 && !seen[name].has(code)), [], name);
  }

  // Each precondition alone. The record as it is succeeds, so the changed field is the reason for the refusal.
  for (const r of records) {
    assert.equal(outcome(() => trace(r, r.input, filled(roomFor(r)))).code, 0, r.point);
    const integers = membersOf(CATALOGUE.find(([point]) => point === r.point)[1]).filter((m) => m.kind === "integer").map((m) => m.name);
    assert.deepEqual(Object.keys(OUTSIDE[r.point] ?? {}).sort(), integers.sort(), r.point);
    const checked = Object.keys(r.input).filter((name) => integers.includes(name) || name === "adrs" || isPolynomial(r.point, name) || (r.point === "mldsa.use_hint" && name === "h"));
    for (const name of checked)
      for (let i = 0; i < 2 * VALUES; i++) {
        const out = filled(below(2) ? roomFor(r) : below(roomFor(r)));
        const copy = out.slice();
        assert.equal(outcome(() => trace(r, { ...r.input, [name]: broken(r.point, name, r.input, i % 2 === 0) }, out)).code, -67, `${r.point}: ${name}`);
        assert.deepEqual(out, copy);
      }
    const { ntt } = POINTS[r.point];
    if (!ntt) continue;
    for (const name of Object.keys(r.input))
      for (let i = 0; i < 2 * VALUES; i++) {
        const [a, b = NONE] = Object.entries({ ...r.input, [name]: broken(r.point, name, r.input, i % 2 === 0) }).sort().map(([, value]) => new Uint8Array(value));
        const copy = a.slice();
        assert.equal(outcome(() => host.ntt(...ntt, a, b)).code, -67, r.point);
        assert.deepEqual(a, copy);
      }
  }
});
