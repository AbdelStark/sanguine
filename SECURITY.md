# Security

**sanguine 0.1 must not be used to protect real data, keys or funds.**

1. The Blood toolchain is pre-alpha. Its code generation has had no security review, and neither Blood nor Lean guarantees anything about the timing of generated machine code.
2. The Lean proofs concern the Lean models. The Blood code is linked to the models by tests, not by proof.
3. SHRINCS is specified by a draft BIP whose security proof is work in progress; the draft claims existential unforgeability only.
4. Nobody outside the project has audited the code.

The threat model, and the properties that are claimed and not claimed, are in [docs/spec/06-security.md](docs/spec/06-security.md).

## Reporting a vulnerability

Use [private vulnerability reporting](https://github.com/AbdelStark/sanguine/security/advisories/new) on this repository. Please do not open a public issue.

Useful in a report: the profile (for example ML-KEM-768), the target (native or Wasm), the commit, the inputs or the replay seed, and what you expected.

Reports are acknowledged and handled on a best-effort basis. There is no bounty and no guaranteed response time. A confirmed defect in conformance or state safety leads to a patch release and an entry under "Security" in [CHANGELOG.md](CHANGELOG.md). Only the latest release receives fixes.

## Known issues

None recorded. A confirmed defect in a pinned upstream (the toolchain or the BIP reference) is reported there and listed here.
