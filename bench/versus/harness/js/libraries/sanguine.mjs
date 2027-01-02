// sanguine compiled to WebAssembly, through its host module. Each call copies its arguments into the memory of the module
// and its results out again, and clears both; that is how the module is used, so it is inside the clock.

import { readFileSync } from "node:fs";
import { PROFILES, Sanguine } from "../../../../../tools/wasm-host/sanguine.mjs";
import { concat, HASHES, HASH_SIZES, messagesOf, ML_DSA, ML_KEM, SIGN_CYCLE, SLH_DSA, verified } from "./common.mjs";

const NO_CONTEXT = new Uint8Array();
const MODULE = new URL("../../../.work/js/sanguine.wasm", import.meta.url);

/** An instance whose source of randomness returns the given bytes in order, and starts again at the end. */
function open(...random) {
  const tape = concat(...random);
  let at = 0;
  const host = new Sanguine(new WebAssembly.Module(readFileSync(MODULE)), (view) => {
    view.set(tape.subarray(at, at + view.length));
    at = (at + view.length) % tape.length;
  });
  return { host, session: host.sessionNew() };
}

export const cases = {};

function keygen(profile, seeds, names) {
  return {
    names,
    prepare: (f) => {
      const { host, session } = open(...seeds.map(f));
      const sizes = host.profileSizes(profile);
      const [publicKey, secretKey] = [new Uint8Array(sizes.publicKey), new Uint8Array(sizes.secretKey)];
      return (_, out) => {
        host.keygen(session, profile, publicKey, secretKey);
        out[0] = publicKey;
        out[1] = secretKey;
      };
    },
  };
}

function sign(profile, name, cycle) {
  return {
    names: [name],
    cycle,
    prepare: (f) => {
      const { host, session } = open();
      const [sk, messages] = [f("sk"), cycle === 1 ? [f("msg.0")] : messagesOf(f)];
      const signature = new Uint8Array(host.profileSizes(profile).signatureMax);
      return (i, out) => {
        host.sealDeterministic(session, profile, sk, NO_CONTEXT, messages[i], signature);
        out[0] = signature;
      };
    },
  };
}

function verify(profile) {
  return {
    names: ["ok"],
    prepare: (f) => {
      const { host, session } = open();
      const [pk, sig, msg] = ["pk", "sig.0", "msg.0"].map(f);
      return (_, out) => { out[0] = verified(host.verify(session, profile, pk, NO_CONTEXT, msg, sig)); };
    },
  };
}

for (const set of ML_KEM) {
  const id = `mlkem.${set}`;
  const profile = PROFILES[`ML-KEM-${set}`];
  cases[`${id}.keygen`] = keygen(profile, ["d", "z"], ["ek", "dk"]);
  cases[`${id}.encaps`] = {
    names: ["ct", "ss"],
    prepare: (f) => {
      const { host, session } = open(f("m"));
      const [ek, ciphertext, shared] = [f("ek"), new Uint8Array(host.profileSizes(profile).ciphertext), new Uint8Array(32)];
      return (_, out) => {
        host.transfuse(session, profile, ek, ciphertext, shared);
        out[0] = ciphertext;
        out[1] = shared;
      };
    },
  };
  cases[`${id}.decaps`] = {
    names: ["ss"],
    prepare: (f) => {
      const { host, session } = open();
      const [dk, ct, shared] = [f("dk"), f("ct"), new Uint8Array(32)];
      return (_, out) => {
        host.absorb(session, profile, dk, ct, shared);
        out[0] = shared;
      };
    },
  };
}

for (const set of ML_DSA) {
  const id = `mldsa.${set}`;
  const profile = PROFILES[`ML-DSA-${set}`];
  cases[`${id}.keygen`] = keygen(profile, ["xi"], ["pk", "sk"]);
  cases[`${id}.sign`] = sign(profile, "sigs", SIGN_CYCLE);
  cases[`${id}.verify`] = verify(profile);
}

for (const set of SLH_DSA) {
  const id = `slhdsa.${set}`;
  const profile = PROFILES[`SLH-DSA-${set.replace(/^[a-z0-9]+/, (hash) => hash.toUpperCase())}`];
  cases[`${id}.keygen`] = keygen(profile, ["skseed", "skprf", "pkseed"], ["pk", "sk"]);
  cases[`${id}.sign`] = sign(profile, "sig", 1);
  cases[`${id}.verify`] = verify(profile);
}

Object.entries(HASHES).forEach(([name, length], index) => {
  for (const size of HASH_SIZES) {
    cases[`hash.${name}.${size}`] = {
      names: ["out"],
      prepare: (f) => {
        const { host } = open();
        const [data, digest] = [f("data").slice(0, size), new Uint8Array(length)];
        return (_, out) => {
          host.hash(index + 1, data, digest);
          out[0] = digest;
        };
      },
    };
  }
});
