# Contributing

Pick an [issue](https://github.com/AbdelStark/sanguine/issues). It says what to build and how the result is checked, and names the RFC that says how. [SPEC.md](SPEC.md) links the RFC behind every part of the code. If your change contradicts one, amend it in the same pull request.

A bug report, a question about a proof or a second pair of eyes on a standard helps as much as code. [Issue 201](https://github.com/AbdelStark/sanguine/issues/201) needs exactly that.

## Licensing

Contributions are accepted under the licence of the project, the [Apache License 2.0](LICENSE): inbound equals outbound. There is no contributor licence agreement.

## Build and test

You need Blood 0.0.27 and Node.js 24. `tools/pins/check` compares what you have with the pins. Run this before every pull request:

```sh
blood pkg fetch     # once
blood check
blood lint
blood test --skip-tag slow   # the slow tests take minutes and want --release
node --test '.github/scripts/*.test.mjs' 'tools/pins/*.test.mjs' 'tests/gates/*.test.mjs'
```

CI runs everything else. To run a part of it yourself, take the lines for what you changed.

**The Lean models**, with Lean 4.37.0 from `spec/lean-toolchain`:

```sh
(cd spec && lake build --wfail)     # every warning is an error
spec/.lake/build/bin/sanguine-spec golden --out vectors/golden
node --test 'tests/golden/*.test.mjs'
```

**A scheme or a hash function**, against the official vectors:

```sh
tools/vectors fetch && tools/vectors verify     # about 91 MB, into vectors/cache/
blood build sanguine.assay.harness.main -o sanguine-harness
./sanguine-harness kat vectors/cache/ML-KEM-keyGen-FIPS203
./sanguine-harness kat vectors/shrincs          # --subset full takes about a minute
./sanguine-harness golf vectors/shrincs/golf.ndjson && node --test tests/golf/golf.test.mjs
node --test 'tests/harness/*.test.mjs' tools/vectors.test.mjs         # needs the Lean build
```

**The WebAssembly module**, with clang and `wasm-ld`, named in `BLOOD_CC` and `BLOOD_WASM_LD`:

```sh
blood build sanguine.wasm --target wasm32-unknown-unknown --emit cdylib --release --wasm-stack-size 1048576 -o sanguine.wasm
node --test 'tools/wasm-host/*.test.mjs'        # needs the vectors
node --test 'bench/versus/test/*.test.mjs'     # the comparison with other libraries; see bench/versus/README.md
node tools/wasm-host/check.mjs sanguine.wasm vectors/golden/ --coverage all
node tools/wasm-host/kat.mjs vectors/shrincs --module sanguine.wasm
```

**The benchmarks**, which need the module too:

```sh
blood build sanguine.bench.main -o sanguine-bench && (cd bench/host && npm ci --ignore-scripts)
node bench/host/run.mjs --target native --plan pr --out bench/out/bench-native.json
node bench/host/run.mjs --target wasm32 --plan pr --out bench/out/bench-wasm32.json
(cd bench/host && node --test)
```

**The website**: see [site/README.md](site/README.md).

**The pin of the NIST vectors**: `PATH="$PWD/spec/.lake/build/bin:$PATH" tools/vectors lock --tag TAG`, after the Lean build.

## Gates

Gates are scripts under `tools/gate/`. Each prints one violation per line as `path:line: gate: message` and exits 0 (passed), 1 (violation) or 2 (could not run). CI runs all of them on every pull request. `tests/gates/run` checks the gates themselves against fixtures.

| Gate | What it checks |
|---|---|
| `tools/gate/negative` | Every program under `tests/negative/` is rejected with its expected diagnostic |
| `tools/gate/layering` | The folders of the library depend on each other only as `tools/gate/layering.rules` permits, tests included; tiers 0 and 1 use no service. A refused input goes through `fail Assay.reject(why)`, in `pulse` and `clot` only. A new folder needs a line in that file |
| `tools/gate/signatures` | The type bounds, `needs` and `fails` of every public function of `marrow`, `pulse`, `clot`, `assay` and `dialysis` equal its row in `tools/gate/signatures.expected`, a copy of the capability rows of section 02. A new function needs a row in both |
| `tools/gate/visibility` | The signing kernels in `tools/gate/visibility.private` exist and are `priv`, a namespace is opened in its own folder only, and `VeinState.enroll` is called by key generation only. The exceptions are in `visibility.bridges` and `visibility.allow`, each with a reason |
| `tools/gate/division` | No `/` or `%` in the non-test files of `ntt`, `mlkem` and `mldsa`, except on public operands listed with a reason in `tools/gate/division.allow` |
| `tools/gate/zero-unsafe` | No unsafe code, foreign bindings or undeclared capabilities; `std.crypto` only in tests; the wipe primitive only in `dialysis`; a volatile store in the generated code of every sink. The capability table is `tools/gate/zero-unsafe.caps` |
| `tools/gate/spec-lock` | The two labels of the [specification lock](#specification-lock) match the changed paths |
| `tools/gate/axioms` | The Lean package builds without warnings and the required theorems rest on the permitted axioms. It needs the Lean toolchain; its self-tests are `tests/gates/run axioms` |
| `tools/gate/release` | All package manifests carry one version; with `--release`, the newest changelog section names that version and the recorded pins |

A new gate comes with fixtures under `tests/gates/<gate>/` and a row in this table. A compile-time guarantee comes with a fixture under `tests/negative/`.

## Specification lock

The Lean package `spec/` and the golden traces `vectors/golden/` are the reference that the library is tested against. Two labels keep a change to the reference apart from a change to the code:

| Label | Meaning |
|---|---|
| `spec-change` | The pull request changes `spec/` or `vectors/golden/`. It must not change library code |
| `optimization` | The pull request makes code faster or smaller. It must not change `spec/` or `vectors/golden/` |

Golden files change only by regeneration, never by hand.

## Pull requests

- One issue per pull request, from a branch off `main`. `main` has linear history; pull requests are squashed.
- Titles and commit messages use the imperative mood and name the area, for example `hash: add SHA-512 compression kernel`.
- The description states the problem, the solution, the commands that were run with their results, and `Closes #<n>`.
- A change to the facade, a schema, the Wasm ABI, a pin or the bytes produced adds a line to [CHANGELOG.md](CHANGELOG.md).
- A test that fails without a code change is a defect with an issue. Conformance, gate and proof checks are never retried or skipped.

## Review checklist

A pull request that touches `pkg/sanguine/` answers these in its description:

1. Does it add or change a `needs` or `fails` clause on the facade? If so, section 02 and the signature gate table change in the same pull request.
2. Does it introduce a value derived from a secret? If so, is it linear or scrubbed on every path?
3. Does it add arithmetic on secret data? If so, CT-1 to CT-4.
4. Does it make any function public? If so, OT-1.
5. Does it change bytes produced for any input? If so, it is a specification change and must carry the `spec-change` label with matching changes in `spec/`.

The rules CT-1 to CT-4 and OT-1 are in [docs/spec/06-security.md](docs/spec/06-security.md).
