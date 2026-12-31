# RFC-0016: Traces and Differential Conformance

- Status: Accepted
- Authors: AbdelStark
- Created: 2026-12-30
- Target milestone: v0.1-M1 Lean core spec and proofs

## Summary

This RFC defines how the Blood library is held byte for byte to the Lean models: the trace record
format `sanguine.trace/v1`, the catalogue of 49 trace points, the way the Lean executable
generates golden traces and randomised cases, the way the harness replays each record through one
pure Blood function, the report `sanguine.diff-report/v1` with its coverage rule, and the
regeneration check that keeps the committed traces equal to the models' output. Lean is the only
writer of golden and generated traces; the SHRINCS vector files of
[RFC-0017](RFC-0017-kat-harness-and-vector-provenance.md#shrincs-vectors) use the same record
format and are written by `vectors/shrincs/generate.py` from the pinned reference. Blood library
code contains no trace instrumentation, so every effect row stays exact.

## Motivation

PRD section 3, FR8 requires that every change to Blood code match the compiled Lean executable
byte for byte on intermediate traces (NTT outputs, WOTS+ and FORS nodes, `MarrowKatReplay`
streams) and on randomised differential inputs, and that `spec/` be locked during optimisation.
PRD section 6 asks for traces "inside inner transforms" and for fault-injected `VeinState`
failures on every commit. PRD section 3, FR1 requires exact effect rows, which rules out a
library that writes traces itself (deviation DEV-14 in
[00 — Overview](../spec/00-overview.md)).

Scenarios:

1. An optimisation of `forward_3329` produces a wrong coefficient for one input class. End-to-end
   vectors would show a wrong shared secret; the trace report names `ntt.3329.forward`, the case
   and the first differing byte.
2. A change reorders two entropy draws in ML-DSA signing. Outputs under live entropy still look
   valid. The `marrow.draws` record and the scripted replay fail.
3. A refactoring of `seal_vein` signs statefully after a failed state write. The signer script
   that arms a write failure expects a stateless signature and the replay fails.
4. A pull request labelled as an optimisation also edits a Lean model, or a committed golden
   file, so that both sides agree again. The spec-lock gate of
   [RFC-0021](RFC-0021-ci-gates-and-change-isolation.md#change-isolation) rejects the first and
   the regeneration check of this RFC rejects the second.

## Goals

- One record format, read by the native harness and by the Wasm host. Golden and generated
  traces are written only by Lean.
- Every point of the catalogue has golden records and randomised records; a point with no record
  fails the job.
- A mismatch report is sufficient to reproduce the failure: suite, profile, case, seed, point,
  first differing offset and a command line (OB-5).
- Golden files and reports are deterministic to the byte (OB-4).
- No function made private by rule OT-1 is reachable through a trace point.
- The same files give the same result on native and on `sanguine.wasm`.

## Non-Goals

- Known-answer tests against official vectors ([RFC-0017](RFC-0017-kat-harness-and-vector-provenance.md)).
- The Lean models and the generator's internals ([RFC-0015](RFC-0015-lean-spec-architecture-and-proofs.md)).
- The byte-level calling convention of `sg_trace_point` ([RFC-0018](RFC-0018-wasm-abi-and-build.md)).
- The label rules SL-1 to SL-5, the spec-lock gate and the CI wiring
  ([RFC-0021](RFC-0021-ci-gates-and-change-isolation.md#change-isolation)).
- The state layer, the signer and the transition table that signer scripts follow
  ([RFC-0013](RFC-0013-veinstate-and-safe-fallback.md)).
- The cost checker `sanguine-harness golf`, its input `sanguine.golf-input/v1` and its report
  ([RFC-0014](RFC-0014-shrincsplus-profile-slot-and-checker.md#checker)). Its two schema files
  are stored next to the trace schema, in `vectors/schema/`.
- Coverage-guided fuzzing or any feedback from Blood into the generator.

## Proposed Design

### Roles and data flow

1. `sanguine-spec golden` and `sanguine-spec gen` evaluate the Lean models and write records. A
   record states: this pure function, on these inputs, returns these outputs.
2. `sanguine-harness check` reads records, calls the Blood function bound to each point with the
   record's inputs, and compares outputs byte for byte ("replay by point").
3. The Node host replays the same files against `sanguine.wasm`.
4. Both replayers write a `sanguine.diff-report/v1` document. CI fails on any mismatch and on any
   catalogue point without records.

Nothing flows from Blood to Lean. The harness never computes an expected value.

### Trace record

One JSON object per line. Field list (this RFC owns it; the summary is in
[03 — Data model](../spec/03-data-model.md#trace-record)):

| Field | Type | Required | Meaning |
|---|---|---|---|
| `v` | integer | yes | Format version, 1 |
| `suite` | string | yes | `hash`, `ntt`, `mlkem`, `mldsa`, `slhdsa`, `shrincs` or `signer` |
| `case` | integer | yes | Case number within the suite and run |
| `point` | string | yes | Identifier from the catalogue |
| `profile` | string | per point | Name of a parameter record: one of the 20 profile names, or a test-only name from [Test-only parameter records](#test-only-parameter-records). At hash and transform points it is optional and informational: it names the profile whose operation produced the record, and replay ignores it |
| `in` | object | yes | Inputs of the function |
| `out` | object | yes | Expected outputs. Empty when `expect` is present |
| `expect` | string | no | Negative case: `false` or a `Rejection` variant name |
| `seed` | hex string | no | Run seed; present on the first record of a generated case |

| Rule | Statement |
|---|---|
| TR-1 | A file is UTF-8, one record per line, lines end with a single line feed, no blank line, no byte-order mark |
| TR-2 | Writer order of top-level members: `v`, `suite`, `case`, `point`, `profile`, `in`, `out`, `expect`, `seed`. Absent optional members are omitted, never `null` |
| TR-3 | Members of `in` and `out` are written in ascending byte order of their names. No insignificant whitespace anywhere |
| TR-4 | A member of `in` or `out` is one of three kinds, fixed per member by the catalogue: bytes (lower-case hexadecimal, even length, empty string for no bytes), integer (decimal, 0 to 2^53 - 1), token (a word from a closed set). Tokens occur only at `marrow.draws` and `shrincs.signer.step` |
| TR-5 | The member names of `in` and `out` are exactly those the catalogue lists for the point; members marked optional may be absent |
| TR-6 | Records of one case are contiguous. Records are independent of each other, except `shrincs.signer.step` records, which form an ordered script within their case |
| TR-7 | A reader accepts top-level and nested members in any order and treats an unknown member, an unknown point or a member of the wrong kind as malformed input |

The sample record in the data model is in canonical form. Integers that can exceed 2^53 - 1 are
carried as fixed-width big-endian bytes (for example `idx_tree`).

JSON Schema for the envelope, stored as `vectors/schema/trace.v1.schema.json`. Per-point member
lists are checked by the harness against the catalogue, not by this schema.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "sanguine.trace/v1",
  "type": "object",
  "required": ["v", "suite", "case", "point", "in", "out"],
  "additionalProperties": false,
  "properties": {
    "v": {"const": 1},
    "suite": {"enum": ["hash", "ntt", "mlkem", "mldsa", "slhdsa", "shrincs", "signer"]},
    "case": {"type": "integer", "minimum": 0},
    "point": {"type": "string", "pattern": "^[a-z0-9_]+(\\.[a-z0-9_]+)+$"},
    "profile": {"type": "string"},
    "in": {"$ref": "#/$defs/members"},
    "out": {"$ref": "#/$defs/members"},
    "expect": {"type": "string"},
    "seed": {"type": "string", "pattern": "^([0-9a-f]{2})+$"}
  },
  "$defs": {
    "members": {
      "type": "object",
      "additionalProperties": {
        "oneOf": [
          {"type": "integer", "minimum": 0, "maximum": 9007199254740991},
          {"type": "string"}
        ]
      }
    }
  }
}
```

### Trace point catalogue

Identifiers are stable: a published identifier never changes meaning (rule PC-1). Lean names are
relative to namespace `Sanguine`. Byte encodings used below:

- Polynomial modulo 3329: 512 bytes, 256 coefficients, each 16 bits little-endian, canonical.
- Polynomial modulo 8380417: 1,024 bytes, 256 coefficients, each 32 bits little-endian, canonical
  residue in `[0, q)` (a negative centred value `x` appears as `q + x`).
- Vectors of polynomials: concatenation in index order. Matrices: row-major.
- Hash states: the big-endian word string for SHA-2 (32 or 64 bytes); for Keccak the 200-byte
  string of 25 little-endian lanes in the order of FIPS 202.
- `adrs`: the 32-byte address of FIPS 205 section 4.2. `idx_tree`: 8 bytes big-endian.
- Sizes in parentheses are bytes; `n`, `len`, `k`, `a`, `h'` come from the parameter record.

Hash and transform points (`profile` optional and ignored by replay):

| Point | Function | Lean definition | `in` | `out` |
|---|---|---|---|---|
| `hash.sha256.compress` | FIPS 180-4 section 6.2.2, one block | `Hash.Sha256.compress` | `state` (32), `block` (64) | `state` (32) |
| `hash.sha512.compress` | FIPS 180-4 section 6.4.2, one block | `Hash.Sha512.compress` | `state` (64), `block` (128) | `state` (64) |
| `hash.keccak.f1600` | FIPS 202 section 3.3, 24 rounds | `Hash.Keccak.f1600` | `state` (200) | `state` (200) |
| `hash.shake.squeeze` | FIPS 202 section 6.2, output taken in two `squeeze` calls of `first` and `total − first` bytes | `Hash.Shake.xof` | `bits` (integer, 128 or 256), `data` (the message), `total`, `first` (integers, `first` at most `total`) | `out` (`total`) |
| `ntt.3329.forward` | FIPS 203 Algorithm 9 | `Ring.ntt3329` | `f` (512) | `f_hat` (512) |
| `ntt.3329.inverse` | FIPS 203 Algorithm 10 | `Ring.intt3329` | `f_hat` | `f` |
| `ntt.3329.multiply` | FIPS 203 Algorithm 11 | `Ring.multiplyNTTs3329` | `a_hat`, `b_hat` | `c_hat` |
| `ntt.8380417.forward` | FIPS 204 Algorithm 41 | `Ring.ntt8380417` | `f` (1,024) | `f_hat` (1,024) |
| `ntt.8380417.inverse` | FIPS 204 Algorithm 42 | `Ring.intt8380417` | `f_hat` | `f` |

ML-KEM points (FIPS 203; `profile` is an ML-KEM name except for the two samplers):

| Point | Function | Lean definition | `in` | `out` |
|---|---|---|---|---|
| `mlkem.sample_ntt` | Algorithm 7 | `MlKem.sampleNTT` | `b` (34) | `a_hat` (512) |
| `mlkem.sample_cbd` | Algorithm 8 | `MlKem.samplePolyCBD` | `eta` (integer), `b` (64 · eta) | `f` (512) |
| `mlkem.kpke.keygen` | Algorithm 13 | `MlKem.KPke.keyGen` | `d` (32) | `ek`, `dk_pke` |
| `mlkem.kpke.encrypt` | Algorithm 14 | `MlKem.KPke.encrypt` | `ek`, `m` (32), `r` (32) | `c` |
| `mlkem.kpke.decrypt` | Algorithm 15 | `MlKem.KPke.decrypt` | `dk_pke`, `c` | `m` (32) |
| `mlkem.keygen` | Algorithm 16 | `MlKem.keyGenInternal` | `d`, `z` (32 each) | `ek`, `dk` |
| `mlkem.encaps` | Algorithm 17 | `MlKem.encapsInternal` | `ek`, `m` (32) | `c`, `k` (32) |
| `mlkem.decaps` | Algorithm 18 | `MlKem.decapsInternal` | `dk`, `c` | `k` (32) |

ML-DSA points (FIPS 204; `profile` is an ML-DSA name; polynomial members hold one polynomial
unless a count is given):

| Point | Function | Lean definition | `in` | `out` |
|---|---|---|---|---|
| `mldsa.expand_a` | Algorithm 32 | `MlDsa.expandA` | `rho` (32) | `a_hat` (k · l polynomials) |
| `mldsa.expand_s` | Algorithm 33 | `MlDsa.expandS` | `rho_prime` (64) | `s1` (l polynomials), `s2` (k polynomials) |
| `mldsa.expand_mask` | Algorithm 34 | `MlDsa.expandMask` | `rho_pp` (64), `kappa` (integer) | `y` (l polynomials) |
| `mldsa.sample_in_ball` | Algorithm 29 | `MlDsa.sampleInBall` | `c_tilde` (lambda / 4) | `c` |
| `mldsa.power2round` | Algorithm 35, coefficient-wise | `MlDsa.power2Round` | `t` | `t1`, `t0` |
| `mldsa.decompose` | Algorithm 36, coefficient-wise | `MlDsa.decompose` | `r` | `r1`, `r0` |
| `mldsa.make_hint` | Algorithm 39, coefficient-wise | `MlDsa.makeHint` | `z`, `r` | `h` (256 bytes, each 0 or 1) |
| `mldsa.use_hint` | Algorithm 40, coefficient-wise | `MlDsa.useHint` | `h` (256), `r` | `r1` |
| `mldsa.keygen` | Algorithm 6 | `MlDsa.keyGenInternal` | `xi` (32) | `pk`, `sk` |
| `mldsa.sign` | Algorithm 7 | `MlDsa.signInternal` | `sk`, `m` (formatted message), `rnd` (32) | `sig` |
| `mldsa.verify` | Algorithm 8 | `MlDsa.verifyInternal` | `pk`, `m`, `sig` | `valid` (integer 1) |

SLH-DSA points (FIPS 205; `profile` is an SLH-DSA name, `SHRINCS` or `ShrincsPlusRef` for their
stateless component record, or a test-only name; every hash input of size `n` is `n` bytes):

| Point | Function | Lean definition | `in` | `out` |
|---|---|---|---|---|
| `slh.wots.chain` | Algorithm 5 | `SlhDsa.chain` | `x`, `i`, `s` (integers), `pk_seed`, `adrs` | `y` |
| `slh.wots.pkgen` | Algorithm 6 | `SlhDsa.wotsPkGen` | `sk_seed`, `pk_seed`, `adrs` | `pk` |
| `slh.wots.pk_from_sig` | Algorithm 8 | `SlhDsa.wotsPkFromSig` | `sig` (len · n), `m`, `pk_seed`, `adrs` | `pk` |
| `slh.xmss.node` | Algorithm 9 | `SlhDsa.xmssNode` | `sk_seed`, `i`, `z` (integers), `pk_seed`, `adrs` | `node` |
| `slh.xmss.pk_from_sig` | Algorithm 11 | `SlhDsa.xmssPkFromSig` | `idx` (integer), `sig_xmss`, `m`, `pk_seed`, `adrs` | `root` |
| `slh.fors.node` | Algorithm 15 | `SlhDsa.forsNode` | `sk_seed`, `i`, `z` (integers), `pk_seed`, `adrs` | `node` |
| `slh.fors.pk_from_sig` | Algorithm 17 | `SlhDsa.forsPkFromSig` | `sig_fors`, `md`, `pk_seed`, `adrs` | `pk` |
| `slh.ht.verify` | Algorithm 13 | `SlhDsa.htVerify` | `m`, `sig_ht`, `pk_seed`, `idx_tree` (8), `idx_leaf` (integer), `pk_root` | `valid` (integer 1) |
| `slh.keygen` | Algorithm 18 | `SlhDsa.keygenInternal` | `sk_seed`, `sk_prf`, `pk_seed` | `sk`, `pk` |
| `slh.sign` | Algorithm 19 | `SlhDsa.signInternal` | `sk`, `m`, `addrnd` (optional; absent selects the deterministic variant) | `sig` |
| `slh.verify` | Algorithm 20 | `SlhDsa.verifyInternal` | `pk`, `m`, `sig` | `valid` (integer 1) |

SHRINCS, signer and entropy points (BIP-363 draft 0.2.0). At every `shrincs.*` point `profile`
is `SHRINCS` or `ShrincsPlusRef` and selects the parameter record. A trace record carries no
parameters of its own: the reduced records that `sanguine.shrincs.Params.checked` builds
([RFC-0012](RFC-0012-shrincs-baseline.md#parameters-and-sizes)) are used by tests of the engine,
not by traces. `marrow.draws` takes any of the 20 names. A leaf is the pair `index`,
`height`; `shape` is 0 (unbalanced) or 1 (balanced); `digest` is the stateful message digest, 32
bytes; the other hash values are 16 bytes.

| Point | Function | Lean definition | `in` | `out` |
|---|---|---|---|---|
| `shrincs.wotsc.grind` | `wots_c_grind_to_constant_sum`: the smallest counter whose digits meet the constant sum, with the digits `wots_c_map_digest` gives at that counter | `Shrincs.wotscGrind`, `Shrincs.wotscMapDigest` | `pk_seed` (16), `digest` (32), `index`, `height` (integers) | `counter` (integer), `indexes` (one byte per chain) |
| `shrincs.wotsc.pk_from_sig` | `wots_c_pubkey_from_sig` | `Shrincs.wotscPkFromSig` | `pk_seed`, `digest`, `index`, `height`, `sig` (grind counter of 2 bytes, then the chain values: 514 in the baseline) | `pk` (16) |
| `shrincs.fxmss.node` | `fxmss_node` | `Shrincs.fxmssNode` | `sk_seed` (16), `pk_seed`, `shape`, `depth`, `index`, `height` (integers) | `node` (16) |
| `shrincs.fxmss.pk_from_sig` | `fxmss_pubkey_from_sig` | `Shrincs.fxmssPkFromSig` | `pk_seed`, `digest`, `index`, `height` (the leaf), `sig` (WOTS+C signature, then the authentication path) | `root` (16) |
| `shrincs.leaf_select` | `shrincs_sf_leaf_select` | `Shrincs.leafSelect` | `shape`, `depth` (integers), `counter` (8, big-endian: the full 64-bit range) | `selected` (integer 0 or 1); `index`, `height` (integers, present when selected) |
| `shrincs.keygen` | `shrincs_keygen` | `Shrincs.keygen` | `seed` (48), `shape`, `depth` (integers) | `pk` (48), `sk` (82) |
| `shrincs.sign` | `shrincs_sign`, both branches | `Shrincs.sign` | `sk` (82), `msg`, `ctx`, `counter` (integer, optional: absent means the signer has no state for the key), `opt_rand` (16, optional and read only on the stateless path: absent means `pk_seed`) | `sig`, `stateful` (integer: 1 when `counter` is below the leaf count of the key's structure, otherwise 0) |
| `shrincs.verify` | `shrincs_verify` | `Shrincs.verify` | `pk`, `msg`, `ctx`, `sig` | `valid` (integer 1) |
| `shrincs.signer.step` | Signer transition | `Shrincs.Signer.step` | See [Signer scripts](#signer-scripts) | See there |
| `marrow.draws` | Draw schedule of [RFC-0005](RFC-0005-marrow-entropy-service.md) | `schedule` | `op` (token: `keygen`, `transfuse`, `absorb`, `seal`, `seal_deterministic`, `verify`, `keygen_vein`, `seal_vein_stateful`, `seal_vein_stateless`) | `draws` (bytes: eight per draw, the purpose code of RFC-0005 and the length, each as 32 bits big-endian; empty for no draw) |

Negative records carry `expect` and an empty `out`. `false` is used at `mldsa.verify`,
`slh.verify`, `slh.ht.verify`, `shrincs.verify`, `shrincs.wotsc.pk_from_sig` and
`shrincs.fxmss.pk_from_sig` when the model returns false or nothing. A `Rejection` variant name
is used when the model's validation refuses an input: `PublicKeyLength`, `EncapsKeyModulus` at
`mlkem.encaps`; `SecretKeyLength`, `DecapsKeyHash`, `CiphertextLength` at `mlkem.decaps`;
`SignatureLength`, `PublicKeyLength` at `mldsa.verify`, `slh.verify` and `shrincs.verify`;
`ContextLength` at `shrincs.verify`; `StructureDepth` at `shrincs.keygen`. No record expects
`StructureShape`: `shape` selects one of the two `Structure` constructors, and only secret-key
import raises that variant ([RFC-0006](RFC-0006-assay-rejection-service.md)). A record with a
`depth` above 255 expects `StructureDepth` too. The constructors take a `u8`, so their type stops
such a value, and the harness gives the refusal itself. On Wasm, `sg_keygen_vein` answers `-67`, and the
host takes that status as this refusal.
No record expects a `Fault`. `GrindExhausted` needs a digest for which no counter below
`grind_range` qualifies; no such input is known for the two profile records, and the
single-attempt record that makes the case reachable is not a trace profile: test
`shrincs.grind.exhausted` of RFC-0012 covers it.

### Binding points to Blood functions

The harness holds one table from point identifier to Blood function. Exact kernel names are fixed
by the scheme RFCs; this table fixes the surface each group uses.

| Points | Blood surface | Notes |
|---|---|---|
| `hash.*` | `sanguine.hash`: `sha256_compress`, `sha512_compress`, `keccak_f1600`; `Shake128` or `Shake256` with one `absorb` and two `squeeze` calls | Kernel state converted to and from the byte forms above by the harness |
| `ntt.*` | `sanguine.ntt`: `forward_3329`, `inverse_3329`, `multiply_ntts_3329`, `forward_8380417`, `inverse_8380417` ([RFC-0008](RFC-0008-ring-arithmetic-and-ntt.md)) | Operands are checked with `is_canonical_3329` or `is_canonical_8380417` before the call (TP-2); outputs must be canonical |
| `mlkem.*`, `mldsa.*`, `slh.*` | The public functions of `sanguine.mlkem.derand`, `sanguine.mldsa.derand` and `sanguine.slhdsa.derand` ([RFC-0009](RFC-0009-ml-kem.md), [RFC-0010](RFC-0010-ml-dsa.md), [RFC-0011](RFC-0011-slh-dsa.md)) | Parameter record looked up from `profile`; the `slh.*` functions accept test-only records |
| `shrincs.wotsc.*`, `shrincs.fxmss.*`, `shrincs.leaf_select` | Public kernels of `sanguine.shrincs` ([RFC-0012](RFC-0012-shrincs-baseline.md#placement-and-engine-surface)) with the record that `baseline()` or `plus_ref()` returns for `profile` | At `shrincs.wotsc.grind` the harness also calls `wotsc_map_digest` with the returned counter and requires `true` and the recorded `indexes` |
| `shrincs.keygen` | `marrow.keygen_vein` under `Marrow.KatReplay` fed (`ShrincsSeed`, `seed`) and a fresh `VeinState.Volatile` | The facade is the only key-generation entry of a profile |
| `shrincs.sign` | One fresh `provide { Marrow.KatReplay, VeinState.Volatile, Assay.Audit }` block per record. `SecretKey.from_bytes(sk)`, which never enrols. With `counter`: `VeinState.enroll(key_id, Structure.capacity(structure))`, which must answer `Enrolled`, then `VolatileControl.seek(key_id, counter)`, which must return `true`; `key_id` is `sk[66..82]` and the structure is read from `sk[64]` and `sk[65]`. Without `counter`: no enrolment. Then `clot.seal_vein`. The draw (`ShrincsOptRand`, `opt_rand` or `pk_seed`) is scripted only when `stateful` is 0 | No public function signs at a given counter (OT-1). `Sealed.path` must be `Stateful { counter }` when `stateful` is 1; when it is 0 it must be `Stateless` with reason `Exhausted` (a counter at or above the capacity) or `Missing` (no counter). `remaining()` must be 0. Only this harness enrols an imported key ([RFC-0013](RFC-0013-veinstate-and-safe-fallback.md#enrolment)) |
| `shrincs.verify` | `sanguine.shrincs.derand.verify` with the profile's record | Total on any byte strings |
| Records with a `Rejection` in `expect` | The facade constructor of the malformed input under `Assay.Audit`; the drained variant must equal `expect` | Engines never return a `Rejection` |
| `marrow.draws` | The named facade operation for `profile` under `Marrow.KatReplay`, scripted from `draws` with filler bytes; `ReplayControl.log()` must list the same purposes and lengths, each `offset` must equal the sum of the preceding lengths, and `remaining()` must be 0 | Inputs other than entropy are produced by the harness |

Rule TP-1: no point binds a function that rule OT-1 makes private. WOTS+, WOTS+C, FORS, XMSS,
hypertree and FXMSS signing and raw-counter SHRINCS signing have no trace point. Their
intermediate values are bytes of the `slh.sign` and `shrincs.sign` outputs, and the
[component map](#differential-report) localises a difference inside them.

Rule TP-2: before it calls a bound function, the harness checks every precondition that the
function states in a `requires` clause or as a caller obligation in its RFC: operand lengths
against the catalogue and the parameter record (the hash kernels, the transforms and the `derand`
functions state lengths that way); integer members against the set or bound of the function's
contract (`eta`, `kappa`, hint bytes, and positions such as `index`, `height`, `shape` and
`depth`); and canonical coefficients at the `ntt.*` points and in the polynomial operands of the
`mldsa.*` kernel points. A record that fails such a check is malformed input. The run ends with exit code 2 and `file:line`; the
record is not a mismatch and no kernel is called, so no record can cause a trap. Lean writes
operands of the right length and canonical coefficients by construction, so such a record means
a damaged or hand-made file.

### Test-only parameter records

Full-size hash-based signing costs on the order of a million hash calls, so randomised `slh.*`
cases use reduced records. `Sanguine/SlhDsa/Toy.lean` is the single source; Blood mirrors the
values in test-only records that the facade does not export.

| Name | `n` | `h` | `d` | `h'` | `a` | `k` | `lg_w` | `m` | Family |
|---|---|---|---|---|---|---|---|---|---|
| `TOY-SLH-SHA2-16`, `TOY-SLH-SHA2-24`, `TOY-SLH-SHA2-32` | 16, 24, 32 | 6 | 2 | 3 | 4 | 4 | 4 | 4 | Sha2 |
| `TOY-SLH-SHAKE-16`, `TOY-SLH-SHAKE-24`, `TOY-SLH-SHAKE-32` | 16, 24, 32 | 6 | 2 | 3 | 4 | 4 | 4 | 4 | Shake |

`m = ceil(k·a / 8) + ceil((h − h') / 8) + ceil(h' / 8) = 2 + 1 + 1`. The three values of `n`
exercise both SHA-2 instantiations (SHA-256 only, and SHA-512 for the wide functions). Names
starting with `TOY-` never denote a facade profile. End-to-end records for the approved sets and
for both SHRINCS-family profiles exist at full size in the golden set and in the known-answer
tests.

There is no test-only SHRINCS record in the trace format. A reduced record would need a name
here and a counterpart in the Lean model, and small structures already make the profile record
cheap to replay. The
`shrincs` suite therefore runs the profile record at full size on small structures, which is why
its case counts are low. Reduced tree heights and a reduced `grind_range` are covered inside the
namespace by `shrincs.stateful.reduced` and `shrincs.grind.exhausted` of
[RFC-0012](RFC-0012-shrincs-baseline.md#testing-strategy).

### Generation

`sanguine-spec gen --suite S --seed HEX --count N` writes cases 0 to N-1.

| Rule | Statement |
|---|---|
| TD-1 | Case seed: `SHAKE256("sanguine.trace/v1" ‖ 0x00 ‖ S ‖ 0x00 ‖ seed ‖ be32(case))`, 32 bytes |
| TD-2 | Every random input of a case is read, in the fixed order of the suite's script in `Sanguine/Trace/Gen.lean`, from the stream `SHAKE256(case seed)`. An integer below `n` is four stream bytes, big-endian, reduced modulo `n` |
| TD-3 | Prefix property: the output for `--count N` is a prefix of the output for any larger count with the same suite and seed |

| Suite | Points emitted | Content of one case |
|---|---|---|
| `hash` | `hash.*` | One compression per function on a random state and block; one two-part squeeze on a message of 0 to 300 bytes |
| `ntt` | `ntt.*` | Random canonical polynomials through each of the five kernels |
| `mlkem` | `mlkem.*`, `ntt.3329.*`, `marrow.draws` | Parameter set `case mod 3`: key generation, encapsulation, decapsulation of the ciphertext and of the ciphertext with one seeded byte altered; the K-PKE records of that flow; the first two calls of each sampler; the first forward transform, inverse transform and product of the flow, with `profile` set |
| `mldsa` | `mldsa.*`, `ntt.8380417.*`, `marrow.draws` | Parameter set `case mod 3`: key generation, signing (seeded `rnd` on even cases, zero `rnd` on odd), verification, verification of an altered signature; kernel records from the first signing iteration, including its first forward and inverse transform |
| `slhdsa` | `slh.*` | Test-only record `case mod 6`: key generation, signing, verification, altered verification; one record of each kernel point. `m` is the message handed to the internal functions. Cases 0 to 23 are boundary cases: all-zero seeds with the empty message (0 to 5); all-`0xFF` seeds with a 10,000-byte message (6 to 11); the first seeded message whose digest selects leaf 0 (12 to 17) and the last leaf (18 to 23). Groups of six cases sign with and without `addrnd` in turn |
| `shrincs` | `shrincs.*` except the signer point | Profile `SHRINCS`, seeded shape and a depth of at most 8: key generation; one stateful signature at a seeded counter below the leaf count; on every fourth case a stateless signature, alternately without a counter and with a counter equal to the leaf count; verification of each and one altered verification; one record of each kernel point taken from the stateful signature; `shrincs.leaf_select` at the seeded counter, at the leaf count and at one seeded 64-bit value |
| `signer` | `shrincs.signer.step` | One script of 8 to 24 events over one or two keys ([Signer scripts](#signer-scripts)). The first event of a key is its `enroll`; later events are drawn from all seven kinds, a repeated `enroll` after `lose` included |

The differential plan is committed as `vectors/fuzz.plan.json` (schema `sanguine.vectors/v1`,
`kind` `fuzz`): per suite, two fixed seeds and the case counts below, and per tier the number of
fresh seeds, 1 for `pr` and 4 for `nightly`.
`sanguine-spec gen --plan vectors/fuzz.plan.json --tier T --out DIR` writes one file per suite
and seed, named `<suite>.<first eight hex digits of the seed>.ndjson`. A fresh seed is 32 bytes
drawn from the operating system by the CI step that calls the generator. It is passed with
`--fresh`, used for every suite with the same counts, and printed in the job summary whether or
not the run passes. Until `v0.1-M5` the job passes no fresh seed and `gen` writes the fixed seeds
only. The generator itself reads no ambient randomness (rule DT-1 of RFC-0015).

Members of the plan: `schema`, `kind`, `fresh` (fresh seeds per tier, `pr` and `nightly`) and
`suites`, an array of objects with `suite`, `seeds` (two hexadecimal strings) and `cases` (counts
per tier). Fixed seed `i`, 0 or 1, of suite `S` is the SHA-256 digest of the text
`sanguine.fuzz/S/i`. A plan with an unknown suite, with a seed outside 4 to 64 bytes, or with two
seeds that give one file name is refused with exit code 2 before anything is written.

A `signer` script uses trees of depth 1 to 4, so that it can use up its counters and a replay can
build them. Requests are drawn most often, and `lose`, `mark_uncertain` and `exhaust` seldom,
because they end the stateful path of a key.

| Suite | Cases per seed, `pr` | Cases per seed, `nightly` |
|---|---|---|
| `hash`, `ntt` | 256 | 4,096 |
| `mlkem`, `slhdsa` | 48 | 768 |
| `mldsa` | 24 | 384 |
| `shrincs` | 4 | 32 |
| `signer` | 16 | 256 |

RISK (R-5): these counts are chosen before any timing exists. Resolution: the first differential
issue of each milestone records measured times and adjusts the plan file; counts are data, not
part of this RFC's contract. Measured for generation of the seven suites with the fixed seeds
on macOS arm64: 31 s of processor time and 29 MB for `pr`, 358 s and 449 MB for `nightly`. The suite
`shrincs` takes 9 s for the 4 cases of one seed and 75 s for 32. The golden set takes 74 s of
processor time. The replay of the two `signer` files of tier `pr`, 532 records in mode `seal`, took
99 s and 130 s in two runs on an Apple M4 Max; the two `shrincs` files, 92 records, took 3 s.

### Golden set

`sanguine-spec golden --out vectors/golden` writes the committed set. It takes no seed, so the
set is a function of the `spec/` tree. CI regenerates it and compares bytes.

| File | Tier | Content |
|---|---|---|
| `hash.ndjson`, `ntt.ndjson` | `pr` | Boundary inputs (zero state, all-ones block, zero polynomial, all `q − 1`, basis polynomials, squeeze lengths at the rate boundary) and seeded cases |
| `mlkem.ndjson`, `mldsa.ndjson` | `pr` | Every parameter set end to end; every negative variant listed above; `marrow.draws` for every operation |
| `slhdsa.ndjson` | `pr` | The six test-only records; the six `f` sets end to end; `marrow.draws` for those profiles; the two refused lengths at `slh.verify`, for a profile, because a test-only record has no constructor in the facade |
| `slhdsa-slow.ndjson` | `nightly` | The six `s` sets end to end, with `marrow.draws` for those profiles; `slh.sign` with the two SHRINCS-family stateless records |
| `shrincs.ndjson` | `pr` | Profile `SHRINCS`. Both shapes at minimum depth and at small depths; first and last counter, a counter equal to the leaf count and no counter; one stateless signature with and one without `opt_rand`; `marrow.draws` for the three vein operations; records of the five kernel points, with `shrincs.leaf_select` at the leaf count, at `2^32` and at `2^64 − 1`; the negative records listed above |
| `shrincs-slow.ndjson` | `nightly` | Unbalanced depth 255; further stateless signatures; the same families for `ShrincsPlusRef`, with its `marrow.draws` records |
| `signer.ndjson` | `pr` | Scripts that reach the three enrolment answers, the stateful path, the reasons `missing`, `uncertain` and `exhausted`, an armed write failure at enrolment and at reservation, both results of `seek`, a `seek` to the capacity, and a repeated `enroll` after `lose` |
| `manifest.json` | — | Schema `sanguine.vectors/v1`, `kind` `golden` |

Manifest members: `schema`, `kind`, `toolchain` (the Lean toolchain string), `constants` (the five
loop-bound constants of [RFC-0015](RFC-0015-lean-spec-architecture-and-proofs.md#totality-and-loop-bounds)
by name), and `files`, each with `path`, `suite`, `tier`, `records`, `bytes`, `sha256`.

Rule CV-1: every catalogue point has at least one record in a `pr` file. Rule CV-2: every
catalogue point has at least one record in a full randomised run, except that `marrow.draws` for
SLH-DSA and SHRINCS profiles exists in the golden set only.

### Signer scripts

A `signer` case is an ordered script of `shrincs.signer.step` records. The transition table is
that of [RFC-0013](RFC-0013-veinstate-and-safe-fallback.md#layers-shipped-in-01) and the model
is `Shrincs.Signer` of
[RFC-0015](RFC-0015-lean-spec-architecture-and-proofs.md#signer-model-and-state-theorems). This
RFC fixes the record members and the tokens. The `event` tokens are the seven constructors of
the model's `Event` type in snake case, one to one: `enroll`, `request`, `lose`,
`mark_uncertain`, `exhaust`, `fail_next_write`, `seek`. Keys are named by small integers. The
first event that names a key is an `enroll`, and a later `enroll` of that key repeats its `seed`,
`shape`, `depth` and `capacity`.

| `event` | Other `in` members | Blood action in mode `seal` | `out` members |
|---|---|---|---|
| `enroll` | `key`, `seed` (48), `shape`, `depth`, `capacity` (integers) | At the first `enroll` of a key: derive the pair with `sanguine.shrincs.derand.keygen` and import the secret key with `SecretKey.from_bytes`, which never enrols. At every `enroll`: `VeinState.enroll(key_id, capacity)` | `enrollment` (token: `enrolled`, `known`, `refused`) |
| `request` | `key`, `msg` | `clot.seal_vein` on `msg` with the empty context; (`ShrincsOptRand`, 16 filler bytes) is scripted when `path` is `stateless` | `reservation` (token: `reserved`, `missing`, `uncertain`, `exhausted`); `counter` (integer, when reserved); `path` (token: `stateful`, `stateless`); `reason` (token, when stateless: `missing`, `uncertain`, `exhausted`, `out_of_range`) |
| `lose`, `mark_uncertain`, `exhaust` | `key` | The `VolatileControl` operation of the same name | none |
| `fail_next_write` | none | `VolatileControl.fail_next_write()` | none |
| `seek` | `key`, `counter` (integer) | `VolatileControl.seek(key_id, counter)` | `moved` (integer 0 or 1) |

Every record with a `key` carries `out.peek` (integer) when the model's `peek` for that key is a
value after the event, and omits it otherwise. After each such event the harness calls
`VolatileControl.peek(key_id)` and requires `.Some` of that value, or `.None`.

The harness replays a script inside one `provide { VeinState.Volatile, Assay.Audit }` block, so the
store starts empty and ends with the case. Each `request` in mode `seal` has a `Marrow.KatReplay` of its own, so a
wrong path at one record leaves no draw for the next. There are two replay modes:

| Mode | `enroll` | `request` | Compared | Needs |
|---|---|---|---|---|
| `seal` (default) | As in the table above | `clot.seal_vein` | `enrollment`; `Sealed.path` against `path`, `counter` and `reason`; `moved`; `peek`. Every signature is verified with `clot.verify`. Over the script no stateful `(key, counter)` pair may repeat | The SHRINCS engine (M5) |
| `layer` (`--signer layer`) | `VeinState.enroll(key_id, capacity)`, where `key_id` is `key` as 16 bytes big-endian; no key pair | `VeinState.reserve(key_id)` | `enrollment`, `reservation`, `counter`, `moved`, `peek`. A `reserved` answer that repeats a `(key, counter)` pair of the script is a mismatch of kind `outcome` with the outcome `repeated_counter`, whatever the record expects | The state layer only (M3) |

Mode `seal` never falls back to mode `layer`. A script that it cannot replay, such as one with an
event before the first `enroll` of its key, is malformed input.

The enrolment answer is taken where it can be observed. `marrow.keygen_vein` does not return it
and `peek` cannot stand in for it, because `peek` is `.None` for a refused enrolment and for a
known but degraded record alike. The harness therefore calls the service operation itself, which
RFC-0013 permits to this test equipment and to nothing else
([Enrolment](RFC-0013-veinstate-and-safe-fallback.md#enrolment)). The Wasm module has no export
for that call. Its host replays `enroll` with `sg_keygen_vein` on the scripted seed, which enrols
with the leaf count of the structure, and compares `peek` and every later answer but not
`enrollment`. For the two replays to act on the same store, `capacity` is the leaf count of the
key's structure in every script, which is also the value the facade passes (rule EN-1).

What scripts leave out, and why:

- Capacities other than the leaf count, for the reason above. With them go the answer `refused`
  for capacity 0 (scripts reach `refused` through an armed write failure) and the reason
  `out_of_range`, which needs a capacity above the leaf count. The token stays in the closed set
  because the model's reason type has the constructor.
- A grinding fault, which has no counterpart in the model.

These branches are covered in the package by `vein.kit.*`, `signer.fallback.each_reason` and
`signer.burn_on_fault` of RFC-0013, and in the model by the checked examples of RFC-0015
(`spec.signer.examples`). A repeated `enroll` after `lose` is not left out: the model and the
layer keep a tombstone, the answer is `known` and the next request is stateless.

### Harness contract

```
sanguine-harness check INPUT... [--tier pr|nightly] [--coverage suite|all]
                                [--signer seal|layer] [--point ID] [--case N]
                                [--report FILE]
```

`INPUT` is a trace file, `-` for standard input, a golden `manifest.json`, or a directory. A
directory stands for its `manifest.json` when it has one and otherwise for its `*.ndjson` files
in ascending order of name. A manifest expands to its files of the selected tier (`nightly`
selects all); before any record is replayed, the harness compares the manifest's `constants`
with the Blood constants of the same names (rule LM-2 of RFC-0015). `--signer` selects the
replay mode of [signer scripts](#signer-scripts) and affects no other point. `--tier` defaults
to `pr`. From M5 the CI command is
`sanguine-harness check vectors/golden/ traces/ --coverage all --tier T` with the tier of the
plan, followed by a second invocation on `signer.ndjson` and the generated signer scripts with
`--signer layer`. Before M5 the `differential` job passes the bound files only, with coverage
`suite`, and from M3 it runs the `--signer layer` invocation
([RFC-0021](RFC-0021-ci-gates-and-change-isolation.md#jobs)).

| Rule | Statement |
|---|---|
| CK-1 | Each record is validated (TR-7, TP-2), dispatched through the binding table, and compared member by member. A missing or extra output member is a mismatch |
| CK-2 | A point of the catalogue that has no binding is reported as `unbound` and counts as a mismatch. There is no skip |
| CK-3 | Coverage `suite` (default): every catalogue point emitted by a suite present in the inputs must have at least one record. Coverage `all`: every catalogue point. With `--point` or `--case` coverage is not evaluated |
| CK-4 | An outcome the record does not expect (a `Fault`, a `marrow.Error`, a `Rejected`, a `false`, or the other signing path) is a mismatch of kind `outcome` with that outcome recorded; a trap is a defect in the library (NT-1) |
| CK-5 | The report goes to standard output or `--report`; a one-line summary per input goes to standard error |
| CK-6 | A trace file without a record is malformed. A directory without a trace file, a manifest that selects no file, and `--point` or `--case` that select no record end the run with exit code 2, so an empty input never passes |

Exit codes: 0 no mismatch and coverage satisfied; 1 at least one mismatch, unbound point,
constant difference or coverage failure; 2 usage error, unreadable file or malformed record,
reported as `file:line`.

### Differential report

`sanguine.diff-report/v1`, one JSON document, deterministic (OB-4).

| Member | Content |
|---|---|
| `schema`, `target` | `sanguine.diff-report/v1`; `native` or `wasm32` |
| `inputs` | Per input: `file` as given on the command line, `records` |
| `seeds` | Distinct `(suite, seed)` pairs seen |
| `suites` | Per suite: `records`, `mismatches` |
| `points` | All 49 catalogue points in catalogue order, each with `records`, `mismatches`, `bound` |
| `coverage` | `mode` (`suite`, `all`, or `none` when `--point` or `--case` is given), `missing` (points with zero records under the mode) |
| `constants` | `checked` (boolean), `differences` (names) |
| `mismatches` | At most 64 entries, in input order; `mismatch_total` is exact |
| `result` | `pass` or `fail` |

A mismatch entry has `file`, `line`, `suite`, `case`, `seed` (when known), `point`, `profile`,
`kind`, `member`, `outcome` (for the kind `outcome`: what the library gave, `completed` for output
members), `offset` (first differing byte), `expected_len`, `actual_len`, `component` and `reproduce`.
Members that do not apply are omitted. A record gives at most one entry, for its first differing
member in catalogue order. `kind` is `bytes` (a byte member differs), `value` (an integer or token member
differs), `outcome` (a different result class: a rejection, `false`, a fault, a repeated counter or
a signing path other than the expected one) or `unbound`. `reproduce` is a command line: for a
generated case, `sanguine-spec gen --suite S --seed SEED --count CASE+1 | sanguine-harness check - --case CASE`;
for a golden record, `sanguine-harness check FILE --case CASE --point ID`. Both end with
`--signer layer` for a signer script that was replayed in that mode. The report never
contains input or output bytes (OB-1).

`component` names the signature field that contains `offset`, computed from the parameter record:

| Output | Layout | Component names |
|---|---|---|
| ML-DSA signature | `c̃ ‖ z ‖ h` | `c_tilde`, `z[i]`, `h` |
| SLH-DSA signature (any record) | `R ‖ SIG_FORS ‖ SIG_HT` | `r`; `fors[i].sk`, `fors[i].auth[j]`; `ht[t].wots[c]`, `ht[t].auth[j]` |
| SHRINCS stateless signature | Indicator byte, then the SLH-DSA layout | `indicator`, then as above |
| SHRINCS stateful signature | `indicator ‖ R ‖ leaf_index ‖ grind counter ‖ chain values ‖ authentication path` | `indicator`, `r`, `leaf_index`, `grind_counter`, `chain[i]`, `auth[j]` |

### Wasm replay

`node tools/wasm-host/check.mjs sanguine.wasm INPUT...` takes the inputs and options of the
native command and writes a report with `target` `wasm32`. The 45 points that have an identifier
in [RFC-0018](RFC-0018-wasm-abi-and-build.md) are replayed through `sg_trace_point`, whose
framing passes the members of `in` in the order of TR-3. The four session-based points
(`shrincs.keygen`, `shrincs.sign`, `shrincs.signer.step`, `marrow.draws`) and records with a
`Rejection` in `expect` are replayed through the session exports, with replay entropy and
`Assay.Audit` selected. A session holds only keys that it generated, so the host obtains the key
of a `shrincs.sign` record by feeding `sk[0..48]` as the seed to `sg_keygen_vein` with shape
`sk[64]` and depth `sk[65]` (the key layout of
[RFC-0012](RFC-0012-shrincs-baseline.md#key-generation-and-import)), and requires the returned
secret key to equal `sk`. It then positions the state with `sg_vein_fault` (`seek` to `counter`,
or `lose` when the record has no counter) and calls `sg_seal_vein`. The store then holds what
the native binding produces, except that a record without a counter leaves a lost entry here and
no entry there; the signer answers `Missing` in both cases. Signer scripts run in mode `seal`
only, as described under [Signer scripts](#signer-scripts); `--signer layer` is a usage error.
If the module traps inside a script, its session is lost, and the remaining events of the script
have the outcome `trap` too.
No export returns the loop-bound constants, so the report has `constants.checked` `false`. This RFC requires of RFC-0018 that
every export calls the same Blood function as the native binding table. A status that reports an argument outside a
function's input range is a malformed record (TP-2), as on native. Each transform record goes through
`sg_ntt` as well and is counted once. A trap is a mismatch of kind `outcome` with the outcome `trap`,
and the host goes on with a new instance. In `reproduce`, the command is that of the Wasm host. Parity means zero mismatches
and, for every point, a count of replayed records equal to the number of records of that point in
the inputs. The host counts the input records itself, so the `wasm` job needs no native report.

### Change isolation

The label rules SL-1 to SL-5, the `spec-lock` gate and its tests are defined in
[RFC-0021](RFC-0021-ci-gates-and-change-isolation.md#change-isolation). This RFC adds the
mechanism behind SL-5, golden files change only by regeneration: the `lean` job runs
`sanguine-spec golden` into an empty temporary directory and compares it recursively with
`vectors/golden/`. Any difference, including a missing or an additional file, fails the job, so
a committed golden file cannot be edited by hand and cannot lag behind the models.

### Failure modes

| Failure | Detection | Response |
|---|---|---|
| Blood output differs from a record | Byte comparison | Mismatch entry; exit 1; job fails; no retry |
| Malformed or truncated trace file | TR-7 validation | Exit 2 with `file:line`; nothing is skipped |
| Record violates a precondition of the bound function: wrong operand length, non-canonical coefficient | TP-2 check before the call | Exit 2 with `file:line`; no kernel is called, so there is no trap and no mismatch entry |
| Record for a point without binding | CK-2 | Counted as mismatch |
| Catalogue point with no record | CK-3 | `coverage.missing` lists it; exit 1 |
| Generator output not reproducible | Golden regeneration diff; `trace.gen.reproducible` | `lean` job fails |
| Committed golden file edited by hand, or stale | Regeneration diff (SL-5) | `lean` job fails |
| Signer takes a different path than the model | Path comparison; leftover or missing scripted draw | Mismatch with `kind` `outcome` |
| State layer gives another answer than the model (`enrollment`, `reservation`, `moved`, `peek`) | Member comparison in either signer mode | Mismatch with `kind` `value` |
| Wasm differs from the model where native agrees | A mismatch in the report of `check.mjs`, or a per-point count below that of the inputs | `wasm` job fails; the record reproduces it through `sg_trace_point` |
| Label rules violated | `spec-lock` gate of RFC-0021 | Gate exits 1 with the offending paths |

### Changing the catalogue

Adding a point takes two pull requests, because SL-3 forbids one that changes both `spec/` and
library code. Each passes every gate on its own:

1. A Blood pull request adds the kernel, its unit tests, its binding and its `sg_trace_point`
   identifier ([RFC-0018](RFC-0018-wasm-abi-and-build.md)). No record names the point yet, so
   replay is unaffected.
2. A `spec-change` pull request adds the point to `Sanguine/Trace/Catalogue.lean`, emits records
   and regenerates the golden set. The differential job now exercises the binding.

Changing the bytes a published point produces is not an edit: by PC-1 it is a new identifier
added as above, after which the old one is retired by a `spec-change` pull request. Correcting a
defect shared by the model and the kernel uses three steps: a `spec-change` pull request fixes
the model and stops emitting the affected inputs; a Blood pull request fixes the kernel with a
unit test; a second `spec-change` pull request emits the inputs again.

## Alternatives Considered

**Instrumented library that emits its own traces.** Considered because it is the literal reading
of PRD section 6 and records values exactly where they arise. Rejected: writing a trace is an
effect, so every kernel would need a capability and FR1 would be false for the functions it
matters most for; instrumentation could also be compiled differently from the shipped code.

**End-to-end comparison only.** Considered because it needs no catalogue and no bindings.
Rejected: a mismatch in a shared secret or a signature says nothing about which kernel is wrong,
and PRD section 3, FR8 names intermediate values explicitly.

**Symmetric differential testing with a shared input corpus, both sides computing and a third
tool comparing.** Considered because neither side would be privileged. Rejected: the Lean side is
privileged by design (it is validated and partly proved), a second writer doubles the format
obligations, and Blood would again need output code in or around kernels.

**A binary record format.** Considered because hexadecimal doubles the size and parsing costs
time. Rejected: Lean core and the Blood standard library both ship a JSON reader, whereas a
binary format would need an encoder and a decoder written and tested on each side; golden diffs
stay readable in review; and the committed set is small because slow and large cases are few.

**Linking the Lean executable into the harness.** Considered because it removes files and allows
unbounded fuzzing in one process. Rejected: it requires foreign bindings in a Blood package,
which PRD section 3, FR6 forbids, and files are artefacts that can be attached to a failure.

**Cumulative digests instead of values (one hash over all intermediates).** Considered because
golden files would be tiny. Rejected: a differing digest localises nothing.

## Drawbacks

- The binding table is written by hand; a wrong binding shows up only as mismatches.
- Replay by point checks kernels on the model's inputs; code between kernels is covered only by
  the end-to-end points.
- Randomised hash-based cases use reduced records, so full-size coverage rests on the golden set
  and the known-answer tests.
- Catalogue changes cost two pull requests, and a shared defect costs three.
- Integers are limited to 2^53 − 1 and bytes are hex-encoded, which makes records verbose.
- The token kind and the test-only profile names extend the summary of the record in the data
  model.
- No record can carry a reduced SHRINCS parameter record, a grinding fault, a capacity other
  than the leaf count or the reason `out_of_range`. Those branches rest on the in-package tests
  of RFC-0012 and RFC-0013.
- The Wasm host cannot observe an enrolment answer; it compares the state that follows.

## Migration / Rollout

1. `v0.1-M1`: record writer, catalogue, `gen` and `golden` for `hash`, `ntt`, `mlkem`, `signer`;
   schema file; `trace.golden.deterministic` and the regeneration check in CI.
2. `v0.1-M2`: `sanguine-harness check` with the `hash.*` and `ntt.*` bindings; CI replays those two
   golden files on native and Wasm with coverage `suite`. The `differential` job is a required
   check from this step
   ([RFC-0021](RFC-0021-ci-gates-and-change-isolation.md#migration--rollout)).
3. `v0.1-M3`: `signer.ndjson` and the generated signer scripts replayed in mode `layer`:
   enrolment answers, reservations, counters, `seek` results and `peek` values are compared.
4. `v0.1-M4`: `mlkem`, `mldsa`, `slhdsa` bindings and golden files; randomised runs for them.
5. `v0.1-M5`: `shrincs` bindings, signer scripts in mode `seal` on native and Wasm, the fresh
   seeds, and the switch to `sanguine-harness check vectors/golden/ traces/ --coverage all`.
   From here the differential job is complete: every suite is replayed and an unbound point
   fails it.
6. Format changes follow [RFC-0022](RFC-0022-versioning-licensing-and-release-policy.md): adding
   a point or an optional member keeps `v` at 1; anything an old reader would misread is `v` 2.

## Testing Strategy

| Test | Input | Expected |
|---|---|---|
| `trace.golden.deterministic` | `sanguine-spec golden` twice | Byte-identical directories |
| `trace.golden.regeneration` | Regenerated set against the committed set; against a copy with one byte changed; against a copy with one file removed | No difference; a reported difference in the other two cases (SL-5) |
| `trace.gen.reproducible` | `gen --suite ntt --seed 01 --count 8` twice; then `--count 4` | Identical outputs; the shorter output is a prefix of the longer (TD-3) |
| `trace.schema.valid` | Every line of every golden file | Validates against `trace.v1.schema.json`; canonical form re-serialises to the same bytes |
| `harness.check.detects_flip` | `ntt.ndjson` with one hex digit of one `out.f_hat` changed | Exit 1; one mismatch naming `ntt.3329.forward`, its case, member `f_hat` and the byte offset |
| `harness.check.unbound_point` | A record with a catalogue point removed from the binding table of a test build | Exit 1; entry of kind `unbound` |
| `harness.check.malformed` | A file whose last line is cut in the middle | Exit 2 with the line number |
| `harness.check.coverage_zero` | Golden manifest with every `mlkem.sample_cbd` record removed, coverage `all` | Exit 1; `coverage.missing` equals `["mlkem.sample_cbd"]` |
| `harness.check.component_map` | A `slh.sign` record for `TOY-SLH-SHA2-16` with one expected byte changed inside the second FORS authentication path | Mismatch with `component` `fors[1].auth[j]` for the matching `j` |
| `harness.check.reproduce` | One golden and one generated `slh.sign` record with one expected digit changed; then the `reproduce` line of each report in a shell with both programs on the path | The same `point`, `case`, `member`, `offset` and `component`, and exit 1 |
| `harness.check.constants` | Golden manifest with one constant changed | Exit 1; `constants.differences` names it |
| `harness.check.report_deterministic` | The same inputs twice | Byte-identical reports |
| `harness.check.noncanonical` | An `ntt.3329.forward` record whose first coefficient is 3329; an `ntt.8380417.inverse` record with an operand of 1,023 bytes | Exit 2 with the line number in both cases; no mismatch entry; no trap (TP-2) |
| `harness.check.directory_input` | `vectors/golden/`, then `vectors/golden/manifest.json` | The same `points`, `suites` and `result` in both reports |
| `harness.check.signer_scripts` | `signer.ndjson` and the generated signer scripts, in mode `seal` and in mode `layer`. This is the replay behind `signer.no_reuse.scripted`, which RFC-0013 defines | Zero mismatches: every enrolment answer, reservation, path, counter, reason, `seek` result and `peek` value equals the model's; no stateful `(key, counter)` pair repeats |
| `harness.check.signer_known_degraded` | The golden script `enroll`, `exhaust`, `enroll` for one key; a copy whose last record expects `refused` | No mismatch, with `enrollment` `known` and no `peek` on the last record; one mismatch of kind `value` at member `enrollment` |
| `harness.check.signer_path` | A golden script in which the `request` after `lose` is changed to expect `path` `stateful` with `counter` 1 | One mismatch of kind `outcome` at that record |
| `harness.check.sign_positions` | Golden `shrincs.sign` records of one key: `counter` 0, `counter` equal to the leaf count, no `counter` | `Sealed.path` is `Stateful { 0 }`, `Stateless { Exhausted }`, `Stateless { Missing }`; signatures byte-equal; the draw log is empty for the first and one (`ShrincsOptRand`, 16) draw for the others |
| `harness.check.grind_cross` | Every golden `shrincs.wotsc.grind` record | `wotsc_grind` returns `counter`; `wotsc_map_digest` at `counter` returns `true` and `indexes` |
| `slhdsa.toy.differential` | Randomised `slhdsa` suite, both fixed seeds, which include the boundary cases 0 to 23 | Zero mismatches at every `slh.*` point |
| `trace.marrow.draws` | Every `marrow.draws` record | The draw log has the same purposes and lengths, its offsets are running sums, and `remaining()` is 0 |
| `wasm.parity.traces` | `vectors/golden/` at the tier of the plan and the generated `traces`, through `check.mjs` | Zero mismatches; per-point counts equal the record counts of the inputs; a point with zero records fails |
| `differential.fresh_seed_logged` | A passing differential run | The job summary contains every fresh seed |

## Open Questions

None.

## References

- `PRD.md`: section 3 FR1, FR6 and FR8; section 5 (milestones M1, M2, M5); section 6 (first risk).
- [00 — Overview](../spec/00-overview.md) (DEV-14, risk R-5),
  [03 — Data model](../spec/03-data-model.md#artefact-schemas),
  [04 — Error model](../spec/04-error-model.md#exit-codes-of-command-line-programs),
  [05 — Observability](../spec/05-observability.md#conformance-reports),
  [06 — Security](../spec/06-security.md#one-time-material),
  [07 — Testing strategy](../spec/07-testing-strategy.md).
- [RFC-0005](RFC-0005-marrow-entropy-service.md), [RFC-0007](RFC-0007-hash-and-xof-primitives.md),
  [RFC-0008](RFC-0008-ring-arithmetic-and-ntt.md), [RFC-0009](RFC-0009-ml-kem.md),
  [RFC-0010](RFC-0010-ml-dsa.md), [RFC-0011](RFC-0011-slh-dsa.md),
  [RFC-0012](RFC-0012-shrincs-baseline.md), [RFC-0013](RFC-0013-veinstate-and-safe-fallback.md),
  [RFC-0015](RFC-0015-lean-spec-architecture-and-proofs.md),
  [RFC-0017](RFC-0017-kat-harness-and-vector-provenance.md),
  [RFC-0018](RFC-0018-wasm-abi-and-build.md),
  [RFC-0021](RFC-0021-ci-gates-and-change-isolation.md),
  [RFC-0022](RFC-0022-versioning-licensing-and-release-policy.md).
- FIPS 203, FIPS 204, FIPS 205 (2024-08-13), by the algorithm numbers in the catalogue;
  FIPS 180-4; FIPS 202.
- BIP-363 draft 0.2.0, `SHRINCS/bips` commit `19e39029f73ff8a1b096ec67798d8d9675955406`.
- JSON Schema draft 2020-12; NDJSON (one JSON value per line).
