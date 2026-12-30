# RFC-0006: Assay Rejection Service

- Status: Accepted
- Authors: AbdelStark
- Created: 2026-12-30
- Target milestone: v0.1-M3 Effects, linearity, state safety

## Summary

Malformed public input is rejected in one kind of place only: the constructors that turn untrusted
bytes into typed values. They report through the `Assay` service. `Assay.reject(why)` returns a
`Rejected` value and every call site is `fail Assay.reject(why)`, so a layer decides what is
recorded and how much detail the caller sees, and never whether the input is accepted.
`Assay.Strict` returns the class only and records nothing; `Assay.Audit` returns the detail and
keeps a bounded ordered log. This RFC fixes the rejection taxonomy and its class mapping, the
catalogue and order of checks, the split between pure checks and the service call, invariants AS-1
to AS-6, and the mechanical checks that keep `pulse.absorb` and `clot.verify` from reaching the
service, which is the compile-time form of PRD section 3, FR5.

## Motivation

- PRD section 2 puts "Assay.reject with StrictAssay and AuditAssay handlers for malformed inputs
  and test diagnostics" in scope.
- PRD section 3, FR5 requires `pulse.absorb` to perform implicit rejection "rather than leaking
  validity via Assay.reject". The design must make that leak impossible, not merely absent.
- PRD section 3, FR1 requires the capability to appear in signatures.
- FIPS 203 sections 7.2 and 7.3 require input checks on encapsulation keys, decapsulation keys and
  ciphertexts. BIP-363 requires an imported secret key to be checked against a recomputation.

Scenarios this design must handle:

1. A server receives a 1,183-byte ML-KEM-768 encapsulation key. `PublicKey.from_bytes` fails;
   under `Assay.Strict` the caller learns the class `Length` and nothing else.
2. The conformance harness runs the ACVP `encapsulationKeyCheck` group under `Assay.Audit` and
   reports which coefficient of a rejected key was unreduced.
3. An attacker submits modified ciphertexts of the right length. No rejection exists for them:
   `absorb` returns the implicit-rejection secret and has no way to call `Assay`.
4. A contributor adds an early exit to `clot.verify` that calls `Assay.reject`. The compiler
   rejects the call, and the signature gate rejects the fix of adding `needs { Assay }`.

## Goals

- Every `Rejection` variant is raised by exactly one check of the catalogue and is tested under
  both layers.
- The class of a rejection is the same under both layers; detail exists only under `Assay.Audit`.
- No layer can make a malformed input continue (AS-1).
- `pulse.absorb` and `clot.verify` have no `needs` clause (AS-3), checked by compiler and gate.
- Checks run in a fixed order and report the first failure (AS-5).
- No rejection carries secret-derived data (AS-4).
- The audit log has a fixed upper bound on memory (AS-6).

## Non-Goals

- Reporting invalid signatures or decapsulation mismatches. Those are results, not failures
  ([04 — Error model](../spec/04-error-model.md#results-that-are-not-failures)).
- Validating messages, which are opaque, or internal engine conditions, which are `sanguine.Fault`.
- The conformance runners. PRD section 4 places them in `assay`; they live in the separate package
  `sanguine.assay.harness` ([RFC-0016](RFC-0016-traces-and-differential-conformance.md),
  [RFC-0017](RFC-0017-kat-harness-and-vector-provenance.md)).
- A logging sink. The audit log is in memory and is read by the caller.
- Import-time checks that the standards do not define: ML-DSA and SLH-DSA secret keys get a length
  check only.
- How Wasm exports surface a rejection of their arguments ([RFC-0018](RFC-0018-wasm-abi-and-build.md)).

## Proposed Design

### Types and services

```blood
namespace sanguine.assay

@derive(Copy, Eq, Show) pub enum Class { Length, Encoding, Range, Structure }

@derive(Copy, Eq, Show)
pub enum Rejection {
    PublicKeyLength { got: u64, want: u64 },
    SecretKeyLength { got: u64, want: u64 },
    CiphertextLength { got: u64, want: u64 },
    SignatureLength { got: u64, min: u64, max: u64 },
    EncapsKeyModulus { coefficient: u64 },
    DecapsKeyHash,
    SecretKeyInconsistent,
    ContextLength { got: u64 },
    StructureShape { shape: u8 },
    StructureDepth { shape: u8, depth: u8 },
}

@derive(Copy, Eq, Show) pub struct Rejected { pub class: Class, pub detail: Option<Rejection> }

pub fn Rejection.class(why: Rejection) -> Class
pub const AUDIT_CAPACITY: u64 = 1024

pub service Assay { fn reject(why: Rejection) -> Rejected; }
pub service Assay.AuditControl { fn drain() -> Vec<Rejection>; fn count() -> u64; }

pub layer Assay.Strict: Assay
pub layer Assay.Audit: Assay, Assay.AuditControl
```

`Rejection.class` is the single definition of the class mapping. Both layers call it.

| Variant | Class | Wasm status |
|---|---|---|
| `PublicKeyLength`, `SecretKeyLength`, `CiphertextLength`, `SignatureLength` | `Length` | `-1` |
| `EncapsKeyModulus`, `DecapsKeyHash`, `SecretKeyInconsistent` | `Encoding` | `-2` |
| `ContextLength` | `Range` | `-3` |
| `StructureShape`, `StructureDepth` | `Structure` | `-4` |

### Invariants

| Id | Invariant | Enforced by |
|---|---|---|
| AS-1 | `reject` returns a value and cannot fail. Every call site has the form `fail Assay.reject(why)`. A layer chooses what to record and what detail to return; it cannot make a constructor continue | Service signature; gate rule GA-2; test `assay.strict_vs_audit` |
| AS-2 | Only validation of public input in a facade constructor calls `Assay`. Tier 0 and tier 1 code never calls it and never names an `assay` type other than inside `sanguine.assay` itself | Layering gate (LAY-1, LAY-2); gate rule GA-3 |
| AS-3 | `pulse.absorb` and `clot.verify` have no `needs` clause, so they cannot call `Assay` | Compiler; gate rule GA-1; fixture `negative.absorb_calls_assay` |
| AS-4 | `Rejection` payloads are lengths, small indices and public header bytes. No variant carries a byte string, a coefficient value, or anything computed from secret-key material | The type definition; review |
| AS-5 | Deterministic first failure. Each constructor runs its checks in the order of the catalogue and reports the first that fails. A failed construction calls `reject` exactly once; a successful one never calls it | Tests `assay.first_failure`, `assay.accept_is_silent` |
| AS-6 | Bounded audit log. `Assay.Audit` retains the first `AUDIT_CAPACITY` rejections since the last drain, in order. `count()` counts every rejection since the last drain, retained or not | Test `assay.audit.bounded` |

### Check catalogue

The checks of a constructor run top to bottom (AS-5). A length check is always first, so every
later check indexes inside the input (NT-1).

| Constructor | Check | Variant on failure | Source |
|---|---|---|---|
| `pulse.PublicKey.from_bytes<P>` | 1. Length equals `sizes().public_key` | `PublicKeyLength { got, want }` | FIPS 203 section 7.2 type check; FIPS 204 Table 2; FIPS 205 Table 2; BIP-363 key format |
| | 2. ML-KEM only: each of the `256k` twelve-bit coefficients in the first `384k` bytes is below 3329 | `EncapsKeyModulus { coefficient }`, the index in decoding order of the first offender | FIPS 203 section 7.2 modulus check |
| `pulse.SecretKey.from_bytes<P>` | 1. Length equals `sizes().secret_key` | `SecretKeyLength { got, want }` | FIPS 203 section 7.3 type check; key formats of the other schemes |
| | 2. ML-KEM only: `H(dk[384k : 768k + 32])` equals `dk[768k + 32 : 768k + 64]` | `DecapsKeyHash` | FIPS 203 section 7.3 hash check |
| | 2. SHRINCS only: the shape byte is 0 or 1 | `StructureShape { shape }` | BIP-363 `InvalidFxmssStructure` |
| | 3. SHRINCS only: depth is 1 to 255 for shape 0, 1 to 20 for shape 1 | `StructureDepth { shape, depth }` | BIP-363; `BXMSS_ACCEPTED_DEPTH` |
| | 4. SHRINCS only: `sl_root` and `sf_root` recomputed from the seeds and the structure equal the stored roots | `SecretKeyInconsistent` | BIP-363, secret key import |
| `pulse.Ciphertext.from_bytes<P>` | Length equals `sizes().ciphertext` | `CiphertextLength { got, want }` | FIPS 203 section 7.3 type check |
| `clot.Signature.from_bytes<P>` | Length is within `[signature_min, signature_max]` | `SignatureLength { got, min, max }` | FIPS 204 Table 2; FIPS 205 Table 2; BIP-363 signature format |
| `clot.Context.from_bytes` | Length is at most 255 | `ContextLength { got }` | FIPS 204 Algorithms 2 and 3; FIPS 205 Algorithms 22 and 24; BIP-363 `ContextTooLong` |
| `clot.Structure.unbalanced(depth)` | Depth is at least 1 | `StructureDepth { shape: 0, depth }` | BIP-363 |
| `clot.Structure.balanced(depth)` | Depth is 1 to 20 | `StructureDepth { shape: 1, depth }` | BIP-363; `BXMSS_ACCEPTED_DEPTH` |

Decisions embedded in the catalogue:

- **Signatures get a range check only.** For fixed-size schemes `min == max`, so the check is
  exact. For SHRINCS the valid length depends on the first byte and the leaf depth; deciding it
  requires parsing the signature, which is verification. A SHRINCS signature whose length does not
  match its indicator is therefore an invalid signature (`verify` returns `false`), not a
  rejection. Every other property of a signature is likewise decided by `verify`.
- **The decapsulation key's embedded encapsulation key is not given the modulus check.** FIPS 203
  section 7.3 does not require it, and `ByteDecode12` (FIPS 203 Algorithm 6) reduces modulo q, so
  decapsulation is total on such keys.
- **ML-DSA and SLH-DSA secret keys are checked for length only.** FIPS 204 and FIPS 205 define no
  import check. The engines are total on any byte string of the right length (NT-1); a secret key
  that was not produced by key generation may yield signatures that do not verify.
- **The hash check and the consistency check compare public values**: a hash of the encapsulation
  key, and tree roots that also appear in the public key. Their timing reveals nothing secret, so
  they fall under the rule for public data in
  [06 — Security](../spec/06-security.md#side-channels) and carry no constant-time requirement.
- **SHRINCS secret-key import costs one key generation**, because check 4 rebuilds both trees. At
  balanced depth 20 that is 547,649,022 SHA-256 compressions by the figure BIP-363 publishes.
  Import never enrols state ([RFC-0013](RFC-0013-veinstate-and-safe-fallback.md)).
- **`StructureShape` is raised only by secret-key import.** The two `Structure` constructors fix
  the shape by their name.

### Pure checks and the service call

The checks are pure functions; only the constructor touches the service. Each profile supplies its
checks through `pulse.Encoding` ([RFC-0003](RFC-0003-profile-dispatch.md)):

```blood
pub trait Encoding {
    fn id() -> ProfileId;
    fn sizes() -> Sizes;
    fn check_public(bytes: [u8]) -> Option<sanguine.assay.Rejection>;
    fn check_secret(bytes: [u8]) -> Option<sanguine.assay.Rejection>;
}

pub fn PublicKey.from_bytes<P: Encoding>(bytes: [u8]) -> PublicKey<P>
    needs { sanguine.assay.Assay } fails { sanguine.assay.Rejected } {
    if Encoding.check_public<P>(bytes) is .Some(why) { fail sanguine.assay.Assay.reject(why) }
    PublicKey { bytes: bytes.to_vec() }
}
```

`SecretKey.from_bytes` has the same shape with `check_secret`. Static trait functions are called
with the trait named, as [RFC-0003](RFC-0003-profile-dispatch.md#call-sites) requires everywhere in
the library. Constructors whose check needs only sizes build the rejection themselves:

```blood
pub fn Signature.from_bytes<P: sanguine.pulse.Encoding + VerifyProfile>(bytes: [u8]) -> Signature<P>
    needs { sanguine.assay.Assay } fails { sanguine.assay.Rejected } {
    let s = sanguine.pulse.Encoding.sizes<P>()
    if bytes.len() < s.signature_min || bytes.len() > s.signature_max {
        fail sanguine.assay.Assay.reject(.SignatureLength { got: bytes.len(), min: s.signature_min, max: s.signature_max })
    }
    Signature { bytes: bytes.to_vec() }
}
```

Checks run on the caller's view before any allocation, so a rejected input leaves no copy in
memory owned by the library (EM-6).

The `Encoding` implementations live in tier 2 and translate engine predicates into `Rejection`
values. Engines do not name `assay` types, because the layering permits no edge from an engine to
`sanguine.assay` ([01 — Architecture](../spec/01-architecture.md#library-layering)). The checks
use three engine functions:

| Engine function | Use by the check | Owner |
|---|---|---|
| `sanguine.mlkem.derand.first_unreduced_coefficient(encoded: [u8]) -> Option<u64>` | Called on the first `384k` bytes after the length check. Index of the first twelve-bit field at or above 3329, else `.None` | [RFC-0009](RFC-0009-ml-kem.md) |
| `sanguine.mlkem.derand.embedded_hash_matches(params: sanguine.mlkem.Params, dk: [u8]) -> bool` | Called after the length check. `true` exactly when the stored hash matches | [RFC-0009](RFC-0009-ml-kem.md) |
| `sanguine.shrincs.derand.keygen(params, seed, shape, depth, mut sk, mut pk) -> bool` | Called after the length, shape and depth checks, on `bytes[0..48]` and the structure bytes, into scratch. `check_secret` compares the recomputed roots with `bytes[48..64]` and `bytes[66..82]` and scrubs the scratch through a sink of `sanguine.dialysis` before returning | [RFC-0012](RFC-0012-shrincs-baseline.md#key-generation-and-import) |

### Layers

```blood
pub layer Assay.Strict: Assay {
    fn reject(why: Rejection) -> Rejected { Rejected { class: Rejection.class(why), detail: .None } }
}

priv struct AuditState { kept: Vec<Rejection>, seen: u64 }

pub layer Assay.Audit: Assay, Assay.AuditControl {
    let state: std.sync.Shared<std.sync.Mutex<AuditState>> =
        std.sync.Shared.new_mutex<AuditState>(AuditState { kept: [], seen: 0 })

    fn reject(why: Rejection) -> Rejected {
        std.sync.Shared.with_mutex<AuditState, ()>(state) { mut st =>
            if st.kept.len() < AUDIT_CAPACITY { st.kept.push(why) }
            if st.seen < 18446744073709551615u64 { st.seen = st.seen + 1 }
        }
        Rejected { class: Rejection.class(why), detail: .Some(why) }
    }
    fn drain() -> Vec<Rejection> {
        std.sync.Shared.with_mutex<AuditState, Vec<Rejection>>(state) { mut st =>
            let out = st.kept.clone()
            st.kept.clear()
            st.seen = 0
            out
        }
    }
    fn count() -> u64 {
        std.sync.Shared.with_mutex<AuditState, u64>(state) { mut st => st.seen }
    }
}
```

| Layer | `Rejected.class` | `Rejected.detail` | Records | Use |
|---|---|---|---|---|
| `Assay.Strict` | `Rejection.class(why)` | `.None` | nothing | Production-shaped roots: the answer to a peer reveals the class only (OB-2) |
| `Assay.Audit` | same | `.Some(why)` | the first 1,024 rejections since the last drain | Tests, conformance runs, the playground |

`drain()` returns the retained rejections in order and resets both the list and the counter.
`count()` is the number of rejections since the last drain; a value above `AUDIT_CAPACITY` tells
the reader that later entries were not retained. The counter saturates. Each `provide` block
creates a fresh log. Swapping the layers changes neither which inputs are accepted nor any
cryptographic output (OB-3). This code was compiled and run with the tests named below.

### Keeping decapsulation and verification away from the service

Three mechanisms, in increasing distance from the compiler:

1. **Capability typing.** A function without `needs { Assay }` cannot call `Assay.reject`, nor any
   function that needs the service: the compiler rejects it (`service_wiring` for the direct
   call). `pulse.absorb` and `clot.verify` are declared without the clause.
2. **Signature gate.** The rows of [02 — Public API](../spec/02-public-api.md#capability-rows) are
   compared with `blood map --sig` output by `tools/gate/signatures`, item (a) of
   [RFC-0021](RFC-0021-ci-gates-and-change-isolation.md#gate-scripts), so adding the clause to
   either function fails the build. GA-1 names the rows this RFC depends on.
3. **Token rules** GA-2 to GA-5, run by `tools/gate/layering`, which already makes the textual
   scan for LAY-2
   ([RFC-0002](RFC-0002-workspace-layout-and-zero-unsafe-policy.md#tiers-and-the-layering-gate)).
   They cover the non-test sources of the library package, which is `pkg/sanguine/` without the
   nested packages `assay/harness` and `wasm`:

| Rule | Statement | Protects |
|---|---|---|
| GA-1 | `pulse.absorb` and `clot.verify` have no `needs`; each `from_bytes` and `Structure` constructor has exactly `needs { Assay }` and `fails { Rejected }` | AS-3 |
| GA-2 | Every occurrence of `Assay.reject(`, with or without the qualifier `sanguine.assay.` in front of it, is immediately preceded by `fail ` | AS-1 |
| GA-3 | `Assay.reject(` occurs only in files of `sanguine.pulse` and `sanguine.clot` | AS-2 |
| GA-4 | A `Rejected` value is constructed only in `pkg/sanguine/assay/`. Outside it neither `Rejected {` nor the field name `detail` appears, because the type can be left out of a literal | AS-1: a constructor cannot bypass the layer with a hand-built value |
| GA-5 | No `provide` block appears | The library never provides a layer for itself, so no function can hide a service behind a local layer |

Ownership: GA-1 is checked by `tools/gate/signatures`; GA-2 to GA-5 are added to
`tools/gate/layering` in `v0.1-M3` by the issue that introduces the first `Assay.reject` call
site. That is the issue of the two layers, whose tests call it, so the rules are active before
the first constructor is merged. A violation is one line `path:line: layering: GA-n ...` on
standard error and exit 1, the form every gate uses ([RFC-0021](RFC-0021-ci-gates-and-change-isolation.md#gate-scripts)). The
self-test fixtures live in `tests/gates/layering/` and run through `tests/gates/run`.

A root that verifies from raw bytes and wants one bit maps a rejection to "invalid" itself:

```blood
let key = sanguine.pulse.PublicKey.from_bytes<P>(pk_bytes) catch { _ => { return false } }
```

### Failure modes

| Failure | Detection | System response |
|---|---|---|
| Malformed key, ciphertext, signature, context or structure | Catalogue check | The constructor fails with `Rejected`; no typed value exists; nothing is retried; under `Assay.Audit` the rejection is recorded |
| Input fails several checks | Fixed order | Only the first failure is reported and recorded (AS-5) |
| Audit log holds `AUDIT_CAPACITY` entries | Length test in `reject` | The rejection is counted and returned with full detail; it is not retained. The constructor still fails |
| Caller never drains | By construction | Memory stays bounded at 1,024 entries |
| A layer written elsewhere returns a class that differs from `Rejection.class(why)` | Not detectable by the library | The caller sees that class; the input is still rejected (AS-1) |
| A layer written elsewhere performs slow or blocking work in `reject` | Not detectable | Rejection is delayed. Timing of rejections concerns public input only |
| Allocation failure while copying accepted bytes or growing the log | Trap | Process or instance terminates ([04 — Error model](../spec/04-error-model.md#traps)) |

## Alternatives Considered

### `reject` as a failing operation

`fn reject(why: Rejection) fails { Rejected }`, called as `Assay.reject(why)?`, is the closest
match to the PRD's wording. Rejected on evidence: a layer body is ordinary code, and a layer whose
`reject` returns normally lets the constructor continue. Such a lenient layer was compiled, and
under it a key of the wrong length was accepted. With a returned value and `fail` at the call
site, acceptance is not in the layer's power.

### No service: constructors fail with `Rejection` directly

Considered because it is the smallest design and the constructors would be pure. Rejected: the
amount of detail a deployment may reveal is a decision of the root program, which is what layers
express. Without a service every caller receives full detail and must remember to strip it before
answering a peer, so OB-2 would rest on discipline in every application. The PRD also names the
service and both layers as scope.

### Explicit rejection inside `absorb` or `verify`

Reporting a malformed ciphertext or signature through `Assay` from inside the operation would give
better diagnostics. Rejected: for ML-KEM it is the validity oracle that FIPS 203 implicit
rejection exists to remove (PRD FR5), and for signatures it distinguishes failure reasons that
help only a forger.

### Constructors returning `Result`

`from_bytes -> Result<PublicKey<P>, Rejected>` avoids `fails` clauses. Rejected: Blood's `try`
already turns a failing call into a `Result` where a caller wants one, `?` and `catch` cover the
other uses, and the toolchain's naming convention already expects `from_*` constructors to
declare `fails`.

### Unbounded audit log, or a sink

An unbounded log is simpler and never loses detail; a sink (console, callback) never holds memory.
Rejected: the number of rejections is controlled by whoever sends malformed input, so an unbounded
log is a memory-exhaustion vector in any long-lived process that forgets to drain, and a sink
needs a capability that the library manifest does not grant.

### Richer payloads

Carrying the offending coefficient value or the differing hash bytes would make reports more
direct. Rejected by AS-4: a uniform rule that payloads never contain input-derived byte strings
needs no per-variant secrecy argument, and the index or the bare variant is enough to locate the
defect.

## Drawbacks

- Every constructor needs a layer, and no default exists. A caller that does not care still writes
  `provide { sanguine.assay.Assay.Strict }`.
- The call-site form of AS-1 is enforced by a token scan. The type system accepts a call that
  drops the returned value.
- `Assay.Strict` hides detail from legitimate operators as well as from peers.
- The audit log drops detail beyond 1,024 undrained entries.
- SHRINCS secret-key import is as expensive as key generation.
- ML-DSA and SLH-DSA secret keys are not checked for internal consistency.
- `Rejection` is a closed list; a new variant breaks exhaustive matches in callers.

## Migration / Rollout

1. `v0.1-M3 Effects, linearity, state safety`: types, service, both layers, `Rejection.class`,
   `Context.from_bytes`, `Structure.unbalanced`, `Structure.balanced`, the fixture
   `negative.absorb_calls_assay`, rules GA-2 to GA-5 in `tools/gate/layering` with
   `gate.layering.assay_rules`, the GA-1 rows in `tools/gate/signatures.expected`, and the tests
   of this RFC that need no engine. The length, context and structure rows run through the
   constructors, whose `Encoding` instances carry sizes and length checks from this milestone
   ([RFC-0003](RFC-0003-profile-dispatch.md#migration--rollout)). The four variants that only a
   scheme check produces (`EncapsKeyModulus`, `DecapsKeyHash`, `SecretKeyInconsistent`,
   `StructureShape`) run through a stand-in profile declared in the test file.
2. `v0.1-M4 FIPS 203/204/205 compliance`: the scheme checks of ML-KEM inside `check_public` and
   `check_secret`, with the rows of the tests above that need them; `mlkem.import_checks`,
   `mldsa.context_limit` and the ACVP key-check groups.
3. `v0.1-M5 SHRINCS and differential gate`: the SHRINCS consistency check, with the rows that
   need a SHRINCS secret key, and `shrincs.import_consistency`.
4. The session Assay mode (`sg_assay_mode`, `sg_assay_drain`) belongs to `sanguine.wasm` and
   lands with the session exports, by the rollout of
   [RFC-0018](RFC-0018-wasm-abi-and-build.md#migration--rollout).

`sanguine.assay` is tier A. A new `Rejection` variant is a minor-release change; the class of an
existing variant and the class-to-status mapping do not change within Wasm ABI version 1
([RFC-0022](RFC-0022-versioning-licensing-and-release-policy.md#stability-tiers)). Nothing exists
to migrate from.

## Testing Strategy

`assay.strict_vs_audit` runs every row below under both layers and expects: the listed class under
both; `detail` `.None` under Strict and the listed variant under Audit; the audit log in call
order.

| Input | Expected variant | Class |
|---|---|---|
| ML-KEM-768 encapsulation key of 1,183 bytes | `PublicKeyLength { got: 1183, want: 1184 }` | `Length` |
| ML-DSA-44 secret key of 2,561 bytes | `SecretKeyLength { got: 2561, want: 2560 }` | `Length` |
| ML-KEM-512 ciphertext of 767 bytes | `CiphertextLength { got: 767, want: 768 }` | `Length` |
| ML-DSA-65 signature of 3,310 bytes | `SignatureLength { got: 3310, min: 3309, max: 3309 }` | `Length` |
| SHRINCS signature of 547 bytes; of 5,778 bytes | `SignatureLength { got: 547, min: 548, max: 5777 }`; `{ got: 5778, .. }` | `Length` |
| Valid ML-KEM-768 key with coefficient 5 set to 3329 | `EncapsKeyModulus { coefficient: 5 }` | `Encoding` |
| Valid ML-KEM-768 decapsulation key with one bit flipped in bytes 2336 to 2367 (stored hash), and separately in bytes 1152 to 2335 (embedded key) | `DecapsKeyHash` | `Encoding` |
| Valid SHRINCS secret key with one bit flipped in `sl_root`, in `sf_root`, and with depth changed from 3 to 4 | `SecretKeyInconsistent` | `Encoding` |
| Context of 256 bytes | `ContextLength { got: 256 }` | `Range` |
| SHRINCS secret key with shape byte 2 | `StructureShape { shape: 2 }` | `Structure` |
| `Structure.unbalanced(0)`; `Structure.balanced(21)`; SHRINCS secret key with structure `(1, 21)` | `StructureDepth { shape: 0, depth: 0 }`; `{ shape: 1, depth: 21 }`; `{ shape: 1, depth: 21 }` | `Structure` |

| Test | Input | Expected |
|---|---|---|
| `assay.class_total` | Each of the ten variants | `Rejection.class` equals the class table |
| `observation.no_effect` | A test of the library package, which has `test_caps: [.Random]`: each facade operation on one valid and one malformed input per constructor, run under `Assay.Strict` and under `Assay.Audit`, each with `Marrow.KatReplay` and with `Marrow.Live` over a test platform layer that returns the scripted bytes | Outputs, failures and `Class` values are byte-identical across the four runs; only `Assay.AuditControl.count()` differs (OB-3 of [05 — Observability](../spec/05-observability.md)) |
| `assay.first_failure` | ML-KEM-768 key of 1,183 bytes whose first coefficient is 3329; valid key with coefficients 5 and 9 unreduced; SHRINCS secret key with shape 2 and depth 0; with structure `(1, 21)` and a flipped root | `PublicKeyLength` only; `coefficient: 5`; `StructureShape`; `StructureDepth`. `count()` is 1 after each |
| `assay.accept_is_silent` | One valid input per constructor, including a 255-byte context, `unbalanced(255)`, `balanced(20)`, and SHRINCS signatures of 548 and 5,777 bytes, under Audit | All accepted; `count()` is 0 |
| `assay.audit.bounded` | 1,029 rejections without draining, the first 1,024 distinguishable by `got` | `count()` is 1029; `drain()` returns the first 1,024 in order; then `count()` is 0 and `drain()` is empty |
| `negative.absorb_calls_assay` | Fixture `tests/negative/absorb_calls_assay/`, listed by [RFC-0001](RFC-0001-toolchain-and-language-mapping.md#testing-strategy): a copy of `absorb` that calls `Assay.reject` without declaring it | Passes rule NEG-3 of [RFC-0002](RFC-0002-workspace-layout-and-zero-unsafe-policy.md#negative-compile-fixtures) with code `service_wiring` |
| `gate.layering.assay_rules` | Fixture trees under `tests/gates/layering/`: `let r = Assay.reject(why)` in a `pulse` file (GA-2); `fail Assay.reject(why)` in a `marrow` file (GA-3); a hand-built `Rejected { .. }` in a `pulse` file, with the type and without it (GA-4); a `provide` block in a `clot` file (GA-5); a tree with none of these | Exit 1 with a line `path:line: layering: GA-n ...` naming the rule, for each of the first four; exit 0 for the last |

GA-1 has no self-test of its own: `gate.signatures.rows` of
[RFC-0021](RFC-0021-ci-gates-and-change-isolation.md#testing-strategy) covers a signature map in
which `pulse.absorb` needs `Assay`.

Covered elsewhere and required for this RFC to be complete: `mlkem.import_checks`,
`mldsa.context_limit` and `shrincs.import_consistency`
([07 — Testing strategy](../spec/07-testing-strategy.md#named-tests)); the ACVP
`encapsulationKeyCheck` and `decapsulationKeyCheck` groups, where a case passes when the
constructor's verdict equals the vector's expected verdict; and no-trap fuzzing of every
constructor with byte strings of every length from 0 to one above the profile's maximum, under
both layers (NT-1). AS-4 has no test: it is a property of the type definition and is checked by
review whenever a variant is added.

## Open Questions

None.

## References

- `PRD.md` section 2 (rejection service), section 3 (FR1, FR5), section 4 (module `assay`).
- [02 — Public API](../spec/02-public-api.md#sanguineassay--rejection-service),
  [04 — Error model](../spec/04-error-model.md#assayrejected--malformed-public-input),
  [05 — Observability](../spec/05-observability.md#invariants),
  [06 — Security](../spec/06-security.md#input-validation).
- [RFC-0001](RFC-0001-toolchain-and-language-mapping.md),
  [RFC-0003](RFC-0003-profile-dispatch.md), [RFC-0009](RFC-0009-ml-kem.md),
  [RFC-0010](RFC-0010-ml-dsa.md), [RFC-0011](RFC-0011-slh-dsa.md),
  [RFC-0012](RFC-0012-shrincs-baseline.md), [RFC-0013](RFC-0013-veinstate-and-safe-fallback.md),
  [RFC-0018](RFC-0018-wasm-abi-and-build.md),
  [RFC-0021](RFC-0021-ci-gates-and-change-isolation.md).
- FIPS 203, sections 7.2 and 7.3 (input checking) and Algorithm 6 (`ByteDecode`).
- FIPS 204, Table 2 (key and signature sizes) and Algorithms 2 and 3 (context length).
- FIPS 205, Table 2 and Algorithms 22 and 24 (context length).
- BIP-363 draft 0.2.0: key and signature formats, secret key import, `ContextTooLong`,
  `InvalidFxmssStructure`.
