// @noble/post-quantum and @noble/hashes. ML-KEM has an object for a public key that was read before (`prepare`). It also
// serves decapsulation, where the private key is still read on every call. ML-DSA has no such object.

import { sha256, sha512 } from "@noble/hashes/sha2.js";
import { sha3_256, sha3_512, shake128, shake256 } from "@noble/hashes/sha3.js";
import * as dsa from "@noble/post-quantum/ml-dsa.js";
import * as kem from "@noble/post-quantum/ml-kem.js";
import * as slh from "@noble/post-quantum/slh-dsa.js";
import { concat, HASHES, HASH_SIZES, messagesOf, ML_DSA, ML_KEM, SIGN_CYCLE, SLH_DSA, verified } from "./common.mjs";

const DETERMINISTIC = { extraEntropy: false };

export const cases = {};

/** Key generation from the seeds that `names` lists, in the order of the library. */
const keygen = (scheme, seeds, names) => ({
  names,
  prepare: (f) => {
    const seed = concat(...seeds.map(f));
    return (_, out) => {
      const { publicKey, secretKey } = scheme.keygen(seed);
      out[0] = publicKey;
      out[1] = secretKey;
    };
  },
});

const verify = (scheme) => ({
  names: ["ok"],
  prepare: (f) => {
    const [pk, sig, msg] = ["pk", "sig.0", "msg.0"].map(f);
    return (_, out) => { out[0] = verified(scheme.verify(sig, msg, pk)); };
  },
});

const store = (out, { cipherText, sharedSecret }) => {
  out[0] = cipherText;
  out[1] = sharedSecret;
};

for (const set of ML_KEM) {
  const scheme = kem[`ml_kem${set}`];
  const id = `mlkem.${set}`;
  cases[`${id}.keygen`] = keygen(scheme, ["d", "z"], ["ek", "dk"]);
  cases[`${id}.encaps`] = {
    names: ["ct", "ss"],
    prepare: (f) => {
      const [ek, m] = ["ek", "m"].map(f);
      return (_, out) => store(out, scheme.encapsulate(ek, m));
    },
  };
  cases[`${id}.encaps.ready`] = {
    names: ["ct", "ss"],
    prepare: (f) => {
      const [key, m] = [scheme.prepare(f("ek")), f("m")];
      return (_, out) => store(out, key.encapsulate(m));
    },
  };
  cases[`${id}.decaps`] = {
    names: ["ss"],
    prepare: (f) => {
      const [dk, ct] = ["dk", "ct"].map(f);
      return (_, out) => { out[0] = scheme.decapsulate(ct, dk); };
    },
  };
  cases[`${id}.decaps.ready`] = {
    names: ["ss"],
    prepare: (f) => {
      const [key, dk, ct] = [scheme.prepare(f("ek")), f("dk"), f("ct")];
      return (_, out) => { out[0] = key.decapsulate(ct, dk); };
    },
  };
}

for (const set of ML_DSA) {
  const scheme = dsa[`ml_dsa${set}`];
  const id = `mldsa.${set}`;
  cases[`${id}.keygen`] = keygen(scheme, ["xi"], ["pk", "sk"]);
  cases[`${id}.sign`] = {
    names: ["sigs"],
    cycle: SIGN_CYCLE,
    prepare: (f) => {
      const [sk, messages] = [f("sk"), messagesOf(f)];
      return (i, out) => { out[0] = scheme.sign(messages[i], sk, DETERMINISTIC); };
    },
  };
  cases[`${id}.verify`] = verify(scheme);
}

for (const set of SLH_DSA) {
  const scheme = slh[`slh_dsa_${set.replace("-", "_")}`];
  const id = `slhdsa.${set}`;
  cases[`${id}.keygen`] = keygen(scheme, ["skseed", "skprf", "pkseed"], ["pk", "sk"]);
  cases[`${id}.sign`] = {
    names: ["sig"],
    prepare: (f) => {
      const [sk, msg] = ["sk", "msg.0"].map(f);
      return (_, out) => { out[0] = scheme.sign(msg, sk, DETERMINISTIC); };
    },
  };
  cases[`${id}.verify`] = verify(scheme);
}

const DIGESTS = { sha256, sha512, "sha3-256": sha3_256, "sha3-512": sha3_512, shake128, shake256 };

for (const [name, length] of Object.entries(HASHES)) {
  const digest = DIGESTS[name];
  const options = name.startsWith("shake") ? { dkLen: length } : undefined;
  for (const size of HASH_SIZES) {
    cases[`hash.${name}.${size}`] = {
      names: ["out"],
      prepare: (f) => {
        const data = f("data").slice(0, size);
        return (_, out) => { out[0] = digest(data, options); };
      },
    };
  }
}
