# RFC-0001: Toolchain and Language Mapping

- Status: Accepted
- Authors: AbdelStark
- Created: 2026-12-30
- Target milestone: v0.1-M0 Foundations

## Summary

sanguine is implemented in Blood 0.0.27, pinned exactly, with a Lean 4 specification pinned at
v4.37.0. `PRD.md` describes the library in a notation the pinned toolchain does not have: effect
rows written `/ {Marrow}`, effect handlers, multiple dispatch. This RFC fixes the pins, maps every
PRD term to a construct that compiles under the pin, lists the PRD assumptions that do not hold
with their consequences, and defines how a pin changes and what happens when upstream changes a
construct the library relies on.

## Motivation

- Every other RFC writes signatures. Without one mapping, "`/ pure`" and "handler" would be
  realised differently in each document.
- Blood is pre-alpha; its upgrade guide states that there is no backward compatibility before
  1.0. Negative compile fixtures assert diagnostic codes, so the compiler version is an input to
  the test suite and not an environment detail.
- The guarantees in PRD section 3 (FR1 effect purity, FR2 linear secrets, FR4 dispatch-enforced
  profiles, FR6 zero-unsafe build) are compile-time claims. A reader must be able to see which
  compiler rule backs each one, and a test must fail if that rule changes.
- A reference implementation is useful only if a third party can rebuild it and obtain the same
  bytes. That needs pinned tools and a stated way to move the pins.

## Goals

- G1. One exact pin per tool, recorded in a file and checked by CI.
- G2. One normative mapping from PRD vocabulary to Blood 0.0.27, with a compiled example and the
  rejecting diagnostic for each row.
- G3. A complete list of PRD assumptions that do not hold, each with its consequence and the RFC
  that absorbs it.
- G4. A pin-change procedure with acceptance conditions.
- G5. A detector and a decided response for every class of upstream breakage.

## Non-Goals

- Teaching Blood. The toolchain's own guides do that.
- Fixing the directory layout or the manifests: [RFC-0002](RFC-0002-workspace-layout-and-zero-unsafe-policy.md).
- Supporting more than one toolchain version at a time, or forking the toolchain.
- Defining CI jobs: [RFC-0021](RFC-0021-ci-gates-and-change-isolation.md). This RFC states what
  CI must assert about tools, not how the workflow is written.

## Proposed Design

### Decisions

| # | Decision |
|---|---|
| 1 | Blood is pinned at exactly 0.0.27. No range, no "latest". |
| 2 | Lean is pinned at v4.37.0 and `spec/` uses the core distribution only. |
| 3 | The mapping table below is the only accepted realisation of PRD vocabulary. |
| 4 | Every diagnostic code that backs a guarantee, and every language limitation that shaped a design decision, is asserted by a compile fixture (TC-5). |
| 5 | CI verifies the toolchain archive against a recorded SHA-256 and never lets the toolchain download a compiler implicitly (TC-2). The pinned archives are mirrored as assets of a release named `toolchain-0.0.27` in this repository, with the upstream MIT licence text. |
| 6 | A pin changes only in a dedicated pull request that follows [Migration / Rollout](#migration--rollout). |
| 7 | When an upgrade would remove a compile-time guarantee, the project stays on the old pin. |

### Pins

| Tool | Pin | Recorded in | Checked by |
|---|---|---|---|
| Blood toolchain | 0.0.27; upstream `github.com/anomalyco/blood` (MIT), tag `v0.0.27`, commit `635fdfc3b31d20361847ba01d5da6d3fd8193937` | `workspace.blood`, field `toolchain: "0.0.27"` | `toolchain.version_pin`, `toolchain.archive_digest` |
| Blood standard library | The one shipped in the 0.0.27 archive | Implied by the toolchain pin | Same |
| First-party Blood packages: `verify` (tests), `md` (site builder) | Source `.Blood`, which resolves to `refs/tags/v0.0.27` | `package.lock` at the workspace root: commit and BLAKE3 content hash per package | CI runs `blood pkg fetch`, which checks both, then every other Blood command with `--frozen` |
| Lean | `leanprover/lean4:v4.37.0`, commit `8ace68f13a4e75a6379035dc8cb6366221ca8c1d` | `spec/lean-toolchain`; `spec/` declares no Lake dependency | `lean.core_only`; axiom gate ([RFC-0015](RFC-0015-lean-spec-architecture-and-proofs.md)) |
| Node.js | 24.x LTS | CI workflow; `engines` field of `site/package.json` | CI fails if `node --version` is not 24.x |
| Python | 3.11 or later, standard library only, run in isolated mode | Header of `vectors/shrincs/generate.py` | Used only to regenerate SHRINCS vectors from the pinned reference script; not needed to build or test |
| C compiler and Wasm linker | Clang 16 or later is the toolchain's stated minimum on Linux; CI uses the LLVM 18 packages of the runner image through `BLOOD_CC` and `BLOOD_WASM_LD` | CI workflow | Versions printed in the Wasm job log |
| CI runner | `ubuntu-24.04` | CI workflow | Fixed image label |

Under the pin, `blood --version` prints `blood 0.0.27 (#fcb6d629, store vintage #b6a0044a)`.

Lean core only means: the required arithmetic theorems were checked on v4.37.0 with `grind` and
`decide +kernel` and depend on no axiom beyond `propext`, `Classical.choice` and `Quot.sound`. No
Mathlib, no Batteries.

Development platforms: Linux x86-64 with glibc 2.27 or later (the CI reference) and macOS 15 or
later on Apple Silicon (every construct in this corpus was compiled there). Windows is not a
supported development platform: upstream marks it experimental and `blood rewrite --to` does not
run there.

| Id | Invariant |
|---|---|
| TC-1 | Exact pin. `workspace.blood` names one Blood version. Every Blood command in CI and in a release build runs that compiler: the first line of `blood --version` begins with `blood 0.0.27 `. `BLOOD_TOOLCHAIN`, which overrides the manifest pin, is not set in CI. |
| TC-2 | Verified archive. CI installs the toolchain archive only after its SHA-256 equals the digest in `tools/pins/blood.sha256`, and leaves `BLOOD_TOOLCHAIN_AUTO` unset so that a mismatch between the manifest and the installed compiler fails instead of triggering a download. |
| TC-3 | Locked packages. First-party packages are locked in the committed `package.lock`. |
| TC-4 | Lean core only. `spec/` has no Lake dependency. |
| TC-5 | Diagnostics are tested. Every diagnostic code this corpus cites as backing a guarantee is the expected code of a fixture under `tests/negative/`, and every limitation in [PRD assumptions that do not hold](#prd-assumptions-that-do-not-hold) that the compiler reports has a canary fixture. |
| TC-6 | Isolated pin changes. A pin changes only by the procedure in [Migration / Rollout](#migration--rollout). |

The archive digests are published with the upstream release, which also carries
`SHA256SUMS.txt`. The values below were read from the asset metadata of tag `v0.0.27` on
2026-12-30.

| Archive | SHA-256 | Size in bytes |
|---|---|---|
| `blood-0.0.27-linux-x86_64.tar.gz` | `cf8ed8424b7a6bf28425c3464ba9f4d4c005bd0a3c424a14df612ece0e28878a` | 149,756,344 |
| `blood-0.0.27-macos-arm64.tar.gz` | `cc95dee3f8a31e936fe7514a99278d6b0498cbb72079a117b37cb08515e1ce2a` | 144,592,470 |

The CI skeleton issue of `v0.1-M0 Foundations` commits both values to `tools/pins/blood.sha256`,
one line per archive in the format that `sha256sum -c` reads, and uploads the two archives as the
mirror assets. That file is the single record of the digests: the setup action
`.github/actions/setup-blood` reads it and holds no copy
([RFC-0021](RFC-0021-ci-gates-and-change-isolation.md#toolchain-installation-and-pins)). TC-2
compares every downloaded archive with the file, so a transcription error in the table above
fails the first install.

`tools/pins/check [blood] [lean]` is the version check of TC-1, for developers and for the setup
actions. For `blood` it compares the first line of `blood --version` with the `toolchain` value
of `workspace.blood`; for `lean` it compares the release that `lean --version` reports with the
one `spec/lean-toolchain` names. With no argument it checks both, skipping `lean` while
`spec/lean-toolchain` does not exist; a setup action passes the name of the tool it installed,
because most CI jobs install only one of the two. It prints one line per tool checked with the
pinned and the found version, and exits 0 when they agree, 1 when one differs and 2 when a tool
it was asked to check is not installed.

### Vocabulary mapping

Each row was compiled with Blood 0.0.27 during specification work. The example column refers to
the listing below. The last column is the diagnostic code `blood --json check` reports for the
corresponding misuse.

| PRD term | Realisation in Blood 0.0.27 | Example | Misuse is rejected with |
|---|---|---|---|
| Effect (`Marrow`, `VeinState`, `Assay`) | `service` declaration | E1, E3 | n/a |
| `/ {Marrow}`, `/ {VeinState}` | `needs { S }` clause | E1 | `service_wiring` when a function calls a service it does not declare |
| `/ {Assay}` | `needs { Assay } fails { Rejected }`; call sites are `fail Assay.reject(why)` | E3 | `service_wiring`; `unhandled_failure` when the `fails` clause is missing |
| `/ pure` | No `needs` clause | E2 | `service_wiring` (fixture `absorb_calls_assay`) |
| Operation failure | `fails { E }` clause; `fail`, `?`, `catch` | E6 | `unhandled_failure` (fixture `canary_undeclared_failure`) |
| Effect handler | `layer` implementing one or more services, wired with `provide { L } { .. }` at a root: `main`, a test, or an export without `needs` | E4 | `service_wiring` when the root's package lacks the capability |
| `MarrowLive`, `MarrowKatReplay` | Layers `Marrow.Live`, `Marrow.KatReplay` | E5 | n/a |
| `StrictAssay`, `AuditAssay` | Layers `Assay.Strict`, `Assay.Audit` | E4 | n/a |
| Resumable handler | Not available. A service operation returns a value or fails | E3 | n/a |
| `WholeBlood` | `linear struct` | E7 | `linear_not_consumed`, `use_after_move`, `not_copyable` |
| `dialysis.scrub` | `sanguine.dialysis.scrub(move w)` over `std.mem.volatile_zero` | E7 | `use_after_move` for any use after the sink |
| Multiple dispatch on (ABO, Rh, Scheme) | Trait-bounded static dispatch over the zero-sized tag `Profile<A, R, S>`; generic functions are monomorphised | E8 | `type_mismatch` for mixed profiles; `trait_impl` for an operation the profile does not have |
| `marrow.keygen`, `pulse.transfuse`, `pulse.absorb`, `clot.verify` | Same names under the root namespace `sanguine` | E1, E2, E4 | n/a |
| `clot.seal` | Three functions, one per capability row: `clot.seal`, `clot.seal_deterministic`, `clot.seal_vein` ([RFC-0003](RFC-0003-profile-dispatch.md#why-seal-is-three-functions)) | E4 | `trait_impl` for `clot.seal` with a SHRINCS key |
| Zero-unsafe build | A package without an `ffi` manifest key cannot hold `std.Unsafe` ([RFC-0002](RFC-0002-workspace-layout-and-zero-unsafe-policy.md#zero-unsafe-policy)) | n/a | `service_wiring` (fixture `unsafe_without_ffi`) |
| Module `sanguine.x` | `namespace sanguine.x` in `pkg/sanguine/x/*.blood` | all | `unbound_name` for a path that is not fully qualified |

```blood
// E1  A service, and a function whose row is { Marrow } with two failure types.
pub service Marrow { fn draw(purpose: Purpose, mut out: [u8]) fails { Error }; }

pub fn keygen<P: sanguine.pulse.Encoding + sanguine.pulse.Scheme>()
    -> (sanguine.pulse.SecretKey<P>, sanguine.pulse.PublicKey<P>)
    needs { Marrow } fails { Error, sanguine.Fault }

// E2  "/ pure": no needs clause, so the body cannot call Marrow, Assay or VeinState.
pub fn absorb<P: Encoding + KemProfile>(dk: SecretKey<P>, ct: Ciphertext<P>) -> SharedSecret
    fails { sanguine.Fault }

// E3  "/ {Assay}" without resumption: reject returns a value and the caller fails with it.
pub service Assay { fn reject(why: Rejection) -> Rejected; }

pub fn Context.from_bytes(bytes: [u8]) -> Context
    needs { sanguine.assay.Assay } fails { sanguine.assay.Rejected } {
    if bytes.len() > 255 { fail sanguine.assay.Assay.reject(.ContextLength { got: bytes.len() }) }
    Context { bytes: bytes.to_vec() }
}

// E4  A handler is a layer. A root wires layers; library code never does.
pub layer Assay.Strict: Assay {
    fn reject(why: Rejection) -> Rejected { Rejected { class: Rejection.class(why), detail: .None } }
}

test "a root chooses the layers" {
    provide { sanguine.marrow.Marrow.KatReplay, sanguine.assay.Assay.Strict } {
        let (sk, vk) = sanguine.marrow.keygen<sanguine.pulse.Profile<sanguine.pulse.TypeA, sanguine.pulse.RhNeg, sanguine.pulse.MlDsa>>()?
        defer { sanguine.pulse.SecretKey.retire(move sk) }
        let sig = sanguine.clot.seal(sk, b"msg", sanguine.clot.Context.empty())?
        assert sanguine.clot.verify(vk, b"msg", sanguine.clot.Context.empty(), sig)
    }
}

// E5  The live layer needs a system service. A package with caps: [] may declare it;
//     only a root whose package holds the .Random capability can provide the system layer.
pub layer Marrow.Live: Marrow needs { std.sys.Random } {
    fn draw(purpose: Purpose, mut out: [u8]) fails { Error } {
        let got = std.sys.Random.bytes(out.len()) catch { _ => { fail .Unavailable { code: -1 } } }
        for i in 0..out.len() { out[i] = got[i] }
    }
}

// E6  Failures propagate with ? and are handled with catch. Arms name the error type.
let n = use_it() catch { DrawError.Unavailable { code } => code.to_u64(), _ => 1 }

// E7  A linear secret and its sink.
pub linear struct WholeBlood { priv cell: Vec<u8> }
pub fn scrub(move w: WholeBlood) { let _ = drain(move w) }

// E8  Static dispatch: a zero-sized tag, a trait with static functions, one impl per profile.
@derive(Copy) pub struct Profile<A, R, S> {}
pub trait KemProfile { fn kem() -> sanguine.mlkem.Params; }
impl KemProfile for Profile<TypeA, RhNeg, MlKem> {
    fn kem() -> sanguine.mlkem.Params { sanguine.mlkem.ml_kem_768() }
}
```

One detail of the listing was compiled in a different spelling: the body of E4's `reject` calls
`Rejection.class`, declared in [RFC-0006](RFC-0006-assay-rejection-service.md); the probe called a
free function with the same body. Every other line compiled as shown, E8 against the parameter
record and constructor declared in [RFC-0009](RFC-0009-ml-kem.md).

### PRD assumptions that do not hold

Ids `DEV-n` refer to the reconciliation table in
[spec 00](../spec/00-overview.md#reconciliation-with-the-prd).

| # | PRD assumption | Fact under Blood 0.0.27 | Consequence | Absorbed by |
|---|---|---|---|---|
| A1 | Functions carry effect rows `/ {E}` | Capabilities are `needs` clauses naming services; failures are a separate `fails` clause | Each PRD row becomes a `needs`/`fails` pair; the signature gate compares them with [spec 02](../spec/02-public-api.md#capability-rows) | DEV-1; this RFC |
| A2 | Handlers can interpose and resume, so `AuditAssay` could log and continue | A layer implements service operations; an operation returns or fails | `Assay.reject` returns a `Rejected` value and every call site fails with it. Layers differ in what they record, never in control flow (AS-1) | [RFC-0006](RFC-0006-assay-rejection-service.md) |
| A3 | Multiple dispatch selects an implementation by (ABO, Rh, Scheme) | No overloading: two functions of one name are rejected with `duplicate_definition` | Static dispatch over `Profile<A, R, S>` with trait bounds | DEV-2; [RFC-0003](RFC-0003-profile-dispatch.md) |
| A4 | One `clot.seal` serves schemes with different effects | A generic function has one `needs` row | Three sealing functions; SHRINCS keys are accepted only by `clot.seal_vein` | DEV-3; [RFC-0003](RFC-0003-profile-dispatch.md) |
| A5 | Profiles have short names such as `MlKem768` | `pub type X = Y` is rejected with `unsupported_type` | Call sites write the full `Profile<...>` type; code generic in `P` writes it once | [RFC-0003](RFC-0003-profile-dispatch.md#call-sites) |
| A6 | Traits can carry associated types, generic methods or be used as `dyn` objects | Rejected with `syntax_error`, `not_built_yet` and `unsupported_type` | Profile traits have static functions that return parameter records; typed values are uniform wrappers `SecretKey<P>`; run-time selection is a `match` on `ProfileId.code` | [RFC-0003](RFC-0003-profile-dispatch.md) |
| A7 | Modules import one another | No imports (`syntax_error`); a sibling-relative path is `unbound_name` | Every name from another namespace is written fully qualified | Source rule SR-1 |
| A8 | A module can keep helpers private to the package | `priv` makes an item visible in the declaring file and in every block of the declaring namespace. Any file of the package may open a block of a namespace; a block opened by another package does not see the item (`privacy_violation`, `unbound_name`) | Namespace privacy inside the library is a convention enforced by the visibility gate; cross-namespace access uses listed bridge blocks, and every caller of a bridge function is declared in the file of the block | [RFC-0002](RFC-0002-workspace-layout-and-zero-unsafe-policy.md#visibility-and-bridge-blocks) |
| A9 | `ProfileId` is an enum with numeric values | Explicit discriminants are a `syntax_error` | `ProfileId` is a struct with a public `code: u32` | [RFC-0003](RFC-0003-profile-dispatch.md#profile-identifiers) |
| A10 | Integer arithmetic wraps | Arithmetic traps on overflow unless the function is marked `@overflow(wrap)`. A probe of `ct_eq` trapped with `integer_overflow` until annotated | Wrapping is opt-in per function (NT-2 in [spec 04](../spec/04-error-model.md#traps)); every unintended overflow fails a test | [RFC-0004](RFC-0004-wholeblood-and-dialysis.md), [RFC-0008](RFC-0008-ring-arithmetic-and-ntt.md) |
| A11 | Cleanup of secrets is automatic | Cleanup is explicit: sinks called directly or registered with `defer` and `errdefer`; traps skip both | The compiler forces the cleanup to exist (`linear_not_consumed`), and no path from untrusted bytes may trap (NT-1, NT-3) | [RFC-0004](RFC-0004-wholeblood-and-dialysis.md) |
| A12 | The toolchain's benchmark command gives fixed warmup and iteration counts | `blood bench` calibrates iteration counts | A runner owned by this repository | DEV-8; [RFC-0019](RFC-0019-benchmark-harness-and-schema.md) |
| A13 | A Wasm module with exports needs no FFI | `@export` and `extern service` need an `ffi` manifest key. `blood check` accepts their declaration in a package without the key and rejects only the root that provides them | The exports live in a separate package; a textual gate, not the compiler alone, keeps them out of the library | DEV-9; [RFC-0002](RFC-0002-workspace-layout-and-zero-unsafe-policy.md#zero-unsafe-policy) |
| A14 | Handlers keep state in globals | No mutable globals. A stateful layer holds `std.sync.Shared<std.sync.Mutex<T>>`; `fail` inside the `with_mutex` closure is not accepted | Layers record the outcome in an outer local and fail after the closure returns | [RFC-0005](RFC-0005-marrow-entropy-service.md), [RFC-0013](RFC-0013-veinstate-and-safe-fallback.md) |

### Source rules that follow from the language

| Id | Rule | Compiler behaviour that motivates it |
|---|---|---|
| SR-1 | A name from another namespace is written from the root: `sanguine.pulse.Profile<...>`, never `pulse.Profile<...>`. | `unbound_name`, except for a child namespace, whose short path the compiler accepts; the rule covers it all the same, in review |
| SR-2 | A call whose arguments do not mention the profile carries it as an explicit type argument: `sanguine.marrow.keygen<P>()`. | `type_argument` |
| SR-3 | A static trait function is called with the trait named: `sanguine.pulse.Encoding.sizes<P>()`. | With more than one bound on `P`, `P.sizes()` is `type_argument` |
| SR-4 | `@overflow(wrap)` appears only on functions whose arithmetic is meant to wrap; the reason is stated in the documentation comment. | Checked arithmetic by default |
| SR-5 | `catch` arms name the error type: `Fault.LoopBound { .. } => ..`, `Rejected { class, detail } => ..`. | A leading-dot variant in a catch arm is `unsupported_pattern` |
| SR-6 | Conversions use methods (`x.to_u32()`), never `as`. | `syntax_error` |

### Upstream breakage: detection and response

"Stay" means the pin does not move and the finding is reported upstream.

| Relied-on behaviour | Detector | Response |
|---|---|---|
| A diagnostic code changes | Negative gate reports "wrong diagnostic" | The pin-change pull request updates the fixture expectation and the RFC text that cites the code. No design change |
| A misuse that was rejected now compiles (linearity, sealing, capability or trait checks) | Negative gate reports "misuse accepted" | Stay. The guarantee the fixture names would be lost |
| The language gains a feature the design works around (overloading, aliases, imports, associated types, enum discriminants) | The canary fixture compiles, so the negative gate fails | The pin-change pull request deletes the canary and opens an issue to review the affected RFC. The design does not change inside the pin change |
| `std.mem.volatile_zero` or `volatile_zero_slice` is renamed, removed or lowered differently | `blood check`; scrub witness ([RFC-0004](RFC-0004-wholeblood-and-dialysis.md#how-tests-observe-wiping)) | Stay until RFC-0004 is amended with a primitive that passes the witness |
| Service, layer or `provide` syntax changes | `blood check` | Apply `blood rewrite`; if the change is not mechanical, amend the mapping table in the same pull request |
| Manifest schema changes (`caps`, `ffi`, `test_deps`) | `blood check`; manifest rules of the zero-unsafe gate | Amend [RFC-0002](RFC-0002-workspace-layout-and-zero-unsafe-policy.md) in the same pull request |
| Generated code changes behaviour | Known-answer tests; differential parity on native and Wasm | Stay. A change of output bytes under an unchanged source is a toolchain defect |
| Output of `blood map` changes shape | Layering, signature and visibility gates fail closed on output they cannot parse | Update the gate parsers in the pin-change pull request |
| The pinned release becomes unavailable upstream | Toolchain install step fails | CI installs from the mirror assets; TC-2 applies unchanged |

## Alternatives Considered

### A version range or "latest"

Considered because fixes arrive quickly in a pre-alpha toolchain. Rejected: upstream promises no
compatibility before 1.0, fixtures assert exact diagnostic codes, and a build that depends on the
day it ran cannot be a reference.

### A mature host language

Considered: Rust has audited constant-time and zeroization crates, a stable Wasm target and
familiar tooling. Rejected: PRD section 1 asks for a Blood-typed reference whose capability rows,
linearity and absence of unsafe code are checked by the Blood compiler. In another language those
properties would be conventions or third-party lints, and the dependency tree would contain
`unsafe`.

### Waiting for the surface the PRD assumed

Considered because the PRD reads naturally with effect rows and multiple dispatch. Rejected: no
released toolchain has that surface, and the mapping keeps every guarantee the PRD asks for. The
two things lost are cosmetic or deliberate: one `seal` name (A4) and resumption (A2).

### Emulating multiple dispatch at run time

Considered: one `seal(profile, ..)` taking a profile value and branching inside keeps the PRD's
call shape. Rejected: mixing a 768 key with a 512 ciphertext would become a run-time error, which
contradicts PRD section 3, FR4, and every caller would carry the union of all capability rows,
which contradicts FR1.

### Vendoring the toolchain binaries in the repository

Considered as the strongest protection against the release disappearing. Rejected: large
platform-specific binaries in git history; a recorded digest plus mirror assets gives the same
assurance.

### Mathlib or Batteries for the Lean package

Considered for their algebra and tactic libraries. Rejected: the required theorems go through
with core `grind` and `decide +kernel` on the pinned release, and a library dependency would add
its own pin cadence, build time and trust surface.

### Trusting the manifest pin without a CI assertion

Considered because `workspace.blood` already names the version. Rejected: `BLOOD_TOOLCHAIN`
overrides the manifest, and a default compiler of another version could be used silently on a
runner with auto-download enabled.

## Drawbacks

- A defect in 0.0.27 stays until a pin change; workarounds live in the library and must be
  removed later.
- Call sites are verbose: fully qualified names and no aliases.
- Tests are coupled to compiler diagnostics. Every pin change re-validates the fixture set.
- Two PRD ideas are weakened on purpose: handlers cannot resume, and `seal` is three functions.
- Contributors on Windows cannot run the full workflow.

## Migration / Rollout

### Initial adoption

There is nothing to migrate: the repository contains no code.

1. `v0.1-M0 Foundations`: the workspace issue commits `workspace.blood` with the pin and
   `package.lock` (TC-3). The pins issue adds `tools/pins/check` (TC-1, `toolchain.version_pin`).
   The CI skeleton issue commits `tools/pins/blood.sha256`, uploads the mirror assets and adds
   the setup action, which verifies the archive, runs `tools/pins/check` and fetches the locked
   packages; every other Blood command runs with `--frozen` (TC-2, `toolchain.archive_digest`, `toolchain.lock_frozen`).
2. `v0.1-M0 Foundations`: the `negative` runner arrives with its self-tests
   ([RFC-0021](RFC-0021-ci-gates-and-change-isolation.md#migration--rollout)), and the canary
   issue adds the ten canary fixtures of [Testing Strategy](#testing-strategy) (TC-5). They use
   local stand-in types, so they need no library type.
3. `v0.1-M1 Lean core spec and proofs`: `spec/lean-toolchain` lands with the package skeleton,
   and the Lean job asserts TC-4 (`lean.core_only`) from then on.
4. `v0.1-M3 Effects, linearity, state safety`: `negative.absorb_calls_assay` arrives with the
   `Assay` service ([RFC-0006](RFC-0006-assay-rejection-service.md)), and the typing fixtures of
   the other RFCs complete TC-5 (`mapping.rows_have_fixtures`).

### Changing the Blood pin

The cadence is reviewed at each milestone exit (OQ-6). A change is one pull request, labelled
`optimization` so that the spec-lock gate rejects any edit under `spec/` or `vectors/golden/`
([RFC-0021](RFC-0021-ci-gates-and-change-isolation.md)). Commands are those of the toolchain's
upgrade guide.

1. `blood toolchain install X.Y.Z`. Read `share/migrations/UPGRADE.md` and `api-diff.txt` in the
   installed toolchain directory. List every row of the mapping table, every source rule and
   every breakage row the notes touch, in the pull request description.
2. `blood pkg update`. This moves the `.Blood` entries of `package.lock` to `refs/tags/vX.Y.Z`.
3. `blood rewrite --to X.Y.Z`, review the preview, then repeat with `--apply` on a clean tree.
   This applies the bundled migrations and sets `toolchain:` in `workspace.blood`.
4. `blood lint --fix --dry-run`, review, then `blood lint --fix`.
5. Record the new archive digests in `tools/pins/blood.sha256`, upload the mirror assets, and
   update the pin table of this RFC, the dependency table in
   [spec 01](../spec/01-architecture.md#external-dependencies) and the changelog "Pins" block.
6. Run every required job. Acceptance conditions:
   - `blood check`, `blood lint` and `blood test` pass in development and release modes;
   - every gate passes, with each change to a fixture expectation explained by a row of the
     breakage table;
   - known-answer and differential jobs pass on native and Wasm with `spec/` and
     `vectors/golden/` untouched;
   - benchmark size gates pass, and timing baselines are re-recorded with the reason stated
     ([RFC-0022](RFC-0022-versioning-licensing-and-release-policy.md#pin-changes)).
7. If a breakage row says "stay", close the pull request and link the upstream report from the
   milestone review issue.

Rollback is a revert of the pull request. Nothing persisted by sanguine depends on the compiler
version.

RISK: steps 1 to 4 quote toolchain documentation and have not been exercised, because no release
after 0.0.27 was evaluated. Resolution: the first pin-change pull request records every deviation
and amends this section.

### Changing other pins

The Lean pin changes by a `spec-change` pull request: edit `spec/lean-toolchain`; `lake build`
and the axiom gate must pass, and regenerated golden traces must be byte-identical. Node, Python
and runner image changes are ordinary pull requests that pass every required job. Vector and
reference pins follow [RFC-0017](RFC-0017-kat-harness-and-vector-provenance.md) and
[RFC-0022](RFC-0022-versioning-licensing-and-release-policy.md#pin-changes).

## Testing Strategy

| Test | Input | Expected |
|---|---|---|
| `toolchain.version_pin` | `tools/pins/check blood` with the pinned compiler; with a `blood` on `PATH` that reports another version; with no `blood` on `PATH` | Exit 0, and the first line of `blood --version` begins with `blood 0.0.27 `; exit 1 with a line naming the tool, the pinned and the found version; exit 2. In CI a non-zero exit fails the job before any build step |
| `toolchain.archive_digest` | The downloaded archive and `tools/pins/blood.sha256` | Digests equal; a one-byte change to the recorded digest makes the install step exit non-zero |
| `toolchain.lock_frozen` | `blood --frozen check` after editing the hash of `verify` in `package.lock` | Exit 1. Observed under 0.0.27: "missing or invalid package provenance receipt for verify" with the flag, "package hash mismatch before parse: verify" without it and from `blood pkg fetch` |
| `lean.core_only` | `spec/` Lake configuration and manifest | No dependency entries; otherwise the `axioms` gate fails in the `lean` job (rule LP-1 of [RFC-0015](RFC-0015-lean-spec-architecture-and-proofs.md)). Asserted from M1 |
| `negative.absorb_calls_assay` | A copy of `absorb` that calls `Assay.reject` and declares no `needs` | `service_wiring` |
| `negative.canary_undeclared_failure` | A function that executes `fail` on a type of the fixture and declares no `fails` | `unhandled_failure` |
| `negative.canary_overload` | Two functions named `seal` with different parameter types | `duplicate_definition` |
| `negative.canary_type_alias` | `pub type Alias = Local`, where `Local` is a struct of the fixture | `unsupported_type` |
| `negative.canary_associated_type` | A trait with `type Secret;` | `syntax_error` |
| `negative.canary_generic_trait_method` | A trait with `fn decode<T>(bytes: [u8]) -> T;` | `not_built_yet` |
| `negative.canary_dyn_trait` | A parameter of type `dyn Local`, where `Local` is a trait of the fixture | `unsupported_type` |
| `negative.canary_as_cast` | `x as u32` | `syntax_error` |
| `negative.canary_import` | An `import` line that names a namespace of the fixture | `syntax_error` |
| `negative.canary_enum_discriminant` | `pub enum Id { MlKem512 = 0x0101 }` | `syntax_error` |
| `negative.canary_relative_path` | A reference to a sibling namespace of the fixture by a path that does not start at the root | `unbound_name` |
| `mapping.rows_have_fixtures` | The diagnostic column of the mapping table and the marker lines under `tests/negative/` | Every code in the column is the expected code of at least one fixture. Holds from M3, when the typing fixtures exist |

The ten canaries use local stand-in types and need no library type, so they run from M0.
`negative.absorb_calls_assay` needs the `Assay` service and arrives in M3. All eleven fixtures
were run against 0.0.27 as separate packages through the fixture runner of
[RFC-0002](RFC-0002-workspace-layout-and-zero-unsafe-policy.md#negative-compile-fixtures) and
produced exactly the listed codes. In that run `canary_undeclared_failure`, `canary_type_alias`,
`canary_dyn_trait` and `canary_import` named library items where the committed form names items
of the fixture. The positive side of the mapping needs no test of its own: the examples are
library source, compiled by `blood check` on every commit.

The committed forms of those four canaries were compiled when they were added, and each produced
the listed code. Of the ten, `canary_relative_path` needs care: a path to a sibling namespace is
rejected, but a path to a child namespace resolves (`inner.one()` in `neg.x` reaches
`neg.x.inner.one`).

## Open Questions

- OQ-6, cadence for moving past Blood 0.0.27. Owner: AbdelStark. Resolution: reviewed at each
  milestone exit; the review issue records a decision to stay or to open a pin-change pull
  request under the procedure above.

## References

- `PRD.md` section 1 (goal), section 3 (FR1, FR2, FR4, FR6), section 6 (toolchain risk).
- [spec 00 — Overview](../spec/00-overview.md#reconciliation-with-the-prd): DEV-1 to DEV-14,
  assumption A-1, risks R-1 and R-2.
- [spec 01 — Architecture](../spec/01-architecture.md#external-dependencies).
- [spec 04 — Error model](../spec/04-error-model.md#traps): NT-1 to NT-4.
- [RFC-0002](RFC-0002-workspace-layout-and-zero-unsafe-policy.md),
  [RFC-0003](RFC-0003-profile-dispatch.md), [RFC-0004](RFC-0004-wholeblood-and-dialysis.md),
  [RFC-0021](RFC-0021-ci-gates-and-change-isolation.md),
  [RFC-0022](RFC-0022-versioning-licensing-and-release-policy.md).
- Blood 0.0.27, `github.com/anomalyco/blood`, tag `v0.0.27`: language, effects, ownership,
  packages and upgrading guides shipped with the toolchain (`blood guide <topic>`).
- Lean 4 release v4.37.0, `github.com/leanprover/lean4`.
