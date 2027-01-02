// The npm package mlkem, ML-KEM in TypeScript. By default it calls the Web Cryptography API of the runtime, which is
// OpenSSL in Node.js. `forceFallback` selects its own implementation, which is the one to measure here.

import * as library from "mlkem";
import { concat, ML_KEM } from "./common.mjs";

export const cases = {};

const add = (id, names, prepare) => { cases[id] = { names, asynchronous: true, prepare }; };

for (const set of ML_KEM) {
  const id = `mlkem.${set}`;
  const own = (name) => ({ fallback: library[`mlKem${set}${name}`], forceFallback: true });
  const [keyGen, encap, decap] = ["KeyGen", "Encap", "Decap"].map(own);
  const deriveKeyPair = library[`deriveMlKem${set}KeyPair`];
  const createEncapsulator = library[`createMlKem${set}Encapsulator`];
  const createDecapsulator = library[`createMlKem${set}Decapsulator`];

  // The private key that the library returns is the seed.
  add(`${id}.keygen`, ["ek"], (f) => {
    const seed = concat(f("d"), f("z"));
    return async (_, out) => { [out[0]] = await deriveKeyPair(seed, keyGen); };
  });
  add(`${id}.encaps`, ["ct", "ss"], (f) => {
    const [ek, options] = [f("ek"), { seed: f("m") }];
    return async (_, out) => {
      const encapsulator = await createEncapsulator(ek, encap);
      [out[0], out[1]] = await encapsulator.encap(options);
    };
  });
  add(`${id}.encaps.ready`, ["ct", "ss"], async (f) => {
    const [encapsulator, options] = [await createEncapsulator(f("ek"), encap), { seed: f("m") }];
    return async (_, out) => { [out[0], out[1]] = await encapsulator.encap(options); };
  });
  add(`${id}.decaps`, ["ss"], (f) => {
    const [dk, ct] = ["dk", "ct"].map(f);
    return async (_, out) => {
      const decapsulator = await createDecapsulator(dk, decap);
      out[0] = await decapsulator.decap(ct);
      decapsulator.destroy();
    };
  });
  add(`${id}.decaps.ready`, ["ss"], async (f) => {
    const [decapsulator, ct] = [await createDecapsulator(f("dk"), decap), f("ct")];
    return async (_, out) => { out[0] = await decapsulator.decap(ct); };
  });
}
