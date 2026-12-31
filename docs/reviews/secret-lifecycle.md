# Review of the secret lifecycle and the timing rules

This is the record of one internal review of version 0.1 before its release. It is not an external
audit, and nobody outside the project took part. It covers the rules that the compiler and the gates
do not check on their own: LN-1 to LN-6, WB-1 to WB-4 and CT-1 to CT-5 of
[06 — Security](../spec/06-security.md#secret-lifecycle) and
[RFC-0004](../rfcs/RFC-0004-wholeblood-and-dialysis.md).

| Item | Value |
|---|---|
| Date | 2026-12-31 |
| Code | Commit `cf8e5bc`, and the fixes of the pull request that adds this file |
| Method | Reading of every library file under `pkg/sanguine`, against the patterns P1 to P4 and the function lists of RFC-0004, [RFC-0009](../rfcs/RFC-0009-ml-kem.md#source-level-timing-rules) and [RFC-0010](../rfcs/RFC-0010-ml-dsa.md#source-level-timing-rules) |
| Not reviewed | `assay/harness`, which is test equipment for published vectors; the Lean package; generated code and its timing |

A verdict is about source code. The limits
[L1 to L9](../rfcs/RFC-0004-wholeblood-and-dialysis.md#what-linearity-does-not-guarantee) hold for
every line below. Copies in registers and stack slots are limit L2 and are not findings.

## Findings

| # | Rule | Finding | Severity | State |
|---|---|---|---|---|
| F1 | LN-6, P3 | `keccak_f1600` left the column parities of its last round in a local array. They are a linear function of the state, which can hold a secret. The SHA-2 kernels already wiped their message schedule | Low | Fixed here: the array is wiped before the function returns |
| F2 | LN-6, P3 | The kernel exports of the Wasm module (`sg_ntt` and the points 101 to 104, 201 to 205, 405 to 408 of `sg_trace_point`) copied their operands to local arrays or hash states and did not wipe them. The scheme points wiped theirs | Low | Fixed here |
| F3 | LN-2, text | A comment in `wasm/abi/session.blood` and a sentence of RFC-0018 said more than the code does: `Marrow.KatReplay` keeps a copy of the replay script and does not wipe it. Rule KR-6 of [RFC-0005](../rfcs/RFC-0005-marrow-entropy-service.md) permits that, because a script is test data | Text | Fixed here |
| F4 | LN-1, text | `Session`, `Held` and `HeldKey` of the Wasm interface are linear and own secrets, but the linear set of RFC-0004 did not name them | Text | Fixed here |
| F5 | Claims | `README.md` and three site pages mentioned wiping without the limits. One of them was out of date about the sinks that exist | Text | Fixed here |

No finding is open. No test can see F1 or F2, because the arrays are local to the function.

F1 costs time. The official key generation set of SLH-DSA, which is almost only hashing, took 5.04 s
in place of 4.83 s with `sanguine-harness kat` (median of 11 runs each, Apple M4 Max). The sets of
ML-KEM and ML-DSA showed no difference above the resolution of 1 ms.

## The linear set

| Type | Declared `linear` | Sink | The sink overwrites every cell (LN-2) |
|---|---|---|---|
| `dialysis.WholeBlood` | yes | `scrub` | yes, `volatile_zero` |
| `pulse.SecretKey<P>`, `pulse.SharedSecret` | yes | `retire` | yes, through `scrub` |
| `mlkem.derand.Workspace` | yes | `destroy` | yes, all 13 cells |
| `mldsa.derand.Workspace` | yes | `destroy` | yes, all 21 cells |
| `slhdsa.derand.Workspace` | yes | `destroy` | yes, all 9 vectors and the seeded states |
| `shrincs.Workspace` | yes | `destroy` | yes, all 4 vectors and the seeded state |
| `clot.LeafToken` | yes | `burn`, or one stateful attempt | holds no secret |
| `wasm.abi.Session`, `Held`, `HeldKey` | yes | `retire_session`, `retire_held` | yes, the pending script and every held key |

LN-5: a text search for `@derive` in front of a linear type finds nothing. The fixtures
`secret_derive_copy`, `secret_derive_show` and `secret_derive_eq` were rejected as expected in
[this run of the `negative` job on `main`](https://github.com/AbdelStark/sanguine/actions/runs/52986191145/job/164057219596).

Where a secret is created or adopted:

| Place | Shape | WB-1 | WB-2 | WB-3 | WB-4 |
|---|---|---|---|---|---|
| `marrow.keygen`, secret key | (a) | ok | ok | ok | ok |
| `marrow.draw_keygen_seed` | (b), DP-2 | ok | ok | ok | ok |
| `marrow.keygen_vein`, seed | (b), DP-1 | ok | ok | ok | ok |
| `marrow.keygen_vein`, secret key | (a) | ok | ok | ok | ok |
| `pulse.transfuse`, message | (b), DP-1 | ok | ok | ok | ok |
| `pulse.transfuse` and `pulse.absorb`, shared secret | (a) | ok | ok | ok | ok |
| `pulse.SecretKey.from_bytes` | (a) | ok | ok | ok | ok |
| `pulse.check_shrincs_secret`, recomputed key | (a) | ok | ok | ok | ok |
| `clot.seal` and `clot.stateless`, signing randomness | (b), DP-1 | ok | ok | ok | ok |

The exports of the Wasm module write keys and shared secrets to buffers of the host. Those are the
designated outputs of the interface, and the host has to wipe them (H-5 of
[RFC-0018](../rfcs/RFC-0018-wasm-abi-and-build.md)).

## Functions

`ok` means that the rule applies and holds. `-` means that the rule has nothing to apply to: the
function is no sink, cannot fail, owns no secret storage, or handles no secret. `F1` and `F2` mean
that the rule holds after the fix. CT-2 is the job of `tools/gate/division`, which passes with an
empty allowlist for `mlkem` and `mldsa`.

### dialysis

| Function | LN-2 | LN-3 | LN-4 | LN-6 | CT-1 | CT-3 | CT-4 |
|---|---|---|---|---|---|---|---|
| `ct_eq` (returns early only for unequal lengths, which are public) | - | - | - | - | ok | ok | ok |
| `ct_select_bytes`, `ct_lt_u32`, `ct_mask_u32` | - | - | - | - | ok | ok | ok |
| `WholeBlood.zeroed`, `WholeBlood.from_bytes`, `WholeBlood.len`, `WholeBlood.expose`, `WholeBlood.expose_mut`, `WholeBlood.fill` | - | - | - | ok | - | - | - |
| `drain`, `scrub`, `scrub_bytes`, `scrub_u16`, `scrub_i32`, `scrub_u32`, `scrub_u64` | ok | - | - | ok | - | - | - |

### hash

| Function | LN-2 | LN-3 | LN-4 | LN-6 | CT-1 | CT-3 | CT-4 |
|---|---|---|---|---|---|---|---|
| `keccak_f1600` | - | - | - | F1 | ok | ok | - |
| `sha256_compress`, `sha512_compress` | - | - | - | ok | ok | ok | - |
| `Sha256.new`, `Sha256.update`, `Sha256.compress_buffer`, `Sha256.pad_and_write`, `Sha256.reset`, `Sha256.finish_into`, `Sha256.wipe`, `sha256_into`, and the same of `Sha512` | ok | - | - | ok | ok | ok | - |
| `Sponge.new`, `Sponge.absorb`, `Sponge.squeeze`, `Sponge.wipe` | ok | - | - | ok | ok | ok | - |
| `Shake128.new`, `Shake128.absorb`, `Shake128.squeeze`, `Shake128.wipe`, `shake128`, and the same of `Shake256` | ok | - | - | ok | ok | ok | - |
| `Sha3_256.new`, `Sha3_256.update`, `Sha3_256.finish_into`, `Sha3_256.wipe`, `sha3_256_into`, and the same of `Sha3_512` | ok | - | - | ok | ok | ok | - |
| `HmacSha256.new`, `HmacSha256.update`, `HmacSha256.finish_into`, `HmacSha256.wipe`, `hmac_sha256`, and the same of `HmacSha512` (the only branch on the key is on its length) | ok | - | - | ok | ok | ok | - |
| `counter`, `mgf1_sha256`, `mgf1_sha512` | ok | - | - | ok | ok | ok | - |
| `Sha256.finish`, `Sha256.fork`, `Sha256.compressions`, `sha256`, `Sha3_256.finish`, `sha3_256`, `HmacSha256.compressions`, and the same of `Sha512`, `Sha3_512` and `HmacSha512`: public data only (HS-4). No engine uses a value form on a secret. `fork` copies the state after a block of public bytes | - | - | - | - | - | - | - |

### ntt

| Function | LN-2 | LN-3 | LN-4 | LN-6 | CT-1 | CT-3 | CT-4 |
|---|---|---|---|---|---|---|---|
| `reduce_3329`, `quotient_3329`, `mul_3329`, `add_3329`, `sub_3329` | - | - | - | - | ok | ok | ok |
| `add_assign_3329`, `sub_assign_3329`, `forward_3329`, `inverse_3329`, `multiply_ntts_3329` | - | - | - | ok | ok | ok | ok |
| `csub_8380417`, `reduce_8380417`, `residue_8380417`, `center_8380417`, `mul_8380417`, `add_8380417`, `sub_8380417` | - | - | - | - | ok | ok | ok |
| `add_assign_8380417`, `sub_assign_8380417`, `forward_8380417`, `inverse_8380417`, `multiply_ntt_8380417` | - | - | - | ok | ok | ok | ok |
| `Poly3329.zero`, `Poly8380417.zero`: used by tests and the harness only | - | - | - | - | - | - | - |
| `is_canonical_3329`, `is_canonical_8380417`: they stop at the first value outside the domain. No engine calls them. The Wasm kernel exports do, on operands of the host | - | - | - | - | - | - | - |

### mlkem

| Function | LN-2 | LN-3 | LN-4 | LN-6 | CT-1 | CT-3 | CT-4 |
|---|---|---|---|---|---|---|---|
| `keygen`, `keygen_core`, `kpke_keygen`, `kpke_keygen_core` | ok | ok | ok | ok | ok | ok | - |
| `encaps`, `encaps_core`, `kpke_encrypt`, `kpke_encrypt_core` | ok | ok | ok | ok | ok | ok | - |
| `decaps`, `decaps_core` | ok | ok | ok | ok | ok | ok | ok |
| `kpke_decrypt` | ok | ok | - | ok | ok | ok | - |
| `decaps_body` (`ct_eq`, then `ct_select_bytes`; the bit is not returned, stored or branched on) | - | - | - | ok | ok | ok | ok |
| `expand_seed`, `keygen_body`, `encrypt_body`, `decrypt_body`, `encaps_body`, `sample_noise`, `inner_product` | - | - | - | ok | ok | ok | - |
| `encode_poly`, `decode_poly`, `compress_poly`, `decompress_poly`, `sample_cbd` | - | - | - | ok | ok | ok | ok |
| `new_workspace`, `drain`, `destroy` | ok | - | - | ok | - | - | - |
| `is_width`, `embedded_hash_matches`, `first_unreduced_coefficient`, `sample_ntt`, `sample_ntt_core`, `expand_matrix_core`: public data only | - | - | - | - | - | - | - |

### mldsa

| Function | LN-2 | LN-3 | LN-4 | LN-6 | CT-1 | CT-3 | CT-4 |
|---|---|---|---|---|---|---|---|
| `keygen`, `keygen_core` | ok | ok | ok | ok | ok | ok | - |
| `sign`, `sign_core` | ok | ok | ok | ok | CT-5 | ok | - |
| `sign_body`, `attempt` (the loop and the two aggregate checks of the standard are the only branches) | - | - | ok | ok | CT-5 | ok | ok |
| `verify`, `verify_core`, `verify_body` (public operands; the workspace is wiped all the same) | ok | ok | - | ok | - | - | - |
| `keygen_body`, `forward_vector`, `matrix_row`, `hash_parts`, `challenge_product` | - | - | - | ok | ok | ok | - |
| `norm_mask`, `decompose_one`, `high_bits`, `low_bits`, `power2round`, `decompose`, `make_hint` | - | - | - | ok | ok | ok | ok |
| `pack`, `unpack`, `simple_bit_pack`, `bit_pack`, `simple_bit_unpack`, `bit_unpack`, `sk_encode`, `sk_decode`, `w1_encode`, `copy`, `pack_vector`, `unpack_vector` | - | - | - | ok | ok | ok | - |
| `expand_s`, `expand_s_core`, `rej_bounded_poly`, `coeff_from_half_byte` | ok | ok | ok | ok | CT-5 | ok | - |
| `sample_in_ball`, `sample_in_ball_core` | ok | ok | ok | ok | CT-5 | CT-5 | - |
| `expand_mask` | ok | - | - | ok | ok | ok | - |
| `new_workspace`, `wipe`, `destroy` | ok | - | - | ok | - | - | - |
| `bitlen`, `rounding`, `w1_bound`, `standard_limits`, `coeff_from_three_bytes`, `rej_ntt_poly`, `expand_a`, `expand_a_core`, `pk_encode`, `pk_decode`, `sig_encode`, `sig_decode`, `hint_bit_pack`, `hint_bit_unpack`, `read_hint`, `use_hint`: public data only. `sig_encode` runs once, on an accepted signature | - | - | - | - | - | - | - |

CT-5 is stated in the comment of `sign`, at the head of `sample.blood`, in RFC-0010 under
"Source-level timing rules" and in [06 — Security](../spec/06-security.md#side-channels). FIPS 204
prescribes the three cases: the number of signing iterations, the rejection of bytes derived from
`rho'`, and the memory accesses of `SampleInBall`.

### slhdsa

Secret bytes are only ever the input of a hash. Every loop count, branch and index depends on the
parameters, on lengths or on values that the signature shows.

| Function | LN-2 | LN-3 | LN-4 | LN-6 | CT-1 | CT-3 | CT-4 |
|---|---|---|---|---|---|---|---|
| `keygen`, `sign`, `chain`, `wots_pkgen`, `xmss_node`, `fors_node` (none can fail) | ok | ok | - | ok | ok | ok | - |
| `keygen_body`, `sign_body`, `xmss_node_core`, `xmss_sign`, `ht_sign`, `fors_node_core`, `fors_sk_gen`, `fors_sign`, `wots_pkgen_core`, `wots_sign`, `secret_chain`, `chain_core`, `compress_chains`, `merge`, `copy` | - | - | - | ok | ok | ok | - |
| `hash_f`, `prf`, `hash_h`, `hash_t`, `tweaked`, `prf_msg` | ok | - | - | ok | ok | ok | - |
| `new_workspace`, `wipe`, `destroy` | ok | - | - | ok | - | - | - |
| `verify`, `verify_body`, `wots_pk_from_sig`, `wots_pk_from_sig_core`, `xmss_pk_from_sig`, `xmss_root`, `ht_verify`, `ht_verify_core`, `fors_pk_from_sig`, `fors_key`, `climb`, `h_msg` (public operands; the workspace is wiped all the same) | ok | ok | - | ok | - | - | - |
| `seeded`, `to_int`, `to_byte`, `base_2b`, `wots_digits`, `position`, `fors_position`, `with_type`, `fors_sig_len`, `fors_digest_len`, `xmss_sig_len`, `layer_address`, `key_address`, `tree_address`, `node_address`, and the functions of `Adrs` with `word` and `put_word`: public data only | - | - | - | - | - | - | - |

### shrincs

| Function | LN-2 | LN-3 | LN-4 | LN-6 | CT-1 | CT-3 | CT-4 |
|---|---|---|---|---|---|---|---|
| `keygen`, `keygen_core`, `sign_stateless`, `sign_stateless_core`, `fxmss_node` (none can fail after it owns a secret) | ok | ok | - | ok | ok | ok | - |
| `sign_leaf` | ok | ok | ok | ok | ok | ok | - |
| `sign_leaf_body`, `fxmss_sign`, `wotsc_sign` (the one failure, an exhausted counter search, comes before the first write) | - | - | ok | ok | ok | ok | - |
| `keygen_body`, `fxmss_node_core`, `wotsc_pk_gen`, `secret_chain`, `wotsc_chain` | - | - | - | ok | ok | ok | - |
| `t_sf`, `f`, `h`, `prf`, `tweaked`, `prf_msg_sf` | ok | - | - | ok | ok | ok | - |
| `new_workspace`, `wipe`, `destroy` | ok | - | - | ok | - | - | - |
| `verify`, `verify_core`, `verify_body`, `fxmss_pk_from_sig`, `fxmss_pk_from_sig_core`, `wotsc_pk_from_sig`, `wotsc_pk_from_sig_core`, `wotsc_map_digest`, `wotsc_grind`, `map_digest`, `grind`, `h_grind`, `h_msg_sf` (public operands; a workspace is wiped all the same) | ok | ok | - | ok | - | - | - |
| `seeded`, `node_address`, `chain_address`, `prf_address`, `leaf_bytes`, `bind_root`, `fxmss_sig_len`, `wotsc_sig_len`, `chain_end`, `is_node`, `is_leaf`, `parent`, `merges`, `leaf_count`, `leaf_select`, `signature_len`, `index_len`: public data only | - | - | - | - | - | - | - |

### pulse, clot and marrow

| Function | LN-2 | LN-3 | LN-4 | LN-6 | CT-1 | CT-3 | CT-4 |
|---|---|---|---|---|---|---|---|
| `pulse.transfuse`, `pulse.absorb` | ok | ok | ok | ok | ok | ok | - |
| `SecretKey.from_bytes` (refused bytes are never copied), `SecretKey.expose`, `SharedSecret.expose` | - | ok | - | ok | ok | ok | - |
| `SecretKey.retire`, `SharedSecret.retire` | ok | - | - | ok | - | - | - |
| `check_secret`, `check_mlkem_secret` (compares two public hashes) | - | - | - | ok | ok | ok | - |
| `check_shrincs_secret` (the comparison reads the two public roots) | ok | ok | - | ok | ok | ok | - |
| `derive`, `derive_mlkem`, `derive_mldsa`, `derive_slhdsa` | - | - | ok | ok | ok | ok | - |
| `clot.seal`, `clot.seal_deterministic`, `clot.seal_with` | ok | ok | ok | ok | CT-5 for ML-DSA | ok | - |
| `clot.seal_vein`, `route`, `stateful`, `stateless`, `sign_stateful` | ok | ok | ok | ok | ok | ok | - |
| `marrow.keygen`, `marrow.keygen_vein`, `draw_keygen_seed`, `fill_keygen_seed`, `mint` | ok | ok | ok | ok | ok | ok | - |
| `Marrow.Live`, `draw` (wipes the copy that the platform returned) | ok | ok | ok | ok | ok | ok | - |
| `Marrow.KatReplay`, `draw` (the script is exempt, KR-6) | - | - | ok | ok | - | - | - |
| Public data only: `PublicKey.*`, `Ciphertext.*`, `Signature.*`, `Context.*`, `Structure.*`, `ProfileId.from_code`, `Rejection.class`, `clot.verify`, `bind_message`, `burn`, `key_id`, `structure_bytes`, `check_public`, `check_mlkem_public`, `id`, `sizes`, `kem`, `kem_sizes`, `signature_sizes`, `entry`, `select`, `sizes_of`; the counter stores with `enroll`, `reserve`, `lose`, `mark_uncertain`, `exhaust`, `fail_next_write`, `seek`, `peek`, `record_at`, `find`, `store`; the replay control with `feed`, `remaining`, `log`; the rejection layers with `reject`, `drain`, `count` | - | - | - | - | - | - | - |

### wasm

| Function | LN-2 | LN-3 | LN-4 | LN-6 | CT-1 | CT-3 | CT-4 |
|---|---|---|---|---|---|---|---|
| `keygen`, `keygen_as`, `transfuse`, `transfuse_as`, `transfuse_drawing`, `absorb`, `absorb_as`, `seal`, `seal_as`, `seal_drawing`, `seal_deterministic`, `seal_deterministic_as` | ok | ok | ok | ok | ok | ok | - |
| `keygen_vein`, `keygen_vein_drawing`, `hold`, `seal_vein`, `seal_vein_as`, `seal_vein_drawing` | ok | ok | ok | ok | ok | ok | - |
| `retire_held`, `new_session`, `retire_session`, `drop_segments`, `marrow_mode`, `marrow_feed`, `feed_script`, `keep_draws` | ok | - | - | ok | - | - | - |
| `session_new`, `session_free`, `put_back`, `with_session` (a session that cannot be stored is retired) | ok | ok | - | ok | - | - | - |
| `HostMarrow` with `entropy` and `draw`, `check_entropy` | - | - | ok | ok | ok | ok | - |
| `scheme_point`, `run_sampler`, `run_mldsa` | ok | ok | ok | ok | ok | ok | - |
| `run_mlkem`, `run_slhdsa`, `run_shrincs`, `write_polynomials`, `read_3329`, `read_8380417` | - | - | - | ok | - | - | - |
| `is_polynomial`, `run_transform`, `ntt`, `transform_point`, `sha256_point`, `sha512_point`, `keccak_point`, `squeeze_point` | - | - | - | F2 | - | - | - |
| `hash`, `trace_point`, `finish_record`, `write_output`, `clear_output` | - | - | ok | ok | ok | ok | - |
| Public data only: `abi_version`, `profile_sizes`, `verify`, `verify_as`, `rejected_status`, `misuse`, `clears_outputs`, `scalar_output`, `marrow_log`, `marrow_of`, `drew_nothing`, `assay_mode`, `assay_drain`, `assay_of`, `keep_rejections`, `vein_fault`, `vein_peek`, `held_at`, `arm`, `take`, `replay`, `hash_of`, `transform_of`, `Transform.bytes`, `next_field`, `next_integer`, `engine_of`, `mlkem_engine`, `slhdsa_params`, `toy`, `shape_of`, `split_members`, `Members.get`, `Members.number`, `is_address`, `allows`, `is_tree_node`, `leaf_point`, and the functions of `records.blood` and `selectors.blood` | - | - | - | - | - | - | - |

The parameter records (`params.blood` of each engine, `adrs.blood`) and the tables hold public values
only.
