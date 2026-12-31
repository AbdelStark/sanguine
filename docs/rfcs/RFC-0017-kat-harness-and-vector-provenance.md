# RFC-0017: KAT Harness and Vector Provenance

- Status: Accepted
- Authors: AbdelStark
- Created: 2026-12-30
- Target milestone: v0.1-M2 Hash and lattice core

## Summary

This RFC defines how sanguine runs known-answer tests and where the vectors come from. NIST ACVP
vector files are fetched at a pinned commit and verified against a committed lock file; SHRINCS
vectors are generated from the pinned BIP-363 reference script and committed with a manifest. The
harness maps each vector field to a scripted entropy draw of `Marrow.KatReplay` or to a typed
input, runs the unmodified library, and writes a `sanguine.kat-report/v1` document. The gate
requires zero failures and requires the number of cases skipped by scope to equal the number
recorded in the lock file, so that no case can be skipped silently. The same vectors are run
against the Lean oracle and, where the module has the export, against `sanguine.wasm`.

## Motivation

PRD section 5, milestone M4 requires a 100 percent pass rate on official vectors for ML-KEM,
ML-DSA and all twelve SLH-DSA sets "via MarrowKatReplay with zero library edits". PRD section 2
lists a verification harness for FIPS 203, 204 and 205 vectors and for SHRINCS reference vectors.
PRD section 2 also defers pre-hash modes, which the official signature vector files contain, so
"100 percent" needs a precise denominator (deviation DEV-7 in
[00 — Overview](../spec/00-overview.md)).

Scenarios:

1. A contributor changes the order of two draws in SLH-DSA key generation. Under live entropy
   nothing looks wrong. Under replay the script's purposes no longer match and every key
   generation case fails with `marrow.Error.Mismatch`.
2. A parser change makes the harness ignore a group it does not recognise. Without a count gate
   the job stays green with fewer cases. With it, the in-scope count no longer equals the lock
   file and the job fails.
3. A vector file changes upstream, or a cache is corrupted. The SHA-256 check fails before any
   test runs.
4. The BIP-363 authors publish official vectors. The project must be able to replace its
   generated vectors without changing the harness.

## Goals

- Every vector file a runner reads is identified by source commit, path, size and SHA-256.
- No ACVP file is stored in the repository.
- Known-answer cases run through the public API of the unmodified library; randomness enters only
  through `Marrow.KatReplay` or, for the standards' internal interfaces, the `derand` functions.
- Every test case in every in-scope file is classified as in scope or skipped with a reason;
  nothing is unclassified, and an unknown shape is a failure.
- Three implementations (Blood native, `sanguine.wasm`, Lean) produce reports in one schema, each
  with counts equal to the lock file for the directories it runs.
- Reports are deterministic and contain no vector bytes (OB-1, OB-4).

## Non-Goals

- Trace replay and differential fuzzing ([RFC-0016](RFC-0016-traces-and-differential-conformance.md)).
- ACVP protocol interaction, validation by a laboratory, or any certification claim.
- Pre-hash signature modes, externally computed `mu`, and bit-oriented or very large hash inputs.
- The seed-format key revisions (`-tr1` directories); see [Open Questions](#open-questions).
- The generator rules and the list of SHRINCS vector cases, owned by
  [RFC-0012](RFC-0012-shrincs-baseline.md#vectors) and, for the experimental profile, by
  [RFC-0014](RFC-0014-shrincsplus-profile-slot-and-checker.md#vector-sources).
- The cost checker `sanguine-harness golf`, owned by
  [RFC-0014](RFC-0014-shrincsplus-profile-slot-and-checker.md#checker). This RFC records only
  the provenance of its input file.

## Proposed Design

### Sources

| Source | Pin | Storage | Integrity |
|---|---|---|---|
| NIST ACVP vectors | `usnistgov/ACVP-Server` tag `v1.1.0.44`, commit `c719d09ba78c58c8a2083f0967c23fafb2e088bc`, directory `gen-val/json-files/` | Fetched into `vectors/cache/` (ignored by git) | `vectors/acvp.lock.json` |
| SHRINCS reference | `SHRINCS/bips` branch `shrincs-bip`, commit `19e39029f73ff8a1b096ec67798d8d9675955406`, file `bip-0363/impl/shrincs.py`, SHA-256 `cd481acc116bab3ada824498389e76735ca4a8f0beccfa7ee0fb8ab22228778a` | Vendored unmodified as `vectors/shrincs/reference/shrincs.py` | `vectors/shrincs/manifest.json` |
| SHRINCS baseline vectors | Generated from that script, unmodified, by `vectors/shrincs/generate.py` under rules GEN-1 to GEN-4 of [RFC-0012](RFC-0012-shrincs-baseline.md#vectors) | Committed as `vectors/shrincs/baseline.ndjson` and `baseline-slow.ndjson` | Same manifest |
| Vectors of the slot occupant `ShrincsPlusRef`, first source | The same script, executed by the generator under an overlay that replaces four constants and changes no byte of the vendored file (rule GEN-5 of [RFC-0012](RFC-0012-shrincs-baseline.md#vectors), with the values of [RFC-0014](RFC-0014-shrincsplus-profile-slot-and-checker.md#vector-sources)) | Committed as `vectors/shrincs/plusref.ndjson`, and as the occupant's records in `vectors/shrincs/checker.ndjson` | Same manifest |
| Vectors of the slot occupant, second source | The Lean model `Sanguine.Shrincs` applied to `plusRef` ([RFC-0015](RFC-0015-lean-spec-architecture-and-proofs.md)) | Golden records with profile `ShrincsPlusRef` in `vectors/golden/shrincs-slow.ndjson` | Golden manifest ([RFC-0016](RFC-0016-traces-and-differential-conformance.md#golden-set)) |
| Checker input | `sanguine-spec cost --in vectors/shrincs/checker.ndjson` | Committed as `vectors/shrincs/golf.ndjson` | Member `checker` of the SHRINCS manifest; regenerated and compared nightly (`golf.input.regenerate` of RFC-0014) |

The slot occupant has two sources that share no code: the BIP's reference under the overlay, and
the Lean model. Blood must reproduce both (`plusref.vectors` of RFC-0014). The baseline has the
same pair, the unmodified reference and the Lean model, and the model is itself run against the
reference vectors (rule OV-2 of RFC-0015).

In-scope ACVP directories (16): `ML-KEM-keyGen-FIPS203`, `ML-KEM-encapDecap-FIPS203`,
`ML-DSA-keyGen-FIPS204`, `ML-DSA-sigGen-FIPS204`, `ML-DSA-sigVer-FIPS204`,
`SLH-DSA-keyGen-FIPS205`, `SLH-DSA-sigGen-FIPS205`, `SLH-DSA-sigVer-FIPS205`, `SHA2-256-1.0`,
`SHA2-512-1.0`, `SHA3-256-2.0`, `SHA3-512-2.0`, `SHAKE-128-1.0`, `SHAKE-256-1.0`,
`HMAC-SHA2-256-1.0`, `HMAC-SHA2-512-1.0`. From each directory exactly two files are used:
`prompt.json` (inputs) and `expectedResults.json` (answers), joined by `tgId` and `tcId`. The
other files in a directory (`internalProjection.json`, `registration.json`, `validation.json`) are
not fetched; the first is useful to a person debugging a failure and is tens of megabytes for the
signature directories.

| Rule | Statement |
|---|---|
| VP-1 | A runner reads a vector file only from `vectors/cache/` or `vectors/shrincs/`, and only after `tools/vectors verify` has matched its size and SHA-256 in the same job |
| VP-2 | No ACVP file, in whole or in part, is committed. Test fixtures in ACVP shape are synthetic, with expected values produced by the Lean oracle |
| VP-3 | Every URL in the lock file begins with `https://raw.githubusercontent.com/usnistgov/ACVP-Server/<commit>/` where `<commit>` equals the lock file's `source.commit` |
| VP-4 | `source`, `files`, `generator` and `expected` of the lock file and of the SHRINCS manifest change only in a dedicated pin pull request ([RFC-0022](RFC-0022-versioning-licensing-and-release-policy.md)). Two exceptions: the pull request that creates an entry may leave `expected` out for a later one to fill, and `pull_request` may change in any pull request that records the measured times |

### Vector manifests

All manifests share the schema identifier `sanguine.vectors/v1` and a `kind` member. This RFC owns
the envelope and the kinds `acvp` and `shrincs`; RFC-0016 defines `golden` and `fuzz`.

Lock file `vectors/acvp.lock.json`:

| Member | Type | Meaning |
|---|---|---|
| `schema`, `kind` | strings | `sanguine.vectors/v1`, `acvp` |
| `source` | object | `repository`, `tag`, `commit`, `root` |
| `sets` | array | One entry per directory |
| `sets[].name` | string | Directory name |
| `sets[].algorithm`, `.mode`, `.revision` | strings | Must equal the top-level members of both files (`mode` only where the files have one) |
| `sets[].files` | array of two | `role` (`prompt` or `expected`), `path` under the cache, `url`, `bytes`, `sha256` |
| `sets[].expected` | array | Per parameter set: `parameter_set`, `in_scope`, and `skipped` with the four reason counts |
| `sets[].pull_request` | array of strings | Parameter sets that pull requests run; the nightly workflow runs all |

Example entry. Sizes and hashes are those of the pinned files; the counts are what the
classification below yields for this directory.

```json
{
  "name": "ML-KEM-keyGen-FIPS203",
  "algorithm": "ML-KEM", "mode": "keyGen", "revision": "FIPS203",
  "files": [
    {"role": "prompt", "path": "ML-KEM-keyGen-FIPS203/prompt.json",
     "url": "https://raw.githubusercontent.com/usnistgov/ACVP-Server/c719d09ba78c58c8a2083f0967c23fafb2e088bc/gen-val/json-files/ML-KEM-keyGen-FIPS203/prompt.json",
     "bytes": 16066, "sha256": "41fba17a98bd1f1964b0aadc5ea0c719a25c2a147a953a8671e55a5008363fec"},
    {"role": "expected", "path": "ML-KEM-keyGen-FIPS203/expectedResults.json",
     "url": "https://raw.githubusercontent.com/usnistgov/ACVP-Server/c719d09ba78c58c8a2083f0967c23fafb2e088bc/gen-val/json-files/ML-KEM-keyGen-FIPS203/expectedResults.json",
     "bytes": 544032, "sha256": "f88e02c023e01202529f4701fcfd81426ba6a074c0d2a64df044fbadf01e170f"}
  ],
  "expected": [
    {"parameter_set": "ML-KEM-512", "in_scope": 25, "skipped": {"prehash": 0, "external_mu": 0, "large_data": 0, "bit_length": 0}},
    {"parameter_set": "ML-KEM-768", "in_scope": 25, "skipped": {"prehash": 0, "external_mu": 0, "large_data": 0, "bit_length": 0}},
    {"parameter_set": "ML-KEM-1024", "in_scope": 25, "skipped": {"prehash": 0, "external_mu": 0, "large_data": 0, "bit_length": 0}}
  ],
  "pull_request": ["ML-KEM-512", "ML-KEM-768", "ML-KEM-1024"]
}
```

For hash directories the single parameter set is named after the function, for example
`SHA2-256`. This RFC records no other counts: they are data in the lock file, written by
`tools/vectors lock` and reviewed in the pin pull request.

### Fetching and verifying

`tools/vectors` is a Node 24 script that uses only the Node standard library.

| Command | Behaviour |
|---|---|
| `tools/vectors fetch [--subset pr\|full] [--base URL]` | For each locked file of the subset: if the cache holds a file of the recorded size and SHA-256, keep it. Otherwise download to `<path>.part`, check size and hash, and rename into place. No file is ever visible in the cache under its final name before it has been verified. `--base` downloads the same paths from another origin (a mirror, or the local server of the tests); sizes and hashes still come from the lock file |
| `tools/vectors verify [--subset pr\|full]` | Offline. Re-hashes every cache file of the subset, the vendored reference script, the generator, every file listed in the `shrincs` and `golden` manifests, and the checker input named by the `checker` member of the SHRINCS manifest |
| `tools/vectors lock --tag TAG [--base URL]` | Maintainer command for a pin change: resolves the tag to a commit with `git ls-remote`, downloads the files, writes sizes and hashes, and fills `expected` from `sanguine-spec kat --classify`, which it takes from `PATH`. The directories and their `pull_request` come from the present lock file. The file is written without `expected` before the classifier runs, so a failure leaves no count of the earlier pin |
| `tools/vectors lock --shrincs` | Maintainer command after the SHRINCS vectors or the checker input were regenerated: recomputes `generator`, `files`, `expected` and `checker` of the SHRINCS manifest from the files on disk. It does not touch `source`. A file that the manifest lists and that is absent is an error; one that does not exist yet is left out |

A download is tried three times. Exit codes: 0 success; 1 integrity or network failure, or a
failed classifier; 2 usage error or unreadable manifest.
CI caches `vectors/cache/` under a key derived from the SHA-256 of the lock file and always runs
`verify` after restoring it. The 32 files total about 91 MB at the pinned tag.

### Scope classification

Each test case is classified by the first matching rule. The classification is implemented
twice, in the Blood harness and in the Lean oracle, and both must reproduce the lock file.

| Rule | Condition | Class |
|---|---|---|
| KS-1 | The file's `algorithm`, `mode` or `revision` differs from the lock entry, or a group or test lacks a member the mapping needs | Failure of every affected case (`missing_field`) |
| KS-2 | A group's `testType`, `function`, `signatureInterface`, `preHash` or `mctVersion` has a value not listed in this RFC | Failure of every case in the group (`unknown_group`) |
| KS-3 | Signature directories: group `preHash` is `preHash` | Skipped, reason `prehash` |
| KS-4 | ML-DSA signature directories: group `externalMu` is `true` | Skipped, reason `external_mu` |
| KS-5 | Hash directories: group `testType` is `LDT` | Skipped, reason `large_data` |
| KS-6 | Hash directories: a message length, output length, key length or MAC length in bits is not a multiple of 8 | Skipped, reason `bit_length` |
| KS-7 | Otherwise | In scope |

A group whose parameter set the lock entry does not name is run as well, and `counts_match` is then
`false`.

Known values: `testType` in `AFT`, `VAL`, `MCT`, `VOT`, `LDT`; `function` in `encapsulation`,
`decapsulation`, `encapsulationKeyCheck`, `decapsulationKeyCheck`; `signatureInterface` in
`external`, `internal`; `preHash` in `pure`, `preHash`; `mctVersion` in `alternate`, `standard`. A
listed value that the mapping of the directory does not have, for example `VAL` in a hash directory
or `standard` for SHA2-256, falls under KS-2 as well.

KS-6 is the fourth skip class of deviation DEV-7 ([00 — Overview](../spec/00-overview.md)). The SHA-3 and SHAKE files
contain messages and outputs whose bit length is not a multiple of 8, and the hash interface of
[RFC-0007](RFC-0007-hash-and-xof-primitives.md) takes bytes. Counting these cases, not ignoring
them, keeps the denominator honest. Variable-output (`VOT`) cases are in scope when byte-aligned.

Rule KS-8: skipping is decided from group and test metadata only, before any cryptographic
operation, and a skipped case is never executed.

### Field mapping

Hexadecimal values are decoded to bytes. The parameter set comes from the group's `parameterSet`
and selects the profile type. "Draws" are fed to `Marrow.ReplayControl.feed` in the order shown.

ML-KEM (FIPS 203):

| Directory, group | Test members | Call | Draws | Compared |
|---|---|---|---|---|
| keyGen | `d`, `z` | `marrow.keygen<P>` | (`MlKemD`, `d`), (`MlKemZ`, `z`) | `ek`, `dk` |
| encapDecap, `encapsulation` | `ek`, `m` | `PublicKey.from_bytes<P>`, `pulse.transfuse` | (`MlKemM`, `m`) | `c`, `k` |
| encapDecap, `decapsulation` | `dk`, `c` | `SecretKey.from_bytes<P>`, `Ciphertext.from_bytes<P>`, `pulse.absorb` | none | `k` |
| encapDecap, `encapsulationKeyCheck` | `ek` | `PublicKey.from_bytes<P>` | none | `testPassed` equals "accepted" |
| encapDecap, `decapsulationKeyCheck` | `dk` | `SecretKey.from_bytes<P>` | none | `testPassed` equals "accepted" |

ML-DSA (FIPS 204) and SLH-DSA (FIPS 205). `R` stands for the randomness member: `rnd` with
purpose `MlDsaRnd` for ML-DSA, `additionalRandomness` with purpose `SlhAddRnd` for SLH-DSA.

| Directory, group | Test members | Call | Draws | Compared |
|---|---|---|---|---|
| ML-DSA keyGen | `seed` | `marrow.keygen<P>` | (`MlDsaXi`, `seed`) | `pk`, `sk` |
| SLH-DSA keyGen | `skSeed`, `skPrf`, `pkSeed` | `marrow.keygen<P>` | (`SlhSkSeed`, `skSeed`), (`SlhSkPrf`, `skPrf`), (`SlhPkSeed`, `pkSeed`) | `sk`, `pk` |
| sigGen, external, pure, `deterministic` false | `sk`, `message`, `context`, `R` | `SecretKey.from_bytes<P>`, `Context.from_bytes`, `clot.seal` | (purpose, `R`) | `signature` |
| sigGen, external, pure, `deterministic` true | `sk`, `message`, `context` | `clot.seal_deterministic` | none; the function has no `needs` clause | `signature` |
| sigGen, internal | `sk`, `message`, `R` when not deterministic | `mldsa.derand` or `slhdsa.derand` signing function with the message passed unchanged; deterministic means 32 zero bytes for ML-DSA and no additional randomness for SLH-DSA | none | `signature` |
| sigVer, external, pure | `pk`, `message`, `context`, `signature` | `PublicKey.from_bytes<P>`, `Context.from_bytes`, `Signature.from_bytes<P>`, `clot.verify` | none | `testPassed` |
| sigVer, internal | `pk`, `message`, `signature` | `mldsa.derand` or `slhdsa.derand` verification function | none | `testPassed` |

Hash functions and HMAC:

| Directory | Group | Test members | Call | Compared |
|---|---|---|---|---|
| `SHA2-*`, `SHA3-*` | `AFT` | `msg`, `len` | One-shot and incremental digest of the first `len / 8` bytes of `msg` | `md` |
| `SHAKE-*` | `AFT`, `VOT` | `msg`, `len`, `outLen` | Absorb the first `len / 8` bytes; squeeze `outLen / 8` bytes | `md` |
| all six | `MCT` | `msg`, `len`; group `mctVersion`, and for SHAKE `minOutLen`, `maxOutLen` | The procedure below | Every `md` (and `outLen`) of `resultsArray` |
| `HMAC-SHA2-*` | `AFT` | `key`, `msg`; group `keyLen`, `msgLen`, `macLen` | HMAC of [RFC-0007](RFC-0007-hash-and-xof-primitives.md) | `mac` against the first `macLen / 8` bytes |

A zero-length message is encoded in the files as one zero byte with `len` 0, which is why the
length member, not the hexadecimal string, defines the message.

Monte Carlo procedures (100 outer rounds of 1,000 inner steps; one result per outer round):

| `mctVersion` | Functions | Procedure |
|---|---|---|
| `alternate` | SHA2-256, SHA2-512 | Let `L` be the seed length in bytes. Start with `A = B = C = seed`. Inner step: `M = A ‖ B ‖ C`, cut to `L` bytes or padded with zero bytes to `L`; `D = H(M)`; then `A, B, C = B, C, D`. Report the last `D`; the next round starts with `A = B = C = D` |
| `standard` | SHA3-256, SHA3-512 | Start with `D = seed`. Inner step: `D = H(D)`. Report `D`; the next round continues from it |
| `standard` | SHAKE-128, SHAKE-256 | Let `lo = ceil(minOutLen / 8)`, `hi = floor(maxOutLen / 8)`, `len = hi`, `D = seed`. Inner step: `M` is the first 16 bytes of `D`, padded with zero bytes if `D` is shorter; `D = XOF(M)` of `len` bytes; then `len = lo + (v mod (hi − lo + 1))` with `v` the last two bytes of `D` as a big-endian integer. Report `D` and `8 · |D|` after the last inner step of a round; `D` and `len` carry into the next round |

The ACVP specifications for SHA-2, SHA-3 and SHAKE are the normative description. The three
procedures as written here, and the HMAC truncation rule, reproduced every expected value of the
eight pinned hash and HMAC files when run with an independent standard-library implementation
while this RFC was written.

### Replay rules

| Rule | Statement |
|---|---|
| KAT-1 | Each case runs in its own `provide { Marrow.KatReplay, Assay.Audit }` block; SHRINCS key generation and signing add `VeinState.Volatile`. No state survives a case |
| KAT-2 | The script holds exactly the draws of the mapping table. After the call `ReplayControl.remaining()` must be 0; leftover bytes fail the case (`leftover_draws`) |
| KAT-3 | A `marrow.Error` fails the case (`marrow`), with the draw log's purposes, lengths and offsets in the report and no bytes. The log has only the draws that succeeded (KR-5 of [RFC-0005](RFC-0005-marrow-entropy-service.md)), so `refused_draw` states the draw that failed |
| KAT-4 | In generation cases any `Rejected` or `Fault` fails the case. In verification and key-check cases a `Rejected` raised while importing an input is the verdict "not accepted" and is compared with `testPassed`. In the key-check groups the reason must be the one that the group tests, `EncapsKeyModulus` or `DecapsKeyHash`; another reason fails the case (`rejected`) |
| KAT-5 | Internal-interface groups call the `derand` functions, which are public Tier B. No function is added to the library for testing |
| KAT-6 | Each hash `AFT` and `VOT` case runs twice: one-shot, and through the incremental interface with the message fed in chunks of 1, 7, 64 and 137 bytes in rotation. Both results must match |
| KAT-7 | Comparison is over decoded bytes. The first differing offset, and for signatures the component from the map in [RFC-0016](RFC-0016-traces-and-differential-conformance.md#differential-report), are recorded |

### SHRINCS vectors

BIP-363 states that comprehensive vectors are still to be published. Until then the project
generates its own from the reference the BIP declares normative. The generator rules GEN-1 to
GEN-5 and the baseline cases belong to [RFC-0012](RFC-0012-shrincs-baseline.md#vectors); the
overlay values of GEN-5, the occupant's cases and the checker set belong to
[RFC-0014](RFC-0014-shrincsplus-profile-slot-and-checker.md#vector-sources). This RFC fixes the
container, the manifest and the replay.

| File | Tier | Written by | Content |
|---|---|---|---|
| `vectors/shrincs/reference/shrincs.py` | | Vendored | The pinned script, unmodified |
| `vectors/shrincs/generate.py` | | Project | The generator: Python 3.11 or later, standard library only, run as `python3 -I` |
| `vectors/shrincs/baseline.ndjson` | `pr` | Generator | Profile `SHRINCS` |
| `vectors/shrincs/baseline-slow.ndjson` | `nightly` | Generator | Profile `SHRINCS`, the slow cases |
| `vectors/shrincs/plusref.ndjson` | `nightly` | Generator with the overlay of GEN-5 | Profile `ShrincsPlusRef` |
| `vectors/shrincs/checker.ndjson` | `nightly` | Generator, without and with the overlay | `shrincs.verify` records of both profiles, the set the cost checker evaluates |
| `vectors/shrincs/golf.ndjson` | | `sanguine-spec cost --in vectors/shrincs/checker.ndjson` | Checker input, schema `sanguine.golf-input/v1`; not a trace file |
| `vectors/shrincs/manifest.json` | | `tools/vectors lock --shrincs`; `source` by hand in the pin pull request | Below |

The four trace files are NDJSON files of `sanguine.trace/v1` records in canonical form, with
`suite` `shrincs` and the points `shrincs.keygen`, `shrincs.sign` and `shrincs.verify`
([RFC-0016](RFC-0016-traces-and-differential-conformance.md#trace-point-catalogue)). The
reference's deterministic variant (`opt_rand = None`) is written with `opt_rand` absent, and a
call without a counter with `counter` absent.

Every `path` in this manifest is relative to the root of the repository.

| Manifest member | Content |
|---|---|
| `schema`, `kind` | `sanguine.vectors/v1`, `shrincs` |
| `source` | `repository`, `branch`, `commit`, `version` (`0.2.0`), and `reference` with `path` and `sha256` |
| `generator` | `path`, `sha256` |
| `files` | Per trace file: `path`, `tier` (`pr` or `nightly`), `records`, `bytes`, `sha256` |
| `expected` | Per profile: `parameter_set` (`SHRINCS` or `ShrincsPlusRef`), `in_scope` (records in all files), `pull_request` (records in the files of tier `pr`). No SHRINCS record is skipped by scope |
| `checker` | The checker input, kept apart from `files` because it is not a trace file: `path` (`vectors/shrincs/golf.ndjson`), `records`, `bytes`, `sha256` |

Replay uses the bindings of RFC-0016 for key generation and signing:

- `shrincs.keygen`: `marrow.keygen_vein` with the seed scripted as `ShrincsSeed`. A record with
  `expect` `StructureDepth` must be refused by the `Structure` constructor with that variant.
  No record expects `StructureShape`, which only secret-key import raises.
- `shrincs.sign`: `clot.seal_vein` on the imported key. For a record with a `counter` the
  harness enrols the key in a fresh `VeinState.Volatile` and positions it with `seek`, which
  [RFC-0013](RFC-0013-veinstate-and-safe-fallback.md#enrolment) permits to the harness alone. A
  counter at or above the capacity, and a record without a counter, give the stateless path,
  where `ShrincsOptRand` is scripted from `opt_rand`, or from `pk_seed` when it is absent. No
  raw-counter signing function exists (rule OT-1).
- `shrincs.verify`: the facade, that is `PublicKey.from_bytes`, `Context.from_bytes`,
  `Signature.from_bytes` and `clot.verify`, where a `Rejected` from a constructor is the verdict
  "not accepted" (KAT-4). This is the predicate of invariant SH-14 of RFC-0012. Trace replay
  binds the same point to `derand.verify`; the two agree by that invariant.

`python3 -I vectors/shrincs/generate.py --check [--tier pr|nightly]` regenerates the trace files
of the tier in memory (`nightly` means all four; the default is `pr`) and compares them with the
committed bytes. It writes nothing. Pull requests check tier `pr` and the nightly plan checks every file. The
generator runs under rule GEN-2 of RFC-0012, in a job without write permission and without
secrets. The JSON Schemas of the checker's input and report,
`vectors/schema/golf-input.v1.schema.json` and `vectors/schema/golf-report.v1.schema.json`, are
owned by RFC-0014 and stored next to `vectors/schema/trace.v1.schema.json`.

The stateless vectors are also the reference side of risk R-7: the reference computes them with
its own SLH-DSA code, and sanguine computes them with the generic FIPS 205 engine and the
SHRINCS record (test `shrincs.stateless_engine_crosscheck`).

### Runners and report

```
sanguine-harness kat DIR [--lock FILE] [--subset pr|full] [--parameter-set NAME] [--case ID]
                         [--report FILE]
sanguine-spec kat --dir DIR [--lock FILE] [--subset pr|full] [--parameter-set NAME] [--case ID]
                  [--classify]
node tools/wasm-host/kat.mjs DIR --module sanguine.wasm [--lock FILE] [--subset pr|full]
                             [--parameter-set NAME] [--case ID] [--report FILE]
```

Each runner writes its report to standard output, or to `--report FILE` where that option
exists. `--subset` defaults to `pr`. `--case ID` reruns one case: `ID` is `tgId/tcId` in an ACVP
directory and the `case` number in `vectors/shrincs`. Such a run is a reproduction: it ignores the
parameter sets of `--subset`, an unknown case is exit 2, `partial` is `true`, `counts_match` is
`true` by definition and the exit code reflects KG-1 only.

`DIR` is one directory of `vectors/cache/` or `vectors/shrincs`. The lock defaults to
`vectors/acvp.lock.json`, or to the SHRINCS manifest for that directory. On `vectors/shrincs`
the subset `pr` is the files of tier `pr`, `full` is every trace file, and a parameter set is a
profile. The Wasm host parses the files in JavaScript and drives the session exports of
[RFC-0018](RFC-0018-wasm-abi-and-build.md); internal-interface groups go through
`sg_trace_point` at the points `mldsa.sign`, `mldsa.verify`, `slh.sign` and `slh.verify`, and
SHRINCS records through `sg_keygen_vein`, `sg_seal_vein` and `sg_verify` as described under
[Wasm replay](RFC-0016-traces-and-differential-conformance.md#wasm-replay). The module exports
the six hash functions through `sg_hash` and has no export for HMAC or for incremental hashing.
The Wasm host therefore runs 14 of the 16 directories, all but `HMAC-SHA2-256-1.0` and
`HMAC-SHA2-512-1.0`, and runs hash cases one-shot; the second run of rule KAT-6 is native. The
module has no export that runs a constructor alone, so the host runs the two ML-KEM key-check
groups through the operation that begins with that constructor: `sg_transfuse` with 32 scripted
bytes for `MlKemM`, and `sg_absorb` with an all-zero ciphertext of the set's length. It compares
only whether the status is a rejection code (`-1` to `-4`) with `testPassed`, and discards the
outputs. A case in which the module traps fails with the reason `fault`, and the host goes on with a new
instance.

Report `sanguine.kat-report/v1` (one document per directory):

| Member | Content |
|---|---|
| `schema`, `implementation` | `sanguine.kat-report/v1`; `blood-native`, `blood-wasm32` or `lean` |
| `set`, `source` | Directory name; `tag` and `commit`, or the SHRINCS manifest's source |
| `subset`, `partial` | `pr` or `full`; `true` when `--parameter-set` was given |
| `totals` | `passed`, `failed`, `skipped_by_scope` |
| `by_parameter_set` | Per parameter set: `profile` (the standard name), `passed`, `failed`, `skipped` by reason, and `expected` copied from the lock |
| `counts_match` | `true` when, for every parameter set that was run, `passed + failed` equals `in_scope` and each skip count equals the lock's. On `vectors/shrincs` a `pr` run is compared with `pull_request`, and every trace file that was read must have the record count of its `files` entry |
| `failures` | Per failed case (a Monte Carlo result is named by its place, for example `resultsArray[3].md`): `tg_id` and `tc_id` (ACVP directories) or `case` (SHRINCS files), `parameter_set`, `reason` (`mismatch`, `rejected`, `fault`, `marrow`, `leftover_draws`, `unknown_group`, `missing_field`), `member`, `offset` (absent for a verdict), `component`, `draws` for `marrow` and `leftover_draws` (per draw `purpose`, `len` and `offset`), `refused_draw` for `marrow` (the wanted and the scripted purpose, or the wanted bytes and the bytes left), and `reproduce`, the command line that reruns this one case with `--case` (OB-5) |
| `result` | `pass` or `fail` |

| Gate rule | Statement |
|---|---|
| KG-1 | `failed` is 0 |
| KG-2 | `counts_match` is `true`: no case appeared, disappeared or changed class relative to the lock file |
| KG-3 | In a full run every parameter set of the lock entry was run. The lock lists a nonzero `in_scope` for each of the 18 FIPS profiles, and the SHRINCS manifest lists one for `SHRINCS` and one for `ShrincsPlusRef`, so a profile without vectors cannot pass |

Exit codes follow [04 — Error model](../spec/04-error-model.md#exit-codes-of-command-line-programs):
0 when KG-1 to KG-3 hold, 1 otherwise after all cases have run, 2 for a usage error or an
unreadable or malformed file. There is no list of expected failures.

With `--classify`, `sanguine-spec kat` runs no case. It writes a report in which every
`by_parameter_set` entry carries the member `classified`, an object with `in_scope` and
`skipped` in the form of the lock's `expected`, as counted from the files; `passed` and `failed`
are 0, `expected` is absent and `counts_match` is `true`. It reads `prompt.json` only and needs no
`expected` in the lock entry. A case that falls under KS-1 or KS-2 has no class: it is reported as
failed and the exit code is 1, so that `tools/vectors lock` stops. Otherwise that command copies
`classified` into the lock's `expected`.

The `kat` job also runs the cost checker,
`sanguine-harness golf vectors/shrincs/golf.ndjson --report golf-report.json`. The command, its
input schema `sanguine.golf-input/v1`, its checks GF-1 to GF-5 and its report
`sanguine.golf-report/v1` are defined in
[RFC-0014](RFC-0014-shrincsplus-profile-slot-and-checker.md#checker). This RFC adds only that
the input is a manifest-listed file, so `tools/vectors verify` must have matched it in the same
job (VP-1).

Pull-request subset at the start: every parameter set of every directory, except that
`SLH-DSA-sigGen-FIPS205` runs the six `f` sets only; the six `s` sets run nightly. RISK (R-5):
this split precedes any measurement. Resolution: the first conformance issue per scheme records
times, and cases move between the two tiers by editing `pull_request`; no case leaves both.

### Licence and redistribution

The README of the ACVP-Server repository at the pinned tag carries a NIST notice under the
heading "License": copies may be used and distributed provided the notice is kept, NIST asks to
be acknowledged as the source, and the material is provided as is. The repository has no separate
licence file.

RISK: whether the notice, which speaks of NIST-developed software, also covers the generated
vector files is an interpretation. Resolution: the files are fetched and never redistributed
(VP-2); the vector-fetch issue adds the source, tag and notice to `NOTICE`
([RFC-0022](RFC-0022-versioning-licensing-and-release-policy.md)); vendoring would need a new
decision. The SHRINCS reference script is vendored under its own terms (CC0-1.0 OR MIT).

### Changing a pin

1. Run `tools/vectors lock --tag TAG`. It rewrites `source`, `files` and `expected`.
2. Any change of a count is explained in the pull-request description. A new group shape fails
   closed (KS-2) until this RFC is amended to classify it.
3. The Lean oracle and both Blood targets pass a full run; the changelog's pins block is updated.
4. A BIP-363 pin change regenerates the vectors. If any byte of an existing vector changes, the
   change is a new profile, not an update of `SHRINCS`.

### Failure modes

| Failure | Detection | Response |
|---|---|---|
| Downloaded file differs from the lock | Size and SHA-256 in `fetch` | Partial file deleted, both hashes printed, exit 1; the job fails before any test |
| Network unavailable | `fetch`, three attempts | Exit 1; no test runs against a partial set |
| Cache entry corrupted or stale | `verify` | Exit 1; the entry is refetched on the next `fetch` |
| Lock URL outside the pinned commit | VP-3 check in `fetch` and `verify` | Exit 2 |
| Output differs from the expected value | KAT-7 | Case failed with offset and component; exit 1 after all cases |
| Unknown group shape or missing member | KS-1, KS-2 | Cases counted as failed, never skipped |
| Counts differ from the lock | KG-2 | `counts_match` false; exit 1 |
| Script under-consumed or exhausted | KAT-2, KAT-3 | Case failed with the draw log shape |
| Malformed JSON | Parser | Exit 2 with the file name |
| Lean and Blood disagree on a count | Each runner compares its own counts with the lock file (KG-2), so at least one of the `lean` and `kat` jobs fails | That runner's classifier is wrong; no job compares two reports |
| Regenerated SHRINCS vectors differ | `generate.py --check` | Job fails; the generator, the reference copy or the committed files changed |
| Vendored reference differs from the pinned SHA-256 | `tools/vectors verify`; rule GEN-1 in the generator | Exit 1; the generator exits 2 before it loads the file |
| Checker input differs from its manifest entry | `tools/vectors verify` | Exit 1; `sanguine-harness golf` does not run |

## Alternatives Considered

**Vendoring the ACVP files.** Considered because tests would need no network and no cache.
Rejected: about 91 MB of JSON would enter the repository and grow with every pin change, and the
redistribution terms rest on an interpretation of a README notice. A hash-locked fetch gives the
same integrity guarantee.

**A git submodule of ACVP-Server.** Considered because a submodule pins a commit natively and
needs no fetch tool. Rejected: it brings the whole server repository into every clone and CI
checkout to use 32 files, and it does not record per-file expectations such as the counts.

**Seeded entry points in the library (`keygen_from_seed` and similar) instead of replay.**
Considered because it is the common way to run these vectors. Rejected: PRD section 5 asks for
replay through the entropy service with no library edits, the facade would gain functions whose
only safe use is testing, and the draw schedule itself would go untested.

**Other vector sources: the round-3 submission response files, or community edge-case
collections.** Considered because they are small and some target implementation mistakes
directly. Rejected as the primary source: the submission files predate the final standards and
describe different algorithms, and the PRD asks for official vectors. Community collections can
be added later as further directories under the same manifest scheme.

**A list of skipped case identifiers in the lock file instead of counts.** Considered because it
is exact about which cases are skipped. Rejected: it adds thousands of identifiers that change
wholesale with every pin, while rule-based classification implemented twice and compared against
per-parameter-set counts gives the same protection against a silent skip.

**Expected values from the Lean oracle alone.** Considered because it would remove the external
dependency. Rejected: the oracle would then be validated by nothing.

## Drawbacks

- CI needs the network on a cache miss; a GitHub outage blocks the conformance job.
- The field mapping exists three times: Blood harness, Lean runner, JavaScript host.
- Counts detect that a case changed class, not which one; the failure report narrows it.
- Bit-oriented hash cases are not exercised.
- SHRINCS vectors are produced by the project from the reference, so they show agreement with
  the reference script, not with an independent implementation.
- Running a vendored third-party script in CI needs a job without privileges.

## Migration / Rollout

1. `v0.1-M2 Hash and lattice core`: `tools/vectors`; the lock file with all 16 directories,
   first without `expected`, then, in the pull request that delivers `sanguine-spec kat`, with the
   counts of `sanguine-spec kat --classify`; a runner exits 2 on an entry without `expected`. The
   hash and HMAC mappings. The `kat`
   job runs the eight hash and HMAC directories natively and the `wasm` job runs the six hash
   directories.
2. `v0.1-M4 FIPS 203/204/205 compliance`: the ML-KEM, ML-DSA and SLH-DSA mappings; the Lean run
   in the `lean` job; the Wasm host runner for the scheme directories. From the exit of this
   milestone the job iterates over every entry of the lock file, so a directory cannot be left
   out of CI.
3. `v0.1-M5 SHRINCS and differential gate`: the generator, the vendored reference, the manifest
   with `expected` and `checker`, and the SHRINCS replay on native, Wasm and Lean; the
   occupant's files, the checker input and the checker step in the order RFC-0014 gives.
4. The report schema follows the versioning rule of
   [RFC-0022](RFC-0022-versioning-licensing-and-release-policy.md): new optional members keep
   version 1.

## Testing Strategy

The conformance tests themselves are defined by the RFCs that own the schemes and run through
the runners of this RFC: `hash.acvp.aft` and `hash.acvp.mct` (RFC-0007), `mlkem.kat.*`
(RFC-0009), `mldsa.kat.*` (RFC-0010), `slhdsa.kat.*` (RFC-0011), `shrincs.vectors` (RFC-0012)
and `plusref.vectors` (RFC-0014). Each passes when KG-1 to KG-3 hold
for its directories. The table lists what this RFC adds. The `harness.kat.*` tests use synthetic
fixtures (VP-2); the `vectors.*` tests are Node tests in `tools/vectors.test.mjs`.

| Test | Input | Expected |
|---|---|---|
| `oracle.kat.same_counts` | `sanguine-spec kat --classify` and `sanguine-harness kat` on each directory of the lock file | The classifier's counts equal the lock's `expected` and the Blood report has `counts_match` true: both implementations put every case in the same class (KG-2) |
| `wasm.parity.kat` | The pull-request subset of the 14 directories the module can run and of `vectors/shrincs`, through `kat.mjs` | KG-1 to KG-3 hold against the lock file, as they do for the native run; the two runs are tied by the lock, and no job compares two reports |
| `harness.cli.usage`, `harness.cli.no_runner`, `harness.cli.exit_codes` | Every command with missing, unknown, repeated and out-of-range arguments and with an absent path; a command whose runner is not built; one outcome of each kind | Exit 2 with the argument named and nothing on standard output; exit 2; exits 0, 1 and 2 |
| `harness.report.bytes` | One report to standard output and through `--report` | Equal bytes, members in the order in which they were added |
| `harness.kat.profile_without_vectors` | Full run on a SHRINCS manifest fixture whose `expected` has no entry for `ShrincsPlusRef`; on one whose entry has `in_scope` 0 | `result` `fail` in both cases (KG-3) |
| `harness.kat.pass`, `harness.kat.reproduce`, `harness.kat.reasons`, `harness.kat.no_mapping` | Synthetic fixtures with a mapping of the test: all answers equal; one answer changed, then its `reproduce` line; one result per failure reason; a directory without a mapping | The exact report; the same failure with `partial` `true`; the reason, member and offset; exit 2, the directory named and no report |
| `harness.kat.component` | Synthetic ML-DSA-44 sigGen fixture whose computed signature differs in `c_tilde`, in `z[0]` and in `h` | One failure with `member` `signature`, the offset and that `component` |
| `harness.kat.corrupted_expected` | Synthetic ML-KEM keyGen fixture with one hexadecimal digit of `ek` changed | One failure with `reason` `mismatch`, `member` `ek` and the offset of the changed byte; exit 1 |
| `harness.kat.unknown_group` | Fixture whose group has `testType` `XYZ` | Every case of the group failed with `unknown_group`; exit 1; nothing skipped |
| `harness.kat.missing_field` | Fixture case without `z` | Failed with `missing_field` |
| `harness.kat.count_gate` | Fixture and a lock that expects one more `prehash` skip | `counts_match` false; exit 1 with zero failed cases |
| `harness.kat.prehash_skipped` | Fixture group with `preHash` `preHash` | Counted under `prehash`; no signing call is made (KS-8) |
| `harness.kat.bit_length_skipped` | SHA3 `AFT` fixture with `len` 5 | Counted under `bit_length` |
| `harness.kat.zero_length_message` | SHA2 `AFT` fixture with `msg` `00` and `len` 0 | Digest of the empty message |
| `harness.kat.leftover_draws` | A mapping of the test that scripts one extra draw; one that scripts one draw too few | Case failed with `leftover_draws` (KAT-2); with `marrow` (KAT-3) |
| `harness.kat.reordered_draws` | SLH-DSA keyGen fixture replayed with the first two draws exchanged in the script | Case failed with `marrow`; `refused_draw` names the two purposes |
| `harness.kat.malformed_json` | A fixture cut in the middle | Exit 2 |
| `harness.kat.report_deterministic` | One directory twice | Byte-identical reports |
| `vectors.fetch.hash_mismatch` | A lock whose `sha256` has one digit changed, with `--base` pointing at a local server | Exit 1; no file under the final name; `.part` removed |
| `vectors.fetch.offline` | Unreachable URL | Exit 1 after three attempts; cache unchanged |
| `vectors.fetch.idempotent` | `fetch` twice | The second run makes no request and exits 0 |
| `vectors.lock.url_pinned` | A lock with a URL at another commit | Exit 2 (VP-3) |
| `vectors.shrincs.regenerate` | `generate.py --check`; the same after one byte of `baseline.ndjson` is changed | No difference from the committed `pr` tier; exit 1 naming the file |
| `vectors.shrincs.reference_hash` | `tools/vectors verify` | The vendored script's SHA-256 equals the pin |
| `vectors.shrincs.checker_entry` | `tools/vectors verify` after one byte of `golf.ndjson` is changed | Exit 1 naming `vectors/shrincs/golf.ndjson` |

## Open Questions

- OPEN QUESTION (OQ-3, owner AbdelStark): should the ACVP revisions with seed-format private keys
  (`-tr1` directories) be supported? Resolution: revisit when planning v0.2; adopting them changes
  the secret-key data model and needs a new RFC. Until then those directories are absent from the
  lock file.
- OPEN QUESTION (OQ-5, owner AbdelStark): when are the generated SHRINCS vectors replaced by
  official ones? Resolution: when BIP-363 publishes vectors, by the migration section of
  [RFC-0012](RFC-0012-shrincs-baseline.md); the container format and manifest of this RFC stay,
  and the generated set remains as a second source.

## References

- `PRD.md`: section 2 (verification harness; pre-hash modes out of scope), section 5 (milestones
  M2, M4, M5).
- [00 — Overview](../spec/00-overview.md) (DEV-7, risks R-5 and R-7, assumption A-3),
  [03 — Data model](../spec/03-data-model.md#vector-lock-entry),
  [04 — Error model](../spec/04-error-model.md#failure-modes-by-component),
  [05 — Observability](../spec/05-observability.md#conformance-reports),
  [07 — Testing strategy](../spec/07-testing-strategy.md#test-data).
- [RFC-0005](RFC-0005-marrow-entropy-service.md), [RFC-0006](RFC-0006-assay-rejection-service.md),
  [RFC-0007](RFC-0007-hash-and-xof-primitives.md), [RFC-0009](RFC-0009-ml-kem.md),
  [RFC-0010](RFC-0010-ml-dsa.md), [RFC-0011](RFC-0011-slh-dsa.md),
  [RFC-0012](RFC-0012-shrincs-baseline.md), [RFC-0013](RFC-0013-veinstate-and-safe-fallback.md),
  [RFC-0014](RFC-0014-shrincsplus-profile-slot-and-checker.md),
  [RFC-0015](RFC-0015-lean-spec-architecture-and-proofs.md),
  [RFC-0016](RFC-0016-traces-and-differential-conformance.md),
  [RFC-0018](RFC-0018-wasm-abi-and-build.md),
  [RFC-0021](RFC-0021-ci-gates-and-change-isolation.md),
  [RFC-0022](RFC-0022-versioning-licensing-and-release-policy.md).
- NIST ACVP-Server, https://github.com/usnistgov/ACVP-Server, tag `v1.1.0.44`; ACVP JSON
  specifications for ML-KEM, ML-DSA, SLH-DSA, SHA-2, SHA-3 and SHAKE, and HMAC,
  https://pages.nist.gov/ACVP/.
- FIPS 203, FIPS 204, FIPS 205 (2024-08-13); FIPS 180-4; FIPS 202; RFC 2104.
- BIP-363 draft 0.2.0, `SHRINCS/bips` commit `19e39029f73ff8a1b096ec67798d8d9675955406`.
