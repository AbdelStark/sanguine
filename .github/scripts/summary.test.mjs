// ci.summary.render (RFC-0021).
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

function render(document) {
  const dir = mkdtempSync(join(tmpdir(), "summary-"));
  try {
    writeFileSync(join(dir, "report.json"), typeof document === "string" ? document : JSON.stringify(document));
    const r = spawnSync(process.execPath, [join(import.meta.dirname, "summary.mjs"), join(dir, "report.json")], { encoding: "utf8" });
    return { code: r.status, out: r.stdout, err: r.stderr };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const seed = "4bc7473c50b9e8f864157b1a3ae48e08764f64bbdcbd4b8f1cfa757b367a7177";
const kat = (edit = {}) => ({
  schema: "sanguine.kat-report/v1",
  set: "ML-DSA-sigGen-FIPS204",
  totals: { passed: 59, failed: 1, skipped_by_scope: 3 },
  by_parameter_set: [{ profile: "ML-DSA-44", passed: 59, failed: 1, skipped: { prehash: 2, external_mu: 1 } }],
  counts_match: true,
  failures: [{ tg_id: 7, tc_id: 91, parameter_set: "ML-DSA-44", reason: "mismatch", member: "signature", offset: 32, component: "z[0]", reproduce: "sanguine-harness kat vectors/cache/ML-DSA-sigGen-FIPS204 --case 7/91" }],
  result: "fail",
  ...edit,
});
const diff = (edit = {}) => ({
  schema: "sanguine.diff-report/v1",
  target: "native",
  seeds: [{ suite: "ntt", seed }],
  suites: [{ suite: "hash", records: 30, mismatches: 0 }, { suite: "ntt", records: 40, mismatches: 1 }],
  coverage: { mode: "suite", missing: [] },
  constants: { checked: false, differences: [] },
  mismatch_total: 1,
  mismatches: [{ suite: "ntt", case: 3, seed, point: "ntt.3329.forward", kind: "bytes", member: "f_hat", offset: 5, reproduce: `sanguine-spec gen --suite ntt --seed ${seed} --count 4 | sanguine-harness check - --case 3` }],
  result: "fail",
  ...edit,
});

test("ci.summary.render: a known-answer report shows its counts and the place of each failure", () => {
  const { code, out } = render(kat());
  assert.equal(code, 0);
  assert.match(out, /^#### ML-DSA-sigGen-FIPS204: fail$/m);
  assert.match(out, /^\| ML-DSA-44 \| 59 \| 1 \| 3 \|$/m);
  assert.match(out, /^- ML-DSA-44, group 7, case 91: mismatch, signature at offset 32 \(z\\\[0\\\]\)$/m);
  assert.match(out, /^ {6}sanguine-harness kat vectors\/cache\/ML-DSA-sigGen-FIPS204 --case 7\/91$/m);
  assert.doesNotMatch(out, /lock file|more in the report/);
  assert.equal(render(kat()).out, out);
});

test("ci.summary.render: a differential report shows its suites, the seed and the command", () => {
  const { code, out } = render(diff());
  assert.equal(code, 0);
  assert.match(out, /^\| hash \| 30 \| 0 \|\n\| ntt \| 40 \| 1 \|$/m);
  assert.ok(out.includes(`- seed of ntt: ${seed}\n`));
  assert.ok(out.includes(`- ntt.3329.forward, case 3, seed ${seed}: bytes, f\\_hat at offset 5\n\n      ${diff().mismatches[0].reproduce}\n`));
});

test("ci.summary.render: a run can fail without a failed case", () => {
  assert.match(render(kat({ counts_match: false, failures: [], totals: { passed: 60, failed: 0 } })).out, /^The counts are not those of the lock file\.$/m);
  const { out } = render(diff({ coverage: { missing: ["ntt.3329.inverse"] }, constants: { differences: ["Q", "N"] } }));
  assert.match(out, /^Points without a record: ntt\.3329\.inverse$/m);
  assert.match(out, /^Constants that differ: Q, N$/m);
});

test("ci.summary.render: a long list ends with the number of failures that are not shown", () => {
  const { out } = render(kat({ totals: { failed: 100 }, failures: Array(100).fill(kat().failures[0]) }));
  assert.equal(out.match(/^- /gm).length, 64);
  assert.match(out, /^36 more in the report\.$/m);
  assert.match(render(diff({ mismatch_total: 9 })).out, /^8 more in the report\.$/m);
});

test("ci.summary.render: a value cannot act as Markdown", () => {
  const { out } = render(kat({ set: "a|b <img> `c`\n# d", failures: [{ ...kat().failures[0], reproduce: "x\n\n# y" }] }));
  assert.match(out, /^#### a\\\|b \\<img\\> \\`c\\` \\# d: fail$/m);
  assert.match(out, /^ {6}x # y$/m);
});

test("ci.summary.render: a checker report shows its cells, the missing ones and the records that failed", () => {
  const report = (edit) => ({
    schema: "sanguine.golf-report/v1",
    input: { file: "golf.ndjson" },
    cells: [{ profile: "ShrincsPlusRef", path: "stateless", enforced: false, in_scope: 17, within: 1, exceeds_ceiling: 16, min_compressions: 3826, max_compressions: 4708 }],
    vectors: [{ profile: "SHRINCS", case: 3000, failed: [] }],
    result: "pass",
    ...edit,
  });
  const { code, out } = render(report());
  assert.equal(code, 0);
  assert.ok(out.includes("| ShrincsPlusRef | stateless | reported | 17 | 1 | 16 | 3826 | 4708 |"));
  assert.ok(!out.includes("Cells without") && !out.includes("case 3000"));
  const bad = render(report({ missing_cells: ["SHRINCS stateful"], vectors: Array(65).fill({ profile: "SHRINCS", case: 3001, failed: ["GF-2", "GF-3"] }) })).out;
  assert.ok(bad.includes("Cells without a valid record: SHRINCS stateful") && bad.includes("- SHRINCS, case 3001: GF-2, GF-3") && bad.includes("1 more in the report."));
});

test("ci.summary.render: another document or a missing member is exit 2", () => {
  for (const document of [{ schema: "sanguine.bench/v1" }, { schema: "toString" }, "{", "null", kat({ failures: [{ reason: "mismatch" }] }), kat({ by_parameter_set: [{ profile: "ML-DSA-44", skipped: {} }] })]) {
    const { code, out, err } = render(document);
    assert.deepEqual([code, out], [2, ""]);
    assert.match(err, /^summary: /);
  }
});
