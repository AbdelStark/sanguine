# RFC-0002: Workspace Layout and Zero-Unsafe Policy

- Status: Accepted
- Authors: AbdelStark
- Created: 2026-12-30
- Target milestone: v0.1-M0 Foundations

## Summary

The repository is one Blood workspace of five packages, one Lean package, and plain directories
for vectors, compile fixtures, tools, site sources and documents. The library is a single package,
`sanguine`, with no host capability and no `ffi` manifest key. Its namespaces form three tiers
with a fixed set of permitted dependencies. Exactly one package, `sanguine.wasm`, declares foreign
symbols, and it links no C code. This RFC fixes the tree, every manifest, the tier rules, the
zero-unsafe policy, the capability set of each package, and the rules the mechanical gates
enforce.

## Motivation

- PRD section 4 lists modules, PRD section 3 FR6 requires a library that builds without
  `std.Unsafe` or C bindings, and FR1 requires capability-free code to be recognisable. All three
  are statements about where code lives and what a manifest grants.
- The compiler enforces less than a reader would assume. Three facts were established with Blood
  0.0.27: a package without `ffi` may declare an `extern service` or an `@export` function and
  still pass `blood check`; `priv` makes an item visible in the declaring file and in every block
  of the declaring namespace, and any file of the package may open a block of any namespace of
  that package; a local package that omits `caps` has all host access. Each fact needs a rule
  that a script can check.
- Twenty later RFCs and every issue refer to paths. The paths must not move.

## Goals

- G1. A tree and a set of manifests that are final in shape from the first commit.
- G2. PRD FR6 checked mechanically on every pull request.
- G3. Tier dependencies and the purity of tiers 0 and 1 checked mechanically.
- G4. The smallest capability set per package, stated in one table.
- G5. One fixture format for every compile-time guarantee in the corpus.
- G6. Repository hygiene files that match the layout.

## Non-Goals

- The internal layout of the Lean package ([RFC-0015](RFC-0015-lean-spec-architecture-and-proofs.md)).
- Export signatures of the Wasm module ([RFC-0018](RFC-0018-wasm-abi-and-build.md)).
- The wiring of gates into CI jobs ([RFC-0021](RFC-0021-ci-gates-and-change-isolation.md)). This
  RFC states the rules; that RFC states when they run.
- Licence and policy files ([RFC-0022](RFC-0022-versioning-licensing-and-release-policy.md)).

## Proposed Design

### Decisions

| # | Decision |
|---|---|
| 1 | One workspace; members `["pkg/**", "bench", "examples"]`; toolchain pin in `workspace.blood` ([RFC-0001](RFC-0001-toolchain-and-language-mapping.md)). |
| 2 | One library package, `sanguine`, with one folder per namespace. The harness and the Wasm ABI are separate packages nested under it, and the parts of the Wasm ABI without an export are a package of their own ([RFC-0018](RFC-0018-wasm-abi-and-build.md#package-and-manifest)). |
| 3 | Three tiers with an allowlist of folder edges (LAY-1) and no capability below tier 2 (LAY-2). |
| 4 | Only `pkg/sanguine/wasm/package.blood` has an `ffi` key, and it lists symbols only (ZU-3). |
| 5 | Every manifest declares `caps` explicitly. No package grants `.Net` or `.Process` in `caps`, and only the examples grant `.Random`; the library grants `.Random` to its tests only (CAP-1, CAP-3). |
| 6 | A namespace is written only in its home folder, except in listed bridge blocks (BR-1, BR-2). |
| 7 | Tests live in `*_tests.blood` beside the code. Compile-fail fixtures live in `tests/negative/<name>/` outside the workspace members. |
| 8 | `spec/` is the Lean package; `docs/spec/` is the prose specification. |
| 9 | The existing untracked `.gitignore`, a Python template that ignores `site/`, is replaced. |

### Tree

```
workspace.blood                 workspace manifest and toolchain pin
package.lock                    locked first-party packages (verify); committed
blood-lint.json                 { "lexicon": true }
.gitignore  .gitattributes
pkg/sanguine/
  package.blood                 package "sanguine": caps [], no ffi
  fault.blood                   namespace sanguine: Fault, Site
  dialysis/  assay/  hash/  ntt/            tier 0, kernels
  mlkem/  mldsa/  slhdsa/  shrincs/         tier 1, engines
  marrow/  pulse/  clot/                    tier 2, facade
  assay/harness/package.blood   package "sanguine.assay.harness": conformance programs
  wasm/package.blood            package "sanguine.wasm": the only ffi key
  wasm/abi/package.blood        package "sanguine.wasm.abi": status codes, records, journal
bench/
  package.blood                 package "sanguine.bench": native fixed-count runner
  host/                         Node runner for the Wasm module
  schema/  baselines/           sanguine.bench/v1 schema; committed baselines
  out/                          run output (ignored)
site/
  stage.mjs  build.mjs  ...     site builder, in Node.js without dependencies
  docs/  tests/  package.json   Markdown sources; worker and browser tests
  pages/                        page sources
  js/  assets/                  scripts; style sheets
  in/                           inputs staged for the site build (ignored)
  dist/                         generated site (ignored)
spec/                           Lean 4 Lake package: lean-toolchain, models, proofs, sanguine-spec
vectors/
  acvp.lock.json  golden/  shrincs/         lock file; committed traces and vectors
  schema/  fuzz.plan.json       JSON schemas of traces and reports; differential case plan
  cache/                        fetched ACVP files (ignored)
tests/negative/<name>/          compile-fail fixtures
tests/gates/<gate>/             gate self-test fixtures, executed by tests/gates/run
tools/
  gate/                         zero-unsafe, layering, signatures, visibility, division,
                                axioms, spec-lock, negative, release
  vectors  vectors.test.mjs     fetch, verify and lock; its Node tests
  wasm-host/                    Node host for Wasm parity tests
  migrations/<version>/         blood rewrite rule files shipped with releases
  pins/                         blood.sha256, elan.sha256 (archive digests); check (version
                                check) and its Node tests
docs/spec/  docs/rfcs/  docs/roadmap/
.github/
  workflows/                    ci.yml, nightly.yml, pages.yml
  actions/                      setup-blood/, setup-lean/ (local composite actions)
  scripts/                      check-workflows, summary.mjs and their Node tests
examples/
  package.blood                 package "sanguine.examples": programs that use the facade
sanguine.wasm  sanguine-harness  sanguine-bench   build outputs at the root (ignored)
```

Each namespace folder holds files of that namespace only: `pkg/sanguine/hash/*.blood` begin with
`namespace sanguine.hash`. Sub-namespaces such as `sanguine.mlkem.derand` live in the folder of
their parent.

`spec/` and `docs/spec/` are different things. `spec/` is the machine-checked specification: Lean
models, theorems and the `sanguine-spec` executable. `docs/spec/` is the prose specification,
sections 00 to 10. The CI label `spec-change` and the spec-lock gate refer to `spec/` and
`vectors/golden/`, never to `docs/`.

### Manifests

All of the following were accepted by `blood check` under 0.0.27 in this shape, except where a
RISK says otherwise. All Blood packages share one version
([RFC-0022](RFC-0022-versioning-licensing-and-release-policy.md#version-identifiers), REL-1).

```blood
// workspace.blood
Workspace { members: ["pkg/**", "bench", "examples"], toolchain: "0.0.27" }

// pkg/sanguine/package.blood
Package {
    name: "sanguine"
    version: "0.1.0"
    caps: []
    test_caps: [.Random]
    test_deps: [Dep { name: "verify", source: .Blood }]
}

// pkg/sanguine/assay/harness/package.blood
Package {
    name: "sanguine.assay.harness"
    version: "0.1.0"
    entry: "sanguine.assay.harness.main"
    caps: [.Fs, .Stdio, .Env]
    deps: [Dep { name: "sanguine" }]
}

// pkg/sanguine/wasm/abi/package.blood
Package {
    name: "sanguine.wasm.abi"
    version: "0.1.0"
    caps: []
}

// pkg/sanguine/wasm/package.blood
Package {
    name: "sanguine.wasm"
    version: "0.1.0"
    caps: []
    deps: [Dep { name: "sanguine" }, Dep { name: "sanguine.wasm.abi" }]
    ffi: Ffi {
        symbols: [
            "sg_abi_version", "sg_profile_sizes", "sg_session_new", "sg_session_free",
            "sg_marrow_mode", "sg_marrow_feed", "sg_marrow_log", "sg_assay_mode", "sg_assay_drain",
            "sg_vein_fault", "sg_vein_peek", "sg_keygen", "sg_transfuse", "sg_absorb", "sg_seal",
            "sg_seal_deterministic", "sg_keygen_vein", "sg_seal_vein", "sg_verify", "sg_hash",
            "sg_ntt", "sg_trace_point", "sg_host_entropy"
        ]
        common: Link { ld_flags: ["--allow-undefined"] }
    }
}

// bench/package.blood
Package {
    name: "sanguine.bench"
    version: "0.1.0"
    entry: "sanguine.bench.main"
    caps: [.Fs, .Stdio, .Env, .Clock]
    deps: [Dep { name: "sanguine" }]
}

// examples/package.blood
Package {
    name: "sanguine.examples"
    version: "0.1.0"
    entry: "sanguine.examples.main"
    caps: [.Stdio, .Random]
    deps: [Dep { name: "sanguine" }]
}
```

The symbol list reproduces the 22 exports and the one import of
[RFC-0018](RFC-0018-wasm-abi-and-build.md), which is authoritative for it. Rule ZU-2 compares the
manifest with the package source, so the two cannot drift apart unnoticed.

`package.lock` is written by `blood pkg add verify --test` and committed. Under the pin it reads:

```blood
Lock {
  deps: [
    LockedDep {
      name: "verify"
      url: "https://github.com/anomalyco/blood.git"
      version: "0.1.0"
      ref: "refs/tags/v0.0.27"
      commit: "635fdfc3b31d20361847ba01d5da6d3fd8193937"
      hash: "blake3:d1f071c3f44a5455db67fe85210b6ce3425b7e9b32ed8f49f118ddfca0f45721"
      path: "pkg/verify"
      test_only: true
    }
  ]
}
```

The `ffi` value links: the Wasm spike built a module from it with five symbols
([RFC-0018](RFC-0018-wasm-abi-and-build.md#build)).

### Tiers and the layering gate

| Folder under `pkg/sanguine/` | Tier | May depend on |
|---|---|---|
| root (`fault.blood`), `dialysis`, `assay`, `ntt` | 0 | nothing in the library |
| `hash` | 0 | `dialysis` |
| `mlkem`, `mldsa` | 1 | `hash`, `ntt`, `dialysis`, root |
| `slhdsa` | 1 | `hash`, `dialysis`, root |
| `shrincs` | 1 | `hash`, `dialysis`, `slhdsa`, root |
| `marrow`, `pulse`, `clot` | 2 | every folder above, and each other |

Packages outside the library (`assay/harness`, `wasm`, `bench`) may depend on any library folder.
`examples` uses the facade only, as an application would.

| Id | Rule (statements as in [spec 01](../spec/01-architecture.md#library-layering)) | Gate |
|---|---|---|
| LAY-1 | No namespace depends on a higher tier; below tier 2 the permitted edges are exactly those in the table. | `layering` |
| LAY-2 | No function in tier 0 or tier 1 has a `needs` clause. The only service declared below tier 2 is `Assay`, and tier 0 and tier 1 code never calls it. | `layering` (token scan), `signatures` |
| LAY-3 | Library code never references `std.crypto`. Test files may, as an independent oracle. | `zero-unsafe` (ZU-6) |
| LAY-4 | Functions covered by rule OT-1 are private. | `visibility` |

`tools/gate/layering` works as follows. The permitted edges are data in
`tools/gate/layering.rules`, a transcription of the table above.

1. Run `blood --json --frozen map --deps` at the workspace root, with a limit above the number of
   edges: without one the compiler prints 25. A map that holds fewer edges than its `deps_total` is
   exit 2. The output carries a `deps` array of
   folder edges `{from, to, count}` and a `cycles` array (observed shape under 0.0.27). Output
   that the script cannot parse is exit 2.
2. Consider only edges and cycles among folders of the workspace members. Folders of fetched
   packages, reported under `.blood/pkgs/`, are ignored: the `verify` test dependency alone
   contributes two edges and one cycle between its own folders.
3. Fail if an edge whose `from` is a library folder is not in the rules file, if a library folder
   is unknown, or if a cycle contains a folder outside tier 2. Test files are not
   exempt. The map of 0.0.27 has no edge for a reference from a `test` block or a `_tests.blood`
   file, so the script also scans every file of tier 0 and tier 1 for paths that begin with
   `sanguine.` and applies the same rules to them. Cycles among `marrow`, `pulse` and `clot` are
   expected.
4. Scan non-test files of tier 0 and tier 1 folders. Fail on `needs {` or `provide {`. Fail on a
   `service` or `layer` declaration outside `pkg/sanguine/assay/`. This is the textual form of
   LAY-2 and applies from the first kernel onwards; the `signatures` gate checks the same rule on
   the signature map once the facade exists
   ([RFC-0021](RFC-0021-ci-gates-and-change-isolation.md#gate-scripts)).
5. From M3, run the token rules GA-2 to GA-5 of
   [RFC-0006](RFC-0006-assay-rejection-service.md) over the non-test sources of the library
   package.

### Zero-unsafe policy

PRD FR6 reads: the library compiles without `std.Unsafe` or external C FFI bindings. This RFC
reads it as three statements. The package `sanguine` has no `ffi` key. No package links C
sources, libraries, archives or frameworks. The one package that names foreign symbols does so
only because a Wasm module's exports and its entropy import are foreign symbols by definition, and
that package never holds `std.Unsafe`.

| Id | Rule | Scope |
|---|---|---|
| ZU-1 | The tokens `std.Unsafe`, `extern service`, `@export`, `@c_fn`, `std.ffi.` and `std.os.Libc` do not occur. | Every tracked `.blood` file under `pkg/`, `bench/` and `examples/`, except under `pkg/sanguine/wasm/`; `*_tests.blood` files included |
| ZU-2 | `std.Unsafe` does not occur. The set of names in `@export("..")` attributes and `extern service` bindings equals the manifest's `symbols`. | `pkg/sanguine/wasm/` |
| ZU-3 | The key `ffi` occurs in no manifest other than `pkg/sanguine/wasm/package.blood`. There its value has `symbols` and `common: Link { ld_flags: ["--allow-undefined"] }` and nothing else: no `c_sources`, `include_dirs`, `c_flags`, `libs`, `lib_dirs`, `frameworks` or `archives`, and no per-platform `Link`. Every symbol matches `sg_[a-z0-9_]+`. | Every `package.blood` under the same three directories |
| ZU-4 | The keys `allow_ffi` and `allow_callbacks` do not occur. | The same manifests |
| ZU-5 | Every `package.blood` declares `caps`, and the declared set equals the capability table below. `test_caps` occurs only in the library manifest, with the value `[.Random]`. | The same manifests |
| ZU-6 | The token `std.crypto.` does not occur. | Every tracked `.blood` file under the same three directories that is not a `*_tests.blood` file |
| ZU-7 | The token `std.mem.volatile_zero` occurs only under `pkg/sanguine/dialysis/`. | Every tracked `.blood` file under the same three directories |
| ZU-8 | The scrub witness passes ([RFC-0004](RFC-0004-wholeblood-and-dialysis.md#how-tests-observe-wiping)). | Witness program |

`tools/gate/zero-unsafe` checks ZU-1 to ZU-8. It scans the tracked `.blood` files and
`package.blood` manifests under the workspace member directories `pkg/`, `bench/` and
`examples/`. `tests/negative/` and `tests/gates/` are out of scope, because they hold forbidden
tokens on purpose. The scans are textual and include comments and string literals; the gate fails
closed, and prose that must mention a token belongs in `docs/`. White space and comments between the
parts of a token do not hide it: the compiler accepts `extern` and `service` on two lines, observed
under 0.0.27, so the scan does as well. The capability table is data in `tools/gate/zero-unsafe.caps`;
a manifest that is not listed there violates ZU-5.

Every gate prints one violation per line on standard error as `path:line: gate: message`, the
message starting with the rule id, for example
`pkg/sanguine/hash/x.blood:3: zero-unsafe: ZU-1 token std.Unsafe`. A gate exits 0 when its rules
hold, 1 on a violation and 2 when it could not run
([RFC-0021](RFC-0021-ci-gates-and-change-isolation.md#gate-scripts)).

What the compiler does and does not do under 0.0.27 (each row is a fixture or a recorded probe):

| Construct in a package without `ffi` | `blood check` |
|---|---|
| A function with `needs { std.Unsafe }` | Rejected, `service_wiring` |
| A root that provides an `extern service` | Rejected, `service_wiring` |
| A root that provides `std.sys.Host` or `std.sys.Random.Live` while `caps` is `[]` | Rejected, `service_wiring` |
| Declaring an `extern service`; an `@export` function; a function with `needs { std.os.Libc }` | Accepted |

The last row is why ZU-1 exists: the compiler rejects the use at a root, not the declaration.

### Capability sets

| Package | `caps` | `ffi` | Roots | Reason |
|---|---|---|---|---|
| `sanguine` | `[]`; tests `[.Random]` | none | tests | The library reaches the host only through services its caller provides; the test capability lets its tests provide `Marrow.Live`, over test layers of the platform service and never over the system source |
| `sanguine.assay.harness` | `[.Fs, .Stdio, .Env]` | none | `main`; `witness.main` | Reads vector and trace files, prints reports, reads arguments |
| `sanguine.wasm` | `[]` | symbols only | exports | Entropy arrives through the import `sg_host_entropy` |
| `sanguine.wasm.abi` | `[]` | none | — | Pure functions and layers of the Wasm ABI |
| `sanguine.bench` | `[.Fs, .Stdio, .Env, .Clock]` | none | `main` | Writes result documents, reads arguments, measures time |
| `sanguine.examples` | `[.Stdio, .Random]` | none | `main` | Runs the facade with the entropy of the system, as an application does |

| Id | Rule |
|---|---|
| CAP-1 | The library manifest has `caps: []`, `test_caps: [.Random]`, no `ffi` and no `deps`. The test capability exists for the tests of `Marrow.Live` ([RFC-0005](RFC-0005-marrow-entropy-service.md)) and grants nothing to non-test code. The only dependency outside the standard library is the test dependency `verify`. |
| CAP-2 | Every manifest declares `caps` (ZU-5). An omitted `caps` on a local package means all host access. |
| CAP-3 | No package grants `.Random`, `.Net`, `.Process`, `.Tty`, `.Db` or `.Scheduler` in `caps`. The one exception is `.Random` for `sanguine.examples`. |
| CAP-4 | No package lists `sanguine.wasm` in `deps`. |

Consequence of CAP-3, observed: a root that wires `Marrow.Live` over the system entropy layer must
belong to a package that grants `.Random`. Only the examples grant it in `caps`, so the harness and the
benchmark runner cannot provide the live layer (`service_wiring`) and replay scripted bytes by
construction. The Wasm module takes entropy from its import. The library's own tests may provide
the live layer through `test_caps`: with the key present a test that provides
`std.sys.Random.Live` ran, and without it the same test was refused with `service_wiring`. The
committed tests replace the platform by `std.sys.Random.Fixed` or by test layers, so none reads
the system source ([RFC-0005](RFC-0005-marrow-entropy-service.md#testing-strategy)).

### Visibility and bridge blocks

Rule OT-1 ([spec 06](../spec/06-security.md#one-time-material)) decides which engine functions
are private: a function that emits one-time or few-time signature material from a secret seed at
a caller-chosen position is `priv`. The public surface of tier 1 is therefore limited to the
standards' internal functions under `derand`, verification-side kernels, and kernels that take no
secret seed or take no position ([RFC-0011](RFC-0011-slh-dsa.md), [RFC-0012](RFC-0012-shrincs-baseline.md)).

Under 0.0.27, `priv` makes an item visible in the declaring file and in every block of the
declaring namespace
(A8 of [RFC-0001](RFC-0001-toolchain-and-language-mapping.md#prd-assumptions-that-do-not-hold)).
The rule stops at the package boundary: a fixture package that opens `namespace sanguine.pulse`
cannot build a sealed literal (`privacy_violation`) or call a private function (`unbound_name`).
Inside the package it has two halves. A library file that opens a block of a namespace can use
every private item of that namespace, and code of another namespace can call a private function
only from the file that declares it. A bridge block uses both: the block declares a private
function that reaches into its namespace, and the facade function that calls it stands in the
same file. The facade needs that in three places, and nowhere else.

| Id | Rule |
|---|---|
| BR-1 | Home rule. A `namespace sanguine.<x>` block appears only in files under `pkg/sanguine/<x>/`; the root namespace appears only in `pkg/sanguine/fault.blood`. |
| BR-2 | A bridge block is an exception to BR-1 listed in `tools/gate/visibility.bridges` as (file, namespace, function names). It contains only `priv fn` items, and each body is one call or one constructor expression. Every caller of a bridge function is declared in the file of the block, because code of another namespace reaches a `priv` item only from the declaring file. |
| BR-3 | The list has three entries. `pkg/sanguine/marrow/keygen.blood` opens `sanguine.pulse` for `mint`, which builds typed keys; `keygen` and `keygen_vein` are both declared in that file, since both reach `mint` ([RFC-0003](RFC-0003-profile-dispatch.md#typed-values)). `pkg/sanguine/clot/vein_seal.blood` opens `sanguine.shrincs` for `sign_stateful`, through which `seal_vein`, declared in the same file, reaches the stateful signing kernel (rule CO-1 of [RFC-0013](RFC-0013-veinstate-and-safe-fallback.md)). `pkg/sanguine/marrow/keygen.blood` also opens `sanguine.clot` for `structure_bytes`, through which `keygen_vein` reads the private shape and depth of a `Structure` ([RFC-0012](RFC-0012-shrincs-baseline.md#key-generation-and-import)). Adding an entry requires an amendment to the RFC that owns the target namespace. |

`tools/gate/visibility` has three rule files in `tools/gate/`: `visibility.private` (names that
must exist and must not be `pub`, rule OT-1), `visibility.allow` (exceptions, each with its reason:
public functions with `sign` in the name that are permitted, and files outside key generation
that may call `VeinState.enroll`) and `visibility.bridges` (bridge blocks as file, namespace and
function names). It checks BR-1 and BR-2 by scanning `namespace` lines of library files and OT-1
over the outline of the compiler. The same gate checks EN-1 and CO-1 of
[RFC-0013](RFC-0013-veinstate-and-safe-fallback.md);
[RFC-0021](RFC-0021-ci-gates-and-change-isolation.md#visibility-checks) lists the full rule set.

### Tests

- A test file is a file whose name ends in `_tests.blood`. It sits beside the code it tests and
  declares the same namespace, so it can reach private items. The toolchain also accepts
  `*_spec.blood`, `tests.blood` and inline `test` blocks; this repository uses none of them, and
  the gates grant test exemptions to `*_tests.blood` only.
- Helpers used only by tests live in test files.
- A named test of [spec 07](../spec/07-testing-strategy.md#named-tests) is implemented by Blood
  tests whose name string begins with the identifier, for example
  `test "dialysis.scrub_observed: drain returns zeros"`, so that `blood test -k <identifier>`
  selects them.
- Slow tests carry `@tag("slow")`.

### Negative compile fixtures

This section owns the mechanism of the `negative` gate;
[RFC-0021](RFC-0021-ci-gates-and-change-isolation.md#negative-compile-fixtures) fixes its job and
the fixture index. A fixture cannot be checked in place: outside the workspace members the
toolchain refuses the directory (`workspace_refused`), and inside them one broken fixture would
break every other check.

A fixture is a directory `tests/negative/<name>/` with two files. `package.blood`:

```blood
Package {
    name: "neg.<name>"
    version: "0.0.0"
    caps: []
    deps: [Dep { name: "sanguine" }]
}
```

`case.blood`, whose first line names the expected diagnostic code:

```blood
// expect: linear_not_consumed
namespace neg.linear_unconsumed_wholeblood

pub fn leak() -> u64 {
    let w = sanguine.dialysis.WholeBlood.zeroed(32)
    w.len()
}
```

| Id | Rule |
|---|---|
| NEG-1 | One fixture, one directory, one expected code. The test named `negative.<name>` in the corpus is the fixture `tests/negative/<name>/`. |
| NEG-2 | Fixtures are not workspace members, so REL-1 does not apply to them and `blood check` at the root never loads them. |
| NEG-3 | A fixture passes if and only if `blood --json check` reports `ok: false` and every diagnostic carries the expected code. A diagnostic has the form `[<stage>] rejected <code>: ...`; the stage and the message text are not compared. |
| NEG-4 | A fixture is deleted only by a pull request that amends the RFC listing it. |

`tools/gate/negative` works as follows.

1. Create a scratch directory outside the repository. Copy `pkg/` without build caches and
   `package.lock` into it. Write a `workspace.blood` with members `["pkg/**", "neg/*"]` and the
   pinned toolchain.
2. Control: `blood --json check pkg/sanguine` must report `ok: true`. Otherwise the gate reports
   "control failed" and stops, because every fixture would then fail for an unrelated reason.
3. For each fixture, place that fixture alone at `neg/<name>/`, run
   `blood --json check neg/<name>`, and apply NEG-3. With no directory under `tests/negative/`
   the gate stops after the control, prints `negative: 0 fixtures` and exits 0; that state
   exists only between the pull request that adds the runner and the one that adds the canaries.
4. Report "misuse accepted" when a fixture compiles, "wrong diagnostic" with the expected and the
   observed codes when a diagnostic carries another code, and "malformed fixture" when the first
   line of `case.blood` is not a marker. These three messages and "control failed" are violations
   and exit 1. Exit 2 is left for a gate that could not run: a missing tool, or toolchain output
   that the script cannot parse.

One fixture per scratch workspace is required. With all fixtures present at once, a load-stage
error in one fixture (a syntax error, a duplicate definition) was reported for every member,
including the control. Run this way, 44 fixtures were checked in about 9 seconds on the authoring
machine. Each produced exactly one diagnostic, and it carried the expected code.

### Repository hygiene

`.gitignore` is replaced by:

```
.blood/
.lake/
site/dist/
site/in/
vectors/cache/
node_modules/
bench/out/
/sanguine.wasm
/sanguine-harness
/sanguine-bench
__pycache__/
.env
.env.*
*.pem
*.key
.DS_Store
```

The Python template entries are dropped; among them `site/`, `dist/` and `data/` would hide
project files. Existing entries that ignore local, untracked tooling directories are kept
unchanged. `.gitattributes` contains `* text=auto eol=lf`, so that hashed files (vectors, golden
traces) have the same bytes on every platform. `site/in/` holds the inputs staged for the site
build ([RFC-0020](RFC-0020-site-docs-and-playground.md)). The three root entries are the build
outputs of the Wasm, known-answer and benchmark jobs
([RFC-0018](RFC-0018-wasm-abi-and-build.md), [RFC-0021](RFC-0021-ci-gates-and-change-isolation.md)).

### Failure modes

| Condition | Detected by | System response |
|---|---|---|
| A forbidden token or manifest key appears | `zero-unsafe` | Exit 1; prints file, line and rule id; the pull request cannot merge |
| A library folder gains an edge outside the table, or tier 0 or 1 gains a `needs` clause | `layering` | Exit 1; prints the edge or the line and LAY-1 or LAY-2 |
| A namespace block appears outside its home folder | `visibility` | Exit 1; prints the file and BR-1 |
| A fixture compiles, or fails with another code | `negative` | Exit 1; "misuse accepted" or "wrong diagnostic" |
| The library itself does not check | `negative` control; `blood check` | Exit 1; "control failed" |
| A gate cannot parse toolchain output | The gate | Exit 2; gates never pass on unreadable input |

## Alternatives Considered

### One package per scheme

Considered because package boundaries are enforced by the compiler: dependencies are declared in
manifests and `priv` is sealed across packages. Rejected: `marrow.keygen` must construct
`pulse.SecretKey<P>`, and `clot.seal_vein` must reach the SHRINCS stateful signing kernel. Across
packages both would need public functions, namely an unchecked key constructor and a signing
function that takes a caller-chosen counter, which are the two things PD-5
([RFC-0003](RFC-0003-profile-dispatch.md#typed-values)) and OT-1 forbid. PRD section 4 also
describes one library.

### Wasm exports inside the library package

Considered because it removes a package. Rejected: the library manifest would carry an `ffi` key,
after which the compiler would allow any library file to hold `std.Unsafe`. FR6 would rest on
review alone.

### Conformance runners as library tests

Considered because PRD section 4 places the runners in `assay`. Rejected: runners read files and
print reports. Granting `.Fs` and `.Stdio` to library tests through `test_caps` would give every
library test host access.

### Relying on the compiler for the zero-unsafe property

Considered because the compiler already rejects `std.Unsafe` without `ffi`. Rejected: it accepts
the declaration of exports and extern services without the key (table above), and it has no
opinion on `std.crypto` or on where zeroization calls live.

### Fixtures as workspace members with expected failures

Considered because `blood test` could then run them. Rejected: a member that fails to load breaks
`blood check` for the whole workspace, as observed with the runner.

### Layering by review only

Considered because the tier table is small. Rejected: `blood map --deps` yields the edges at no
cost, and LAY-2 is the property the comparison with the Lean models depends on.

## Drawbacks

- Namespace privacy inside the library is enforced by a script, not by the compiler.
- Token scans are crude. A comment that names a forbidden token fails the gate.
- Two packages live inside the library's folder, which surprises readers who expect one manifest
  per top-level directory.
- The benchmark runner holds `.Fs` and `.Clock`; a defect there could touch files. It never runs
  in a deployment path.
- The layout is fixed before any code exists; a wrong guess costs an RFC amendment.

## Migration / Rollout

The steps belong to `v0.1-M0 Foundations` unless a later milestone is named.

1. Replace `.gitignore`; add `.gitattributes`.
2. Commit `workspace.blood`, `blood-lint.json`, `package.lock` and the five manifests. Each
   package starts as a skeleton that passes `blood check`, `blood lint` and `blood test`: the
   library holds `fault.blood`, which declares the root namespace, and `fault_tests.blood` with
   one test, because `blood test` exits 2 on a workspace that has no test; the harness and the
   benchmark runner each hold a `main` that prints the package name and
   version; the Wasm package holds one file that declares its namespace. The manifests listed
   above are the final form. Two values arrive with the code that needs them: the `ffi` key
   with its first symbol in the Wasm spike issue, and one entry of `symbols` per export after
   that (ZU-2, [RFC-0018](RFC-0018-wasm-abi-and-build.md)); `test_caps`, with the tests of
   `Marrow.Live` in M3 ([RFC-0005](RFC-0005-marrow-entropy-service.md#migration--rollout)).
   M6 adds the package `examples`. A skeleton of a site builder in Blood was removed then: the
   site is built by a Node.js program ([RFC-0020](RFC-0020-site-docs-and-playground.md#build-pipeline)).
3. Gates arrive in the order fixed by
   [RFC-0021](RFC-0021-ci-gates-and-change-isolation.md#migration--rollout). M0 adds
   `tools/gate/zero-unsafe` with rules ZU-1 to ZU-7 and `tools/gate/negative`, each with its
   self-tests, together with the fixtures that need no library type: the ten canaries of
   [RFC-0001](RFC-0001-toolchain-and-language-mapping.md#testing-strategy) and the four
   capability fixtures of this RFC. M2 adds `layering`, and rule ZU-8 joins `zero-unsafe` with
   the sinks ([RFC-0004](RFC-0004-wholeblood-and-dialysis.md#migration--rollout)). M3 adds
   `visibility` and the two foreign-namespace fixtures of this RFC, and `layering` starts to run
   the Assay token rules.
4. Later milestones add folders listed in the tree and nothing else. A new top-level directory or
   package requires an amendment to this RFC.

The skeleton of step 2 was built during specification work with Blood 0.0.27 on a native target:
with the `sanguine.wasm` manifest present, `blood check` loaded the five packages and the locked
`verify` dependency, `blood lint` reported no finding, `blood test` ran the library test and both
harness roots ran. The Wasm module was first linked by the spike of
[RFC-0018](RFC-0018-wasm-abi-and-build.md#build). In that build `fault.blood` already held the `Site`
and `Fault` enums of [spec 02](../spec/02-public-api.md#sanguine--root) and the Wasm manifest
already had its `ffi` key. A file with a namespace line and no item was not compiled; if the
toolchain rejects one, the workspace issue commits the two enums as spec 02 lists them.

## Testing Strategy

Gate self-tests are fixture trees under `tests/gates/<gate>/`, executed by `tests/gates/run` in
the `gates` job. The rows below are the tests of the rules this RFC owns.
[RFC-0021](RFC-0021-ci-gates-and-change-isolation.md#testing-strategy) defines `gate.exit_codes`
and the tests of the other gates and of the remaining visibility rules.

| Test | Input | Expected |
|---|---|---|
| `workspace.members` | `blood --json check` at the root | `ok: true`; packages are exactly `sanguine`, `sanguine.assay.harness`, `sanguine.wasm`, `sanguine.bench`, `sanguine.wasm.abi`, `sanguine.examples` and the locked dependencies |
| `workspace.skeleton_tests` | `blood test` at the root of the M0 skeleton | Exit 0 with at least one test executed |
| `gate.zero_unsafe.clean` | The repository | Exit 0 |
| `gate.zero_unsafe.token` | Tree with `std.Unsafe` on line 3 of `pkg/sanguine/hash/x.blood` | Exit 1 with the line `pkg/sanguine/hash/x.blood:3: zero-unsafe: ZU-1 token std.Unsafe` |
| `gate.zero_unsafe.token_in_test` | Tree with `@export` in a `*_tests.blood` file | Exit 1, ZU-1 |
| `gate.zero_unsafe.fixtures_excluded` | Tree whose only forbidden tokens are in `tests/negative/x/case.blood` and under `tests/gates/` | Exit 0 |
| `gate.zero_unsafe.wasm_package` | `std.Unsafe` in a file under `pkg/sanguine/wasm/` | Exit 1, ZU-2 |
| `gate.zero_unsafe.symbol_drift` | Wasm source with an `@export` name missing from `symbols`; a symbol named `host_entropy` | Exit 1, ZU-2; exit 1, ZU-3 |
| `gate.zero_unsafe.manifest` | An `ffi` key in the library manifest; `libs` in the Wasm manifest; `allow_ffi` in the harness manifest | Exit 1 with ZU-3, ZU-3 and ZU-4 |
| `gate.zero_unsafe.caps_missing` | A manifest without `caps`; a manifest with an extra capability; `test_caps` in the harness manifest | Exit 1, ZU-5, in each case |
| `gate.zero_unsafe.std_crypto` | `std.crypto.` in `pkg/sanguine/hash/x.blood`; the same token in `pkg/sanguine/hash/x_tests.blood` | Exit 1, ZU-6; exit 0 |
| `gate.zero_unsafe.volatile_site` | `std.mem.volatile_zero` in `pkg/sanguine/hash/` | Exit 1, ZU-7 |
| `gate.layering.clean` | The repository | Exit 0; a cycle between `marrow` and `pulse` is accepted |
| `gate.layering.edges` | Captured maps: an edge from `ntt` to `hash`; an edge from `hash` to `pulse`; a library folder that the rules file does not list; a cycle that contains `mlkem` | Exit 1 naming LAY-1 in each case |
| `gate.layering.test_files` | A reference to `pulse` in a `test` block and in a `_tests.blood` file of `hash`, neither of which the map reports | Exit 1 naming LAY-1 and the line |
| `gate.layering.store_ignored` | Captured map whose only cycle lies under `.blood/pkgs/` | Exit 0 |
| `gate.layering.needs_in_engine` | `needs {` in `pkg/sanguine/mlkem/x.blood` | Exit 1, LAY-2 |
| `gate.visibility.foreign_block` | `namespace sanguine.dialysis` in a file under `pkg/sanguine/clot/`; the two listed bridge blocks | Exit 1, BR-1; exit 0 |
| `gate.negative.fixtures` | Fixture trees: a fixture that fails with its expected code; one that compiles; one that fails with another code; one whose first line is not a marker | Exit 0; exit 1 "misuse accepted"; exit 1 "wrong diagnostic" with both codes; exit 1 "malformed fixture" |
| `gate.negative.control` | Scratch workspace whose library has a type error | Exit 1, "control failed", whatever the fixtures do |
| `negative.unsafe_without_ffi` | Function with `needs { std.Unsafe }` | `service_wiring` |
| `negative.extern_provided_without_ffi` | `main` that provides a local `extern service` | `service_wiring` |
| `negative.host_from_empty_caps` | `main` that provides `std.sys.Host` | `service_wiring` |
| `negative.live_random_from_empty_caps` | `main` that provides `std.sys.Random.Live` | `service_wiring` |
| `negative.foreign_namespace_forge` | Fixture that opens `namespace sanguine.pulse` and writes a `PublicKey` literal | `privacy_violation` |
| `negative.foreign_namespace_private_call` | Fixture that opens `namespace sanguine.dialysis` and calls `drain` | `unbound_name` |

The four capability fixtures need no library type and run from M0; they were run against 0.0.27
and produced the listed code. The two foreign-namespace fixtures arrive in M3 with the namespaces
they open; both constructs were compiled against 0.0.27 with the listed codes. A call of `mint`
from another package is `negative.mint_outside_bridge` of
[RFC-0003](RFC-0003-profile-dispatch.md#compile-time-guarantees). The `gate.*` rows specify
scripts that do not exist yet.

## Open Questions

None.

## References

- `PRD.md` section 3 (FR1, FR6), section 4 (module layout), section 5 (milestones).
- [spec 00 — Overview](../spec/00-overview.md#reconciliation-with-the-prd): DEV-6, DEV-9, DEV-13.
- [spec 01 — Architecture](../spec/01-architecture.md#library-layering): LAY-1 to LAY-4,
  components and capabilities.
- [spec 06 — Security](../spec/06-security.md#one-time-material): OT-1 to OT-3.
- [spec 07 — Testing strategy](../spec/07-testing-strategy.md#test-kinds).
- [RFC-0001](RFC-0001-toolchain-and-language-mapping.md), [RFC-0003](RFC-0003-profile-dispatch.md),
  [RFC-0004](RFC-0004-wholeblood-and-dialysis.md), [RFC-0018](RFC-0018-wasm-abi-and-build.md),
  [RFC-0021](RFC-0021-ci-gates-and-change-isolation.md),
  [RFC-0022](RFC-0022-versioning-licensing-and-release-policy.md).
- Blood 0.0.27 packages and FFI guides (`blood guide packages`, `blood guide ffi`).
