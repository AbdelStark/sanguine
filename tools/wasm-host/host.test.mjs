// Tests of the Node host (RFC-0018). They need sanguine.wasm at the repository root, or its path in SANGUINE_WASM,
// and the vectors of `tools/vectors fetch`.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { after, test } from "node:test";
import { replay } from "./check.mjs";
import { classify } from "./kat.mjs";
import { AbiError, InstanceLost, Sanguine, StatusError } from "./sanguine.mjs";
import { CATALOGUE, frame, parseRecord } from "./trace.mjs";

const root = resolve(import.meta.dirname, "../..");
const wasm = resolve(process.env.SANGUINE_WASM ?? join(root, "sanguine.wasm"));
const module = new WebAssembly.Module(readFileSync(wasm));
const scratch = mkdtempSync(join(tmpdir(), "wasm-host-"));
after(() => rmSync(scratch, { recursive: true }));

const SCHEME_SETS = [
  "ML-KEM-keyGen-FIPS203", "ML-KEM-encapDecap-FIPS203", "ML-DSA-keyGen-FIPS204", "ML-DSA-sigGen-FIPS204", "ML-DSA-sigVer-FIPS204",
  "SLH-DSA-keyGen-FIPS205", "SLH-DSA-sigVer-FIPS205",
];
const HASH_SETS = ["SHA2-256-1.0", "SHA2-512-1.0", "SHA3-256-2.0", "SHA3-512-2.0", "SHAKE-128-1.0", "SHAKE-256-1.0"];
const GOLDEN = ["vectors/golden/hash.ndjson", "vectors/golden/ntt.ndjson"];
const lines = (path) => readFileSync(join(root, path), "utf8").trimEnd().split("\n");

function run(program, ...args) {
  const { status, stdout, stderr } = spawnSync(process.execPath, [join(import.meta.dirname, `${program}.mjs`), ...args], { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 });
  return { status, stdout, stderr, report: stdout.startsWith("{") ? JSON.parse(stdout) : undefined };
}

let files = 0;
function file(content) {
  const path = join(scratch, `${files++}`);
  writeFileSync(path, content);
  return path;
}

// A module of functions `() -> i32`. A value is the constant that a function returns; `null` makes it trap.
// Arguments of a call from JavaScript beyond the parameters are ignored. An array is the body of a function with
// five parameters.
function fixture(functions, imports = ["sg_host_entropy"]) {
  const list = (items) => [items.length, ...items.flat()];
  const text = (s) => [s.length, ...Buffer.from(s)];
  const section = (id, body) => [id, (body.length & 127) | 128, body.length >> 7, ...body];
  const signed = (n) => (n >= -64 && n < 64 ? [n & 127] : [(n & 127) | 128, ...signed(n >> 7)]);
  const names = Object.keys(functions);
  return Uint8Array.from([
    0, 0x61, 0x73, 0x6d, 1, 0, 0, 0,
    ...section(1, list([[0x60, 0, 1, 0x7f], [0x60, 5, 0x7f, 0x7f, 0x7f, 0x7f, 0x7f, 1, 0x7f]])),
    ...section(2, list(imports.map((name) => [...text("env"), ...text(name), 0, 0]))),
    ...section(3, list(names.map((name) => [Array.isArray(functions[name]) ? 1 : 0]))),
    ...section(5, [1, 0, 1]),
    ...section(7, list([[...text("memory"), 2, 0], ...names.map((name, i) => [...text(name), 0, imports.length + i])])),
    ...section(10, list(names.map((name) => {
      const f = functions[name];
      const body = [0, ...(Array.isArray(f) ? f : f === null ? [0] : [0x41, ...signed(f)]), 0x0b];
      return [body.length, ...body];
    }))),
  ]);
}

const RUNTIME = { __wasm_call_ctors: 0, blood_alloc: 1024, blood_free: 0, __blood_last_trap_ptr: 0 };

test("wasm.artifact.surface: the module conforms, a second import is a difference, and other files are refused", () => {
  const { status, stdout, stderr } = run("surface", wasm);
  assert.deepEqual([status, stderr], [0, ""]);
  assert.match(stdout, /^import function env\.sg_host_entropy$/m);
  const names = [...stdout.matchAll(/^export function (sg_\w+)$/gm)].map(([, name]) => name);
  assert.equal(names.length, 22);
  const all = { ...RUNTIME, ...Object.fromEntries(names.map((name) => [name, 0])) };
  assert.equal(run("surface", file(fixture(all))).status, 0);
  for (const name of names) {
    const { [name]: _, ...rest } = all;
    const { status, stderr } = run("surface", file(fixture(rest)));
    assert.deepEqual([status, stderr], [1, `surface: missing export function ${name}\n`]);
  }
  for (const [bytes, difference] of [
    [fixture(all, ["sg_host_entropy", "sg_host_clock"]), "unexpected import function env.sg_host_clock"],
    [fixture(all, []), "missing import function env.sg_host_entropy"],
    [fixture({ ...all, sg_hmac: 0 }), "unexpected export function sg_hmac"],
    [fixture({ ...all, debug: 0 }), "unexpected export function debug"],
    [fixture({ blood_alloc: 0 }), "missing export function __wasm_call_ctors"],
  ]) {
    const { status, stderr } = run("surface", file(bytes));
    assert.equal(status, 1);
    assert.ok(stderr.includes(`surface: ${difference}\n`), stderr);
  }
  for (const args of [[file("not a module")], [join(scratch, "absent")], [], [wasm, wasm]]) assert.equal(run("surface", ...args).status, 2);
});

test("wrapper: a module with another ABI version is refused", () => {
  const other = fixture({ ...RUNTIME, sg_abi_version: 2 });
  assert.throws(() => new Sanguine(new WebAssembly.Module(other)), AbiError);
  assert.equal(run("check", file(other), GOLDEN[0]).status, 2);
  assert.equal(run("kat", `vectors/cache/${HASH_SETS[0]}`, "--module", file(other)).status, 2);
});

test("wrapper: a negative status is an error with the code, and the instance stays usable", () => {
  let memory;
  const host = new Sanguine(module, (view) => {
    memory = Buffer.from(view.buffer);
    throw new Error("no entropy");
  });
  const h = host.sessionNew();
  const keygen = () => host.keygen(h, 0x0101, new Uint8Array(800), new Uint8Array(1632));
  // Whether a buffer that was released still holds the marker. The first bytes of a free block may be in use.
  const remains = () => {
    assert.throws(keygen, StatusError);
    return memory.includes(marker.subarray(16));
  };
  const marker = Buffer.from("a message that no other part of the memory holds");
  assert.throws(keygen, (e) => e instanceof StatusError && e.code === -18 && e.required === undefined);
  const out = new Uint8Array(31).fill(7);
  assert.throws(() => host.hash(1, marker, out), (e) => e instanceof StatusError && e.code === -65);
  assert.deepEqual(out, new Uint8Array(31).fill(7));
  assert.equal(remains(), false);
  // `written` holds the required count: 4 bytes of length and 32 bytes of state.
  assert.throws(() => host.tracePoint(101, 0, Buffer.concat([Buffer.of(64, 0, 0, 0), Buffer.alloc(64), Buffer.of(32, 0, 0, 0), Buffer.alloc(32)]), new Uint8Array(35)),
    (e) => e.code === -65 && e.required === 36);
  host.hash(1, marker, new Uint8Array(32));
  assert.equal(remains(), false);
  host.sessionFree(h);
  assert.throws(() => host.sessionFree(h), (e) => e.code === -64);
});

test("wrapper: buffers are released after a success and after an error", () => {
  let size;
  const host = new Sanguine(module, (view) => void (size = view.buffer.byteLength));
  const h = host.sessionNew();
  const message = new Uint8Array(1 << 20);
  for (let i = 0; i < 200; i++) {
    host.hash(1, message, new Uint8Array(32));
    assert.throws(() => host.hash(1, message, new Uint8Array(31)), StatusError);
  }
  host.keygen(h, 0x0101, new Uint8Array(800), new Uint8Array(1632));
  assert.ok(size < 16 << 20, `${size} bytes of memory after 400 calls with 1 MiB`);
});

test("wrapper: after an exception from an export nothing enters the module", () => {
  const host = new Sanguine(new WebAssembly.Module(fixture({ ...RUNTIME, sg_abi_version: 1, sg_hash: null, sg_marrow_mode: 0 })));
  host.marrowMode(5n, 0);
  assert.throws(() => host.hash(1, new Uint8Array(1), new Uint8Array(32)), (e) => e instanceof InstanceLost && e.cause instanceof WebAssembly.RuntimeError);
  assert.throws(() => host.marrowMode(5n, 0), InstanceLost);
  assert.throws(() => host.hash(1, new Uint8Array(1), new Uint8Array(32)), /the instance is lost/);
});

test("wrapper: refused memory and arguments outside their type stop before the call", () => {
  const host = new Sanguine(new WebAssembly.Module(fixture({ ...RUNTIME, blood_alloc: 0, sg_abi_version: 1, sg_hash: null })));
  assert.throws(() => host.hash(1, new Uint8Array(1), new Uint8Array(32)), /no memory for 1 bytes/);
  for (const alg of [-1, 2 ** 32 + 1, 1.5, NaN, undefined, "1"]) assert.throws(() => host.hash(alg, new Uint8Array(), new Uint8Array()), TypeError);
  // The instance is still there: the call with sound arguments reaches the function that traps.
  assert.throws(() => host.hash(1, new Uint8Array(), new Uint8Array()), InstanceLost);
});

test("wasm.parity.kat: the six hash directories pass with the counts of the lock file", () => {
  const lock = JSON.parse(readFileSync(join(root, "vectors/acvp.lock.json"), "utf8"));
  for (const set of HASH_SETS) {
    const { status, stdout, stderr, report } = run("kat", `vectors/cache/${set}`, "--module", wasm);
    assert.equal(status, 0, stderr);
    const [{ in_scope }] = lock.sets.find((s) => s.name === set).expected;
    assert.ok(in_scope > 0);
    assert.deepEqual([report.implementation, report.totals.passed, report.totals.failed, report.counts_match, report.result], ["blood-wasm32", in_scope, 0, true, "pass"]);
    if (set === HASH_SETS[0]) assert.equal(run("kat", `vectors/cache/${set}`, "--module", wasm).stdout, stdout);
  }
});

test("kat: the classes of every directory have the counts of the lock file", () => {
  const lock = JSON.parse(readFileSync(join(root, "vectors/acvp.lock.json"), "utf8"));
  assert.equal(lock.sets.length, 16);
  for (const set of lock.sets) {
    const counts = {};
    for (const group of JSON.parse(readFileSync(join(root, "vectors/cache", set.name, "prompt.json"), "utf8")).testGroups)
      for (const t of group.tests) {
        const count = (counts[group.parameterSet ?? set.algorithm] ??= { in_scope: 0, skipped: { prehash: 0, external_mu: 0, large_data: 0, bit_length: 0 } });
        const reason = classify(set.algorithm, set.mode, group, t);
        if (reason) count.skipped[reason]++;
        else count.in_scope++;
      }
    assert.deepEqual(counts, Object.fromEntries(set.expected.map(({ parameter_set, ...e }) => [parameter_set, e])), set.name);
  }
});

// A directory with a few cases of SHA2-256 and a lock file for them.
function smallSet(change = () => {}) {
  const dir = mkdtempSync(join(scratch, "set-"));
  const set = { algorithm: "SHA2-256", revision: "1.0" };
  const [prompt, answer] = ["prompt", "expectedResults"].map((name) => JSON.parse(readFileSync(join(root, "vectors/cache/SHA2-256-1.0", `${name}.json`), "utf8")));
  const pick = (f) => ({ ...set, testGroups: [{ ...f.testGroups[0], tests: f.testGroups[0].tests.slice(0, 3) }] });
  const all = { prompt: pick(prompt), expectedResults: pick(answer) };
  all.lock = {
    schema: "sanguine.vectors/v1", kind: "acvp", source: { tag: "t", commit: "c" },
    sets: [{ ...set, name: dir.split("/").at(-1), pull_request: ["SHA2-256"], expected: [{ parameter_set: "SHA2-256", in_scope: 3, skipped: { prehash: 0, external_mu: 0, large_data: 0, bit_length: 0 } }] }],
  };
  change({ ...all, group: all.prompt.testGroups[0], answers: all.expectedResults.testGroups[0].tests, set: all.lock.sets[0] });
  for (const [name, value] of Object.entries(all)) writeFileSync(join(dir, `${name}.json`), JSON.stringify(value));
  return (...args) => run("kat", dir, "--module", wasm, "--lock", join(dir, "lock.json"), ...args);
}

test("kat: a wrong answer, a missing member, an unknown group and a wrong count fail the run", () => {
  assert.equal(smallSet()().status, 0);
  const id = smallSet()("--case", "1/2").report;
  assert.deepEqual([id.totals.passed, id.partial, id.result], [1, true, "pass"]);
  const failure = (change, ...args) => {
    const { status, report } = smallSet(change)(...args);
    assert.deepEqual([status, report.result], [1, "fail"]);
    return report;
  };
  const wrong = failure(({ answers }) => (answers[1].md = `${answers[1].md.slice(0, 10)}${answers[1].md[10] === "0" ? "1" : "0"}${answers[1].md.slice(11)}`));
  const [{ reproduce, ...entry }] = wrong.failures;
  assert.deepEqual(entry, { tg_id: 1, tc_id: 2, parameter_set: "SHA2-256", reason: "mismatch", member: "md", offset: 5 });
  assert.match(reproduce, / --case 1\/2$/);
  assert.deepEqual([wrong.totals.passed, wrong.totals.failed, wrong.counts_match], [2, 1, true]);
  const reasons = (change) => failure(change).failures.map((f) => `${f.reason} ${f.member}`);
  assert.deepEqual(reasons(({ group }) => delete group.tests[0].len), ["missing_field len"]);
  assert.deepEqual(reasons(({ group }) => (group.tests[0].len = 1 << 20)), ["missing_field msg"]);
  assert.deepEqual(reasons(({ answers }) => answers.shift()), ["missing_field tcId"]);
  assert.deepEqual(reasons(({ group }) => (group.testType = "VOT")), Array(3).fill("unknown_group testType"));
  assert.deepEqual(reasons(({ group }) => (group.testType = "NEW")), Array(3).fill("unknown_group testType"));
  assert.deepEqual(reasons(({ expectedResults }) => (expectedResults.revision = "2.0")), Array(3).fill("missing_field revision"));
  for (const change of [({ set }) => set.expected[0].in_scope++, ({ group }) => (group.testType = "LDT"), ({ prompt, expectedResults }) => {
    for (const f of [prompt, expectedResults]) f.testGroups.push({ ...f.testGroups[0], tgId: 2, parameterSet: "OTHER" });
  }]) {
    const report = failure(change);
    assert.deepEqual([report.failures, report.counts_match], [[], false]);
  }
  for (const args of [["--case", "9/9"], ["--subset", "all"], ["--parameter-set", "X"], ["--lock", "absent"], ["--case"], ["--new", "1"]]) assert.equal(smallSet()(...args).status, 2, args.join(" "));
  assert.equal(run("kat", "vectors/cache/HMAC-SHA2-256-1.0", "--module", wasm).status, 2);
});

test("kat: each Monte Carlo result is compared, and their number", () => {
  const reports = [
    (results) => (results[7].md = `00${results[7].md.slice(2)}`),
    (results) => results.pop(),
  ].map((change) => {
    const { status, report } = smallSet(({ prompt, expectedResults }) => {
      for (const [f, name] of [[prompt, "prompt"], [expectedResults, "expectedResults"]]) {
        const all = JSON.parse(readFileSync(join(root, "vectors/cache/SHA2-256-1.0", `${name}.json`), "utf8")).testGroups;
        f.testGroups = all.filter((g) => g.tests.some((t) => t.resultsArray) || g.testType === "MCT");
      }
      change(expectedResults.testGroups[0].tests[0].resultsArray);
    })();
    assert.equal(status, 1);
    return report.failures[0];
  });
  assert.deepEqual([reports[0].reason, reports[0].member, reports[0].offset], ["mismatch", "resultsArray[7].md", 0]);
  assert.deepEqual([reports[1].reason, reports[1].member], ["missing_field", "resultsArray"]);
});

// The signatures of SLH-DSA take longest. CI runs that directory on its own.
test("wasm.parity.kat: the scheme directories pass with the counts of the lock file", () => {
  const lock = JSON.parse(readFileSync(join(root, "vectors/acvp.lock.json"), "utf8"));
  for (const set of SCHEME_SETS) {
    const { status, stderr, report } = run("kat", `vectors/cache/${set}`, "--module", wasm);
    assert.equal(status, 0, stderr);
    const { expected, pull_request: names } = lock.sets.find((s) => s.name === set);
    const cases = expected.filter((e) => names.includes(e.parameter_set)).reduce((n, e) => n + e.in_scope, 0);
    assert.ok(cases > 0);
    assert.deepEqual([report.totals.passed, report.totals.failed, report.counts_match, report.by_parameter_set.length], [cases, 0, true, names.length]);
  }
});

// One case of a scheme directory with a change.
function oneCase(set, pick, change) {
  const all = ["prompt", "expectedResults"].map((name) => JSON.parse(readFileSync(join(root, "vectors/cache", set, `${name}.json`), "utf8")));
  const group = all[0].testGroups.find(pick);
  const answers = all[1].testGroups.find((g) => g.tgId === group.tgId);
  change({ group, test: group.tests[0], answer: answers.tests[0] });
  const dir = join(mkdtempSync(join(scratch, "case-")), set);
  mkdirSync(dir);
  for (const [i, name] of ["prompt", "expectedResults"].entries()) writeFileSync(join(dir, `${name}.json`), JSON.stringify(all[i]));
  const { status, report } = run("kat", dir, "--module", wasm, "--case", `${group.tgId}/${group.tests[0].tcId}`);
  return [status, ...report.failures.map(({ reason, member, draws }) => [reason, member, draws])];
}

test("kat: a scheme case fails with its reason", () => {
  const flip = (o, member) => (o[member] = `${o[member][0] === "0" ? "1" : "0"}${o[member].slice(1)}`);
  const draw = (purpose, len, offset) => ({ purpose, len, offset });
  const kem = "ML-KEM-encapDecap-FIPS203";
  const encapsulation = (g) => g.function === "encapsulation";
  assert.deepEqual(oneCase(kem, encapsulation, () => {}), [0]);
  assert.deepEqual(oneCase(kem, encapsulation, ({ answer }) => flip(answer, "k")), [1, ["mismatch", "k", undefined]]);
  assert.deepEqual(oneCase(kem, encapsulation, ({ test: t }) => (t.ek = t.ek.slice(2))), [1, ["rejected", undefined, undefined]]);
  assert.deepEqual(oneCase(kem, encapsulation, ({ test: t }) => (t.m = t.m.slice(2))), [1, ["marrow", undefined, []]]);
  assert.deepEqual(oneCase(kem, encapsulation, ({ test: t }) => delete t.m), [1, ["missing_field", "m", undefined]]);
  assert.deepEqual(oneCase(kem, encapsulation, ({ group }) => (group.parameterSet = "ML-KEM-1")), [1, ["missing_field", "parameterSet", undefined]]);
  for (const name of ["encapsulationKeyCheck", "decapsulationKeyCheck"])
    assert.deepEqual(oneCase(kem, (g) => g.function === name, ({ answer }) => (answer.testPassed = !answer.testPassed)), [1, ["mismatch", "testPassed", undefined]]);
  assert.deepEqual(oneCase("ML-KEM-keyGen-FIPS203", () => true, ({ test: t }) => (t.z = "00".repeat(31))), [1, ["marrow", undefined, [draw("MlKemD", 32, 0)]]]);
  // No operation that takes no entropy can use up a segment.
  assert.deepEqual(oneCase("SLH-DSA-keyGen-FIPS205", (g) => g.parameterSet.endsWith("128f"), ({ test: t }) => (t.pkSeed += "00")), [1, ["marrow", undefined, [draw("SlhSkSeed", 16, 0), draw("SlhSkPrf", 16, 16)]]]);
  for (const signatureInterface of ["external", "internal"]) {
    const inScope = (g) => g.signatureInterface === signatureInterface && g.preHash !== "preHash" && g.externalMu !== true;
    assert.deepEqual(oneCase("ML-DSA-sigGen-FIPS204", inScope, ({ answer }) => flip(answer, "signature")), [1, ["mismatch", "signature", undefined]]);
    assert.deepEqual(oneCase("ML-DSA-sigVer-FIPS204", inScope, ({ answer }) => (answer.testPassed = !answer.testPassed)), [1, ["mismatch", "testPassed", undefined]]);
    // A signature of a wrong length is a signature that is not valid.
    assert.deepEqual(oneCase("ML-DSA-sigVer-FIPS204", inScope, ({ test: t, answer }) => ((t.signature = t.signature.slice(2)), (answer.testPassed = false))), [0]);
  }
});

test("wasm.parity.traces: the golden hash and transform records replay without a mismatch", () => {
  const { status, stdout, stderr, report } = run("check", wasm, ...GOLDEN, "--coverage", "suite");
  assert.equal(status, 0, stderr);
  assert.equal(report.mismatch_total, 0);
  const counts = {};
  for (const line of GOLDEN.flatMap(lines)) {
    const { point } = JSON.parse(line);
    counts[point] = (counts[point] ?? 0) + 1;
  }
  assert.deepEqual(Object.fromEntries(report.points.filter((p) => p.records > 0).map((p) => [p.point, p.records])), counts);
  assert.deepEqual(report.points.filter((p) => p.bound).map((p) => p.point), CATALOGUE.map(([p]) => p).filter((p) => !p.startsWith("shrincs.") && p !== "marrow.draws"));
  assert.equal(Object.keys(counts).length, 9);
  assert.deepEqual([report.target, report.points.length, report.constants.checked], ["wasm32", 49, false]);
  assert.equal(run("check", wasm, ...GOLDEN).stdout, stdout);
});

// The golden transform records with one line replaced.
const changed = (index, change) => {
  const all = lines(GOLDEN[1]);
  all[index] = change(all[index], JSON.parse(all[index]));
  return file(`${all.join("\n")}\n`);
};
const forward = lines(GOLDEN[1]).findIndex((l) => l.includes('"ntt.3329.forward"'));

test("check: a changed output is a mismatch with its place and without bytes", () => {
  const path = changed(forward, (_, r) => {
    const digits = r.out.f_hat;
    r.out.f_hat = `${digits.slice(0, 20)}${digits[20] === "0" ? "1" : "0"}${digits.slice(21)}`;
    return JSON.stringify(r);
  });
  const { status, stdout, report } = run("check", wasm, path);
  const { case: n } = JSON.parse(lines(GOLDEN[1])[forward]);
  assert.equal(status, 1);
  assert.deepEqual(report.mismatches, [{
    file: path, line: forward + 1, suite: "ntt", case: n, point: "ntt.3329.forward", kind: "bytes", member: "f_hat", offset: 10, expected_len: 512, actual_len: 512,
    reproduce: `node tools/wasm-host/check.mjs ${wasm} ${path} --case ${n} --point ntt.3329.forward`,
  }]);
  assert.equal(run("check", wasm, path, "--case", `${n}`, "--point", "ntt.3329.forward").status, 1);
  assert.doesNotMatch(stdout, /[0-9a-f]{65}/);
});

test("check: malformed input ends the run with its line", () => {
  const refused = (path, message) => {
    const { status, stdout, stderr } = run("check", wasm, path);
    assert.deepEqual([status, stdout], [2, ""]);
    assert.ok(stderr.includes(message), stderr);
  };
  const golden = readFileSync(join(root, GOLDEN[1]));
  const last = lines(GOLDEN[1]).length;
  const cut = file(golden.subarray(0, golden.length - 100));
  refused(cut, `${cut}:${last}: the line does not end with a line feed`);
  const outside = changed(forward, (_, r) => {
    r.in.f = `010d${r.in.f.slice(4)}`; // 3329
    return JSON.stringify(r);
  });
  refused(outside, `${outside}:${forward + 1}: the input is outside the range of the function`);
  const [first] = lines(GOLDEN[1]);
  const other = lines(GOLDEN[1]).find((l) => JSON.parse(l).case !== 0);
  refused(file(`${first}\n${other}\n${first}\n`), ":3: the records of case 0 are not contiguous");
  refused(file(""), ":1: no record");
  const squeeze = lines(GOLDEN[0]).map((l) => JSON.parse(l)).find((r) => r.point === "hash.shake.squeeze");
  squeeze.in.total = 2 ** 32;
  refused(file(`${JSON.stringify(squeeze)}\n`), ":1: out.out does not have in.total bytes");
  for (const args of [[], ["absent"], [scratch], [GOLDEN[0], "--point", "x"], [GOLDEN[0], "--case", "x"], [GOLDEN[0], "--case", "999999"], [GOLDEN[0], "--tier", "x"]])
    assert.equal(run("check", wasm, ...args).status, 2, args.join(" "));
});

test("check: an unbound point, an expected refusal and a missing point fail the run", () => {
  const unbound = run("check", wasm, "vectors/golden/mlkem.ndjson", "--point", "marrow.draws");
  assert.equal(unbound.status, 1);
  assert.equal(unbound.report.mismatches[0].kind, "unbound");
  const negative = run("check", wasm, changed(forward, (_, r) => JSON.stringify({ ...r, out: {}, expect: "false" })));
  assert.deepEqual([negative.status, negative.report.mismatches[0].kind, negative.report.mismatches[0].outcome], [1, "outcome", "completed"]);
  const short = run("check", wasm, changed(forward, (_, r) => JSON.stringify({ ...r, out: { f_hat: r.out.f_hat.slice(2) } }))).report.mismatches[0];
  assert.deepEqual([short.kind, short.expected_len, short.actual_len], ["bytes", 511, 512]);
  const partial = run("check", wasm, file(`${lines(GOLDEN[1])[forward]}\n`));
  assert.equal(partial.status, 1);
  assert.deepEqual(partial.report.coverage.missing, CATALOGUE.map(([p]) => p).filter((p) => p.startsWith("ntt.") && p !== "ntt.3329.forward"));
  const all = run("check", wasm, ...GOLDEN, "--coverage", "all");
  assert.deepEqual([all.status, all.report.coverage.missing.length], [1, 40]);
});

test("runners: a trap is a failure, and the run goes on with a new instance", () => {
  const trapping = file(fixture({ ...RUNTIME, sg_abi_version: 1, sg_hash: null, sg_trace_point: null }));
  const records = run("check", trapping, ...GOLDEN);
  assert.deepEqual([records.status, records.report.mismatch_total, records.report.mismatches.length, records.report.mismatches[1].outcome], [1, 70, 64, "trap"]);
  const dir = `vectors/cache/${HASH_SETS[3]}`;
  const { status, report } = run("kat", dir, "--module", trapping);
  assert.deepEqual([status, report.totals.passed, report.failures.length, report.failures[1].reason], [1, 0, 87, "fault"]);
  // sg_hash traps on an empty input and writes nothing for another: the cases after the trap reach a function.
  const once = file(fixture({ ...RUNTIME, sg_abi_version: 1, sg_hash: [0x20, 2, 0x45, 0x04, 0x40, 0, 0x0b, 0x41, 0] }));
  const reasons = run("kat", dir, "--module", once).report.failures.map((f) => f.reason);
  assert.ok(reasons.includes("fault"));
  assert.deepEqual([reasons.length, reasons.at(-1)], [87, "mismatch"]);
});

test("check: the records of ML-KEM without a refusal replay, and a changed input does not", () => {
  const host = new Sanguine(module);
  const withHost = (f) => f(host);
  const records = lines("vectors/golden/mlkem.ndjson").map((l) => parseRecord(Buffer.from(l))).filter((r) => r.point.startsWith("mlkem.") && r.expect === undefined);
  assert.equal(new Set(records.map((r) => r.point)).size, 8);
  for (const r of records) {
    assert.equal(replay(withHost, r), undefined, r.point);
    const [name] = Object.keys(r.output);
    const difference = replay(withHost, { ...r, output: { ...r.output, [name]: Buffer.from(r.output[name].map((b, i) => (i === 3 ? b ^ 1 : b))) } });
    assert.deepEqual([difference.kind, difference.member, difference.offset], ["bytes", name, 3]);
  }
});

test("check: a verdict, an absent member and a test-only record reach their function", () => {
  const host = new Sanguine(module);
  const withHost = (f) => f(host);
  const record = (point, profile, input, output, expect) => replay(withHost, { point, profile, input, output, expect });
  const seeds = { sk_seed: Buffer.alloc(16, 1), sk_prf: Buffer.alloc(16, 2), pk_seed: Buffer.alloc(16, 3) };
  const [sk, pk, sig, m] = [Buffer.alloc(64), Buffer.alloc(32), Buffer.alloc(16 * (1 + 4 * 5 + 2 * (35 + 3))), Buffer.from("m")];
  const profile = "TOY-SLH-SHAKE-16";
  const keys = Buffer.alloc(4 + 32 + 4 + 64);
  host.tracePoint(509, 0x10004, frame(seeds), keys);
  keys.copy(pk, 0, 4);
  keys.copy(sk, 0, 40);
  assert.equal(record("slh.keygen", profile, seeds, { sk, pk }), undefined);
  const signed = Buffer.alloc(4 + sig.length);
  host.tracePoint(510, 0x10004, frame({ sk, m, addrnd: undefined }), signed);
  signed.copy(sig, 0, 4);
  assert.equal(record("slh.sign", profile, { sk, m }, { sig }), undefined);
  assert.equal(record("slh.sign", profile, { sk, m, addrnd: seeds.sk_prf }, { sig }).kind, "bytes");
  assert.equal(record("slh.verify", profile, { pk, m, sig }, { valid: 1 }), undefined);
  assert.equal(record("slh.verify", profile, { pk, m: pk, sig }, {}, "false"), undefined);
  assert.deepEqual(record("slh.verify", profile, { pk, m, sig }, {}, "false"), { kind: "outcome", outcome: "completed" });
  assert.equal(record("slh.verify", profile, { pk, m: pk, sig }, { valid: 1 }).member, "valid");
  assert.throws(() => record("slh.verify", "TOY-SLH-NEW", { pk, m, sig }, { valid: 1 }), /no known profile/);
});

test("check: a transform is compared through sg_ntt as well", () => {
  const host = new Sanguine(module);
  const idle = { tracePoint: (...args) => host.tracePoint(...args), ntt() {} };
  const r = lines(GOLDEN[1]).map((l) => parseRecord(Buffer.from(l))).find((r) => r.point === "ntt.3329.forward" && !r.input.f.equals(r.output.f_hat));
  assert.equal(replay((f) => f(host), r), undefined);
  assert.equal(replay((f) => f(idle), r).kind, "bytes");
});

test("trace reader: the catalogue is the one of the native harness", () => {
  const source = readFileSync(join(root, "pkg/sanguine/assay/harness/trace.blood"), "utf8");
  const rows = [...source.matchAll(/^ {4}\((".*")\),$/gm)].map((m) => JSON.parse(`[${m[1]}]`));
  assert.equal(rows.length, 49);
  assert.deepEqual(CATALOGUE, rows);
});

test("trace reader: a line that breaks a rule is refused", () => {
  const good = '{"v":1,"suite":"hash","case":3,"point":"hash.shake.squeeze","in":{"bits":128,"data":"","first":0,"total":1},"out":{"out":"7f"}}';
  assert.deepEqual(parseRecord(Buffer.from(good)).input, { bits: 128, total: 1, first: 0, data: Buffer.alloc(0) });
  for (const [from, to] of [
    [good, ""], ["}}", "}}\r"], ["}}", "}"], [good, "[]"], [good, `\ufeff${good}`], ['"v":1', '"v":2'], ['"v":1', '"v":1.0'], ['"hash"', '"new"'],
    ["hash.shake.squeeze", "hash.new"], ["hash.shake.squeeze", "mlkem.keygen"], ['"case":3', '"case":-3'], ['"case":3', '"case":3e0'], ['"case":3', '"case":9007199254740992'],
    ['"case":3', '"case":3,"case":3'], ['"first":0', '"first":0,"first":0'], ['"case":3', '"case":3,"new":1'], ['"first":0', '"first":0,"new":1'],
    ['"first":0,', ""], ['"first":0', '"first":"0"'], ['"data":""', '"data":0'], ['"7f"', '"7F"'], ['"7f"', '"7"'], ['"7f"', "null"],
    ['"case":3', '"case":3,"profile":null'], ['"case":3', '"case":3,"seed":""'], ['"case":3', '"case":3,"seed":"0g"'], ['"case":3', '"case":3,"expect":"false"'], ['"in":{', '"in":[],"x":{'],
  ]) {
    const line = good.replace(from, () => to);
    assert.notEqual(line, good);
    assert.throws(() => parseRecord(Buffer.from(line)), (e) => e.constructor.name === "CannotRun", line);
  }
  assert.throws(() => parseRecord(Buffer.from(good.replace('"case":3', '"case":3,"profile":"\xff"'), "latin1")), /malformed JSON/);
  const scheme = JSON.parse(lines("vectors/golden/mlkem.ndjson").find((l) => l.includes('"mlkem.keygen"')));
  parseRecord(Buffer.from(JSON.stringify(scheme)));
  delete scheme.profile;
  assert.throws(() => parseRecord(Buffer.from(JSON.stringify(scheme))), /mlkem\.keygen needs a profile/);
});
