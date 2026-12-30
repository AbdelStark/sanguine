<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="branding/logo/lockup-dark.svg">
    <img src="branding/logo/lockup-light.svg" alt="sanguine" height="64">
  </picture>
</h1>

A clean-room reference library for post-quantum cryptography in [Blood](https://github.com/anomalyco/blood), with no unsafe code and no foreign bindings, paired with a Lean 4 package that serves as executable specification, proof carrier and test oracle.

**sanguine 0.1 must not be used to protect real data, keys or funds.** The toolchain is pre-alpha, nobody outside the project has reviewed the code, no constant-time claim is made for the machine code, and one scheme implements a draft. The reasons are in [docs/spec/06-security.md](docs/spec/06-security.md#non-production-status).

## Status

Under construction. The specification is complete; the library is being built milestone by milestone. [docs/roadmap/IMPLEMENTATION.md](docs/roadmap/IMPLEMENTATION.md) lists every unit of work, and the [issues](https://github.com/AbdelStark/sanguine/issues) show what is done. Version 0.1 will cover:

- ML-KEM-512, -768 and -1024 (FIPS 203)
- ML-DSA-44, -65 and -87 (FIPS 204)
- SLH-DSA, all 12 approved parameter sets (FIPS 205)
- SHRINCS as defined by draft BIP-363 version 0.2.0
- the hash functions they need: SHA-2, SHA-3, SHAKE, HMAC and MGF1

## Quick start

Blood 0.0.27 is pinned in `workspace.blood`; `tools/pins/check` compares the installed version with the pin.

```sh
blood toolchain install 0.0.27
tools/pins/check blood
blood pkg fetch
blood check
blood test
```

The Lean package is in `spec/` and needs [elan](https://github.com/leanprover/elan), which installs the release named in `spec/lean-toolchain`:

```sh
cd spec && lake build --wfail
```

## Documents

- [SPEC.md](SPEC.md): entry point to the specification and the design decisions
- [PRD.md](PRD.md): product intent
- [CONTRIBUTING.md](CONTRIBUTING.md): how to build, test and propose a change
- [SECURITY.md](SECURITY.md): how to report a vulnerability

The [website](https://abdelstark.github.io/sanguine/) has guides and the specification. The playground is part of milestone M6.

## Licence

[Apache License 2.0](LICENSE). [NOTICE](NOTICE) lists the third-party material.
