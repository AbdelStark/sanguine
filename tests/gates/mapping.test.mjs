// TC-5 of RFC-0001: each diagnostic code of the mapping table is what a fixture under tests/negative/ expects.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "../..");

test("mapping.rows_have_fixtures", () => {
  const rfcs = join(root, "docs/rfcs");
  const text = readFileSync(join(rfcs, readdirSync(rfcs).find((f) => f.startsWith("RFC-0001-"))), "utf8");
  const table = text.split("### Vocabulary mapping")[1].split("\n###")[0].split("\n").filter((l) => l.startsWith("| "));
  // The last column, without the names of fixtures.
  const codes = new Set(table.flatMap((l) => [...l.split(" | ").at(-1).replace(/\(fixture `\w+`\)/g, "").matchAll(/`([a-z]+(?:_[a-z]+)+)`/g)].map((m) => m[1])));
  assert.ok(codes.size >= 8, `only ${codes.size} codes read`);

  const negative = join(root, "tests/negative");
  const expected = new Set(readdirSync(negative).map((d) => readFileSync(join(negative, d, "case.blood"), "utf8").match(/^\/\/ expect: (\w+)/)?.[1]));
  assert.deepEqual([...codes].filter((c) => !expected.has(c)), []);
});
