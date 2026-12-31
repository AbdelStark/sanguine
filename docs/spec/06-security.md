# 06 — Security

This section states what sanguine protects, against whom, by which mechanism, and what it does not
protect. Claims here are deliberately narrow: version 0.1 is a reference implementation on a
pre-alpha compiler.

## Non-production status

sanguine 0.1 MUST NOT be used to protect real data, keys or funds. The reasons are structural,
not a matter of polish:

1. The Blood toolchain is pre-alpha. Its code generation has had no security review, and neither
   Blood nor Lean gives any guarantee about the timing behaviour of generated machine code.
2. The Lean proofs concern the Lean models. Blood is linked to the models by tests, not by proof.
3. SHRINCS is specified by a draft BIP whose security proof is work in progress; the draft claims
   existential unforgeability only.
4. No external party has audited the code.

This statement, in substance, MUST appear in `README.md`, in `SECURITY.md`, in a banner on every
page of the site and inside the playground. Its presence is a release-checklist item
([09 — Release and versioning](09-release-and-versioning.md#release-checklist)).

## Assets

| Asset | Where it lives | Why it matters |
|---|---|---|
| Long-term secret keys | `pulse.SecretKey<P>` | Compromise breaks confidentiality or allows forgery |
| Key-generation seeds, encapsulation messages, signing randomness | Linear scratch inside facade functions | Each determines a secret key, a shared secret or a signing nonce |
| Shared secrets | `pulse.SharedSecret` | Protect whatever the caller encrypts next |
| Secret intermediates | Engine scratch: secret polynomials, masking vectors, WOTS and FORS secret values, PRF outputs | Partial leakage can be enough for key recovery in lattice schemes |
| One-time signing positions | `VeinState` counters, `clot.LeafToken` | Reusing a position lets an observer forge SHRINCS stateful signatures |
| Integrity of the reference | `spec/`, `vectors/`, pins | A corrupted oracle or vector set would certify a wrong implementation |
| Integrity of the published module | `sanguine.wasm` on the site | Visitors run it |

## Trust boundaries

```mermaid
flowchart LR
  U["Untrusted bytes<br/>keys, ciphertexts, signatures,<br/>contexts, messages"] -->|from_bytes, verify, absorb| F["Facade"]
  F --> E["Engines and kernels<br/>no capabilities"]
  R["Root program<br/>chooses layers"] -->|provide| L["Layers<br/>Marrow, VeinState, Assay"]
  L <-->|service calls| F
  H["Wasm host<br/>JavaScript"] <-->|status codes, buffers| W["sanguine.wasm"]
  W --> F
```

In prose: untrusted bytes enter only through constructors and through the message, ciphertext and
signature arguments of the facade. The root program is trusted: it picks the layers, and a root
that provides a weak entropy layer or a dishonest state layer defeats the library by construction.
Engines and kernels trust their callers to pass validated lengths. The Wasm host is trusted to the
same degree as a root program, and additionally sees every byte that crosses the boundary.

| Boundary | Trusted side assumes | Enforced by |
|---|---|---|
| Bytes to typed value | Nothing | Constructor checks; `Rejected` |
| Typed value to engine | Lengths and encodings are valid for the profile | The type parameter `P` and private fields: a `PublicKey<P>` can only be built by a constructor that checked it |
| Library to `Marrow` layer | The layer returns unpredictable bytes (live) or the script (replay) | Contract MR-1 to MR-5; not verifiable by the library |
| Library to `VeinState` layer | The layer obeys VS-1 to VS-7 | Layer conformance kit; not verifiable at run time |
| Wasm module to host | The host supplies real entropy and discards trapped instances | Documentation; host harness tests |

## Adversaries

In scope:

| Adversary | Capability | Defence |
|---|---|---|
| Malformed-input sender | Supplies arbitrary bytes as keys, ciphertexts, signatures, contexts and messages | Validation at constructors; NT-1 (no trap); implicit rejection; `verify` returns only a bit |
| Chosen-ciphertext attacker on ML-KEM | Submits modified ciphertexts and observes results | Implicit rejection with constant-time compare and select at source level; `absorb` cannot reach `Assay` |
| Confused or careless caller | Mixes profiles, forgets cleanup, reuses a key handle, retries a failed stateful signature | Profile typing; linearity; state service and tokens |
| Unreliable state storage | Loses, truncates or fails to write the counter | Fail-closed reservations; sticky degradation; stateless fallback |
| Careless optimiser | Changes a kernel so that it is wrong on rare inputs | Golden traces, differential fuzzing, spec lock |
| Supply-chain tamperer of fetched vectors | Serves modified vector files | SHA-256 lock file; fetch aborts on mismatch |

Out of scope for 0.1, stated so that nobody assumes otherwise:

| Adversary | Why out of scope |
|---|---|
| Timing, cache, power or electromagnetic observer | No constant-time guarantee exists at machine level (see [Side channels](#side-channels)) |
| Fault injector | No countermeasure is implemented. FIPS 205 and BIP-363 both note that a faulted hypertree signature can enable forgery; sanguine does not verify signatures after signing |
| Reader of process memory, swap or crash dumps | Scrubbing covers owned heap cells only |
| State-store rollback that the layer cannot detect | Assumption A-VS |
| Generation of an enrolled key a second time, from the same seed and structure, under another store or a recreated one | Assumption A-EN ([State safety](#state-safety)) |
| Malicious root program or Wasm host | They choose the layers |
| Quantum or classical cryptanalysis of the schemes themselves | sanguine implements the standards; it does not strengthen them |

## Security properties

### Claimed

| Id | Property | Basis |
|---|---|---|
| SP-1 | Functional conformance to FIPS 203, 204, 205 for the in-scope modes, and to BIP-363 draft 0.2.0 | Known-answer tests, Lean oracle, differential parity |
| SP-2 | A key, ciphertext or signature of one profile cannot be passed where another profile is expected | Compile-time typing; negative fixtures |
| SP-3 | Under a `VeinState` layer that satisfies VS-1 to VS-7, no two stateful signatures by the same key use the same counter, and every degraded condition produces a stateless signature | Lean theorems `shrincs_no_reuse`, `shrincs_fallback_on_degraded`; fault-injection tests |
| SP-4 | Decapsulation of an invalid ciphertext returns the FIPS 203 implicit-rejection secret and performs no call to `Assay` | Lean theorem `mlkem_implicit_rejection`; signature gate; tampered-ciphertext tests |
| SP-5 | Every heap cell owned by a linear secret is overwritten with zeros when the secret is consumed, on success and on failure paths | Linearity (compile-time), `dialysis` sinks, wipe-observation tests |
| SP-6 | Malformed input never causes a trap | Fuzz tests (NT-1) |
| SP-7 | The library package contains no unsafe code and no foreign binding | Zero-unsafe gate |

### Not claimed

- Constant-time or leakage-free execution.
- Erasure of secret copies in registers, on the stack, in spilled temporaries, or in memory freed
  and reused by the allocator before scrubbing.
- Resistance to faults.
- Any security property of SHRINCS beyond what the draft BIP claims: existential unforgeability
  under chosen-message attack, with a proof still in progress; no strong unforgeability; no
  exclusive-ownership (BUFF) properties; weak message binding.
- Misuse resistance of the conformance surface (`derand` namespaces, kernels). It exists for
  testing, as FIPS 203, 204 and 205 allow for their internal interfaces.

## Secret lifecycle

Secrets are linear values ([RFC-0004](../rfcs/RFC-0004-wholeblood-and-dialysis.md)).

| Id | Rule |
|---|---|
| LN-1 | Every value in the linear set is declared `linear`: `dialysis.WholeBlood`, `pulse.SecretKey<P>`, `pulse.SharedSecret`, engine workspaces, the session record of the Wasm module with its held keys, and `clot.LeafToken`. |
| LN-2 | A linear secret is consumed by exactly one sink, and every sink that holds bytes overwrites them with `std.mem.volatile_zero` or `std.mem.volatile_zero_slice` before releasing the cell. |
| LN-3 | Functions owning linear secrets arrange cleanup before the first fallible operation ([04 — Error model](04-error-model.md#cleanup-on-failure)). |
| LN-4 | Output buffers are zeroed on failure. |
| LN-5 | Secret types derive nothing: no `Show`, `Eq`, `Copy` or JSON encoding. Comparison of secret bytes uses `dialysis.ct_eq`. |
| LN-6 | Secret bytes are stored in heap cells so that there is one authoritative copy. Fixed-size arrays passed by value are avoided for secrets, because a by-value array may be copied by the compiler. Working storage that is not linear, such as a hash state that absorbed secret bytes, is wiped on every exit by convention (pattern P3 of [RFC-0004](../rfcs/RFC-0004-wholeblood-and-dialysis.md), HS-3 and HS-4 of [RFC-0007](../rfcs/RFC-0007-hash-and-xof-primitives.md)); the compiler does not check this. |

The rules that rest on review were checked function by function before 0.1:
[Review of the secret lifecycle](../reviews/secret-lifecycle.md).

Limits: LN-2 wipes the owned cell. It does not wipe a copy the compiler placed in a register or
stack slot, and a trap skips cleanup (NT-3). The Wasm host can read all of linear memory at any
time.

## Side channels

No guarantee is made. The following source-level rules reduce the most obvious leaks and make later
review tractable. Each is checked by review and, where marked, by a gate.

| Id | Rule | Check |
|---|---|---|
| CT-1 | No branch or early exit on secret data in: decapsulation comparison and selection, secret-polynomial arithmetic, reduction, compression and decompression of secret-dependent values, MAC or digest comparison | Review against the function lists in [RFC-0004](../rfcs/RFC-0004-wholeblood-and-dialysis.md), [RFC-0009](../rfcs/RFC-0009-ml-kem.md) and [RFC-0010](../rfcs/RFC-0010-ml-dsa.md) |
| CT-2 | No `/` or `%` with a secret-dependent operand. Reductions and compression use multiply-and-shift with public constants | Gate: token scan of `ntt`, `mlkem`, `mldsa` for `/` and `%` outside an allowlist of public-operand sites |
| CT-3 | No table lookup indexed by secret data | Review |
| CT-4 | Selection between secret-dependent alternatives uses `dialysis.ct_select_bytes` or masks, never `if` | Review |
| CT-5 | Where a standard makes timing depend on secrets by design (the ML-DSA signing loop repeats a secret-dependent number of times), the code follows the standard and the documentation says so | Documentation |

Variable-time behaviour that depends only on public data is acceptable: hash-based signature
verification, WOTS+C grinding (inputs are public), rejection sampling of the public matrix.

RISK: CT-1 to CT-4 constrain source code only. The compiler may turn a mask into a branch.
Resolution: none in 0.1 beyond the non-production statement; a machine-level timing evaluation is
future work and would need its own RFC.

## One-time material

Hash-based schemes rest on values that must be revealed at most once (WOTS+, WOTS+C) or a bounded
number of times (FORS) per position.

| Id | Rule |
|---|---|
| OT-1 | A function that emits one-time or few-time signature material from a secret seed at a caller-chosen position is declared `priv`, so that only its own file and namespace can call it. This covers WOTS+ signing, WOTS+C signing, FORS signing, XMSS signing, hypertree signing, FXMSS signing and SHRINCS stateful signing with an explicit counter. |
| OT-2 | The only public way to produce a SHRINCS stateful signature is `clot.seal_vein`, which obtains its counter from `VeinState.reserve` and represents it as a linear `LeafToken` that is consumed by exactly one signature or burned. |
| OT-3 | In SLH-DSA and in the SHRINCS stateless path, positions are derived from the message digest inside `derand.sign`; no public function that emits signature material accepts a position. The public kernels that take the secret seed and an index (`wots_pkgen`, `xmss_node`, `fors_node`) return public keys and tree nodes only. |

The conformance surface therefore exposes only functions that are safe to call with arbitrary
arguments any number of times: the standards' `_internal` functions, verification-side kernels and
position-free kernels. A visibility gate asserts OT-1 over `blood map --sig` output.

For SHRINCS the stateful kernel is `sanguine.shrincs.sign_leaf`. The facade reaches it through one
bridge function, `sanguine.shrincs.sign_stateful`, declared `priv` in the file that holds
`seal_vein` (rule CO-1 of
[RFC-0013](../rfcs/RFC-0013-veinstate-and-safe-fallback.md#signer-algorithm); bridge rules BR-2 and
BR-3 of
[RFC-0002](../rfcs/RFC-0002-workspace-layout-and-zero-unsafe-policy.md#visibility-and-bridge-blocks)).
The gate also checks that the bridge block holds this function only, that it stands in the file of
`seal_vein`, and that no other library file names it. That its body is one call is a review item.

## State safety

The rules for the state service, its layers and the signer are in
[RFC-0013](../rfcs/RFC-0013-veinstate-and-safe-fallback.md). Security-relevant consequences:

- Key import never enrols state. A restored or copied secret key signs statelessly, as BIP-363
  requires when correct state is unavailable.
- Only key generation enrols (rule EN-1). In this repository the visibility gate checks it; its two
  listed exceptions are the harness file that replays signer scripts and the session journal of the
  Wasm package. For any other program the rule is a convention: a program that enrols an imported
  key breaks the contract, because that key may have signed elsewhere.
- `enroll` never resets a record (VS-6). A record that `VeinState.Volatile` has lost stays as a
  tombstone: the key answers `Missing` to `reserve` and `Known` to `enroll`, so a key generated
  again from the same seed in the same store cannot start again at counter 0.
- Assumption A-EN: a key enrolled in one store is never generated again, from the same seed and
  structure, under another store or under a store recreated empty. If it is false, that generation
  is answered `Enrolled` and the counter starts at 0 again, which the library cannot detect. The
  assumption holds under `Marrow.Live` except with negligible probability; a layer that repeats a
  seed, such as `Marrow.KatReplay`, is test equipment.
- No API exports, imports, backs up or resets a counter.
- `VeinState.Volatile` loses its state when the process or Wasm instance ends. It is suitable for
  tests and demonstrations only, and its documentation says so. No durable layer ships in 0.1
  (OQ-7).
- A counter that was reserved but not used is never returned to the store.

## Randomness

- All randomness enters through `Marrow.draw` with a declared purpose
  ([RFC-0005](../rfcs/RFC-0005-marrow-entropy-service.md)). There is no global generator.
- `Marrow.Live` forwards to the platform source `std.sys.Random` on native. In the Wasm module the
  layer `HostMarrow` of `sanguine.wasm` forwards to the host import, which the reference host fills
  from `crypto.getRandomValues`. Neither layer stretches, caches or mixes.
- `Marrow.KatReplay` is deterministic by design. Providing it outside tests yields predictable
  keys. It lives in the library because PRD FR1 requires the same code path under test and in
  use; its documentation and the playground label it as a test layer.
- Hedged signing is the default (`clot.seal`). Deterministic signing is a separate function so that
  choosing it is visible at the call site.

## Input validation

All validation of untrusted structure happens when bytes become typed values
([04 — Error model](04-error-model.md#assayrejected--malformed-public-input)). Messages are opaque
byte strings of any length the platform can hold. Engines assume validated inputs and are not
callable with unvalidated ones through the facade.

## Supply chain

| Surface | Control |
|---|---|
| Blood toolchain | Exact version pin in `workspace.blood`; CI installs the release artefact and verifies its checksum before use |
| Lean toolchain | `spec/lean-toolchain` pin; no third-party Lean packages |
| Library dependencies | None beyond the Blood standard library; `deps` in the library manifest is empty |
| NIST vectors | Fetched from a pinned commit; each file verified against `vectors/acvp.lock.json` |
| SHRINCS reference script | Vendored under `vectors/shrincs/reference/` with its SHA-256 recorded; executed only by the vector-generation job, with Python isolated mode, never imported by library or harness code |
| CI actions | Pinned by commit SHA; workflow `permissions` set to the minimum per job; no secrets exposed to pull requests from forks |
| Site | No third-party origin; Content-Security-Policy restricts scripts and workers to the site's own origin; the page displays the SHA-256 of the served module |
| Node development dependencies | Exact versions with a lock file; used only by tests, never shipped |

## Wasm and browser

- The module imports exactly one function, `sg_host_entropy`. It cannot reach the network, storage
  or the DOM.
- Secret keys shown or held by the playground are demonstration keys. The page states that keys
  generated there must not be used elsewhere, stores nothing in `localStorage` or cookies, and sends
  nothing over the network.
- The Worker boundary is for responsiveness, not isolation: page script and Worker share an origin.

## Formal assurance and its trust base

The required theorems ([RFC-0015](../rfcs/RFC-0015-lean-spec-architecture-and-proofs.md)) depend
only on the axioms `propext`, `Classical.choice` and `Quot.sound`. `sorry`, `native_decide`, user
axioms and `implemented_by` are forbidden in every Lean file and gated. The trusted base is
therefore the Lean kernel, those three axioms, and the fidelity of the models to the standards,
which is supported by the models passing the official vectors. The proofs say nothing about
cryptographic hardness.

## Vulnerability handling

- Reports go through GitHub private vulnerability reporting on the repository; `SECURITY.md` says
  so and repeats the non-production statement.
- There is no bounty and no service-level commitment. The maintainer acknowledges reports on a
  best-effort basis.
- A confirmed defect that affects conformance or state safety results in a patch release and a
  changelog entry under "Security". A defect in a pinned upstream (toolchain, BIP reference) is
  reported upstream and recorded in `SECURITY.md` under known issues.

## Review checklist for changes

A pull request that touches `pkg/sanguine/` answers these in its description:

1. Does it add or change a `needs` or `fails` clause on the facade? If so, section 02 and the
   signature gate table change in the same pull request.
2. Does it introduce a value derived from a secret? If so, is it linear or scrubbed on every path?
3. Does it add arithmetic on secret data? If so, CT-1 to CT-4.
4. Does it make any function public? If so, OT-1.
5. Does it change bytes produced for any input? If so, it is a specification change and must
   carry the `spec-change` label with matching changes in `spec/`.
