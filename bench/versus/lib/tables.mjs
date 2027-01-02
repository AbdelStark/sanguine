// From result documents to comparable rows. The tables of RESULTS.md and the figures of the site use the same rows.

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { geometricMean, ratio, summary } from "./stats.mjs";

export const CONTROL = "sanguine.again";
export const LANE_TITLES = {
  portable: "Portable code: no assembly and no intrinsics, compiled for x86-64-v3",
  native: "Best of each library: assembly, intrinsics and CPU detection allowed",
  javascript: "From JavaScript: everything in the same Node.js",
};
/** The entry of sanguine that is 1.00 in each lane. */
export const OWN = { portable: "sanguine", native: "sanguine.cpu", javascript: "sanguine.wasm" };

export function readResults(dir) {
  return readdirSync(dir).filter((name) => name.endsWith(".json")).sort().map((name) => {
    const document = JSON.parse(readFileSync(join(dir, name), "utf8"));
    if (document.schema !== "sanguine.versus/v1") throw new Error(`${name}: unknown schema`);
    return { name, ...document };
  });
}

/** The rows of one case in one lane, fastest first. `relative` is the time divided by the time of sanguine. */
export function rows(document, id, lane) {
  const measured = document.cases[id];
  const own = measured[OWN[lane]];
  if (!own) return [];
  return document.implementations
    .filter((entry) => entry.lane === lane && entry.id !== CONTROL && measured[entry.id])
    .map((entry) => {
      const { runs_ns: runs, check } = measured[entry.id];
      return { entry, check, own: entry.id === OWN[lane], ...summary(runs), relative: ratio(runs, own.runs_ns) };
    })
    .sort((a, b) => a.time - b.time);
}

export const FAMILIES = [
  ["ML-KEM", "mlkem."], ["ML-DSA", "mldsa."], ["SLH-DSA with SHA-2", "slhdsa.sha2-"], ["SLH-DSA with SHAKE", "slhdsa.shake-"], ["Hash functions", "hash."],
];

/**
 * The libraries of one lane on one family, fastest first. `score` is the geometric mean of the relative times over the
 * cases that start from encoded keys and that the library has. 1 is sanguine.
 */
export function standings(documents, prefix, lane) {
  const found = new Map();
  for (const document of documents) {
    for (const id of Object.keys(document.cases)) {
      if (!id.startsWith(prefix) || id.endsWith(".ready")) continue;
      for (const { entry, own, relative } of rows(document, id, lane)) {
        if (!found.has(entry.id)) found.set(entry.id, { entry, own, ratios: [] });
        found.get(entry.id).ratios.push(relative.ratio);
      }
    }
  }
  return [...found.values()].map(({ ratios, ...rest }) => ({ ...rest, cases: ratios.length, score: geometricMean(ratios) })).sort((a, b) => a.score - b.score);
}

/** How far apart the two measurements of the same program are, over all cases. */
export function control(document) {
  const ratios = Object.values(document.cases)
    .filter((measured) => measured[CONTROL])
    .map((measured) => ratio(measured[CONTROL].runs_ns, measured.sanguine.runs_ns));
  const distance = ratios.map(({ ratio: r }) => Math.abs(Math.log(r))).sort((a, b) => a - b);
  return {
    cases: ratios.length,
    typical: Math.exp(distance[distance.length >> 1]) - 1,
    largest: Math.exp(distance.at(-1)) - 1,
    outside: ratios.filter(({ interval: [low, high] }) => low > 1 || high < 1).length,
  };
}

export function time(ns) {
  const [value, unit] = ns < 1e3 ? [ns, "ns"] : ns < 1e6 ? [ns / 1e3, "µs"] : ns < 1e9 ? [ns / 1e6, "ms"] : [ns / 1e9, "s"];
  return `${value >= 100 ? value.toFixed(0) : value.toPrecision(3)} ${unit}`;
}

const NAMES = { mlkem: "ML-KEM", mldsa: "ML-DSA", slhdsa: "SLH-DSA", sha256: "SHA-256", sha512: "SHA-512", "sha3-256": "SHA3-256", "sha3-512": "SHA3-512", shake128: "SHAKE128", shake256: "SHAKE256" };
const OPERATIONS = { keygen: "key generation", encaps: "encapsulation", decaps: "decapsulation", sign: "signing", verify: "verification" };

/** `mlkem.768.encaps.ready` as words. */
export function caseTitle(id) {
  const [family, set, operation, ready] = id.split(".");
  if (family === "hash") return `${NAMES[set]} of ${Number(operation).toLocaleString("en")} bytes`;
  return `${NAMES[family]}-${set.replace("sha2", "SHA2").replace("shake", "SHAKE")} ${OPERATIONS[operation]}${ready ? ", prepared key" : ""}`;
}
