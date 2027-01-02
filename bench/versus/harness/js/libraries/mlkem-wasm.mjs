// mlkem-wasm: mlkem-native compiled to WebAssembly, behind the interface of the Web Cryptography API. Private keys are
// seeds, and encapsulation draws its own randomness.

import mlkem from "mlkem-wasm";
import { concat } from "./common.mjs";

const ALGORITHM = { name: "ML-KEM-768" };
const ID = "mlkem.768";

export const cases = {};

const add = (id, names, prepare) => { cases[id] = { names, asynchronous: true, prepare }; };

const importPublic = (ek) => mlkem.importKey("raw-public", ek, ALGORITHM, true, ["encapsulateBits"]);
const importPrivate = (seed) => mlkem.importKey("raw-seed", seed, ALGORITHM, true, ["decapsulateBits"]);
const seedOf = (f) => concat(f("d"), f("z"));

async function encapsulate(key, out) {
  const { ciphertext, sharedKey } = await mlkem.encapsulateBits(ALGORITHM, key);
  out[0] = new Uint8Array(ciphertext);
  out[1] = new Uint8Array(sharedKey);
}

async function decapsulate(key, ct) {
  return new Uint8Array(await mlkem.decapsulateBits(ALGORITHM, key, ct));
}

/** Runs the randomised operation once and decapsulates its ciphertext. */
async function checked(f, operation) {
  const out = [];
  await operation(0, out);
  const secret = await decapsulate(await importPrivate(seedOf(f)), out[0]);
  if (Buffer.compare(secret, out[1]) !== 0) throw new Error("the two shared secrets differ");
  return operation;
}

add(`${ID}.keygen`, ["ek"], (f) => {
  const seed = seedOf(f);
  return async (_, out) => {
    const publicKey = await mlkem.getPublicKey(await importPrivate(seed), ["encapsulateBits"]);
    out[0] = new Uint8Array(await mlkem.exportKey("raw-public", publicKey));
  };
});
add(`${ID}.encaps`, [], (f) => {
  const ek = f("ek");
  return checked(f, async (_, out) => encapsulate(await importPublic(ek), out));
});
add(`${ID}.encaps.ready`, [], async (f) => {
  const key = await importPublic(f("ek"));
  return checked(f, (_, out) => encapsulate(key, out));
});
add(`${ID}.decaps`, ["ss"], (f) => {
  const [seed, ct] = [seedOf(f), f("ct")];
  return async (_, out) => { out[0] = await decapsulate(await importPrivate(seed), ct); };
});
add(`${ID}.decaps.ready`, ["ss"], async (f) => {
  const [key, ct] = [await importPrivate(seedOf(f)), f("ct")];
  return async (_, out) => { out[0] = await decapsulate(key, ct); };
});
