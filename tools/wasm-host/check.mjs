#!/usr/bin/env node
// Replays the trace records of the Lean model through the Wasm module (RFC-0016).
// Usage: check.mjs sanguine.wasm INPUT... [--tier pr|nightly] [--coverage suite|all] [--point ID] [--case N] [--report FILE]
// Exit: 0 no mismatch and coverage satisfied, 1 otherwise, 2 could not run.
import { existsSync, readdirSync, statSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { CannotRun, choice, firstDifference, loadModule, main, publish, readInput, readJson, scan } from "./cli.mjs";
import { StatusError } from "./sanguine.mjs";
import { CATALOGUE, SUITES, emits, membersOf, parseRecord } from "./trace.mjs";

// The identifiers of `sg_trace_point` that the module serves, and for a transform the selectors of `sg_ntt`. The
// points of the schemes join with their exports. All outputs are bytes.
const POINTS = {
  "hash.sha256.compress": { id: 101 },
  "hash.sha512.compress": { id: 102 },
  "hash.keccak.f1600": { id: 103 },
  "hash.shake.squeeze": { id: 104 },
  "ntt.3329.forward": { id: 201, ntt: [1, 1] },
  "ntt.3329.inverse": { id: 202, ntt: [1, 2] },
  "ntt.3329.multiply": { id: 203, ntt: [1, 3] },
  "ntt.8380417.forward": { id: 204, ntt: [2, 1] },
  "ntt.8380417.inverse": { id: 205, ntt: [2, 2] },
};

const INVALID_ARGUMENT = -67;
const SHORT_BUFFER = -65;

const outputNames = (point) => membersOf(CATALOGUE.find(([name]) => name === point)[2]).map((m) => m.name);

function u32(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32LE(n);
  return b;
}

function u64(n) {
  const b = Buffer.alloc(8);
  b.writeBigUInt64LE(BigInt(n));
  return b;
}

// The members of `in` in ascending order of their names, each with its length before it.
const frame = (members) =>
  Buffer.concat(Object.keys(members).sort().flatMap((name) => {
    const value = typeof members[name] === "number" ? u64(members[name]) : members[name];
    return [u32(value.length), value];
  }));

function unframe(names, bytes) {
  const members = {};
  let at = 0;
  for (const name of [...names].sort()) {
    const length = at + 4 <= bytes.length ? bytes.readUInt32LE(at) : Infinity;
    if (at + 4 + length > bytes.length) throw new CannotRun("the module wrote a malformed record");
    members[name] = bytes.subarray(at + 4, at + 4 + length);
    at += 4 + length;
  }
  if (at !== bytes.length) throw new CannotRun("the module wrote a malformed record");
  return members;
}

// The framed output. The size of the recorded output is right unless the record and the module disagree about it.
function tracePoint(host, id, input, size) {
  const out = Buffer.alloc(size);
  try {
    return out.subarray(0, host.tracePoint(id, 0, input, out));
  } catch (e) {
    if (!(e instanceof StatusError) || e.code !== SHORT_BUFFER || e.required <= size) throw e;
    return tracePoint(host, id, input, e.required);
  }
}

// The outputs of the module: from `sg_trace_point`, and for a transform a second time from `sg_ntt`.
function run(host, r) {
  const { id, ntt } = POINTS[r.point];
  // `total` sizes the buffer, so it must be the length of the recorded output.
  if (r.point === "hash.shake.squeeze" && r.output.out?.length !== r.input.total) throw new CannotRun("out.out does not have in.total bytes");
  const names = outputNames(r.point);
  const results = [unframe(names, tracePoint(host, id, frame(r.input), frame(r.output).length))];
  if (ntt) {
    const [first, second] = Object.keys(r.input).sort().map((name) => r.input[name]);
    const coefficients = Buffer.from(first);
    host.ntt(...ntt, coefficients, second);
    results.push({ [names[0]]: coefficients });
  }
  return results;
}

/** The difference between a record and the module, or undefined (CK-1, CK-2, CK-4). `withHost` is what `loadModule` gives. */
export function replay(withHost, r) {
  if (!Object.hasOwn(POINTS, r.point)) return { kind: "unbound" };
  let results;
  try {
    results = withHost((host) => run(host, r));
  } catch (e) {
    // TP-2: the record violates a precondition.
    if (e instanceof StatusError && e.code === INVALID_ARGUMENT) throw new CannotRun("the input is outside the range of the function");
    throw e;
  }
  if (!results) return { kind: "outcome", outcome: "trap" };
  if (r.expect !== undefined) return { kind: "outcome", outcome: "completed" };
  for (const actual of results)
    for (const name of outputNames(r.point)) {
      const [e, a] = [r.output[name], actual[name]];
      const offset = firstDifference(e, a);
      if (offset >= 0) return { kind: "bytes", member: name, offset, expected_len: e.length, actual_len: a.length };
    }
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

// Calls `each` with every record of a file and its line number. `seed` is the seed of the case.
function readRecords(file, each) {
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
      if (id !== current) {
        if (finished.has(id)) throw new CannotRun(`the records of case ${r.case} are not contiguous`); // TR-6
        finished.add(id);
        [current, seed] = [id, r.seed];
      } else if (r.seed !== undefined) throw new CannotRun("a seed after the first record of a case");
      each({ ...r, seed }, line);
    } catch (e) {
      if (e instanceof CannotRun) throw new CannotRun(`${file}:${line}: ${e.message}`);
      throw e;
    }
  }
}

export function check(args) {
  const { operands: [module, ...inputs], values } = scan(args, ["tier", "coverage", "point", "case", "report"]);
  if (inputs.length === 0) throw new CannotRun("expected a module and at least one input");
  const tier = choice(values, "tier", "pr", "nightly");
  const coverage = choice(values, "coverage", "suite", "all");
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
  const inputCounts = inputs.map((input, i) => {
    const before = { ...total };
    for (const file of files[i])
      readRecords(file, (r, line) => {
        if ((onlyCase !== undefined && Number(onlyCase) !== r.case) || (onlyPoint !== undefined && onlyPoint !== r.point)) return;
        if (r.seed !== undefined) seeds.set(`${r.suite} ${r.seed}`, { suite: r.suite, seed: r.seed });
        const difference = replay(withHost, r);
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
    points: [...points].map(([point, count]) => ({ point, ...count, bound: Object.hasOwn(POINTS, point) })),
    coverage: { mode: partial ? "none" : coverage, missing },
    constants: { checked: false, differences: [] },
    mismatch_total: total.mismatches,
    mismatches,
    result: passed ? "pass" : "fail",
  }, values.report);
  return passed;
}

if (import.meta.main) main("check", check);
