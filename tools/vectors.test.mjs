// Tests of tools/vectors (RFC-0017) on small trees, with a local server in place of the network.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { canonical, valid, validator } from "../tests/golden/trace.mjs";

const repository = fileURLToPath(new URL("../", import.meta.url));
const scratch = mkdtempSync(join(tmpdir(), "vectors-"));
const COMMIT = "a".repeat(40);
const OTHER = "b".repeat(40);
const LOCK = "vectors/acvp.lock.json";
const sha256 = (data) => createHash("sha256").update(data).digest("hex");
const names = { prompt: "ML-KEM-keyGen-FIPS203/prompt.json", expected: "ML-KEM-keyGen-FIPS203/expectedResults.json" };
const body = (role) => JSON.stringify({ vsId: 1, algorithm: "ML-KEM", mode: "keyGen", revision: "FIPS203", role });
const urlOf = (commit, path) => `https://raw.githubusercontent.com/usnistgov/ACVP-Server/${commit}/gen-val/json-files/${path}`;

let requests = [];
const server = createServer((request, response) => {
  requests.push(request.url);
  const role = Object.keys(names).find((r) => request.url.endsWith(`/${names[r]}`));
  response.writeHead(role ? 200 : 404).end(role && body(role));
});
let base;
before(async () => {
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => {
  server.close();
  rmSync(scratch, { recursive: true });
});

let trees = 0;
// A tree with the tool, a lock file of one directory and a golden manifest. `files` are added to it.
function tree(files = {}, change = () => {}) {
  const root = join(scratch, `${trees++}`);
  const lock = {
    schema: "sanguine.vectors/v1", kind: "acvp",
    source: { repository: "https://example.invalid/r", tag: "v1", commit: COMMIT, root: "gen-val/json-files/" },
    sets: [{
      name: "ML-KEM-keyGen-FIPS203", algorithm: "ML-KEM", mode: "keyGen", revision: "FIPS203",
      files: Object.entries(names).map(([role, path]) =>
        ({ role, path, url: urlOf(COMMIT, path), bytes: body(role).length, sha256: sha256(body(role)) })),
      pull_request: ["ML-KEM-512"],
    }],
  };
  change(lock);
  const golden = { schema: "sanguine.vectors/v1", kind: "golden", files: [{ path: "g.ndjson", bytes: 3, sha256: sha256("{}\n") }] };
  const all = { [LOCK]: JSON.stringify(lock), "vectors/golden/manifest.json": JSON.stringify(golden), "vectors/golden/g.ndjson": "{}\n", ...files };
  for (const [path, text] of Object.entries(all)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  mkdirSync(join(root, "tools"));
  cpSync(join(repository, "tools/vectors"), join(root, "tools/vectors"));
  return root;
}

function run(root, args, path = process.env.PATH) {
  return new Promise((done) => execFile(process.execPath, [join(root, "tools/vectors"), ...args], { env: { ...process.env, PATH: path } },
    (error, stdout, stderr) => done({ code: error ? error.code : 0, stdout, stderr })));
}
const cache = (root) => (existsSync(join(root, "vectors/cache")) ? readdirSync(join(root, "vectors/cache"), { recursive: true }).filter((f) => f.includes(".")).sort() : []);
const read = (root, path) => JSON.parse(readFileSync(join(root, path), "utf8"));

test("vectors.fetch.hash_mismatch: a file that differs from the lock never reaches the cache", async () => {
  for (const change of [(f) => (f.sha256 = f.sha256.replace(/^./, (c) => (c === "0" ? "1" : "0"))), (f) => f.bytes++]) {
    const root = tree({}, (lock) => change(lock.sets[0].files[0]));
    const { code, stderr } = await run(root, ["fetch", "--base", base]);
    assert.equal(code, 1);
    assert.match(stderr, /prompt\.json: size or SHA-256 differs/);
    assert.deepEqual(cache(root), []);
  }
});

test("vectors.fetch.offline: an unreachable origin fails after three attempts and leaves the cache as it was", async () => {
  const root = tree();
  assert.equal((await run(root, ["fetch", "--base", base])).code, 0);
  writeFileSync(join(root, "vectors/cache", names.prompt), "old");
  const { code, stderr } = await run(root, ["fetch", "--base", "http://127.0.0.1:1"]);
  assert.equal(code, 1);
  assert.match(stderr, /3 attempts/);
  assert.equal(readFileSync(join(root, "vectors/cache", names.prompt), "utf8"), "old");
  requests = [];
  const absent = tree({}, (lock) => {
    lock.sets[0].name = "SHA2-256-1.0";
    for (const f of lock.sets[0].files) for (const key of ["path", "url"]) f[key] = f[key].replace("ML-KEM-keyGen-FIPS203", "SHA2-256-1.0");
  });
  assert.match((await run(absent, ["fetch", "--base", base])).stderr, /HTTP status 404 \(3 attempts\)/);
  assert.equal(requests.length, 3);
});

test("vectors.fetch.idempotent: a second fetch makes no request, and a changed file is restored", async () => {
  const root = tree();
  requests = [];
  assert.equal((await run(root, ["fetch", "--base", base])).code, 0);
  assert.equal(requests.length, 2);
  assert.deepEqual(cache(root), Object.values(names).sort());
  assert.equal((await run(root, ["fetch", "--base", base])).code, 0);
  assert.equal(requests.length, 2);
  assert.equal((await run(root, ["verify"])).code, 0);
  appendFileSync(join(root, "vectors/cache", names.expected), " ");
  const { code, stderr } = await run(root, ["verify"]);
  assert.equal(code, 1);
  assert.match(stderr, /vectors\/cache\/ML-KEM-keyGen-FIPS203\/expectedResults\.json: /);
  assert.equal((await run(root, ["fetch", "--base", base])).code, 0);
  assert.equal(requests.length, 3);
  assert.equal((await run(root, ["verify"])).code, 0);
});

test("vectors.lock.url_pinned: a URL at another commit is refused by fetch and by verify", async () => {
  const root = tree({}, (lock) => (lock.sets[0].files[1].url = urlOf(OTHER, names.expected)));
  requests = [];
  for (const args of [["fetch", "--base", base], ["verify"]]) {
    const { code, stderr } = await run(root, args);
    assert.equal(code, 2);
    assert.match(stderr, /VP-3/);
  }
  assert.equal(requests.length, 0);
});

test("a usage error and an unusable lock file exit 2", async () => {
  const root = tree();
  for (const args of [[], ["get"], ["fetch", "--subset", "some"], ["fetch", "--tag", "v1"], ["fetch", "--base", "here"], ["verify", "--base", base],
    ["lock"], ["lock", "--tag", "v1", "--shrincs"]]) assert.equal((await run(root, args)).code, 2, args.join(" "));
  for (const text of ["{", "{}"]) assert.equal((await run(tree({ [LOCK]: text }), ["verify"])).code, 2);
  const outside = tree({}, (lock) => (lock.sets[0].files[0].path = "../prompt.json"));
  assert.equal((await run(outside, ["fetch", "--base", base])).code, 2);
});

test("verify names a missing cache file and a changed golden file", async () => {
  const root = tree({ "vectors/golden/g.ndjson": "[]\n" });
  const { code, stderr } = await run(root, ["verify"]);
  assert.equal(code, 1);
  for (const f of Object.values(names)) assert.ok(stderr.includes(`vectors/cache/${f}: missing`));
  assert.ok(stderr.includes("vectors/golden/g.ndjson: SHA-256 differs"));
});

// A directory with stand-ins for git, which knows the tag v2, and for sanguine-spec.
function stand(name, spec) {
  const bin = join(scratch, name);
  mkdirSync(bin);
  const scripts = { git: `case "$*" in *v2*) printf '${COMMIT}\\trefs/tags/v2\\n${OTHER}\\trefs/tags/v2^{}\\n';; esac`, "sanguine-spec": spec };
  for (const [file, text] of Object.entries(scripts)) {
    writeFileSync(join(bin, file), `#!/bin/sh\n${text}\n`);
    chmodSync(join(bin, file), 0o755);
  }
  return bin + delimiter + process.env.PATH;
}

test("lock --tag pins the commit of the tag and takes the counts from the classifier", async () => {
  const classified = { in_scope: 25, skipped: { prehash: 1, external_mu: 2, large_data: 3, bit_length: 4 } };
  const report = JSON.stringify({ by_parameter_set: [{ profile: "ML-KEM-512", passed: 0, failed: 0, classified }] });
  const path = stand("good", `case "$*" in *--classify*) echo '${report}';; *) exit 2;; esac`);
  const root = tree();
  const { code, stderr } = await run(root, ["lock", "--tag", "v2", "--base", base], path);
  assert.equal(code, 0, stderr);
  const lock = read(root, LOCK);
  assert.deepEqual([lock.source.tag, lock.source.commit], ["v2", OTHER]);
  assert.deepEqual(lock.sets[0].expected, [{ parameter_set: "ML-KEM-512", ...classified }]);
  assert.deepEqual(lock.sets[0].files.map((f) => [f.url, f.sha256]), Object.entries(names).map(([role, p]) => [urlOf(OTHER, p), sha256(body(role))]));
  assert.deepEqual(lock.sets[0].pull_request, ["ML-KEM-512"]);
  assert.equal((await run(root, ["verify"])).code, 0);
  assert.equal((await run(root, ["lock", "--tag", "v3", "--base", base], path)).code, 1);
  assert.deepEqual(read(root, LOCK), lock);
});

test("a classifier that fails leaves no count of an earlier pin", async () => {
  for (const [name, spec] of [["fails", "exit 1"], ["empty", "echo '{}'"]]) {
    const root = tree({}, (lock) => (lock.sets[0].expected = [{ parameter_set: "ML-KEM-512", in_scope: 1, skipped: {} }]));
    assert.equal((await run(root, ["lock", "--tag", "v2", "--base", base], stand(name, spec))).code, 1);
    const lock = read(root, LOCK);
    assert.equal(lock.source.commit, OTHER);
    assert.ok(!("expected" in lock.sets[0]));
  }
});

test("lock --shrincs rewrites everything but the source, and verify covers each file", async () => {
  const D = "vectors/shrincs";
  const line = (profile) => `${JSON.stringify({ v: "sanguine.trace/v1", profile })}\n`;
  const source = { repository: "r", branch: "b", commit: "c", version: "0.2.0", reference: { path: `${D}/reference/shrincs.py`, sha256: sha256("ref") } };
  const files = {
    [`${D}/reference/shrincs.py`]: "ref", [`${D}/generate.py`]: "gen", [`${D}/golf.ndjson`]: "{}\n{}\n",
    [`${D}/baseline.ndjson`]: line("SHRINCS").repeat(3), [`${D}/baseline-slow.ndjson`]: line("SHRINCS"),
    [`${D}/plusref.ndjson`]: line("ShrincsPlusRef"), [`${D}/checker.ndjson`]: line("SHRINCS") + line("ShrincsPlusRef"),
    [`${D}/manifest.json`]: JSON.stringify({ schema: "sanguine.vectors/v1", kind: "shrincs", source }),
  };
  const root = tree(files);
  assert.equal((await run(root, ["fetch", "--base", base])).code, 0);
  assert.equal((await run(root, ["verify"])).code, 2);
  assert.equal((await run(root, ["lock", "--shrincs"])).code, 0);
  const manifest = read(root, `${D}/manifest.json`);
  assert.deepEqual(Object.keys(manifest), ["schema", "kind", "source", "generator", "files", "expected", "checker"]);
  assert.deepEqual(manifest.source, source);
  assert.deepEqual(manifest.generator, { path: `${D}/generate.py`, sha256: sha256("gen") });
  assert.deepEqual(manifest.files.map((f) => [f.path, f.tier, f.records]), [[`${D}/baseline.ndjson`, "pr", 3], [`${D}/baseline-slow.ndjson`, "nightly", 1],
    [`${D}/plusref.ndjson`, "nightly", 1], [`${D}/checker.ndjson`, "nightly", 2]]);
  assert.deepEqual(manifest.expected, [{ parameter_set: "SHRINCS", in_scope: 5, pull_request: 3 }, { parameter_set: "ShrincsPlusRef", in_scope: 2, pull_request: 0 }]);
  assert.deepEqual(manifest.checker, { path: `${D}/golf.ndjson`, records: 2, bytes: 6, sha256: sha256("{}\n{}\n") });
  assert.equal((await run(root, ["verify"])).code, 0);

  for (const path of Object.keys(files).filter((p) => !p.endsWith("manifest.json"))) {
    const text = files[path];
    writeFileSync(join(root, path), `${text}\n`);
    const { code, stderr } = await run(root, ["verify"]);
    assert.equal(code, 1);
    assert.ok(stderr.includes(`${path}: `));
    writeFileSync(join(root, path), text);
  }
  writeFileSync(join(root, D, "generate.py"), "gen2");
  assert.equal((await run(root, ["lock", "--shrincs"])).code, 0);
  assert.equal(read(root, `${D}/manifest.json`).generator.sha256, sha256("gen2"));
  assert.deepEqual(read(root, `${D}/manifest.json`).source, source);
  // A listed file may not vanish from the manifest without notice.
  rmSync(join(root, D, "plusref.ndjson"));
  assert.equal((await run(root, ["lock", "--shrincs"])).code, 1);
});

const SHRINCS = "vectors/shrincs";
const shrincs = JSON.parse(readFileSync(join(repository, SHRINCS, "manifest.json"), "utf8"));

test("vectors.shrincs.reference_hash: the vendored script is the pinned one, and verify accepts the directory", async () => {
  const pin = "cd481acc116bab3ada824498389e76735ca4a8f0beccfa7ee0fb8ab22228778a"; // RFC-0012, section Pin and authority
  assert.equal(sha256(readFileSync(join(repository, shrincs.source.reference.path))), pin);
  assert.equal(shrincs.source.reference.sha256, pin);
  assert.ok(readFileSync(join(repository, "NOTICE"), "utf8").includes(pin));
  const root = tree();
  cpSync(join(repository, SHRINCS), join(root, SHRINCS), { recursive: true });
  assert.equal((await run(root, ["fetch", "--base", base])).code, 0);
  assert.equal((await run(root, ["verify"])).code, 0);
});

test("every SHRINCS record satisfies the schema, is in canonical form and has a case number of its own", () => {
  const cases = new Set();
  const counts = {};
  for (const { path, tier, records } of shrincs.files) {
    const lines = readFileSync(join(repository, path), "utf8").split("\n").slice(0, -1);
    assert.equal(lines.length, records);
    for (const line of lines) {
      const record = JSON.parse(line);
      assert.ok(valid(record) && canonical(record) === line && !cases.has(record.case), `${path}: case ${record.case}`);
      cases.add(record.case);
      const count = (counts[record.profile] ??= { parameter_set: record.profile, in_scope: 0, pull_request: 0 });
      count.in_scope++;
      if (tier === "pr") count.pull_request++;
    }
  }
  assert.deepEqual(shrincs.expected, Object.values(counts));
});

test("vectors.shrincs.checker_entry: verify covers the checker input, whose lines satisfy their schema", async () => {
  const root = tree();
  cpSync(join(repository, SHRINCS), join(root, SHRINCS), { recursive: true });
  assert.equal((await run(root, ["fetch", "--base", base])).code, 0);
  assert.equal((await run(root, ["verify"])).code, 0);
  const path = `${SHRINCS}/golf.ndjson`;
  const data = readFileSync(join(root, path));
  const lines = data.toString().split("\n").slice(0, -1);
  assert.deepEqual([shrincs.checker.path, shrincs.checker.records], [path, lines.length]);
  const check = validator("golf-input.v1.schema.json");
  for (const line of lines) assert.ok(check(JSON.parse(line)) && JSON.stringify(JSON.parse(line)) === line);
  assert.ok(!check({ ...JSON.parse(lines[0]), more: 1 }));
  data[100] ^= 1;
  writeFileSync(join(root, path), data);
  const { code, stderr } = await run(root, ["verify"]);
  assert.equal(code, 1);
  assert.ok(stderr.includes(path));
});

test("vectors.shrincs.regenerate, plusref.overlay.constants: the generator gives the committed bytes, and stops at another reference", async () => {
  const root = join(scratch, `${trees++}`);
  const at = (path) => join(root, path);
  cpSync(join(repository, SHRINCS), at(""), { recursive: true });
  const generate = (...args) => new Promise((done) =>
    execFile("python3", ["-I", at("generate.py"), ...args], (error, stdout, stderr) => done({ code: error?.code ?? 0, stdout, stderr })));
  const change = (path) => {
    const data = readFileSync(at(path));
    data[100] ^= 1;
    writeFileSync(at(path), data);
    return data;
  };
  assert.equal((await generate("--check")).code, 0);
  const changed = change("baseline.ndjson");
  const { code, stdout } = await generate("--check", "--tier", "pr");
  assert.equal(code, 1);
  assert.match(stdout, /baseline\.ndjson: .*differs/);
  assert.deepEqual(readFileSync(at("baseline.ndjson")), changed); // --check writes nothing

  // The overlay for the other profile (GEN-5): the constants are its own, and the file keeps its hash.
  const constants = (overlay) => new Promise((done) => execFile("python3", ["-I", "-c", `import runpy, sys
sys.argv = ["generate"]
load = runpy.run_path(${JSON.stringify(at("generate.py"))})["load_reference"]
ref = load(${overlay})
print(*(getattr(ref, name) for name in ("WOTS_TW_CHAIN_COUNT", "FORS_DIGEST_SIZE", "SPHX_DIGEST_TREE_INDEX_SIZE", "SPHX_DIGEST_LEAF_INDEX_SIZE", "SPHX_SIGNATURE_SIZE", "SHRINCS_SL_SIGNATURE_SIZE")))`],
    (error, stdout) => done([error?.code ?? 0, stdout.trim()])));
  assert.deepEqual(await constants("True"), [0, "24 18 4 1 5024 5025"]);
  assert.deepEqual(await constants("False"), [0, "35 17 5 2 5776 5777"]);
  const reference = readFileSync(at("reference/shrincs.py"), "utf8");
  assert.equal(sha256(reference), shrincs.source.reference.sha256);
  // A constant that occurs twice, one with another value, and a derived one that does not follow from it.
  for (const [from, to, message] of [["WOTS_TW_CHAIN_BITS = 4\n", "WOTS_TW_CHAIN_BITS = 4\nWOTS_TW_CHAIN_BITS = 4\n", /WOTS_TW_CHAIN_BITS = 4 occurs 2 times/],
    ["SPHX_FORS_COUNT    = 10\n", "SPHX_FORS_COUNT    = 11\n", /SPHX_FORS_COUNT = 10 occurs 0 times/],
    ["SPHX_LAYER_COUNT   = 5\n", "SPHX_LAYER_COUNT   = 6\n", /with the overlay SPHX_\w+ is not/]]) {
    assert.equal(reference.split(from).length, 2);
    const text = reference.replace(from, to);
    writeFileSync(at("reference/shrincs.py"), text);
    writeFileSync(at("manifest.json"), JSON.stringify({ ...shrincs, source: { ...shrincs.source, reference: { ...shrincs.source.reference, sha256: sha256(text) } } }));
    const stopped = await generate("--check", "--tier", "nightly");
    assert.equal(stopped.code, 2);
    assert.match(stopped.stderr, message);
  }
  writeFileSync(at("reference/shrincs.py"), reference);
  writeFileSync(at("manifest.json"), JSON.stringify(shrincs));

  change("reference/shrincs.py");
  rmSync(at("baseline.ndjson"));
  for (const args of [["--check"], ["--tier", "pr"]]) {
    const stopped = await generate(...args);
    assert.equal(stopped.code, 2);
    assert.match(stopped.stderr, /shrincs\.py/);
  }
  assert.ok(!existsSync(at("baseline.ndjson")));
});

test("plusref.marking: both identifier tables call the profile of code 0x04F1 experimental", () => {
  for (const path of ["docs/spec/03-data-model.md", "docs/rfcs/RFC-0003-profile-dispatch.md"]) {
    const rows = readFileSync(join(repository, path), "utf8").split("\n").filter((line) => /^\|.*`0x04F1`/.test(line));
    assert.equal(rows.length, 1, path);
    assert.match(rows[0], /`0x04F1` \| ShrincsPlusRef \(experimental\)/);
  }
});
