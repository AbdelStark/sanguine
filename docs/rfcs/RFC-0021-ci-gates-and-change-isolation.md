# RFC-0021: CI Gates and Change Isolation

- Status: Accepted
- Authors: AbdelStark
- Created: 2026-12-30
- Target milestone: v0.1-M0 Foundations

## Summary

Continuous integration is the mechanism that turns the specification's rules into facts about
`main`. This RFC fixes three workflow files, the nine jobs every pull request must pass, how the
gate scripts under `tools/gate/` run and report, the rules of the gates it owns and the owner of
every other gate rule, the change-isolation rules SL-1 to SL-5 that keep optimisation work from
touching the Lean specification, the pins and supply-chain rules of the pipeline, the branch
protection of `main`, the policy for flaky tests, and what blocks a deployment of the site.

## Motivation

- PRD section 3, FR8 requires that the Lean specification is locked while Blood code is optimised,
  and that every change passes differential checks on every commit.
- PRD section 3, FR10 allows publication of the site only after all proof, known-answer,
  differential and build gates succeed.
- FR1, FR5 and FR6 are properties of source text and signatures (capability rows, no foreign
  binding). They hold only while something checks them on every change.
- Several rules of the specification have no test that could fail at run time: layering (LAY-1 to
  LAY-4), the visibility of one-time signing kernels (OT-1), the absence of division on secret
  operands (CT-2), the trusted base of the proofs. Each needs a mechanical gate.
- The toolchain is pre-alpha and pinned to one version. An unnoticed change of compiler, runner
  image or action would invalidate conformance results.

## Goals

- One required check per concern, with a name that says what failed.
- Gates that fail closed: a gate that cannot run fails the job.
- No third-party code in the pipeline that is not pinned by hash.
- A pull-request run that fits the time target, with everything slower moved to a nightly run and
  nothing dropped from both.
- Deployment as a consequence of gates, never a manual step.

## Non-Goals

- Release policy, licence checks and the `release` gate: owned by
  [RFC-0022](RFC-0022-versioning-licensing-and-release-policy.md).
- Defining rules that other RFCs own: ZU-n, LAY-n, BR-n and NEG-n
  ([RFC-0002](RFC-0002-workspace-layout-and-zero-unsafe-policy.md)), AX-n and LP-n
  ([RFC-0015](RFC-0015-lean-spec-architecture-and-proofs.md)), EN-1 and CO-1
  ([RFC-0013](RFC-0013-veinstate-and-safe-fallback.md)), GA-n
  ([RFC-0006](RFC-0006-assay-rejection-service.md)), TC-n
  ([RFC-0001](RFC-0001-toolchain-and-language-mapping.md)). This RFC runs their gates.
- Operating systems other than the Linux runner image; other CI providers.
- Timing gates ([RFC-0019](RFC-0019-benchmark-harness-and-schema.md)).
- Proving that the gates are complete. Text scans can be evaded on purpose; review remains.
- Automatic issue creation, merge queues, required approvals (the project has one maintainer).

## Proposed Design

### Workflows

| File | Triggers | Content | Permissions |
|---|---|---|---|
| `.github/workflows/ci.yml` | `pull_request` (types `opened`, `synchronize`, `reopened`, `labeled`, `unlabeled`); `workflow_call` with inputs `plan` and `ref` (the commit to check out; default: the commit of the caller) | The nine jobs below | `contents: read` |
| `.github/workflows/pages.yml` | `push` to `main`; `workflow_dispatch` | Calls `ci.yml` with `plan: main`, then job `deploy` | `contents: read`; `deploy` adds `pages: write`, `id-token: write` |
| `.github/workflows/nightly.yml` | `schedule` (daily); `workflow_dispatch` with input `ref` | Calls `ci.yml` with `plan: nightly` on `ref` (default `main`) | `contents: read` |

| Plan | Vectors | Differential inputs | Benchmarks | No-trap fuzzing |
|---|---|---|---|---|
| `pr` | Pull-request subset of the lock file ([RFC-0017](RFC-0017-kat-harness-and-vector-provenance.md)) | Golden files of tier `pr`; randomised suites of `vectors/fuzz.plan.json` with the two fixed seeds and one fresh seed at the pull-request case counts ([RFC-0016](RFC-0016-traces-and-differential-conformance.md#generation)) | Plan `pr`; plan `full` when the pull request is labelled `bench-full` | `blood test --fuzz 50` |
| `main` | Same as `pr` | Same as `pr` | Plan `full` | Same as `pr` |
| `nightly` | All files of the lock file | All golden files; the fixed seeds and four fresh seeds at the nightly case counts | Plan `full` | `blood test --fuzz 5000` |

`--fuzz N` runs `N` candidates per fuzz target; 50 is the toolchain's default (help text of
`blood test`). The fuzz step joins the `blood` job in M4, with the first no-trap tests. The Wasm
test `wasm.abi.no_trap_fuzz` runs unchanged in every plan. RISK (R-5): the nightly count is chosen
before any timing exists. Resolution: the nightly issue records the measured time and adjusts
the count in the workflow and in this table.

A pull-request run cancels an older run of the same pull request and the same event action. The
action is part of the group because opening a pull request with a label starts an `opened` and a
`labeled` run at once, and a cancelled run leaves its required checks unmet. Runs on `main` are never
cancelled. All jobs run on every pull request; no path filter skips a job.

### Job graph

```mermaid
flowchart LR
  lean --> differential
  lean --> wasm
  lean --> site
  wasm --> bench
  wasm --> site
  bench --> site
  blood
  gates
  negative
  kat
  subgraph pages["pages.yml, on main only"]
    all["all nine jobs of ci.yml"] --> deploy
  end
```

In prose: `lean`, `blood`, `gates`, `negative` and `kat` start at once. `lean` produces the trace
files that `differential` checks on native and `wasm` checks through the Node host, and the axiom
report the site displays. `wasm` produces the module that `bench` measures and the site embeds.
`site` needs the module, the benchmark documents and the axiom report. `deploy` exists only in
`pages.yml` and needs the whole `ci.yml` call to succeed.

### Jobs

Every job runs on `ubuntu-24.04`, checks out with `persist-credentials: false`, and writes the
summary defined in [05 — Observability](../spec/05-observability.md#ci-job-summaries).

| Job | Commands | Consumes | Produces | Cache |
|---|---|---|---|---|
| `lean` | `tools/gate/axioms`, whose build layer is `lake build --wfail` in `spec/`; `tests/gates/run axioms`; `sanguine-spec golden --out` into a temporary directory and a recursive diff against `vectors/golden/` (SL-5); `tools/vectors fetch` and `tools/vectors verify` for the subset of the plan, then `sanguine-spec kat` on each directory of the lock file and on `vectors/shrincs`; `sanguine-spec gen --plan vectors/fuzz.plan.json` for the tier of the plan, with the fresh seeds passed by `--fresh`; on plan `nightly`, `sanguine-spec cost --in vectors/shrincs/checker.ndjson` and a byte comparison with `vectors/shrincs/golf.ndjson` ([RFC-0014](RFC-0014-shrincsplus-profile-slot-and-checker.md#checker)) | Vector cache | Artefacts `traces` (NDJSON), `axioms.json`, and for one day the executable `sanguine-spec` | elan and `spec/.lake`, keyed by `spec/lean-toolchain` and `spec/lake-manifest.json`; `vectors/cache/`, keyed as in `kat` |
| `blood` | `blood check`; `blood lint`; `blood test --skip-tag slow`, all at the workspace root; `blood test --release --tag slow -k vein.kit.`, the full length of the kit of [RFC-0013](RFC-0013-veinstate-and-safe-fallback.md#layer-conformance-kit), and on plan `nightly` the same command without `-k`, which runs every slow test; `blood test --release -k dialysis.`, the test `dialysis.release_mode` of [RFC-0004](RFC-0004-wholeblood-and-dialysis.md#testing-strategy); from M4 `blood test --fuzz N` with the count of the plan | none | Test counts | none |
| `gates` | `tools/gate/zero-unsafe`, `layering`, `signatures`, `visibility`, `division`, `spec-lock`, `release`; the workflow check `.github/scripts/check-workflows`; `tests/gates/run`; `node --test` on the files `*.test.mjs` in `.github/scripts/`, `tools/pins/` and `tests/gates/` | Pull-request event file | Gate lines in the summary | none |
| `negative` | `tools/gate/negative` | none | One line per fixture | none |
| `kat` | `tools/vectors fetch` and `tools/vectors verify` for the subset of the plan; `blood build sanguine.assay.harness.main -o sanguine-harness`; `sanguine-harness kat` on each directory of the lock file and on `vectors/shrincs`; `python3 -I vectors/shrincs/generate.py --check --tier pr` (`--tier nightly` in the nightly plan); `node --test tools/vectors.test.mjs`, the `vectors.*` tests of [RFC-0017](RFC-0017-kat-harness-and-vector-provenance.md#testing-strategy); `sanguine-harness golf vectors/shrincs/golf.ndjson --report golf-report.json` and `node --test tests/golf/golf.test.mjs` ([RFC-0014](RFC-0014-shrincsplus-profile-slot-and-checker.md#checker)) | Vector cache | One `sanguine.kat-report/v1` document per directory; `golf-report.json` (`sanguine.golf-report/v1`) | `vectors/cache/`, keyed by the SHA-256 of `vectors/acvp.lock.json` |
| `differential` | Build the harness. Until M5: `sanguine-harness check` on the golden files and the generated suites whose points are bound, with coverage `suite`. From M3: a second invocation on `signer.ndjson` and the generated signer scripts with `--signer layer`. From M5: `sanguine-harness check vectors/golden/ traces/ --coverage all`, and the `--signer layer` invocation stays. `node --test 'tests/harness/*.test.mjs'` runs the command lines that a report prints. `--tier` is taken from the plan in every invocation ([RFC-0016](RFC-0016-traces-and-differential-conformance.md#harness-contract)) | `traces`, `sanguine-spec` | `diff-report.json` | none |
| `wasm` | The build command of [RFC-0018](RFC-0018-wasm-abi-and-build.md#build); `node tools/wasm-host/surface.mjs`; `tools/vectors fetch` and `tools/vectors verify` for the subset of the plan; `node --test 'tools/wasm-host/*.test.mjs'`; `kat.mjs` on that subset; `check.mjs` on `vectors/golden/` and `traces` with the tier of the plan | `traces`, vector cache | `sanguine.wasm`, the job outputs `clang` and `wasm_ld` (version strings), `build.json` with the six members of [RFC-0020](RFC-0020-site-docs-and-playground.md#build-pipeline) | Vector cache |
| `bench` | `blood build sanguine.bench.main -o sanguine-bench`; `run.mjs` for both targets; `compare.mjs --cross`; `compare.mjs` against each baseline; `node --test 'bench/host/*.test.mjs'` | `sanguine.wasm`; the two version outputs of `wasm`, passed to `run.mjs` as `BENCH_CLANG` and `BENCH_WASM_LD` | `bench-native.json`, `bench-wasm32.json` | npm cache |
| `site` | `node site/stage.mjs`, which runs `blood map --sig`; `node site/build.mjs`; `tools/vectors fetch` and `tools/vectors verify` for the pull-request subset, which `playground.protocol` reads; `node --test 'site/tests/*.test.mjs'`; the browser tests | `sanguine.wasm`, `build.json`, benchmark documents, `axioms.json`, vector cache | `site-dist`; on plan `main` the Pages artefact | Vector cache, npm cache, browser cache keyed by the Playwright version |
| `deploy` | Identity check (below), `.github/scripts/deploy-identity`; publish the Pages artefact | Pages artefact, `build.json` of the `wasm` job | The deployed site | none |

All nine jobs of `ci.yml` are required status checks. `bench` fails on its gates and passes with
warnings on timing. A job that takes an artefact from another job runs even when that job failed
(`if: ${{ !cancelled() }}`) and fails if the artefact is missing: GitHub counts a skipped required
check as passed. Blood commands run with the global flag `--frozen` (listed in the toolchain's
help text). The CI skeleton issue ran the test `toolchain.lock_frozen` of
[RFC-0001](RFC-0001-toolchain-and-language-mapping.md#testing-strategy), which confirmed that the flag
rejects a lock-file change. The flag also refuses to download, so the setup action runs
`blood pkg fetch` first. `node --test` takes files or globs: given a directory, Node 24 tries to
load it as a module and fails. The tables of the `kat` and
`differential` summaries are rendered by `.github/scripts/summary.mjs`, a Node 24 script without
dependencies that takes one report document and prints Markdown. `lean` and `kat` each compare
their case counts with the lock file (rule KG-2 of
[RFC-0017](RFC-0017-kat-harness-and-vector-provenance.md#runners-and-report)), so the Lean and
Blood counts agree without an edge between the two jobs.

Exit codes of every gate and tool: 0 passed, 1 violation or mismatch, 2 could not run or usage
error ([04 — Error model](../spec/04-error-model.md#exit-codes-of-command-line-programs)). Two
tools split the last two differently, as that table records: `tools/vectors` exits 1 when a
download fails, and the site builder exits 1 for a missing or malformed input. For a
gate, exit 2 covers a missing tool, a missing or unreadable input, and toolchain output the script
cannot parse. A step treats 1 and 2 alike: the job fails (CI-3).

### Toolchain installation and pins

| Tool | Source | Pin | Verification |
|---|---|---|---|
| Blood | Release asset `blood-0.0.27-linux-x86_64.tar.gz` of the upstream tag `v0.0.27`; after three failed downloads, the same file from the mirror release `toolchain-0.0.27` of this repository ([RFC-0001](RFC-0001-toolchain-and-language-mapping.md#pins)) | The SHA-256 digests listed in RFC-0001, committed to `tools/pins/blood.sha256`, one line per archive in the format that `sha256sum -c` reads | `sha256sum -c --ignore-missing tools/pins/blood.sha256` on the downloaded archive before extraction (TC-2). The file also names the macOS archive; the command fails when it verifies no file. Then `tools/pins/check blood` (TC-1): the first line of `blood --version` begins with `blood `, the `toolchain` value of `workspace.blood` and a space. `BLOOD_TOOLCHAIN` and `BLOOD_TOOLCHAIN_AUTO` are not set |
| Lean | elan, then the toolchain named in `spec/lean-toolchain` | The elan release named in `.github/actions/setup-lean/action.yml`, with the SHA-256 of its installer archive in `tools/pins/elan.sha256`; `leanprover/lean4:v4.37.0` | `sha256sum -c` against `tools/pins/elan.sha256` before the installer runs; then `tools/pins/check lean` |
| Node.js | `actions/setup-node` | Major version 24; the exact version is printed in the log and recorded in benchmark documents | `node --version` |
| clang, `wasm-ld` | Runner image | LLVM 18 or later | `--version` of both in the log; exit 2 if either is missing |
| Node packages | `npm ci --ignore-scripts` in `bench/host/` and `site/` | Exact versions and lock files | Lock-file integrity hashes |
| Browser | `npx playwright install chromium` | Determined by the pinned Playwright version | Playwright's own checksum |
| Python | Runner image, `python3 -I` | 3.11 or later, standard library only | Used only by `kat` to regenerate the SHRINCS vectors of the plan's tier and compare bytes ([RFC-0017](RFC-0017-kat-harness-and-vector-provenance.md#shrincs-vectors)) |

The two setup actions are local composite actions in this repository,
`.github/actions/setup-blood` and `.github/actions/setup-lean`. Each reads its digest from
`tools/pins/` and holds none of its own, so a digest is recorded in one place. A checksum mismatch
deletes the downloaded file and fails the job; nothing is extracted or executed. Each action then
runs `tools/pins/check`, the version check of RFC-0001, with the name of the tool it installed,
because most jobs install one of the two toolchains. The Blood action ends with `blood pkg fetch`,
which downloads the packages named by `package.lock` and refuses one whose hash differs. The Blood action is where invariants TC-1
and TC-2 of RFC-0001 are asserted; their tests `toolchain.version_pin` and
`toolchain.archive_digest` are defined there. TC-4 is rule LP-1 of RFC-0015, checked by `axioms`.

The runner image provides `clang-18` and `wasm-ld-18`, both 18.1.3, as the Wasm spike of RFC-0018
recorded, so the `wasm` job installs nothing. If a later image lacks one of them, the job installs
the distribution packages for LLVM 18 and prints their versions.

### Supply-chain rules

| Id | Rule |
|---|---|
| SUP-1 | Every `uses:` reference to an action outside this repository is a 40-digit commit SHA followed by a comment with the version. Only actions published by GitHub are used: checkout, cache, upload-artifact, download-artifact, setup-node, upload-pages-artifact, deploy-pages |
| SUP-2 | The workflow check `.github/scripts/check-workflows`, a step of `gates`, fails when a `uses:` line under `.github/` is not a local path and has no 40-digit SHA |
| SUP-3 | Workflows declare `permissions: contents: read`. Only `deploy` receives more. `ci.yml` uses no secret, and `pull_request_target` is never used, so a pull request from a fork runs with a read-only token |
| SUP-4 | Everything downloaded is verified by SHA-256 before use: the Blood archive against `tools/pins/blood.sha256`, the elan installer against `tools/pins/elan.sha256`, every vector file against the lock file |
| SUP-5 | No step pipes a download into a shell |
| SUP-6 | A cache is an optimisation. Cached vectors are re-verified with `tools/vectors verify` after restore; cached toolchains are re-verified by version |
| SUP-7 | Artefacts are consumed only inside the workflow run that produced them |

### Gate scripts

Gates are POSIX shell or Node 24 scripts without dependencies. Each accepts `--root DIR` (default:
the repository root) and follows the exit codes above. A gate prints one violation per line on
standard error as `path:line: gate: message`. The message starts with the rule id where the rule
has one, for example `pkg/sanguine/hash/x.blood:3: zero-unsafe: ZU-1 token std.Unsafe`. `line` is
0 when the violation has no line (a dependency edge, a missing name), and `path` is `.` when the
violation concerns the pull request as a whole. Rule data lives in plain files next to the
script, so that a rule change is a visible diff.

Each rule is defined once, by the owner named in the second column. This table fixes the input,
the rule data and the job of every gate.

| Gate | Rules and owner | Input and rule data | Job |
|---|---|---|---|
| `zero-unsafe` | ZU-1 to ZU-8 ([RFC-0002](RFC-0002-workspace-layout-and-zero-unsafe-policy.md#zero-unsafe-policy)). ZU-6 is LAY-3; ZU-8 is the scrub witness of [RFC-0004](RFC-0004-wholeblood-and-dialysis.md#how-tests-observe-wiping) | Tracked `.blood` files and `package.blood` manifests under the workspace member directories `pkg/`, `bench/` and `examples/`. `tests/negative/` and `tests/gates/` are out of scope, because they hold forbidden tokens on purpose. In summary: forbidden tokens outside and inside `pkg/sanguine/wasm/` (ZU-1, ZU-2); manifest keys and capability sets (ZU-3 to ZU-5); `std.crypto.` in non-test files (ZU-6); the one home of the wipe primitive (ZU-7); the witness (ZU-8). The scans do not parse: a token in a comment or a string also fails | `gates` |
| `layering` | LAY-1 and LAY-2 by the procedure of [RFC-0002](RFC-0002-workspace-layout-and-zero-unsafe-policy.md#tiers-and-the-layering-gate); from M3 also GA-2 to GA-5 ([RFC-0006](RFC-0006-assay-rejection-service.md#keeping-decapsulation-and-verification-away-from-the-service)) | `blood --json map --deps` (folder edges and cycles) and the non-test files of tier 0 and tier 1 folders. The permitted edges are data in `tools/gate/layering.rules`, a transcription of the tier table. A cycle among `marrow`, `pulse` and `clot` is allowed; a cycle that contains a folder outside tier 2 fails. The textual check of LAY-2 (step 4) belongs to this gate. GA-2 to GA-5 are token scans of the non-test files of the library package (`pkg/sanguine/` outside `assay/harness/` and `wasm/`); they join the gate in the pull request that adds the first `Assay.reject` call site | `gates` |
| `signatures` | This RFC: items (a) to (d). GA-1 (RFC-0006) is item (a) applied to the rows that RFC names | `blood --json map --sig`. (a) For every row of `tools/gate/signatures.expected`, a transcription of [02 — Public API](../spec/02-public-api.md#capability-rows), the function exists and its type bounds, `needs` set and `fails` set are equal to the row; a row enters the file in the pull request that adds its function. A row whose name has `*` covers a group. (b) Every `pub fn` of `marrow`, `pulse`, `clot`, `assay`, `dialysis` is covered by a row. (c) No function of a tier 0 or tier 1 namespace has a `needs` clause in the listing. This repeats LAY-2 on compiler output and catches a clause that the text scan of `layering` missed because of its layout; the listing has public functions only, so the scan covers the private ones. (d) Every `fails` set on the facade is a subset of `assay.Rejected`, `marrow.Error`, `sanguine.Fault` (EM-1) | `gates` |
| `visibility` | BR-1 and BR-2 ([RFC-0002](RFC-0002-workspace-layout-and-zero-unsafe-policy.md#visibility-and-bridge-blocks)); OT-1 ([06 — Security](../spec/06-security.md#one-time-material)) by items (a) and (b) of this RFC; EN-1 and CO-1 ([RFC-0013](RFC-0013-veinstate-and-safe-fallback.md)) | See [Visibility checks](#visibility-checks) | `gates` |
| `division` | CT-2 ([06 — Security](../spec/06-security.md#side-channels)) by this RFC | Non-test `.blood` files under `pkg/sanguine/ntt/`, `mlkem/`, `mldsa/`. After removal of `//` comments, a line that contains `/` or `%` is a hit. A hit is allowed only if the pair of path and trimmed line is in `tools/gate/division.allow`, where each entry states why its operands are public. An entry that matches no line is a violation, and so is an entry for a path under `pkg/sanguine/ntt/` (RA-2 of [RFC-0008](RFC-0008-ring-arithmetic-and-ntt.md#invariants)) | `gates` |
| `axioms` | AX-1, AX-2 and LP-1 by the three layers of [RFC-0015](RFC-0015-lean-spec-architecture-and-proofs.md#axiom-policy-and-gate) | `spec/`. This RFC adds the report: on success the gate writes `axioms.json`, an array with one object of members `name` and `axioms` per required theorem, in the order of the theorem table | `lean` |
| `spec-lock` | SL-1 to SL-4 ([Change isolation](#change-isolation)) | Labels from `$GITHUB_EVENT_PATH`; changed paths from `git diff --name-only --no-renames` between the merge commit that the workflow checks out and its first parent, the base; `--paths FILE` replaces them in self-tests | `gates` |
| `negative` | NEG-1 to NEG-4 ([RFC-0002](RFC-0002-workspace-layout-and-zero-unsafe-policy.md#negative-compile-fixtures)) | Directories `tests/negative/<name>/`; see [Negative compile fixtures](#negative-compile-fixtures) | `negative` |
| `release` | REL-1 and REL-3 ([RFC-0022](RFC-0022-versioning-licensing-and-release-policy.md)) | Manifests and changelog; this RFC only runs the default mode in `gates` | `gates` |

`layering`, `signatures` and `visibility` accept `--map FILE`, the saved output of the
`blood --json map` call they would make, which is how most of their self-tests run. Self-test
fixtures live in `tests/gates/<gate>/`. `tests/gates/run [GATE...]` executes the named gates
against their fixtures and compares the exit code and the first violation line. Without arguments
it covers every gate except `axioms`, whose fixtures need the Lean toolchain: `gates` runs it
without arguments and `lean` runs `tests/gates/run axioms`.

### Visibility checks

`tools/gate/visibility` reads the non-test files of the library package (files under
`pkg/sanguine/` outside `assay/harness/` and `wasm/`) and the listing of `blood --json map --outline`,
which has the private functions too; that of `--sig` has the public ones only.
For EN-1 it also reads the non-test `.blood` files of the other workspace members. It has three
rule files in `tools/gate/`.

| File | Content |
|---|---|
| `visibility.private` | Qualified names that must exist and must not be `pub`: the kernels covered by OT-1, named by [RFC-0011](RFC-0011-slh-dsa.md) and [RFC-0012](RFC-0012-shrincs-baseline.md). An engine issue adds its names in the pull request that adds the functions |
| `visibility.allow` | Exceptions, one per line, each with its reason. Kind `sign`: a public function of `sanguine.slhdsa`, `sanguine.shrincs` or their sub-namespaces whose name contains the word `sign` (OT-1 (b)). Kind `enroll`: a file outside key generation that may call `VeinState.enroll` (EN-1); its reason names the RFC section that permits the call |
| `visibility.bridges` | Bridge blocks, one per line: file, namespace, function names (BR-2). An entry enters the file in the pull request that adds its block; two of the three entries of BR-3 arrive in M3, and that of `structure_bytes` with the body of `keygen_vein` in M5 |

| Check | What the gate requires | A violation names |
|---|---|---|
| Home rule, BR-1 | A `namespace` line for `sanguine.<x>` or one of its sub-namespaces appears only in a file under `pkg/sanguine/<x>/`, and `namespace sanguine` only in `pkg/sanguine/fault.blood`, unless the pair of file and namespace is an entry of `visibility.bridges` | File and line |
| Bridge blocks, BR-2 | A bridge block runs from its `namespace` line to the next `namespace` line or the end of the file. Every item declared in it is a `priv fn` whose name its entry lists, and every listed name is declared. An entry that matches no block is a violation. That each body is one call or one constructor expression stays a review item | File, line, function |
| Private kernels, OT-1 (a) | Every name in `visibility.private` exists in the listing and is not `pub`. A missing name is a violation, so a rename cannot drop coverage | Name |
| Signing names, OT-1 (b) | No `pub fn` of `sanguine.slhdsa`, `sanguine.shrincs` or their sub-namespaces has the word `sign` in its name unless `visibility.allow` lists it; an entry without such a function is a violation. Words are the parts of a name between underscores: `sign_stateless` matches, `signature_len` does not | Name and file |
| Enrolment call site, EN-1 | In the non-test `.blood` files of every workspace member (`pkg/`, `bench/`, `examples/`), the token `VeinState.enroll(` occurs in no file other than these: the file that declares `keygen_vein` of `sanguine.marrow`, where it occurs at most once; a file that `visibility.allow` lists under `enroll`. An entry whose file holds no such token is a violation | File and line of each call site in excess; a stale entry |
| Co-location, CO-1 | A row `sign_stateful` of `sanguine.shrincs` has the file `pkg/sanguine/clot/vein_seal.blood`. `seal_vein` of `sanguine.clot`, when listed, has the same file. The token `sign_stateful(` occurs in no other scanned file. That the name exists and is not `pub` is OT-1 (a): it is an entry of `visibility.private` | Name and file |

Both checks hold before the functions exist and after, so the gate needs no switch: it arrives in
M3, `seal_vein` and its stand-in kernel arrive in the same milestone, and the body of `keygen_vein`
in M5. EN-1 is an upper bound for that reason. That `keygen_vein` makes the call is the test
`signer.enrol_answers` of [RFC-0013](RFC-0013-veinstate-and-safe-fallback.md#testing-strategy).

EN-1 is scanned in every workspace member because `enroll` is an operation of a public service,
which a file of any package can call. The list under `enroll` holds two entries when 0.1 is
complete, and each enters with its file. The first is the file of the conformance harness that
replays signer scripts and `shrincs.sign` records (M3): it enrols on purpose, to observe the
enrolment answer and to place an imported key at a chosen counter, which
[RFC-0013](RFC-0013-veinstate-and-safe-fallback.md#enrolment) permits to the harness alone
([RFC-0016](RFC-0016-traces-and-differential-conformance.md#signer-scripts)). The second is
`pkg/sanguine/wasm/abi/journal.blood`. The session journal of the Wasm
package is a layer of the service: it forwards `enroll` to the volatile layer, and it repeats a
recorded enrolment when an export rebuilds the store
([RFC-0018](RFC-0018-wasm-abi-and-build.md#counter-store-persistence)). Both repeat a call that
`keygen_vein` made in the same session, with the same key and capacity. No export of the Wasm
package enrols a key on its own, and neither does the benchmark runner. A
program that generates its key through `marrow.keygen_vein` and positions the store with
`VolatileControl.seek` makes no call of its own and needs no entry; the Wasm host replays
`shrincs.sign` records that way, with `sg_keygen_vein` and `sg_vein_fault`
([RFC-0016](RFC-0016-traces-and-differential-conformance.md#wasm-replay)). A further entry is a
change to the gate surface ([Branch protection](#branch-protection)): it enters in the pull
request that adds the call site, and its reason names the RFC section that permits the call.

### Change isolation

| Rule | A pull request violates it when | Enforced by | Violation line |
|---|---|---|---|
| SL-1 | It has the label `optimization` and a changed path under `spec/` or `vectors/golden/` | `spec-lock` | `<path>:0: spec-lock: SL-1 optimization pull request modifies the specification` |
| SL-2 | It has a changed path under `spec/` or `vectors/golden/` and lacks the label `spec-change` | `spec-lock` | `<path>:0: spec-lock: SL-2 change needs the label spec-change` |
| SL-3 | It has the label `spec-change` and a changed path under `pkg/` that is not a `*_tests.blood` file | `spec-lock` | `<path>:0: spec-lock: SL-3 spec-change pull request modifies library code` |
| SL-4 | It has both labels | `spec-lock` | `.:0: spec-lock: SL-4 labels optimization and spec-change are exclusive` |
| SL-5 | A file under `vectors/golden/` differs from what `sanguine-spec golden` writes from the same tree: golden files change only by regeneration | The regeneration diff of the `lean` job, not the script | The diff, in the job log |

The five rules are defined here and cited by
[RFC-0016](RFC-0016-traces-and-differential-conformance.md#change-isolation) and
[RFC-0022](RFC-0022-versioning-licensing-and-release-policy.md). On an event that is not a pull
request the gate exits 0 with a notice, because `main` receives only merged pull requests. The
workflow re-runs when a label is added or removed. Together with the `differential` job on every
commit, the rules implement PRD FR8: an optimisation cannot change the oracle it is checked
against, a golden file cannot be edited by hand, and a specification change cannot be mixed with
the implementation change that would make it pass. The labels are applied by the maintainer; an
unlabelled pull request that touches `spec/` or `vectors/golden/` fails SL-2, so forgetting a
label cannot open the lock.

### Negative compile fixtures

[RFC-0002](RFC-0002-workspace-layout-and-zero-unsafe-policy.md#negative-compile-fixtures) owns the
mechanism of `tools/gate/negative`: the package form, rules NEG-1 to NEG-4, the procedure and its
messages. In short, a fixture is a directory `tests/negative/<name>/` with `package.blood` and
`case.blood`, and the first line of `case.blood` is the marker `// expect: <code>`. The gate checks
the library first as a control, then places each fixture alone in a scratch workspace with members
`["pkg/**", "neg/*"]`. A fixture passes if and only if `blood --json check` reports `ok: false` and
every diagnostic carries the expected code (NEG-3). The messages `misuse accepted`,
`wrong diagnostic`, `malformed fixture` and `control failed` are violations and exit 1; exit 2 is
left for a gate that could not run.

This RFC fixes the job (`negative`, a required check from M0), its summary (one line per fixture
with the expected and the observed code) and the index below.

The fixtures that [07 — Testing strategy](../spec/07-testing-strategy.md#named-tests) names:

| Fixture | Violating construct | Expected code | Guarantee | Listed by |
|---|---|---|---|---|
| `linear_unconsumed_secret_key` | A `SecretKey` that goes out of scope without `retire` | `linear_not_consumed` | FR2 | RFC-0004 |
| `linear_unconsumed_shared_secret` | A `SharedSecret` dropped | `linear_not_consumed` | FR2 | RFC-0004 |
| `linear_unconsumed_wholeblood` | A `WholeBlood` dropped | `linear_not_consumed` | FR2 | RFC-0004 |
| `profile_mix_key_ciphertext` | `pulse.absorb` with an ML-KEM-768 key and an ML-KEM-512 ciphertext | `type_mismatch` | FR4, SP-2 | RFC-0003 |
| `kem_on_signature_profile` | `pulse.transfuse` with an ML-DSA key | `trait_impl` | FR4 | RFC-0003 |
| `seal_on_shrincs_profile` | `clot.seal` with a SHRINCS key | `trait_impl` | FR3, OT-2 | RFC-0003 |
| `keygen_on_shrincs_profile` | `marrow.keygen` with a SHRINCS profile | `trait_impl` | FR3 | RFC-0003 |
| `absorb_calls_assay` | A copy of `absorb` that calls `Assay.reject` without declaring `needs` | `service_wiring` | FR5, AS-3 | RFC-0001 |

The complete set is every directory under `tests/negative/`. Each fixture is listed with its
expected code by the RFC that owns the guarantee: language canaries in
[RFC-0001](RFC-0001-toolchain-and-language-mapping.md#testing-strategy), capabilities and
namespaces in [RFC-0002](RFC-0002-workspace-layout-and-zero-unsafe-policy.md#testing-strategy),
profile dispatch in [RFC-0003](RFC-0003-profile-dispatch.md#compile-time-guarantees), linear
secrets in [RFC-0004](RFC-0004-wholeblood-and-dialysis.md#what-the-compiler-enforces), leaf
tokens and the stateful kernel in
[RFC-0013](RFC-0013-veinstate-and-safe-fallback.md#testing-strategy). Adding a compile-time
guarantee means adding a row there and a directory here; the gate does not change.

### Branch protection

| Setting on `main` | Value |
|---|---|
| Changes | Pull requests only; administrators included |
| Required status checks | `lean`, `blood`, `gates`, `negative`, `kat`, `differential`, `wasm`, `bench`, `site`; the branch must be up to date with `main` |
| History | Linear; squash or rebase merges |
| Force pushes and deletion | Forbidden |
| Required approvals | 0 (one maintainer); the checks are the review of record |

A check becomes required in the pull request that adds its job
([Migration / Rollout](#migration--rollout)). The one exception is `lean`: its `axioms` step is
red until the last required theorem lands, and the job becomes required in that pull request
([RFC-0015](RFC-0015-lean-spec-architecture-and-proofs.md#migration--rollout)). A pull request
that deletes a job cannot merge, because its required check never reports. A pull request that
changes `.github/`, `tools/gate/`, `tests/gates/` or `tests/negative/` gets a line "gate surface
changed" with the file list in the `gates` summary, so that a weakened gate is seen in review.

### Flake policy

- `lean`, `gates`, `negative`, `kat`, `differential` and the parity steps of `wasm` are never
  retried automatically and never marked `continue-on-error`.
- A test that fails without a code change is a defect with an issue. It may be quarantined only
  with a link to that issue, and never if it is a conformance, differential, gate or proof check.
- No list of expected failures exists.
- Steps that only download (toolchain, vectors, packages, browser) retry up to three times inside
  the step. Their results are verified by hash, so a retry cannot change an outcome.
- A manual re-run of a failed job is recorded with a comment that links the issue.

### Time budgets

Targets, not gates ([08 — Performance budget](../spec/08-performance-budget.md#ci-time-budgets)):
a pull-request run completes in 30 minutes, the nightly run in 180 minutes, a cold `lake build` in
15 minutes. Jobs carry `timeout-minutes` of 60 on pull requests and `main`, and 360 on the nightly
run; these values stop a hung job and say nothing about performance. When a target is missed,
cases move from the pull-request subset to the nightly set in the lock file or the benchmark
catalogue; a case is never removed from both.

### Nightly workflow

The nightly run executes `ci.yml` with plan `nightly`: every vector file, every golden file, the
nightly differential case counts with four fresh seeds, the long no-trap fuzz run, the
full benchmark plan, and the regeneration of the checker input from the Lean cost model
([RFC-0014](RFC-0014-shrincsplus-profile-slot-and-checker.md#checker)). A failed nightly run is
triaged in an issue before further merges that touch the failing area. A release needs a green
nightly run on the release commit, started with `workflow_dispatch` and `ref`
([RFC-0022](RFC-0022-versioning-licensing-and-release-policy.md)).

### Deployment gate

`deploy` runs only when all of the following hold: the event is a push to `main` or a manual
dispatch on `main`; every job of the `ci.yml` call succeeded; and the identity check passes. The
identity check reads the Pages artefact and requires `data/build.json` to name the commit being
deployed and the SHA-256 of `wasm/sanguine.wasm` to equal both that file's `wasm_sha256` and the
`wasm_sha256` of the `build.json` artefact that the `wasm` job of the same run uploaded (success
criterion SC-10; SITE-1 of
[RFC-0020](RFC-0020-site-docs-and-playground.md#invariants)). Deployments are serialised by a
concurrency group and use the `github-pages` environment.

### Invariants

| Id | Invariant |
|---|---|
| CI-1 | Nothing reaches `main` without all nine required checks passing on the merged state |
| CI-2 | Nothing is deployed unless every job passed on exactly that commit of `main` |
| CI-3 | Gates fail closed: exit codes 1 and 2 both fail the job |
| CI-4 | Conformance, differential, gate and proof checks are never retried automatically, skipped by path, or allowed to fail |
| CI-5 | Code from outside the repository enters the pipeline only when pinned by hash (SUP-1, SUP-4) |
| CI-6 | The pull-request workflow holds no secret and no write permission |
| CI-7 | Every check that the pull-request plan omits runs in the nightly plan |

### Failure modes

| Failure | Detection | Response |
|---|---|---|
| Archive or installer checksum differs | Setup action | Job fails before extraction; the cache entry is deleted |
| The upstream release asset cannot be downloaded | Setup action, three attempts | The action takes the same file from the mirror release `toolchain-0.0.27`; the digest check is unchanged |
| Installed Blood version differs from `workspace.blood` | Version step | Job fails before building |
| Vector download fails or a file hash differs | `tools/vectors fetch` | Three attempts, then the job fails; no test runs on a partial set |
| A gate cannot run (missing tool, unreadable input) | Exit 2 | Job fails; the message names the cause |
| Label combination violates the lock | `spec-lock` | `gates` fails with the SL message; fixing the label re-runs the workflow |
| Required artefact of an upstream job is missing | Download step | Job fails |
| Runner image lacks clang or `wasm-ld` | Version step | `wasm` fails with exit 2 |
| Fresh differential seed finds a mismatch | `differential` | Job fails; the summary prints the seed and the reproduction command; the seed is added to the fixed set by the fix |
| Nightly run fails | Workflow result | Issue; releases blocked until a green run |
| Identity check fails in `deploy` | Hash comparison | Nothing is published |
| GitHub Actions unavailable | No check reports | Nothing merges and nothing deploys |

## Alternatives Considered

| Alternative | Why considered | Why rejected |
|---|---|---|
| One workflow with a final `deploy` job guarded by a branch condition | One file | The pull-request workflow would declare Pages permissions; a reusable workflow keeps them out of it |
| Path filters that skip jobs | Shorter runs for documentation changes | A skipped required check needs special handling, and a wrong filter skips a gate silently |
| Reading labels with `pull_request_target` | Works for forks with write-scoped tokens | Runs untrusted code with a privileged token |
| Enforcing the spec lock with separate branches or path ownership | No labels | Ownership needs a second reviewer; a label states intent and is checked mechanically |
| A container image with all tools | One pull instead of several installs | One more artefact to build, pin and trust; reconsidered if installation dominates run time |
| Third-party setup actions for Blood and Lean | Less shell code | More code to pin and review than a download with a checksum |
| Automatic retry of failed jobs | Hides infrastructure noise | Also hides nondeterministic defects, which in this project are the interesting ones |
| A matrix over macOS and arm64 | Finds platform defects | Multiplies run time; 0.1 targets one native platform in CI and Wasm |
| Parsing Blood in the text-scan gates | No false positives from comments | A parser is a larger trusted component than a token scan; strictness is acceptable |
| Caching Blood build outputs | Faster jobs | A stale cache in a pre-alpha toolchain could mask a failure; revisited if the time target is missed |

## Drawbacks

- Every job runs on every pull request, including documentation changes.
- The pull-request workflow file comes from the pull request. Required check names and the "gate
  surface changed" notice mitigate this; review is still needed.
- Text-scan gates reject forbidden tokens in comments and cannot see a division hidden behind a
  helper in another namespace. CT-1, CT-3 and CT-4 remain review items.
- The spec lock depends on labels that only the maintainer can set.
- Defects that only the nightly plan can find are reported up to a day late.
- The pipeline is specific to GitHub Actions and to one runner image.
- Five rule files (`division.allow`, `layering.rules`, `visibility.private`, `visibility.allow`,
  `visibility.bridges`) and one transcription (`signatures.expected`) must be kept in step with
  the specification.

## Migration / Rollout

| Step | Milestone | Jobs and gates added, each required from that pull request on |
|---|---|---|
| 1 | M0 | `blood` on the empty workspace; the Blood setup action; `gates` with `zero-unsafe` (ZU-1 to ZU-7), `spec-lock`, `release`, the workflow check and the gate self-tests; `negative` with the fixtures that need no library type: the ten canaries of RFC-0001, written with local stand-in types, and the four capability fixtures of RFC-0002; branch protection; the Wasm link spike as a non-required job |
| 2 | M1 | `lean`: the Lean setup action, the package skeleton, `axioms` with its self-tests, golden generation and the regeneration diff (SL-5). The job is red until the last required theorem lands and becomes required then ([RFC-0015](RFC-0015-lean-spec-architecture-and-proofs.md#migration--rollout)) |
| 3 | M2 | `kat` for hash vectors; `differential` and `wasm` for hash and NTT trace points, and `kat.mjs` in `wasm` on the six hash directories its exports cover; `layering`; `division`; the scrub witness (ZU-8) in `zero-unsafe` ([RFC-0004](RFC-0004-wholeblood-and-dialysis.md#migration--rollout)) |
| 4 | M3 | Typing and dispatch fixtures added to `negative`; `signatures`, with the GA-1 rows; `visibility`; GA-2 to GA-5 in `layering` |
| 5 | M4 | `kat` for the three FIPS schemes; Lean known-answer run in `lean`; the fuzz step of `blood`; `nightly.yml` |
| 6 | M5 | SHRINCS vectors and the checker in `kat`; the nightly regeneration of the checker input in `lean`; `differential` complete: every suite, signer scripts with the real engine, the fresh seeds, coverage `all` |
| 7 | M6 | `bench`, `site`, `pages.yml` with `deploy` |

`pages.yml`, `deploy` and a `site` job without browser tests arrive before M6, for the interim site of
[RFC-0020](RFC-0020-site-docs-and-playground.md#migration--rollout). `deploy` needs every job that exists.

A gate is added together with its self-test fixtures. A job is never added in a state where it
passes because its inputs do not exist yet. Between M2 and M5 the `differential` and `wasm` jobs
replay the suites that
[RFC-0016](RFC-0016-traces-and-differential-conformance.md#migration--rollout) has bound at each
milestone. The Wasm host replays signer scripts in mode `seal` only, so the `wasm` job replays
the `signer` suite from M5. `nightly.yml` arrives at M4 because the full vector sets of the FIPS schemes are too
slow for a pull request and that milestone's exit criterion needs them.

## Testing Strategy

Gate self-tests run through `tests/gates/run`; workflow tests are static checks made by
`.github/scripts/check-workflows` in `gates`; `ci.summary.render` runs with
`node --test '.github/scripts/*.test.mjs'` in the same job. Each test name is defined once in the corpus, by
the RFC that owns the rule. The table holds the tests this RFC defines. Defined elsewhere:

- [RFC-0002](RFC-0002-workspace-layout-and-zero-unsafe-policy.md#testing-strategy):
  `workspace.*`, every `gate.zero_unsafe.*` test except the two of RFC-0004,
  `gate.layering.clean`, `gate.layering.edges`, `gate.layering.test_files`,
  `gate.layering.store_ignored`,
  `gate.layering.needs_in_engine`, `gate.visibility.foreign_block` (BR-1),
  `gate.negative.fixtures` and `gate.negative.control`.
- [RFC-0004](RFC-0004-wholeblood-and-dialysis.md#testing-strategy):
  `gate.zero_unsafe.scrub_witness` and `gate.zero_unsafe.scrub_witness_detects` (ZU-8).
- [RFC-0006](RFC-0006-assay-rejection-service.md#testing-strategy): `gate.layering.assay_rules`
  (GA-2 to GA-5).
- [RFC-0015](RFC-0015-lean-spec-architecture-and-proofs.md#testing-strategy): the six tests of
  the `axioms` layers.
- [RFC-0016](RFC-0016-traces-and-differential-conformance.md#testing-strategy):
  `trace.golden.regeneration` (SL-5).
- [RFC-0001](RFC-0001-toolchain-and-language-mapping.md#testing-strategy):
  `toolchain.version_pin`, `toolchain.archive_digest`, `toolchain.lock_frozen` and
  `lean.core_only`.
- [RFC-0022](RFC-0022-versioning-licensing-and-release-policy.md#testing-strategy):
  `release.gate.*`.

| Test | Input | Expected |
|---|---|---|
| `gate.signatures.rows` | Captured maps: `pulse.absorb` with `needs { Assay }`; a new `pub fn` in `clot` without a row; a `needs` clause in `mlkem`; a facade `fails` set with a fourth type | Exit 1 naming the row; exit 1 naming the function; exit 1 naming LAY-2; exit 1 naming EM-1 |
| `gate.visibility.kernels` | Captured maps: a listed kernel marked `pub`; a listed name absent; an unlisted `pub fn sign_stateless` in `sanguine.shrincs.derand`; the same function listed in `visibility.allow` beside a `pub fn signature_len` | Exit 1 naming OT-1 in the first three; exit 0 |
| `gate.visibility.bridge_block` | Trees: a listed block holding its one `priv fn`; the same block with a `pub fn`; with a `priv fn` its entry does not list; an entry of `visibility.bridges` with no block | Exit 0; exit 1 naming BR-2 in the other three |
| `gate.visibility.enroll_call_site` | Trees and captured maps: one call, in the file that declares `keygen_vein`; a second call in a `clot` file; a call in a file of `pkg/sanguine/wasm/` other than `journal.blood`; a call under `bench/`; further calls only in a `*_tests.blood` file and in a file listed under `enroll`; the same tree without that entry; an `enroll` entry whose file holds no call; no call at all; one call while the map lists no `keygen_vein` | Exit 0; exit 1 naming EN-1 and the second site; exit 1 naming EN-1; exit 1 naming EN-1; exit 0; exit 1 naming EN-1 and the unlisted file; exit 1 naming EN-1 and the stale entry; exit 0; exit 1 naming EN-1 |
| `gate.visibility.co_location` | Captured maps and trees: `sign_stateful` in `pkg/sanguine/clot/vein_seal.blood` beside `seal_vein`; the same row under `pkg/sanguine/shrincs/`; `seal_vein` in another file of `clot`; a call of `sign_stateful` in a second library file; neither function listed | Exit 0; exit 1 naming CO-1 in the next three; exit 0 |
| `gate.division.operators` | `let r = a % q` on line 7 of an `mlkem` file; the same line allowlisted; an allowlist entry with no matching line; an allowlist entry for a file under `pkg/sanguine/ntt/`; a line with only a `//` comment | Exit 1 with a line that begins `pkg/sanguine/mlkem/x.blood:7: division: CT-2`; exit 0; exit 1; exit 1 naming RA-2; exit 0 |
| `gate.axioms.report` | The gate on a package that passes | Exit 0; `axioms.json` has one object per required theorem, in table order, each `axioms` list a subset of AX-1 |
| `gate.spec_lock.matrix` | Event files and path lists: (1) `optimization` with `spec/A.lean`; (2) `optimization` with `vectors/golden/x.ndjson`; (3) no label with `spec/A.lean`; (4) no label with `vectors/golden/x.ndjson`; (5) `spec-change` with `spec/A.lean` and `pkg/sanguine/ntt/ntt.blood`; (6) `spec-change` with `spec/A.lean` and `pkg/sanguine/ntt/ntt_tests.blood`; (7) `optimization` with only `pkg/` paths; (8) both labels; (9) a push event; (10) an unreadable event file | (1) and (2): 1 with an SL-1 line; (3) and (4): 1 with an SL-2 line; (5): 1 with an SL-3 line; (6) and (7): 0; (8): 1 with the SL-4 line; (9): 0 with a notice; (10): 2. Case (4) is the test `golden.unchanged_without_label` of RFC-0022 |
| `gate.exit_codes` | Every gate with `--root` pointing to a missing directory; `layering`, `signatures` and `visibility` with `--map` naming a file that is not JSON | Exit 2 in every case |
| `ci.pins` | Workflow fixtures with `uses: actions/checkout@v4`; with a 40-digit SHA; with a local path | Fails naming SUP-2; passes; passes |
| `ci.workflow.shape` | The workflow files and the local actions | `ci.yml` grants only `contents: read`, names no secret, and has no `pull_request_target`, no path filter and no `continue-on-error` (SUP-3, CI-4, CI-6); `pages.yml` has no `pull_request` trigger and `deploy` needs the `ci.yml` call; no step pipes a download into a shell (SUP-5); no artefact download names another run (SUP-7); every job has `timeout-minutes` |
| `ci.summary.render` | `summary.mjs` on a `sanguine.kat-report/v1` document with one failure; on a `sanguine.diff-report/v1` document with one mismatch; on the first document again | Markdown with the parameter set, group, case and first differing offset; Markdown with the seed and the `reproduce` command; output identical to the first |
| `ci.deploy.identity` | Pages artefact whose `build.json` names another commit; whose module hash differs | `deploy` fails in both cases; nothing is published |

## Open Questions

| Id | Question | Owner | Resolution path |
|---|---|---|---|
| OQ-6 | What is the cadence for moving past Blood 0.0.27? | AbdelStark | Decided under [RFC-0001](RFC-0001-toolchain-and-language-mapping.md#migration--rollout) at each milestone exit. For this RFC a pin change is one pull request that follows that procedure: it updates `workspace.blood`, `package.lock` and `tools/pins/blood.sha256`, passes every job, and re-records the benchmark baselines (BL-4 of RFC-0019) |

## References

- PRD section 3, FR1, FR5, FR6, FR8, FR10; section 5, M5 and M6; section 6 (noisy runners).
- [01 — Architecture](../spec/01-architecture.md#library-layering),
  [02 — Public API](../spec/02-public-api.md#capability-rows),
  [05 — Observability](../spec/05-observability.md#ci-job-summaries),
  [06 — Security](../spec/06-security.md#supply-chain),
  [07 — Testing strategy](../spec/07-testing-strategy.md),
  [08 — Performance budget](../spec/08-performance-budget.md#ci-time-budgets).
- [RFC-0001](RFC-0001-toolchain-and-language-mapping.md),
  [RFC-0002](RFC-0002-workspace-layout-and-zero-unsafe-policy.md),
  [RFC-0003](RFC-0003-profile-dispatch.md), [RFC-0004](RFC-0004-wholeblood-and-dialysis.md),
  [RFC-0006](RFC-0006-assay-rejection-service.md),
  [RFC-0013](RFC-0013-veinstate-and-safe-fallback.md),
  [RFC-0014](RFC-0014-shrincsplus-profile-slot-and-checker.md),
  [RFC-0015](RFC-0015-lean-spec-architecture-and-proofs.md),
  [RFC-0016](RFC-0016-traces-and-differential-conformance.md),
  [RFC-0017](RFC-0017-kat-harness-and-vector-provenance.md),
  [RFC-0018](RFC-0018-wasm-abi-and-build.md), [RFC-0019](RFC-0019-benchmark-harness-and-schema.md),
  [RFC-0020](RFC-0020-site-docs-and-playground.md),
  [RFC-0022](RFC-0022-versioning-licensing-and-release-policy.md).
- GitHub Actions documentation: reusable workflows, permissions for the `GITHUB_TOKEN`, security
  hardening (pinning actions to a full-length commit SHA), deployment to GitHub Pages.
