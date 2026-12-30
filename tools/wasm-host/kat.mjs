#!/usr/bin/env node
// Runs a directory of official vectors through the Wasm module (RFC-0017).
// Usage: kat.mjs DIR --module sanguine.wasm [--lock FILE] [--subset pr|full] [--parameter-set NAME] [--case ID] [--report FILE]
// Exit: 0 passed, 1 a failed case or a count that differs from the lock file, 2 could not run.
import { basename } from "node:path";
import { CannotRun, choice, firstDifference, loadModule, main, publish, readJson, scan } from "./cli.mjs";

/** A case that fails before its results are compared. */
class Failed extends Error {
  constructor(reason, member) {
    super(reason);
    this.failure = { reason, member };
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
  return algorithm === "ML-DSA" && get(group, "externalMu", (x) => typeof x === "boolean") ? "external_mu" : undefined;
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
// export for HMAC, and the schemes join with their exports.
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

// The first member that differs from the answer. `path` goes before its name in the report.
function mismatch(members, answer, path = "") {
  for (const [name, value] of Object.entries(members)) {
    const offset = typeof value === "number" ? undefined : firstDifference(value, bytesOf(answer, name));
    if (offset === undefined ? value !== numberOf(answer, name) : offset >= 0) return { reason: "mismatch", member: path + name, offset };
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

export function kat(args) {
  const { operands, values } = scan(args, ["module", "lock", "subset", "parameter-set", "case", "report"]);
  if (operands.length !== 1) throw new CannotRun("expected one directory");
  if (values.module === undefined) throw new CannotRun("expected --module FILE");
  const [dir] = operands;
  const full = choice(values, "subset", "pr", "full") === "full";
  const { "parameter-set": only, case: id } = values;
  const set = lockEntry(values.lock ?? "vectors/acvp.lock.json", basename(dir));
  if (set.mode !== undefined || !Object.hasOwn(HASHES, set.algorithm)) throw new CannotRun(`${set.name} has no mapping in this program`);
  if (only !== undefined && !set.expected.some((e) => e.profile === only)) throw new CannotRun(`--parameter-set ${only}: not in the lock entry ${set.name}`);
  const withHost = loadModule(values.module);
  const files = ["prompt", "expectedResults"].map((name) => readJson(`${dir}/${name}.json`));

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

  // KS-1
  const differs = files.flatMap((f) => ["algorithm", "mode", "revision"].filter((member) => f?.[member] !== set[member]))[0];
  const failures = [];
  const runCase = (group, test, answers) => {
    try {
      if (differs) throw missing(differs);
      const skip = classify(set.algorithm, set.mode, group, test);
      if (skip) return { skip };
      if (!answers) throw missing("tgId");
      const answer = listOf(answers, "tests").find((t) => t?.tcId === test.tcId);
      if (!answer) throw missing("tcId");
      const result = withHost((host) => runHash(host, set.algorithm, group, test));
      return { failure: result ? judge(result, answer) : { reason: "fault" } };
    } catch (e) {
      if (e instanceof Failed) return { failure: e.failure };
      throw e;
    }
  };
  required(dir, () => {
    const [groups, answerGroups] = files.map((f) => listOf(f, "testGroups"));
    for (const group of groups) {
      const tgId = numberOf(group, "tgId");
      const name = typeof group.parameterSet === "string" ? group.parameterSet : set.algorithm;
      // A parameter set that the lock entry does not name is run and makes the counts differ.
      if (id === undefined && !selected(name) && (only !== undefined || expectedOf(name))) continue;
      const answers = answerGroups.find((g) => g?.tgId === tgId);
      for (const test of listOf(group, "tests")) {
        const tcId = numberOf(test, "tcId");
        if (id !== undefined && id !== `${tgId}/${tcId}`) continue;
        const { skip, failure } = runCase(group, test, answers);
        const t = tally(name);
        if (skip) t.skipped[skip]++;
        else if (!failure) t.passed++;
        else {
          t.failed++;
          const options = `${values.lock === undefined ? "" : ` --lock ${values.lock}`}${full ? " --subset full" : ""}`;
          const reproduce = `node tools/wasm-host/kat.mjs ${dir} --module ${values.module}${options} --case ${tgId}/${tcId}`;
          failures.push({ tg_id: tgId, tc_id: tcId, parameter_set: name, ...failure, reproduce });
        }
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
  const countsMatch = id !== undefined || tallies.every(matches);
  // KG-3
  const covered = !full || partial || set.expected.every((e) => e.in_scope > 0);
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
