#!/usr/bin/env node
// Replays the trace records of the Lean model through the Wasm module (RFC-0016).
// Usage: check.mjs sanguine.wasm INPUT... [--tier pr|nightly] [--coverage suite|all] [--point ID] [--case N] [--signer seal] [--report FILE]
// Exit: 0 no mismatch and coverage satisfied, 1 otherwise, 2 could not run.
import { existsSync, readdirSync, statSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { CannotRun, choice, firstDifference, loadModule, main, publish, readInput, readJson, scan } from "./cli.mjs";
import { PROFILES, StatusError } from "./sanguine.mjs";
import { Outcome, SESSION_POINTS, SignerScript, replayRefusal, replaySession } from "./session.mjs";
import { CATALOGUE, SUITES, emits, frame, membersOf, needsProfile, parseRecord, u64, unframe } from "./trace.mjs";

// The identifiers of `sg_trace_point`, and for a transform the selectors of `sg_ntt`. The other four points of the
// catalogue go through a session.
export const POINTS = {
  "hash.sha256.compress": { id: 101 },
  "hash.sha512.compress": { id: 102 },
  "hash.keccak.f1600": { id: 103 },
  "hash.shake.squeeze": { id: 104 },
  "ntt.3329.forward": { id: 201, ntt: [1, 1] },
  "ntt.3329.inverse": { id: 202, ntt: [1, 2] },
  "ntt.3329.multiply": { id: 203, ntt: [1, 3] },
  "ntt.8380417.forward": { id: 204, ntt: [2, 1] },
  "ntt.8380417.inverse": { id: 205, ntt: [2, 2] },
  ...numbered(301, "mlkem.sample_ntt mlkem.sample_cbd mlkem.kpke.keygen mlkem.kpke.encrypt mlkem.kpke.decrypt mlkem.keygen mlkem.encaps mlkem.decaps"),
  ...numbered(401, "mldsa.expand_a mldsa.expand_s mldsa.expand_mask mldsa.sample_in_ball mldsa.power2round mldsa.decompose mldsa.make_hint mldsa.use_hint mldsa.keygen mldsa.sign mldsa.verify"),
  ...numbered(501, "slh.wots.chain slh.wots.pkgen slh.wots.pk_from_sig slh.xmss.node slh.xmss.pk_from_sig slh.fors.node slh.fors.pk_from_sig slh.ht.verify slh.keygen slh.sign slh.verify"),
  ...numbered(601, "shrincs.wotsc.grind shrincs.wotsc.pk_from_sig shrincs.fxmss.node shrincs.fxmss.pk_from_sig shrincs.leaf_select shrincs.verify"),
};
const SCRIPT = "shrincs.signer.step";
const isBound = (point) => Object.hasOwn(POINTS, point) || SESSION_POINTS.includes(point) || point === SCRIPT;

function numbered(first, names) {
  return Object.fromEntries(names.split(" ").map((name, i) => [name, { id: first + i }]));
}

// The profiles of a record and the test-only records, which no other export takes.
export const CODES = {
  ...PROFILES,
  "TOY-SLH-SHA2-16": 0x10001,
  "TOY-SLH-SHA2-24": 0x10002,
  "TOY-SLH-SHA2-32": 0x10003,
  "TOY-SLH-SHAKE-16": 0x10004,
  "TOY-SLH-SHAKE-24": 0x10005,
  "TOY-SLH-SHAKE-32": 0x10006,
};

const INVALID_ARGUMENT = -67;
const SHORT_BUFFER = -65;

const describe = (point, side) => membersOf(CATALOGUE.find(([name]) => name === point)[side]);
const namesOf = (point, side) => describe(point, side).map((m) => m.name);

// The framed output. The size of the recorded output is right unless the record and the module disagree about it.
function tracePoint(host, id, profile, input, size) {
  const out = Buffer.alloc(size);
  try {
    return out.subarray(0, host.tracePoint(id, profile, input, out));
  } catch (e) {
    if (!(e instanceof StatusError) || e.code !== SHORT_BUFFER || e.required <= size) throw e;
    return tracePoint(host, id, profile, input, e.required);
  }
}

// The outputs of the module: from `sg_trace_point`, and for a transform a second time from `sg_ntt`.
function runPoint(host, r) {
  const { id, ntt } = POINTS[r.point];
  // `total` sizes the buffer, so it must be the length of the recorded output.
  if (r.point === "hash.shake.squeeze" && r.output.out?.length !== r.input.total) throw new CannotRun("out.out does not have in.total bytes");
  const profile = needsProfile(r.point) ? CODES[r.profile] : 0;
  if (profile === undefined) throw new CannotRun(`${r.profile} is no known profile`);
  const outputs = describe(r.point, 2);
  const names = outputs.map((m) => m.name);
  const input = Object.fromEntries(namesOf(r.point, 1).map((name) => [name, r.input[name]]));
  const written = tracePoint(host, id, profile, frame(input), frame(r.output).length);
  // The two functions that can give nothing write nothing.
  if (written.length === 0) throw new Outcome("false");
  const results = [unframe(names, written, outputs.filter((m) => m.optional).map((m) => m.name))];
  if (ntt) {
    const [first, second] = Object.keys(r.input).sort().map((name) => r.input[name]);
    const coefficients = Buffer.from(first);
    host.ntt(...ntt, coefficients, second);
    results.push({ [names[0]]: coefficients });
  }
  return results;
}

// The results of a record, each of which must equal its outputs. `script` holds the session of a signer script.
function run(host, r, script) {
  if (r.expect !== undefined && r.expect !== "false") return replayRefusal(host, r);
  if (r.point === SCRIPT) return [(script.replay ??= new SignerScript(host, r.profile)).step(r)];
  if (SESSION_POINTS.includes(r.point)) return [replaySession(host, r)];
  const results = runPoint(host, r);
  // A verdict is an integer here and the word `false` in a negative record.
  if (r.expect === "false" && results[0].valid?.equals(u64(0))) throw new Outcome("false");
  return results;
}

/** The difference between a record and the module, or undefined (CK-1, CK-2, CK-4). `withHost` is what `loadModule` gives, and `script` an object that the events of one signer script share. */
export function replay(withHost, r, script = {}) {
  if (!isBound(r.point)) return { kind: "unbound" };
  if (script.trapped) return { kind: "outcome", outcome: "trap" };
  let results;
  try {
    results = withHost((host) => run(host, r, script));
  } catch (e) {
    if (e instanceof Outcome) return e.outcome === r.expect ? undefined : { kind: "outcome", outcome: e.outcome };
    // TP-2: the record violates a precondition.
    if (e instanceof StatusError && e.code === INVALID_ARGUMENT) throw new CannotRun("the input is outside the range of the function");
    throw e;
  }
  if (!results) {
    script.trapped = true;
    return { kind: "outcome", outcome: "trap" };
  }
  if (r.expect !== undefined) return { kind: "outcome", outcome: "completed" };
  for (const actual of results)
    for (const { name, kind } of describe(r.point, 2)) {
      const difference = compare(kind, r.output[name], actual[name]);
      if (difference) return { kind: kind === "bytes" ? "bytes" : "value", member: name, ...difference };
    }
}

// `expected` comes from a record, and `actual` from the module, which writes an integer as 8 bytes.
function compare(kind, expected, actual) {
  if (kind !== "bytes") {
    const value = actual instanceof Uint8Array ? actual.length === 8 && Number(actual.readBigUInt64LE()) : actual;
    return expected === value ? undefined : {};
  }
  const offset = firstDifference(expected, actual);
  return offset < 0 ? undefined : { offset, expected_len: expected.length, actual_len: actual.length };
}

// The trace files that an input stands for.
function expand(input, tier) {
  if (input === "-") return [input];
  if (!existsSync(input)) throw new CannotRun(`${input}: not found`);
  if (!statSync(input).isDirectory()) return basename(input) === "manifest.json" ? manifestFiles(input, tier) : [input];
  const manifest = join(input, "manifest.json");
  if (existsSync(manifest)) return manifestFiles(manifest, tier);
  const files = readdirSync(input).filter((name) => name.endsWith(".ndjson")).sort().map((name) => join(input, name));
  if (files.length === 0) throw new CannotRun(`${input}: no trace file`);
  return files;
}

// No export returns the loop bounds of the library, so the constants of the manifest are not compared.
function manifestFiles(path, tier) {
  const manifest = readJson(path);
  if (manifest?.schema !== "sanguine.vectors/v1" || manifest.kind !== "golden" || !Array.isArray(manifest.files)) throw new CannotRun(`${path}: not a manifest of kind golden`);
  if (!manifest.files.every((f) => typeof f?.path === "string" && ["pr", "nightly"].includes(f.tier))) throw new CannotRun(`${path}: malformed file entry`);
  const files = manifest.files.filter((f) => f.tier === "pr" || tier === "nightly").map((f) => join(dirname(path), f.path));
  if (files.length === 0) throw new CannotRun(`${path}: no file of the tier ${tier}`);
  return files;
}

/** Calls `each` with every record of a file, its line number and whether it is the first of its case. `seed` is the seed of the case. */
export function readRecords(file, each) {
  const bytes = readInput(file);
  if (bytes.length === 0) throw new CannotRun(`${file}:1: no record`);
  const finished = new Set();
  let current;
  let seed;
  for (let start = 0, line = 1; start < bytes.length; line++) {
    try {
      const end = bytes.indexOf(10, start);
      if (end < 0) throw new CannotRun("the line does not end with a line feed");
      const r = parseRecord(bytes.subarray(start, end));
      start = end + 1;
      const id = `${r.suite} ${r.case}`;
      const first = id !== current;
      if (first) {
        if (finished.has(id)) throw new CannotRun(`the records of case ${r.case} are not contiguous`); // TR-6
        finished.add(id);
        [current, seed] = [id, r.seed];
      } else if (r.seed !== undefined) throw new CannotRun("a seed after the first record of a case");
      each({ ...r, seed }, line, first);
    } catch (e) {
      if (e instanceof CannotRun) throw new CannotRun(`${file}:${line}: ${e.message}`);
      throw e;
    }
  }
}

export function check(args) {
  const { operands: [module, ...inputs], values } = scan(args, ["tier", "coverage", "point", "case", "signer", "report"]);
  if (inputs.length === 0) throw new CannotRun("expected a module and at least one input");
  const tier = choice(values, "tier", "pr", "nightly");
  const coverage = choice(values, "coverage", "suite", "all");
  choice(values, "signer", "seal"); // mode `layer` needs the store alone, which no export gives
  const { point: onlyPoint, case: onlyCase } = values;
  if (onlyPoint !== undefined && !CATALOGUE.some(([name]) => name === onlyPoint)) throw new CannotRun(`--point ${onlyPoint}: not in the catalogue`);
  if (onlyCase !== undefined && !/^\d+$/.test(onlyCase)) throw new CannotRun(`--case ${onlyCase}: expected a number`);
  const files = inputs.map((input) => expand(input, tier));
  const withHost = loadModule(module);

  const zero = () => ({ records: 0, mismatches: 0 });
  const points = new Map(CATALOGUE.map(([name]) => [name, zero()]));
  const suites = new Map(SUITES.map((name) => [name, zero()]));
  const total = zero();
  const seeds = new Map();
  const mismatches = [];
  const reproduce = (r, file) => {
    const program = `node tools/wasm-host/check.mjs ${module}`;
    return r.seed === undefined
      ? `${program} ${file} --case ${r.case} --point ${r.point}`
      : `sanguine-spec gen --suite ${r.suite} --seed ${r.seed} --count ${r.case + 1} | ${program} - --case ${r.case}`;
  };
  let script = {};
  const endScript = () => {
    if (!script.trapped) script.replay?.end();
    script = {};
  };
  const inputCounts = inputs.map((input, i) => {
    const before = { ...total };
    for (const file of files[i])
      readRecords(file, (r, line, first) => {
        if (first) endScript();
        if ((onlyCase !== undefined && Number(onlyCase) !== r.case) || (onlyPoint !== undefined && onlyPoint !== r.point)) return;
        if (r.seed !== undefined) seeds.set(`${r.suite} ${r.seed}`, { suite: r.suite, seed: r.seed });
        const difference = replay(withHost, r, script);
        for (const count of [points.get(r.point), suites.get(r.suite), total]) {
          count.records++;
          if (difference) count.mismatches++;
        }
        if (difference && mismatches.length < 64)
          mismatches.push({ file, line, suite: r.suite, case: r.case, seed: r.seed, point: r.point, profile: r.profile, ...difference, reproduce: reproduce(r, file) });
      });
    const records = total.records - before.records;
    console.error(`check: ${input}: records ${records}, mismatches ${total.mismatches - before.mismatches}`);
    return { file: input, records };
  });
  endScript();
  if (total.records === 0) throw new CannotRun("no record is selected");

  const partial = onlyPoint !== undefined || onlyCase !== undefined;
  const expects = (point) => coverage === "all" || SUITES.some((s) => suites.get(s).records > 0 && emits(s, point));
  const missing = partial ? [] : [...points].filter(([name, count]) => count.records === 0 && expects(name)).map(([name]) => name);
  const passed = total.mismatches === 0 && missing.length === 0;
  publish({
    schema: "sanguine.diff-report/v1",
    target: "wasm32",
    inputs: inputCounts,
    seeds: [...seeds.values()],
    suites: [...suites].filter(([, count]) => count.records > 0).map(([suite, count]) => ({ suite, ...count })),
    points: [...points].map(([point, count]) => ({ point, ...count, bound: isBound(point) })),
    coverage: { mode: partial ? "none" : coverage, missing },
    constants: { checked: false, differences: [] },
    mismatch_total: total.mismatches,
    mismatches,
    result: passed ? "pass" : "fail",
  }, values.report);
  return passed;
}

if (import.meta.main) main("check", check);
