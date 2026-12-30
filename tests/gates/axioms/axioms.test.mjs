// What the fixtures of the axioms gate must show beyond the first line. Needs the Lean toolchain: run by the job `lean`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const gates = join(import.meta.dirname, "../../../tools/gate");
const tree = (name) => join(import.meta.dirname, name, "tree");
const run = (name) => spawnSync(join(gates, "axioms"), ["--root", tree(name)], { encoding: "utf8" });

test("gate.axioms.report: one entry per required theorem, in table order, with permitted axioms only", () => {
  assert.equal(run("passes").status, 0);
  const report = JSON.parse(readFileSync(join(tree("passes"), "spec/.lake/axioms.json"), "utf8"));
  const required = readFileSync(join(gates, "axioms.theorems"), "utf8").split("\n").filter((l) => l && !l.startsWith("#"));
  assert.deepEqual(report.map((t) => t.name), required.map((n) => `Sanguine.Proofs.${n}`));
  assert.equal(required.length, 8);
  for (const t of report) for (const a of t.axioms) assert.ok(["propext", "Classical.choice", "Quot.sound"].includes(a), a);
  assert.deepEqual(report[4].axioms, ["propext"]);
});

test("gate.axioms.rejects_sorry: the build layer and the audit layer both report it", () => {
  const { stderr } = run("sorry");
  assert.match(stderr, /^spec\/Sanguine\/Proofs\.lean:3: axioms: build warning: declaration uses `sorry`$/m);
  assert.match(stderr, /^spec\/Audit\.lean:3: axioms: AX-1 Sanguine\.Proofs\.ntt_inverse_3329 depends on sorryAx$/m);
});

test("gate.axioms.rejects_native_decide: the scan layer and the audit layer both report it", () => {
  const { stderr } = run("native-decide");
  assert.match(stderr, /^spec\/Audit\.lean:3: axioms: AX-1 Sanguine\.Proofs\.ntt_inverse_3329 depends on .*native_decide/m);
});

test("gate.axioms.scan_tokens and gate.axioms.missing_theorem: exactly one violation", () => {
  for (const name of ["scan-tokens", "missing-theorem", "not-total"]) assert.equal(run(name).stderr.trim().split("\n").length, 1, name);
});
