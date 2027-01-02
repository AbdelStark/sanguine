# Installation

Blood is young, and its compiler changes often. So every tool has an exact version, and a script compares it with what you have.

## Toolchain pin

| Tool | Version | Needed for |
|---|---|---|
| [Blood](https://github.com/anomalyco/blood) | exactly 0.0.27, tag `v0.0.27`, commit `635fdfc3b31d20361847ba01d5da6d3fd8193937` | Everything. The field `toolchain` of `workspace.blood` records it |
| A C compiler | Clang 16 or later on Linux | Linking |
| [Node.js](https://nodejs.org) | 24 | The gates, the WebAssembly host and this site |
| Clang and `wasm-ld` | LLVM 18 or later | The WebAssembly module |
| [Lean](https://github.com/leanprover/elan) | 4.37.0 | The models and the proofs |

CI runs on Ubuntu 24.04, x86-64. Development also happens on macOS with Apple Silicon.

## Adding the dependency

```sh
blood pkg add github:AbdelStark/sanguine@v0.1.0 --path pkg/sanguine
```

Blood has no central registry, so a git tag names the version. [The releases](https://github.com/AbdelStark/sanguine/releases) list the tags that exist. Until `v0.1.0` is among them, use the newest tag of the list.

The library declares no capability and has no dependency outside the standard library.

## Building for native

```sh
git clone https://github.com/AbdelStark/sanguine
cd sanguine
blood toolchain install 0.0.27
tools/pins/check blood
blood pkg fetch
blood check
blood lint
blood test --skip-tag slow
blood run --release sanguine.examples.main
```

`blood pkg fetch` is needed once. The tests with the tag `slow` take minutes and want `--release`.

The Lean package is separate:

```sh
cd spec
lake build --wfail
```

## Building for Wasm

```sh
BLOOD_CC=clang-18 BLOOD_WASM_LD=wasm-ld-18 \
  blood build sanguine.wasm --target wasm32-unknown-unknown --emit cdylib --release \
  --wasm-stack-size 1048576 -o sanguine.wasm
node tools/wasm-host/surface.mjs sanguine.wasm
```

The second command compares the imports and exports of the module with the list that the design allows. [WebAssembly](webassembly.md) describes how to call it.

### This site

With `sanguine.wasm` in the root of the repository:

```sh
node site/stage.mjs --partial
node site/build.mjs --serve
```
