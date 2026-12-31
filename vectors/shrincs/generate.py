"""Writes the SHRINCS vector files with the pinned reference script (RFC-0012, section Vectors).

Usage: python3 -I vectors/shrincs/generate.py [--check] [--tier pr|nightly]

Without --check the files are written, and `tools/vectors lock --shrincs` then rewrites the manifest. With --check
nothing is written, and the committed files are compared with the result. The tier nightly is every file. It is the
default for writing, and pr is the default for --check.

Exit: 0 done or equal, 1 a file differs, 2 a usage error, another reference file, or an unexpected answer of it.

Every expected value and every hash comes from a function of the reference (GEN-4). Every input is
SHA-256("sanguine/shrincs/v1/" file "/" case "/" field), cut to its length. For more than 32 bytes the hashes of the
same text with "/1", "/2" and so on follow. New cases go to the end of a file, so they change no other.
"""

import argparse
import hashlib
import json
import re
import sys
import types
from functools import lru_cache
from pathlib import Path

HERE = Path(__file__).resolve().parent
UNBALANCED, BALANCED = 0, 1

# The constant overlay for ShrincsPlusRef (GEN-5; the values are those of RFC-0014, section Vector sources): the old and the
# new value of each replaced constant, then the constants that must follow from them.
REPLACED = {"WOTS_TW_CHAIN_BITS": (4, 6), "SPHX_XMSS_HEIGHT": (9, 8), "SPHX_FORS_HEIGHT": (13, 16), "SPHX_FORS_COUNT": (10, 9)}
DERIVED = {"WOTS_TW_CHAIN_COUNT": 24, "FORS_DIGEST_SIZE": 18, "SPHX_DIGEST_TREE_INDEX_SIZE": 4, "SPHX_DIGEST_LEAF_INDEX_SIZE": 1,
           "SPHX_SIGNATURE_SIZE": 5024, "SHRINCS_SL_SIGNATURE_SIZE": 5025}


class Unusable(Exception):
    """Ends the run with exit code 2."""


def load_reference(overlay=False):
    """GEN-1: the bytes that are run are the bytes that were hashed. GEN-5: the overlay changes the text in memory only."""
    pinned = json.loads((HERE / "manifest.json").read_text())["source"]["reference"]["sha256"]
    path = HERE / "reference" / "shrincs.py"
    source = path.read_bytes()
    if hashlib.sha256(source).hexdigest() != pinned:
        raise Unusable(f"{path.name}: the SHA-256 is not that of the manifest")
    for name, (old, new) in REPLACED.items() if overlay else ():
        source, count = re.subn(rb"(?m)^(%s\s*=\s*)%d$" % (name.encode(), old), rb"\g<1>%d" % new, source)
        if count != 1:
            raise Unusable(f"{path.name}: {name} = {old} occurs {count} times")
    module = types.ModuleType("shrincs_overlay" if overlay else "shrincs_reference")
    sys.modules[module.__name__] = module  # `dataclass` looks its module up
    exec(compile(source, str(path), "exec"), module.__dict__)
    for name, value in DERIVED.items() if overlay else ():
        if getattr(module, name, None) != value:
            raise Unusable(f"{path.name}: with the overlay {name} is not {value}")
    # The reference computes a tree again for each signature. The functions stay its own, and only their results are kept.
    module.fxmss_node = lru_cache(maxsize=None)(module.fxmss_node)
    module.xmss_node = lru_cache(maxsize=None)(module.xmss_node)
    return module


def flip(data, at):
    """Changes the lowest bit of one byte."""
    return data[:at] + bytes([data[at] ^ 1]) + data[at + 1:]


class Vectors:
    """The records of one file. Each record is a case of its own."""

    def __init__(self, ref, name, first_case, profile="SHRINCS"):
        self.ref, self.name, self.case, self.lines, self.profile = ref, name, first_case, [], profile

    def derive(self, field, length):
        label = f"sanguine/shrincs/v1/{self.name}/{self.case}/{field}"
        out, block = self.ref.sha256(label.encode()), 1
        while len(out) < length:
            out += self.ref.sha256(f"{label}/{block}".encode())
            block += 1
        return out[:length]

    def add(self, point, inputs, outputs, expect=None):
        def members(values):
            return {k: v.hex() if isinstance(v, bytes) else v for k, v in sorted(values.items()) if v is not None}

        record = {"v": 1, "suite": "shrincs", "case": self.case, "point": point, "profile": self.profile}
        record |= {"in": members(inputs), "out": members(outputs)}
        if expect:
            record["expect"] = expect
        self.lines.append(json.dumps(record, separators=(",", ":")) + "\n")
        self.case += 1

    def keygen(self, shape, depth):
        seed = self.derive("seed", 48)
        inputs = {"seed": seed, "shape": shape, "depth": depth}
        result = self.ref.shrincs_keygen(seed, bytes([shape, depth]))
        if isinstance(result, self.ref.Err):
            self.add("shrincs.keygen", inputs, {}, "StructureDepth")
            return None
        sk, pk = result
        self.add("shrincs.keygen", inputs, {"pk": pk, "sk": sk})
        return sk, pk

    def sign(self, key, counter, ctx_len, msg_len, explicit_rand=False):
        """A signature and its verification."""
        sk, pk = key
        msg, ctx = self.derive("msg", msg_len), self.derive("ctx", ctx_len)
        opt_rand = self.derive("opt_rand", 16) if explicit_rand else None
        sig = self.ref.shrincs_sign(msg, ctx, sk, counter, opt_rand)
        if isinstance(sig, self.ref.Err):
            raise Unusable(f"{self.name}: case {self.case}: the reference does not sign: {sig}")
        stateful = int(sig[0] != self.ref.FXMSS_HEIGHT)
        self.add("shrincs.sign", {"sk": sk, "msg": msg, "ctx": ctx, "counter": counter, "opt_rand": opt_rand}, {"sig": sig, "stateful": stateful})
        self.verify(pk, msg, ctx, sig, True)
        return pk, msg, ctx, sig

    def verify(self, pk, msg, ctx, sig, wanted):
        valid = self.ref.shrincs_verify(msg, sig, ctx, pk)
        if valid is not wanted:
            raise Unusable(f"{self.name}: case {self.case}: the reference answers {valid}")
        self.add("shrincs.verify", {"pk": pk, "msg": msg, "ctx": ctx, "sig": sig}, {"valid": 1} if valid else {}, None if valid else "false")

    def refused(self, signed, parts):
        """One changed bit in each part of the signature, in the key and in what was signed, then wrong lengths."""
        pk, msg, ctx, sig = signed
        for at in parts:
            self.verify(pk, msg, ctx, flip(sig, at), False)
        for at in (0, 16, 32):  # pk_seed, sl_root and sf_root
            self.verify(flip(pk, at), msg, ctx, sig, False)
        self.verify(pk, flip(msg, 0), ctx, sig, False)
        self.verify(pk, msg, flip(ctx, 0), sig, False)
        self.verify(pk, msg, ctx, sig[:-1], False)
        self.verify(pk, msg, ctx, sig + b"\0", False)
        for indicator in sorted({0, 254, 255} - {sig[0]}):
            self.verify(pk, msg, ctx, bytes([indicator]) + sig[1:], False)

    def sparse_tree(self, depth, index):
        """A leaf at any place, with an arbitrary authentication path. The root is what the reference finds from them.
        A leaf past the last one of its depth has a root too, and only the range check of the index refuses it."""
        ref, height = self.ref, self.ref.FXMSS_HEIGHT - depth
        sk_seed, pk_seed, sl_root, r = (self.derive(field, 16) for field in ("sk_seed", "pk_seed", "sl_root", "r"))
        msg, ctx, path = self.derive("msg", 32), self.derive("ctx", 1), self.derive("path", 16 * depth)

        def sign(digest):
            sig = ref.wots_c_sign(digest, sk_seed, pk_seed, height, index, BALANCED, depth)
            if isinstance(sig, ref.Err):
                raise Unusable(f"{self.name}: case {self.case}: the reference does not sign: {sig}")
            return sig + path

        digest = self.derive("digest", 32)  # any digest gives the root
        sf_root = ref.fxmss_pubkey_from_sig(index, height, sign(digest), digest, pk_seed)
        bound = bytes([0, len(ctx)]) + ctx + sl_root + msg
        width = ref.ceildiv(min(depth, ref.FXMSS_INDEX_BITS), 8)
        head = bytes([height]) + r + index.to_bytes(width, "big")
        sig = head + sign(ref.H_msg_sf(r, pk_seed, sf_root, height, index, bound))
        pk = pk_seed + sl_root + sf_root
        self.verify(pk, msg, ctx, sig, index < 2**depth)
        if index < 2**depth:
            self.verify(pk, msg, ctx, flip(sig, len(head) - 1), False)


def baseline(ref, _overlay):
    v = Vectors(ref, "baseline", 0)
    keys = {(shape, depth): v.keygen(shape, depth) for shape, depth in [(UNBALANCED, 1), (UNBALANCED, 2), (UNBALANCED, 31), (BALANCED, 1), (BALANCED, 5)]}
    for shape, depth in [(UNBALANCED, 0), (BALANCED, 0), (BALANCED, 33)]:
        if v.keygen(shape, depth):
            raise Unusable(f"the reference accepts shape {shape} with depth {depth}")
    v.sign(keys[UNBALANCED, 1], 0, 0, 0)
    v.sign(keys[UNBALANCED, 1], 1, 1, 1)
    v.sign(keys[UNBALANCED, 2], 0, 255, 32)
    v.sign(keys[UNBALANCED, 2], 2, 0, 1000)
    v.sign(keys[UNBALANCED, 31], 0, 1, 0)
    v.sign(keys[UNBALANCED, 31], 31, 255, 1)
    v.sign(keys[BALANCED, 1], 0, 0, 32)
    v.sign(keys[BALANCED, 1], 1, 1, 1000)
    v.sign(keys[BALANCED, 5], 0, 255, 0)
    v.sign(keys[BALANCED, 5], 1, 0, 1)
    v.sign(keys[BALANCED, 5], 31, 1, 32)

    # Leaf depth 3. The parts are the randomizer, the leaf index, the grind counter, the first and last chain value, and
    # the first and last node of the path.
    stateful = v.sign(keys[UNBALANCED, 31], 2, 1, 32)
    chains = 1 + 16 + 1 + 2
    path = chains + ref.WOTS_C_CHAINS_SIZE
    v.refused(stateful, [1, chains - 3, chains - 1, chains, path - 16, path, path + 32])
    pk, msg, ctx, sig = stateful
    v.verify(pk, msg, ctx, sig[:17] + b"\x08" + sig[18:], False)  # no leaf 8 at depth 3
    v.verify(pk[:-1], msg, ctx, sig, False)
    v.verify(pk + b"\0", msg, ctx, sig, False)
    v.verify(pk, msg, v.derive("ctx", 256), sig, False)
    v.verify(pk, msg, ctx, b"", False)

    # A counter equal to the capacity, and no counter. The parts are the randomizer, the FORS signature and each layer.
    v.sign(keys[UNBALANCED, 2], 3, 0, 0, explicit_rand=True)
    stateless = v.sign(keys[BALANCED, 5], None, 1, 32)
    layers = 1 + 16 + ref.FORS_SIGNATURE_SIZE
    v.refused(stateless, [1, 17] + [layers + i * ref.SPHX_XMSS_SIGNATURE_SIZE for i in range(ref.SPHX_LAYER_COUNT)])

    for depth, index in [(17, 0x010203), (24, 0x010203), (25, 0x01020304), (32, 0xFFFFFFFF), (33, 0xFFFFFFFF), (255, 0xFFFFFFFF), (3, 8), (31, 2**31)]:
        v.sparse_tree(depth, index)
    return v


def baseline_slow(ref, _overlay):
    v = Vectors(ref, "baseline-slow", 1000)
    lengths = [(ctx, msg) for ctx in (0, 1, 255) for msg in (0, 1, 32, 1000)]

    def sign(key, counters):
        for i, counter in enumerate(counters):
            v.sign(key, counter, *lengths[i % len(lengths)])

    unbalanced = v.keygen(UNBALANCED, 255)
    # Leaf depths 1, 2, 8, 9, 16, 17, 24, 25, 32, 33, 254 and twice 255.
    sign(unbalanced, [0, 1, 7, 8, 15, 16, 23, 24, 31, 32, 253, 254, 255])
    for depth, counters in [(8, [0, 127, 128, 255]), (10, [0, 1, 127, 128, 255, 511, 1023]), (12, [0, 4095]), (16, [0, 65535])]:
        balanced = v.keygen(BALANCED, depth)
        sign(balanced, counters)
        v.sign(balanced, 2 ** depth, *lengths[depth % 12], explicit_rand=depth in (8, 12))
    v.sign(unbalanced, 256, 255, 1000)
    v.sign(unbalanced, None, 255, 1, explicit_rand=True)
    v.sign(unbalanced, None, 0, 1000)
    return v


def plusref(ref, overlay):
    v = Vectors(overlay, "plusref", 2000, "ShrincsPlusRef")
    keys = [v.keygen(shape, depth) for shape, depth in [(UNBALANCED, 1), (UNBALANCED, 3), (BALANCED, 5)]]

    def refused(signed, stateful):
        """The parts are the randomizer, the grind counter, which follows an index of one byte, and the last byte."""
        pk, msg, ctx, sig = signed
        for at in ([1, 1 + 16 + 1 + 1] if stateful else [1]) + [len(sig) - 1]:
            v.verify(pk, msg, ctx, flip(sig, at), False)

    signed = []
    for key, counter, ctx_len, msg_len in [(0, 0, 0, 0), (0, 1, 1, 32), (1, 0, 255, 1000), (1, 3, 0, 32), (2, 0, 1, 0), (2, 31, 255, 32)]:
        signed.append(v.sign(keys[key], counter, ctx_len, msg_len))
        refused(signed[-1], True)
    # A counter equal to the capacity, and no counter.
    for key, counter, ctx_len, msg_len, explicit in [(0, 2, 1, 32, False), (1, None, 0, 0, True), (2, None, 255, 1000, True), (2, 32, 0, 32, False)]:
        signed.append(v.sign(keys[key], counter, ctx_len, msg_len, explicit))
        refused(signed[-1], False)
    for pk, msg, ctx, sig in (signed[1], signed[6]):  # one of each path
        v.verify(pk, flip(msg, 0), ctx, sig, False)
        v.verify(pk, msg, flip(ctx, 0), sig, False)
    pk, msg, ctx, sig = signed[6]
    v.verify(pk, msg, ctx, sig[:-1], False)
    v.verify(pk, msg, ctx, sig + b"\0", False)
    # The baseline key of the same seed and structure signs the same input.
    sk = keys[0][0]
    v.verify(pk, msg, ctx, ref.shrincs_sign(msg, ctx, ref.shrincs_keygen(sk[:48], sk[64:66])[0], None, None), False)
    return v


def checker(ref, overlay):
    """The input of the cost check: verification alone, with messages of 32 bytes and no context."""
    v = Vectors(ref, "checker", 3000)
    for module, profile, depth, counters in [(ref, "SHRINCS", 255, [0, 1, 7, 8, 15, 16, 23, 24, 31, 32, 253, 254]), (overlay, "ShrincsPlusRef", 3, [0, 1, 2])]:
        v.ref, v.profile = module, profile
        sk, pk = module.shrincs_keygen(v.derive("seed", 48), bytes([UNBALANCED, depth]))
        for counter in counters + [None] * 16:
            msg = v.derive("msg", 32)
            sig = module.shrincs_sign(msg, b"", sk, counter, None)
            v.verify(pk, msg, b"", sig, True)
            if counter == 0:
                stateful = msg, sig
        # The last signature, which is stateless, with another last byte, and the first one with another grind counter.
        v.verify(pk, msg, b"", flip(sig, len(sig) - 1), False)
        v.verify(pk, stateful[0], b"", flip(stateful[1], 1 + 16 + 1 + 1), False)
    return v


FILES = {"pr": [baseline], "nightly": [baseline, baseline_slow, plusref, checker]}


def main():
    parser = argparse.ArgumentParser(allow_abbrev=False)
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--tier", choices=FILES)
    args = parser.parse_args()
    tier = args.tier or ("pr" if args.check else "nightly")
    ref, overlay = load_reference(), load_reference(overlay=True) if tier == "nightly" else None
    status = 0
    for build in FILES[tier]:
        vectors = build(ref, overlay)
        path, data = HERE / f"{vectors.name}.ndjson", "".join(vectors.lines).encode()
        if not args.check:
            path.write_bytes(data)
        same = path.exists() and path.read_bytes() == data
        print(f"generate: {path.name}: {len(vectors.lines)} records, {'the committed file differs' if not same else 'equal' if args.check else 'written'}")
        status = status or int(not same)
    return status


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Unusable as e:
        print(f"generate: {e}", file=sys.stderr)
        sys.exit(2)
