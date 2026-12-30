// What the programs of this folder share: arguments, files, reports and exit codes.
import { readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { InstanceLost, Sanguine } from "./sanguine.mjs";

/** The run could not be carried out: exit code 2. */
export class CannotRun extends Error {}

/** Exit: 0 `run` gave true, 1 it gave false, 2 it threw. */
export function main(name, run) {
  try {
    process.exitCode = run(process.argv.slice(2)) ? 0 : 1;
  } catch (e) {
    console.error(`${name}: ${e instanceof CannotRun ? e.message : e.stack}`);
    process.exitCode = 2;
  }
}

/** Every option takes one value and is given at most once. */
export function scan(args, names) {
  let parsed;
  try {
    parsed = parseArgs({ args, allowPositionals: true, options: Object.fromEntries(names.map((n) => [n, { type: "string", multiple: true }])) });
  } catch (e) {
    throw new CannotRun(e.message);
  }
  const values = {};
  for (const [name, given] of Object.entries(parsed.values)) {
    if (given.length > 1) throw new CannotRun(`option --${name} is given twice`);
    values[name] = given[0];
  }
  return { operands: parsed.positionals, values };
}

/** The value of an option with a closed set of values. The first is the default. */
export function choice(values, name, ...allowed) {
  const given = values[name] ?? allowed[0];
  if (!allowed.includes(given)) throw new CannotRun(`--${name} ${given}: expected ${allowed.join(" or ")}`);
  return given;
}

/** The bytes of a file, or of standard input for `-`. */
export function readInput(path) {
  try {
    return readFileSync(path === "-" ? 0 : path);
  } catch (e) {
    throw new CannotRun(`${path}: ${e.message}`);
  }
}

const UTF8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

/** Strict JSON. A number that is not written as a plain natural number becomes NaN, which no reader accepts. */
export const parseJson = (bytes) => JSON.parse(UTF8.decode(bytes), (_, v, { source }) => (typeof v === "number" && !/^\d+$/.test(source) ? NaN : v));

export function readJson(path) {
  const bytes = readInput(path);
  try {
    return parseJson(bytes);
  } catch (e) {
    throw new CannotRun(`${path}: malformed JSON: ${e.message}`);
  }
}

/** Returns a function that calls `f` with an instance. If the module traps, it gives undefined and the next call has a new instance. */
export function loadModule(path) {
  const bytes = readInput(path);
  let module;
  let host;
  try {
    module = new WebAssembly.Module(bytes);
    host = new Sanguine(module);
  } catch (e) {
    throw new CannotRun(`${path}: ${e.message}`);
  }
  return (f) => {
    try {
      return f(host);
    } catch (e) {
      if (!(e instanceof InstanceLost)) throw e;
      host = new Sanguine(module);
      return undefined;
    }
  };
}

export function publish(report, file) {
  const text = `${JSON.stringify(report)}\n`;
  if (file === undefined) return void process.stdout.write(text);
  try {
    writeFileSync(file, text);
  } catch (e) {
    throw new CannotRun(`${file}: ${e.message}`);
  }
}

/** The first offset at which two byte strings differ, or -1. */
export function firstDifference(a, b) {
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) if (a[i] !== b[i]) return i;
  return a.length === b.length ? -1 : n;
}
