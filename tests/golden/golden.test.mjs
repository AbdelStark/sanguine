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
    assert.equal(tier, path.endsWith("-slow.ndjson") ? "nightly" : "pr");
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
  // CV-1: each point of the catalogue, in a file that every pull request replays.
  const catalogue = readFileSync(join(root, "spec/Sanguine/Trace/Catalogue.lean"), "utf8").match(/"[a-z]+(\.\w+)+"/g).map((name) => name.slice(1, -1)).sort();
  assert.equal(catalogue.length, 49);
  const pr = manifest.files.filter(({ tier }) => tier === "pr").flatMap(({ path }) => lines(path).map((line) => JSON.parse(line).point));
  assert.deepEqual(seen(pr), catalogue);
  assert.deepEqual(seen(records.map(({ expect }) => expect)),
    ["CiphertextLength", "ContextLength", "DecapsKeyHash", "EncapsKeyModulus", "PublicKeyLength", "SecretKeyLength",
      "SignatureLength", "StructureDepth", "false"]);
  const signer = records.filter(({ suite }) => suite === "signer");
  const output = (name) => seen(signer.map(({ out }) => out[name]));
  assert.deepEqual(output("enrollment"), ["enrolled", "known", "refused"]);
  assert.deepEqual(output("path"), ["stateful", "stateless"]);
  assert.deepEqual(output("reason"), ["exhausted", "missing", "uncertain"]);
  assert.deepEqual(output("moved"), [0, 1]);
  assert.equal(seen(signer.map((record) => record.in.event)).length, 7);
});

test("the signature files cover their sets, with the sizes of the data model", () => {
  const of = (path) => lines(path).map((line) => JSON.parse(line));
  const points = (all, profile) => [...new Set(all.filter((r) => r.profile === profile).map(({ point }) => point))].sort();
  const table = readFileSync(join(root, "docs/spec/03-data-model.md"), "utf8").split("\n### Profile sizes\n")[1].split("\n## ")[0];
  const sizes = new Map(table.split("\n").filter((line) => /^\| (ML|SLH)-DSA-/.test(line)).flatMap((line) => {
    const [names, pk, sk, , sig] = line.split("|").slice(1, -1).map((cell) => cell.trim());
    return names.split(", ").map((name) => [name, [pk, sk, sig].map((cell) => 2 * Number(cell.replace(",", "")))]);
  }));
  assert.equal(sizes.size, 15);
  const [mldsa, fast, slow] = ["mldsa.ndjson", "slhdsa.ndjson", "slhdsa-slow.ndjson"].map(of);
  const kernels = [...new Set(records.map(({ point }) => point).filter((point) => /^(mldsa|slh)\./.test(point)))].sort();
  assert.equal(kernels.length, 22);
  const endToEnd = (scheme) => ["marrow.draws", `${scheme}.keygen`, `${scheme}.sign`, `${scheme}.verify`];
  for (const [name, [pk, sk, sig]] of sizes) {
    const all = name.startsWith("ML") ? mldsa : name.endsWith("f") ? fast : slow;
    const own = all.filter((r) => r.profile === name);
    if (name.startsWith("ML")) assert.deepEqual(points(all, name), ["marrow.draws", ...kernels.filter((p) => p.startsWith("mldsa.")), "ntt.8380417.forward", "ntt.8380417.inverse"]);
    else assert.deepEqual(points(all, name), endToEnd("slh"));
    const [key] = own.filter(({ point }) => point.endsWith(".keygen"));
    const [signed] = own.filter(({ point }) => point.endsWith(".sign"));
    assert.deepEqual([key.out.pk.length, key.out.sk.length, signed.out.sig.length], [pk, sk, sig], name);
    assert.ok(own.some((r) => r.point.endsWith(".verify") && r.out.valid === 1 && r.in.sig === signed.out.sig && r.in.pk === key.out.pk));
    assert.deepEqual(own.filter(({ point }) => point === "marrow.draws").map((r) => r.in.op), ["keygen", "seal", "seal_deterministic", "verify"]);
  }
  for (const hash of ["SHA2", "SHAKE"])
    for (const n of [16, 24, 32]) {
      const name = `TOY-SLH-${hash}-${n}`;
      assert.deepEqual(points(fast, name), kernels.filter((p) => p.startsWith("slh.")));
      assert.deepEqual(new Set(fast.filter((r) => r.profile === name && r.expect).map((r) => r.point)), new Set(["slh.verify", "slh.ht.verify"]));
    }
  assert.deepEqual(slow.filter((r) => !sizes.has(r.profile)).map((r) => [r.point, r.profile, r.out.sig.length / 2]),
    [["slh.sign", "SHRINCS", 5776], ["slh.sign", "ShrincsPlusRef", 5024]]);
  // Each of the two variants of signing occurs for each family.
  for (const family of ["SHA2", "SHAKE"])
    assert.equal(new Set([...fast, ...slow].filter((r) => r.point === "slh.sign" && r.profile.startsWith(`SLH-DSA-${family}`)).map((r) => "addrnd" in r.in)).size, 2);
});

test("the SHRINCS files cover both paths, the ends of the counter and each refusal", () => {
  const all = lines("shrincs.ndjson").map((line) => JSON.parse(line));
  assert.ok(all.every((r) => r.profile === "SHRINCS"));
  const at = (point) => all.filter((r) => r.point === point);
  const signed = at("shrincs.sign");
  // The paths that a key takes for the counter 0, for the leaf count and without a counter.
  const paths = at("shrincs.keygen").filter((r) => !r.expect).map(({ in: { shape, depth }, out }) =>
    [0, shape === 0 ? depth + 1 : 2 ** depth, undefined].map((counter) =>
      signed.find((r) => r.in.sk === out.sk && r.in.counter === counter)?.out.stateful).join());
  assert.ok(paths.includes("1,0,0"));
  const beyond = at("shrincs.leaf_select").filter((r) => r.out.selected === 0).map((r) => r.in.counter);
  for (const counter of ["0000000000000100", "0000000100000000", "ffffffffffffffff"]) assert.ok(beyond.includes(counter));
  const refused = (point) => new Set(at(point).filter((r) => r.expect).map((r) => r.expect));
  assert.deepEqual(refused("shrincs.verify"), new Set(["false", "SignatureLength", "PublicKeyLength", "ContextLength"]));
  assert.deepEqual(refused("shrincs.keygen"), new Set(["StructureDepth"]));
  for (const kernel of ["wotsc", "fxmss"]) assert.deepEqual(refused(`shrincs.${kernel}.pk_from_sig`), new Set(["false"]));
  assert.ok(all.every((r) => !r.expect || Object.keys(r.out).length === 0));
  const without = signed.filter((r) => r.out.stateful === 0);
  assert.deepEqual(new Set(without.map((r) => "opt_rand" in r.in)), new Set([true, false]));
  for (const r of signed) assert.ok(at("shrincs.verify").some((v) => v.in.sig === r.out.sig && v.out.valid === 1));
});

test("the records of ShrincsPlusRef cover its points, and one seed gives it the stateful root of the baseline", () => {
  const [baseline, slow] = ["shrincs.ndjson", "shrincs-slow.ndjson"].map((path) => lines(path).map((line) => JSON.parse(line)));
  const own = slow.filter((r) => r.profile === "ShrincsPlusRef");
  assert.deepEqual(new Set(own.map((r) => r.point)), new Set(baseline.map((r) => r.point)));
  assert.deepEqual(own.filter((r) => r.point === "marrow.draws").map((r) => r.in.op), ["keygen_vein", "seal_vein_stateful", "seal_vein_stateless"]);
  const signed = own.filter((r) => r.point === "shrincs.sign");
  assert.deepEqual(new Set(signed.filter((r) => !r.out.stateful).map((r) => r.out.sig.length / 2)), new Set([5025]));
  assert.ok(signed.some((r) => r.out.stateful && r.out.sig.length / 2 === 548));
  for (const r of signed) assert.ok(own.some((v) => v.point === "shrincs.verify" && v.in.sig === r.out.sig && v.out.valid === 1));
  const [key] = own.filter((r) => r.point === "shrincs.keygen");
  const twin = baseline.find((r) => r.point === "shrincs.keygen" && ["seed", "shape", "depth"].every((name) => r.in[name] === key.in[name]));
  // The public key is the public seed, the stateless root and the stateful root, of 16 bytes each.
  assert.deepEqual([0, 32, 64].map((at) => key.out.pk.slice(at, at + 32) === twin.out.pk.slice(at, at + 32)), [true, false, true]);
});
