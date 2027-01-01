# Build from source

To use the library from your own package, add the pre-alpha version. Any interface can still change.

```sh
blood pkg add github:AbdelStark/sanguine@v0.1.0-alpha.0 --path pkg/sanguine
```

From a clone, you can build the workspace, run the gates and build the Lean models.

## What you need

- [Blood](https://github.com/anomalyco/blood) 0.0.27
- [elan](https://github.com/leanprover/elan), which installs Lean 4.37.0
- Node.js 24, for the gates

## The library

```sh
git clone https://github.com/AbdelStark/sanguine
cd sanguine
blood toolchain install 0.0.27
tools/pins/check blood
blood pkg fetch
blood check
blood test
```

`tools/pins/check` compares the installed version with the pin.

## The Lean package

```sh
cd spec
lake build --wfail
```

Every warning is an error.

## The WebAssembly module

This needs Clang 18 and `wasm-ld` 18.

```sh
export BLOOD_CC=clang-18 BLOOD_WASM_LD=wasm-ld-18
blood --frozen build sanguine.wasm --target wasm32-unknown-unknown \
  --emit cdylib --release --wasm-stack-size 1048576 -o sanguine.wasm
node tools/wasm-host/surface.mjs sanguine.wasm
```

The second command checks the imports and exports of the module against the list that the design allows.

## This site

With `sanguine.wasm` in the root of the repository:

```sh
node site/build.mjs --serve
```
