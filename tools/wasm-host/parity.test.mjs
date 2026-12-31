// The parity run (RFC-0016, "Wasm replay"; RFC-0017). Both programs run in this process, so that one set of counters covers
// the whole run. Needs sanguine.wasm at the repository root, or its path in SANGUINE_WASM, and the vectors of `tools/vectors fetch`.
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { after, test } from "node:test";
import { check, replay } from "./check.mjs";
import { CannotRun } from "./cli.mjs";
import { kat } from "./kat.mjs";
import { Sanguine, StatusError, calls } from "./sanguine.mjs";
import { CATALOGUE, frame, parseRecord, unframe } from "./trace.mjs";

process.chdir(resolve(import.meta.dirname, "../.."));
const wasm = process.env.SANGUINE_WASM ?? "sanguine.wasm";
const module = new WebAssembly.Module(readFileSync(wasm));
const scratch = mkdtempSync(join(tmpdir(), "parity-"));
after(() => rmSync(scratch, { recursive: true }));

const lock = JSON.parse(readFileSync("vectors/acvp.lock.json", "utf8"));
const vein = JSON.parse(readFileSync("vectors/shrincs/manifest.json", "utf8"));
const golden = JSON.parse(readFileSync("vectors/golden/manifest.json", "utf8")).files.filter((f) => f.tier === "pr").map((f) => `vectors/golden/${f.path}`);
const linesOf = (path) => readFileSync(path, "utf8").trimEnd().split("\n");
const goldenLines = golden.flatMap(linesOf);

let files = 0;
function run(program, ...args) {
  const path = join(scratch, `report-${files++}`);
  const passed = program(...[[...args, "--report", path]]);
  const text = readFileSync(path, "utf8");
  return { passed, text, report: JSON.parse(text) };
}
const runKat = (dir, ...args) => run(kat, dir, "--module", wasm, ...args);
const runCheck = (...args) => run(check, wasm, ...args);

// OB-1: a report has no input or output bytes. Digests of the sources are not of the inputs.
const hasBytes = (text) => /[0-9a-f]{33,}/.test(text.replace(/"(commit|sha256)":"[0-9a-f]+"/g, ""));

test("wasm.parity.kat: the pull-request subset passes with the counts of the lock files", () => {
  const sets = lock.sets.filter((s) => !s.name.startsWith("HMAC-")); // the module has no export for HMAC
  assert.equal(sets.length, 14);
  for (const set of sets) {
    const { passed, text, report } = runKat(`vectors/cache/${set.name}`, "--subset", "pr");
    const cases = set.expected.filter((e) => set.pull_request.includes(e.parameter_set)).reduce((n, e) => n + e.in_scope, 0);
    assert.ok(cases > 0);
    assert.deepEqual([passed, report.implementation, report.totals.passed, report.totals.failed, report.counts_match, report.by_parameter_set.length], [true, "blood-wasm32", cases, 0, true, set.pull_request.length], set.name);
    assert.ok(!hasBytes(text));
  }
  const cases = vein.expected.reduce((n, e) => n + e.pull_request, 0);
  assert.ok(cases > 0);
  const runs = [1, 2].map(() => runKat("vectors/shrincs", "--subset", "pr"));
  assert.deepEqual([runs[0].passed, runs[0].report.totals.passed, runs[0].report.totals.failed, runs[0].report.counts_match], [true, cases, 0, true]);
  assert.equal(runs[1].text, runs[0].text);
  assert.ok(!hasBytes(runs[0].text));
});

test("wasm.parity.traces: every golden record of the tier replays without a mismatch, and every point has records", () => {
  const runs = [1, 2].map(() => runCheck("vectors/golden/", "--tier", "pr", "--coverage", "all"));
  const [{ passed, text, report }] = runs;
  const counts = Object.fromEntries(CATALOGUE.map(([point]) => [point, 0]));
  for (const line of goldenLines) counts[JSON.parse(line).point]++;
  assert.deepEqual([passed, report.target, report.mismatch_total, report.coverage.missing, report.constants.checked], [true, "wasm32", 0, [], false]);
  assert.deepEqual(Object.fromEntries(report.points.map((p) => [p.point, p.records])), counts);
  assert.equal(report.points.length, 49);
  assert.ok(report.points.every((p) => p.records > 0 && p.bound && p.mismatches === 0));
  assert.equal(runs[1].text, text);
  assert.ok(!hasBytes(text));
});

test("wasm.exports.coverage: the parity run calls every export of the module", () => {
  const names = WebAssembly.Module.exports(module).map((e) => e.name).filter((name) => name.startsWith("sg_"));
  assert.equal(names.length, 22);
  assert.deepEqual(names.filter((name) => !(calls[name] > 0)), []);
  assert.equal(calls.sg_session_free, calls.sg_session_new);
});

test("check: without the records of one point the coverage names it", () => {
  const dir = join(scratch, "golden");
  cpSync("vectors/golden", dir, { recursive: true });
  for (const point of ["marrow.draws", "shrincs.sign"]) {
    for (const path of golden) writeFileSync(join(dir, path.split("/").at(-1)), linesOf(path).filter((l) => !l.includes(`"point":"${point}"`)).join("\n").concat("\n"));
    const { passed, report } = runCheck(dir, "--tier", "pr", "--coverage", "all");
    assert.deepEqual([passed, report.mismatch_total, report.coverage.missing], [false, 0, [point]]);
  }
});

// The records of one golden case, with a change.
const parsed = goldenLines.map((l) => parseRecord(Buffer.from(l)));
const host = new Sanguine(module);
const replayAll = (records) => {
  const script = {};
  const results = records.map((r) => replay((f) => f(host), r, script));
  script.replay?.end();
  return results;
};
const first = (pick) => {
  const r = parsed.find(pick);
  return { ...r, input: { ...r.input }, output: { ...r.output } };
};
const flip = (bytes, at = 0) => Buffer.from(bytes.map((b, i) => (i === at ? b ^ 1 : b)));
const outcome = (name) => ({ kind: "outcome", outcome: name });
// The module with other answers of some exports.
const broken = (methods) => new Proxy(host, { get: (o, name) => methods[name] ?? o[name].bind(o) });

test("check: a refusal is compared by its name, for every refusal of the golden records", () => {
  const refused = parsed.filter((r) => r.expect !== undefined && r.expect !== "false");
  assert.deepEqual([...new Set(refused.map((r) => r.expect))].sort(), ["CiphertextLength", "ContextLength", "DecapsKeyHash", "EncapsKeyModulus", "PublicKeyLength", "SecretKeyLength", "SignatureLength", "StructureDepth"]);
  for (const r of refused) assert.deepEqual(replayAll([r, { ...r, expect: "StructureShape" }]), [undefined, outcome(r.expect)]);
  // Two entries in the log are no refusal that a record can expect.
  assert.deepEqual(replay((f) => f(broken({ assayDrain: (...args) => 2 * host.assayDrain(...args) })), refused[0]), outcome("refusals: 2"));
  // An accepted input is no refusal.
  for (const point of ["mlkem.encaps", "mlkem.decaps", "mldsa.verify", "slh.verify", "shrincs.verify", "shrincs.keygen"]) {
    const good = first((r) => r.point === point && r.expect === undefined && !r.profile.startsWith("TOY"));
    assert.deepEqual(replayAll([{ ...good, output: {}, expect: "PublicKeyLength" }]), [outcome("completed")], point);
  }
});

test("check: a record of a session-driven point differs by its member or by its path", () => {
  const keygen = first((r) => r.point === "shrincs.keygen" && r.expect === undefined);
  assert.equal(replayAll([{ ...keygen, output: { ...keygen.output, sk: flip(keygen.output.sk, 7) } }])[0].offset, 7);
  assert.throws(() => replayAll([{ ...keygen, input: { ...keygen.input, seed: Buffer.alloc(47) } }]), /in\.seed has 47 bytes/);

  const stateful = first((r) => r.point === "shrincs.sign" && r.output.stateful === 1);
  const with_ = (r, input, output) => replayAll([{ ...r, input: { ...r.input, ...input }, output: { ...r.output, ...output } }])[0];
  assert.equal(with_(stateful, {}, {}), undefined);
  assert.deepEqual(with_(stateful, {}, { stateful: 0 }), outcome("stateful"));
  assert.deepEqual(with_(stateful, { counter: 256 }, {}), outcome("stateless"));
  assert.deepEqual(with_(stateful, { counter: undefined }, {}), outcome("stateless"));
  assert.deepEqual(with_(stateful, { sk: flip(stateful.input.sk, 81) }, {}), outcome("SecretKeyInconsistent"));
  assert.equal(with_(stateful, { msg: Buffer.from("another") }, {}).member, "sig");
  // Without random bytes the draw is `pk_seed`.
  const stateless = first((r) => r.point === "shrincs.sign" && r.output.stateful === 0);
  assert.equal(with_(stateless, { opt_rand: stateless.input.opt_rand ? undefined : Buffer.alloc(16, 9) }, {}).member, "sig");

  const draws = first((r) => r.point === "marrow.draws" && r.profile === "ML-KEM-512" && r.input.op === "keygen");
  const altered = (...words) => with_(draws, {}, { draws: Buffer.concat(words.map((n) => Buffer.from([0, 0, 0, n]))) });
  assert.equal(altered(1, 32, 2, 32), undefined);
  assert.deepEqual(altered(1, 32), outcome("draws: exhausted"));
  assert.deepEqual(altered(2, 32, 1, 32), outcome("draws: mismatch"));
  assert.deepEqual(altered(1, 32, 2, 32, 3, 32), outcome("draws: segments are left"));
  assert.throws(() => altered(1), /not 8 for each draw/);
  assert.throws(() => altered(12, 32), /the draw 12/);
  assert.throws(() => with_(draws, { op: "seal" }, {}), /outside the range/);
  for (const op of ["seal_vein_stateful", "seal_vein_stateless"]) {
    const r = first((r) => r.point === "marrow.draws" && r.input.op === op);
    assert.notEqual(with_(r, { op: op === "seal_vein_stateful" ? "seal_vein_stateless" : "seal_vein_stateful" }, {}), undefined);
  }
});

const script = (number) => parsed.filter((r) => r.suite === "signer" && r.case === number);
const altered = (records, index, output) => records.map((r, i) => (i === index ? { ...r, output } : r));

test("check: a signer script is compared event by event", () => {
  const lost = script(0);
  assert.deepEqual(lost.map((r) => r.input.event), ["enroll", "request", "lose", "enroll", "request"]);
  const clean = [undefined, undefined, undefined, undefined, undefined];
  assert.deepEqual(replayAll(lost), clean);
  assert.deepEqual(replayAll(altered(lost, 4, { path: "stateful", counter: 1, reservation: "reserved" })), clean.with(4, outcome("stateless")));
  assert.deepEqual(replayAll(altered(lost, 4, { ...lost[4].output, reason: "exhausted" })), clean.with(4, { kind: "value", member: "reason" }));
  assert.deepEqual(replayAll(altered(lost, 1, { ...lost[1].output, counter: 3 })), clean.with(1, { kind: "value", member: "counter" }));
  assert.deepEqual(replayAll(altered(lost, 1, { path: "stateless", reason: "missing" })), clean.with(1, outcome("stateful")));
  assert.deepEqual(replayAll(altered(lost, 3, { ...lost[3].output, peek: 1 })), clean.with(3, { kind: "value", member: "peek" }));
  const moved = script(4);
  const seek = moved.findIndex((r) => r.input.event === "seek");
  assert.deepEqual(replayAll(altered(moved, seek, { ...moved[seek].output, moved: 0 }))[seek], { kind: "value", member: "moved" });
  assert.throws(() => replayAll(lost.slice(1)), /request before the enroll of key 0/);
  assert.throws(() => replayAll([lost[0], { ...lost[1], profile: "ShrincsPlusRef" }]), /two profiles/);
  assert.throws(() => check([wasm, "vectors/golden/signer.ndjson", "--signer", "layer"]), /--signer layer/);
});

test("check: a counter that serves twice and a signature that does not verify are found", () => {
  const [enroll, request] = script(0);
  const results = (methods) => {
    const shared = {};
    return [enroll, request, request].map((r) => replay((f) => f(broken(methods)), r, shared));
  };
  const forgets = { sealVein: (...args) => ({ ...host.sealVein(...args), counter: 0n }) };
  assert.deepEqual(results(forgets)[2], outcome("repeated_counter"));
  assert.deepEqual(results({ verify: () => false })[1], outcome("false"));
});

test("check: a module that answers a signature or its draws wrongly is found", () => {
  const sealed = (change) => ({ sealVein: (...args) => { const s = host.sealVein(...args); return { ...s, ...change(s) }; } });
  const one = (r, methods) => replay((f) => f(broken(methods)), r);
  const [stateful, stateless] = [1, 0].map((n) => first((r) => r.point === "shrincs.sign" && r.output.stateful === n));
  assert.deepEqual(one(stateful, sealed((s) => ({ counter: s.counter + 1n }))), outcome("another counter"));
  assert.deepEqual(one(stateless, sealed(() => ({ path: 2 }))), outcome("uncertain"));
  assert.deepEqual(one(stateful, { veinFault: () => false }), outcome("not moved"));
  // Only the status -67 is the refusal of a depth that the interface cannot pass on.
  const deep = first((r) => r.point === "shrincs.keygen" && r.input.depth > 255);
  const other = () => { throw new StatusError("sg_keygen_vein", -4); };
  assert.throws(() => one(deep, { keygenVein: other }), StatusError);
  assert.deepEqual(one(deep, { keygenVein: () => {} }), outcome("completed"));
  const shifted = (h, out) => {
    const written = host.marrowLog(h, out);
    out[24]++; // the offset of the second draw
    return written;
  };
  const keygen = first((r) => r.point === "marrow.draws" && r.profile === "ML-KEM-512" && r.input.op === "keygen");
  assert.deepEqual(one(keygen, { marrowLog: shifted }), outcome("draws: an offset is no running sum"));
});

test("trace: optional members are written all or not at all", () => {
  const [a, b, c] = [Buffer.from([1]), Buffer.alloc(0), Buffer.from([2, 3])];
  assert.deepEqual(unframe(["a", "b", "c"], frame({ a, b, c }), ["b", "c"]), { a, b, c });
  assert.deepEqual(unframe(["a", "b", "c"], frame({ a }), ["b", "c"]), { a });
  assert.throws(() => unframe(["a", "b", "c"], frame({ a, b }), ["b", "c"]), CannotRun);
});

test("check: after a trap the rest of a signer script is not replayed", () => {
  const shared = {};
  const [enroll, request] = script(0);
  assert.equal(replay((f) => f(host), enroll, shared), undefined);
  shared.replay.end();
  assert.deepEqual(replay(() => undefined, request, shared), outcome("trap"));
  assert.deepEqual(replay((f) => f(host), request, shared), outcome("trap"));
});

// `vectors/shrincs` with changes to the records of the first file of the tier.
function veinCopy(change) {
  const dir = join(mkdtempSync(join(scratch, "vein-")), "shrincs");
  cpSync("vectors/shrincs", dir, { recursive: true, filter: (path) => !/\/(reference|\.)/.test(path) });
  const path = join(dir, vein.files.find((f) => f.tier === "pr" && f.path.endsWith("baseline.ndjson")).path.split("/").at(-1));
  writeFileSync(path, change(linesOf(path).map((l) => JSON.parse(l))).map((r) => `${JSON.stringify(r)}\n`).join(""));
  return dir;
}

test("kat: a missing SHRINCS record makes the counts differ, and a changed one is a failure with its case", () => {
  const removed = runKat(veinCopy((records) => records.toSpliced(40, 1)));
  assert.deepEqual([removed.passed, removed.report.totals.failed, removed.report.counts_match], [false, 0, false]);

  const digits = (text, at) => `${text.slice(0, at)}${text[at] === "0" ? "1" : "0"}${text.slice(at + 1)}`;
  const failures = (point, pick, change) => {
    let number;
    const dir = veinCopy((records) => {
      const r = records.find((r) => r.point === point && pick(r));
      number = r.case;
      change(r);
      return records;
    });
    const { passed, report } = runKat(dir, "--case", String(number));
    assert.deepEqual([passed, report.failures.length, report.failures[0].case, report.failures[0].tg_id], [false, 1, number, undefined]);
    assert.ok(report.failures[0].reproduce.endsWith(` --case ${number}`));
    return [report.failures[0].reason, report.failures[0].member];
  };
  const plain = (r) => r.expect === undefined;
  assert.deepEqual(failures("shrincs.sign", plain, (r) => (r.out.sig = digits(r.out.sig, 200))), ["mismatch", "sig"]);
  assert.deepEqual(failures("shrincs.sign", (r) => r.out.stateful === 1, (r) => (r.out.stateful = 0)), ["mismatch", "stateful"]);
  assert.deepEqual(failures("shrincs.sign", plain, (r) => (r.in.sk = digits(r.in.sk, 160))), ["rejected", "SecretKeyInconsistent"]);
  assert.deepEqual(failures("shrincs.keygen", plain, (r) => (r.in.depth = 0)), ["rejected", "StructureDepth"]);
  assert.deepEqual(failures("shrincs.keygen", plain, (r) => Object.assign(r, { out: {}, expect: "StructureDepth" })), ["mismatch", "expect"]);
  assert.deepEqual(failures("shrincs.verify", plain, (r) => (r.in.sig = digits(r.in.sig, 60))), ["mismatch", "valid"]);
  assert.deepEqual(failures("shrincs.verify", (r) => r.expect !== undefined, (r) => Object.assign(r, { out: { valid: 1 }, expect: undefined })), ["mismatch", "valid"]);
  assert.throws(() => runKat("vectors/shrincs", "--case", "999999"), /no such case/);
});

test("kat: a full run of the SHRINCS vectors needs both profiles", () => {
  const dir = join(mkdtempSync(join(scratch, "vein-")), "shrincs");
  cpSync("vectors/shrincs/manifest.json", join(dir, "manifest.json"));
  const record = linesOf("vectors/shrincs/baseline.ndjson").find((l) => l.includes('"shrincs.keygen"') && l.includes('"expect"'));
  writeFileSync(join(dir, "one.ndjson"), `${record}\n`);
  const manifest = (expected) => writeFileSync(join(dir, "manifest.json"), JSON.stringify({ ...vein, files: [{ path: "vectors/shrincs/one.ndjson", tier: "pr", records: 1 }], expected }));
  const one = { parameter_set: "SHRINCS", in_scope: 1, pull_request: 1 };
  for (const expected of [[one], [one, { parameter_set: "ShrincsPlusRef", in_scope: 0, pull_request: 0 }]]) {
    manifest(expected);
    const { passed, report } = runKat(dir, "--subset", "full");
    assert.deepEqual([passed, report.totals.passed, report.counts_match, report.result], [false, 1, true, "fail"]);
    assert.equal(runKat(dir).passed, true);
  }
  // The totals of the profiles are right, the count of the file is not.
  writeFileSync(join(dir, "manifest.json"), JSON.stringify({ ...vein, files: [{ path: "vectors/shrincs/one.ndjson", tier: "pr", records: 2 }], expected: [one] }));
  const { passed, report } = runKat(dir);
  assert.deepEqual([passed, report.totals.passed, report.counts_match], [false, 1, false]);
});
