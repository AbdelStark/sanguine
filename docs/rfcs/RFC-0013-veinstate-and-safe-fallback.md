# RFC-0013: VeinState and Safe Fallback

- Status: Accepted
- Authors: AbdelStark
- Created: 2026-12-30
- Target milestone: v0.1-M3 Effects, linearity, state safety

## Summary

SHRINCS has a stateful signing path built on one-time keys; signing two messages with one such key
lets an observer forge signatures. This RFC fixes how sanguine prevents that. A service,
`sanguine.clot.VeinState`, owns one counter per key. `clot.seal_vein` signs statefully only with a
counter the service has just reserved, holds it as a linear `LeafToken`, and signs with the
stateless path whenever the service answers anything else. The RFC states the service contract,
the layer obligations (VS-1 to VS-7), the signer and its invariants (SG-1 to SG-6), the two layers
shipped in 0.1, the failure modes, the layer conformance kit, and the obligations T-VS-1 to T-VS-4
on the Lean model `Shrincs.Signer`.

## Motivation

- BIP-363 draft 0.2.0 (section "On Managing State", commit
  `19e39029f73ff8a1b096ec67798d8d9675955406`) makes state handling a security requirement; the
  rules are listed in the mapping table below.
- The pinned reference takes the counter as an argument and, in the BIP's words (section
  "Reference Implementation"), "does nothing to prevent the same counter being used twice". An
  implementation has to supply that protection.
- PRD section 3, FR3 requires that uncertain, missing or exhausted state leads to a stateless
  signature and never to reuse of a stateful index. FR2 requires linear one-time signing tokens.
  FR7 requires a machine-checked statement of both.
- PRD section 3, FR1 requires every capability to appear in a function's signature. A counter in
  hidden global state, or passed by the caller as an integer, satisfies neither FR1 nor FR3.

## Goals

- G1. The only public way to produce a stateful SHRINCS signature obtains its counter from
  `VeinState.reserve` in the same call (rule OT-2, [spec 06](../spec/06-security.md#one-time-material)).
- G2. Every state condition other than a fresh reservation yields a valid stateless signature, and
  the caller can see which path was taken.
- G3. A layer author has a finite list of obligations, each stated so that a test can check it.
- G4. "No counter is used twice" is a Lean theorem about a model whose steps are replayed against
  the Blood signer.
- G5. Restoring or copying a secret key never creates stateful capacity.

## Non-Goals

- A durable layer (file, database, hardware counter). None ships in 0.1 (OQ-7).
- Protection against rollback that a layer cannot detect (assumption A-VS).
- Concurrent signing with one key from several tasks; BIP-363 forbids it.
- Counter export, import, backup or reset. No service has such an operation.
- The cryptography of either signing path ([RFC-0012](RFC-0012-shrincs-baseline.md)).

## Proposed Design

Every Blood block below was type-checked with Blood 0.0.27 against stand-in engine bodies, except
the declaration of `route`, which carries a RISK line. Names from other namespaces are fully
qualified; the language resolves no sibling namespace by relative name.

### Threat and rule mapping

A WOTS+C key signs one digest by revealing one value per hash chain. Two digests signed under one
key reveal two positions on most chains, which is enough to sign further digests. The stateful
path is safe only if each leaf of the FXMSS tree signs at most once.

| BIP-363 rule ("On Managing State") | Mechanism in sanguine |
|---|---|
| The counter never decrements | VS-1, VS-2; `seek` in the test layer is forward-only |
| Advance in persistent storage before computing the signature | VS-3; SG-1 |
| Record exhaustion before signing with the last counter | The write that issues counter `capacity - 1` also stores status `Exhausted` |
| If persisting fails, abort or use the stateless path | VS-4; SG-4 |
| No backup, restore, export or import of counters | No operation exists; key import never enrols (EN-3) |
| No concurrent signing | VS-7 |
| Without correct state, use only the stateless path | `Missing` and `Uncertain` answers; SG-4 |
| The counter is modified only by these updates | The record is private to the layer; the service has two operations |

### Service contract

```blood
namespace sanguine.clot

@derive(Copy, Eq, Show) pub struct KeyId { pub raw: [u8; 16] }
@derive(Copy, Eq, Show) pub enum Enrollment { Enrolled, Known, Refused }
@derive(Copy, Eq, Show) pub enum Reservation { Reserved { counter: u64 }, Missing, Uncertain, Exhausted }

pub service VeinState {
    fn enroll(key: KeyId, capacity: u64) -> Enrollment;
    fn reserve(key: KeyId) -> Reservation;
}
```

`KeyId` is `sf_root`: bytes 66 to 81 of the secret key, bytes 32 to 47 of the public key. The
counter protects the FXMSS leaves and `sf_root` names exactly that set. Two profiles that derive
the same stateful tree (the baseline and an experimental profile of
[RFC-0014](RFC-0014-shrincsplus-profile-slot-and-checker.md) generated from one seed and
structure) therefore share one record and cannot both sign at one leaf.

A layer keeps one record per key: `next`, `capacity` and a status `Active`, `Uncertain` or
`Exhausted` ([spec 03](../spec/03-data-model.md#veinstate-record) has the state diagram).
`VeinState.Volatile` has a fourth status, `Lost`, the tombstone described under
[Layers shipped in 0.1](#layers-shipped-in-01).

| Operation | Answer | What the layer asserts by giving it | Library response |
|---|---|---|---|
| `enroll(key, capacity)` | `Enrolled` | No record existed; `{ next: 0, capacity, Active }` is now stored | None; the key has stateful capacity in this store |
| | `Known` | A record existed and was not changed | None; the stored counter stands |
| | `Refused` | No record was created: no storage, `capacity` is 0, or the write could not be confirmed | None; the key signs statelessly in this store |
| `reserve(key)` | `Reserved { counter }` | The record was `Active` with `next == counter < capacity`; it now durably holds `next == counter + 1`, and status `Exhausted` if that equals `capacity` | Exactly one stateful signing attempt at `counter` |
| | `Missing` | No record for `key`, or a record the layer knows to be lost | Stateless signature |
| | `Uncertain` | A record exists, but a write could not be confirmed or the layer cannot show that the record is the latest state. Permanent | Stateless signature |
| | `Exhausted` | Every counter below `capacity` has been issued. Permanent | Stateless signature |

Neither operation fails. A storage error is an answer, because the response to it is defined and
is not the caller's to choose ([spec 04](../spec/04-error-model.md#state-conditions), EM-3).

### Layer obligations

For every key and every sequence of calls on one store:

| Id | Obligation | Checked by |
|---|---|---|
| VS-1 monotonic | If one `reserve` returns `Reserved { counter: a }` and a later one returns `Reserved { counter: b }`, then `b > a` | `vein.kit.monotonic`; T-VS-1 |
| VS-2 unique | No two `reserve` calls over the lifetime of the store return the same counter, including across process restarts | `vein.kit.monotonic`; T-VS-2; restarts: OQ-7 |
| VS-3 store before return | When `reserve` returns `Reserved { counter }`, any later read of the store, including one after a crash, shows `next > counter` or a degraded status | `vein.kit.fail_closed`; real crashes: OQ-7 |
| VS-4 fail closed | If a write cannot be confirmed, a record cannot be read or authenticated, or the layer cannot show that it holds the latest state, the answer is `Missing` or `Uncertain`, never `Reserved` | `vein.kit.fail_closed` |
| VS-5 sticky degradation | After `Uncertain` or `Exhausted` has been answered for a key, no later `reserve` for it returns `Reserved` | `vein.kit.fail_closed`; T-VS-3 |
| VS-6 enrol never resets | `enroll` for a key that has a record returns `Known` and leaves the record unchanged | `vein.kit.enroll_idempotent` |
| VS-7 single writer | Each operation on a key is atomic with respect to every other operation on that key. A layer that cannot obtain exclusive access to its storage answers `Uncertain` | Review; in `Volatile` each operation body is one mutex section |

| Id | Assumption | If it is false | System response |
|---|---|---|---|
| A-VS | The store cannot be rolled back to an earlier state, or the layer detects rollback and answers `Uncertain` | VS-2 is false; counters repeat | None at run time; undetected rollback is outside the model. The shipped layers hold no durable state, so there is nothing to roll back |
| A-EN | A key enrolled in one store is never generated again, from the same seed and structure, under another store or under a store recreated empty | That generation is answered `Enrolled` and the key's counter starts at 0 again | None at run time. It is the store-replacement case of A-VS, named separately because key generation is where it enters. Holds under `Marrow.Live` except with negligible probability. `Marrow.KatReplay` and any layer that repeats a seed are test equipment and documented as such. A key is recovered from a backup with `SecretKey.from_bytes`, which never enrols. Inside one `Volatile` store the tombstone removes the case |

### Enrolment

| Id | Rule | Checked by |
|---|---|---|
| EN-1 | `marrow.keygen_vein` is the only caller of `VeinState.enroll` in the library. It calls it exactly once per generated key, with `capacity = Structure.capacity(structure)`, after the key is derived and before it is returned. | The `visibility` gate: no other call site. `signer.enrol_answers`: the call is made |
| EN-2 | The answer does not change the result of key generation. A key whose enrolment was `Known` or `Refused` is a valid key. | `signer.enrol_answers` |
| EN-3 | `pulse.SecretKey.from_bytes` has no `needs { VeinState }` clause and therefore cannot enrol. | The compiler; the signature gate; `signer.import_is_stateless` |

The signature of `keygen_vein` is in [spec 02](../spec/02-public-api.md#key-generation); the
derivation is in [RFC-0012](RFC-0012-shrincs-baseline.md#key-generation-and-import).

Why import never enrols: an imported key may already have signed statefully elsewhere, and a
record created at import would start at 0 and repeat those counters. BIP-363 names this case
("restoring from a static backup") and requires the stateless path. If the store that enrolled
the key is still the one provided, its record is found by `KeyId` and stateful signing continues
from the stored counter, which is correct under A-VS.

EN-1 is not a type-level fact: `enroll` is an operation of a public service, because layers
must implement it. VS-6 makes a repeated call harmless. A program that enrols an imported key
violates this contract, because that key may have signed elsewhere. The conformance harness does
so on purpose, to replay vectors and scripts at chosen counters and to observe the enrolment
answer ([RFC-0016](RFC-0016-traces-and-differential-conformance.md#signer-scripts)); it is test
equipment and its keys sign nowhere else. EN-1 is checked by the `visibility` gate
([RFC-0021](RFC-0021-ci-gates-and-change-isolation.md#visibility-checks)), where the harness file
that replays signer scripts and the session journal of the Wasm package
([RFC-0018](RFC-0018-wasm-abi-and-build.md#counter-store-persistence)) each have an entry of kind
`enroll` in `tools/gate/visibility.allow`, and for the import path by
`signer.import_is_stateless`. The gate reads this repository; for any other program the rule is a
convention.

### Signer algorithm

```mermaid
flowchart TD
  A["seal_vein(sk, message, ctx)"] --> B["VeinState.reserve(key id)"]
  B -->|"Reserved { counter }"| C["mint LeafToken"]
  B -->|"Missing"| S["stateless signature, draws (ShrincsOptRand, 16)"]
  B -->|"Uncertain"| S
  B -->|"Exhausted"| S
  C --> D{"leaf_select(structure, counter)"}
  D -->|"Some(leaf)"| E["consume token, stateful signature at leaf"]
  D -->|"None"| F["burn token"]
  F --> S
  E -->|"signature"| G["Sealed, path Stateful { counter }"]
  E -->|"GrindExhausted"| H["fail Fault.GrindExhausted, counter stays burned"]
  S -->|"signature"| I["Sealed, path Stateless { reason }"]
  S -->|"draw fails"| J["fail marrow.Error"]
```

In prose:

1. Compute `KeyId` from the key and call `VeinState.reserve`.
2. On `Reserved { counter }`, build a `LeafToken` and ask the engine which leaf the counter
   selects in the key's structure.
3. If it selects a leaf, consume the token and compute the stateful signature there; the result
   carries `Path.Stateful { counter }`. If WOTS+C grinding fails, the call fails with
   `Fault.GrindExhausted`. The token is already consumed and the store has already advanced, so
   the counter is never used again. The call does not fall back, because a fault is not a state
   condition; a second call receives the next counter or the stateless path.
4. If it selects no leaf, burn the token and continue with step 5 and reason `OutOfRange`. A
   conforming layer never causes this; the branch is a defence against a faulty one.
5. On `Missing`, `Uncertain` or `Exhausted`, draw 16 bytes with purpose `ShrincsOptRand` and
   compute the stateless signature; the result carries `Path.Stateless { reason }`.

```blood
namespace sanguine.clot

@derive(Copy, Eq, Show) pub enum FallbackReason { Missing, Uncertain, Exhausted, OutOfRange }
@derive(Copy, Eq, Show) pub enum Path { Stateful { counter: u64 }, Stateless { reason: FallbackReason } }
pub struct Sealed<P> { pub signature: Signature<P>, pub path: Path }

pub linear struct LeafToken { priv key: KeyId, priv counter: u64 }

priv fn burn(move token: LeafToken) { let LeafToken { key: _k, counter: _c } = move token }

priv fn stateful<P: sanguine.pulse.Encoding + VeinProfile>(sk: [u8], leaf: sanguine.shrincs.Leaf, move token: LeafToken, message: [u8], ctx: Context)
    -> Sealed<P> fails { sanguine.Fault } {
    let LeafToken { key: _k, counter } = move token          // consumed before the fallible call
    let out: Vec<u8> = Vec.filled<u8>(sanguine.pulse.Encoding.sizes<P>().signature_max, 0u8)
    let n = sanguine.shrincs.sign_stateful(VeinProfile.vein<P>(), sk, leaf, message, Context.as_bytes(ctx), mut out)?
    Sealed { signature: Signature { bytes: out[..n].to_vec() }, path: .Stateful { counter } }
}

pub fn seal_vein<P: sanguine.pulse.Encoding + VeinProfile>(sk: sanguine.pulse.SecretKey<P>, message: [u8], ctx: Context)
    -> Sealed<P> needs { sanguine.marrow.Marrow, VeinState } fails { sanguine.marrow.Error, sanguine.Fault } {
    let raw = sanguine.pulse.SecretKey.expose(sk)
    let key = key_id(raw)
    match VeinState.reserve(key) {
        .Reserved { counter } => {
            let token = LeafToken { key, counter }
            match sanguine.shrincs.leaf_select(VeinProfile.vein<P>(), raw[64], raw[65], counter) {
                .Some(leaf) => stateful<P>(raw, leaf, move token, message, ctx)?,
                .None => { burn(move token); stateless<P>(raw, message, ctx, .OutOfRange)? },
            }
        },
        .Missing => stateless<P>(raw, message, ctx, .Missing)?,
        .Uncertain => stateless<P>(raw, message, ctx, .Uncertain)?,
        .Exhausted => stateless<P>(raw, message, ctx, .Exhausted)?,
    }
}
```

`stateless<P>` has the row `needs { sanguine.marrow.Marrow } fails { sanguine.marrow.Error }`: it
draws `(ShrincsOptRand, 16)` by pattern DP-1 of
[RFC-0005](RFC-0005-marrow-entropy-service.md#call-site-patterns) and calls
`sanguine.shrincs.derand.sign_stateless`. `key_id` copies bytes 66 to 81 of the key.

The block shows the logic in the form that was type-checked. The delivered file,
`pkg/sanguine/clot/vein_seal.blood`, splits it, so that tests can run the routing without a typed
key and with a record that belongs to no profile:

```blood
priv fn route(params: sanguine.shrincs.Params, signature_max: u64, sk: [u8], message: [u8], ctx: Context)
    -> (Vec<u8>, Path) needs { sanguine.marrow.Marrow, VeinState } fails { sanguine.marrow.Error, sanguine.Fault }
```

`route` holds the `match` above with `params` in place of `VeinProfile.vein<P>()`; `stateful` and
`stateless` take the record in the same way and are not generic. `seal_vein<P>` passes
`VeinProfile.vein<P>()`, `Encoding.sizes<P>().signature_max` and the exposed key to `route` and
wraps the result in `Sealed<P>`. The same file holds the bridge block of `sign_stateful`
([RFC-0012](RFC-0012-shrincs-baseline.md#placement-and-engine-surface)).

RISK: `route` and the non-generic `stateful` and `stateless` were not compiled, and neither were
the two M3 forms of [Migration / Rollout](#migration--rollout): a `stateless` that declares
`Marrow` without drawing, and a `seal_vein` whose body follows a failing assertion. Resolution:
the M3 issue that adds the file compiles them. If a form is refused, that pull request records
the accepted one in this section; the public surface and SG-1 to SG-6 do not change.

| Id | Signer invariant | Enforced by |
|---|---|---|
| SG-1 reserve first | A stateful signature is computed only after `reserve` returned `Reserved { counter }` in the same call, and only at that counter | The `match`; `stateful` is the only caller of `sign_stateful` (CO-1) |
| SG-2 one token, one use | Each `Reserved` answer builds one `LeafToken`. A token is consumed by exactly one stateful signing attempt or by `burn` | Linearity: a dropped token is `linear_not_consumed`, a reused one is `use_after_move` |
| SG-3 no return | No counter is ever written back to the store. A burned or faulted counter is lost | `VeinState` has no such operation |
| SG-4 total fallback | `Missing`, `Uncertain`, `Exhausted` and an out-of-range counter each produce a stateless signature and nothing else | The `match` is exhaustive over `Reservation`; T-VS-3 |
| SG-5 fault is not fallback | `Fault.GrindExhausted` fails the call; no stateless signature replaces it | `?` in `stateful` |
| SG-6 draws | The stateful path draws nothing. The stateless path draws exactly `(ShrincsOptRand, 16)` | `stateful` has no `needs` clause; `marrow.schedule` |
| CO-1 co-location | `sanguine.shrincs.sign_stateful` is declared `priv` in `pkg/sanguine/clot/vein_seal.blood`, the file that contains `seal_vein`, in a bridge block of `namespace sanguine.shrincs` that holds nothing else. Its body is one call of the engine's private kernel `sign_leaf` | The compiler: a call from another package or from a file of another namespace is `unbound_name`. The `visibility` gate ([RFC-0021](RFC-0021-ci-gates-and-change-isolation.md#visibility-checks)): both names exist and are not `pub` (OT-1), the block holds this function only (BR-2), the function stands in the file of `seal_vein` and the token `sign_stateful(` occurs in no other library file (CO-1). Review: the one-call body |

CO-1 is how rule OT-1 is met for SHRINCS. In Blood 0.0.27 a `priv` function is visible in the
file that declares it and in every block of its namespace, not across the package
([RFC-0002](RFC-0002-workspace-layout-and-zero-unsafe-policy.md#visibility-and-bridge-blocks)).
One file with two namespace blocks is the construction under which the facade can call the
stateful kernel and no file of another namespace can. A library file that opens
`namespace sanguine.shrincs` could: rule BR-1 confines such blocks to the engine's folder and to
this bridge, and the engine's files do not name the function. The gate checks both.

Token discipline. `LeafToken` holds a key identifier and a counter, both public. PRD FR2 names
`WholeBlood` as the carrier of one-time signing tokens; the token has no secret bytes to scrub, so
it is its own linear type, and the secret values derived for the leaf are held in the engine
workspace and wiped under [RFC-0012](RFC-0012-shrincs-baseline.md#secret-values). The language
seals construction and destructuring of a linear struct to its namespace, so a token cannot be
forged or dismantled outside `sanguine.clot` (`privacy_violation`).

PRD FR3 asks for an automatic route. `seal_vein` takes no argument that selects a path; the path
follows from the layer's answer alone (SG-4) and is reported in `Sealed<P>.path`
([spec 05](../spec/05-observability.md#return-values)). The enrolment answer is not returned by
`keygen_vein`; it shows as the path of the first signature and through `VolatileControl.peek`.
PRD FR3 names `clot.seal`; the entry point is `seal_vein` by deviation DEV-3 in
[spec 00](../spec/00-overview.md).

### Layers shipped in 0.1

```blood
pub service VeinState.VolatileControl {
    fn lose(key: KeyId);
    fn mark_uncertain(key: KeyId);
    fn exhaust(key: KeyId);
    fn fail_next_write();
    fn seek(key: KeyId, counter: u64) -> bool;
    fn peek(key: KeyId) -> Option<u64>;
}

pub layer VeinState.Volatile: VeinState, VeinState.VolatileControl
pub layer VeinState.Absent: VeinState
```

`VeinState.Volatile` keeps its records in memory behind `std.sync.Shared<std.sync.Mutex<..>>`.
Each `provide` block creates an empty store, and the state ends with the block, the process or
the Wasm instance, after which every key answers `Missing`. It is for tests, demonstrations and
the playground, and its documentation says so.

| Operation | State before | Effect | Answer |
|---|---|---|---|
| `enroll(key, capacity)` | Record exists, `Lost` included | None | `Known` |
| | No record, `capacity == 0` | None | `Refused` |
| | No record, write failure armed | Disarm | `Refused` |
| | No record | Create `{ next: 0, capacity, Active }` | `Enrolled` |
| `reserve(key)` | No record, or `Lost` | None | `Missing` |
| | `Uncertain` | None | `Uncertain` |
| | `Exhausted` | None | `Exhausted` |
| | `Active`, write failure armed | Disarm; status becomes `Uncertain` | `Uncertain` |
| | `Active` | `next` becomes `next + 1`; status becomes `Exhausted` if that equals `capacity` | `Reserved { counter: old next }` |
| `lose(key)` | Record exists | Status becomes `Lost`; no effect without a record | none |
| `mark_uncertain(key)` | Record exists | Status becomes `Uncertain`; no effect without a record | none |
| `exhaust(key)` | Record exists | Status becomes `Exhausted`; no effect without a record | none |
| `fail_next_write()` | Any | Arm: the next `enroll` or `reserve` that would write fails | none |
| `seek(key, counter)` | `Active` and `counter >= next` | `next` becomes `counter`; status becomes `Exhausted` if `counter >= capacity` | `true` |
| | Otherwise | None | `false` |
| `peek(key)` | `Active`, or not | None | `.Some(next)`, or `.None` |

`seek` exists so that known-answer vectors can be replayed at a given counter. It moves forward
only; vector cases whose counters do not increase use a fresh `provide` block per case. A `seek`
to the capacity or beyond is how a vector with an out-of-range counter obtains the stateless path.

`lose` keeps a tombstone (decision SM-1 of
[RFC-0015](RFC-0015-lean-spec-architecture-and-proofs.md#signer-model-and-state-theorems)). A lost
key answers `Missing` to `reserve`, as a key without a record does, and `Known` to `enroll`.
Deleting the record instead would let the sequence enrol, reserve, lose, enrol, reserve issue
counter 0 twice, and a replayed seed makes that sequence reachable in tests and in the playground.
The three fault operations move a record between degraded statuses and never back to `Active`;
`enroll` and `reserve` never leave a degraded status
([spec 03](../spec/03-data-model.md#veinstate-record) draws the transitions).

`VeinState.Absent` holds nothing: `enroll` answers `Refused` and `reserve` answers `Missing`. A
program that provides it signs statelessly with every key. It is the layer for a deployment
without trustworthy storage.

### Failure modes

| Failure | Detected by | System response | Resulting path |
|---|---|---|---|
| No record for the key: never enrolled, imported key, lost record, new process with `Volatile` | Layer: `Missing` | Stateless signature | `Stateless { Missing }` |
| Record cannot be authenticated, rollback detected, or continuity otherwise in doubt | Layer: `Uncertain` | Stateless signature; the key stays degraded (VS-5) | `Stateless { Uncertain }` |
| Write of the advanced counter fails or cannot be confirmed | Layer: `Uncertain` (VS-4) | Stateless signature; the key stays degraded | `Stateless { Uncertain }` |
| All counters issued | Layer: `Exhausted` | Stateless signature from then on | `Stateless { Exhausted }` |
| Layer returns a counter that selects no leaf | Signer: `leaf_select` is `.None` | Token burned; stateless signature | `Stateless { OutOfRange }` |
| Concurrent use of one key | Layer: operations are atomic per key (VS-7) | Each call receives a distinct counter, or `Uncertain` if exclusivity cannot be shown | Stateful with distinct counters, or stateless |
| Crash after `reserve` returned and before the signature was released | Not detected; not needed | The stored counter is already past the reserved one (VS-3); one leaf is wasted | Next call: the next counter; with `Volatile`, whose state ends with the process, `Stateless { Missing }` |
| Crash after the signature was released | Not detected; not needed | Same; the counter cannot be issued again | Same |
| WOTS+C grinding finds no counter | Engine: `Fault.GrindExhausted` | Call fails; counter burned (SG-5) | No signature |
| Entropy failure on the stateless path | `Marrow`: `marrow.Error` | Call fails. On the `OutOfRange` branch the burned counter stays burned | No signature |
| Trap while signing (a defect, [spec 04](../spec/04-error-model.md#traps)) | Runtime | Process or instance ends; the reservation is already stored | After restart with `Volatile`: `Stateless { Missing }` |
| Undetected rollback of the store | Not detectable | Outside the model (A-VS) | Not defined |
| Seed replayed through `keygen_vein` under another store or a recreated one | Not detectable | Outside the model (A-EN) | Not defined |
| Seed replayed through `keygen_vein` in the same `Volatile` store after `lose` | Layer: tombstone, `enroll` answers `Known` | The record stays `Lost` | `Stateless { Missing }` |

### Layer conformance kit

The kit lives in `pkg/sanguine/clot/vein_conformance_tests.blood` and uses the first-party
`verify` package, a test dependency. It compares a layer with a pure reference model of the
operation table above.

| Part | Content |
|---|---|
| Reference model | State: for each of two keys, absent or `{ next, capacity, status }` with the four statuses, plus the write-failure flag. Steps: the operation table of `VeinState.Volatile` |
| Action alphabet | `enroll(k, c)` and `seek(k, c)` with `c` in 0 to 3; `reserve(k)`; `lose(k)`; `mark_uncertain(k)`; `exhaust(k)`; `fail_next_write` |
| Exhaustive part | Every action sequence of length at most 6, each run from an empty store in a fresh `provide` block; every answer and every `peek` result equals the model's |
| Sampled part | Seeded sequences of length up to 64, with shrinking of failures |
| Interface-only part | The subset that uses `enroll` and `reserve` alone. It runs against every layer, including `VeinState.Absent`, whose expected answers are `Refused` and `Missing` |
| Mutants | Five deliberately wrong layers declared in the test file, each of which the kit must reject: `ResetOnEnroll` (VS-6), `ReserveAfterUncertain` (VS-5), `RepeatAfterFailedWrite` (VS-2, VS-4), `IgnoreCapacity` (issues `counter >= capacity`), `ForgetOnLose` (deletes the record; SM-1) |

RISK: in the `verify` package of Blood 0.0.27 the methods of the `Sut` trait declare no `needs`
clause (read from the package source, not compiled against a service), so an adapter cannot call
`VeinState` from inside `Sut.apply`. Resolution: the kit issue of milestone M3 starts with a
spike on this point and records the result here. The exhaustive
part is written as plain loops over the alphabet inside `provide` blocks, which needs nothing from
`verify`; the sampled part and the mutation report use `verify` if the spike shows that its tape
properties can contain a `provide` block, and the test runner's own seeded tape otherwise. The
table is the contract in either case. A future layer must pass the interface-only part unchanged
and supply its own fault driver for the rest (OQ-7).

RISK: the exhaustive part has about 2.5 × 10^8 sequences (25 actions, length at most 6), and its
run time under `blood test` is not measured. Resolution: the kit issue measures it. If it exceeds
the pull-request budget of [spec 08](../spec/08-performance-budget.md#ci-time-budgets), pull
requests run length 5 (about 10^7 sequences), the full length carries the tag `slow`, and that
pull request amends the row above.

### Lean model

`spec/Sanguine/Shrincs/Signer.lean`.
[RFC-0015](RFC-0015-lean-spec-architecture-and-proofs.md#signer-model-and-state-theorems) owns the
definitions (`Rec`, `Store`, `reserve`, `Event`, `Output`, `step`, `run`, `counters`, `Usable`,
`Sticky`), the proofs and the axiom policy. This RFC owns what the model has to say:

| Id | Model obligation | Theorem (`Sanguine.Proofs`) |
|---|---|---|
| T-VS-1 | Along every event sequence from the empty store, the counters of the stateful outputs for a key strictly increase | `shrincs_counter_monotonic` |
| T-VS-2 | That list of counters has no duplicate | `shrincs_no_reuse` |
| T-VS-3 | (a) A request for a key that is not usable (no active record with a counter left, or a write failure armed) outputs a stateless signature. (b) If the key had a record, the record is degraded afterwards: lost, uncertain or exhausted. (c) From a degraded record no event sequence yields a stateful output for that key | `shrincs_fallback_on_degraded` |
| T-VS-4 | For every valid structure, `leafSelect` is defined exactly for counters below the capacity and maps two counters to one leaf only if they are equal | `shrincs_leaf_select_injective` |

T-VS-2 with T-VS-4 gives the property that matters: no two stateful signatures of a key use the
same WOTS+C leaf. The statements carry no hypothesis about re-enrolment because of the tombstone;
the example `enroll k 4, request, lose, enroll k 4, request` with outputs stateful 0 and stateless
missing is kept as a checked example (`spec.signer.examples`).

| Model | Layer and signer |
|---|---|
| `active next cap`, where `next < cap` always holds | `Active` |
| `lost`, `uncertain`, `exhausted` | `Lost`, `Uncertain`, `Exhausted`. The write that issues the last counter stores `exhausted` in the model and `Exhausted` in the layer |
| `request k s` outputs `stateful k c` | `seal_vein` reserved `c` and made one stateful attempt. A grind fault at this point has no model counterpart: it consumes `c` as a signature does, so it cannot cause a repeat (`signer.burn_on_fault`) |
| `request k s` outputs `stateless k why` | `Sealed.path` is `Stateless { reason }` |

Link to Blood: `sanguine-spec gen --suite signer` emits scripts as trace records at point
`shrincs.signer.step`. Their members, tokens and the two replay modes are defined in
[RFC-0016](RFC-0016-traces-and-differential-conformance.md#signer-scripts): `request` events go
through `clot.seal_vein`, or through `VeinState.reserve` in mode `layer`, control events through
`VolatileControl`, and every answer, path and `peek` value is compared with the model's.

## Alternatives Considered

### Counter passed by the caller

`seal_vein(sk, message, ctx, counter)` mirrors the reference `shrincs_sign`. Considered because it
is the smallest interface and makes vectors trivial to replay. Rejected: it moves every state
rule of BIP-363 onto each caller, makes reuse a one-line mistake, and cannot meet FR3, since the
library would not know whether the caller's counter is trustworthy. It is the function rule OT-1
forbids on the public surface.

### Counter stored inside the secret key value

A linear key that carries its own counter and is returned updated after each signature.
Considered because linearity would force the caller to use the new key. Rejected: the counter
would be serialised with the key, so restoring a key backup would restore the counter, which is
the first failure BIP-363 warns about. It would also change the 82-byte BIP secret key.

### Fail instead of falling back

`seal_vein` fails with a state error and the caller decides. Considered because it keeps the
signer simpler and makes degraded state loud. Rejected: FR3 requires the automatic route, a caller
that mishandles the error has no signature at all, and BIP-363 designs the stateless path for
this case. The condition stays visible through `Sealed.path`.

### Fall back silently on `GrindExhausted`

Considered for uniformity: every problem on the stateful path would yield a stateless signature.
Rejected: the fault says nothing about the store, so a fallback would report a state condition
that did not occur. The BIP bounds the fault's probability below 2^-1450 per signature; failing is
the honest response.

### Capability-typed enrolment

`enroll(grant, key, capacity)` where `grant` is a linear value only key generation can build.
Considered because it would turn EN-1 into a compile-time fact. Rejected for 0.1: a linear struct
is sealed to its namespace, the service is declared in `sanguine.clot` and key generation in
`sanguine.marrow`, so the grant would force vein key generation into `clot` or into a second
multi-namespace file, and a program can still provide its own layer. Revisit with OQ-7.

## Drawbacks

- No durable layer ships. With `VeinState.Volatile` a restarted program signs statelessly:
  correct, but about ten times larger than a first stateful signature.
- A-EN cannot be enforced by the library. EN-1 is not a type rule: a gate checks it in this
  repository, and elsewhere it is a convention.
- CO-1 places a `namespace sanguine.shrincs` block in a file under `pkg/sanguine/clot/`. A reader
  looking for engine code by directory needs the comment that explains it.
- A leaf is lost whenever a call ends between reservation and release of the signature. For small
  unbalanced trees this shortens the stateful lifetime.
- Sticky degradation is conservative: one transient storage error ends stateful signing for that
  key.
- The kit proves nothing about crashes or rollback for the shipped layers, which have no
  persistence to crash.

## Migration / Rollout

1. M1: `Shrincs.Signer`, `leafSelect` and theorems T-VS-1 to T-VS-4 in the Lean package.
2. M3: the service, both layers and the conformance kit; `pkg/sanguine/clot/vein_seal.blood` with
   `LeafToken`, `route`, `seal_vein` and the bridge block; `leaf_count` and `leaf_select` of
   [RFC-0012](RFC-0012-shrincs-baseline.md), final because the routing decision depends on them;
   the negative fixtures; `signer.route.paths`; signer scripts replayed in mode `layer`
   ([RFC-0016](RFC-0016-traces-and-differential-conformance.md#signer-scripts)). In this
   milestone `route` runs over two stand-ins that return, the exception that rollout step 2 of
   [RFC-0003](RFC-0003-profile-dispatch.md#migration--rollout) names: the engine kernel
   `sanguine.shrincs.sign_leaf` and the facade function `stateless`. Each has its final argument
   list, writes an indicator byte followed by zeros up to the length `signature_len` gives for
   it, returns that length, draws nothing and never fails. The byte is `leaf.height` in
   `sign_leaf` and 255 in `stateless`, which asserts that 255 is the stateless indicator of the
   record. Only `signer.route.paths`, a test of the namespace, reaches them. The public
   `seal_vein<P>` has its final signature and its final body behind an assertion that fails, the
   trapping form of that rollout step, so no stand-in output leaves the library as a signature.
   `marrow.keygen_vein` is declared in `pkg/sanguine/marrow/keygen.blood` with its final
   signature and a body that traps before it returns, the same form: it draws nothing and does
   not call `VeinState.enroll` before M5. A secret key of a vein profile can be imported in this
   milestone, because its checks are length checks until M5.
3. M5: the engine of RFC-0012 replaces `sign_leaf`; `stateless` receives its body, the draw of
   pattern DP-1 and the call of `derand.sign_stateless`; the assertion leaves `seal_vein`; the
   body of `keygen_vein`, steps 2 to 4 of the key checks and the `.Shrincs` arm of `verify` are
   added. The surface of this RFC does not change. The `signer.*` tests that need keys and
   signatures, the scripts in mode `seal` and the SHRINCS vectors run from here, and the Wasm
   exports `sg_keygen_vein`, `sg_seal_vein`, `sg_vein_fault` and `sg_vein_peek` wrap this
   surface ([RFC-0018](RFC-0018-wasm-abi-and-build.md)).
4. After 0.1: a durable layer is an additive change and needs its own RFC (OQ-7). Changes to
   `VeinState`, `Reservation` or `Path` are tier A changes under
   [RFC-0022](RFC-0022-versioning-licensing-and-release-policy.md).

## Testing Strategy

Tests named in [spec 07](../spec/07-testing-strategy.md#state-safety) keep their names. The
`vein.kit.*` tests, `signer.route.paths` and the replay of `signer.no_reuse.scripted` in mode
`layer` run from M3. The other `signer.*` tests need keys and signatures and run from M5, on small
structures of the baseline profile; `signer.burn_on_fault` alone needs another record.

| Test | Input | Expected |
|---|---|---|
| `vein.kit.monotonic` | Exhaustive part of the kit on `Volatile` | Every answer equals the model's; `Reserved` counters per key strictly increase and never repeat (VS-1, VS-2) |
| `vein.kit.fail_closed` | Sequences containing `fail_next_write`, `lose`, `mark_uncertain` | No `Reserved` for that key after the fault; `peek` is unchanged while the failure is only armed and `.None` once it has fired (VS-3, VS-4, VS-5) |
| `vein.kit.enroll_idempotent` | `enroll` twice, with reservations in between | `Enrolled`, then `Known`; `peek` unchanged by the second call (VS-6) |
| `vein.kit.exhaustion` | `capacity` 3, four `reserve` calls | `Reserved` 0, 1, 2, then `Exhausted`; after the third call `peek` is `.None` and `seek` returns `false` |
| `vein.kit.seek_forward_only` | Capacity 16: `seek` to 7, one `reserve`, `seek` to 7, 0, 8, 16, one `reserve` | `true`, `Reserved { 7 }`, `false`, `false`, `true`, `true`, `Exhausted` |
| `vein.kit.tombstone` | `enroll(k, 4)`, `reserve`, `lose`, `enroll(k, 4)`, `reserve`, `mark_uncertain`, `reserve` | `Enrolled`, `Reserved { 0 }`, `Known`, `Missing`, `Uncertain`; `peek` is `.None` from `lose` onward (SM-1) |
| `vein.kit.absent` | Interface-only part on `Absent` | `Refused` and `Missing` for every call |
| `vein.kit.interleaved_keys` | Two keys, alternating reservations | Each key's counters are 0, 1, 2 in order, independent of the other |
| `vein.kit.mutants` | The five mutant layers | The kit reports a violation for each |
| `signer.route.paths` | In-namespace test on `route`: 82-byte arrays with structure bytes `(0, 2)` as keys, under `VeinState.Volatile` and `Marrow.KatReplay` with one `(ShrincsOptRand, 16)` value scripted per stateless call. Four calls on a record enrolled with capacity 3; one call each on a key without a record, after `lose`, after `mark_uncertain`, and on a record enrolled with capacity 8 and moved to counter 3 with `seek` | Paths `Stateful` 0, 1, 2, then `Stateless { Exhausted }`; `Stateless` with `Missing`, `Missing`, `Uncertain`, `OutOfRange`. First bytes 254, 253, 253, then 255 in every stateless output; each output has the length that `signature_len` gives for its first byte. The test reads no other byte, so it holds over the stand-ins of M3 and over the engine, with which its stateless calls sign and it carries the tag `slow` |
| `signer.fallback.each_reason` | `Volatile` driven to no record, `Uncertain`, `Exhausted`; a 3-leaf key generated under `Absent`, then enrolled by the test in a `Volatile` store with capacity 8 and moved to counter 3 with `seek` | `Stateless` with `Missing`, `Uncertain`, `Exhausted`, `OutOfRange`; each signature verifies |
| `signer.stateful_then_exhausted` | Unbalanced depth 2 key, four signatures | Paths `Stateful` 0, 1, 2, then `Stateless { Exhausted }`; first bytes 254, 253, 253, 255 |
| `signer.no_reuse.scripted` | `signer.ndjson` and the generated signer scripts through `sanguine-harness check`, in mode `layer` and from M5 in mode `seal` (replay `harness.check.signer_scripts` of [RFC-0016](RFC-0016-traces-and-differential-conformance.md#testing-strategy)) | Every answer, path, counter, reason and `peek` value equals the model's; the stateful `(key, counter)` pairs contain no duplicate |
| `signer.burn_on_fault` | In-namespace test on `route` with the single-attempt record of [RFC-0012](RFC-0012-shrincs-baseline.md#parameters-and-sizes); a baseline key of balanced depth 8 from `keygen_vein`, exposed; 256 one-byte messages | Call `i` returns `Stateful { counter: i }` or fails with `GrindExhausted`; both occur for the committed seed; `peek` is `i + 1` after call `i` and `.None` after the last |
| `signer.import_is_stateless` | Key generated under one store, exported with `expose`, imported with `from_bytes`, used under a fresh store | `Stateless { Missing }`; `peek` on the fresh store is `.None` before and after |
| `signer.enrol_answers` | `keygen_vein` under `Volatile`, under `Absent`, and with `fail_next_write` armed | First signature is `Stateful { 0 }`, `Stateless { Missing }`, `Stateless { Missing }`; all three verify |
| `signer.shared_counter` | Baseline and experimental key from one scripted seed and structure, one store ([RFC-0014](RFC-0014-shrincsplus-profile-slot-and-checker.md#testing-strategy)) | The second generation leaves `peek` unchanged; the two keys never receive the same counter |
| `signer.entropy_failure` | `Absent` with a `Marrow` layer that fails | `marrow.Error`; no signature |
| `marrow.schedule` (SHRINCS rows) | Both paths under `Marrow.KatReplay` | Draw log is empty on the stateful path and `(ShrincsOptRand, 16)` on the stateless path |
| `spec.signer.examples` ([RFC-0015](RFC-0015-lean-spec-architecture-and-proofs.md)) | Among others `enroll k 4, request, lose, enroll k 4, request` | Stateful 0, then stateless missing |
| Axiom gate | T-VS-1 to T-VS-4 | Only the permitted axioms |

Negative compile fixtures, listed here under rule NEG-1 of
[RFC-0002](RFC-0002-workspace-layout-and-zero-unsafe-policy.md#negative-compile-fixtures). Each is
a package of its own under `tests/negative/<name>/`:

| Fixture | Construct | Expected code |
|---|---|---|
| `negative.raw_stateful_sign_unreachable` | A call of `sanguine.shrincs.sign_stateful` | `unbound_name` |
| `negative.forged_leaf_token` | A function that returns a `LeafToken` literal | `privacy_violation` |
| `negative.dropped_leaf_token` | A function that receives a `LeafToken` and lets it go out of scope | `linear_not_consumed` |
| `negative.leaf_token_used_twice` | A function that moves one `LeafToken` into two calls and returns both results | `use_after_move` |
| `negative.burn_outside_clot` | A call of `sanguine.clot.burn` | `unbound_name` |

The dispatch fixtures that keep SHRINCS keys away from `clot.seal` and keys of other families away
from `clot.seal_vein` are listed by
[RFC-0003](RFC-0003-profile-dispatch.md#compile-time-guarantees): `negative.seal_on_shrincs_profile`
and its `negative.<operation>_on_<family>` set.

RISK: the five codes were observed inside one probe package, where the two linearity cases were
copies of `seal_vein`. The forms above, written for a separate package, were not run. Resolution:
the pull request that adds a fixture runs it under `tools/gate/negative`. If the observed code
differs, or a second code appears beside it, the same pull request amends the row above together
with the fixture, so that the row and the marker of the fixture always agree (NEG-1, NEG-3).

## Open Questions

- OQ-7, what a durable `VeinState` layer must prove before it can ship. Owner: AbdelStark.
  Resolution: a post-0.1 RFC. It must show, per supported platform: (1) a write primitive whose
  completion implies durability, so that VS-3 holds across power loss; (2) rollback resistance or
  detection covering file restore, snapshot restore and synchronised copies, so that A-VS holds,
  starting from the storage cautions in the BIP's companion `state.md`; (3) authentication of the
  record, with any failure mapped to `Uncertain`; (4) exclusive access across processes, or
  `Uncertain`; (5) a fault driver for the conformance kit that interrupts between write and
  return; (6) a model of its storage steps that refines the store transitions of
  `Shrincs.Signer`; (7) a written statement of the residual assumption. Whether EN-1 becomes a
  type-level rule is decided in the same RFC.

## References

- `PRD.md` section 2 (scope), section 3 (FR1, FR2, FR3, FR7), section 5 (M1, M3).
- BIP-363 draft 0.2.0, repository `SHRINCS/bips`, branch `shrincs-bip`, commit
  `19e39029f73ff8a1b096ec67798d8d9675955406`: sections "On Managing State", "SHRINCS Keys",
  "WOTS+C", "`shrincs_sf_leaf_select(...)`", "`shrincs_sign(...)`", "On Signing Fallibility",
  "Reference Implementation"; companion `bip-0363/docs/state.md`.
- [spec 02](../spec/02-public-api.md#sanguineclot--state-service-signing-verification),
  [spec 03](../spec/03-data-model.md#veinstate-record),
  [spec 04](../spec/04-error-model.md#state-conditions),
  [spec 06](../spec/06-security.md#state-safety),
  [spec 07](../spec/07-testing-strategy.md#state-safety).
- [RFC-0002](RFC-0002-workspace-layout-and-zero-unsafe-policy.md),
  [RFC-0003](RFC-0003-profile-dispatch.md), [RFC-0004](RFC-0004-wholeblood-and-dialysis.md),
  [RFC-0005](RFC-0005-marrow-entropy-service.md), [RFC-0012](RFC-0012-shrincs-baseline.md),
  [RFC-0014](RFC-0014-shrincsplus-profile-slot-and-checker.md),
  [RFC-0015](RFC-0015-lean-spec-architecture-and-proofs.md),
  [RFC-0016](RFC-0016-traces-and-differential-conformance.md),
  [RFC-0018](RFC-0018-wasm-abi-and-build.md),
  [RFC-0021](RFC-0021-ci-gates-and-change-isolation.md),
  [RFC-0022](RFC-0022-versioning-licensing-and-release-policy.md).
