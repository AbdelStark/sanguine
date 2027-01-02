// Starts harness processes and reads their records and fixtures (PROTOCOL.md).

import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const LIMIT = 1 << 28;
export const LANES = ["portable", "native", "javascript"];

/** The entries of `harness/NAME/implementations.json` for the given names. */
export function readImplementations(root, names) {
  const all = names.flatMap((name) => JSON.parse(readFileSync(join(root, "harness", name, "implementations.json"), "utf8")));
  const ids = new Set();
  for (const { id, lane } of all) {
    if (ids.has(id)) throw new Error(`${id} is listed twice`);
    if (!LANES.includes(lane)) throw new Error(`${id}: unknown lane ${lane}`);
    ids.add(id);
  }
  return all;
}

/** The fixture file of a case: everything before the operation, or `hash`. */
export const fixtureOf = (id) => (id.startsWith("hash.") ? "hash" : id.split(".").slice(0, 2).join("."));
export const fixturePath = (root, id) => join(root, ".work/fixtures", `${fixtureOf(id)}.txt`);

export function readFixtures(root, id) {
  const text = readFileSync(fixturePath(root, id), "utf8");
  return Object.fromEntries(text.trim().split("\n").map((line) => line.split(" ")));
}

/** Runs one harness process. With `cpu` it stays on that processor. */
function spawn(root, implementation, args, cpu) {
  // A command part that starts with a dot is a file of this directory.
  const parts = implementation.command.map((part) => (part.startsWith(".") ? join(root, part) : part));
  const [program, ...rest] = cpu === undefined ? parts : ["taskset", "-c", String(cpu), ...parts];
  const env = { ...process.env };
  // Settings of the caller that would reach into a runtime. The flags of a harness are in its command.
  for (const name of ["JAVA_TOOL_OPTIONS", "_JAVA_OPTIONS", "JDK_JAVA_OPTIONS", "NODE_OPTIONS", "GODEBUG", "GOGC"]) delete env[name];
  const result = spawnSync(program, [...rest, ...args], { cwd: root, env, encoding: "utf8", maxBuffer: LIMIT });
  if (result.error) throw new Error(`${implementation.id}: ${result.error.message}`);
  if (result.status !== 0) throw new Error(`${implementation.id} ${args.join(" ")}: exit ${result.status}: ${result.stderr.trim().slice(0, 400)}`);
  return result.stdout;
}

export const listCases = (root, implementation) => spawn(root, implementation, ["list"]).trim().split("\n");

export function runCase(root, implementation, id, { warmupMs, batch, samples, cpu }) {
  const args = ["run", id, fixturePath(root, id), String(warmupMs), String(batch), String(samples)];
  const record = JSON.parse(spawn(root, implementation, args, cpu));
  const fine = record.case === id && record.batch === batch && Array.isArray(record.samples_ns) && record.samples_ns.length === samples &&
    record.samples_ns.every((ns) => Number.isFinite(ns) && ns > 0) && typeof record.outputs === "object";
  if (!fine) throw new Error(`${implementation.id} ${id}: the record does not follow the protocol`);
  return record;
}
