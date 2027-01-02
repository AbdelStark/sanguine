// Compares the results of a harness with the fixtures: the same bytes, or the run does not count.

import { createHash } from "node:crypto";

const DIGESTS = {};

/** The expected value of each output of a case. */
function expected(id, fixtures, references) {
  const operation = id.split(".")[2];
  if (id.startsWith("hash.")) return { out: references[id] };
  if (operation === "verify") return { ok: "01" };
  if (id.startsWith("mldsa.") && operation === "sign") return { sigs: Array.from({ length: 64 }, (_, i) => fixtures[`sig.${i}`]).join("") };
  if (operation === "sign") return { sig: fixtures["sig.0"] };
  const names = { mlkem: { keygen: ["ek", "dk"], encaps: ["ct", "ss"], decaps: ["ss"] }, mldsa: { keygen: ["pk", "sk"] }, slhdsa: { keygen: ["pk", "sk"] } };
  return Object.fromEntries(names[id.split(".")[0]][operation].map((name) => [name, fixtures[name]]));
}

// The private key is optional: some libraries keep the seed only.
const OPTIONAL = new Set(["dk", "sk"]);

export function compareOutputs(id, outputs, fixtures, implementation, references = hashReferences(fixtures, id)) {
  const operation = id.split(".")[2];
  if (implementation.randomised?.includes(operation)) {
    const empty = Object.keys(outputs).length === 0;
    return { ok: empty, kind: "round-trip", text: empty ? "round trip" : "a randomised operation has no outputs" };
  }
  const want = expected(id, fixtures, references);
  const wrong = [];
  for (const name of Object.keys(want)) {
    if (outputs[name] === undefined && OPTIONAL.has(name)) continue;
    if (outputs[name] !== want[name]) wrong.push(name);
  }
  for (const name of Object.keys(outputs)) if (!(name in want)) wrong.push(name);
  return { ok: wrong.length === 0, kind: "same-bytes", text: wrong.length ? `differs: ${wrong.join(", ")}` : "same bytes" };
}


/** Digests come from the OpenSSL inside Node.js. */
function hashReferences(fixtures, id) {
  if (!id.startsWith("hash.")) return {};
  if (DIGESTS[id]) return { [id]: DIGESTS[id] };
  const [, name, size] = id.split(".");
  const options = { shake128: { outputLength: 32 }, shake256: { outputLength: 64 } }[name];
  const input = Buffer.from(fixtures.data, "hex").subarray(0, Number(size));
  DIGESTS[id] = createHash(name, options).update(input).digest("hex");
  return { [id]: DIGESTS[id] };
}
