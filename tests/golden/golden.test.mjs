// Tests of the golden set (RFC-0016): trace.golden.deterministic, trace.golden.regeneration and
// trace.schema.valid. They need the executable that `lake build` leaves in spec/.lake/build/bin.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { canonical, root, run, valid } from "./trace.mjs";

const committed = join(root, "vectors/golden");
const scratch = mkdtempSync(join(tmpdir(), "golden-"));
after(() => rmSync(scratch, { recursive: true }));

function generate(name) {
  const dir = join(scratch, name);
  const { status, stderr } = run("golden", "--out", dir);
  assert.equal(status, 0, stderr);
  return dir;
}

// The comparison of the job `lean`: 0 for equal directories, 1 for a difference.
const compare = (a, b) => spawnSync("diff", ["-r", a, b]).status;

const manifest = JSON.parse(readFileSync(join(committed, "manifest.json"), "utf8"));
const lines = (path) => readFileSync(join(committed, path), "utf8").split("\n").slice(0, -1);
const records = manifest.files.flatMap(({ path }) => lines(path).map((line) => JSON.parse(line)));

test("two runs write the same bytes, which are the committed ones", () => {
  const first = generate("first");
  assert.equal(compare(first, generate("second")), 0);
  assert.equal(compare(first, committed), 0);
});

test("the comparison reports a changed byte, a missing file and an additional file", () => {
  const fresh = generate("fresh");
  const copy = (name) => {
    const dir = join(scratch, name);
    cpSync(committed, dir, { recursive: true });
    return dir;
  };
  const changed = copy("changed");
  const bytes = readFileSync(join(changed, "ntt.ndjson"));
  bytes[bytes.length - 10] ^= 1;
  writeFileSync(join(changed, "ntt.ndjson"), bytes);
  assert.equal(compare(fresh, changed), 1);
  const missing = copy("missing");
  rmSync(join(missing, "signer.ndjson"));
  assert.equal(compare(fresh, missing), 1);
  const additional = copy("additional");
  writeFileSync(join(additional, "extra.ndjson"), "");
  assert.equal(compare(fresh, additional), 1);
});

test("every line satisfies the schema and is in canonical form", () => {
  for (const { path } of manifest.files)
    for (const [i, line] of lines(path).entries()) {
      const record = JSON.parse(line);
      assert.ok(valid(record), `${path}:${i + 1} violates the schema`);
      assert.ok(canonical(record) === line, `${path}:${i + 1} is not in canonical form`);
    }
  const [sample] = records;
  for (const wrong of [{ ...sample, x: 1 }, { ...sample, v: 2 }, { ...sample, suite: "kem" }, { ...sample, case: -1 },
    { ...sample, in: { state: null } }, { ...sample, seed: "0" }, { ...sample, out: undefined, point: "hash" }])
    assert.ok(!valid(wrong));
});

test("the manifest describes the files and holds the five loop bounds", () => {
  assert.deepEqual(readdirSync(committed).sort(), [...manifest.files.map(({ path }) => path), "manifest.json"].sort());
  for (const { path, suite, tier, records: count, bytes, sha256 } of manifest.files) {
    const content = readFileSync(join(committed, path));
    assert.equal(content.length, bytes);
    assert.equal(createHash("sha256").update(content).digest("hex"), sha256);
    assert.equal(lines(path).length, count);
    assert.equal(content.at(-1), 10);
    assert.equal(tier, "pr");
    for (const line of lines(path)) assert.equal(JSON.parse(line).suite, suite);
  }
  assert.equal(manifest.schema, "sanguine.vectors/v1");
  assert.equal(manifest.kind, "golden");
  assert.equal(manifest.toolchain, readFileSync(join(root, "spec/lean-toolchain"), "utf8").trim());
  assert.deepEqual(manifest.constants, {
    MLKEM_SAMPLE_NTT_MAX_BYTES: 840,
    MLDSA_REJ_NTT_POLY_MAX_BYTES: 894,
    MLDSA_REJ_BOUNDED_POLY_MAX_BYTES: 481,
    MLDSA_SAMPLE_IN_BALL_MAX_BYTES: 221,
    MLDSA_SIGN_MAX_ITERATIONS: 814,
  });
});

test("the set covers its points, rejections and signer answers", () => {
  const seen = (values) => [...new Set(values)].filter((value) => value !== undefined).sort();
  assert.deepEqual(seen(records.map(({ point }) => point)), [
    "hash.keccak.f1600", "hash.sha256.compress", "hash.sha512.compress", "hash.shake.squeeze", "marrow.draws",
    "mlkem.decaps", "mlkem.encaps", "mlkem.keygen", "mlkem.kpke.decrypt", "mlkem.kpke.encrypt", "mlkem.kpke.keygen",
    "mlkem.sample_cbd", "mlkem.sample_ntt", "ntt.3329.forward", "ntt.3329.inverse", "ntt.3329.multiply",
    "ntt.8380417.forward", "ntt.8380417.inverse", "shrincs.signer.step"]);
  assert.deepEqual(seen(records.map(({ expect }) => expect)),
    ["CiphertextLength", "DecapsKeyHash", "EncapsKeyModulus", "PublicKeyLength", "SecretKeyLength"]);
  const signer = records.filter(({ suite }) => suite === "signer");
  const output = (name) => seen(signer.map(({ out }) => out[name]));
  assert.deepEqual(output("enrollment"), ["enrolled", "known", "refused"]);
  assert.deepEqual(output("path"), ["stateful", "stateless"]);
  assert.deepEqual(output("reason"), ["exhausted", "missing", "uncertain"]);
  assert.deepEqual(output("moved"), [0, 1]);
  assert.equal(seen(signer.map((record) => record.in.event)).length, 7);
});
