# RFC-0022: Versioning, Licensing and Release Policy

- Status: Accepted
- Authors: AbdelStark
- Created: 2026-12-30
- Target milestone: v0.1-M0 Foundations

## Summary

sanguine is versioned with Semantic Versioning over three stability tiers, distributed as git
tags, dual-licensed `MIT OR Apache-2.0`, and released only from a commit on which every
correctness gate and the full nightly vector run pass. Interfaces other than the Blood API (the
Wasm ABI and the file schemas) carry their own version identifiers. External pins change only
through dedicated pull requests. This RFC fixes those rules and the repository policy files that
state them.

## Motivation

The repository is public and contains no licence, no contribution rules and no statement of what
a version number promises. Three properties of the project make the usual defaults insufficient:

1. **The bytes are the interface.** A change that alters one byte of a signature for some input is
   a breaking change even if every function signature is unchanged. A versioning policy that talks
   only about source compatibility would miss the breaks that matter most.
2. **Most of the surface exists for testing.** FIPS 203, 204 and 205 define internal interfaces
   that must be reachable by a conformance harness but must not be relied on by applications. One
   stability promise for everything would either freeze the engines or make the facade unstable.
3. **Correctness depends on external pins.** The Blood toolchain is pre-alpha, SHRINCS is a draft
   and the shrincspl.us contract moves. An unrecorded pin change can silently change behaviour or
   invalidate vectors.

Without a licence nobody can legally use or contribute to the code; that blocks the project before
any technical work.

## Goals

- State, for every public interface, what may change in which kind of release.
- Make byte-level behaviour part of the compatibility contract.
- Choose a licence and list the third-party material that needs attribution.
- Define what a release is, what it contains and which checks precede it.
- Define how external pins change.
- List the repository policy files and what each must say.

## Non-Goals

- A 1.0 stability commitment. Version 1.0.0 is out of reach while the toolchain is pre-alpha and
  no external review has happened.
- Long-term support branches.
- Publishing to a package registry. Blood has none.
- A governance model beyond a single maintainer.

## Proposed Design

### Version identifiers

| Thing | Identifier | Recorded in |
|---|---|---|
| Project | Semantic version `MAJOR.MINOR.PATCH` | `pkg/sanguine/package.blood` and every other package manifest (all packages share one version), git tag `vMAJOR.MINOR.PATCH`, `CHANGELOG.md` |
| Wasm ABI | Integer returned by `sg_abi_version()`, starting at 1 | `pkg/sanguine/wasm/` |
| File schemas | `sanguine.<name>/v<N>` in a `schema` or `v` field | Each document |
| Profiles | `ProfileId` codes | [Data model](../spec/03-data-model.md#profile-identifiers) |
| External pins | Version or commit | `workspace.blood`; `spec/lean-toolchain`; `source.tag` of `vectors/acvp.lock.json`; `source.commit` of `vectors/shrincs/manifest.json`; for the shrincspl.us contract, the row in [01 — Architecture](../spec/01-architecture.md#external-dependencies) |

Invariant REL-1: all Blood package manifests in the workspace carry the same version string. At
release time that string equals the newest release heading of the changelog. The gate script
`tools/gate/release` checks the first part on every pull request and the second part when run with
`--release`.

### Stability tiers

| Tier | Contents | Rule while `MAJOR = 0` |
|---|---|---|
| A, facade | `sanguine.marrow`, `sanguine.pulse`, `sanguine.clot`, `sanguine.dialysis`, `sanguine.assay`, `sanguine.Fault` | May break only in a minor release, after one minor release of deprecation where a replacement exists |
| B, conformance surface | `sanguine.hash`, `sanguine.ntt`, `sanguine.mlkem`, `sanguine.mldsa`, `sanguine.slhdsa`, `sanguine.shrincs`, including `derand` namespaces | May change in any release; changes are listed in the changelog |
| C, Wasm ABI | Exports and the import of `sanguine.wasm` | Any change to a name, parameter list, status code or buffer convention increments `sg_abi_version()` |

Experimental profiles (identifier codes `0x04F0` to `0x04FF`) are outside all tiers and may change
or be removed in any release.

The tier of an item is determined by its namespace. No per-item annotations are needed, and a
reviewer can tell from a diff's paths which rule applies.

### Behavioural compatibility

Invariant REL-2: within a major version, for every profile and every input, the bytes produced by
key generation, encapsulation, decapsulation and signing under fixed randomness do not change,
except to correct a deviation from the governing standard.

Consequences:

- A FIPS profile always means the final standard dated 2024-08-13.
- `Profile<TypeO, RhNeg, Shrincs>` always means BIP-363 draft version 0.2.0 at the pinned commit.
  A later draft that changes any encoding or computation is introduced as a new scheme marker
  with a new identifier code.
- The draw schedule ([RFC-0005](RFC-0005-marrow-entropy-service.md)) is covered by REL-2, because
  replay scripts encode it.
- A correction that changes bytes is released as a patch, marked "Conformance fix" in the
  changelog, with the affected profiles and the vector that exposed the deviation.

REL-2 is enforced by the golden-trace check: committed traces are regenerated and compared on every
pull request ([RFC-0016](RFC-0016-traces-and-differential-conformance.md)). A pull request that
changes a golden trace must carry the `spec-change` label.

### Release kinds

| Kind | May contain |
|---|---|
| Patch `0.y.z` | Fixes that keep tier A source-compatible; conformance fixes; documentation; tier B changes |
| Minor `0.y.0` | Anything, with tier A breaks listed under "Changed" or "Removed" together with the replacement |
| Major | Not planned in this corpus |

### Deprecation

1. The item's documentation comment begins with `Deprecated:` and names the replacement.
2. The changelog lists it under "Deprecated".
3. Removal happens no earlier than the next minor release.
4. When the change is mechanical, the release contains a `blood rewrite` rule file at
   `tools/migrations/<version>/` and the changelog gives the command to apply it.

Tier B and experimental profiles are exempt.

### Licence

The project is licensed `MIT OR Apache-2.0`, at the user's option.

Reasons: it is the most common dual licence for systems libraries and is compatible with every
third-party input the project uses (the Blood toolchain is MIT; the BIP-363 text and reference are
CC0-1.0 OR MIT; the shrincspl.us contract repository is Apache-2.0). The Apache-2.0 option gives
an explicit patent grant; the MIT option keeps the code usable where Apache-2.0 is not accepted.

OPEN QUESTION (OQ-1, owner AbdelStark): the repository owner has not stated a licence. This RFC
assumes the choice above so that work can proceed. Resolution: the licence issue in milestone
`v0.1-M0 Foundations` asks for confirmation; no external contribution is merged and no release is
tagged before it is closed. If a different licence is chosen, this section and the files below
change in one pull request and nothing else in the corpus is affected.

Contributions are accepted under the same terms, stated in `CONTRIBUTING.md` (inbound equals
outbound). No contributor licence agreement is used.

### Third-party material

`NOTICE` lists:

| Material | Location | Terms |
|---|---|---|
| BIP-363 reference script | `vectors/shrincs/reference/shrincs.py`, unmodified, with its SHA-256 | CC0-1.0 OR MIT |
| Vectors generated by that script | `vectors/shrincs/` | Generated data; provenance recorded in the manifest |
| Constants and inequality from the shrincspl.us contract | Quoted in [RFC-0014](RFC-0014-shrincsplus-profile-slot-and-checker.md) and in the checker | Apache-2.0 |
| NIST ACVP vector files | Not redistributed; fetched at test time | The NIST notice of the ACVP-Server README, quoted in `NOTICE`. RISK: whether it covers the vector files is an interpretation ([RFC-0017](RFC-0017-kat-harness-and-vector-provenance.md#licence-and-redistribution)). Because the files are fetched and not redistributed, the project does not depend on a redistribution right |

### Distribution

- Consumers add the library by git tag:
  `blood pkg add github:AbdelStark/sanguine@v0.1.0 --path pkg/sanguine`.
- A release is an annotated git tag on `main` and a GitHub release whose notes are the changelog
  section for that version.
- Attached artefacts: `sanguine.wasm` and its SHA-256; the native and Wasm `sanguine.bench/v1`
  documents; the known-answer and differential reports of the release commit.
- The site is deployed from `main` by CI, independent of tags
  ([RFC-0020](RFC-0020-site-docs-and-playground.md)).

### Changelog

`CHANGELOG.md` uses the Keep a Changelog structure: sections Added, Changed, Deprecated, Removed,
Fixed, Security. Each release section ends with a "Pins" block:

```text
Pins: Blood 0.0.27; Lean v4.37.0; ACVP v1.1.0.44; BIP-363 19e39029; shrincspl.us contract 717265a6
```

Invariant REL-3: the "Pins" block of the newest release section equals the pins recorded in the
repository. Checked by `tools/gate/release --release`. A commit may be abbreviated to eight digits
or more. A pin whose file does not exist yet belongs in neither place.

A pull request adds a changelog line when it changes tier A, a schema, the ABI, a pin, or bytes
produced.

### Pin changes

A pin change is a pull request that contains the pin change and its direct consequences only.

| Pin | Required in the same pull request |
|---|---|
| Blood toolchain | Upstream `blood rewrite` migrations applied; all gates pass on native and Wasm; golden traces unchanged; benchmark baselines re-recorded with the reason stated ([RFC-0001](RFC-0001-toolchain-and-language-mapping.md)) |
| Lean toolchain | `lake build` and the axiom gate pass; regenerated golden traces byte-identical |
| ACVP vectors | Lock file regenerated; any change in in-scope or skipped counts explained ([RFC-0017](RFC-0017-kat-harness-and-vector-provenance.md)) |
| BIP-363 | Vectors regenerated. If any existing vector changes, the pull request instead adds a new scheme marker (REL-2) |
| shrincspl.us contract | Checker constants updated; the experimental profile may change |

### Release procedure

| # | Check | Kind |
|---|---|---|
| 1 | All required pull-request jobs pass on the release commit | CI |
| 2 | The nightly workflow with full vector sets passes on the release commit | CI |
| 3 | REL-1 and REL-3 hold | Gate script `tools/gate/release --release` |
| 4 | Benchmark documents for both targets exist and validate | CI |
| 5 | The non-production statement is present in `README.md`, `SECURITY.md`, the site banner and the playground | Manual |
| 6 | OQ-1 is resolved | Manual |
| 7 | No open issue carries both `type:security` and `priority:p0` | Manual |

The tag is created only after all seven hold. Failure modes:

| Failure | Response |
|---|---|
| A gate fails after the version bump is merged | Fix forward on `main`; the tag is not created until the commit to be tagged passes |
| A defect is found after tagging | A new patch release; tags are never moved or deleted |
| A released version produced wrong bytes | Patch release marked "Conformance fix"; `SECURITY.md` known-issues section names the affected versions |

### Repository policy files

| File | Must contain |
|---|---|
| `LICENSE-MIT`, `LICENSE-APACHE` | The licence texts |
| `NOTICE` | The third-party table above |
| `README.md` | Purpose, non-production statement, quick start, links to the site and to `SPEC.md` |
| `SECURITY.md` | Non-production statement; reporting through GitHub private vulnerability reporting; best-effort response; known issues |
| `CONTRIBUTING.md` | Build and test commands; the gates; the spec-lock labels; inbound-equals-outbound licensing; the review checklist from [Security](../spec/06-security.md#review-checklist-for-changes) |
| `CODE_OF_CONDUCT.md` | Contributor Covenant 2.1 |
| `CHANGELOG.md` | As above, starting with an "Unreleased" section |
| `.github/ISSUE_TEMPLATE/` and `.github/pull_request_template.md` | The issue structure used in [the roadmap](../roadmap/IMPLEMENTATION.md); the pull-request checklist |

The fixed sentence of the non-production statement, which `README.md` and `SECURITY.md` contain
word for word, is "sanguine 0.1 must not be used to protect real data, keys or funds."

### Branching

`main` is the only long-lived branch. Every change arrives by pull request. Once CI exists, `main`
is protected with required checks, linear history and no force pushes
([RFC-0021](RFC-0021-ci-gates-and-change-isolation.md)). Only the latest release receives fixes.

## Alternatives Considered

### Calendar versioning

Considered because the project's pins are date-like and releases will be irregular. Rejected:
consumers need to know whether an upgrade can break their code or change bytes, and a date says
nothing about either. Semantic Versioning with REL-2 does.

### One stability promise for the whole package

Considered for simplicity. Rejected: freezing the engines would block the optimisation work that
the trace-parity design exists to make safe, and leaving the facade unstable would make the
library unusable as a dependency. Namespaces already separate the two.

### Per-package versions

Considered because the workspace has several packages. Rejected: the harness, Wasm module and
benchmarks are built from the same commit as the library and are meaningless at another version.
One version removes a class of mismatch.

### Single licence (MIT only, or Apache-2.0 only)

MIT only is simpler but has no patent grant. Apache-2.0 only has the grant but is incompatible
with some downstream licences. The dual licence costs one extra file.

### Copyleft licence

Considered because a reference implementation benefits from improvements flowing back. Rejected:
the project's purpose includes being read and reused in other ecosystems, and the upstream inputs
are permissively licensed.

### Vendoring NIST vectors

Considered so that tests run offline. Rejected: the files are large, their redistribution terms
are not stated, and a hash-locked fetch gives the same integrity
([RFC-0017](RFC-0017-kat-harness-and-vector-provenance.md)).

## Drawbacks

- Minor releases may break the facade. Users who need stability must pin an exact tag. This is
  inherent in a 0.x library on a pre-alpha toolchain.
- REL-2 makes following a changing SHRINCS draft more expensive: each incompatible draft is a new
  profile. The cost is deliberate; the alternative is signatures that stop verifying after an
  upgrade.
- The licence is assumed, not confirmed (OQ-1). Work done before confirmation is at risk of a
  licence-header change, which is mechanical.
- Manual checklist items (5 to 7) can be skipped by a careless maintainer. They are few and are
  recorded in the release pull request.

## Migration / Rollout

1. Milestone `v0.1-M0 Foundations`: add the licence files, `NOTICE`, `README.md`, `SECURITY.md`,
   `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `CHANGELOG.md` and the templates; confirm OQ-1.
2. Same milestone: all package manifests carry version `0.1.0`; the changelog has only an
   "Unreleased" section; `tools/gate/release` checks that the manifests agree.
3. Milestone `v0.1-M6 Benchmarks, docs, playground`: add the `--release` mode; rename "Unreleased"
   to `0.1.0` with its "Pins" block; run the release procedure; tag `v0.1.0`.
4. After `v0.1.0`: the deprecation policy applies to tier A.

There is nothing to migrate from: no release exists.

## Testing Strategy

| Test | Input | Expected |
|---|---|---|
| `release.gate.versions_agree` | Workspace with one manifest at a different version | `tools/gate/release` exits 1 and names the manifest (REL-1) |
| `release.gate.changelog_heading` | `--release` with a changelog whose newest release heading differs from the manifest version | Exit 1 |
| `release.gate.pins_block` | `--release` with a "Pins" block naming a stale Lean version | Exit 1 and the differing pin is named (REL-3) |
| `release.gate.clean` | The repository at a consistent state, both modes | Exit 0 |
| `policy.files_present` | Repository root | All files in the policy table exist; `README.md` and `SECURITY.md` contain the fixed sentence of the non-production statement; `CONTRIBUTING.md` names every gate under `tools/gate/` and both spec-lock labels. Runs as `.github/scripts/policy.test.mjs` in the `gates` job |
| `golden.unchanged_without_label` | A pull request that changes `vectors/golden/` without `spec-change` | Spec-lock gate fails ([RFC-0021](RFC-0021-ci-gates-and-change-isolation.md)); this is the mechanical guard for REL-2 |
| `wasm.artifact.surface` (defined in [RFC-0018](RFC-0018-wasm-abi-and-build.md#testing-strategy)) | A module whose import or export set differs from the committed table | `tools/wasm-host/surface.mjs` exits 1. A change to the table itself without a new value of `sg_abi_version()` is not detected mechanically: the rule in RFC-0018 "ABI versioning" puts both in one pull request, and review checks it |

## Open Questions

- OQ-1, licence choice. Owner: AbdelStark. Resolution: confirm or change in the licence issue of
  milestone `v0.1-M0 Foundations`, before any external contribution is merged and before
  `v0.1.0` is tagged.
- OQ-6, cadence for moving past Blood 0.0.27. Owner: AbdelStark. Resolution: reviewed at each
  milestone exit under the pin-change rules above and
  [RFC-0001](RFC-0001-toolchain-and-language-mapping.md#migration--rollout).

## References

- `PRD.md` section 1 (non-production goal), section 5 (milestones), section 6 (risks).
- [09 — Release and versioning](../spec/09-release-and-versioning.md).
- [06 — Security](../spec/06-security.md#non-production-status).
- Semantic Versioning 2.0.0, https://semver.org/spec/v2.0.0.html
- Keep a Changelog 1.1.0, https://keepachangelog.com/en/1.1.0/
- Contributor Covenant 2.1, https://www.contributor-covenant.org/version/2/1/code_of_conduct/
- Blood toolchain documentation, packages guide: publishing by git tag (`blood pkg add github:owner/repo@tag --path`).
