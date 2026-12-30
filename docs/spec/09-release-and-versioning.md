# 09 — Release and versioning

This section defines what is versioned, how versions change, what a release consists of, and the
project policies a public repository needs. The decisions are locked by
[RFC-0022](../rfcs/RFC-0022-versioning-licensing-and-release-policy.md).

## Versioned things

sanguine has one version number and several independently versioned interfaces.

| Thing | Identifier | Where recorded | Compatibility rule |
|---|---|---|---|
| The project | Semantic version, for example `0.1.0` | `pkg/sanguine/package.blood`, git tag `v0.1.0`, `CHANGELOG.md` | [Semantic versioning](#semantic-versioning) |
| Wasm ABI | Integer returned by `sg_abi_version()` | `pkg/sanguine/wasm/` | Incremented on any change to an export's name, parameters, status codes or buffer convention |
| Trace format | `sanguine.trace/v1` | Field `v` in every record | New major on any change that makes an old reader misinterpret a record; adding a trace point is not a format change |
| Benchmark format | `sanguine.bench/v1` | Field `schema` | New major on removal or redefinition of a field; adding optional fields is compatible |
| Vector manifest | `sanguine.vectors/v1` | Field `schema` | Same rule |
| Reports | `sanguine.kat-report/v1`, `sanguine.diff-report/v1`, `sanguine.golf-report/v1` | Field `schema` | Same rule |
| Playground protocol | `sanguine.playground/v1` | Field `v` in every message | Page and Worker are always deployed together, so the version only guards against a stale cached Worker |
| Profile identifiers | `ProfileId` codes | [03 — Data model](03-data-model.md#profile-identifiers) | A code is never reused for a different parameter set. Codes `0x04F0` to `0x04FF` are experimental and may be retired |
| Toolchain pins | Blood version, Lean toolchain, vector and reference commits | `workspace.blood`, `spec/lean-toolchain`, `vectors/*.lock.json` | Changed only by a dedicated pull request ([Pin changes](#pin-changes)) |

## Semantic versioning

The project follows Semantic Versioning 2.0.0 with these definitions.

### Stability tiers

| Tier | Contents | Promise |
|---|---|---|
| A | The facade: `sanguine.marrow`, `sanguine.pulse`, `sanguine.clot`, `sanguine.dialysis`, `sanguine.assay`, and the type `sanguine.Fault` | Covered by the deprecation policy below |
| B | The conformance surface: `sanguine.hash`, `sanguine.ntt`, the engines and their `derand` namespaces | No compatibility promise before 1.0. May change in any release; changes are listed in the changelog |
| C | The Wasm ABI | Versioned by `sg_abi_version()`; the playground and the host harness in this repository are its only supported consumers in 0.1 |

Experimental profiles (the slot occupant) are outside every tier: they may change or disappear in
any release, and their identifiers say so.

### While the major version is 0

- A minor release (`0.y.0`) may break tier A. Every break is listed under "Changed" or "Removed"
  in the changelog with the replacement.
- A patch release (`0.y.z`) contains only fixes that keep tier A source-compatible. A fix that
  changes bytes produced for some input is permitted in a patch only when the previous bytes
  violated the standard; the changelog marks it "Conformance fix".
- No release is called stable. Version 1.0.0 requires an external security review and a Blood
  toolchain that is no longer pre-alpha; neither is planned in this corpus.

### Behavioural compatibility

For a cryptographic library the bytes are the interface. Within a major version:

- A FIPS profile's keys, ciphertexts and signatures are those of the standard and never change.
- `Profile<TypeO, RhNeg, Shrincs>` means BIP-363 draft version 0.2.0 at the pinned commit. If a
  later draft changes the encoding, the new behaviour gets a new scheme marker and identifier; the
  existing one keeps its meaning until removed in a minor release with notice.
- The draw schedule of each operation ([RFC-0005](../rfcs/RFC-0005-marrow-entropy-service.md)) is
  part of the contract, because replay scripts depend on it.

## Deprecation policy

1. A tier A item to be removed is first marked deprecated in a minor release: its documentation
   comment begins with `Deprecated:` and names the replacement, and the changelog lists it.
2. It is removed no earlier than the following minor release.
3. When the migration is mechanical, the release ships a `blood rewrite` rule file under
   `tools/migrations/<version>/` and the changelog gives the command.
4. Experimental profiles and tier B items are exempt.

## Changelog

`CHANGELOG.md` follows the Keep a Changelog format with the sections Added, Changed, Deprecated,
Removed, Fixed and Security, plus a per-release "Pins" block listing the Blood version, Lean
toolchain, ACVP tag, BIP-363 commit and contract commit the release was built and tested with.
Every pull request that changes tier A, any schema, the ABI or a pin adds a changelog line.

## Pin changes

A pin change is its own pull request with no unrelated content.

| Pin | Additional requirements |
|---|---|
| Blood toolchain | Run `blood rewrite` migrations if upstream provides them; all gates pass on native and Wasm; golden traces unchanged; benchmark baselines re-recorded in the same pull request with the reason stated |
| Lean toolchain | `lake build` and the axiom gate pass; golden traces byte-identical after regeneration |
| ACVP vectors | Lock file regenerated; any change in in-scope or skipped counts explained in the description |
| BIP-363 | Vectors regenerated; if any byte of any existing vector changes, the change is a new profile, not an update |
| shrincspl.us contract | Checker constants updated; the experimental profile may change freely |

## Distribution

- Blood has no central package registry. Consumers depend on a git tag:
  `blood pkg add github:AbdelStark/sanguine@v0.1.0 --path pkg/sanguine`.
- A release is a signed, annotated git tag on `main` plus a GitHub release whose notes are the
  changelog section. Attached artefacts: `sanguine.wasm` with its SHA-256, the native and Wasm
  benchmark documents, and the conformance reports from the release commit.
- The site is deployed from `main` by CI after all gates pass; it is not tied to tags. The page
  shows the commit and the module hash it was built from.

## Release checklist

Mechanical items are CI results on the release commit; the rest are confirmed by the maintainer in
the release pull request.

| # | Item | Kind |
|---|---|---|
| 1 | All required pull-request jobs pass | CI |
| 2 | The nightly workflow, with full vector sets, passes on the release commit | CI |
| 3 | `package.blood` versions, `CHANGELOG.md` and the tag agree (REL-1) | `tools/gate/release --release` |
| 4 | The changelog "Pins" block equals the pins in the repository (REL-3) | `tools/gate/release --release` |
| 5 | Benchmark documents for native and Wasm are attached and schema-valid | CI |
| 6 | `README.md`, `SECURITY.md`, the site banner and the playground carry the non-production statement | Manual |
| 7 | Open questions that gate the release are resolved: OQ-1 (licence) | Manual |
| 8 | No open issue labelled `type:security` with `priority:p0` | Manual |

## Repository policies

| File | Content |
|---|---|
| `LICENSE-MIT`, `LICENSE-APACHE` | Dual licence `MIT OR Apache-2.0`. OPEN QUESTION (OQ-1, owner AbdelStark): confirm or change before v0.1.0 and before merging external contributions |
| `NOTICE` | Third-party material: the vendored BIP-363 reference script (CC0-1.0 OR MIT), constants and wording taken from the shrincspl.us contract (Apache-2.0), and the terms under which NIST vectors are fetched |
| `README.md` | What the project is, status, quick start, links to the site and this specification |
| `SECURITY.md` | Non-production statement; private reporting channel; known issues |
| `CONTRIBUTING.md` | Build and test instructions, the gates, the spec-lock rule, commit and pull-request conventions, the review checklist from [06 — Security](06-security.md#review-checklist-for-changes) |
| `CODE_OF_CONDUCT.md` | Contributor Covenant 2.1 |
| `CHANGELOG.md` | As above |
| `.github/ISSUE_TEMPLATE/`, `.github/pull_request_template.md` | The issue structure used by the roadmap; the pull-request checklist |

RISK: the redistribution terms of NIST ACVP vector files are not stated in a licence file in that
repository. Resolution: vectors are fetched, not redistributed; the vectors issue records the
applicable terms in `NOTICE`.

## Branching and merging

- `main` is the only long-lived branch and is always releasable in the sense that every gate
  passes.
- Changes arrive by pull request. Once CI exists, `main` is protected: required checks, linear
  history, no force pushes ([RFC-0021](../rfcs/RFC-0021-ci-gates-and-change-isolation.md)).
- Pull requests are labelled `spec-change` or `optimization` when the spec-lock rules apply.
- Commit messages use the imperative mood and name the area, for example
  `hash: add SHA-512 compression kernel`.

## Support

Only the latest release receives fixes. There are no maintenance branches in 0.x.
