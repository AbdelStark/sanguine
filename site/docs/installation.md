# Installation

You need Blood 0.0.27 and a C compiler to use the library. The other tools are for working on it.

## Adding the dependency

```sh
blood toolchain install 0.0.27
blood pkg add github:AbdelStark/sanguine@v0.1.0 --path pkg/sanguine
```

Blood has no central registry, so a git tag names the version. [The releases](https://github.com/AbdelStark/sanguine/releases) list them. sanguine needs nothing but the standard library, and it asks for no capability: it cannot open a file or a connection.

[Examples](examples.md) has the first program to write.

## Toolchain pin

Blood is young and changes often, so every version is exact. `tools/pins/check` compares them with what you have.

| Tool | Version | Needed for |
|---|---|---|
| [Blood](https://github.com/anomalyco/blood) | 0.0.27, commit `635fdfc3b31d20361847ba01d5da6d3fd8193937` | Everything |
| A C compiler | Clang 16 or later on Linux | Linking |
| [Node.js](https://nodejs.org) | 24 | Gates, the WebAssembly host, this site |
| Clang and `wasm-ld` | LLVM 18 or later | The WebAssembly module |
| [Lean](https://github.com/leanprover/elan) | 4.37.0 | Models and proofs |

CI runs on Ubuntu 24.04, x86-64. Development also happens on macOS with Apple Silicon.

## Building for native

```sh
git clone https://github.com/AbdelStark/sanguine && cd sanguine
blood pkg fetch                      # once
blood run --release sanguine.examples.main
blood check && blood lint && blood test --skip-tag slow
```

The slow tests take minutes. Run them with `blood test --release`.

The Lean package builds on its own:

```sh
(cd spec && lake build --wfail)
```

## Building for Wasm

```sh
BLOOD_CC=clang-18 BLOOD_WASM_LD=wasm-ld-18 \
  blood build sanguine.wasm --target wasm32-unknown-unknown --emit cdylib --release \
  --wasm-stack-size 1048576 -o sanguine.wasm
node tools/wasm-host/surface.mjs sanguine.wasm
```

The second command checks that the module imports and exports what the design allows, and nothing else. [WebAssembly](webassembly.md) shows how to call it.

### This site

With `sanguine.wasm` in the root of the repository:

```sh
node site/stage.mjs --partial
node site/build.mjs --serve
```
