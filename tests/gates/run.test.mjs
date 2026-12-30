// The self-test runner itself, on a scratch tree with one stand-in gate.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const gate = `#!/bin/sh
[ -d "$2" ] || exit 2
[ -f "$2/bad" ] || exit 0
echo "bad:1: sample: R-1 $NOTE$4" >&2
echo "bad:2: sample: R-1 second" >&2
exit 1
`;
const base = {
  "tools/gate/sample": gate,
  "tools/gate/sample.rules": "not a gate",
  "tests/gates/sample/clean/expect": "0\n",
  "tests/gates/sample/clean/tree/good": "",
  "tests/gates/sample/bad/expect": "1\nbad:1: sample: R-1 found\n",
  "tests/gates/sample/bad/env": "NOTE=found\n",
  "tests/gates/sample/bad/tree/bad": "",
};

function run(edit = {}, args = []) {
  const root = mkdtempSync(join(tmpdir(), "gates-"));
  try {
    mkdirSync(join(root, "tests/gates"), { recursive: true });
    cpSync(join(import.meta.dirname, "run"), join(root, "tests/gates/run"));
    for (const [name, text] of Object.entries({ ...base, ...edit })) {
      if (text === null) continue;
      mkdirSync(dirname(join(root, name)), { recursive: true });
      writeFileSync(join(root, name), text, { mode: 0o755 });
    }
    return spawnSync(join(root, "tests/gates/run"), args, { encoding: "utf8" }).status;
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
const none = (prefix) => Object.fromEntries(Object.keys(base).filter((k) => k.startsWith(prefix)).map((k) => [k, null]));

test("gates that behave as their fixtures say pass", () => {
  assert.equal(run(), 0);
  assert.equal(run({}, ["sample"]), 0);
});

test("a different exit code or first violation line fails", () => {
  assert.equal(run({ "tests/gates/sample/clean/expect": "1\nbad:1: sample: R-1 found\n" }), 1);
  assert.equal(run({ "tests/gates/sample/bad/expect": "0\n" }), 1);
  assert.equal(run({ "tests/gates/sample/bad/expect": "1\nbad:1: sample: R-2 found\n" }), 1);
});

test("a gate without fixtures, or one that passes on a missing root, fails", () => {
  assert.equal(run(none("tests/gates/sample/")), 1);
  assert.equal(run({ "tools/gate/sample": gate.replace("exit 2", "exit 0") }), 1);
});

test("a gate that accepts --map must refuse a map that is not JSON", () => {
  const withMap = (code) => gate.replace("[ -d", `[ "$1" = "--map" ] && exit ${code}\n[ -d`);
  assert.equal(run({ "tools/gate/sample": withMap(2) }), 0);
  assert.equal(run({ "tools/gate/sample": withMap(0) }), 1);
});

test("arguments are passed with the case directory filled in", () => {
  const args = "--map\n{case}/map.json\n";
  assert.equal(run({ "tests/gates/sample/bad/args": args }), 1);
});

test("no gate at all passes; an unknown gate and a malformed fixture cannot run", () => {
  assert.equal(run(none("")), 0);
  assert.equal(run({}, ["other"]), 2);
  assert.equal(run({ "tests/gates/sample/bad/expect": "1\n" }), 2);
});
// probe
