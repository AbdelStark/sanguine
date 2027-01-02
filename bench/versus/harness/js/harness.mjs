// Runs one JavaScript or WebAssembly library under the protocol of bench/versus/PROTOCOL.md.
//
// node harness.mjs LIBRARY list
// node harness.mjs LIBRARY run CASE FIXTURES WARMUP_MS BATCH SAMPLES
//
// A library is a module in libraries/ that exports `cases`, an object from case ids to
//
//   { names, cycle = 1, asynchronous = false, prepare }
//
// `prepare(fixtures)` is not timed. It returns the operation `(i, out) => …`, which runs input `i` and stores its results
// in `out`, in the order of `names`. The caller reuses `out`, so that the loop allocates nothing of its own.

import { readFileSync } from "node:fs";

const LIBRARIES = ["noble", "mlkem", "mlkem-wasm", "sanguine"];
const USAGE = "usage: harness.mjs LIBRARY list | run CASE FIXTURES WARMUP_MS BATCH SAMPLES";

const now = () => process.hrtime.bigint();
const hex = (bytes) => Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString("hex");

let sink = 0;

function runBatch(operation, batch, cycle, out) {
  let fold = 0;
  for (let n = 0, input = 0; n < batch; n += 1) {
    operation(input, out);
    fold ^= out[0][0] ^ out[1][0];
    if (++input === cycle) input = 0;
  }
  sink ^= fold;
}

/** The same loop for a library whose interface returns promises. */
async function runBatchAsync(operation, batch, cycle, out) {
  let fold = 0;
  for (let n = 0, input = 0; n < batch; n += 1) {
    await operation(input, out);
    fold ^= out[0][0] ^ out[1][0];
    if (++input === cycle) input = 0;
  }
  sink ^= fold;
}

function readFixtures(path) {
  const pairs = readFileSync(path, "utf8").trim().split("\n").map((line) => line.split(" "));
  const values = new Map(pairs.map(([name, value]) => [name, Uint8Array.from(Buffer.from(value, "hex"))]));
  return (name) => {
    if (!values.has(name)) throw new Error(`the fixture file has no ${name}`);
    return values.get(name);
  };
}

async function measure({ names, cycle = 1, asynchronous = false, prepare }, path, warmupMs, batch, samples) {
  if (batch % cycle !== 0) throw new Error(`BATCH is a multiple of ${cycle} for this case`);
  const operation = await prepare(readFixtures(path));
  // An operation with one result leaves the second slot as it is.
  const out = [new Uint8Array(1), new Uint8Array(1)];

  const outputs = Object.fromEntries(names.map((name) => [name, ""]));
  for (let i = 0; i < cycle; i += 1) {
    await operation(i, out);
    names.forEach((name, k) => { outputs[name] += hex(out[k]); });
  }

  const samples_ns = [];
  const end = now() + BigInt(warmupMs) * 1_000_000n;
  if (asynchronous) {
    while (now() < end) await runBatchAsync(operation, batch, cycle, out);
    for (let s = 0; s < samples; s += 1) {
      const start = now();
      await runBatchAsync(operation, batch, cycle, out);
      samples_ns.push(Number(now() - start));
    }
  } else {
    while (now() < end) runBatch(operation, batch, cycle, out);
    for (let s = 0; s < samples; s += 1) {
      const start = now();
      runBatch(operation, batch, cycle, out);
      samples_ns.push(Number(now() - start));
    }
  }
  return { samples_ns, outputs };
}

function count(text, least) {
  const value = /^\d+$/.test(text) ? Number(text) : NaN;
  if (!Number.isSafeInteger(value) || value < least) throw new Error(`not a count: ${text}`);
  return value;
}

async function main([library, command, ...args]) {
  if (!LIBRARIES.includes(library)) throw new Error(USAGE);
  const { cases } = await import(`./libraries/${library}.mjs`);
  if (command === "list" && args.length === 0) return console.log(Object.keys(cases).join("\n"));
  if (command !== "run" || args.length !== 5) throw new Error(USAGE);
  const [id, path] = args;
  if (!Object.hasOwn(cases, id)) throw new Error(`unknown case ${id}`);
  const [warmupMs, batch, samples] = [count(args[2], 0), count(args[3], 1), count(args[4], 1)];
  console.log(JSON.stringify({ case: id, batch, ...(await measure(cases[id], path, warmupMs, batch, samples)) }));
  console.error(`sink ${sink}`);
}

try {
  await main(process.argv.slice(2));
} catch (error) {
  console.error(`harness.mjs: ${error.stack}`);
  process.exitCode = 2;
}
