<p align="center">
  <a href="https://abdelstark.github.io/sanguine/">
    <img src="branding/social/card.png" alt="sanguine. Post-quantum cryptography, typed like blood. Pre-alpha." width="840">
  </a>
</p>

<h1 align="center">sanguine</h1>

<p align="center">
  <strong>Post-quantum cryptography in Blood, where forgetting to wipe a secret does not compile.</strong>
</p>

<p align="center">
  <a href="https://github.com/AbdelStark/sanguine/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/AbdelStark/sanguine/ci.yml?branch=main&label=CI&style=for-the-badge&labelColor=090909" alt="CI status of main"></a>
  <a href="#status"><img src="https://img.shields.io/badge/status-pre--alpha-C20F25?style=for-the-badge&labelColor=090909" alt="Status: pre-alpha"></a>
  <a href="https://github.com/anomalyco/blood/releases"><img src="https://img.shields.io/badge/Blood-0.0.27-A8432D?style=for-the-badge&labelColor=090909" alt="Blood 0.0.27"></a>
  <a href="spec/"><img src="https://img.shields.io/badge/Lean-4.37.0-A8432D?style=for-the-badge&labelColor=090909" alt="Lean 4.37.0"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/licence-Apache--2.0-A8432D?style=for-the-badge&labelColor=090909" alt="Licence: Apache-2.0"></a>
</p>

<p align="center">
  <a href="#quick-start"><strong>Quick start</strong></a> &middot;
  <a href="#how-it-works"><strong>How it works</strong></a> &middot;
  <a href="#status"><strong>Status</strong></a> &middot;
  <a href="SPEC.md"><strong>Spec</strong></a> &middot;
  <a href="https://abdelstark.github.io/sanguine/"><strong>Website</strong></a> &middot;
  <a href="CONTRIBUTING.md"><strong>Contributing</strong></a> &middot;
  <a href="SECURITY.md"><strong>Security</strong></a>
</p>

sanguine is a clean-room reference library, written to be read and checked. It has no unsafe code and no foreign bindings. A Lean 4 package next to it serves as executable specification, carries the proofs, and produces the traces that the library is tested against.

> [!WARNING]
> **sanguine 0.1 must not be used to protect real data, keys or funds.** The toolchain is pre-alpha, nobody outside the project has reviewed the code, no constant-time claim is made for the machine code, and one scheme implements a draft. The reasons are in [docs/spec/06-security.md](docs/spec/06-security.md#non-production-status).

Here is a function that makes room for a key and then forgets about it:

```blood
fn leaky() { let key = sanguine.dialysis.WholeBlood.zeroed(32) }
```

The compiler will not have it:

```text
rejected linear_not_consumed: linear value `key` must be consumed before scope exit
```

Add `sanguine.dialysis.scrub(move key)`, which overwrites the bytes, and it compiles. Secrets live in a [`WholeBlood`](site/docs/wholeblood.md), so every path through the code has to say what happens to them. The compiler checks these containers only. Copies in registers, hash states and the memory that a host can read are outside, and [RFC-0004](docs/rfcs/RFC-0004-wholeblood-and-dialysis.md#what-linearity-does-not-guarantee) lists all the limits.

## Quick start

You need [Blood](https://github.com/anomalyco/blood) and a C compiler (Clang 16 or later on Linux), on Linux or an Apple Silicon Mac.

```sh
git clone https://github.com/AbdelStark/sanguine && cd sanguine
blood toolchain install 0.0.27 && blood pkg fetch
blood test --skip-tag slow
```

Do not take a README's word for the hash functions. With Node.js 24, run them against the official NIST vectors (a download of about 91 MB, checked against a lock file):

```sh
tools/vectors fetch
blood build sanguine.assay.harness.main -o sanguine-harness
./sanguine-harness kat vectors/cache/SHA3-256-2.0
```

The last command ends with `passed 152, failed 0, skipped 1047, result pass`. The skipped cases are messages that are not whole bytes and very large inputs, which the library does not take. Over all eight SHA-2, SHA-3, SHAKE and HMAC sets it is 4,175 passed, 0 failed and 4,773 skipped.

### Use it

Two parties agree on a secret with ML-KEM-768. This is a whole function of [`examples/`](examples):

```blood
pub fn key_exchange() -> bool needs { sanguine.marrow.Marrow } fails { sanguine.marrow.Error, sanguine.Fault } {
    // Alice makes a key pair and publishes `public`.
    let (secret, public) = sanguine.marrow.keygen<sanguine.pulse.Profile<sanguine.pulse.TypeA, sanguine.pulse.RhNeg, sanguine.pulse.MlKem>>()?
    defer { sanguine.pulse.SecretKey.retire(move secret) }

    // Bob makes a secret and a ciphertext that carries it. He sends the ciphertext.
    let (ciphertext, bob) = sanguine.pulse.transfuse(public)?
    defer { sanguine.pulse.SharedSecret.retire(move bob) }

    // Alice opens the ciphertext.
    let alice = sanguine.pulse.absorb(secret, ciphertext)?
    defer { sanguine.pulse.SharedSecret.retire(move alice) }

    sanguine.dialysis.ct_eq(sanguine.pulse.SharedSecret.expose(alice), sanguine.pulse.SharedSecret.expose(bob)) == 1u8
}
```

The parameter set is a type, the randomness is a declared need, and every `defer` is mandatory: without it, the program does not compile. Run this one and three more with `blood run --release sanguine.examples.main`, or try them in [the playground](https://abdelstark.github.io/sanguine/playground.html) without installing anything. [Installation](site/docs/installation.md) says how to add the library to a project of yours, and [WebAssembly](site/docs/webassembly.md) how to call it from JavaScript.

## Status

ML-KEM, ML-DSA and SLH-DSA work in Blood. All official NIST cases that 0.1 covers pass: 240 of ML-KEM, 345 of ML-DSA and 792 of SLH-DSA. Every pull request runs them, except 168 slow signature cases of SLH-DSA, which so far run only by hand. The pre-hash mode and the external `mu` are not in 0.1, so their 726 cases are left out. SHRINCS signs and verifies too, and its vectors come from the pinned reference of the draft.

| Part | Lean model | Blood |
|---|---|---|
| SHA-256, SHA-512, SHA3-256, SHA3-512, SHAKE, HMAC, MGF1 | Yes | Yes |
| Ring arithmetic and NTT for ML-KEM and ML-DSA | Yes | Yes |
| Linear secrets and wiping | | Yes |
| ML-KEM-512, -768, -1024 (FIPS 203) | Yes | Yes |
| ML-DSA-44, -65, -87 (FIPS 204) | Yes | Yes |
| SLH-DSA, 12 parameter sets (FIPS 205) | Yes | Yes |
| SHRINCS (draft BIP-363, version 0.2.0) | Yes | Yes |

[The benchmarks](https://abdelstark.github.io/sanguine/benchmarks.html) are made again for each commit on `main`. There is no audit. The [issues](https://github.com/AbdelStark/sanguine/issues) and the [implementation tracker](docs/roadmap/IMPLEMENTATION.md) show what comes next.

## How it works

```mermaid
flowchart LR
    S[FIPS and BIP text] --> L[Lean model]
    L --> P[theorems]
    L -- "golden traces" --> T{same bytes?}
    B[Blood library] --> T
    N[NIST vectors] --> T
```

- **Two sources of truth, neither of them the code.** The library has to match the traces of the Lean model and the official NIST vectors. A gate keeps changes to the model and to the library in separate pull requests, so nobody can move the target and the arrow at once.
- **Entropy comes from the caller.** It is a service that a function names in its signature, so a test can provide fixed bytes to the same code. The WebAssembly module asks its host for it.
- **Programs that must not compile are tests.** [tests/negative](tests/negative) holds code that reaches for randomness, the host or foreign functions without permission, each with the diagnostic it has to produce.

Eight theorems are proved, about the **models**: both NTTs invert, ML-KEM decapsulation is deterministic and rejects implicitly, and the SHRINCS signer never uses a leaf twice, among others. They do not cover the Blood code, which only testing connects to the model.

## Repository layout

| Directory | Contents |
|---|---|
| `pkg/sanguine/` | The library: `hash`, `ntt`, `dialysis` (secrets), `marrow` (entropy), `pulse` (profiles), `clot` (signatures), `mlkem` (key exchange), `mldsa`, `slhdsa` and `shrincs` (parameter sets), `assay` (rejections, and the test harness in `assay/harness`), `wasm` |
| `spec/` | Lean 4 models and proofs |
| `vectors/` | Golden traces, and the lock file of the NIST vectors |
| `tests/` | Programs that must not compile, and tests of the gates |
| `tools/` | Gates, vector tools and version pins |
| `examples/` | Four small programs that use the library |
| `bench/` | Benchmark cases and the runners for both targets |
| `docs/` | Specification, RFCs and roadmap |
| `site/` | Website and playground |

## Development

```sh
blood check && blood lint && blood test --skip-tag slow
(cd spec && lake build --wfail)
```

The Lean part needs [elan](https://github.com/leanprover/elan), which installs the release named in `spec/lean-toolchain`. [CONTRIBUTING.md](CONTRIBUTING.md) lists every gate, and [AGENTS.md](AGENTS.md) is the short version for coding agents. [PRD.md](PRD.md) has the product intent, [CHANGELOG.md](CHANGELOG.md) what changed. Report vulnerabilities as [SECURITY.md](SECURITY.md) describes.

## Citation

To cite sanguine, use the "Cite this repository" button on GitHub, or [CITATION.cff](CITATION.cff). There is no release yet, so name the commit that you used.

## Licence

[Apache License 2.0](LICENSE). [NOTICE](NOTICE) lists the third-party material.

## The other four

sanguine is one of five experiments in the same language, each with a Lean model beside the code: [bloodline](https://github.com/AbdelStark/bloodline) (simulation testing for distributed protocols), [bloodtorch](https://github.com/AbdelStark/bloodtorch) (neural-network inference), [hemoterm](https://github.com/AbdelStark/hemoterm) (a terminal coding agent), [hematome](https://github.com/AbdelStark/hematome) (a WebAssembly sandbox). Their [shared site](https://abdelstark.github.io/blood-arc/) shows them side by side.
