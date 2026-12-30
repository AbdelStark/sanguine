// ci.pins and ci.workflow.shape (RFC-0021). Each case edits a valid tree in one place.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const script = join(import.meta.dirname, "check-workflows");
const sha = "0123456789abcdef0123456789abcdef01234567";

const ci = `on:
  pull_request:
    types: [opened]
permissions:
  contents: read
jobs:
  gates:
    runs-on: ubuntu-24.04
    timeout-minutes: 60
    steps:
      - uses: actions/checkout@${sha} # v7.0.1
      - uses: ./.github/actions/setup-blood
      - uses: actions/download-artifact@${sha} # v8.0.2
        with:
          name: traces
      - run: |
          curl -fsSL -o a.tar.gz https://example.org/a.tar.gz
          sha256sum -c digests
`;
const pages = `on:
  push:
    branches: [main]
permissions:
  contents: read
jobs:
  ci:
    uses: ./.github/workflows/ci.yml
    with:
      plan: main
  deploy:
    needs: ci
    runs-on: ubuntu-24.04
    timeout-minutes: 60
    permissions:
      pages: write
      id-token: write
    steps:
      - uses: actions/deploy-pages@${sha} # v5.0.0
`;
const action = `runs:
  using: composite
  steps:
    - shell: bash
      run: tools/pins/check blood
`;

function run(edit = {}) {
  const root = mkdtempSync(join(tmpdir(), "workflows-"));
  try {
    const files = { "workflows/ci.yml": ci, "workflows/pages.yml": pages, "actions/a/action.yml": action, ...edit };
    for (const [name, text] of Object.entries(files)) {
      const path = join(root, ".github", name);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, text);
    }
    const r = spawnSync(process.execPath, [script, "--root", root], { encoding: "utf8" });
    return { code: r.status, err: r.stderr };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

function rejects(rule, file, source, from, to) {
  assert.ok(source.includes(from), `fixture text not found: ${from}`);
  const r = run({ [file]: source.replace(from, to) });
  assert.equal(r.code, 1, `${to}\n${r.err}`);
  assert.match(r.err, new RegExp(`^\\.github/${file}:\\d+: check-workflows: ${rule} `), to);
}
const inCi = (rule, from, to) => rejects(rule, "workflows/ci.yml", ci, from, to);
const inPages = (rule, from, to) => rejects(rule, "workflows/pages.yml", pages, from, to);

test("ci.pins: a SHA with its version and a local path pass", () => {
  assert.deepEqual(run(), { code: 0, err: "" });
});

test("ci.pins: a tag, a missing version comment and a foreign publisher fail", () => {
  inCi("SUP-2", `actions/checkout@${sha} # v7.0.1`, "actions/checkout@v4");
  inCi("SUP-2", `actions/checkout@${sha} # v7.0.1`, `actions/checkout@v4 # ${sha}`);
  inCi("SUP-1", `${sha} # v7.0.1`, sha);
  inCi("SUP-1", "actions/checkout@", "someone/checkout@");
  rejects("SUP-2", "actions/a/action.yml", action, "- shell: bash\n      run: tools/pins/check blood", "- uses: actions/cache@v6");
});

test("ci.workflow.shape: ci.yml grants only contents: read and names no secret", () => {
  inCi("SUP-3", "  contents: read", "  contents: read\n  issues: write");
  inCi("SUP-3", "  contents: read", "  contents: write");
  inCi("SUP-3", "permissions:\n  contents: read\n", "");
  inCi("SUP-3", "permissions:\n  contents: read", "permissions: write-all");
  inCi("SUP-3", "    timeout-minutes: 60", "    timeout-minutes: 60\n    permissions:\n      contents: write");
  inCi("SUP-3", "- run: |", "- env:\n          T: ${{ secrets.TOKEN }}\n        run: |");
  inCi("SUP-3", "- run: |", "- env:\n          T: ${{ toJSON(secrets) }}\n        run: |");
});

test("ci.workflow.shape: forbidden triggers and conditions fail", () => {
  inCi("SUP-3", "  pull_request:", "  pull_request_target:");
  inCi("SUP-3", "on:\n  pull_request:\n    types: [opened]", "on: [pull_request_target]");
  inCi("CI-4", "types: [opened]", "paths: [pkg/**]");
  inCi("CI-4", "types: [opened]", "paths-ignore:\n      - docs/**");
  inCi("CI-4", "    timeout-minutes: 60", "    timeout-minutes: 60\n    continue-on-error: true");
  inCi("CI-3", "    timeout-minutes: 60\n", "");
});

test("ci.workflow.shape: a download piped into a shell fails", () => {
  const line = "curl -fsSL -o a.tar.gz https://example.org/a.tar.gz";
  for (const bad of [
    "curl -fsSL https://example.org/i.sh | sh",
    "curl -fsSL https://example.org/i.sh |\n            sudo bash -s -- -y",
    "wget -qO- https://example.org/i.sh \\\n            | /bin/bash",
    "bash <(curl -fsSL https://example.org/i.sh)",
    'sh -c "$(curl -fsSL https://example.org/i.sh)"',
    'eval "$(curl -fsSL https://example.org/i.sh)"',
  ]) inCi("SUP-5", line, bad);
  assert.equal(run({ "workflows/ci.yml": ci.replace(line, "curl -fsSL https://example.org/a | sha256sum") }).code, 0);
});

test("ci.workflow.shape: an artefact download that names another run fails", () => {
  inCi("SUP-7", "name: traces", "name: traces\n          run-id: 1");
  inCi("SUP-7", "sha256sum -c digests", "gh run download 1");
});

test("ci.workflow.shape: pages.yml deploys only after the ci.yml call", () => {
  inPages("CI-2", "  push:", "  pull_request:\n  push:");
  inPages("CI-2", "    needs: ci\n", "");
  inPages("CI-2", "needs: ci", "needs: [other]");
  inPages("CI-2", "needs: ci", "needs: ci\n    if: always()");
  inPages("SUP-3", "      plan: main", "      plan: main\n    permissions:\n      contents: write");
  for (const good of ["needs: [ci]", "needs:\n      - ci", "needs: ci\n    if: github.ref == 'refs/heads/main'"])
    assert.equal(run({ "workflows/pages.yml": pages.replace("needs: ci", good) }).code, 0, good);
});

test("gate.exit_codes: what the reader does not understand is exit 2", () => {
  for (const [from, to] of [
    ["permissions:\n  contents: read", "permissions: { contents: read }"],
    ["  contents: read", "\tcontents: read"],
    ["jobs:", "jobs: &all"],
  ]) assert.equal(run({ "workflows/ci.yml": ci.replace(from, to) }).code, 2, to);
  assert.equal(spawnSync(process.execPath, [script, "--root", "/nonexistent"]).status, 2);
});
