// Reader for `sanguine.trace/v1` and the catalogue of trace points (RFC-0016), as in the native harness.
import { CannotRun, parseJson } from "./cli.mjs";

export const SUITES = ["hash", "ntt", "mlkem", "mldsa", "slhdsa", "shrincs", "signer"];

// Point, members of `in`, members of `out`, in the notation of pkg/sanguine/assay/harness/trace.blood: a name alone
// holds bytes, `name#` an integer and `name=a|b` a token. `?` in front marks an optional member.
export const CATALOGUE = [
  ["hash.sha256.compress", "state block", "state"],
  ["hash.sha512.compress", "state block", "state"],
  ["hash.keccak.f1600", "state", "state"],
  ["hash.shake.squeeze", "bits# total# first# data", "out"],
  ["ntt.3329.forward", "f", "f_hat"],
  ["ntt.3329.inverse", "f_hat", "f"],
  ["ntt.3329.multiply", "a_hat b_hat", "c_hat"],
  ["ntt.8380417.forward", "f", "f_hat"],
  ["ntt.8380417.inverse", "f_hat", "f"],
  ["mlkem.sample_ntt", "b", "a_hat"],
  ["mlkem.sample_cbd", "eta# b", "f"],
  ["mlkem.kpke.keygen", "d", "ek dk_pke"],
  ["mlkem.kpke.encrypt", "ek m r", "c"],
  ["mlkem.kpke.decrypt", "dk_pke c", "m"],
  ["mlkem.keygen", "d z", "ek dk"],
  ["mlkem.encaps", "ek m", "c k"],
  ["mlkem.decaps", "dk c", "k"],
  ["mldsa.expand_a", "rho", "a_hat"],
  ["mldsa.expand_s", "rho_prime", "s1 s2"],
  ["mldsa.expand_mask", "rho_pp kappa#", "y"],
  ["mldsa.sample_in_ball", "c_tilde", "c"],
  ["mldsa.power2round", "t", "t1 t0"],
  ["mldsa.decompose", "r", "r1 r0"],
  ["mldsa.make_hint", "z r", "h"],
  ["mldsa.use_hint", "h r", "r1"],
  ["mldsa.keygen", "xi", "pk sk"],
  ["mldsa.sign", "sk m rnd", "sig"],
  ["mldsa.verify", "pk m sig", "valid#"],
  ["slh.wots.chain", "i# s# x pk_seed adrs", "y"],
  ["slh.wots.pkgen", "sk_seed pk_seed adrs", "pk"],
  ["slh.wots.pk_from_sig", "sig m pk_seed adrs", "pk"],
  ["slh.xmss.node", "i# z# sk_seed pk_seed adrs", "node"],
  ["slh.xmss.pk_from_sig", "idx# sig_xmss m pk_seed adrs", "root"],
  ["slh.fors.node", "i# z# sk_seed pk_seed adrs", "node"],
  ["slh.fors.pk_from_sig", "sig_fors md pk_seed adrs", "pk"],
  ["slh.ht.verify", "idx_leaf# m sig_ht pk_seed idx_tree pk_root", "valid#"],
  ["slh.keygen", "sk_seed sk_prf pk_seed", "sk pk"],
  ["slh.sign", "sk m ?addrnd", "sig"],
  ["slh.verify", "pk m sig", "valid#"],
  ["shrincs.wotsc.grind", "pk_seed digest index# height#", "counter# indexes"],
  ["shrincs.wotsc.pk_from_sig", "pk_seed digest sig index# height#", "pk"],
  ["shrincs.fxmss.node", "sk_seed pk_seed shape# depth# index# height#", "node"],
  ["shrincs.fxmss.pk_from_sig", "pk_seed digest sig index# height#", "root"],
  ["shrincs.leaf_select", "shape# depth# counter", "selected# ?index# ?height#"],
  ["shrincs.keygen", "seed shape# depth#", "pk sk"],
  ["shrincs.sign", "sk msg ctx ?counter# ?opt_rand", "sig stateful#"],
  ["shrincs.verify", "pk msg ctx sig", "valid#"],
  ["shrincs.signer.step", "event=enroll|request|lose|mark_uncertain|exhaust|fail_next_write|seek ?key# ?shape# ?depth# ?capacity# ?counter# ?seed ?msg", "?enrollment=enrolled|known|refused ?reservation=reserved|missing|uncertain|exhausted ?path=stateful|stateless ?reason=missing|uncertain|exhausted|out_of_range ?counter# ?moved# ?peek#"],
  ["marrow.draws", "op=keygen|transfuse|absorb|seal|seal_deterministic|verify|keygen_vein|seal_vein_stateful|seal_vein_stateless", "draws"],
];

/** The members that a list of the catalogue describes. */
export const membersOf = (list) =>
  list.split(" ").map((word) => {
    const [, optional, name, integer, , words] = /^(\?)?(\w+)(#)?(=(.+))?$/.exec(word);
    return { name, optional: Boolean(optional), kind: integer ? "integer" : words ? "token" : "bytes", words: words?.split("|") };
  });

/** Whether the generator of a suite emits a point. */
export function emits(suite, point) {
  switch (suite) {
    case "hash": return point.startsWith("hash.");
    case "ntt": return point.startsWith("ntt.");
    case "mlkem": return point.startsWith("mlkem.") || point.startsWith("ntt.3329.") || point === "marrow.draws";
    case "mldsa": return point.startsWith("mldsa.") || point.startsWith("ntt.8380417.") || point === "marrow.draws";
    case "slhdsa": return point.startsWith("slh.");
    case "shrincs": return point.startsWith("shrincs.") && point !== "shrincs.signer.step";
    case "signer": return point === "shrincs.signer.step";
  }
}

/** The transforms, the hash functions and the samplers of ML-KEM take no profile. */
export const needsProfile = (point) => !/^(hash|ntt)\.|^mlkem\.sample_(ntt|cbd)$/.test(point);
function u32(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32LE(n);
  return b;
}

/** An integer as `sg_trace_point` reads and writes it. */
export function u64(n) {
  const b = Buffer.alloc(8);
  b.writeBigUInt64LE(BigInt(n));
  return b;
}

/** The members in ascending order of their names, each with its length before it. The value of an absent member is `undefined`. */
export const frame = (members) =>
  Buffer.concat(Object.keys(members).sort().flatMap((name) => {
    if (members[name] === undefined) return [u32(0xffffffff)];
    const value = typeof members[name] === "number" ? u64(members[name]) : members[name];
    return [u32(value.length), value];
  }));

/** The members with these names in the framed output of a point. `optional` members are written all or not at all. */
export function unframe(names, bytes, optional = []) {
  const values = [];
  for (let at = 0; at < bytes.length; at += 4 + values.at(-1).length) {
    const length = at + 4 <= bytes.length ? bytes.readUInt32LE(at) : Infinity;
    if (at + 4 + length > bytes.length) throw new CannotRun("the module wrote a malformed record");
    values.push(bytes.subarray(at + 4, at + 4 + length));
  }
  const written = (values.length === names.length ? [...names] : names.filter((name) => !optional.includes(name))).sort();
  if (values.length !== written.length) throw new CannotRun("the module wrote a malformed record");
  return Object.fromEntries(written.map((name, i) => [name, values[i]]));
}

const isHex = (text) => /^([0-9a-f]{2})*$/.test(text);
const isObject = (v) => typeof v === "object" && v !== null && !Array.isArray(v);

function refuseUnless(condition, message) {
  if (!condition) throw new CannotRun(message);
}

/** One line without its line feed (TR-1, TR-4, TR-5, TR-7). Byte members are decoded. */
export function parseRecord(line) {
  refuseUnless(line.length > 0, "blank line");
  refuseUnless(line.at(-1) !== 13, "carriage return at the end of the line");
  let v;
  try {
    v = parseJson(line);
  } catch (e) {
    throw new CannotRun(`malformed JSON: ${e.message}`);
  }
  knownMembers(v, ["v", "suite", "case", "point", "profile", "in", "out", "expect", "seed"], "the record");
  refuseUnless(v.v === 1, "v is not 1");
  refuseUnless(SUITES.includes(v.suite), "no known suite");
  const entry = CATALOGUE.find(([point]) => point === v.point);
  refuseUnless(entry, "no known point");
  refuseUnless(Number.isSafeInteger(v.case), "no integer member case");
  for (const name of ["profile", "expect", "seed"]) refuseUnless(!Object.hasOwn(v, name) || typeof v[name] === "string", `no text member ${name}`);
  refuseUnless(v.profile !== undefined || !needsProfile(v.point), `${v.point} needs a profile`);
  refuseUnless(v.seed === undefined || (v.seed !== "" && isHex(v.seed)), "seed is not lower-case hexadecimal");
  const input = fields(v.in, "in", membersOf(entry[1]));
  // A negative record has no outputs.
  const output = fields(v.out, "out", v.expect === undefined ? membersOf(entry[2]) : []);
  // JSON.parse keeps the last of two members with one name, so the names in the text are counted. In valid JSON
  // every quotation mark outside a match of this pattern starts a string.
  const written = line.toString("latin1").matchAll(/"(?:[^"\\]|\\.)*"(\s*:)?/g).filter((m) => m[1]).toArray().length;
  refuseUnless(written === [v, v.in, v.out].reduce((n, o) => n + Object.keys(o).length, 0), "a member is written twice");
  return { suite: v.suite, case: v.case, point: v.point, profile: v.profile, input, output, expect: v.expect, seed: v.seed };
}

function fields(object, side, members) {
  knownMembers(object, members.map((m) => m.name), side);
  const out = {};
  for (const { name, kind, words, optional } of members) {
    if (optional && !Object.hasOwn(object, name)) continue;
    const value = object[name];
    if (kind === "integer") refuseUnless(Number.isSafeInteger(value), `${side}.${name} is not an integer`);
    else if (kind === "token") refuseUnless(words.includes(value), `${side}.${name} is no word of its set`);
    else refuseUnless(typeof value === "string" && isHex(value), `${side}.${name} is not lower-case hexadecimal`);
    out[name] = kind === "bytes" ? Buffer.from(value, "hex") : value;
  }
  return out;
}

function knownMembers(v, names, what) {
  refuseUnless(isObject(v), `${what} is not an object`);
  for (const key of Object.keys(v)) refuseUnless(names.includes(key), `${what} has the unknown member ${key}`);
}
