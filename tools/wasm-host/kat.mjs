#!/usr/bin/env node
// Runs a directory of official vectors through the Wasm module (RFC-0017).
// Usage: kat.mjs DIR --module sanguine.wasm [--lock FILE] [--subset pr|full] [--parameter-set NAME] [--case ID] [--report FILE]
// DIR is a directory of ACVP files, or `vectors/shrincs`, whose manifest is the lock and whose cases have a number.
// Exit: 0 passed, 1 a failed case or a count that differs from the lock file, 2 could not run.
import { basename, join } from "node:path";
import { readRecords } from "./check.mjs";
import { CannotRun, choice, firstDifference, loadModule, main, publish, readJson, scan } from "./cli.mjs";
import { PROFILES, StatusError } from "./sanguine.mjs";
import { Outcome, PURPOSES, draws, replaySession } from "./session.mjs";
import { frame, u64, unframe } from "./trace.mjs";

/** A case that fails before its results are compared. */
class Failed extends Error {
  constructor(reason, member, draws) {
    super(reason);
    this.failure = { reason, member, draws };
  }
}

const missing = (member) => new Failed("missing_field", member);

function get(v, member, valid) {
  const found = v?.[member];
  if (!valid(found)) throw missing(member);
  return found;
}

const textOf = (v, member) => get(v, member, (x) => typeof x === "string");
const numberOf = (v, member) => get(v, member, Number.isSafeInteger);
const listOf = (v, member) => get(v, member, Array.isArray);
const flagOf = (v, member) => get(v, member, (x) => typeof x === "boolean");
const bytesOf = (v, member) => Buffer.from(get(v, member, (x) => typeof x === "string" && /^([0-9a-fA-F]{2})*$/.test(x)), "hex");

const SKIPS = ["prehash", "external_mu", "large_data", "bit_length"];
const KNOWN = {
  testType: ["AFT", "VAL", "MCT", "VOT", "LDT"],
  function: ["encapsulation", "decapsulation", "encapsulationKeyCheck", "decapsulationKeyCheck"],
  signatureInterface: ["external", "internal"],
  preHash: ["pure", "preHash"],
  mctVersion: ["alternate", "standard"],
};

/** The reason to skip a case, or undefined if it is in scope: rules KS-2 to KS-8, on metadata alone. */
export function classify(algorithm, mode, group, test) {
  for (const [member, values] of Object.entries(KNOWN))
    if (group[member] !== undefined && !values.includes(textOf(group, member))) throw new Failed("unknown_group", member);
  const type = textOf(group, "testType");
  if (mode === undefined) return classifyHash(algorithm, type, group, test);
  textOf(group, "parameterSet");
  if (mode === "encapDecap") textOf(group, "function");
  if (mode !== "sigGen" && mode !== "sigVer") return undefined;
  if (textOf(group, "signatureInterface") === "external") return textOf(group, "preHash") === "preHash" ? "prehash" : undefined;
  return algorithm === "ML-DSA" && flagOf(group, "externalMu") ? "external_mu" : undefined;
}

function classifyHash(algorithm, type, group, test) {
  if (type === "LDT") return "large_data";
  const isXof = algorithm.startsWith("SHAKE");
  const isHmac = algorithm.startsWith("HMAC");
  if (type === "VAL" || (type === "VOT" && !isXof) || (type === "MCT" && isHmac)) throw new Failed("unknown_group", "testType");
  if (type === "MCT" && textOf(group, "mctVersion") !== (algorithm.startsWith("SHA2") ? "alternate" : "standard")) throw new Failed("unknown_group", "mctVersion");
  const bits = isHmac
    ? ["keyLen", "msgLen", "macLen"].map((member) => numberOf(group, member))
    : ["len", ...(isXof && type !== "MCT" ? ["outLen"] : [])].map((member) => numberOf(test, member));
  return bits.some((n) => n % 8 !== 0) ? "bit_length" : undefined;
}

// The mappings: selector of `sg_hash`, digest size (none for SHAKE) and Monte Carlo procedure. The module has no
// export for HMAC.
const HASHES = {
  "SHA2-256": [1, 32, alternate],
  "SHA2-512": [2, 64, alternate],
  "SHA3-256": [3, 32, standard],
  "SHA3-512": [4, 64, standard],
  "SHAKE-128": [5],
  "SHAKE-256": [6],
};

// `members` to compare with the answer, and `rounds` to compare with the entries of its `resultsArray`.
function runHash(host, algorithm, group, test) {
  const [alg, size, procedure] = HASHES[algorithm];
  const hash = (input, length) => {
    const out = Buffer.alloc(length);
    host.hash(alg, input, out);
    return out;
  };
  // The length defines the message: the files write a message of no bits as one zero byte.
  const length = numberOf(test, "len") / 8;
  const written = bytesOf(test, "msg");
  if (written.length < length) throw missing("msg");
  const message = written.subarray(0, length);
  if (textOf(group, "testType") !== "MCT") return { members: { md: hash(message, size ?? numberOf(test, "outLen") / 8) } };
  if (!size) return { rounds: xofRounds(hash, group, message) };
  const rounds = [];
  let seed = message;
  for (let i = 0; i < 100; i++) {
    seed = procedure((m) => hash(m, size), seed, length);
    rounds.push({ md: seed });
  }
  return { rounds };
}

function alternate(hash, seed, length) {
  let [a, b, c] = [seed, seed, seed];
  for (let i = 0; i < 1000; i++) {
    const m = Buffer.alloc(length);
    Buffer.concat([a, b, c]).copy(m);
    [a, b, c] = [b, c, hash(m)];
  }
  return c;
}

function standard(hash, seed) {
  let d = seed;
  for (let i = 0; i < 1000; i++) d = hash(d);
  return d;
}

function xofRounds(hash, group, seed) {
  const low = Math.ceil(numberOf(group, "minOutLen") / 8);
  const high = Math.floor(numberOf(group, "maxOutLen") / 8);
  if (low < 2) throw missing("minOutLen");
  if (high < low) throw missing("maxOutLen");
  const rounds = [];
  let [d, length] = [seed, high];
  for (let i = 0; i < 100; i++) {
    for (let j = 0; j < 1000; j++) {
      const m = Buffer.alloc(16);
      d.copy(m);
      d = hash(m, length);
      length = low + (d.readUInt16BE(d.length - 2) % (high - low + 1));
    }
    rounds.push({ md: d, outLen: 8 * d.length });
  }
  return rounds;
}

const purpose = (name) => PURPOSES.indexOf(name);

const SCHEMES = { "ML-KEM": runKem, "ML-DSA": runSignature, "SLH-DSA": runSignature };

const isRejection = (e) => e instanceof StatusError && e.code <= -1 && e.code >= -4;

// One session for each case, with replay entropy and `Assay.Audit` (KAT-1). The seeds of a vector enter as segments.
function runScheme(host, algorithm, group, test) {
  const profile = Object.hasOwn(PROFILES, textOf(group, "parameterSet")) ? PROFILES[group.parameterSet] : undefined;
  if (profile === undefined) throw missing("parameterSet");
  const h = host.sessionNew();
  host.marrowMode(h, 1);
  host.assayMode(h, 1);
  let fed = 0;
  const session = {
    host, h, profile, sizes: host.profileSizes(profile),
    feed(name, bytes) {
      host.marrowFeed(h, purpose(name), bytes);
      fed++;
    },
    // A refused input is the verdict "not accepted" (KAT-4), and its segment stays.
    accepts(call) {
      try {
        return call() !== false;
      } catch (e) {
        if (!isRejection(e)) throw e;
        fed = 0;
        return false;
      }
    },
  };
  try {
    const members = SCHEMES[algorithm](session, group, test);
    // KAT-2: each draw takes one segment.
    const log = draws(host, h);
    if (log.length !== fed) throw new Failed("leftover_draws", undefined, log);
    return { members };
  } catch (e) {
    if (!(e instanceof StatusError)) throw e;
    if (e.code <= -16 && e.code >= -18) throw new Failed("marrow", undefined, draws(host, h)); // KAT-3
    throw new Failed(e.code === -32 || e.code === -33 ? "fault" : "rejected");
  } finally {
    host.sessionFree(h);
  }
}

function runKem({ host, h, profile, sizes, feed, accepts }, group, test) {
  const [c, k] = [Buffer.alloc(sizes.ciphertext), Buffer.alloc(32)];
  if (group.function === undefined) {
    const [ek, dk] = [Buffer.alloc(sizes.publicKey), Buffer.alloc(sizes.secretKey)];
    feed("MlKemD", bytesOf(test, "d"));
    feed("MlKemZ", bytesOf(test, "z"));
    host.keygen(h, profile, ek, dk);
    return { ek, dk };
  }
  switch (textOf(group, "function")) {
    case "encapsulation":
      feed("MlKemM", bytesOf(test, "m"));
      host.transfuse(h, profile, bytesOf(test, "ek"), c, k);
      return { c, k };
    case "decapsulation":
      host.absorb(h, profile, bytesOf(test, "dk"), bytesOf(test, "c"), k);
      return { k };
    // No export runs a constructor alone, so the operation that begins with it stands for it.
    case "encapsulationKeyCheck":
      feed("MlKemM", Buffer.alloc(32));
      return { testPassed: accepts(() => host.transfuse(h, profile, bytesOf(test, "ek"), c, k)) };
    case "decapsulationKeyCheck":
      return { testPassed: accepts(() => host.absorb(h, profile, bytesOf(test, "dk"), c, k)) };
  }
}

// The external interface goes through the operations, and the internal one through the trace points, which take the
// formatted message as it stands.
function runSignature({ host, h, profile, sizes, feed, accepts }, group, test) {
  const isMlDsa = profile < 0x0300;
  if (group.signatureInterface === undefined) {
    const [pk, sk] = [Buffer.alloc(sizes.publicKey), Buffer.alloc(sizes.secretKey)];
    for (const [name, member] of isMlDsa ? [["MlDsaXi", "seed"]] : [["SlhSkSeed", "skSeed"], ["SlhSkPrf", "skPrf"], ["SlhPkSeed", "pkSeed"]]) feed(name, bytesOf(test, member));
    host.keygen(h, profile, pk, sk);
    return { pk, sk };
  }
  const external = textOf(group, "signatureInterface") === "external";
  const m = bytesOf(test, "message");
  const point = (id, members, name, size) => {
    const out = Buffer.alloc(4 + size);
    host.tracePoint(id, profile, frame(members), out);
    return unframe([name], out)[name];
  };
  if (group.deterministic === undefined) {
    const [pk, sig] = [bytesOf(test, "pk"), bytesOf(test, "signature")];
    return {
      testPassed: accepts(() =>
        external ? host.verify(h, profile, pk, bytesOf(test, "context"), m, sig) : point(isMlDsa ? 411 : 511, { pk, m, sig }, "valid", 8).equals(u64(1))),
    };
  }
  const sk = bytesOf(test, "sk");
  const [name, member] = isMlDsa ? ["MlDsaRnd", "rnd"] : ["SlhAddRnd", "additionalRandomness"];
  const rnd = flagOf(group, "deterministic") ? undefined : bytesOf(test, member);
  // Deterministic means 32 zero bytes for ML-DSA, and no additional randomness for SLH-DSA.
  if (!external) return { signature: isMlDsa ? point(410, { sk, m, rnd: rnd ?? Buffer.alloc(32) }, "sig", sizes.signatureMax) : point(510, { sk, m, addrnd: rnd }, "sig", sizes.signatureMax) };
  const [context, signature] = [bytesOf(test, "context"), Buffer.alloc(sizes.signatureMax)];
  if (rnd) {
    feed(name, rnd);
    host.seal(h, profile, sk, context, m, signature);
  } else host.sealDeterministic(h, profile, sk, context, m, signature);
  return { signature };
}

// The first member that differs from the answer. `path` goes before its name in the report.
function mismatch(members, answer, path = "") {
  for (const [name, value] of Object.entries(members)) {
    const read = { number: numberOf, boolean: flagOf }[typeof value];
    const offset = read ? undefined : firstDifference(value, bytesOf(answer, name));
    if (read ? value !== read(answer, name) : offset >= 0) return { reason: "mismatch", member: path + name, offset };
  }
}

function judge({ members = {}, rounds = [] }, answer) {
  const failure = mismatch(members, answer);
  if (failure || rounds.length === 0) return failure;
  const answers = listOf(answer, "resultsArray");
  if (answers.length !== rounds.length) throw missing("resultsArray");
  for (const [i, round] of rounds.entries()) {
    const failure = mismatch(round, answers[i], `resultsArray[${i}].`);
    if (failure) return failure;
  }
}

// A member that the program itself needs: without it there is no run.
function required(path, read) {
  try {
    return read();
  } catch (e) {
    if (e instanceof Failed) throw new CannotRun(`${path}: no usable member ${e.failure.member}`);
    throw e;
  }
}

function lockEntry(path, name) {
  const lock = readJson(path);
  if (lock?.schema !== "sanguine.vectors/v1" || lock.kind !== "acvp") throw new CannotRun(`${path}: not a manifest of kind acvp`);
  return required(path, () => {
    const set = listOf(lock, "sets").find((s) => s?.name === name);
    if (!set) throw new CannotRun(`${path} does not name the directory ${name}`);
    const expected = listOf(set, "expected").map((e) => ({
      profile: textOf(e, "parameter_set"),
      in_scope: numberOf(e, "in_scope"),
      skipped: Object.fromEntries(SKIPS.map((reason) => [reason, numberOf(e.skipped, reason)])),
    }));
    const pullRequest = listOf(set, "pull_request");
    if (!pullRequest.every((p) => expected.some((e) => e.profile === p))) throw missing("pull_request");
    return {
      name, expected, pullRequest, mode: set.mode, algorithm: textOf(set, "algorithm"), revision: textOf(set, "revision"),
      source: { tag: textOf(lock.source, "tag"), commit: textOf(lock.source, "commit") },
    };
  });
}

// The cases of an ACVP directory: the parameter set, the number for `--case`, its members in a report, and the run.
function* acvpCases(dir, set, withHost) {
  const [mappings, mapping] = set.mode === undefined ? [HASHES, runHash] : [SCHEMES, runScheme];
  if (!Object.hasOwn(mappings, set.algorithm)) throw new CannotRun(`${set.name} has no mapping in this program`);
  const files = ["prompt", "expectedResults"].map((name) => readJson(`${dir}/${name}.json`));
  // KS-1
  const differs = files.flatMap((f) => ["algorithm", "mode", "revision"].filter((member) => f?.[member] !== set[member]))[0];
  const runCase = (group, test, answers) => {
    if (differs) throw missing(differs);
    const skip = classify(set.algorithm, set.mode, group, test);
    if (skip) return { skip };
    if (!answers) throw missing("tgId");
    const answer = listOf(answers, "tests").find((t) => t?.tcId === test.tcId);
    if (!answer) throw missing("tcId");
    const result = withHost((host) => mapping(host, set.algorithm, group, test));
    return { failure: result ? judge(result, answer) : { reason: "fault" } };
  };
  const [groups, answerGroups] = files.map((f) => listOf(f, "testGroups"));
  for (const group of groups) {
    const tgId = numberOf(group, "tgId");
    const name = typeof group.parameterSet === "string" ? group.parameterSet : set.algorithm;
    const answers = answerGroups.find((g) => g?.tgId === tgId);
    for (const test of listOf(group, "tests")) {
      const tcId = numberOf(test, "tcId");
      yield { name, number: `${tgId}/${tcId}`, members: { tg_id: tgId, tc_id: tcId }, run: () => runCase(group, test, answers) };
    }
  }
}

// The manifest of `vectors/shrincs` as a lock entry. The files are read next to `dir`, so a copy is a set of its own.
function veinSet(dir, path, full) {
  const manifest = readJson(path);
  if (manifest?.schema !== "sanguine.vectors/v1" || manifest.kind !== "shrincs") throw new CannotRun(`${path}: not a manifest of kind shrincs`);
  return required(path, () => {
    const entries = listOf(manifest, "expected").map((e) => ({ profile: textOf(e, "parameter_set"), all: numberOf(e, "in_scope"), pr: numberOf(e, "pull_request") }));
    const files = listOf(manifest, "files").map((f) => ({ path: join(dir, basename(textOf(f, "path"))), tier: textOf(f, "tier"), records: numberOf(f, "records") }));
    if (!files.every((f) => ["pr", "nightly"].includes(f.tier))) throw missing("tier");
    if (!isObject(manifest.source)) throw missing("source");
    return {
      name: VEIN, source: manifest.source, files,
      expected: entries.map((e) => ({ profile: e.profile, in_scope: full ? e.all : e.pr, skipped: Object.fromEntries(SKIPS.map((reason) => [reason, 0])) })),
      pullRequest: entries.filter((e) => e.pr > 0).map((e) => e.profile),
      // KG-3: a manifest without one of the profiles cannot pass.
      complete: VEIN_PROFILES.every((name) => entries.some((e) => e.profile === name)),
    };
  });
}

const VEIN = "shrincs";
const VEIN_PROFILES = ["SHRINCS", "ShrincsPlusRef"];
const isObject = (v) => typeof v === "object" && v !== null && !Array.isArray(v);

// The cases of `vectors/shrincs`. A file with another number of records than its entry sets `set.differs`.
function* veinCases(set, all, withHost) {
  for (const file of set.files) {
    if (!all && file.tier !== "pr") continue;
    const records = [];
    readRecords(file.path, (r, line) => records.push([r, line]));
    if (records.length !== file.records) set.differs = true;
    for (const [r, line] of records) {
      const run = () => {
        try {
          return { failure: runVein(withHost, r) };
        } catch (e) {
          if (e instanceof CannotRun) throw new CannotRun(`${file.path}:${line}: ${e.message}`);
          throw e;
        }
      };
      yield { name: r.profile, number: String(r.case), members: { case: r.case }, run };
    }
  }
}

function runVein(withHost, r) {
  if (!["shrincs.keygen", "shrincs.sign", "shrincs.verify"].includes(r.point)) throw new CannotRun(`${r.point} is no point of these vectors`);
  if (!VEIN_PROFILES.includes(r.profile)) throw new CannotRun(`${r.point} does not know the profile ${r.profile}`);
  let outcome = "completed";
  let actual;
  try {
    actual = withHost((host) => (r.point === "shrincs.verify" ? { valid: veinVerdict(host, r) ? 1 : 0 } : replaySession(host, r)));
    if (!actual) return { reason: "fault" };
  } catch (e) {
    if (!(e instanceof Outcome)) throw e;
    outcome = e.outcome;
  }
  // A record with a refusal has the verdict "not accepted" (KAT-4).
  if (r.point === "shrincs.verify") return actual.valid === (r.output.valid ?? 0) ? undefined : { reason: "mismatch", member: "valid" };
  if (outcome === (r.expect ?? "completed")) return actual && mismatchOf(r.output, actual);
  if (outcome === "completed") return { reason: "mismatch", member: "expect" };
  if (outcome === "stateful" || outcome === "stateless") return { reason: "mismatch", member: "stateful" };
  if (outcome === "draws: segments are left") return { reason: "leftover_draws" };
  if (outcome.startsWith("draws: ")) return { reason: "marrow" };
  return outcome === "fault" ? { reason: "fault" } : { reason: "rejected", member: outcome };
}

function mismatchOf(expected, actual) {
  for (const [name, value] of Object.entries(actual)) {
    const offset = typeof value === "number" ? undefined : firstDifference(expected[name], value);
    if (offset === undefined ? value !== expected[name] : offset >= 0) return { reason: "mismatch", member: name, offset };
  }
}

function veinVerdict(host, r) {
  const h = host.sessionNew();
  try {
    return host.verify(h, PROFILES[r.profile], r.input.pk, r.input.ctx, r.input.msg, r.input.sig);
  } catch (e) {
    if (isRejection(e)) return false;
    throw e;
  } finally {
    host.sessionFree(h);
  }
}

export function kat(args) {
  const { operands, values } = scan(args, ["module", "lock", "subset", "parameter-set", "case", "report"]);
  if (operands.length !== 1) throw new CannotRun("expected one directory");
  if (values.module === undefined) throw new CannotRun("expected --module FILE");
  const [dir] = operands;
  const full = choice(values, "subset", "pr", "full") === "full";
  const { "parameter-set": only, case: id } = values;
  const vein = basename(dir) === VEIN;
  const set = vein ? veinSet(dir, values.lock ?? join(dir, "manifest.json"), full) : lockEntry(values.lock ?? "vectors/acvp.lock.json", basename(dir));
  if (only !== undefined && !set.expected.some((e) => e.profile === only)) throw new CannotRun(`--parameter-set ${only}: not in the lock entry ${set.name}`);
  const withHost = loadModule(values.module);

  const expectedOf = (name) => set.expected.find((e) => e.profile === name);
  const selected = (name) => (only === undefined ? full || set.pullRequest.includes(name) : only === name);
  const tallies = [];
  const tally = (profile) => {
    let t = tallies.find((t) => t.profile === profile);
    if (!t) tallies.push((t = { profile, passed: 0, failed: 0, skipped: Object.fromEntries(SKIPS.map((reason) => [reason, 0])) }));
    return t;
  };
  if (id === undefined) {
    for (const e of set.expected) if (selected(e.profile)) tally(e.profile);
    if (tallies.length === 0) throw new CannotRun(`the lock entry ${set.name} selects no parameter set`);
  }

  const failures = [];
  const outcomeOf = (run) => {
    try {
      return run();
    } catch (e) {
      if (e instanceof Failed) return { failure: e.failure };
      throw e;
    }
  };
  required(dir, () => {
    // A case is looked for in every file.
    for (const { name, number, members, run } of vein ? veinCases(set, full || id !== undefined, withHost) : acvpCases(dir, set, withHost)) {
      // A parameter set that the lock entry does not name is run and makes the counts differ.
      if (id === undefined ? !selected(name) && (only !== undefined || expectedOf(name)) : id !== number) continue;
      const { skip, failure } = outcomeOf(run);
      const t = tally(name);
      if (skip) t.skipped[skip]++;
      else if (!failure) t.passed++;
      else {
        t.failed++;
        const options = `${values.lock === undefined ? "" : ` --lock ${values.lock}`}${full ? " --subset full" : ""}`;
        const reproduce = `node tools/wasm-host/kat.mjs ${dir} --module ${values.module}${options} --case ${number}`;
        failures.push({ ...members, parameter_set: name, ...failure, reproduce });
      }
    }
  });
  if (tallies.length === 0) throw new CannotRun(`--case ${id}: no such case in ${dir}`);

  const sum = (of) => tallies.reduce((n, t) => n + of(t), 0);
  const totals = { passed: sum((t) => t.passed), failed: sum((t) => t.failed), skipped_by_scope: sum((t) => SKIPS.reduce((n, reason) => n + t.skipped[reason], 0)) };
  const partial = only !== undefined || id !== undefined;
  const matches = (t) => {
    const e = expectedOf(t.profile);
    return e !== undefined && t.passed + t.failed === e.in_scope && SKIPS.every((reason) => t.skipped[reason] === e.skipped[reason]);
  };
  const countsMatch = id !== undefined || (!set.differs && tallies.every(matches));
  // KG-3
  const covered = !full || partial || (set.complete ?? true) && set.expected.every((e) => e.in_scope > 0);
  const passed = failures.length === 0 && countsMatch && covered;
  const result = passed ? "pass" : "fail";
  publish({
    schema: "sanguine.kat-report/v1",
    implementation: "blood-wasm32",
    set: set.name,
    source: set.source,
    subset: full ? "full" : "pr",
    partial,
    totals,
    by_parameter_set: tallies.map((t) => {
      const e = expectedOf(t.profile);
      return { ...t, expected: e && { in_scope: e.in_scope, skipped: e.skipped } };
    }),
    counts_match: countsMatch,
    failures,
    result,
  }, values.report);
  console.error(`kat: ${set.name}: passed ${totals.passed}, failed ${totals.failed}, skipped ${totals.skipped_by_scope}, result ${result}`);
  return passed;
}

if (import.meta.main) main("kat", kat);
