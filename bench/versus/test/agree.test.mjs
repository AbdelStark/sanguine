import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { compareOutputs } from "../lib/agree.mjs";
import { fixtureOf } from "../lib/harness.mjs";

const plain = { randomised: [] };
const fixtures = { ek: "aa", dk: "bb", ct: "cc", ss: "dd" };

test("equal results pass and one different byte fails", () => {
  assert.ok(compareOutputs("mlkem.768.encaps.ready", { ct: "cc", ss: "dd" }, fixtures, plain).ok);
  assert.ok(!compareOutputs("mlkem.768.encaps", { ct: "cc", ss: "de" }, fixtures, plain).ok);
});

test("a missing result fails, except the private key", () => {
  assert.ok(compareOutputs("mlkem.768.keygen", { ek: "aa" }, fixtures, plain).ok);
  assert.ok(!compareOutputs("mlkem.768.keygen", { ek: "aa", dk: "00" }, fixtures, plain).ok);
  assert.ok(!compareOutputs("mlkem.768.encaps", { ct: "cc" }, fixtures, plain).ok);
  assert.ok(!compareOutputs("mlkem.768.decaps", {}, fixtures, plain).ok);
});

test("an unknown result fails", () => assert.ok(!compareOutputs("mlkem.768.decaps", { ss: "dd", more: "" }, fixtures, plain).ok));

test("ML-DSA compares all 64 signatures", () => {
  const signatures = Object.fromEntries(Array.from({ length: 64 }, (_, i) => [`sig.${i}`, i.toString(16).padStart(2, "0")]));
  const all = Object.values(signatures).join("");
  assert.ok(compareOutputs("mldsa.65.sign", { sigs: all }, signatures, plain).ok);
  assert.ok(!compareOutputs("mldsa.65.sign", { sigs: all.slice(0, -2) }, signatures, plain).ok);
});

test("a randomised operation is a round trip, and only if it says so", () => {
  const verdict = compareOutputs("mlkem.768.encaps", {}, fixtures, { randomised: ["encaps"] });
  assert.deepEqual([verdict.ok, verdict.kind], [true, "round-trip"]);
  assert.ok(!compareOutputs("mlkem.768.encaps", {}, fixtures, plain).ok);
});

test("digests are compared with the OpenSSL of Node.js", () => {
  const data = "00".repeat(64);
  const out = createHash("sha256").update(Buffer.alloc(32)).digest("hex");
  assert.ok(compareOutputs("hash.sha256.32", { out }, { data }, plain).ok);
  assert.ok(!compareOutputs("hash.sha256.32", { out: "00" }, { data }, plain).ok);
});

test("fixture files", () => {
  assert.equal(fixtureOf("mlkem.768.encaps.ready"), "mlkem.768");
  assert.equal(fixtureOf("slhdsa.sha2-128s.sign"), "slhdsa.sha2-128s");
  assert.equal(fixtureOf("hash.sha256.32"), "hash");
});
