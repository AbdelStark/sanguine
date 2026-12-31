// Runs the command lines that a differential report prints (OB-5). They need `sanguine-harness` at the repository root and
// `sanguine-spec`, by default the one that `lake build` leaves in the package; SANGUINE_SPEC names another.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { after, test } from "node:test";

const root = resolve(import.meta.dirname, "../..");
const spec = resolve(root, process.env.SANGUINE_SPEC ?? "spec/.lake/build/bin/sanguine-spec");
const bin = mkdtempSync(join(tmpdir(), "reproduce-"));
after(() => rmSync(bin, { recursive: true }));
symlinkSync(join(root, "sanguine-harness"), join(bin, "sanguine-harness"));

// The line is for a shell, with both programs on the path.
const shell = (line, input) => spawnSync("sh", ["-c", line], { cwd: root, input, encoding: "utf8", maxBuffer: 1 << 28, env: { ...process.env, PATH: `${bin}:${process.env.PATH}` } });

function mismatchOf({ status, stdout, stderr }) {
  assert.equal(status, 1, stderr);
  const report = JSON.parse(stdout);
  assert.equal(report.mismatch_total, 1);
  return report.mismatches[0];
}

const what = ({ point, case: number, member, offset, component }) => ({ point, case: number, member, offset, component });

// Changes the digit of the expected signature that holds the first half of the byte at `offset`.
function alter(text, point, offset) {
  const line = text.split("\n").find((l) => l.includes(`"point":"${point}"`));
  const { sig } = JSON.parse(line).out;
  const changed = `${sig.slice(0, 2 * offset)}${sig[2 * offset] === "0" ? "1" : "0"}${sig.slice(2 * offset + 1)}`;
  return { from: sig, to: changed, text: text.replace(sig, changed) };
}

test("harness.check.reproduce: the command line of a golden record gives the same mismatch", () => {
  const file = join(bin, "slhdsa.ndjson");
  writeFileSync(file, alter(readFileSync(join(root, "vectors/golden/slhdsa.ndjson"), "utf8"), "slh.sign", 130).text);
  const first = mismatchOf(shell(`sanguine-harness check ${file}`));
  assert.ok(first.component.startsWith("fors["));
  assert.equal(first.offset, 130);
  assert.deepEqual(what(mismatchOf(shell(first.reproduce))), what(first));
});

test("harness.check.reproduce: the command line of a generated case gives the same mismatch", () => {
  const gen = ["gen", "--suite", "slhdsa", "--seed", "00112233445566778899aabbccddeeff"];
  const { status, stdout, stderr } = spawnSync(spec, [...gen, "--count", "3"], { encoding: "utf8", maxBuffer: 1 << 28 });
  assert.equal(status, 0, stderr);
  const { from, to, text } = alter(stdout, "slh.sign", 200);
  // The library agrees with the model, so the model on the path has the change.
  const edit = join(bin, "edit.mjs");
  writeFileSync(edit, `import { execFileSync } from "node:child_process";
process.stdout.write(execFileSync(${JSON.stringify(spec)}, process.argv.slice(2), { encoding: "utf8", maxBuffer: 1 << 28 }).replace(${JSON.stringify(from)}, ${JSON.stringify(to)}));\n`);
  writeFileSync(join(bin, "sanguine-spec"), `#!/bin/sh\nexec "${process.execPath}" "${edit}" "$@"\n`);
  chmodSync(join(bin, "sanguine-spec"), 0o755);

  const first = mismatchOf(shell("sanguine-harness check -", text));
  assert.match(first.reproduce, /^sanguine-spec gen --suite slhdsa --seed 00112233445566778899aabbccddeeff --count \d+ \| sanguine-harness check - --case \d+$/);
  assert.ok(first.component.startsWith("fors["));
  assert.deepEqual(what(mismatchOf(shell(first.reproduce))), what(first));
});
