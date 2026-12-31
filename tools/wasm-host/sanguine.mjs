// The host side of the Wasm ABI (RFC-0018, H-1 to H-7): loads the module, owns its buffers and turns a negative
// status into an error. It runs in Node and in a browser, so it imports nothing.

export const ABI_VERSION = 1;

/** The profile codes. */
export const PROFILES = {
  "ML-KEM-512": 0x0101,
  "ML-KEM-768": 0x0102,
  "ML-KEM-1024": 0x0103,
  "ML-DSA-44": 0x0201,
  "ML-DSA-65": 0x0202,
  "ML-DSA-87": 0x0203,
  "SLH-DSA-SHA2-128s": 0x0301,
  "SLH-DSA-SHAKE-128s": 0x0302,
  "SLH-DSA-SHA2-128f": 0x0303,
  "SLH-DSA-SHAKE-128f": 0x0304,
  "SLH-DSA-SHA2-192s": 0x0305,
  "SLH-DSA-SHAKE-192s": 0x0306,
  "SLH-DSA-SHA2-192f": 0x0307,
  "SLH-DSA-SHAKE-192f": 0x0308,
  "SLH-DSA-SHA2-256s": 0x0309,
  "SLH-DSA-SHAKE-256s": 0x030a,
  "SLH-DSA-SHA2-256f": 0x030b,
  "SLH-DSA-SHAKE-256f": 0x030c,
  SHRINCS: 0x0401,
  ShrincsPlusRef: 0x04f1,
};

/** The module has another ABI version. */
export class AbiError extends Error {}

/** A negative status. `required` is the byte count that `written` held, for an export that has it. */
export class StatusError extends Error {
  constructor(name, code, required) {
    super(`${name} returned ${code}`);
    this.code = code;
    this.required = required;
  }
}

/** An exception left an export, now or earlier. The instance is gone, with its sessions and keys (H-4). */
export class InstanceLost extends Error {}

/** How often each export was called, over all instances. */
export const calls = {};

const systemEntropy = (view) => void crypto.getRandomValues(view);

/** One instance. Methods have the name and the arguments of their export; an output is a `Uint8Array` that they fill. */
export class Sanguine {
  #sg;
  #lost;

  /** `entropy` fills the view that it gets. If it throws, the operation ends with the status -18. */
  constructor(module, entropy = systemEntropy) {
    const instance = new WebAssembly.Instance(module, {
      env: {
        sg_host_entropy: (pointer, length) => {
          try {
            entropy(new Uint8Array(this.#sg.memory.buffer, pointer >>> 0, length >>> 0));
            return 0;
          } catch {
            return 1;
          }
        },
      },
    });
    this.#sg = instance.exports;
    if (this.#sg.__wasm_call_ctors) this.#enter("__wasm_call_ctors");
    const version = this.#enter("sg_abi_version") >>> 0;
    if (version !== ABI_VERSION) throw new AbiError(`the module has ABI version ${version}, not ${ABI_VERSION}`);
  }

  /** Returns the sizes of a profile in bytes. */
  profileSizes(profile) {
    const out = new Uint8Array(24);
    this.#call("sg_profile_sizes", [profile, { out }]);
    const [publicKey, secretKey, ciphertext, signatureMin, signatureMax, seed] = [0, 4, 8, 12, 16, 20].map((at) => u32(out.subarray(at)));
    return { publicKey, secretKey, ciphertext, signatureMin, signatureMax, seed };
  }

  /** The size of the linear memory in bytes. It only grows. */
  get memoryBytes() {
    return this.#sg.memory.buffer.byteLength;
  }

  sessionNew() {
    const handle = BigInt.asUintN(64, this.#enter("sg_session_new"));
    if (handle === 0n) throw new Error("sg_session_new gave no session");
    return handle;
  }

  sessionFree(h) {
    this.#call("sg_session_free", [h]);
  }

  marrowMode(h, mode) {
    this.#call("sg_marrow_mode", [h, mode]);
  }

  marrowFeed(h, purpose, bytes) {
    this.#call("sg_marrow_feed", [h, purpose, bytes]);
  }

  /** Returns the number of bytes written to `out`: 16 for each draw. */
  marrowLog(h, out) {
    const written = new Uint8Array(4);
    this.#call("sg_marrow_log", [h, { out }, { scalar: written }], written);
    return u32(written);
  }

  assayMode(h, mode) {
    this.#call("sg_assay_mode", [h, mode]);
  }

  /** Returns the number of bytes written to `out`: 32 for each rejection. */
  assayDrain(h, out) {
    const written = new Uint8Array(4);
    this.#call("sg_assay_drain", [h, { out }, { scalar: written }], written);
    return u32(written);
  }

  /** Returns whether the operation had an effect, which only a seek reports. `arg` is a BigInt. */
  veinFault(h, key, kind, arg = 0n) {
    const applied = new Uint8Array(4);
    this.#call("sg_vein_fault", [h, key, kind, arg, { scalar: applied }]);
    return u32(applied) === 1;
  }

  /** Returns the next counter of a key as a BigInt, or `undefined` if it has no active record. */
  veinPeek(h, key) {
    const present = new Uint8Array(4);
    const counter = new Uint8Array(8);
    this.#call("sg_vein_peek", [h, key, { scalar: present }, { scalar: counter }]);
    return u32(present) === 1 ? new DataView(counter.buffer).getBigUint64(0, true) : undefined;
  }

  keygen(h, profile, publicKey, secretKey) {
    this.#call("sg_keygen", [h, profile, { out: publicKey }, { out: secretKey }]);
  }

  transfuse(h, profile, publicKey, ciphertext, shared) {
    this.#call("sg_transfuse", [h, profile, publicKey, { out: ciphertext }, { out: shared }]);
  }

  /** A ciphertext that does not belong to the key gives another secret and no error. */
  absorb(h, profile, secretKey, ciphertext, shared) {
    this.#call("sg_absorb", [h, profile, secretKey, ciphertext, { out: shared }]);
  }

  /** Returns the number of bytes written to `signature`. */
  seal(h, profile, secretKey, context, message, signature) {
    const written = new Uint8Array(4);
    this.#call("sg_seal", [h, profile, secretKey, context, message, { out: signature }, { scalar: written }], written);
    return u32(written);
  }

  /** Returns the number of bytes written to `signature`. */
  sealDeterministic(h, profile, secretKey, context, message, signature) {
    const written = new Uint8Array(4);
    this.#call("sg_seal_deterministic", [h, profile, secretKey, context, message, { out: signature }, { scalar: written }], written);
    return u32(written);
  }

  /** Makes a SHRINCS key pair, which the session keeps. Its name for `sealVein` goes to `key`. */
  keygenVein(h, profile, shape, depth, publicKey, secretKey, key) {
    this.#call("sg_keygen_vein", [h, profile, shape, depth, { out: publicKey }, { out: secretKey }, { out: key }]);
  }

  /** Returns the number of bytes written to `signature`, the path (0 stateful, else a reason) and the counter as a BigInt. */
  sealVein(h, profile, key, context, message, signature) {
    const [written, path, counter] = [new Uint8Array(4), new Uint8Array(4), new Uint8Array(8)];
    this.#call("sg_seal_vein", [h, profile, key, context, message, { out: signature }, { scalar: written }, { scalar: path }, { scalar: counter }], written);
    return { written: u32(written), path: u32(path), counter: new DataView(counter.buffer).getBigUint64(0, true) };
  }

  /** Returns whether the signature is valid. An input that is not well formed is an error. */
  verify(h, profile, publicKey, context, message, signature) {
    return this.#call("sg_verify", [h, profile, publicKey, context, message, signature]) === 0;
  }

  hash(alg, input, out) {
    this.#call("sg_hash", [alg, input, { out }]);
  }

  /** Transforms `coeffs` in place. */
  ntt(ring, op, coeffs, other = new Uint8Array()) {
    this.#call("sg_ntt", [ring, op, { out: coeffs }, other]);
  }

  /** Returns the number of bytes written to `out`. */
  tracePoint(point, profile, input, out) {
    const written = new Uint8Array(4);
    this.#call("sg_trace_point", [point, profile, input, { out }, { scalar: written }], written);
    return u32(written);
  }

  // Runs an export that takes no buffer. Every way into the module goes through here.
  #enter(name, ...args) {
    if (this.#lost) throw new InstanceLost(`${name}: the instance is lost`, { cause: this.#lost });
    calls[name] = (calls[name] ?? 0) + 1;
    try {
      return this.#sg[name](...args);
    } catch (e) {
      this.#lost = e;
      throw new InstanceLost(`${name}: ${e.message}`, { cause: e });
    }
  }

  // An argument is an integer, the bytes of an input, `{ out }`: bytes that go in and are replaced after the call, or
  // `{ scalar }`: the same for one integer, which goes without its length.
  // Each buffer is a block of its own (H-1), and no view outlives a call (H-2).
  #call(name, args, written) {
    const blocks = [];
    const view = ({ pointer, bytes }) => new Uint8Array(this.#sg.memory.buffer, pointer, bytes.length);
    try {
      const raw = args.flatMap((a) => {
        if (typeof a === "bigint" || (typeof a === "number" && a === a >>> 0)) return [a];
        const bytes = a?.out ?? a?.scalar ?? a;
        if (!(bytes instanceof Uint8Array)) throw new TypeError(`${name}: an argument is not a u32, a BigInt or a Uint8Array`);
        if (bytes.length === 0) return [0, 0];
        const pointer = this.#enter("blood_alloc", bytes.length, 16) >>> 0;
        if (pointer === 0) throw new Error(`${name}: no memory for ${bytes.length} bytes`);
        const block = { pointer, bytes, out: bytes !== a };
        blocks.push(block);
        view(block).set(bytes);
        return a.scalar ? [pointer] : [pointer, bytes.length];
      });
      const status = this.#enter(name, ...raw);
      for (const b of blocks) if (b.out) b.bytes.set(view(b));
      if (status < 0) throw new StatusError(name, status, written && u32(written));
      return status;
    } finally {
      // All buffers are cleared, not only those that held secrets (H-5).
      if (!this.#lost)
        for (const b of blocks) {
          view(b).fill(0);
          this.#enter("blood_free", b.pointer, b.bytes.length);
        }
    }
  }
}

const u32 = (b) => new DataView(b.buffer, b.byteOffset).getUint32(0, true);
