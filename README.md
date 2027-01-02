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
  <a href="#what-is-missing"><img src="https://img.shields.io/badge/status-pre--alpha-C20F25?style=for-the-badge&labelColor=090909" alt="Status: pre-alpha"></a>
  <a href="https://github.com/anomalyco/blood/releases"><img src="https://img.shields.io/badge/Blood-0.0.27-A8432D?style=for-the-badge&labelColor=090909" alt="Blood 0.0.27"></a>
  <a href="spec/"><img src="https://img.shields.io/badge/Lean-4.37.0-A8432D?style=for-the-badge&labelColor=090909" alt="Lean 4.37.0"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/licence-Apache--2.0-A8432D?style=for-the-badge&labelColor=090909" alt="Licence: Apache-2.0"></a>
</p>

<p align="center">
  <a href="https://abdelstark.github.io/sanguine/playground.html"><strong>Playground</strong></a> &middot;
  <a href="https://abdelstark.github.io/sanguine/docs/index.html"><strong>Docs</strong></a> &middot;
  <a href="https://abdelstark.github.io/sanguine/benchmarks.html"><strong>Benchmarks</strong></a> &middot;
  <a href="#quick-start"><strong>Quick start</strong></a> &middot;
  <a href="#what-is-missing"><strong>What is missing</strong></a>
</p>

sanguine implements the three NIST post-quantum standards, and a draft signature scheme for Bitcoin, in [Blood](https://github.com/anomalyco/blood). There is no unsafe code and no foreign binding. Each scheme also exists as a Lean 4 model, and the library has to produce the same bytes.

> [!WARNING]
> **sanguine 0.1 must not be used to protect real data, keys or funds.** Nobody outside the project has reviewed it, the Blood compiler is pre-alpha, and the timing of the machine code has not been measured. Use it to read, test and learn.

## The idea

This function makes room for a key and forgets about it:

```blood
fn leaky() { let key = sanguine.dialysis.WholeBlood.zeroed(32) }
```

It does not compile:

```text
rejected linear_not_consumed: linear value `key` must be consumed before scope exit
```

Add `sanguine.dialysis.scrub(move key)`, which overwrites the bytes, and it does. Every key and every shared secret works this way, on error paths too.

Two more mistakes are caught before the program runs:

- **Mixing parameter sets.** An ML-KEM-768 key does not fit an ML-KEM-1024 ciphertext. They are different types.
- **Hiding randomness.** A function that draws random bytes says so in its signature. Tests swap the source for fixed bytes and run the same code.

The compiler guards the containers, not every copy. Registers, hash states and the host's view of memory are out of its reach. [The full list of limits](site/docs/wholeblood.md#what-linearity-does-not-guarantee) is short and worth reading.

## Quick start

To try it without installing anything, open [the playground](https://abdelstark.github.io/sanguine/playground.html). It runs the library in your browser, as WebAssembly.

To build it you need [Blood](https://github.com/anomalyco/blood) and a C compiler (Clang 16 or later on Linux), on Linux or an Apple Silicon Mac:

```sh
git clone https://github.com/AbdelStark/sanguine && cd sanguine
blood toolchain install 0.0.27 && blood pkg fetch
blood run --release sanguine.examples.main
```

To use it in your own project:

```sh
blood pkg add github:AbdelStark/sanguine@v0.1.0 --path pkg/sanguine
```

Here is a complete key exchange, from [`examples/`](examples):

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

Remove a `defer` line and the compiler points at the exit where a secret would be left behind. [The docs](https://abdelstark.github.io/sanguine/docs/index.html) cover signing, parsing bytes from a network, and [calling the WebAssembly module](site/docs/webassembly.md) from JavaScript.

## What is in it

| Scheme | For | Source | Parameter sets | Official cases passed |
|---|---|---|---|---|
| ML-KEM | Key exchange | FIPS 203 | 3 | 240 |
| ML-DSA | Signatures, from lattices | FIPS 204 | 3 | 345 |
| SLH-DSA | Signatures, from hashes alone | FIPS 205 | 12 | 792 |
| SHRINCS | Small signatures, with a counter | Draft BIP-363, 0.2.0 | 1, and 1 experimental | No NIST cases exist |
| SHA-2, SHA-3, SHAKE, HMAC | Used by the schemes above | FIPS 180-4, 202, 198-1 | | 4,175 |

All 5,552 NIST cases that 0.1 covers pass. The nightly run takes every one of them, and pull requests leave out 168 slow ones.

Another 5,499 cases test what 0.1 does not have: messages that are not whole bytes, very large inputs, the pre-hash mode and the external `mu`. The reports count them as skipped. SHRINCS is checked against 270 records from the pinned reference of its draft.

You can check the hash functions yourself. This downloads about 91 MB of vectors and compares them with a lock file first:

```sh
tools/vectors fetch
blood build sanguine.assay.harness.main -o sanguine-harness
./sanguine-harness kat vectors/cache/SHA3-256-2.0
```

It ends with `passed 152, failed 0, skipped 1047, result pass`. Any other folder in `vectors/cache` works the same way.

## Why believe it

```mermaid
flowchart LR
    S[FIPS and BIP text] --> L[Lean model]
    L --> P[theorems]
    L -- "golden traces" --> T{same bytes?}
    B[Blood library] --> T
    N[NIST vectors] --> T
```

- **The code is judged from outside.** It has to match the NIST vectors and the traces of the Lean models, at points inside each computation and not only at the end.
- **The judge and the code never change together.** A gate rejects a pull request that touches both.
- **Programs that must not compile are tests.** [tests/negative](tests/negative) holds 73 of them, each with the error it has to produce.

Eight theorems are proved in Lean. Among them: both number theoretic transforms invert, ML-KEM answers a damaged ciphertext as the standard says, and the SHRINCS signer never uses a one-time key twice. They are about the **models**. Only testing connects the models to the library.

## Speed

It is portable Blood, without assembly and without vector instructions. [The benchmarks](https://abdelstark.github.io/sanguine/benchmarks.html) are measured again for every commit on `main`, native and WebAssembly, with the machine that made them.

We also ran it [next to 17 other libraries](https://abdelstark.github.io/sanguine/docs/comparison.html), on one Intel server, and compared every output byte by byte. The numbers are the time of sanguine divided by the time of the fastest library, as a geometric mean over all parameter sets and operations:

| | Fastest portable code | Fastest with assembly or vectors |
|---|---|---|
| ML-KEM | 1.5× (mlkem-native) | 3.5× (mlkem-native) |
| ML-DSA | 1.6× (mldsa-native) | 4.0× (mldsa-native) |
| SLH-DSA with SHA-2 | 1.3× (RustCrypto) | 6.1× (sphincsplus) |
| SLH-DSA with SHAKE | 1.1× (RustCrypto) | 4.2× (sphincsplus) |

So sanguine is never the fastest. [All tables](bench/versus/RESULTS.md) and [the method](bench/versus/README.md) are in the repository.

## What is missing

- **An audit.** There has been none.
- **Evidence about timing.** The source avoids branches, indices and divisions on secrets. What the compiler makes of it has not been measured, so we do not claim constant time.
- **A counter that survives a restart.** SHRINCS signs with a counter, and 0.1 keeps it in memory. You can write a durable store against [the conformance kit](docs/rfcs/RFC-0013-veinstate-and-safe-fallback.md#layer-conformance-kit).
- **Hybrids** with classical schemes.

[SECURITY.md](SECURITY.md) has the threat model and how to report a vulnerability. The [issues](https://github.com/AbdelStark/sanguine/issues) show what is being worked on.

## Finding your way around

| Path | What is there |
|---|---|
| [`pkg/sanguine/`](pkg/sanguine) | The library |
| [`examples/`](examples) | Four small programs |
| [`spec/`](spec) | The Lean models and proofs |
| [`vectors/`](vectors), [`tests/`](tests) | Golden traces, the lock file of the NIST vectors, programs that must not compile |
| [`docs/`](docs), [`SPEC.md`](SPEC.md) | The specification, and a record of each design decision |
| [`bench/`](bench), [`tools/`](tools), [`site/`](site) | Benchmarks, gates and the website |

## Contributing

```sh
blood check && blood lint && blood test --skip-tag slow
(cd spec && lake build --wfail)    # only for changes of the models; needs elan
```

[CONTRIBUTING.md](CONTRIBUTING.md) explains the gates and the review. [AGENTS.md](AGENTS.md) is the short version, for coding agents and people in a hurry.

## Licence and citation

[Apache License 2.0](LICENSE). [NOTICE](NOTICE) lists third-party material. To cite sanguine, use [CITATION.cff](CITATION.cff) and name the version or the commit.

sanguine has four siblings in the same language: [bloodline](https://github.com/AbdelStark/bloodline) (simulation testing for distributed protocols), [bloodtorch](https://github.com/AbdelStark/bloodtorch) (neural-network inference), [hemoterm](https://github.com/AbdelStark/hemoterm) (a terminal coding agent) and [hematome](https://github.com/AbdelStark/hematome) (a WebAssembly sandbox).
