// Tests of `sanguine-spec cost` (RFC-0014, RFC-0015): spec.cli.cost_shape, and the inputs that it refuses. The counts
// have their tests in spec/Sanguine/Shrincs/Cost.lean.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { root, run } from "./trace.mjs";

const scratch = mkdtempSync(join(tmpdir(), "cost-"));
after(() => rmSync(scratch, { recursive: true }));

const MEMBERS = ["schema", "index", "case", "profile", "pk", "msg", "ctx", "sig", "reference", "model", "compressions"];
const records = readFileSync(join(root, "vectors/shrincs/baseline.ndjson"), "utf8").split("\n").slice(0, -1).map((line) => JSON.parse(line));
const of = (point, rule) => records.find((r) => r.point === point && rule(r));
const valid = of("shrincs.verify", (r) => r.out.valid === 1);
const invalid = of("shrincs.verify", (r) => r.expect === "false");
const sign = of("shrincs.sign", () => true);

function cost(...lines) {
  const file = join(scratch, "in.ndjson");
  writeFileSync(file, lines.map((line) => `${typeof line === "string" ? line : JSON.stringify(line)}\n`).join(""));
  return run("cost", "--in", file);
}

test("spec.cli.cost_shape: one line for each verification, with the members in order, and equal bytes a second time", () => {
  const { status, stdout, stderr } = cost(valid, sign, invalid);
  assert.deepEqual([status, stderr], [0, ""]);
  assert.equal(cost(valid, sign, invalid).stdout, stdout);
  const lines = stdout.split("\n");
  assert.equal(lines.pop(), "");
  assert.equal(lines.length, 2);
  for (const [index, [record, verdict]] of [[valid, 1], [invalid, 0]].entries()) {
    const line = JSON.parse(lines[index]);
    assert.deepEqual(Object.keys(line), MEMBERS);
    assert.equal(JSON.stringify(line), lines[index]);
    const { compressions, ...rest } = line;
    const { pk, msg, ctx, sig } = record.in;
    assert.deepEqual(rest, { schema: "sanguine.golf-input/v1", index, case: record.case, profile: record.profile, pk, msg, ctx, sig, reference: verdict, model: verdict });
    assert.ok(Number.isInteger(compressions));
  }
});

// The numbers come from a run of the pinned reference that counted the blocks of its calls of `sha256`, without the first
// block of the calls that CM-1 names. Each profile has a valid signature and one with its last byte changed.
test("cost: the counts of stateless signatures are those of the reference", () => {
  const counts = new Map([[3012, 1577], [3028, 1532], [3033, 4204], [3049, 4393]]);
  const { status, stdout } = cost(...readFileSync(join(root, "vectors/shrincs/checker.ndjson"), "utf8").split("\n").filter((line) => line && counts.has(JSON.parse(line).case)));
  assert.equal(status, 0);
  assert.deepEqual(new Map(stdout.split("\n").slice(0, -1).map(JSON.parse).map((l) => [l.case, l.compressions])), counts);
});

test("cost: a verdict of the model that is not the one of the record is no failure", () => {
  const { status, stdout } = cost({ ...valid, out: {}, expect: "false" }, { ...invalid, out: { valid: 1 }, expect: undefined });
  assert.equal(status, 0);
  assert.deepEqual(stdout.split("\n").slice(0, -1).map(JSON.parse).map((l) => [l.reference, l.model]), [[0, 1], [1, 0]]);
});

test("cost: an input that it cannot read gives exit code 2 and no line", () => {
  const results = [
    cost(valid, { ...valid, profile: "SHRINCS-X" }), cost(valid, "{"), cost({ ...valid, in: { ...valid.in, sig: "abc" } }),
    cost({ ...valid, in: { ...valid.in, pk: undefined } }), cost({ ...valid, expect: "true" }), cost({ ...valid, out: {} }),
    run("cost", "--in", join(scratch, "absent")), run("cost"), run("cost", "--in"), run("cost", "--out", "x"),
  ];
  for (const { status, stdout, stderr } of results) {
    assert.deepEqual([status, stdout], [2, ""]);
    assert.match(stderr, /^sanguine-spec: /);
  }
});
