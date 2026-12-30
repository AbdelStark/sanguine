// policy.files_present (RFC-0022).
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "../..");
const read = (file) => readFileSync(join(root, file), "utf8");
const flat = (text) => text.replace(/\s+/g, " ");

// The licence files and NOTICE join this list with the issue that confirms the licence (#7).
const files = ["README.md", "SECURITY.md", "CONTRIBUTING.md", "CODE_OF_CONDUCT.md", "CHANGELOG.md"];

test("policy.files_present: the policy files exist", () => {
  for (const file of files) assert.ok(existsSync(join(root, file)), file);
});

test("policy.files_present: README and SECURITY carry the non-production statement", () => {
  const sentence = "sanguine 0.1 must not be used to protect real data, keys or funds.";
  for (const file of ["README.md", "SECURITY.md"]) assert.ok(read(file).includes(sentence), file);
});

test("policy.files_present: CONTRIBUTING names every gate and both spec-lock labels", () => {
  const text = read("CONTRIBUTING.md");
  const gates = readdirSync(join(root, "tools/gate")).filter((name) => !name.includes("."));
  for (const gate of gates) assert.ok(text.includes(`\`tools/gate/${gate}\``), gate);
  for (const label of ["spec-change", "optimization"]) assert.ok(text.includes(`\`${label}\``), label);
});

test("policy.files_present: the review questions equal those of the security section", () => {
  const questions = (text) => flat(text.split("## Review checklist")[1].split("\n## ")[0]).match(/ \d\. .*?(?= \d\. | The rules CT|$)/g).map((q) => q.trim());
  const spec = questions(read("docs/spec/06-security.md"));
  assert.equal(spec.length, 5);
  assert.deepEqual(questions(read("CONTRIBUTING.md")), spec);
  assert.deepEqual(questions(read(".github/pull_request_template.md").split("\nCloses")[0]), spec);
});

test("policy.files_present: the work-item form has the seven sections in order", () => {
  const labels = [...read(".github/ISSUE_TEMPLATE/work-item.yml").matchAll(/^ {6}label: (.*)$/gm)].map((m) => m[1]);
  assert.deepEqual(labels, ["Context", "Scope", "Out of Scope", "Design Reference", "Acceptance Criteria", "Dependencies", "Notes"]);
  assert.match(read(".github/ISSUE_TEMPLATE/config.yml"), /^blank_issues_enabled: false$/m);
});
