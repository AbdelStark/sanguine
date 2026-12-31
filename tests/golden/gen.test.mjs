// Tests of seeded generation (RFC-0016): trace.gen.reproducible, the plan form of `gen`, and rule CV-2.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { canonical, root, run, valid } from "./trace.mjs";

const scratch = mkdtempSync(join(tmpdir(), "gen-"));
after(() => rmSync(scratch, { recursive: true }));

const planFile = join(root, "vectors/fuzz.plan.json");
const plan = JSON.parse(readFileSync(planFile, "utf8"));
const fresh = (n) => Array.from({ length: n }, (_, i) => ["--fresh", `${i}f`.repeat(32)]).flat();
const parse = (text) => text.split("\n").slice(0, -1).map((line) => JSON.parse(line));
const file = (suite, seed) => `${suite}.${seed.slice(0, 8)}.ndjson`;

function gen(...args) {
  const { status, stdout, stderr } = run("gen", ...args);
  assert.equal(status, 0, stderr);
  return stdout;
}

test("one suite, seed and count give one output, and a smaller count a prefix of it", () => {
  for (const { suite, cases } of plan.suites) {
    const count = Math.min(8, cases.pr); // the cases of shrincs take seconds
    const all = gen("--suite", suite, "--seed", "01", "--count", `${count}`);
    assert.ok(all === gen("--suite", suite, "--seed", "01", "--count", `${count}`));
    const half = gen("--suite", suite, "--seed", "01", "--count", `${count / 2}`);
    assert.ok(half.length < all.length && all.startsWith(half));
    assert.equal(gen("--suite", suite, "--seed", "01", "--count", "0"), "");
    assert.ok(all !== gen("--suite", suite, "--seed", "02", "--count", `${count}`));
  }
});

test("the plan holds the suites, seeds and counts of RFC-0016", () => {
  assert.deepEqual(plan.suites.map(({ suite, seeds, cases }) => [suite, seeds.length, cases.pr, cases.nightly]),
    [["hash", 2, 256, 4096], ["ntt", 2, 256, 4096], ["mlkem", 2, 48, 768], ["mldsa", 2, 24, 384],
      ["slhdsa", 2, 48, 768], ["shrincs", 2, 4, 32], ["signer", 2, 16, 256]]);
  assert.deepEqual(plan.fresh, { pr: 1, nightly: 4 });
});

const pr = join(scratch, "pr");

test("tier pr with a fresh seed writes 21 files with the counts of the plan", () => {
  gen("--plan", planFile, "--tier", "pr", "--out", pr, ...fresh(1));
  const expected = plan.suites.flatMap(({ suite, seeds, cases }) =>
    [...seeds, fresh(1)[1]].map((seed) => [file(suite, seed), suite, seed, cases.pr]));
  assert.deepEqual(readdirSync(pr).sort(), expected.map(([name]) => name).sort());
  assert.equal(expected.length, 21);
  for (const [name, suite, seed, count] of expected) {
    let next = 0;
    for (const line of readFileSync(join(pr, name), "utf8").split("\n").slice(0, -1)) {
      const record = JSON.parse(line);
      assert.ok(valid(record) && canonical(record) === line, `${name}: case ${record.case}`);
      assert.equal(record.suite, suite);
      // The first record of a case carries the seed, and cases follow each other without a gap.
      if ("seed" in record) assert.deepEqual([record.seed, record.case], [seed, next++]);
      else assert.equal(record.case, next - 1);
    }
    assert.equal(next, count);
  }
});

test("a file of the plan form is the output of the suite form", () => {
  const { suite, seeds, cases } = plan.suites.find((entry) => entry.suite === "signer");
  assert.ok(readFileSync(join(pr, file(suite, seeds[0])), "utf8") ===
    gen("--suite", suite, "--seed", seeds[0], "--count", `${cases.pr}`));
});

test("tier nightly takes four fresh seeds, and either tier takes none", () => {
  const small = join(scratch, "small.json");
  const suites = plan.suites.map((entry) => ({ ...entry, cases: { pr: 1, nightly: 2 } }));
  writeFileSync(small, JSON.stringify({ ...plan, suites }));
  for (const [tier, seeds, files] of [["nightly", 4, 42], ["nightly", 0, 14], ["pr", 0, 14]]) {
    const dir = join(scratch, `${tier}-${seeds}`);
    gen("--plan", small, "--tier", tier, "--out", dir, ...fresh(seeds));
    assert.equal(readdirSync(dir).length, files);
  }
});

test("a wrong number of fresh seeds and an unusable plan are usage errors that write nothing", () => {
  const written = (name, content) => {
    const path = join(scratch, name);
    writeFileSync(path, content);
    return path;
  };
  const changed = (name, change) => written(name, JSON.stringify({ ...plan, ...change }));
  const [hash] = plan.suites;
  const repeated = { ...hash, seeds: [hash.seeds[0], hash.seeds[0]] };
  for (const [path, tier, seeds] of [
    [planFile, "pr", 2], [planFile, "nightly", 1], [join(scratch, "absent.json"), "pr", 0],
    [written("text.json", "plan"), "pr", 0], [changed("kind.json", { kind: "golden" }), "pr", 0],
    [changed("suite.json", { suites: [{ ...hash, suite: "kem" }] }), "pr", 0],
    [changed("seed.json", { suites: [{ ...hash, seeds: ["0g"] }] }), "pr", 0],
    [changed("repeated.json", { suites: [repeated] }), "pr", 0]]) {
    const dir = join(scratch, "refused");
    const { status, stdout, stderr } = run("gen", "--plan", path, "--tier", tier, "--out", dir, ...fresh(seeds));
    assert.equal(status, 2, path);
    assert.equal(stdout, "");
    assert.notEqual(stderr, "");
    assert.throws(() => readdirSync(dir), { code: "ENOENT" });
  }
});

test("the first fixed seed of each suite reaches every point the suite emits", () => {
  const catalogue = {
    hash: ["hash.keccak.f1600", "hash.sha256.compress", "hash.sha512.compress", "hash.shake.squeeze"],
    ntt: ["ntt.3329.forward", "ntt.3329.inverse", "ntt.3329.multiply", "ntt.8380417.forward", "ntt.8380417.inverse"],
    mlkem: ["marrow.draws", "mlkem.decaps", "mlkem.encaps", "mlkem.keygen", "mlkem.kpke.decrypt", "mlkem.kpke.encrypt",
      "mlkem.kpke.keygen", "mlkem.sample_cbd", "mlkem.sample_ntt", "ntt.3329.forward", "ntt.3329.inverse",
      "ntt.3329.multiply"],
    mldsa: ["marrow.draws", "mldsa.decompose", "mldsa.expand_a", "mldsa.expand_mask", "mldsa.expand_s", "mldsa.keygen",
      "mldsa.make_hint", "mldsa.power2round", "mldsa.sample_in_ball", "mldsa.sign", "mldsa.use_hint", "mldsa.verify",
      "ntt.8380417.forward", "ntt.8380417.inverse"],
    slhdsa: ["slh.fors.node", "slh.fors.pk_from_sig", "slh.ht.verify", "slh.keygen", "slh.sign", "slh.verify",
      "slh.wots.chain", "slh.wots.pk_from_sig", "slh.wots.pkgen", "slh.xmss.node", "slh.xmss.pk_from_sig"],
    shrincs: ["shrincs.fxmss.node", "shrincs.fxmss.pk_from_sig", "shrincs.keygen", "shrincs.leaf_select", "shrincs.sign",
      "shrincs.verify", "shrincs.wotsc.grind", "shrincs.wotsc.pk_from_sig"],
    signer: ["shrincs.signer.step"],
  };
  for (const { suite, seeds } of plan.suites) {
    const records = parse(readFileSync(join(pr, file(suite, seeds[0])), "utf8"));
    assert.deepEqual([...new Set(records.map(({ point }) => point))].sort(), catalogue[suite]);
  }
});

test("signer scripts have the shape of RFC-0016 and reach every event and answer", () => {
  const { suite, seeds } = plan.suites.find((entry) => entry.suite === "signer");
  for (const seed of seeds) {
    const records = parse(readFileSync(join(pr, file(suite, seed)), "utf8"));
    const events = new Set(records.map((record) => record.in.event));
    assert.equal(events.size, 7);
    const answers = (name) => [...new Set(records.map(({ out }) => out[name]))].filter((x) => x !== undefined).sort();
    assert.deepEqual(answers("path"), ["stateful", "stateless"]);
    assert.deepEqual(answers("moved"), [0, 1]);
    for (const script of Object.values(Object.groupBy(records, (record) => record.case))) {
      assert.ok(script.length >= 8 && script.length <= 24);
      const first = new Map();
      const signed = new Set();
      for (const { in: input, out } of script) {
        if (!("key" in input)) continue;
        if (!first.has(input.key)) first.set(input.key, input);
        const { seed: keySeed, shape, depth, capacity } = first.get(input.key);
        if (input.event === "enroll") {
          assert.deepEqual([input.seed, input.shape, input.depth, input.capacity], [keySeed, shape, depth, capacity]);
          assert.equal(capacity, shape === 0 ? depth + 1 : 2 ** depth);
        }
        if (out.path !== "stateful") continue;
        assert.ok(!signed.has(`${input.key}:${out.counter}`));
        signed.add(`${input.key}:${out.counter}`);
      }
      assert.ok(first.size === 1 || first.size === 2);
      for (const { event } of first.values()) assert.equal(event, "enroll");
    }
  }
});

// The records of each case of a file of tier pr.
const casesOf = (suite, seed) =>
  Object.values(Object.groupBy(parse(readFileSync(join(pr, file(suite, seed)), "utf8")), (record) => record.case));

test("mldsa cases take the three sets in turn, and every second one signs without randomness", () => {
  for (const seed of plan.suites.find(({ suite }) => suite === "mldsa").seeds)
    for (const [i, records] of casesOf("mldsa", seed).entries()) {
      assert.ok(records.every((r) => r.profile === ["ML-DSA-44", "ML-DSA-65", "ML-DSA-87"][i % 3]));
      const signed = records.find((r) => r.point === "mldsa.sign");
      assert.equal(/^0{64}$/.test(signed.in.rnd), i % 2 === 1);
      const verified = records.filter((r) => r.point === "mldsa.verify");
      assert.deepEqual(verified.map((r) => [r.out.valid, r.expect, r.in.sig === signed.out.sig]), [[1, undefined, true], [undefined, "false", false]]);
    }
});

test("slhdsa cases 0 to 23 are the boundary cases of RFC-0016", () => {
  for (const seed of plan.suites.find(({ suite }) => suite === "slhdsa").seeds)
    for (const [i, records] of casesOf("slhdsa", seed).entries()) {
      const n = [16, 24, 32][i % 3];
      assert.ok(records.every((r) => r.profile === `TOY-SLH-${i % 6 < 3 ? "SHA2" : "SHAKE"}-${n}`));
      const at = (point) => records.filter((r) => r.point === point);
      const [[keys], [signed], [, altered], [position]] = ["slh.keygen", "slh.sign", "slh.verify", "slh.ht.verify"].map(at);
      const seeds = keys.in.sk_seed + keys.in.sk_prf + keys.in.pk_seed;
      assert.equal(altered.expect, "false");
      assert.equal("addrnd" in signed.in, Math.floor(i / 6) % 2 === 0);
      assert.ok(signed.out.sig.endsWith(position.in.sig_ht));
      if (i < 6) assert.deepEqual([seeds, signed.in.m], ["00".repeat(3 * n), ""]);
      else if (i < 12) assert.deepEqual([seeds, signed.in.m.length], ["ff".repeat(3 * n), 20000]);
      else if (i < 24) assert.deepEqual([position.in.idx_tree, position.in.idx_leaf], i < 18 ? ["0".repeat(16), 0] : ["0".repeat(15) + "7", 7]);
    }
});

test("shrincs cases sign below the leaf count, and every fourth one also without a leaf", () => {
  for (const seed of plan.suites.find(({ suite }) => suite === "shrincs").seeds)
    for (const [i, records] of casesOf("shrincs", seed).entries()) {
      const at = (point) => records.filter((r) => r.point === point);
      const [[key], signed, verified, selected] = ["shrincs.keygen", "shrincs.sign", "shrincs.verify", "shrincs.leaf_select"].map(at);
      const { shape, depth } = key.in;
      const leaves = shape === 0 ? depth + 1 : 2 ** depth;
      assert.ok(records.every((r) => r.profile === "SHRINCS") && depth >= 1 && depth <= 8);
      assert.deepEqual(signed.map((r) => r.out.stateful), i % 4 === 0 ? [1, 0] : [1]);
      assert.ok(signed[0].in.counter < leaves && [undefined, leaves].includes(signed[1]?.in.counter));
      assert.deepEqual(verified.map((r) => r.expect), [...signed.map(() => undefined), "false"]);
      assert.deepEqual(selected.slice(0, 2).map((r) => [Number(`0x${r.in.counter}`), r.out.selected]), [[signed[0].in.counter, 1], [leaves, 0]]);
      assert.equal(selected.length, 3);
    }
});
