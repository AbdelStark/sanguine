// The changed paths that spec-lock reads from a merge commit; the label rules are fixtures.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const gate = join(import.meta.dirname, "../../tools/gate/spec-lock");

test("a rename out of spec/ needs the label, a change on the base does not count, a plain commit cannot run", () => {
  const root = mkdtempSync(join(tmpdir(), "spec-lock-"));
  const git = (...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", ...args], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  const commit = () => (git("add", "-A"), git("commit", "-q", "-m", "x"), git("rev-parse", "HEAD"));
  const run = (sha) => {
    const event = join(root, ".git/event.json");
    writeFileSync(event, JSON.stringify({ pull_request: { labels: [], head: { sha } } }));
    return spawnSync(gate, ["--root", root], { encoding: "utf8", env: { ...process.env, GITHUB_EVENT_PATH: event } });
  };
  try {
    git("init", "-q", "-b", "main");
    mkdirSync(join(root, "spec"));
    writeFileSync(join(root, "spec/A.lean"), "theorem a : True := trivial\n");
    writeFileSync(join(root, "spec/B.lean"), "b\n");
    commit();
    git("checkout", "-q", "-b", "topic");
    renameSync(join(root, "spec/A.lean"), join(root, "A.lean"));
    const head = commit();
    git("checkout", "-q", "main");
    writeFileSync(join(root, "spec/B.lean"), "changed on the base\n");
    commit();
    assert.equal(run(head).status, 2);
    git("merge", "-q", "--no-ff", "-m", "merge", "topic");
    const merged = run(head);
    assert.equal(merged.stderr, "spec/A.lean:0: spec-lock: SL-2 change needs the label spec-change\n");
    assert.equal(merged.status, 1);
    assert.equal(run("0".repeat(40)).status, 2);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
