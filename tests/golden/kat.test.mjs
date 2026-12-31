// Tests of `sanguine-spec kat` (RFC-0017) on synthetic files in ACVP shape. No part of an ACVP file is committed
// (VP-2). The expected values come from the cryptography of Node.
import assert from "node:assert/strict";
import { createHash, createHmac } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { root, run } from "./trace.mjs";

const scratch = mkdtempSync(join(tmpdir(), "kat-"));
after(() => rmSync(scratch, { recursive: true }));
const lock = join(scratch, "lock.json");
const REASONS = ["prehash", "external_mu", "large_data", "bit_length"];

const digest = (name, bytes, outputLength) => createHash(name, outputLength && { outputLength }).update(bytes).digest();
const hex = (bytes) => bytes.toString("hex").toUpperCase();

// The counts of a parameter set: in scope, then by reason.
const counts = (parameter_set, in_scope, ...skipped) =>
  ({ parameter_set, in_scope, skipped: Object.fromEntries(REASONS.map((r, i) => [r, skipped[i] ?? 0])) });

// Writes the directory and its lock file. `groups` holds pairs of a group and its answers by tcId.
function write(head, groups, expected, pull_request = expected?.map((e) => e.parameter_set) ?? []) {
  const dir = join(scratch, "Set-1.0");
  mkdirSync(dir, { recursive: true });
  const file = (testGroups) => JSON.stringify({ vsId: 0, ...head, isSample: false, testGroups });
  writeFileSync(join(dir, "prompt.json"), file(groups.map(([group], i) => ({ tgId: i + 1, ...group }))));
  writeFileSync(join(dir, "expectedResults.json"), file(groups.map(([, tests], i) => ({ tgId: i + 1, tests }))));
  writeFileSync(lock, JSON.stringify({ schema: "sanguine.vectors/v1", kind: "acvp", source: { tag: "v1", commit: "c0" },
    sets: [{ name: "Set-1.0", ...head, ...(expected && { expected }), pull_request }] }));
  return dir;
}

function kat(dir, ...args) {
  const { status, stdout, stderr } = run("kat", "--dir", dir, "--lock", lock, ...args);
  return { status, stderr, stdout, report: stdout && JSON.parse(stdout) };
}

const totals = (passed, failed, skipped_by_scope) => ({ passed, failed, skipped_by_scope });
const SHA2 = { algorithm: "SHA2-256", revision: "1.0" };
const message = Buffer.from("00ff10", "hex");
// Case 2 is the empty message, which the files write as one zero byte of length 0.
const aft = { testType: "AFT", tests: [{ tcId: 1, msg: "00FF10", len: 24 }, { tcId: 2, msg: "00", len: 0 }] };
const answers = () => [{ tcId: 1, md: hex(digest("sha256", message)) }, { tcId: 2, md: hex(digest("sha256", "")) }];

test("a pass writes the report of RFC-0017", () => {
  const { status, report } = kat(write(SHA2, [[aft, answers().reverse()]], [counts("SHA2-256", 2)]));
  assert.equal(status, 0);
  const { skipped } = counts("", 0);
  assert.deepEqual(report, {
    schema: "sanguine.kat-report/v1", implementation: "lean", set: "Set-1.0", source: { tag: "v1", commit: "c0" },
    subset: "pr", partial: false, totals: totals(2, 0, 0),
    by_parameter_set: [{ profile: "SHA2-256", passed: 2, failed: 0, skipped, expected: { in_scope: 2, skipped } }],
    counts_match: true, failures: [], result: "pass",
  });
});

test("one changed digit is one mismatch, and its command line gives the same failure", () => {
  const changed = answers();
  changed[0].md = `${changed[0].md.slice(0, 7)}${changed[0].md[7] === "0" ? "1" : "0"}${changed[0].md.slice(8)}`;
  const dir = write(SHA2, [[aft, changed]], [counts("SHA2-256", 2)]);
  const { status, report } = kat(dir, "--subset", "full");
  assert.equal(status, 1);
  assert.deepEqual(report.totals, totals(1, 1, 0));
  const reproduce = `sanguine-spec kat --dir ${dir} --lock ${lock} --subset full --case 1/1`;
  assert.deepEqual(report.failures, [{ tg_id: 1, tc_id: 1, parameter_set: "SHA2-256", reason: "mismatch", member: "md", offset: 3, reproduce }]);
  const again = run(...reproduce.split(" ").slice(1));
  assert.equal(again.status, 1);
  const second = JSON.parse(again.stdout);
  assert.deepEqual([second.failures, second.totals, second.partial], [report.failures, totals(0, 1, 0), true]);
  assert.equal(kat(dir, "--case", "1/2").status, 0);
  assert.equal(kat(dir, "--case", "1/3").status, 2);
});

test("an expected value that is a part of the result is a mismatch at its end", () => {
  const cut = answers().map((a) => ({ ...a, md: a.md.slice(0, 62) }));
  const { status, report } = kat(write(SHA2, [[aft, cut]], [counts("SHA2-256", 2)]));
  assert.deepEqual([status, report.failures.map((f) => [f.reason, f.offset])], [1, [["mismatch", 31], ["mismatch", 31]]]);
});

test("every case of a group of an unknown shape fails and none is skipped", () => {
  for (const [group, member] of [[{ ...aft, testType: "XYZ" }, "testType"], [{ ...aft, testType: "VAL" }, "testType"],
    [{ testType: "MCT", mctVersion: "standard", tests: aft.tests }, "mctVersion"]]) {
    const { status, report } = kat(write(SHA2, [[group, answers()]], [counts("SHA2-256", 2)]));
    assert.equal(status, 1);
    assert.deepEqual(report.totals, totals(0, 2, 0));
    for (const f of report.failures) assert.deepEqual([f.reason, f.member], ["unknown_group", member]);
  }
});

test("counts that differ from the lock file fail without a failed case", () => {
  const large = [{ testType: "LDT", tests: [{ tcId: 3 }] }, []];
  for (const expected of [[counts("SHA2-256", 2, 0, 0, 1, 1)], [counts("SHA2-256", 3, 0, 0, 1)], [counts("SHA2-256", 2)]]) {
    const { status, report } = kat(write(SHA2, [[aft, answers()], large], expected));
    assert.equal(status, 1);
    assert.deepEqual([report.totals, report.counts_match], [totals(2, 0, 1), false]);
  }
  assert.equal(kat(write(SHA2, [[aft, answers()], large], [counts("SHA2-256", 2, 0, 0, 1)])).status, 0);
  // KG-3: a full run needs cases in scope for every parameter set of the entry.
  const dir = write(SHA2, [[aft, answers()]], [counts("SHA2-256", 2), counts("Other", 0)], ["SHA2-256"]);
  assert.equal(kat(dir).status, 0);
  assert.equal(kat(dir, "--subset", "full").status, 1);
  assert.equal(kat(dir, "--subset", "full", "--parameter-set", "SHA2-256").status, 0);
});

test("a file of another revision and a case without an answer fail", () => {
  const dir = write(SHA2, [[aft, answers().slice(0, 1)]], [counts("SHA2-256", 2)]);
  assert.deepEqual(kat(dir).report.failures.map((f) => [f.tc_id, f.reason, f.member]), [[2, "missing_field", "tcId"]]);
  writeFileSync(join(dir, "prompt.json"), JSON.stringify({ ...SHA2, revision: "2.0", testGroups: [{ tgId: 1, ...aft }] }));
  assert.deepEqual(kat(dir).report.failures.map((f) => [f.tc_id, f.reason, f.member]), [[1, "missing_field", "revision"], [2, "missing_field", "revision"]]);
});

test("SHAKE and HMAC: output, key and tag lengths in bytes, and skips of other lengths", () => {
  const shake = { algorithm: "SHAKE-128", revision: "1.0" };
  const vot = { testType: "VOT", tests: [{ tcId: 1, msg: "00FF10", len: 24, outLen: 2000 }, { tcId: 2, msg: "00FF10", len: 24, outLen: 17 }, { tcId: 3, msg: "80", len: 1, outLen: 128 }] };
  assert.equal(kat(write(shake, [[vot, [{ tcId: 1, md: hex(digest("shake128", message, 250)), outLen: 2000 }]]], [counts("SHAKE-128", 1, 0, 0, 0, 2)])).status, 0);
  const key = Buffer.alloc(100, 7);
  const mac = { testType: "AFT", keyLen: 800, msgLen: 24, macLen: 80, tests: [{ tcId: 1, key: hex(key), msg: "00FF10" }] };
  const tag = createHmac("sha256", key).update(message).digest().subarray(0, 10);
  assert.equal(kat(write({ algorithm: "HMAC-SHA2-256", revision: "1.0" }, [[mac, [{ tcId: 1, mac: hex(tag) }]]], [counts("HMAC-SHA2-256", 1)])).status, 0);
});

test("the Monte Carlo procedures give the results of a second implementation", () => {
  const seed = Buffer.from(Array.from({ length: 40 }, (_, i) => i));
  const rounds = (start, next, result) => Array.from({ length: 100 }, () => result(start = next(start)));
  const times = (f) => (x) => { for (let i = 0; i < 1000; i++) x = f(x); return x; };
  const alternate = (s) => times(([a, b, c]) => [b, c, digest("sha256", Buffer.concat([a, b, c, Buffer.alloc(40)]).subarray(0, 40))])([s, s, s])[2];
  const shake = times(([d, len]) => {
    const out = digest("shake128", Buffer.concat([d.subarray(0, 16), Buffer.alloc(16)]).subarray(0, 16), len);
    return [out, 3 + out.readUInt16BE(len - 2) % (33 - 3 + 1)];
  });
  for (const [head, group, resultsArray] of [
    [SHA2, { mctVersion: "alternate" }, rounds(seed, alternate, (d) => ({ md: hex(d) }))],
    [{ algorithm: "SHA3-256", revision: "2.0" }, { mctVersion: "standard" }, rounds(seed, times((d) => digest("sha3-256", d)), (d) => ({ md: hex(d) }))],
    // 17 to 270 bits: outputs of 3 to 33 bytes.
    [{ algorithm: "SHAKE-128", revision: "1.0" }, { mctVersion: "standard", minOutLen: 17, maxOutLen: 270 }, rounds([seed, 33], shake, ([d]) => ({ md: hex(d), outLen: 8 * d.length }))],
  ]) {
    const mct = { testType: "MCT", ...group, tests: [{ tcId: 1, msg: hex(seed), len: 320 }] };
    const expected = [counts(head.algorithm, 1)];
    assert.equal(kat(write(head, [[mct, [{ tcId: 1, resultsArray }]]], expected)).status, 0, head.algorithm);
    if ("outLen" in resultsArray[5]) {
      const wrong = resultsArray.map((r, i) => (i === 5 ? { ...r, outLen: r.outLen + 8 } : r));
      const [failure] = kat(write(head, [[mct, [{ tcId: 1, resultsArray: wrong }]]], expected)).report.failures;
      assert.deepEqual([failure.reason, failure.member, "offset" in failure], ["mismatch", "resultsArray[5].outLen", false]);
    }
    const last = resultsArray[99].md;
    resultsArray[99].md = (last[0] === "0" ? "1" : "0") + last.slice(1);
    const { status, report } = kat(write(head, [[mct, [{ tcId: 1, resultsArray }]]], expected));
    assert.deepEqual([status, report.failures[0].member, report.failures[0].offset], [1, "resultsArray[99].md", 0]);
    const { failures } = kat(write(head, [[mct, [{ tcId: 1, resultsArray: resultsArray.slice(1) }]]], expected)).report;
    assert.deepEqual([failures[0].reason, failures[0].member], ["missing_field", "resultsArray"]);
  }
});

test("--classify counts from metadata alone, before the lock file has counts", () => {
  const one = (group) => [{ testType: "AFT", parameterSet: "ML-DSA-44", ...group, tests: [{ tcId: 1 }] }, []];
  const pure = { signatureInterface: "external", preHash: "pure" };
  const head = { algorithm: "ML-DSA", mode: "sigGen", revision: "FIPS204" };
  const groups = [one(pure), one({ ...pure, preHash: "preHash" }), one({ signatureInterface: "internal", externalMu: true }),
    one({ signatureInterface: "internal", externalMu: false }), one({ ...pure, parameterSet: "ML-DSA-87" })];
  const dir = write(head, groups);
  const { status, report } = kat(dir, "--subset", "full", "--classify");
  assert.equal(status, 0);
  assert.deepEqual([report.totals, report.counts_match, report.result], [totals(0, 0, 2), true, "pass"]);
  const classified = ([p, inScope, ...skipped]) => { const { parameter_set, ...c } = counts(p, inScope, ...skipped); return [parameter_set, c]; };
  assert.deepEqual(report.by_parameter_set.map((p) => [p.profile, p.classified]), [["ML-DSA-44", 2, 1, 1], ["ML-DSA-87", 1]].map(classified));
  assert.ok(report.by_parameter_set.every((p) => !("expected" in p)));
  // A group without a class fails closed.
  const open = kat(write(head, [...groups, one({ signatureInterface: "internal" })]), "--subset", "full", "--classify");
  assert.deepEqual([open.status, open.report.failures[0].reason, open.report.failures[0].member], [1, "missing_field", "externalMu"]);
  // A run needs the counts, and a mapping.
  assert.equal(kat(dir).status, 2);
  const other = { algorithm: "LMS", mode: "keyGen", revision: "1.0" };
  const run = kat(write(other, [one({ parameterSet: "LMS_SHA256_M24_H5" })], [counts("LMS_SHA256_M24_H5", 1)]));
  assert.deepEqual([run.status, run.stdout], [2, ""]);
  assert.match(run.stderr, /no mapping/);
});

test("a key check takes a refusal as its answer for the reason of the group alone", () => {
  const ek = Buffer.alloc(800);
  const unreduced = Buffer.from(ek);
  unreduced.fill(0xff, 0, 2);
  const dk = Buffer.concat([Buffer.alloc(768), ek, digest("sha3-256", ek), Buffer.alloc(32)]);
  const changed = Buffer.from(dk);
  changed[768] ^= 1;
  const keys = { ek: [ek, unreduced, ek.subarray(1)], dk: [dk, changed, dk.subarray(1)] };
  const group = (name, member) => [
    { testType: "VAL", parameterSet: "ML-KEM-512", function: name, tests: keys[member].map((k, i) => ({ tcId: i + 1, [member]: hex(k) })) },
    keys[member].map((_, i) => ({ tcId: i + 1, testPassed: i === 0 })),
  ];
  const { report } = kat(write({ algorithm: "ML-KEM", mode: "encapDecap", revision: "FIPS203" },
    [group("encapsulationKeyCheck", "ek"), group("decapsulationKeyCheck", "dk")], [counts("ML-KEM-512", 6)]));
  assert.deepEqual(report.totals, totals(4, 2, 0));
  assert.deepEqual(report.failures.map((f) => [f.tg_id, f.tc_id, f.reason]), [[1, 3, "rejected"], [2, 3, "rejected"]]);
});

test("spec.cli.exit_codes: unusable input exits 2 without a report", () => {
  const dir = write(SHA2, [[aft, answers()]], [counts("SHA2-256", 2)]);
  for (const args of [["kat", "--dir", join(scratch, "none"), "--lock", lock], ["kat", "--dir", scratch, "--lock", lock],
    ["kat", "--dir", dir, "--lock", join(scratch, "none")], ["kat", "--lock", lock], ["kat", "--dir", dir, "--lock", lock, "--subset", "all"],
    ["kat", "--dir", dir, "--lock", lock, "--parameter-set", "SHA2-512"], ["gen", "--suite", "none", "--seed", "01", "--count", "1"]]) {
    const { status, stdout, stderr } = run(...args);
    assert.deepEqual([status, stdout], [2, ""], args.join(" "));
    assert.match(stderr, /^sanguine-spec: /);
  }
  writeFileSync(join(dir, "prompt.json"), '{"algorithm":"SHA2-256","testGr');
  const { status, stderr } = kat(dir);
  assert.equal(status, 2);
  assert.match(stderr, /prompt\.json: malformed JSON/);
});

test("the trace files of SHRINCS run by case number, and a full run needs both profiles", () => {
  const dir = join(scratch, "shrincs");
  mkdirSync(dir);
  const all = readFileSync(join(root, "vectors/shrincs/baseline.ndjson"), "utf8").split("\n").slice(0, -1).map((line) => JSON.parse(line));
  // The first refused structure, valid signature and refused signature.
  const sample = [(r) => r.expect === "StructureDepth", (r) => r.out.valid === 1, (r) => r.expect === "false"].map((is) => all.find(is));
  const go = (records, { tier = "pr", count = records.length, expected = records.length } = {}, ...args) => {
    writeFileSync(join(dir, "a.ndjson"), records.map((r) => `${JSON.stringify(r)}\n`).join(""));
    writeFileSync(join(dir, "manifest.json"), JSON.stringify({ schema: "sanguine.vectors/v1", kind: "shrincs", source: { commit: "c0" },
      files: [{ path: "vectors/shrincs/a.ndjson", tier, records: count }],
      expected: [{ parameter_set: "SHRINCS", in_scope: records.length, pull_request: tier === "pr" ? expected : 0 }] }));
    const { status, stdout } = run("kat", "--dir", dir, ...args);
    return { status, report: stdout && JSON.parse(stdout) };
  };
  const { status, report } = go(sample);
  assert.deepEqual([status, report.totals, report.counts_match, report.set], [0, totals(3, 0, 0), true, "shrincs"]);
  assert.equal(go(sample, {}, "--subset", "full").status, 1);
  assert.equal(go(sample, {}, "--subset", "full", "--parameter-set", "SHRINCS").status, 0);
  assert.equal(go(sample, {}, "--parameter-set", "ShrincsPlusRef").status, 2);
  assert.equal(go(sample, { tier: "nightly" }).status, 2); // no case in the subset
  for (const wrong of [{ count: 4 }, { expected: 4 }]) assert.deepEqual([go(sample, wrong).status, go(sample, wrong).report.counts_match], [1, false]);

  const [structure, valid, refused] = sample;
  const swapped = [{ ...structure, expect: "StructureShape" }, { ...valid, out: {}, expect: "false" }, { ...refused, out: { valid: 1 }, expect: undefined }];
  const failed = go(swapped);
  assert.equal(failed.status, 1);
  assert.deepEqual(failed.report.failures.map((f) => [f.case, f.reason, f.member]), sample.map((r) => [r.case, "mismatch", "expect"]));
  assert.equal(failed.report.failures[1].reproduce, `sanguine-spec kat --dir ${dir} --case ${valid.case}`);
  assert.equal(go(swapped, {}, "--case", `${valid.case}`).report.totals.failed, 1);
  assert.equal(go(sample, {}, "--case", "999999").status, 2);

  // The overlap table of RFC-0014: under the baseline record a stateful signature of the other profile is valid for the
  // same public key, and a stateless one is not. The model gives the verdicts.
  const golden = readFileSync(join(root, "vectors/golden/shrincs-slow.ndjson"), "utf8").split("\n").slice(0, -1).map((line) => JSON.parse(line));
  const other = golden.filter((r) => r.profile === "ShrincsPlusRef" && r.point === "shrincs.verify");
  const stateless = (r) => r.in.sig.length === 2 * 5025;
  assert.deepEqual([other.length, other.filter(stateless).length], [6, 2]);
  const moved = other.map((r) => ({ ...r, profile: "SHRINCS", ...(stateless(r) ? { out: {}, expect: "false" } : {}) }));
  assert.deepEqual(go(moved).report.totals, totals(6, 0, 0));
});
