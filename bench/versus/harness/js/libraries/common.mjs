// What the libraries share: names of parameter sets, and small helpers for their operations.

export const SIGN_CYCLE = 64;
export const ML_KEM = ["512", "768", "1024"];
export const ML_DSA = ["44", "65", "87"];
export const SLH_DSA = ["sha2", "shake"].flatMap((hash) => ["128s", "128f", "192s", "192f", "256s", "256f"].map((size) => `${hash}-${size}`));
/** The digest lengths of PROTOCOL.md. */
export const HASHES = { sha256: 32, sha512: 64, "sha3-256": 32, "sha3-512": 64, shake128: 32, shake256: 64 };
export const HASH_SIZES = [32, 16384];

const ACCEPTED = Uint8Array.of(1);

export function verified(valid) {
  if (!valid) throw new Error("the signature of the fixture was refused");
  return ACCEPTED;
}

export function concat(...parts) {
  const out = new Uint8Array(parts.reduce((length, part) => length + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

export const messagesOf = (fixtures) => Array.from({ length: SIGN_CYCLE }, (_, i) => fixtures(`msg.${i}`));
