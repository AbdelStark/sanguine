# RFC-0005: Marrow Entropy Service

- Status: Accepted
- Authors: AbdelStark
- Created: 2026-12-30
- Target milestone: v0.1-M3 Effects, linearity, state safety

## Summary

All randomness used by sanguine enters through one service operation,
`Marrow.draw(purpose, out)`, which fills the whole buffer or fails leaving it zero. Two layers
implement it: `Marrow.Live` forwards to the platform source, and `Marrow.KatReplay` replays a
script of purpose-tagged segments and fails on any difference in purpose or length. This RFC fixes
the service types, the contract (invariants MR-1 to MR-5), the draw schedule of every facade
operation, the replay rules, the two call-site patterns that move drawn bytes into linear storage,
and the mapping from standard vector fields to scripts. The draw schedule is the only difference
between a known-answer run and a live run: the library code is the same in both, which is what
lets official vectors certify the code that applications call.

## Motivation

- PRD section 3, FR1 forbids hidden global randomness and requires every function to declare its
  effects. A `needs { Marrow }` clause marks exactly the entry points that consume entropy
  ([02 — Public API](../spec/02-public-api.md#capability-rows)).
- PRD section 5, M4 requires the official vectors to pass "via MarrowKatReplay with zero library
  edits". The vectors supply the random values (`d`, `z`, `m`, `rnd`, and so on) as fields, so
  the library needs a layer that returns those fields at the right draws.
- PRD section 3, FR8 lists replay streams among the traces that Blood must match against the Lean
  executable. That requires a schedule both sides can state.
- PRD section 3, FR2 requires ephemeral seeds and signing nonces to be linear values.
- PRD section 3, FR10 binds the live layer to `crypto.getRandomValues` in the playground.

Scenarios this design must handle:

1. An ACVP ML-KEM key-generation case gives `d` and `z`. The harness feeds two segments and calls
   the unmodified `marrow.keygen`; the keys are byte-equal and no scripted byte is left.
2. A change makes `clot.seal` draw twice, or draw 64 bytes where the standard says 32. The run
   fails at that draw with an error naming the purpose, before any signature exists.
3. The operating system cannot supply entropy. Key generation fails with `Unavailable`; no key is
   returned and nothing weaker is substituted.
4. A playground user switches to replay mode, types a seed and reads the draw log of the operation.

## Goals

- Exactly five facade functions declare `needs { Marrow }`; the signature gate fails on any other.
- Under `Marrow.KatReplay`, each operation's draw log equals its row of the schedule and
  `remaining()` is 0 afterwards (test `marrow.schedule`).
- A failed draw leaves the output buffer zero and the script position unchanged (MR-1).
- Known-answer cases run through the facade with no test-only branch in library code.
- Drawn bytes are owned by a linear value before the next fallible operation and are scrubbed on
  success and on failure (MR-4).
- A platform failure surfaces as `marrow.Error.Unavailable` and never as output.

## Non-Goals

- A deterministic random bit generator, entropy conditioning, health tests or reseeding.
  `Marrow.Live` is a pass-through; the quality of its bytes is the platform's. No conformance to
  NIST SP 800-90 is claimed.
- Randomness for a caller's own protocol needs. `Purpose` enumerates the library's draws only.
- The binding of the Wasm host import, owned by [RFC-0018](RFC-0018-wasm-abi-and-build.md).
- The derandomised interfaces (`derand` namespaces). They take randomness as arguments and never
  reach `Marrow` ([RFC-0009](RFC-0009-ml-kem.md), [RFC-0010](RFC-0010-ml-dsa.md),
  [RFC-0011](RFC-0011-slh-dsa.md), [RFC-0012](RFC-0012-shrincs-baseline.md)).
- Defence against a root program that provides a weak layer. The root is trusted
  ([06 — Security](../spec/06-security.md#trust-boundaries)).

## Proposed Design

### Types and services

```blood
namespace sanguine.marrow

@derive(Copy, Eq, Show)
pub enum Purpose {
    MlKemD, MlKemZ, MlKemM,
    MlDsaXi, MlDsaRnd,
    SlhSkSeed, SlhSkPrf, SlhPkSeed, SlhAddRnd,
    ShrincsSeed, ShrincsOptRand,
}

@derive(Copy, Eq, Show)
pub enum Error {
    Exhausted { wanted: u64, left: u64 },
    Mismatch { wanted: Purpose, scripted: Purpose },
    Unavailable { code: i32 },
}
pub const SHORT_READ: i32 = -1

@derive(Copy, Eq, Show) pub struct Draw { pub purpose: Purpose, pub len: u64, pub offset: u64 }

pub service Marrow {
    fn draw(purpose: Purpose, mut out: [u8]) fails { Error };
}
pub service Marrow.ReplayControl {
    fn feed(purpose: Purpose, bytes: [u8]);
    fn remaining() -> u64;
    fn log() -> Vec<Draw>;
}

pub layer Marrow.Live: Marrow needs { std.sys.Random }
pub layer Marrow.KatReplay: Marrow, Marrow.ReplayControl
```

A purpose names one random variable of one standard. Its code is the number that stands for it
in the Wasm ABI ([RFC-0018](RFC-0018-wasm-abi-and-build.md)) and in `marrow.draws` trace records
([RFC-0016](RFC-0016-traces-and-differential-conformance.md#trace-point-catalogue)); codes are
never reassigned and 0 is never valid. The library defines no conversion function: Blood enums
carry no numeric values, so each consumer package maps the enum with an exhaustive `match`, and
adding a variant stops that package from compiling until its table is extended.

| Purpose | Code | Bytes | Variable in the standard | Drawn by |
|---|---|---|---|---|
| `MlKemD` | 1 | 32 | `d`, FIPS 203 Algorithm 19 | `marrow.keygen` |
| `MlKemZ` | 2 | 32 | `z`, FIPS 203 Algorithm 19 | `marrow.keygen` |
| `MlKemM` | 3 | 32 | `m`, FIPS 203 Algorithm 20 | `pulse.transfuse` |
| `MlDsaXi` | 4 | 32 | `ξ`, FIPS 204 Algorithm 1 | `marrow.keygen` |
| `MlDsaRnd` | 5 | 32 | `rnd`, FIPS 204 Algorithm 2 | `clot.seal` |
| `SlhSkSeed` | 6 | `n` | `SK.seed`, FIPS 205 Algorithm 21 | `marrow.keygen` |
| `SlhSkPrf` | 7 | `n` | `SK.prf`, FIPS 205 Algorithm 21 | `marrow.keygen` |
| `SlhPkSeed` | 8 | `n` | `PK.seed`, FIPS 205 Algorithm 21 | `marrow.keygen` |
| `SlhAddRnd` | 9 | `n` | `addrnd`, FIPS 205 Algorithm 22 | `clot.seal` |
| `ShrincsSeed` | 10 | 48 | Key-generation seed `sk_seed ‖ sk_prf ‖ pk_seed`, BIP-363 | `marrow.keygen_vein` |
| `ShrincsOptRand` | 11 | 16 | `opt_rand`, BIP-363 stateless signing | `clot.seal_vein` |

`n` is the security parameter of the SLH-DSA set: 16, 24 or 32
([03 — Data model](../spec/03-data-model.md#sanguineslhdsaparams-fips-205-table-2)).

### Contract

| Id | Invariant | Enforced by |
|---|---|---|
| MR-1 | All or nothing. `draw` writes every byte of `out` and returns, or it fails. On failure every byte of `out` is zero, no scripted byte is consumed and nothing is logged | Layer code; tests `marrow.replay.strict`, `marrow.live.unavailable` |
| MR-2 | No draw outside the schedule. An operation performs exactly the draws of its schedule row, in order, with those purposes and lengths. No other library function draws | Signature gate; rule LAY-2; test `marrow.schedule` |
| MR-3 | Replay is strict. `Marrow.KatReplay` satisfies a draw only from the next unconsumed segment and only when purpose and length are both equal; otherwise it fails | Rules KR-1 to KR-6; test `marrow.replay.strict` |
| MR-4 | Drawn bytes are owned by a linear value before the next fallible operation and are scrubbed on every path. Library source makes no other copy of them | Patterns DP-1 and DP-2; compiler linearity check; review |
| MR-5 | `Marrow.Live` records nothing. It has no control service, no log and no state between draws, and it wipes its temporary before returning | Layer code; review |

Further contract points:

- A draw of zero bytes succeeds in every layer and has no effect.
- `Marrow` is declared without `shareable`. Per the toolchain's concurrency rules, worker threads
  reach only `shareable` services, so all draws inside one `provide` block happen on the providing
  thread in program order. The draw order of an operation is therefore total.
- A layer written outside this repository must satisfy MR-1. The library cannot check that it
  returns unpredictable bytes ([06 — Security](../spec/06-security.md#trust-boundaries)).

### Draw schedule

| Operation | Draws, in order | Where the bytes go |
|---|---|---|
| `marrow.keygen`, ML-KEM | `(MlKemD, 32)`, `(MlKemZ, 32)` | Seed `d ‖ z`, 64 bytes |
| `marrow.keygen`, ML-DSA | `(MlDsaXi, 32)` | Seed `ξ`, 32 bytes |
| `marrow.keygen`, SLH-DSA | `(SlhSkSeed, n)`, `(SlhSkPrf, n)`, `(SlhPkSeed, n)` | Seed `SK.seed ‖ SK.prf ‖ PK.seed`, `3n` bytes |
| `marrow.keygen_vein` | `(ShrincsSeed, 48)` | Seed; drawn before `VeinState.enroll` is called |
| `pulse.transfuse` | `(MlKemM, 32)` | Encapsulation message `m` |
| `clot.seal`, ML-DSA | `(MlDsaRnd, 32)` | `rnd` |
| `clot.seal`, SLH-DSA | `(SlhAddRnd, n)` | `addrnd` |
| `clot.seal_vein`, stateful path | none | |
| `clot.seal_vein`, stateless path | `(ShrincsOptRand, 16)` | `opt_rand`; drawn after `VeinState.reserve` has answered |
| `pulse.absorb`, `clot.seal_deterministic`, `clot.verify`, every constructor, accessor and sink | none | |

Consequences: an operation draws at most three times; the largest draw is 48 bytes; for key
generation the draw lengths sum to `Sizes.seed` of the profile. A retry after a `sanguine.Fault`
is a new operation and draws again. The ML-DSA signing loop of FIPS 204 Algorithm 7 never draws:
`rnd` is drawn once, before the loop.

This table is normative and is covered by invariant REL-2 of
[RFC-0022](RFC-0022-versioning-licensing-and-release-policy.md#behavioural-compatibility), because
replay scripts encode it.

### `Marrow.KatReplay`

State, held in `std.sync.Shared<std.sync.Mutex<ReplayState>>` and created fresh by each `provide`
block: the concatenation of all fed bytes, the list of segments `(purpose, start, len)`, the index
of the next segment, the number of consumed bytes, and the log.

| Id | Rule |
|---|---|
| KR-1 | `feed(purpose, bytes)` appends one segment after all existing ones. With zero bytes it appends nothing. Feeding after draws is allowed |
| KR-2 | `draw(purpose, out)` with `want = out.len()` and `left` = fed bytes not yet consumed applies these checks in order: (a) `want == 0`: succeed with no effect; (b) `left < want`: fail `Exhausted { wanted: want, left }`; (c) the next segment's purpose differs: fail `Mismatch { wanted: purpose, scripted: <segment purpose> }`; (d) the next segment's length differs from `want`: fail `Mismatch { wanted: purpose, scripted: purpose }`; (e) otherwise copy the segment into `out`, append `Draw { purpose, len: want, offset: start }` to the log and advance by one segment |
| KR-3 | A segment is consumed whole or not at all. No draw spans or splits segments |
| KR-4 | On failure `out` is overwritten with zeros by `sanguine.dialysis.scrub_bytes`; position, consumed count and log are unchanged |
| KR-5 | `remaining()` returns `left`. `log()` returns a copy of the log: successful draws only, in order. `offset` is the byte offset of the segment in the concatenated script |
| KR-6 | The script is test data. The layer keeps it in an ordinary vector and makes no erasure promise for it. MR-4 governs the drawn copy in the facade, which is handled the same way under both layers |

Check (b) precedes (c) so that `Exhausted` means exactly "the script has fewer bytes than the draw
asks for" ([04 — Error model](../spec/04-error-model.md#marrowerror--entropy-could-not-be-supplied)).
`Mismatch` carries purposes only; equal purposes identify a length difference, and `remaining()`
with the log gives the numbers.

```blood
fn draw(purpose: Purpose, mut out: [u8]) fails { Error } {
    let want = out.len()
    if want == 0 { return }
    let outcome: Option<Error> = .None
    std.sync.Shared.with_mutex<ReplayState, ()>(state) { mut st =>
        let left = st.data.len() - st.consumed
        if left < want {
            outcome = .Some(Error.Exhausted { wanted: want, left })
        } else {
            let seg = st.segments[st.next]
            if seg.purpose != purpose {
                outcome = .Some(Error.Mismatch { wanted: purpose, scripted: seg.purpose })
            } else if seg.len != want {
                outcome = .Some(Error.Mismatch { wanted: purpose, scripted: purpose })
            } else {
                for i in 0..want { out[i] = st.data[seg.start + i] }
                st.log.push(Draw { purpose, len: want, offset: seg.start })
                st.next = st.next + 1
                st.consumed = st.consumed + want
            }
        }
    }
    if outcome is .Some(e) {
        sanguine.dialysis.scrub_bytes(mut out)
        fail e
    }
}
```

The outcome is recorded in an outer local and the failure is raised after the closure returns,
because `fail` inside a `with_mutex` closure is not accepted by Blood 0.0.27. When `left >= want`
and `want > 0` a next segment exists, since KR-1 never stores an empty segment, so the index is in
bounds. The wipe is a call of `sanguine.dialysis.scrub_bytes`, here and in `Marrow.Live`: rule
ZU-7 of [RFC-0002](RFC-0002-workspace-layout-and-zero-unsafe-policy.md#zero-unsafe-policy) confines
the token `std.mem.volatile_zero` to `pkg/sanguine/dialysis/`. This code was compiled and run with
the cases of `marrow.replay.strict`.

### `Marrow.Live`

`std.sys.Random` has one operation, `bytes(n: u64) -> Vec<u8> fails { std.os.Errno }`, and its
default layer asks the operating system.

```blood
pub layer Marrow.Live: Marrow needs { std.sys.Random } {
    fn draw(_purpose: Purpose, mut out: [u8]) fails { Error } {
        let got = try std.sys.Random.bytes(out.len())
        match got {
            .Ok(bytes) => {
                if bytes.len() != out.len() {
                    sanguine.dialysis.scrub_bytes(mut bytes)
                    sanguine.dialysis.scrub_bytes(mut out)
                    fail Error.Unavailable { code: SHORT_READ }
                }
                for i in 0..out.len() { out[i] = bytes[i] }
                sanguine.dialysis.scrub_bytes(mut bytes)
            },
            .Err(e) => {
                sanguine.dialysis.scrub_bytes(mut out)
                fail Error.Unavailable { code: e.code }
            },
        }
    }
}
```

- The layer does not stretch, cache, mix or retry. One draw is one platform request.
- The vector returned by the platform is a second copy of the secret; the layer wipes it before
  returning on both branches (MR-5).
- A platform layer that returns the wrong number of bytes yields `Unavailable { code: SHORT_READ }`
  instead of a partially random buffer or an out-of-bounds trap.
- `code` is the platform error number on native targets and the host's status in the Wasm module.
  It is diagnostic only; callers must not branch on its value.

Capabilities: declaring the layer in a package with `caps: []` compiles. Providing it requires the
providing package to grant `.Random`: in `caps` for an application, in `test_caps` for tests.
`pkg/sanguine/package.blood` therefore keeps `caps: []` and adds `test_caps: [.Random]` for the
tests of this layer. No package in this repository grants `.Random` in `caps`
([01 — Architecture](../spec/01-architecture.md#components)), so the conformance harness and the
benchmark runner cannot provide `Marrow.Live`; the compiler rejects the attempt with
`service_wiring`. Reproducibility of conformance runs is thus a compile-time fact.

### Call-site patterns

MR-4 is met by two patterns. No other shape is permitted in library code: no draw into a
fixed-size array local (rule LN-6), none into an output buffer, none whose result is copied.

DP-1, single draw (`keygen_vein`, `transfuse`, `seal`, `seal_vein`):

```blood
let cell: Vec<u8> = Vec.filled<u8>(32, 0u8)
sanguine.marrow.Marrow.draw(.MlKemM, mut cell)?                 // on failure the cell is zero (MR-1)
let m = sanguine.dialysis.WholeBlood.from_bytes(move cell)     // no copy; the cell is now linear
defer { sanguine.dialysis.scrub(move m) }                       // runs on success and on failure
```

DP-1 is safe without cleanup between the first two statements because MR-1 guarantees that a
failed draw leaves nothing but zeros in the cell. `clot.seal` selects purpose and length from the
profile's `SigEngine` variant: `(MlDsaRnd, 32)` for ML-DSA, `(SlhAddRnd, params.n)` for SLH-DSA.

DP-2, key-generation seed with more than one draw into one cell. It exists once, as two private
functions of `sanguine.marrow`. `keygen` calls the second. The first writes into the buffer of its
caller, so that a test can read the cell after a failure (`marrow.seed.partial_failure`):

```blood
priv fn fill_keygen_seed(id: sanguine.pulse.ProfileId, mut cell: [u8])
    needs { Marrow } fails { Error } {
    errdefer { sanguine.dialysis.scrub_bytes(mut cell) }       // an earlier segment may hold bytes
    let family = id.code >> 8u32
    if family == 1 {                                            // ML-KEM
        Marrow.draw(.MlKemD, mut cell[0..32])?
        Marrow.draw(.MlKemZ, mut cell[32..64])?
    } else if family == 2 {                                     // ML-DSA
        Marrow.draw(.MlDsaXi, mut cell)?
    } else {                                                    // SLH-DSA
        let n = cell.len() / 3
        Marrow.draw(.SlhSkSeed, mut cell[0..n])?
        Marrow.draw(.SlhSkPrf, mut cell[n..2 * n])?
        Marrow.draw(.SlhPkSeed, mut cell[2 * n..3 * n])?
    }
}

priv fn draw_keygen_seed(id: sanguine.pulse.ProfileId, len: u64) -> sanguine.dialysis.WholeBlood
    needs { Marrow } fails { Error } {
    let cell = Vec.filled<u8>(len, 0u8)
    fill_keygen_seed(id, mut cell)?
    sanguine.dialysis.WholeBlood.from_bytes(move cell)
}
```

`keygen` calls it with `Encoding.id<P>()` and `Encoding.sizes<P>().seed`, registers
`defer { sanguine.dialysis.scrub(move seed) }`, and passes `WholeBlood.expose(seed)` to
`Scheme.derive<P>` ([RFC-0003](RFC-0003-profile-dispatch.md)). The family is the high byte of the
profile code ([03 — Data model](../spec/03-data-model.md#profile-identifiers)). Only profiles of
families 1 to 3 implement `pulse.Scheme`, so no other family reaches this function. In every
branch the draws cover all `len` bytes of the cell, so no branch can return a seed with undrawn
bytes. Both patterns were compiled and run, including the path where the second draw fails:
the `errdefer` ran and the first segment was zero afterwards.

A drawn public value (`PK.seed`) is treated as secret scratch like the rest of the seed. The cost
is one scrub of public bytes; the benefit is one rule without exceptions.

### Vector fields to scripts

The harness builds a script from vector fields and calls the facade
([RFC-0017](RFC-0017-kat-harness-and-vector-provenance.md)). Field names are those of the pinned
ACVP files.

| Vector source | Fields | Script | Operation |
|---|---|---|---|
| `ML-KEM-keyGen-FIPS203` | `d`, `z` | `feed(.MlKemD, d)`, `feed(.MlKemZ, z)` | `marrow.keygen` |
| `ML-KEM-encapDecap-FIPS203`, function `encapsulation` | `m` | `feed(.MlKemM, m)` | `pulse.transfuse` |
| Same file, `decapsulation` and both key checks | none | empty | `pulse.absorb`, constructors |
| `ML-DSA-keyGen-FIPS204` | `seed` | `feed(.MlDsaXi, seed)` | `marrow.keygen` |
| `ML-DSA-sigGen-FIPS204`, external interface, `deterministic: false` | `rnd` | `feed(.MlDsaRnd, rnd)` | `clot.seal` |
| Same, `deterministic: true` | none | empty | `clot.seal_deterministic` |
| `SLH-DSA-keyGen-FIPS205` | `skSeed`, `skPrf`, `pkSeed` | three feeds in that order | `marrow.keygen` |
| `SLH-DSA-sigGen-FIPS205`, external interface, `deterministic: false` | `additionalRandomness` | `feed(.SlhAddRnd, additionalRandomness)` | `clot.seal` |
| Same, `deterministic: true` | none | empty | `clot.seal_deterministic` |
| SHRINCS vectors, key generation | 48-byte seed | `feed(.ShrincsSeed, seed)` | `marrow.keygen_vein` |
| SHRINCS vectors, stateless signature | `opt_rand`, or absent | `feed(.ShrincsOptRand, opt_rand)`; when absent, feed the key's 16-byte `pk_seed` | `clot.seal_vein` |
| SHRINCS vectors, stateful signature | none | empty | `clot.seal_vein` |

Internal-interface groups of the ACVP signature files run through the `derand` functions and use
no script. In the pinned SHRINCS reference, `opt_rand = None` means `opt_rand = pk_seed`; the
facade has no deterministic SHRINCS entry point, so such vectors are replayed by scripting the
`ShrincsOptRand` draw with `pk_seed`. Every known-answer case asserts `remaining() == 0` after the
operation: leftover bytes mean the library skipped a draw.

### Lean counterpart and the `marrow.draws` trace point

The Lean models take randomness as explicit arguments, so `marrow.Error` has no Lean counterpart
([04 — Error model](../spec/04-error-model.md#propagation-rules)). The Lean package states the
schedule as a total function from operation and parameter set to a list of `(purpose, length)`
pairs and emits it in `marrow.draws` records. For each record the harness runs the named facade
operation under `Marrow.KatReplay` and compares `log()` with the list: purposes and lengths must
be equal, each `offset` must equal the sum of the preceding lengths and `remaining()` must be 0.
A record names the operation and the profile and carries the pairs in `draws`, eight bytes per
draw: the purpose code of the table above and the length, each as 32 bits big-endian, and no
bytes for an operation that does not draw. The catalogue entry is in
[RFC-0016](RFC-0016-traces-and-differential-conformance.md#trace-point-catalogue).

### Wasm

`wasm32-unknown-unknown` has no operating system source, and an extern service cannot live in the
library package ([RFC-0002](RFC-0002-workspace-layout-and-zero-unsafe-policy.md)). The package
`sanguine.wasm` therefore defines its own layer, `HostMarrow`, implementing `Marrow` over the
import `sg_host_entropy(pointer, length) -> i32` ([RFC-0018](RFC-0018-wasm-abi-and-build.md#host-import)).
That layer must satisfy MR-1 and MR-5: on a nonzero status it zeroes `out` through
`sanguine.dialysis.scrub_bytes` (ZU-7 covers the Wasm package as well) and fails
`Unavailable { code: status }`, which the export reports as status `-18`. A session's Marrow mode
selects between `HostMarrow` and `Marrow.KatReplay`; `sg_marrow_feed` and `sg_marrow_log` carry
purposes as the codes of the table above.

The host-backed layer was compiled and run over a stand-in service on the native target and, by the
Wasm link spike, in a module that imports `sg_host_entropy`: a draw reached the session record,
and a failing import gave `-18`. Test `wasm.entropy.failure` covers the zeroed output buffers when
the operation exports land.

### Failure modes

| Failure | Detection | System response |
|---|---|---|
| Platform source fails | `std.os.Errno` from `std.sys.Random.bytes` | `out` zeroed; `Unavailable { code }`; the operation fails with no key, ciphertext or signature; seeds drawn earlier in the operation are scrubbed by their `defer` or `errdefer`; no retry; no fall back to deterministic signing |
| Platform returns the wrong byte count | Length check in `Marrow.Live` | `Unavailable { code: SHORT_READ }`; as above |
| Script shorter than the draw | KR-2 (b) | `Exhausted`; the harness records the case as failed with the draw log |
| Script and schedule disagree | KR-2 (c), (d) | `Mismatch`; same response. This is a conformance defect in the library or in the field mapping |
| Script has bytes left after the operation | Harness checks `remaining()` | Case recorded as failed |
| A function calls `Marrow.draw` without declaring `needs { Marrow }` | Compiler | Rejected with `service_wiring` |
| A package without `.Random` provides `Marrow.Live` | Compiler | Rejected with `service_wiring` |
| A root provides `Marrow.KatReplay` outside tests | Not detectable by the library | Keys are predictable. Mitigation: the layer's name and documentation, the playground label, and the absence of any default layer |
| Trap between a draw and its scrub | Runtime | `defer` and `errdefer` are skipped (NT-3); the process or instance ends. NT-1 keeps untrusted input from causing this |

## Alternatives Considered

### Randomness as explicit arguments on the facade

Every function would take its seeds as parameters, as the standards' internal interfaces do. It
was considered because it is the simplest pure design and makes testing trivial. Rejected:
caller-supplied randomness is the best-known way to misuse these schemes, FIPS 203, 204 and 205
all restrict their internal interfaces to testing, and PRD FR1 asks for an entropy effect that is
visible in the signature. The explicit form is kept in tier B as the `derand` namespaces.

### An untagged byte stream

`draw(out)` without a purpose, with replay as one concatenated stream, matches the PRD's wording
most directly. Rejected: a library that draws the right number of bytes for the wrong variable, or
merges two draws into one, is only caught by a digest mismatch at the end of the operation, with
no indication of where the schedule diverged. Tagged segments turn the same defect into an error
at the draw, map one to one onto vector fields, and give the playground a readable log.

### A generator inside the library

Seed once from the platform, then expand with a hash-based generator. It was considered because it
reduces platform calls and gives one place for health checks. Rejected: the generator state would
be a long-lived secret needing its own linear lifecycle, fork handling and reseed policy; any
claim about its quality would need an evaluation this project cannot provide; and an operation
needs at most three draws of at most 48 bytes, so there is no cost to remove.

### `draw` returns an owned linear buffer

`draw(purpose, len) -> WholeBlood` would make MR-4 hold by construction. Rejected: a key-generation
seed is several draws laid out in one contiguous buffer, so an owning form would force a second
copy of secret bytes to assemble it; and every layer author, including the Wasm package, would
allocate and own secret memory inside the layer. Filling a caller buffer keeps the layer contract
to one sentence, and MR-1 makes the caller-side patterns safe.

### Replay layer outside the library

Keeping `Marrow.KatReplay` in the harness package would keep a predictable entropy layer out of
the shipped library. Rejected: the Wasm module and the playground need the same layer (PRD FR10),
so it would be duplicated in two packages and could drift, and PRD section 2 lists it among the
library's layers. No layer is a default; a root has to name the replay layer to get it.

### Fall back to deterministic signing when entropy fails

FIPS 204 and FIPS 205 define deterministic variants, so `clot.seal` could continue without
entropy. Rejected: the caller asked for a hedged signature and would silently receive a different
mode. A caller that wants the deterministic mode calls `clot.seal_deterministic`, where the choice
is visible.

## Drawbacks

- A layer that produces predictable keys ships in the library and is one `provide` away from
  misuse.
- `Purpose` is a closed list. Adding a scheme adds variants, which breaks exhaustive matches in
  layers written by others.
- `Marrow.Live` allocates once per draw, because the platform service returns a vector. The copy
  is wiped but it exists.
- Until the cell is moved into a `WholeBlood`, MR-4 rests on two reviewed patterns and on MR-1,
  not on the compiler.
- A length mismatch is reported without lengths in the error value.
- The service cannot be called from worker threads.

## Migration / Rollout

1. `v0.1-M3 Effects, linearity, state safety`: types, both services, both layers, the DP-2
   routine with the generic `keygen` body of [RFC-0003](RFC-0003-profile-dispatch.md) over
   stand-in `Scheme.derive` implementations, the tests of this RFC that do not need engines, the
   two fixtures, and `test_caps: [.Random]` in the library manifest. `marrow.schedule` starts
   with the key-generation rows, run on the DP-2 routine: under the stand-in rule of RFC-0003 no
   `Scheme.derive` returns before its engine is merged, so `keygen` itself is first run in step 2.
2. `v0.1-M4 FIPS 203/204/205 compliance`: draw sites in `transfuse` and `seal` land with their
   engines; `marrow.schedule` gains one case per operation and scheme.
3. `v0.1-M5 SHRINCS and differential gate`: draw sites in `keygen_vein` and `seal_vein`;
   `marrow.draws` records in the differential job.
4. `HostMarrow` belongs to `sanguine.wasm` and follows the rollout of
   [RFC-0018](RFC-0018-wasm-abi-and-build.md#migration--rollout): one draw through it in the link
   spike of `v0.1-M0 Foundations`, then the session Marrow mode with `sg_marrow_feed` and
   `sg_marrow_log` when the session exports land.

`sanguine.marrow` is tier A. A new `Purpose` variant is a minor-release change listed in the
changelog; a change to the schedule table changes bytes under fixed randomness and follows REL-2
and the `spec-change` rule of [RFC-0022](RFC-0022-versioning-licensing-and-release-policy.md) and
[RFC-0021](RFC-0021-ci-gates-and-change-isolation.md). Nothing exists to migrate from.

## Testing Strategy

Tests are deterministic: none reads the operating system source. The platform is replaced by
`std.sys.Random.Fixed` or by test layers defined beside the tests.

| Test | Input | Expected |
|---|---|---|
| `marrow.replay.strict` | Four fresh replay layers, each asked for `(MlKemD, 32)` into a buffer of `0xFF`: (A) script `(MlKemZ, 32 bytes)`; (B) script `(MlKemD, 48 bytes)`; (C) script `(MlKemD, 16 bytes)`; (D) empty script | (A) `Mismatch { wanted: MlKemD, scripted: MlKemZ }`; (B) `Mismatch { wanted: MlKemD, scripted: MlKemD }`; (C) `Exhausted { wanted: 32, left: 16 }`; (D) `Exhausted { wanted: 32, left: 0 }`. In each case the buffer is all zero, `remaining()` is unchanged and the log is empty. In (A) a following draw of `(MlKemZ, 32)` succeeds |
| `marrow.replay.offsets` | Script of three 16-byte segments `SlhSkSeed`, `SlhSkPrf`, `SlhPkSeed`; draws in order with one wrong-purpose draw inserted after the first | The wrong draw fails; the log has three entries with offsets 0, 16, 32; `remaining()` is 0 |
| `marrow.replay.zero_length` | `feed(.MlKemD, [])`, then a draw into an empty buffer | `remaining()` is 0; the draw succeeds; the log is empty |
| `marrow.schedule` | Each facade operation for each scheme family and each SLH-DSA `n`, under `Marrow.KatReplay` with a script built from the schedule table | Log equals the table row; `remaining()` is 0. With the last segment removed the operation fails with `Exhausted` and returns no output |
| `marrow.live.forwards` | `Marrow.Live` over a test platform layer returning bytes `0, 1, 2, ...` | The buffer holds exactly those bytes |
| `marrow.live.unavailable` | `Marrow.Live` over a platform layer that fails with error number 5, and over one that returns `n - 1` bytes; buffer preset to `0xFF` | `Unavailable { code: 5 }` and `Unavailable { code: SHORT_READ }`; buffer all zero |
| `marrow.seed.partial_failure` | In-package test of the DP-2 routine on a 64-byte cell with a script holding only the `MlKemD` segment | Fails with `Exhausted { wanted: 32, left: 0 }`; all 64 bytes of the cell are zero |
| `negative.draw_without_marrow` | Fixture `tests/negative/draw_without_marrow/`: a function with no `needs` clause calls `Marrow.draw` | Passes rule NEG-3 with code `service_wiring` |
| `negative.live_without_random_cap` | Fixture `tests/negative/live_without_random_cap/`: a `main` that provides `std.sys.Random.Live` and `Marrow.Live`; fixture packages have `caps: []` | Passes rule NEG-3 with code `service_wiring` |

The two `negative.*` rows are fixtures in the format of rules NEG-1 to NEG-4
([RFC-0002](RFC-0002-workspace-layout-and-zero-unsafe-policy.md#negative-compile-fixtures)): a
directory with `package.blood` and `case.blood`, run by `tools/gate/negative`. This RFC is the
one that lists them.

Covered elsewhere: `observation.no_effect` runs each operation under both Marrow layers with the
same bytes and compares outputs ([RFC-0006](RFC-0006-assay-rejection-service.md#testing-strategy));
`wasm.entropy.failure` checks status `-18` with no output written and `wasm.abi.misuse` checks
that purpose codes 0 and 12 are refused; every known-answer case checks
`remaining() == 0`; the signature gate pins the `needs` rows
([RFC-0021](RFC-0021-ci-gates-and-change-isolation.md)). MR-5 has no test: it is a property of
the absence of state and is checked by review.

## Open Questions

None.

## References

- `PRD.md` section 2 (entropy and state services), section 3 (FR1, FR2, FR8, FR10), section 5
  (M3, M4).
- [02 — Public API](../spec/02-public-api.md#sanguinemarrow--entropy-service-and-key-generation),
  [04 — Error model](../spec/04-error-model.md#marrowerror--entropy-could-not-be-supplied),
  [05 — Observability](../spec/05-observability.md#control-services),
  [06 — Security](../spec/06-security.md#randomness).
- [RFC-0001](RFC-0001-toolchain-and-language-mapping.md) (services and layers),
  [RFC-0003](RFC-0003-profile-dispatch.md), [RFC-0004](RFC-0004-wholeblood-and-dialysis.md),
  [RFC-0013](RFC-0013-veinstate-and-safe-fallback.md),
  [RFC-0015](RFC-0015-lean-spec-architecture-and-proofs.md),
  [RFC-0016](RFC-0016-traces-and-differential-conformance.md),
  [RFC-0017](RFC-0017-kat-harness-and-vector-provenance.md),
  [RFC-0018](RFC-0018-wasm-abi-and-build.md).
- FIPS 203, section 3.3 (randomness generation) and Algorithms 19 and 20.
- FIPS 204, Algorithms 1 and 2 and section 3.4 (hedged and deterministic signing).
- FIPS 205, Algorithms 21 and 22.
- BIP-363 draft 0.2.0: key generation, stateless signing, and the reference implementation's
  treatment of `opt_rand`.
- NIST ACVP-Server, tag `v1.1.0.44`: field names of the ML-KEM, ML-DSA and SLH-DSA vector files.
