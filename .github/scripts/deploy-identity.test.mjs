// ci.deploy.identity (RFC-0021).
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const commit = "a".repeat(40);
const module = "not really a module";
const sha = (text) => createHash("sha256").update(text).digest("hex");

function run({ site = {}, job = {}, bytes = module, ask = commit, without } = {}) {
  const root = mkdtempSync(join(tmpdir(), "identity-"));
  try {
    for (const d of ["dist/data", "dist/wasm"]) mkdirSync(join(root, d), { recursive: true });
    const good = { commit, wasm_sha256: sha(module) };
    writeFileSync(join(root, "dist/data/build.json"), JSON.stringify({ ...good, ...site }));
    writeFileSync(join(root, "dist/wasm/sanguine.wasm"), bytes);
    writeFileSync(join(root, "build.json"), JSON.stringify({ ...good, ...job }));
    if (without) rmSync(join(root, without));
    // The Pages action packs the site like this.
    execFileSync("tar", ["--dereference", "--hard-dereference", "--directory", join(root, "dist"), "-cf", join(root, "artifact.tar"), "."]);
    const r = spawnSync(process.execPath, [join(import.meta.dirname, "deploy-identity"), join(root, "artifact.tar"), join(root, "build.json"), ask], { encoding: "utf8" });
    return [r.status, r.stderr];
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test("ci.deploy.identity: the site of this commit and this run passes", () => {
  assert.deepEqual(run(), [0, ""]);
});

test("ci.deploy.identity: another commit or another module fails", () => {
  for (const [edit, what] of [
    [{ site: { commit: "b".repeat(40) } }, /the commit of the site/],
    [{ ask: "b".repeat(40) }, /the commit of the site/],
    [{ bytes: "another module" }, /by the record of the site/],
    [{ site: { wasm_sha256: sha("x") } }, /by the record of the site/],
    [{ job: { wasm_sha256: sha("x") } }, /by the record of the wasm job/],
  ]) {
    const [status, err] = run(edit);
    assert.equal(status, 1);
    assert.match(err, what);
  }
});

test("ci.deploy.identity: a missing file or argument is exit 2", () => {
  assert.equal(run({ without: "dist/data/build.json" })[0], 2);
  assert.equal(run({ without: "build.json" })[0], 2);
  assert.equal(run({ ask: "main" })[0], 2);
});
