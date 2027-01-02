// Development aid and gate: runs every case of the given harness directories once and compares the results with the
// fixtures. No timing is judged.
//
// node bench/versus/check-harness.mjs HARNESS... [--case TEXT]      for example: check-harness.mjs rust go

import { existsSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { listCases, readFixtures, runCase, readImplementations } from "./lib/harness.mjs";
import { compareOutputs } from "./lib/agree.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const at = args.indexOf("--case");
const filter = at < 0 ? "" : args.splice(at, 2)[1];
const names = args.length ? args : readdirSync(join(here, "harness")).filter((name) => existsSync(join(here, "harness", name, "implementations.json")));

let failed = 0;
let ran = 0;
for (const implementation of readImplementations(here, names)) {
  for (const id of listCases(here, implementation)) {
    if (!id.includes(filter)) continue;
    ran += 1;
    let verdict;
    try {
      const batch = id.startsWith("mldsa.") && id.includes(".sign") ? 64 : 1;
      const record = runCase(here, implementation, id, { warmupMs: 0, batch, samples: 1 });
      verdict = compareOutputs(id, record.outputs, readFixtures(here, id), implementation);
    } catch (error) {
      verdict = { ok: false, text: error.message };
    }
    if (!verdict.ok) failed += 1;
    console.log(`${verdict.ok ? "ok  " : "FAIL"} ${implementation.id} ${id}: ${verdict.text}`);
  }
}
console.log(`${ran} cases, ${failed} failed`);
process.exitCode = failed || !ran ? 1 : 0;
