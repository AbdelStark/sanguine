# RFC-0014: shrincspl.us Profile Slot and Checker

- Status: Accepted
- Authors: AbdelStark
- Created: 2026-12-30
- Target milestone: v0.1-M5 SHRINCS and differential gate

## Summary

sanguine reserves a slot for SHRINCS-family profiles other than the baseline of
[RFC-0012](RFC-0012-shrincs-baseline.md) and puts one experimental occupant in it:
`ShrincsPlusRef`, identifier `0x04F1`, which pairs the unchanged stateful component with the
reference stateless parameter set of the shrincspl.us challenge contract at one pinned commit.
This RFC fixes the slot interface, the rules that keep an occupant from changing the baseline, the
admission checklist, the occupant's record and sizes (stateless signature 5,025 bytes), the
sources of its vectors, the convention for counting SHA-256 compressions, and the checker
`sanguine-harness golf`. The checker evaluates verification vectors for size, for agreement of
three implementations, and against the contract's verification-cost inequality. The inequality is
enforced for the baseline and reported without enforcement for the occupant's stateless path, for
the reason derived under [Checker](#checker).

## Motivation

- PRD section 2 asks for "a pluggable profile slot for verified compact parameter/construction
  sets from shrincspl.us". PRD section 5, M5 requires that SHRINCS signatures "verify under
  shrincspl.us checker constraints". PRD section 4 places a "signature-size/validity checker
  harness" in `assay`.
- PRD section 6 names the challenge as a moving target and prescribes the mitigation: lock the
  baseline behind a fixed profile type and isolate experimental variants as separate dispatch
  profiles in `spec/` and `clot`.
- The challenge accepts submissions as programs for a RISC-V machine, under a contract written in
  Lean. A submission is a construction, not a parameter set, and the set of accepted submissions
  changes. The only parameter-level artefact the contract pins is the SLH-DSA reference point from
  which its budgets are computed (deviation DEV-11,
  [spec 00](../spec/00-overview.md#reconciliation-with-the-prd)).
- The contract states its limits in SHA-256 compressions. Evaluating a signature against them
  needs a counting convention that can be checked against published figures.
- The engine of [RFC-0011](RFC-0011-slh-dsa.md) accepts `lg_w = 6`. Without a full-size profile
  that uses it, only a toy record exercises that path.

## Goals

- G1. A change to a slot occupant cannot change a byte of a baseline key, signature or vector.
- G2. One occupant runs end to end through the same facade functions, state service and engines as
  the baseline, with no occupant-specific engine code.
- G3. The checker report is a deterministic function of committed files.
- G4. The counting convention reproduces every compression count published by BIP-363 and the
  contract's key-generation budget.
- G5. Admission to the slot is a checklist whose items are tests or pinned artefacts.

## Non-Goals

- Admitting a construction-level submission (OQ-4).
- Running or verifying RV64IM programs; the contract's cycle, memory and program-size limits; its
  security statement, a certificate under it, or a rank in the challenge.
- Stability of the occupant. Experimental profiles are outside all tiers
  ([RFC-0022](RFC-0022-versioning-licensing-and-release-policy.md#stability-tiers)).
- Measuring the compressions the Blood engine executes. The count is a model (see Drawbacks).
- Bitcoin script or witness encodings (PRD section 2, out of scope).

## Proposed Design

### Contract pin

| Item | Value |
|---|---|
| Repository | `github.com/Layr-Labs/shrincs.golf`, commit `717265a6f14290c18a60cbd96e591e47cb477032` (2026-12-09), licence Apache-2.0 |
| `ShrincsGolf/Parameters.lean` | SHA-256 `38907d68f0dd57675f6bf740055b67f5890e314da0b06b140d24042d43d09481` |
| `RULES.md` | SHA-256 `f8dd0d211a24b7d78c054f8b78db6b48179e19155557ebf7a19c48be25cfe89c` |

No file of that repository is vendored. sanguine copies the constants below into
`pkg/sanguine/assay/harness/` and into `Sanguine/Shrincs/Cost.lean`, each with the commit in a
comment, and the report repeats them.

| Contract constant | Value | Use in sanguine |
|---|---|---|
| `VERIFICATION_COMPRESSIONS_PER_BYTE_NUMERATOR`, `..._DENOMINATOR` | 4,121 and 5,024 | Inequality GF-4. The contract describes them as "the reference's average verification compressions, used as a universal ceiling" and "the reference signature bytes" |
| `MAX_SIGNATURE_BYTES` | 2^14 | Size check GF-1 |
| `BUDGET_KEYGEN` | 395,263 | Anchor of the cost convention. The contract computes it for "SLH-DSA with `(h, d, k, a, w) = (40, 5, 9, 16, 64)`" |
| `BUDGET_SIGN` | 3,744,996 | Printed in the documentation next to the occupant's signing cost; not checked |
| `LIFETIME`, `SECURITY_BITS`, `FAILURE` | 2^40, 127, 2^-128 | Not evaluated: sanguine makes no security claim for the occupant |
| `VERIFICATION_CYCLES_PER_BYTE`, `ORACLE_QUERY_RISCV_CYCLES`, `CYCLE_LIMIT`, `MEMORY_BYTES`, `MAX_PROGRAM_BYTES`, `COMPRESSION_TAIL_PARAMETER` | 200, 130, 2^36, 2^24, 2^20, 16 | Not applicable: properties of RISC-V programs and of their run-time distribution |
| Types `SecretKey`, `Message`, `PublicKey` | 32, 32 and 16 bytes | The cost check uses 32-byte messages. Key formats differ from sanguine's (below) |

`RULES.md` states the verification rule as: "for every oracle H and every message, public key and
`S`-byte signature, the compression count `N_verify` of a direct `verify` run satisfies
`5,024 × N_verify ≤ 4,121 × S`. This includes work before rejection or failure and does not
require an honest key, signature or successful run." It adds that the allowance "is a worst-case
bound, not an average-case budget". Its security game is strong unforgeability, which BIP-363 does
not claim for SHRINCS ([RFC-0012](RFC-0012-shrincs-baseline.md#security-posture)).

### The slot

The slot is the set of facade profiles `Profile<A, R, S>` with a scheme marker `S` other than
`Shrincs` that implement `pulse.Encoding`, `clot.VeinProfile` and `clot.VerifyProfile`
([spec 02](../spec/02-public-api.md#signing-traits-and-results)). Its interface is one value: the
record `sanguine.shrincs.Params` returned by `VeinProfile.vein<P>()`. Key generation, signing,
verification, the state service and the fallback rules are those of the baseline, applied to that
record ([RFC-0013](RFC-0013-veinstate-and-safe-fallback.md) is generic over `VeinProfile`).

A record fits the slot when `sanguine.shrincs.Params.checked` accepts it, that is, when invariant
SH-4 of [RFC-0012](RFC-0012-shrincs-baseline.md#parameters-and-sizes) holds. SH-4 includes that
its `stateless` member has family `Sha2` and `n = 16`; that member is a record under rule SLH-1 of
[RFC-0011](RFC-0011-slh-dsa.md). Keys hold 16-byte seeds and roots and both components share
`pk_seed`, which fixes `n` and the hash family. A construction that needs another one-time scheme,
tree shape, hash function or encoding does not fit (OQ-4).

| Id | Isolation rule | Checked by |
|---|---|---|
| XP-1 separate type | Every occupant has its own scheme marker and an identifier code in `0x04F0` to `0x04FF`. `Profile<TypeO, RhNeg, ShrincsPlusRef>` and `Profile<TypeO, RhNeg, Shrincs>` are different types, so keys and signatures of one are not arguments of the other (PRD section 3, FR4) | `negative.verify_plusref_signature_under_baseline_key` |
| XP-2 data only | An occupant adds a marker, one `Params` constructor, trait implementations, vectors and documentation. It adds no function other than that constructor to `sanguine.shrincs`, none to `sanguine.slhdsa`, and no branch on profile identity in either. The same holds for the Lean package: the occupant is one more value of `Sanguine.Shrincs.Params` and no baseline definition refers to it | Review; `plusref.params` |
| XP-3 frozen baseline | No pull request that adds or changes an occupant changes `sanguine.shrincs.baseline()`, a file of the baseline vector set, or a golden record with profile `SHRINCS` (SH-3 of [RFC-0012](RFC-0012-shrincs-baseline.md#pin-and-authority)) | `shrincs.vectors`; the golden-set diff of [RFC-0021](RFC-0021-ci-gates-and-change-isolation.md) |
| XP-4 marked experimental | The identifier table, the documentation page, the playground and the benchmark catalogue mark the profile as experimental ([RFC-0003](RFC-0003-profile-dispatch.md), [RFC-0019](RFC-0019-benchmark-harness-and-schema.md), [RFC-0020](RFC-0020-site-docs-and-playground.md)). No NIST category is claimed | `plusref.marking` |
| XP-5 distinguishable paths | The stateless signature is longer than every stateful one (SH-4), so the first byte and the length identify the path as in the baseline | `plusref.sizes` |
| XP-6 shared counter | `KeyId` is the stateful root, which does not depend on the stateless record. Keys generated from one seed and structure under two SHRINCS-family profiles have the same WOTS+C one-time keys and the same `KeyId`, therefore one `VeinState` record: the second enrolment answers `Known` and both keys draw counters from that record | `signer.shared_counter` |
| XP-7 code never reused | A retired occupant's code is not assigned again (PD-3 of [RFC-0003](RFC-0003-profile-dispatch.md)) | Review of the identifier table |

XP-6 is a safety property, not a convenience. The stateful digest binds the stateless root, which
differs between the two profiles, so signing at one leaf under both would sign two digests with
one WOTS+C key. The shared record makes that impossible under a conforming layer.

### Admission checklist

A profile enters the slot through an RFC that amends the profile table of
[RFC-0003](RFC-0003-profile-dispatch.md) and shows each item.

| Id | Requirement | Evidence |
|---|---|---|
| AD-1 | A pinned source for the parameters: repository, commit and file hashes | Table in the admitting RFC |
| AD-2 | A `Params` value that fits the slot, obtained without engine changes (XP-2) | Constructor and test of its fields |
| AD-3 | An executable Lean model: `sanguine-spec` emits golden records for the profile | Records in `vectors/golden/` |
| AD-4 | Vectors from two implementations written independently of each other, equal byte for byte in keys, signatures of both paths and verdicts | Vector file in `vectors/shrincs/`; known-answer and differential jobs pass |
| AD-5 | A checker report in which GF-1 to GF-3 pass, with the GF-4 result stated: enforced, or reported with the derived distribution and the reason | `golf-report.json` |
| AD-6 | Marker, code and markings of XP-1 and XP-4. A documentation section ([RFC-0020](RFC-0020-site-docs-and-playground.md): `site/docs/shrincsplus.md`) that states, in this order: experimental, outside all stability tiers, may change or disappear in any release; what the profile is not; the pin; sizes and costs; the checker cells, with the reason when one is reported and not enforced; byte-level overlap with other profiles; whether AD-4 is met | Review; `plusref.marking` |
| AD-7 | The shared-counter test passes with the new profile paired with every existing vein profile (XP-6) | `signer.shared_counter` |

`ShrincsPlusRef` is admitted by this RFC. Its AD-4 evidence is described under
[Vector sources](#vector-sources).

### `ShrincsPlusRef`

```blood
namespace sanguine.shrincs

// baseline() with `stateless` replaced by the contract reference record of RFC-0011.
pub fn plus_ref() -> Params
```

`VeinProfile.vein` and `VerifyProfile.verifier` for
`Profile<TypeO, RhNeg, ShrincsPlusRef>` return `plus_ref()` and `.Shrincs { params: plus_ref() }`,
in the implementation form that compiled in [RFC-0003](RFC-0003-profile-dispatch.md). The body of
`plus_ref` is a struct update of `baseline()` (a form that type-checked for this record) whose
`stateless` member is the `.Some` value of
`sanguine.slhdsa.Params.checked(Sha2, 16, 5, 8, 16, 9, 6)`; `.None` there would be a defect of the
library and traps. `Encoding` for the profile reports code `0x04F1`, name `ShrincsPlusRef` and
sizes `{48, 82, 0, 548, 5025, 48}`, and uses the key checks of [RFC-0012](RFC-0012-shrincs-baseline.md#key-generation-and-import) with
this record. The Lean value is `Sanguine.Shrincs.plusRef`.

| Quantity | `SHRINCS` | `ShrincsPlusRef` | Source of the second column |
|---|---|---|---|
| `n`, hash family | 16, Sha2 | 16, Sha2 | Slot constraint |
| `h`, `d`, `h'` | 45, 5, 9 | 40, 5, 8 | Contract tuple `(h, d, k, a, w)` |
| `a`, `k` | 13, 10 | 16, 9 | Contract tuple |
| `lg_w` (`w`) | 4 (16) | 6 (64) | Contract tuple |
| `len1`, `len2`, `len` | 32, 3, 35 | 22, 2, 24 | `len1 = ceil(8n / lg_w)`; `len2` by FIPS 205 Algorithm 1; both derived by `sanguine.slhdsa.Params.checked` |
| Digest bytes `m` | 24 | 23 | 18 for FORS, 4 for the tree index, 1 for the leaf index |
| SLH-DSA signature | 5,776 | 5,024 | `16 * (1 + k * (a + 1) + h + d * len)`; equals the contract's denominator |
| Stateless SHRINCS signature | 5,777 | 5,025 | One indicator byte more |
| Stateful component, signatures 548 to 4,615 | same | same | Seven stateful fields equal `baseline()` |
| Public key, secret key, seed | 48, 82, 48 | 48, 82, 48 | BIP-363 key layout |

What the profile is not:

- Not a challenge submission and not accepted by the contract. At the pin the contract repository
  says of its own example: "The bundled `submission/` does not satisfy this contract and is not a
  verified baseline."
- Not byte-compatible with a challenge artefact. The contract's keys are 32 and 16 bytes and its
  messages 32 bytes; this profile uses the BIP-363 key layout, context binding, indicator byte and
  the stateful component.
- Not a security claim. The contract targets 127 bits at 2^40 signatures for submissions; sanguine
  has not evaluated this parameter set and claims no NIST category for it (XP-4).

Byte-level overlap with the baseline, which follows from an unchanged stateful component and
untagged keys:

| Bytes of a `ShrincsPlusRef` object imported under `SHRINCS` | Result |
|---|---|
| Secret key | `SecretKeyInconsistent`: the recomputed stateless root differs |
| Public key | Accepted: 48 bytes, and BIP-363 public keys carry no profile tag |
| Stateless signature with that public key | `verify` returns `false`: 5,025 is not the length the indicator byte requires |
| Stateful signature with that public key | `verify` returns `true`: the computation is identical |

The last row is a property of the construction. Applications that use both profiles carry the
profile code next to the key ([RFC-0018](RFC-0018-wasm-abi-and-build.md) does so on every call).

### Digit convention for `lg_w = 6`

FIPS 205 defines `base_2b` only when the input holds enough bits; 22 digits of 6 bits need 132
bits and a WOTS+ message is 128. The occupant uses the total function of rule SLH-3 in
[RFC-0011](RFC-0011-slh-dsa.md):

| Item | Convention |
|---|---|
| Message digits | `base_2b(M, 6, 22)`: bits taken most significant first; digit 22 is the last two bits of `M` followed by four zero bits, so it is one of 0, 16, 32, 48 |
| Checksum | FIPS 205 Algorithm 7: `csum` is the sum of `63 - digit` over the 22 digits, at most 1,386; shifted left by 4 and split into two 6-bit digits, most significant first |
| FORS indices | `base_2b(md, 16, 9)` over 18 bytes: exact, no extension |

The pinned BIP-363 reference extends exhausted input with zero bits in the same way, so the
overlaid reference of the next section agrees by construction.

RISK: the contract fixes a parameter tuple and a cost model, not a byte-level reference, so this
convention cannot be compared with a challenge artefact. Resolution: if a byte-level reference for
the tuple is published with another convention, the occupant gets its own digit function through
an amendment of this RFC, SLH-3 stays, and the occupant's bytes change as XP-4 allows.

### Vector sources

| Source | Implementation | Files |
|---|---|---|
| Lean model | `Sanguine.Shrincs` applied to `plusRef`; the stateless path is `Sanguine.SlhDsa` with the contract reference record ([RFC-0015](RFC-0015-lean-spec-architecture-and-proofs.md)) | Golden records with profile `ShrincsPlusRef` in `vectors/golden/shrincs-slow.ndjson` ([RFC-0016](RFC-0016-traces-and-differential-conformance.md#golden-set)) |
| Overlaid reference | The pinned `shrincs.py`, executed with four base constants replaced | `vectors/shrincs/plusref.ndjson` and the occupant's records in `vectors/shrincs/checker.ndjson` |

Generator rule GEN-5 of [RFC-0012](RFC-0012-shrincs-baseline.md#vectors), the constant overlay,
is applied to the occupant as follows, in `vectors/shrincs/generate.py`:

1. Read the vendored reference after its hash check. The file on disk is never modified.
2. Replace four assignments in the text held in memory, each of which must occur exactly once:
   `WOTS_TW_CHAIN_BITS` 4 to 6, `SPHX_XMSS_HEIGHT` 9 to 8, `SPHX_FORS_HEIGHT` 13 to 16,
   `SPHX_FORS_COUNT` 10 to 9.
3. Execute the result as a separate module and assert its derived constants before use:
   `WOTS_TW_CHAIN_COUNT` 24, `FORS_DIGEST_SIZE` 18, `SPHX_DIGEST_TREE_INDEX_SIZE` 4,
   `SPHX_DIGEST_LEAF_INDEX_SIZE` 1, `SPHX_SIGNATURE_SIZE` 5,024, `SHRINCS_SL_SIGNATURE_SIZE` 5,025.
   A failed replacement or assertion ends the run with exit code 2.

The reference computes every derived constant from its base constants, and its message-digest and
digit functions are written in terms of those constants, which is why four replacements suffice.

Vector files, in the container and manifest of
[RFC-0017](RFC-0017-kat-harness-and-vector-provenance.md#shrincs-vectors); both have tier
`nightly` because their generation signs statelessly:

| File | Records |
|---|---|
| `plusref.ndjson` | Profile `ShrincsPlusRef`. `shrincs.keygen`: unbalanced depths 1 and 3, balanced depth 5. `shrincs.sign`: first and last counter of each key; four stateless signatures (`opt_rand` absent and explicit; contexts of 0, 1 and 255 bytes; messages of 0, 32 and 1,000 bytes). `shrincs.verify`: each signature; each with one bit flipped in `R`, in the grind counter (stateful) and in the last byte; wrong message; wrong context; stateless signatures of 5,024 and 5,026 bytes; one baseline stateless signature of 5,777 bytes under the occupant's key |
| `checker.ndjson` | `shrincs.verify` records only, 32-byte messages, empty context. `SHRINCS`: stateful signatures at leaf depths 1, 2, 8, 9, 16, 17, 24, 25, 32, 33, 254 and 255 of one unbalanced depth-255 key; 16 stateless signatures. `ShrincsPlusRef`: stateful signatures at leaf depths 1, 2 and 3 of one unbalanced depth-3 key; 16 stateless signatures. Per profile two invalid controls: a stateless signature with its last byte changed and a stateful signature with its grind counter changed. 51 records |

The manifest's `expected` member has an entry for `ShrincsPlusRef` with a nonzero count, so a run
without occupant vectors cannot pass (rule KG-3 of RFC-0017).

The reference was written and exercised for one parameter set, so the overlay was a risk until it
ran. It is closed: with the overlay the reference and the Lean model give the same bytes for every
key, signature and verdict of `plusref.ndjson` and `checker.ndjson`, and `sanguine-spec kat` repeats
the comparison. So AD-4 is met for the bytes. No implementation outside this project signs with the
contract tuple in the BIP-363 format. If a later change makes the two differ, the component map of
[RFC-0016](RFC-0016-traces-and-differential-conformance.md#differential-report) names the place, and
FIPS 205 Algorithms 19 and 20 applied to the record decide, because they define the occupant.

### Cost convention

The unit is one call of the SHA-256 compression function. The convention is implemented once, in
`Sanguine/Shrincs/Cost.lean`, as functions that follow the verification steps of
[RFC-0012](RFC-0012-shrincs-baseline.md#verification) and of FIPS 205 Algorithm 20 and add up the
cost of each hash call from the lengths and digits the verifier computes.

| Id | Rule |
|---|---|
| CM-1 | The state after the 64-byte block `pk_seed ‖ zeros(48)` is computed once per key and is not counted |
| CM-2 | A tweakable-hash call (`F`, `H`, `T`, `PRF`, `H_grind`) that continues that state with `L` further bytes costs `ceil((L + 9) / 64)`. With the 22-byte address: 1 for `F`, `H` and `PRF`; `ceil((31 + 16 * j) / 64)` for `T` over `j` values. `H_grind` continues the state with 52 bytes and costs 1 |
| CM-3 | Any other SHA-256 call over `L` bytes costs `ceil((L + 9) / 64)` |
| CM-4 | A verification that returns `false` early costs what was computed up to that step; a length or index check that fails before any hash costs 0 |

With `B = 18 + len(ctx) + len(message)`, the length of the bound message, a verification that
runs to the end costs:

| Path | Count |
|---|---|
| Stateful, leaf depth `D` | `ceil((66 + B) / 64) + 2` for the digest, 1 for the grind check, `chain_count * (2^chain_bits - 1) - constant_sum` chain steps (240), `T` over the chain ends (9), `D` path nodes |
| Stateless | `ceil((57 + B) / 64) + 2` for the digest, `k * (a + 1)` plus `T` over `k` roots for FORS, and per hypertree layer the chain steps, `T` over `len` chain ends and `h'` path nodes |

Chain steps of one WOTS+ signature are `s + len2 * (w - 1) - digitsum(s)`, where `s` is the sum of
`w - 1 - digit` over the message digits and `digitsum` adds the base-`w` digits of `s`.

For a 32-byte message and an empty context (`B = 50`) this gives:

| Path | Fixed part | Chain steps per layer | Range |
|---|---|---|---|
| Stateful, both profiles | `254 + D` | constant | 255 to 509 |
| `SHRINCS` stateless | 4 + 143 + 5 × (10 + 9) = 242 | 45 to 510 | 467 to 2,792 |
| `ShrincsPlusRef` stateless | 4 + 156 + 5 × (7 + 8) = 235 | 126 to 1,449 | 865 to 7,480 |

Figures that anchor the convention; each is a test:

| Anchor | Published figure | Under the convention |
|---|---|---|
| BIP-363, section "Performance": verification ranges | 255 to 509 stateful, 467 to 2,792 stateless | The first two rows above |
| BIP-363, section "Performance": key-generation totals for eight structures | 309,054 to 547,649,022 ([RFC-0012](RFC-0012-shrincs-baseline.md#cost-and-accepted-depth)) | `292,351 + 522 * L - 1` for `L` leaves: 512 × 570 + 511 for the stateless root (570 = 35 × 15 chain steps, 35 `PRF` calls and 10 for `T`), 521 per WOTS+C public key (480 + 32 + 9), one per inner node |
| Contract `BUDGET_KEYGEN` | 395,263 | 256 × 1,543 + 255 for the top tree of the contract record (1,543 = 24 × 63 + 24 + 7) |
| Contract numerator | 4,121 | The expected count of plain SLH-DSA verification with the contract record, for independent uniform digits, is 4,120.82 |

The contract's signing budget is not an anchor: the convention's signing figure for the record is
about 3.7 million ([spec 08](../spec/08-performance-budget.md#cost-model-for-hash-based-schemes)),
consistent with 3,744,996 but not derived to the unit here.

### Checker

`sanguine-harness golf FILE [--report PATH]` reads a checker input and writes one report
([spec 02](../spec/02-public-api.md), harness command table). The input is produced by
`sanguine-spec cost --in vectors/shrincs/checker.ndjson`
([RFC-0015](RFC-0015-lean-spec-architecture-and-proofs.md)) and committed as
`vectors/shrincs/golf.ndjson`, so that the job that runs the checker needs no Lean toolchain. The
SHRINCS manifest records that file in a member `checker` (`path`, `records`, `bytes`, `sha256`),
apart from `files`, because it is not a trace file; `tools/vectors verify` hashes it like every
listed file (rule VP-1 of RFC-0017).

Input schema `sanguine.golf-input/v1`: UTF-8, one JSON object per line, members in the order of
the table, no insignificant whitespace, line feed endings.

| Member | Kind | Meaning |
|---|---|---|
| `schema` | string | `sanguine.golf-input/v1` |
| `index` | integer | Position of the source record among the `shrincs.verify` records of the `--in` file, from 0 |
| `case` | integer | `case` of the source record |
| `profile` | string | `SHRINCS` or `ShrincsPlusRef` |
| `pk`, `msg`, `ctx`, `sig` | lower-case hexadecimal | Inputs of the source record |
| `reference` | integer 0 or 1 | Verdict recorded in the vector file: 1 for `out.valid`, 0 for `expect` `false` |
| `model` | integer 0 or 1 | Verdict of the Lean model |
| `compressions` | integer, at most 4,294,967,295 | Count under the cost convention, CM-4 included. The limit keeps the products of GF-4 and of `margin` below `2^63` |

```json
{"schema":"sanguine.golf-input/v1","index":0,"case":0,"profile":"SHRINCS","pk":"<96 hex digits>","msg":"<64 hex digits>","ctx":"","sig":"<1096 hex digits>","reference":1,"model":1,"compressions":255}
```

The harness imports `pk`, `ctx` and `sig` through the `from_bytes` constructors under
`Assay.Audit` and calls `clot.verify`; the Blood verdict is 1 when all constructors succeed and
`verify` returns `true` (the predicate of SH-14 in RFC-0012). A record is on the stateless path
when `len(sig)` equals `signature_max` of its profile, otherwise on the stateful path. It is in
scope for the cost checks when the message has 32 bytes, the context is empty and `len(sig)` is a
valid length for the profile. A record whose length is not valid for its profile has path `none`.

| Id | Check | Applies to | On failure |
|---|---|---|---|
| GF-1 size | `len(sig) <= 16384`; when `reference` is 1, `len(sig)` equals `sanguine.shrincs.signature_len` for the first byte | Every record | Exit 1 |
| GF-2 verdicts | The Blood verdict, `reference` and `model` are equal | Every record | Exit 1; the entry lists the three verdicts |
| GF-3 count range | `compressions` is at most the upper end of the range that the [cost convention](#cost-convention) tabulates for the record's profile and path (255 to 509, 467 to 2,792, 865 to 7,480), and at least the lower end when `reference` is 1 | Records in scope | Exit 1 |
| GF-4 inequality | `5024 * compressions <= 4121 * len(sig)`, in `u64` arithmetic | Records in scope | Enforced cells: exit 1. Reported cell: counted as `exceeds_ceiling` |
| GF-5 coverage | Each of the four cells (two profiles, two paths) has at least one record in scope with `reference` 1 | The input as a whole | Exit 1; the missing cells are listed |

| Cell | Largest count | Allowance `floor(4121 * S / 5024)` | GF-4 |
|---|---|---|---|
| Stateful, both profiles, `S` from 548 to 4,615 | `254 + D` | 449 at `D = 1`, 3,785 at `D = 255` | Enforced |
| `SHRINCS` stateless, `S = 5,777` | 2,792 | 4,738 | Enforced |
| `ShrincsPlusRef` stateless, `S = 5,025` | 7,480 | 4,121 | Reported |

For the three enforced rows the inequality holds for every byte string of a valid length, by the
ranges of the cost convention, which bound the count for invalid signatures as well; the checker
confirms it on the vectors. The baseline therefore meets the contract's verification-compression
rule for 32-byte messages in the contract's own worst-case sense.

The last row cannot be enforced. The numerator is the reference set's average, and the contract
applies it to every run. Under the convention, and assuming independent uniform digits, an honest
`ShrincsPlusRef` stateless signature has an expected count of 4,157.73 (the zero-extended digit
adds about 37 to the 4,120.82 of the anchor table), and 40.2% of signatures are within the
allowance. A verifier for this parameter set meets the bound only by rejecting most valid
signatures, which the profile does not do. The report gives each signature's margin and the
count of signatures above the ceiling; it does not fail on them.

Report schema `sanguine.golf-report/v1`, one JSON document, deterministic for a given input and
free of timestamps and absolute paths (OB-4,
[spec 05](../spec/05-observability.md#conformance-reports)). It contains no secret (OB-1): every
input of verification is public.

| Member | Kind | Content |
|---|---|---|
| `schema` | string | `sanguine.golf-report/v1` |
| `contract` | object | `commit` (40 hexadecimal digits), `numerator`, `denominator`, `max_signature_bytes` |
| `input` | object | `file` (name without directory), `sha256`, `records` |
| `cells` | array of 4 | Per profile and path: `profile`, `path` (`stateful` or `stateless`), `enforced` (boolean), `records`, `in_scope`, `within`, `exceeds_ceiling`, `min_compressions`, `max_compressions`. The last two are over the records in scope with `reference` 1, and 0 without one |
| `vectors` | array | Per input line, in input order: `index`, `case`, `profile`, `path` (`stateful`, `stateless` or `none`), `signature_bytes`, `valid` (`blood`, `model`, `reference`, each 0 or 1), `in_scope` (boolean), `compressions`, `failed` (identifiers of failed checks; empty on success). For records in scope also `allowance`, `margin` and `inequality` (`within` or `exceeds_ceiling`) |
| `missing_cells` | array of strings | Present when GF-5 fails |
| `result` | string | `pass` or `fail` |

```json
{"index":0,"case":0,"profile":"SHRINCS","path":"stateful","signature_bytes":548,"valid":{"blood":1,"model":1,"reference":1},"in_scope":true,"compressions":255,"allowance":449,"margin":977188,"inequality":"within","failed":[]}
```

The JSON Schemas of both formats, with exactly these members and `additionalProperties: false` at
every level, are stored as `vectors/schema/golf-input.v1.schema.json` and
`vectors/schema/golf-report.v1.schema.json`, next to the trace schema of RFC-0016.
`margin` is `4121 * signature_bytes - 5024 * compressions`, negative above the ceiling. A failing
record is reproduced with `sanguine-harness golf FILE`, which is cheap enough to need no case
filter (OB-5).

Exit codes follow [spec 04](../spec/04-error-model.md#exit-codes-of-command-line-programs): 0 when
`result` is `pass`; 1 when a check of GF-1 to GF-5 failed; 2 for a usage error or an unreadable or
malformed input, in which case no report is written.

### Failure modes

| Failure | Detection | System response |
|---|---|---|
| Malformed checker input (unknown schema, missing or extra member, odd-length hexadecimal, unknown profile, empty file) | Parser | Exit 2; no report |
| Verdicts differ between Blood, Lean and the vector | GF-2 | Exit 1; the entry names the record and the three verdicts |
| Count outside the range of its cell | GF-3 | Exit 1; either the cost model or the vector is wrong, and the release is blocked until it is explained |
| Enforced inequality violated | GF-4 | Exit 1 |
| Occupant stateless signature above the ceiling | GF-4, reported cell | Counted in `exceeds_ceiling`; exit code unaffected |
| A cell has no record in scope | GF-5 | Exit 1 with `missing_cells` |
| Committed `golf.ndjson` differs from the output of `sanguine-spec cost` | `golf.input.regenerate` in the nightly workflow | Job fails; the file is regenerated in a pull request, never by the workflow |
| Overlay replacement or derived-constant assertion fails | Generator, GEN-5 | Exit 2; no vector written |
| Overlaid reference and Lean model disagree | Known-answer and differential jobs | Jobs fail; the decision rule under Vector sources |
| One seed used for keys of both profiles | Shared `KeyId` (XP-6) | Second enrolment answers `Known`; counters interleave; no leaf is used twice |
| Occupant object imported under the baseline profile | Constructors and `verify` | As in the overlap table |
| Contract pin moves | Pin-change pull request | Constants, cost anchors and the occupant's record updated together; see Migration / Rollout |

## Alternatives Considered

### An interface with no occupant

Considered because the challenge has no stable parameter-level entry and an empty slot carries no
risk of being mistaken for one. Rejected: an unused interface is untested. The admission
checklist, the `lg_w = 6` path at full size, the shared-counter rule and the reported cell of the
checker would have no instance, and PRD section 5, M5 expects the checker to run on something
other than the baseline.

### Admitting an accepted submission now

Considered because it is what the PRD's wording suggests. Rejected for 0.1: a submission is three
RISC-V programs with their own construction; none is described by a `Params` record, so each would
need engine code (against XP-2), a Lean model of its own and a second implementation that does not
exist. Open question OQ-4 keeps it for a successor RFC.

### One `Shrincs` marker with a run-time parameter choice

Considered because both profiles share every function and differ in one record. Rejected: PRD
section 6 requires the baseline behind a fixed profile type, sizes would stop being constants of
the type, and a key of one parameter set could be passed where the other is expected (FR4).

### Enforcing the inequality for the occupant

Two forms were considered: failing the checker on a signature above the ceiling, and making the
signer redraw `opt_rand` until the count is within it (about 2.5 attempts on average). Rejected:
the first fails on about 60% of honest signatures by design of the constant; the second changes
the signing algorithm and the draw schedule of [RFC-0005](RFC-0005-marrow-entropy-service.md),
multiplies a signing cost of millions of compressions, and still leaves the verifier accepting
signatures above the bound, which is what the contract's rule is about.

### Counting compressions in the Blood engine

Considered because it would measure the implementation instead of a model. Rejected: a counter
would have to be threaded through pure kernels or supplied by an effect, and engines have no
`needs` clause (LAY-2, PRD section 3, FR1). It would also change the code being measured.

## Drawbacks

- The occupant is not a challenge entry, and its name can suggest otherwise. The documentation
  statements and XP-4 are the only mitigation.
- For the occupant's stateless path the checker enforces sizes, verdicts and count ranges but not
  the contract's inequality, so "verify under shrincspl.us checker constraints" holds in full for
  the baseline only.
- The second implementation of the occupant is an overlay of a script written for another
  parameter set, checked by inspection until the first M5 issue runs it.
- Compression counts come from a model of an implementation with one cached block. Neither the
  Blood engine nor the Lean model is instrumented, so redundant hashing in Blood would go
  unnoticed by the checker (the benchmarks of RFC-0019 would show it as time).
- A stateful signature made under one profile verifies under the other for the same public-key
  bytes, and the occupant adds very slow vectors and benchmark cases to the nightly workflow.
- The contract can change at any commit; an experimental profile that follows it can invalidate
  keys and signatures of the previous release without a deprecation period.

## Migration / Rollout

1. Before `v0.1-M5` the slot exists as the reserved code range and the marker type of
   [RFC-0003](RFC-0003-profile-dispatch.md); no engine or vector work depends on it.
2. `v0.1-M5`, in this order: `Sanguine/Shrincs/Cost.lean` with the `spec.cost.*` tests;
   `plusRef` in the Lean model and its golden records; the overlay in `generate.py`, with the
   comparison described under Vector sources; `plus_ref()` and the trait
   implementations; `plusref.ndjson` and `checker.ndjson`; `sanguine-spec cost`, the committed
   `golf.ndjson` and `sanguine-harness golf`; the checker step of the `kat` job and the nightly
   regeneration step ([RFC-0021](RFC-0021-ci-gates-and-change-isolation.md)); the documentation
   text of AD-6 in `site/docs/shrincsplus.md`; the marking in the identifier table.
3. `v0.1-M6`: the playground label and the benchmark group, each with the page or catalogue it
   belongs to ([RFC-0020](RFC-0020-site-docs-and-playground.md),
   [RFC-0019](RFC-0019-benchmark-harness-and-schema.md)); `plusref.marking` gains those two
   inputs then.
4. Contract pin change: a pin-change pull request
   ([RFC-0022](RFC-0022-versioning-licensing-and-release-policy.md#pin-changes)) updates the pin
   table, the copied constants and the anchors. Code `0x04F1` keeps the meaning "the contract's
   reference parameter set at the pin": if the tuple changes, the record, the vectors and
   `golf.ndjson` change in the same pull request and the changelog states that earlier
   `ShrincsPlusRef` keys and signatures are no longer valid. The baseline is untouched (XP-3).
5. Retirement: deleting the marker's trait implementations, `plus_ref()`, the occupant's vectors,
   golden records, benchmark group and page, and amending the profile table. The code is not
   reused (XP-7). No baseline file changes.

## Testing Strategy

Test names extend [spec 07](../spec/07-testing-strategy.md#schemes). Tests that sign statelessly
carry the tag `slow`.

| Test | Input | Expected |
|---|---|---|
| `spec.cost.bip_keygen` | Cost model, baseline record, structures unbalanced 31 and 255, balanced 5, 8, 10, 12, 16, 20 | 309,054; 425,982; 309,054; 425,982; 826,878; 2,430,462; 34,502,142; 547,649,022 |
| `spec.cost.contract_keygen` | Cost model, root of the top tree of the contract reference record | 395,263 |
| `spec.cost.verify_extremes` | 32-byte message, empty context: stateful at `D` 1 and 255; stateless digit vectors giving the fewest and the most chain steps, for both records | 255 and 509; 467 and 2,792; 865 and 7,480 |
| `spec.cost.contract_mean` | Exact expectation over independent uniform digits for the contract record: 22 uniform digits; then with digit 22 in {0, 16, 32, 48} | 4,120.82, which rounds up to 4,121; 4,157.73, with 40.2% of the mass at or below 4,121 |
| `spec.cost.early_exit` | Stateful signature with an invalid grind counter; signature of invalid length | 5; 0 (CM-4) |
| `golf.inequality.arithmetic` | `(S, N)`: (548, 449), (548, 450), (5777, 4738), (5777, 4739), (5025, 4121), (5025, 4122) | `within`, `exceeds_ceiling`, `within`, `exceeds_ceiling`, `within`, `exceeds_ceiling` |
| `golf.committed_input` | `vectors/shrincs/golf.ndjson` | Exit 0; 51 records; four cells covered; enforced cells have `exceeds_ceiling` 0; stateful counts 255 to 509, baseline stateless 467 to 2,792, occupant stateless 865 to 7,480; the reported cell has `within + exceeds_ceiling` equal to its `in_scope` of 17 (16 valid signatures and one control) |
| `golf.sizes` | Same | Stateless lengths 5,777 and 5,025; stateful lengths 548, 564, 660, 677, 789, 806, 918, 935, 1,047, 1,063, 4,599 and 4,615 for the baseline |
| `golf.verdict_mismatch` | Committed input with `model` changed to 0 in one line | Exit 1; that entry has `failed` `["GF-2"]` |
| `golf.count_out_of_range` | Committed input with a baseline stateless count set to 2,793 | Exit 1; `failed` `["GF-3"]` |
| `golf.enforced_violation` | Committed input with the count of the stateful record of 548 bytes set to 450, which is inside the cell's range | Exit 1; `failed` `["GF-4"]` |
| `golf.coverage` | Committed input without the occupant's stateless lines | Exit 1; `missing_cells` names the cell |
| `golf.malformed_input` | Unknown schema; missing `sig`; an extra member; odd-length hexadecimal; unknown profile; empty file | Exit 2 in each case; no report |
| `golf.deterministic` | Two runs on the committed input | Byte-identical reports |
| `golf.input.regenerate` (nightly) | `sanguine-spec cost --in vectors/shrincs/checker.ndjson` | Output equals the committed file |
| `plusref.params` | `plus_ref()` and `baseline()` | `stateless` equals the `.Some` value of `sanguine.slhdsa.Params.checked(Sha2, 16, 5, 8, 16, 9, 6)`; `sanguine.shrincs.Params.checked` on the eight members of `plus_ref()` returns `.Some`; `signature_len` is 5,025 for indicator 255 and equal to the baseline's for every other indicator; SH-4 holds |
| `plusref.sizes` | Occupant signatures at leaf depth 1 and stateless | 548 and 5,025; `Encoding.sizes<P>()` is `{48, 82, 0, 548, 5025, 48}`; `Encoding.id<P>().code` is `0x04F1` |
| `plusref.digits` | WOTS+ digits of 16 bytes `0xFF` and of 16 zero bytes under the contract record | 21 digits of 63, then 48, then checksum digits 0 and 15; 22 digits of 0, then 21 and 42 |
| `plusref.overlay.constants` | Generator with the overlay | The six derived constants of GEN-5; each replacement matched once; the vendored file's hash unchanged |
| `plusref.vectors` (slow) | `plusref.ndjson`; golden records of the profile | Byte-equal keys and signatures on both paths in Blood, in Lean and from the overlaid reference |
| `plusref.cross_profile` | Occupant secret key, public key, stateless and stateful signature imported under `SHRINCS` | `SecretKeyInconsistent`; accepted; `false`; `true` |
| `plusref.marking` | In `tools/vectors.test.mjs`: the identifier table; from `v0.1-M6` also the benchmark catalogue and the profile choice of the playground | The profile is flagged experimental in each |
| `signer.shared_counter` | One `VeinState.Volatile`; the same 48-byte seed fed twice; `keygen_vein` with unbalanced depth 3 under `SHRINCS`, then under `ShrincsPlusRef`; five `seal_vein` calls alternating profiles | Equal `KeyId`; paths `Stateful` with counters 0, 1, 2, 3, then `Stateless { reason: Exhausted }`; every signature verifies under its own profile |
| `negative.verify_plusref_signature_under_baseline_key` | `clot.verify` with a `PublicKey` of the baseline profile and a `Signature` of the occupant | Compile error `type_mismatch`, as for the profile-mixing fixtures of [RFC-0003](RFC-0003-profile-dispatch.md#compile-time-guarantees) |

Differential and structural coverage: the occupant's golden records are replayed natively and in
Wasm with the baseline's ([RFC-0016](RFC-0016-traces-and-differential-conformance.md),
[RFC-0018](RFC-0018-wasm-abi-and-build.md)); `slhdsa.base_2b.zero_extension` and
`slhdsa.nonapproved.roundtrip` of [RFC-0011](RFC-0011-slh-dsa.md) cover the digit function and the
record below the SHRINCS wrapper.

## Open Questions

- OQ-4, whether a construction-level shrincspl.us entry (an accepted submission) is admitted to the
  slot. Owner: AbdelStark. Resolution: a successor RFC after v0.1.0, once the challenge's contract
  and leaderboard are stable. It has to decide how a construction that is not a `Params` record
  satisfies XP-2 and AD-4, and which second implementation exists for it.

## References

- `PRD.md` section 2 (profile slot; out of scope), section 3 (FR1, FR4), section 4 (`assay`),
  section 5 (M5), section 6 (moving target).
- shrincspl.us challenge contract, repository `Layr-Labs/shrincs.golf`, commit
  `717265a6f14290c18a60cbd96e591e47cb477032`: `ShrincsGolf/Parameters.lean`, `RULES.md`
  (verification rules 3 and 4; security game), `README.md`.
- BIP-363 draft 0.2.0, repository `SHRINCS/bips`, branch `shrincs-bip`, commit
  `19e39029f73ff8a1b096ec67798d8d9675955406`: sections "Performance", "Parameters", "Derived
  Constants", "SHRINCS Keys"; reference `bip-0363/impl/shrincs.py`.
- FIPS 205, Stateless Hash-Based Digital Signature Standard, 2024-08-13: Algorithms 1, 4, 7, 19
  and 20; section 11.2.1.
- [spec 00](../spec/00-overview.md#reconciliation-with-the-prd),
  [spec 02](../spec/02-public-api.md), [spec 03](../spec/03-data-model.md#artefact-schemas),
  [spec 04](../spec/04-error-model.md#exit-codes-of-command-line-programs),
  [spec 05](../spec/05-observability.md#conformance-reports),
  [spec 08](../spec/08-performance-budget.md#cost-model-for-hash-based-schemes),
  [spec 09](../spec/09-release-and-versioning.md).
- [RFC-0003](RFC-0003-profile-dispatch.md), [RFC-0005](RFC-0005-marrow-entropy-service.md),
  [RFC-0011](RFC-0011-slh-dsa.md), [RFC-0012](RFC-0012-shrincs-baseline.md),
  [RFC-0013](RFC-0013-veinstate-and-safe-fallback.md),
  [RFC-0015](RFC-0015-lean-spec-architecture-and-proofs.md),
  [RFC-0016](RFC-0016-traces-and-differential-conformance.md),
  [RFC-0017](RFC-0017-kat-harness-and-vector-provenance.md), [RFC-0018](RFC-0018-wasm-abi-and-build.md),
  [RFC-0019](RFC-0019-benchmark-harness-and-schema.md), [RFC-0020](RFC-0020-site-docs-and-playground.md),
  [RFC-0021](RFC-0021-ci-gates-and-change-isolation.md),
  [RFC-0022](RFC-0022-versioning-licensing-and-release-policy.md).
