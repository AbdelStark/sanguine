# Changelog

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versions follow [docs/spec/09-release-and-versioning.md](docs/spec/09-release-and-versioning.md).

## Unreleased

### Added

- Apache License 2.0, which replaces the proposal `MIT OR Apache-2.0`.
- Website with a landing page, guides, an API reference from the compiler, the benchmark documents and a playground, published from `main` after an identity check.
- Worker protocol `sanguine.playground/v1` of the playground.
- Package `sanguine.examples` with four programs that use the facade.
- Wasm module `sanguine.wasm`, Wasm ABI version 1, with `sg_abi_version`, `sg_session_new`, `sg_session_free`, `sg_marrow_mode`, `sg_marrow_feed`, `sg_marrow_log`, `sg_assay_mode`, `sg_assay_drain`, `sg_vein_fault`, `sg_vein_peek`, `sg_profile_sizes`, `sg_keygen`, `sg_transfuse`, `sg_absorb`, `sg_seal`, `sg_seal_deterministic`, `sg_keygen_vein`, `sg_seal_vein`, `sg_verify`, `sg_hash`, `sg_ntt` and `sg_trace_point`. The set of 22 exports is complete, and a session never imports a SHRINCS key or counter.
- SHRINCS (draft BIP-363, version 0.2.0) in the facade: `keygen_vein`, `seal_vein` and `verify`. The same for the experimental profile `ShrincsPlusRef`, code `0x04F1`.
- `sanguine-harness golf`: the checker of the shrincspl.us inequality, with the schemas `sanguine.golf-input/v1` and `sanguine.golf-report/v1` and the committed input `vectors/shrincs/golf.ndjson`.
- Schema `sanguine.bench/v1` of the benchmark documents, in `bench/schema/`.
- Lock file of the NIST ACVP vectors, tag `v1.1.0.44`, with `tools/vectors` to fetch and verify them.
