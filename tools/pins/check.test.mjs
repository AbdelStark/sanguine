// toolchain.version_pin (RFC-0001): runs the script in a scratch tree with stand-in tools on PATH.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const script = join(import.meta.dirname, "check");

function run({ tools = {}, lean, args = [] }) {
  const root = mkdtempSync(join(tmpdir(), "pins-"));
  try {
    mkdirSync(join(root, "tools/pins"), { recursive: true });
    mkdirSync(join(root, "bin"));
    cpSync(script, join(root, "tools/pins/check"));
    writeFileSync(join(root, "workspace.blood"), 'Workspace { members: [], toolchain: "0.0.27" }\n');
    if (lean) {
      mkdirSync(join(root, "spec"));
      writeFileSync(join(root, "spec/lean-toolchain"), lean + "\n");
    }
    for (const [name, line] of Object.entries(tools))
      writeFileSync(join(root, "bin", name), `#!/bin/sh\necho '${line}'\n`, { mode: 0o755 });
    const r = spawnSync(join(root, "tools/pins/check"), args, {
      encoding: "utf8",
      env: { PATH: `${join(root, "bin")}:/usr/bin:/bin` },
    });
    return { code: r.status, lines: r.stdout.trim().split("\n") };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

const blood = "blood 0.0.27 (#fcb6d629, store vintage #b6a0044a)";
const lean = "leanprover/lean4:v4.37.0";

test("toolchain.version_pin: the pinned compiler passes and lean is reported as not pinned", () => {
  const r = run({ tools: { blood } });
  assert.equal(r.code, 0);
  assert.deepEqual(r.lines, [
    "blood: pinned 0.0.27, found 0.0.27",
    "lean: not pinned (no spec/lean-toolchain)",
  ]);
});

test("toolchain.version_pin: another version exits 1 and names tool, pin and version", () => {
  for (const other of ["0.0.28", "0.0.270"]) {
    const r = run({ tools: { blood: `blood ${other} (#0)` }, args: ["blood"] });
    assert.equal(r.code, 1);
    assert.deepEqual(r.lines, [`blood: pinned 0.0.27, found ${other}: MISMATCH`]);
  }
});

test("toolchain.version_pin: a missing tool exits 2", () => {
  assert.equal(run({}).code, 2);
  assert.equal(run({ tools: { blood }, lean }).code, 2);
  assert.equal(run({ tools: { blood }, lean, args: ["blood"] }).code, 0);
});

test("toolchain.version_pin: lean is compared once its pin file exists", () => {
  const version = (v) => `Lean (version ${v}, x86_64-unknown-linux-gnu, commit 0, Release)`;
  assert.equal(run({ tools: { blood, lean: version("4.37.0") }, lean }).code, 0);
  assert.equal(run({ tools: { blood, lean: version("4.37.1") }, lean }).code, 1);
});

test("toolchain.version_pin: an unknown tool name is a usage error", () => {
  assert.equal(run({ tools: { blood }, args: ["node"] }).code, 2);
});
