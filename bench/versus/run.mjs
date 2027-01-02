// Runs every library on every case and writes one document (schema sanguine.versus/v1). README.md explains the method.
//
// node bench/versus/run.mjs --out FILE [--rounds 10] [--cpu 2] [--seed 1] [--case TEXT,...] [--only ID,...] [--label TEXT]

import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { cpus, loadavg, release, totalmem } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { compareOutputs } from "./lib/agree.mjs";
import { listCases, readFixtures, readImplementations, runCase } from "./lib/harness.mjs";
import { generator, median, plan, shuffled } from "./lib/stats.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const SETTINGS = { sampleMs: 1, budgetMs: 50 };
/** The control: the same program as `sanguine`, measured as if it were another library. */
const CONTROL = "sanguine.again";

const cycleOf = (id) => (id.startsWith("mldsa.") && id.includes(".sign") ? 64 : 1);

/** Stolen and total processor time since the start of the machine, in ticks. */
function processorTime() {
  const ticks = readFileSync("/proc/stat", "utf8").split("\n", 1)[0].trim().split(/\s+/).slice(1).map(Number);
  return { stolen: ticks[7], total: ticks.slice(0, 8).reduce((a, b) => a + b, 0) };
}

function machine(cpu) {
  const info = readFileSync("/proc/cpuinfo", "utf8");
  const flags = new Set(/^flags\s*: (.*)$/m.exec(info)[1].split(" "));
  return {
    cpu: cpus()[0].model,
    features: ["avx2", "avx512f", "avx512vl", "sha_ni"].filter((name) => flags.has(name)),
    virtual: flags.has("hypervisor"),
    processors: cpus().length,
    pinned_to: cpu,
    memory_bytes: totalmem(),
    os: /^PRETTY_NAME="(.*)"$/m.exec(readFileSync("/etc/os-release", "utf8"))[1],
    kernel: release(),
  };
}

function git(...args) {
  return execFileSync("git", ["-C", here, ...args], { encoding: "utf8" }).trim();
}

/** The time of one operation, from batches that grow until one takes long enough to read. */
function calibrate(implementation, id, cpu) {
  const warmupMs = implementation.warmup_ms;
  let batch = cycleOf(id);
  for (;;) {
    const record = runCase(here, implementation, id, { warmupMs: batch === cycleOf(id) ? 0 : warmupMs, batch, samples: 1, cpu });
    const ns = record.samples_ns[0];
    if (ns > SETTINGS.sampleMs * 5e5 && (batch > cycleOf(id) || ns > warmupMs * 1e6)) return ns / batch;
    batch *= Math.max(2, Math.min(64, Math.ceil((SETTINGS.sampleMs * 1e6) / ns)));
  }
}

function main() {
  const { values } = parseArgs({
    options: {
      out: { type: "string" }, rounds: { type: "string", default: "10" }, cpu: { type: "string", default: "2" },
      seed: { type: "string", default: "1" }, case: { type: "string", default: "" }, only: { type: "string", default: "" },
      label: { type: "string", default: "" },
    },
  });
  if (!values.out) throw new Error("--out is missing");
  const [rounds, cpu, seed] = [values.rounds, values.cpu, values.seed].map(Number);
  const only = values.only ? values.only.split(",") : null;
  const wanted = values.case.split(",");
  const names = readdirSync(join(here, "harness")).filter((name) => existsSync(join(here, "harness", name, "implementations.json")));
  const implementations = readImplementations(here, names).filter(({ id }) => !only || only.includes(id));
  const own = implementations.find(({ id }) => id === "sanguine");
  if (own) implementations.push({ ...own, id: CONTROL, notes: "The same program as sanguine, as a control." });

  const changed = git("status", "--porcelain", "--", ":/pkg", ":/bench/versus");
  if (changed) console.error(`warning: files differ from the commit that the document names\n${changed}`);

  // Calibration. It also checks the results of every library once, before any time is spent on measuring.
  const cases = new Map();
  let expected = 0;
  for (const implementation of implementations) {
    for (const id of listCases(here, implementation)) {
      if (!wanted.some((text) => id.includes(text))) continue;
      const settings = plan(calibrate(implementation, id, cpu), { cycle: cycleOf(id), warmupMs: implementation.warmup_ms, ...SETTINGS });
      if (!cases.has(id)) cases.set(id, []);
      cases.get(id).push({ implementation, settings, fixtures: null, runs: [] });
      expected += settings.warmupMs + 60;
    }
    console.error(`calibrated ${implementation.id}`);
  }
  console.error(`${cases.size} cases, at least ${Math.round((expected * rounds) / 60000)} minutes`);

  const random = generator(seed);
  const started = new Date();
  const before = processorTime();
  const load = loadavg()[0];
  for (let round = 1; round <= rounds; round += 1) {
    for (const id of shuffled([...cases.keys()], random)) {
      const fixtures = readFixtures(here, id);
      for (const entry of shuffled(cases.get(id), random)) {
        const record = runCase(here, entry.implementation, id, { ...entry.settings, cpu });
        const verdict = compareOutputs(id, record.outputs, fixtures, entry.implementation);
        if (!verdict.ok) throw new Error(`${entry.implementation.id} ${id}: ${verdict.text}`);
        entry.check = verdict.kind;
        entry.runs.push(median(record.samples_ns) / entry.settings.batch);
      }
    }
    console.error(`round ${round} of ${rounds}: ${Math.round((Date.now() - started) / 60000)} minutes`);
  }
  const after = processorTime();

  const document = {
    schema: "sanguine.versus/v1",
    label: values.label,
    // The tree ids stay valid after a squash merge: git rev-parse COMMIT:pkg/sanguine
    library_tree: git("rev-parse", "HEAD:pkg/sanguine"),
    suite_tree: git("rev-parse", "HEAD:bench/versus"),
    started_at: started.toISOString(),
    minutes: Math.round((Date.now() - started) / 60000),
    machine: machine(cpu),
    load_before: load,
    stolen_time: (after.stolen - before.stolen) / (after.total - before.total),
    settings: { rounds, seed, sample_ms: SETTINGS.sampleMs, budget_ms: SETTINGS.budgetMs },
    implementations: implementations.map(({ command, ...rest }) => rest),
    cases: Object.fromEntries([...cases].map(([id, entries]) => [id, Object.fromEntries(entries.map(({ implementation, settings, runs, check }) => [
      implementation.id,
      { check, batch: settings.batch, samples: settings.samples, warmup_ms: settings.warmupMs, runs_ns: runs.map((ns) => Number(ns.toPrecision(7))) },
    ]))])),
  };
  writeFileSync(values.out, `${JSON.stringify(document)}\n`);
  console.error(`wrote ${values.out}`);
}

main();
