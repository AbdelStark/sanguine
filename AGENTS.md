# AGENTS.md

For coding agents, and for people in a hurry. [CONTRIBUTING.md](CONTRIBUTING.md) is the long version and wins if the two differ.

## What this is

A reference library for post-quantum cryptography in Blood, with a Lean 4 package as executable specification. **It must not protect real data, keys or funds.** README.md and SECURITY.md carry that sentence, and a test looks for it.

## Which source wins

The standards (FIPS 203, 204, 205 and the pinned draft of BIP-363) over the Lean models, the models and the RFCs over the code, the code over the README. If two of them disagree, say so in the pull request.

## Commands

Blood 0.0.27, a C compiler (Clang 16 or later on Linux) and Node.js 24:

```sh
blood toolchain install 0.0.27
blood pkg fetch                             # once
blood check
blood lint
blood test --skip-tag slow                  # the slow tests take minutes and want --release
blood test pkg/sanguine -k sha3             # tests whose name contains the text
node --test '.github/scripts/*.test.mjs' 'tools/pins/*.test.mjs' 'tests/gates/*.test.mjs'
tools/gate/zero-unsafe
tools/gate/negative                         # programs that must not compile
```

Lean 4.37.0, only for `spec/`: `(cd spec && lake build --wfail)`.

## Hard rules

1. No unsafe code, no foreign bindings, no new capability in `pkg/sanguine`. `std.crypto` appears only in tests.
2. A value derived from a secret is linear, or scrubbed on every path. The error paths count.
3. No branch, index or division on secret data (rules CT-1 to CT-4 in [06-security](docs/spec/06-security.md)). Do not claim constant time for the machine code.
4. One pull request never changes both the reference (`spec/`, `vectors/golden/`) and library code.
5. Golden files are regenerated, never edited. Never skip a test or loosen a gate to get a green run.
6. A theorem is about a model. Never write that the library is proven.
7. Write from the standard, not from another implementation. This is a clean-room project.
8. No key material in issues, logs or fixtures, except published test vectors.

## A pull request

One issue, one branch. Commit subjects name the area: `hash: add SHA-512 compression kernel`. The template asks for the problem, the solution, the commands with their results, and the review questions for library changes.

## Style

Short sentences, plain words, no dashes as punctuation. The name is always lowercase. Numbers carry their conditions, and no speed is claimed until it is measured. [branding/README.md](branding/README.md) has the rest.
