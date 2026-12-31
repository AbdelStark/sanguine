// The tests `golf.*` of RFC-0014 that need the committed checker input. They run the harness from the root of the
// repository: `blood build sanguine.assay.harness.main -o sanguine-harness`.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { root, validator } from "../golden/trace.mjs";

const scratch = mkdtempSync(join(tmpdir(), "golf-"));
after(() => rmSync(scratch, { recursive: true }));

const INPUT = join(root, "vectors/shrincs/golf.ndjson");
const text = readFileSync(INPUT, "utf8");
const lines = text.split("\n").slice(0, -1).map((line) => JSON.parse(line));
const valid = validator("golf-report.v1.schema.json");

function golf(file) {
  const r = spawnSync(join(root, "sanguine-harness"), ["golf", file], { encoding: "utf8", maxBuffer: 2 ** 26 });
  assert.ifError(r.error);
  const report = JSON.parse(r.stdout);
  assert.ok(valid(report));
  assert.equal(report.result, r.status === 0 ? "pass" : "fail");
  return { status: r.status, stdout: r.stdout, report };
}

// Runs the checker on other records.
function changed(records) {
  const file = join(scratch, "in.ndjson");
  writeFileSync(file, records.map((r) => `${JSON.stringify(r)}\n`).join(""));
  return golf(file);
}

// Changes the first record that `rule` accepts, and expects it to be the only one that fails.
function one(rule, edit, failed) {
  const at = lines.findIndex(rule);
  const { status, report } = changed(lines.map((r, i) => (i === at ? { ...r, ...edit } : r)));
  assert.equal(status, 1);
  assert.deepEqual(report.vectors.flatMap((v, i) => (v.failed.length ? [[i, v.failed]] : [])), [[at, failed]]);
  assert.ok(!("missing_cells" in report));
}

const length = (r) => r.sig.length / 2;

test("golf.committed_input, golf.deterministic: the committed input passes, and a second run gives the same bytes", () => {
  const { status, stdout, report } = golf(INPUT);
  assert.equal(status, 0);
  assert.equal(golf(INPUT).stdout, stdout);
  assert.deepEqual(report.contract, { commit: "717265a6f14290c18a60cbd96e591e47cb477032", numerator: 4121, denominator: 5024, max_signature_bytes: 16384 });
  assert.deepEqual(report.input, { file: "golf.ndjson", sha256: createHash("sha256").update(text).digest("hex"), records: 51 });
  assert.equal(report.vectors.length, 51);
  const ranges = [["SHRINCS", "stateful", true, 255, 509], ["SHRINCS", "stateless", true, 467, 2792],
    ["ShrincsPlusRef", "stateful", true, 255, 509], ["ShrincsPlusRef", "stateless", false, 865, 7480]];
  for (const [i, [profile, path, enforced, fewest, most]] of ranges.entries()) {
    const cell = report.cells[i];
    assert.deepEqual([cell.profile, cell.path, cell.enforced], [profile, path, enforced]);
    assert.ok(cell.min_compressions >= fewest && cell.max_compressions <= most && cell.min_compressions <= cell.max_compressions);
    assert.equal(cell.within + cell.exceeds_ceiling, cell.in_scope);
    if (enforced) assert.equal(cell.exceeds_ceiling, 0);
  }
  assert.deepEqual(report.cells.map((c) => c.in_scope), [13, 17, 4, 17]);
  assert.deepEqual([report.cells[0].min_compressions, report.cells[0].max_compressions], [255, 509]);
  for (const v of report.vectors) {
    const input = lines[v.index];
    assert.deepEqual([v.case, v.profile, v.signature_bytes, v.compressions], [input.case, input.profile, length(input), input.compressions]);
    assert.deepEqual(v.valid, { blood: input.reference, model: input.reference, reference: input.reference });
    assert.equal(v.margin, 4121 * v.signature_bytes - 5024 * v.compressions);
    assert.equal(v.allowance, Math.floor((4121 * v.signature_bytes) / 5024));
    assert.equal(v.inequality, v.margin >= 0 ? "within" : "exceeds_ceiling");
  }
});

test("golf.sizes: the committed input has the lengths of the RFC", () => {
  const sizes = (profile, path) => [...new Set(golf(INPUT).report.vectors.filter((v) => v.profile === profile && v.path === path).map((v) => v.signature_bytes))];
  assert.deepEqual(sizes("SHRINCS", "stateful"), [548, 564, 660, 677, 789, 806, 918, 935, 1047, 1063, 4599, 4615]);
  assert.deepEqual(sizes("SHRINCS", "stateless"), [5777]);
  assert.deepEqual(sizes("ShrincsPlusRef", "stateless"), [5025]);
});

test("golf.verdict_mismatch: a verdict that differs fails its record alone", () => {
  one((r) => r.reference === 1, { model: 0 }, ["GF-2"]);
  one((r) => r.reference === 0, { model: 1 }, ["GF-2"]);
  // The Blood verdict is the one that differs.
  one((r) => r.reference === 0, { model: 1, reference: 1 }, ["GF-2"]);
});

test("golf.count_out_of_range: a count outside the range of its cell fails", () => {
  // The signatures of the third row are so short that the ceiling is below the range.
  for (const [profile, bytes, fewest, most, above] of [["SHRINCS", 4615, 255, 509, ["GF-3"]], ["SHRINCS", 5777, 467, 2792, ["GF-3"]],
    ["ShrincsPlusRef", 580, 255, 509, ["GF-3", "GF-4"]], ["ShrincsPlusRef", 5025, 865, 7480, ["GF-3"]]]) {
    const valid = (r) => r.profile === profile && r.reference === 1 && length(r) === bytes;
    one(valid, { compressions: fewest - 1 }, ["GF-3"]);
    one(valid, { compressions: most + 1 }, above);
    const { report } = changed(lines.map((r) => (valid(r) ? { ...r, compressions: fewest } : r)));
    assert.equal(report.result, "pass");
    if (above.length === 1) assert.equal(changed(lines.map((r) => (valid(r) ? { ...r, compressions: most } : r))).report.result, "pass");
  }
});

test("golf.enforced_violation: a count above the ceiling fails in an enforced cell", () => {
  one((r) => r.reference === 1 && length(r) === 548, { compressions: 450 }, ["GF-4"]);
});

test("golf.coverage: a cell without a valid record in scope fails the run", () => {
  const { status, report } = changed(lines.filter((r) => length(r) !== 5025));
  assert.equal(status, 1);
  assert.deepEqual(report.missing_cells, ["ShrincsPlusRef stateless"]);
  // The control of the cell is no valid record.
  assert.deepEqual(changed(lines.filter((r) => length(r) !== 5025 || r.reference === 0)).report.missing_cells, ["ShrincsPlusRef stateless"]);
});
