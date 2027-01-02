// Writes the fixture files of PROTOCOL.md. The expected results come from @noble/post-quantum, a library that shares no
// code with sanguine or with any compiled competitor. The digests of the files are in fixtures.sha256.
//
// node bench/versus/fixtures.mjs --out DIR [--check | --lock]

import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const lock = join(here, "fixtures.sha256");

/** `n` bytes that depend only on the name: SHAKE256("sanguine/versus/v1/" name). */
export const bytes = (name, n) =>
  new Uint8Array(createHash("shake256", { outputLength: n }).update(`sanguine/versus/v1/${name}`).digest());

const hex = (b) => Buffer.from(b).toString("hex");
const file = (pairs) => pairs.map(([name, value]) => `${name} ${hex(value)}\n`).join("");

async function libraries() {
  const require = createRequire(join(here, "harness/js/package.json"));
  const load = (name) => import(pathToFileURL(require.resolve(`@noble/post-quantum/${name}.js`)).href);
  return { kem: await load("ml-kem"), dsa: await load("ml-dsa"), slh: await load("slh-dsa") };
}

const concat = (...parts) => new Uint8Array(Buffer.concat(parts));

export async function fixtures() {
  const { kem, dsa, slh } = await libraries();
  const out = new Map([["hash", file([["data", bytes("hash/data", 16384)]])]]);
  for (const set of ["512", "768", "1024"]) {
    const id = `mlkem.${set}`;
    const [d, z, m] = ["d", "z", "m"].map((name) => bytes(`${id}/${name}`, 32));
    const scheme = kem[`ml_kem${set}`];
    const { publicKey: ek, secretKey: dk } = scheme.keygen(concat(d, z));
    const { cipherText: ct, sharedSecret: ss } = scheme.encapsulate(ek, m);
    out.set(id, file(Object.entries({ d, z, m, ek, dk, ct, ss })));
  }
  for (const set of ["44", "65", "87"]) {
    const id = `mldsa.${set}`;
    const xi = bytes(`${id}/xi`, 32);
    const scheme = dsa[`ml_dsa${set}`];
    const { publicKey: pk, secretKey: sk } = scheme.keygen(xi);
    const messages = Array.from({ length: 64 }, (_, i) => bytes(`${id}/msg.${i}`, 32));
    out.set(id, file([
      ["xi", xi], ["pk", pk], ["sk", sk],
      ...messages.map((msg, i) => [`msg.${i}`, msg]),
      ...messages.map((msg, i) => [`sig.${i}`, scheme.sign(msg, sk, { extraEntropy: false })]),
    ]));
  }
  for (const hash of ["sha2", "shake"]) {
    for (const size of ["128", "192", "256"]) {
      for (const speed of ["s", "f"]) {
        const id = `slhdsa.${hash}-${size}${speed}`;
        const [skseed, skprf, pkseed] = ["skseed", "skprf", "pkseed"].map((name) => bytes(`${id}/${name}`, size / 8));
        const scheme = slh[`slh_dsa_${hash}_${size}${speed}`];
        const { publicKey: pk, secretKey: sk } = scheme.keygen(concat(skseed, skprf, pkseed));
        const msg = bytes(`${id}/msg.0`, 32);
        const sig = scheme.sign(msg, sk, { extraEntropy: false });
        out.set(id, file([["skseed", skseed], ["skprf", skprf], ["pkseed", pkseed], ["pk", pk], ["sk", sk], ["msg.0", msg], ["sig.0", sig]]));
      }
    }
  }
  return out;
}

async function main(args) {
  const at = args.indexOf("--out");
  if (at < 0 || !args[at + 1]) {
    console.error("usage: fixtures.mjs --out DIR [--check | --lock]");
    return 2;
  }
  const dir = args[at + 1];
  mkdirSync(dir, { recursive: true });
  const digests = [];
  for (const [id, text] of await fixtures()) {
    writeFileSync(join(dir, `${id}.txt`), text);
    digests.push(`${createHash("sha256").update(text).digest("hex")}  ${id}.txt\n`);
  }
  if (args.includes("--lock")) writeFileSync(lock, digests.join(""));
  else if (readFileSync(lock, "utf8") !== digests.join("")) {
    console.error("fixtures: the files differ from fixtures.sha256");
    return 1;
  }
  console.log(`fixtures: ${digests.length} files`);
  return 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
