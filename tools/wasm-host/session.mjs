// Replay through the session exports (RFC-0016, "Wasm replay"): the four points that `sg_trace_point` does not serve,
// because nothing behind it signs at a position that the caller names (OT-1), and the records that expect a refusal.
import { CannotRun } from "./cli.mjs";
import { PROFILES, StatusError } from "./sanguine.mjs";

// By code (RFC-0018, "Selectors and records").
export const PURPOSES = [, "MlKemD", "MlKemZ", "MlKemM", "MlDsaXi", "MlDsaRnd", "SlhSkSeed", "SlhSkPrf", "SlhPkSeed", "SlhAddRnd", "ShrincsSeed", "ShrincsOptRand"];
const REFUSALS = [, "PublicKeyLength", "SecretKeyLength", "CiphertextLength", "SignatureLength", "EncapsKeyModulus", "DecapsKeyHash", "SecretKeyInconsistent", "ContextLength", "StructureShape", "StructureDepth"];
const REASONS = ["stateful", "missing", "uncertain", "exhausted", "out_of_range"];
const [STATEFUL, MISSING, , EXHAUSTED] = REASONS.keys();
const FAULTS = { lose: 1, mark_uncertain: 2, exhaust: 3, fail_next_write: 4, seek: 5 };
const purpose = (name) => PURPOSES.indexOf(name);
const NONE = Buffer.alloc(0);

/** The operation ended in another way than with its outputs. */
export class Outcome extends Error {
  constructor(outcome) {
    super(outcome);
    this.outcome = outcome;
  }
}

/** The draws of the last operation of a session. */
export function draws(host, h) {
  const out = Buffer.alloc(1024);
  const count = host.marrowLog(h, out) / 16;
  return Array.from({ length: count }, (_, i) => ({ purpose: PURPOSES[out.readUInt32LE(16 * i)], len: out.readUInt32LE(16 * i + 4), offset: Number(out.readBigUInt64LE(16 * i + 8)) }));
}

// The name of the refusal in the log. A log without exactly one entry gives a name that no record expects.
function refusalName(host, h) {
  const out = Buffer.alloc(1024);
  const count = host.assayDrain(h, out) / 32;
  return count === 1 ? REFUSALS[out.readUInt32LE(0)] : `refusals: ${count}`;
}

function newSession(host) {
  const h = host.sessionNew();
  host.marrowMode(h, 1);
  host.assayMode(h, 1);
  return h;
}

// Calls `f` and turns a status that the operation can have into an `Outcome`. A status below -63 means that the record
// has a value outside the range of the function (TP-2).
function attempt(host, h, f) {
  try {
    return f();
  } catch (e) {
    if (!(e instanceof StatusError)) throw e;
    if (e.code <= -64) throw new CannotRun("the input is outside the range of the function");
    if (e.code >= -4) throw new Outcome(refusalName(host, h));
    throw new Outcome({ "-16": "draws: exhausted", "-17": "draws: mismatch", "-18": "draws: unavailable" }[e.code] ?? "fault");
  }
}

// One operation under a script of its own. Every segment must be drawn.
function scripted(host, h, script, f) {
  host.marrowMode(h, 1); // clears what an earlier operation left
  for (const [name, bytes] of script) host.marrowFeed(h, purpose(name), bytes);
  const result = attempt(host, h, f);
  if (draws(host, h).length !== script.length) throw new Outcome("draws: segments are left");
  return result;
}

function exactly(r, name, size) {
  if (r.input[name].length !== size) throw new CannotRun(`in.${name} has ${r.input[name].length} bytes, not ${size}`);
  return r.input[name];
}

function vein(r) {
  if (!["SHRINCS", "ShrincsPlusRef"].includes(r.profile)) throw new CannotRun(`${r.point} does not know the profile ${r.profile}`);
  return PROFILES[r.profile];
}

function keygenVein(host, h, profile, seed, shape, depth) {
  const [pk, sk, key] = [Buffer.alloc(48), Buffer.alloc(82), Buffer.alloc(16)];
  scripted(host, h, [["ShrincsSeed", seed]], () => host.keygenVein(h, profile, shape, depth, pk, sk, key));
  return { profile, pk, sk, key };
}

// `draw` is the draw of the stateless path, and absent if the record expects the other path. A path that the record
// does not expect is the outcome, by its name.
function sealVein(host, h, k, context, message, draw) {
  const signature = Buffer.alloc(host.profileSizes(k.profile).signatureMax);
  try {
    const { written, path, counter } = scripted(host, h, draw ? [["ShrincsOptRand", draw]] : [], () => host.sealVein(h, k.profile, k.key, context, message, signature));
    return { sig: signature.subarray(0, written), path, counter: Number(counter) };
  } catch (e) {
    if (draw && e.outcome === "draws: segments are left") throw new Outcome("stateful");
    if (!draw && e.outcome === "draws: exhausted") throw new Outcome("stateless");
    throw e;
  }
}

function keygen(host, h, r) {
  const { shape, depth } = r.input;
  const [profile, seed] = [vein(r), exactly(r, "seed", 48)];
  if (shape > 1) throw new CannotRun(`in.shape is ${shape}`);
  // The library takes a `u8`, so the interface refuses a larger depth before the call (-67).
  if (depth > 255) {
    try {
      host.keygenVein(h, profile, shape, Math.min(depth, 0xffffffff), Buffer.alloc(48), Buffer.alloc(82), Buffer.alloc(16));
    } catch (e) {
      if (e instanceof StatusError && e.code === -67) throw new Outcome("StructureDepth");
      throw e;
    }
    throw new Outcome("completed");
  }
  const { pk, sk } = keygenVein(host, h, profile, seed, shape, depth);
  return { pk, sk };
}

// A session holds only keys that it made, so the seed in `sk` makes the key again.
function sign(host, h, r) {
  const { msg, ctx, counter, opt_rand } = r.input;
  const [profile, sk] = [vein(r), exactly(r, "sk", 82)];
  const stateful = r.output.stateful === 1;
  const k = keygenVein(host, h, profile, sk.subarray(0, 48), sk[64], sk[65]);
  if (!k.sk.equals(sk)) throw new Outcome("SecretKeyInconsistent");
  if (counter === undefined) host.veinFault(h, k.key, FAULTS.lose);
  else if (!host.veinFault(h, k.key, FAULTS.seek, BigInt(counter))) throw new Outcome("not moved");
  // The reference takes `pk_seed` if it has no random bytes.
  const draw = stateful ? undefined : opt_rand === undefined ? sk.subarray(32, 48) : exactly(r, "opt_rand", 16);
  const sealed = sealVein(host, h, k, ctx, msg, draw);
  if (sealed.path !== (stateful ? STATEFUL : counter === undefined ? MISSING : EXHAUSTED)) throw new Outcome(REASONS[sealed.path]);
  if (stateful && sealed.counter !== counter) throw new Outcome("another counter");
  return { sig: sealed.sig, stateful: stateful ? 1 : 0 };
}

// The script comes from the draws that the record expects. The other inputs are fillers.
function drawSchedule(host, h, r) {
  const bytes = r.output.draws;
  if (bytes.length % 8 !== 0) throw new CannotRun(`out.draws has ${bytes.length} bytes, not 8 for each draw`);
  const script = [];
  for (let at = 0; at < bytes.length; at += 8) {
    const [code, len] = [bytes.readUInt32BE(at), bytes.readUInt32BE(at + 4)];
    if (code === 0 || code >= PURPOSES.length || len > 64) throw new CannotRun(`out.draws has the draw ${code} of ${len} bytes`);
    script.push([PURPOSES[code], filler(len)]);
  }
  const profile = Object.hasOwn(PROFILES, r.profile) ? PROFILES[r.profile] : undefined;
  if (profile === undefined) throw new CannotRun(`${r.profile} is no known profile`);
  scripted(host, h, script, operation(host, h, profile, r.input.op));
  const log = draws(host, h);
  if (log.some((d, i) => d.offset !== log.slice(0, i).reduce((n, { len }) => n + len, 0))) throw new Outcome("draws: an offset is no running sum");
  const out = Buffer.alloc(8 * log.length);
  for (const [i, d] of log.entries()) {
    out.writeUInt32BE(purpose(d.purpose), 8 * i);
    out.writeUInt32BE(d.len, 8 * i + 4);
  }
  return { draws: out };
}

const filler = (n) => Buffer.alloc(n, 0x5a);

// The call of an operation, after the ones that make its inputs.
function operation(host, h, profile, op) {
  const sizes = attempt(host, h, () => host.profileSizes(profile));
  const [pk, sk, c, k, sig] = [sizes.publicKey, sizes.secretKey, sizes.ciphertext, 32, sizes.signatureMax].map((n) => Buffer.alloc(n));
  const seeds = {
    1: [["MlKemD", 32], ["MlKemZ", 32]], 2: [["MlDsaXi", 32]], 3: ["SlhSkSeed", "SlhSkPrf", "SlhPkSeed"].map((name) => [name, sizes.seed / 3]),
  }[profile >> 8]?.map(([name, size]) => [name, filler(size)]);
  const pair = () => void (seeds && scripted(host, h, seeds, () => host.keygen(h, profile, pk, sk)));
  switch (op) {
    case "keygen": return () => host.keygen(h, profile, pk, sk);
    case "transfuse": return pair(), () => host.transfuse(h, profile, pk, c, k);
    case "absorb": return pair(), () => host.absorb(h, profile, sk, c, k);
    case "seal": return pair(), () => host.seal(h, profile, sk, NONE, NONE, sig);
    case "seal_deterministic": return pair(), () => host.sealDeterministic(h, profile, sk, NONE, NONE, sig);
    case "verify": return () => host.verify(h, profile, filler(pk.length), NONE, NONE, filler(sig.length));
    case "keygen_vein": return () => host.keygenVein(h, profile, 1, 1, pk, sk, Buffer.alloc(16));
  }
  const { key } = keygenVein(host, h, profile, filler(48), 1, 1);
  if (op === "seal_vein_stateless") host.veinFault(h, key, FAULTS.lose);
  return () => {
    const { path } = host.sealVein(h, profile, key, NONE, NONE, sig);
    if ((path === STATEFUL) !== (op === "seal_vein_stateful")) throw new Outcome("the other signing path");
  };
}

const REPLAYS = { "shrincs.keygen": keygen, "shrincs.sign": sign, "marrow.draws": drawSchedule };

/** The points of `replaySession`. */
export const SESSION_POINTS = Object.keys(REPLAYS);

/** The outputs of a record of a session-driven point. Throws an `Outcome` if there are none. */
export function replaySession(host, r) {
  const h = newSession(host);
  try {
    return REPLAYS[r.point](host, h, r);
  } finally {
    host.sessionFree(h);
  }
}

/** Runs a record that expects a refusal through the export that has the constructors of its point. Always throws, an `Outcome` in the usual case. */
export function replayRefusal(host, r) {
  if (Object.hasOwn(REPLAYS, r.point)) {
    replaySession(host, r);
    throw new Outcome("completed");
  }
  const { ek, dk, c, pk, sig, m, msg, ctx } = r.input;
  const profile = Object.hasOwn(PROFILES, r.profile) ? PROFILES[r.profile] : undefined;
  const h = newSession(host);
  try {
    attempt(host, h, () => {
      const [shared, sizes] = [Buffer.alloc(32), host.profileSizes(profile ?? 0)];
      switch (r.point) {
        case "mlkem.encaps":
          host.marrowFeed(h, purpose("MlKemM"), exactly(r, "m", 32));
          return host.transfuse(h, profile, ek, Buffer.alloc(sizes.ciphertext), shared);
        case "mlkem.decaps": return host.absorb(h, profile, dk, c, shared);
        case "mldsa.verify": case "slh.verify": return host.verify(h, profile, pk, NONE, m, sig);
        case "shrincs.verify": return host.verify(h, profile, pk, ctx, msg, sig);
      }
    });
    throw new Outcome("completed");
  } finally {
    host.sessionFree(h);
  }
}

/** The replay of one signer script in mode `seal`: every request is a signature of a real key, and is verified. */
export class SignerScript {
  #keys = new Map();
  #given = new Set();

  constructor(host, profile) {
    this.host = host;
    this.name = profile;
    this.h = newSession(host);
  }

  end() {
    this.host.sessionFree(this.h);
  }

  /** The outputs of one event. No export gives the answer of the store, so `enrollment` and `reservation` are those of the record. */
  step(r) {
    const [{ host, h }, { event, key: number, seed, shape, depth, msg, counter }] = [this, r.input];
    const profile = vein(r);
    if (r.profile !== this.name) throw new CannotRun("two profiles in one script");
    const { enrollment, reservation } = r.output;
    const out = { enrollment, reservation };
    if (event === "fail_next_write") {
      host.veinFault(h, NONE, FAULTS[event]);
      return out;
    }
    const given = (name) => {
      if (r.input[name] === undefined) throw new CannotRun(`${event} needs in.${name}`);
      return r.input[name];
    };
    given("key");
    if (event === "enroll") {
      for (const name of ["seed", "shape", "depth"]) given(name);
      this.#keys.set(number, keygenVein(host, h, profile, exactly(r, "seed", 48), shape, depth));
    }
    const k = this.#keys.get(number);
    if (!k) throw new CannotRun(`in.key: ${event} before the enroll of key ${number}`);
    if (event === "request") {
      const { sig, path, counter } = sealVein(host, h, k, NONE, given("msg"), r.output.path === "stateless" ? filler(16) : undefined);
      if (!host.verify(h, profile, k.pk, NONE, msg, sig)) throw new Outcome("false");
      if (path === STATEFUL) {
        // No two signatures at one counter, whatever the record expects (SC-6).
        const pair = `${k.key.toString("hex")} ${counter}`;
        if (this.#given.has(pair)) throw new Outcome("repeated_counter");
        this.#given.add(pair);
        Object.assign(out, { path: "stateful", counter });
      } else Object.assign(out, { path: "stateless", reason: REASONS[path] });
    } else if (event !== "enroll") {
      const applied = host.veinFault(h, k.key, FAULTS[event], event === "seek" ? BigInt(given("counter")) : 0n);
      if (event === "seek") out.moved = applied ? 1 : 0;
    }
    const next = host.veinPeek(h, k.key);
    if (next !== undefined) out.peek = Number(next);
    return out;
  }
}
