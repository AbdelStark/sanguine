//! libcrux: ML-KEM and ML-DSA. The plain cases call the functions that choose an implementation at run time. In the
//! portable build that choice is always the portable code.

/// Defines a module with the operations of one ML-KEM parameter set.
macro_rules! ml_kem {
    ($id:literal, $module:ident, $unpacked_public_key:ident) => {
        mod $module {
            use libcrux_ml_kem::$module::{
                decapsulate, encapsulate, generate_key_pair, validate_private_key, validate_public_key,
            };
            use protocol::{Bench, Case, Outputs};

            pub const CASES: &[Case] = &[
                (concat!("mlkem.", $id, ".keygen"), keygen),
                (concat!("mlkem.", $id, ".encaps"), encaps),
                (concat!("mlkem.", $id, ".encaps.ready"), encaps_ready),
                (concat!("mlkem.", $id, ".decaps"), decaps),
                (concat!("mlkem.", $id, ".decaps.ready"), decaps_ready),
            ];

            // The library has its interface for prepared keys only in the modules of the implementations.
            #[cfg(not(versus_portable))]
            use libcrux_ml_kem::$module::avx2::unpacked;
            #[cfg(versus_portable)]
            use libcrux_ml_kem::$module::portable::unpacked;

            fn keygen(bench: &Bench) {
                let (d, z) = (bench.array::<32>("d"), bench.array::<32>("z"));
                let mut seed = [0; 64];
                seed[..32].copy_from_slice(&d);
                seed[32..].copy_from_slice(&z);
                bench.run(
                    seed,
                    |seed, _| generate_key_pair(*seed),
                    |pair| vec![("ek", pair.pk().to_vec()), ("dk", pair.sk().to_vec())],
                );
            }

            // The documentation asks callers to validate keys that they read. FIPS 203 requires it, and the other
            // libraries do it when they read a key.
            fn encaps(bench: &Bench) {
                bench.run(
                    (bench.array("ek"), bench.array("m")),
                    |(ek, m), _| {
                        let ek = ek.into();
                        assert!(validate_public_key(&ek), "the encapsulation key is not valid");
                        encapsulate(&ek, *m)
                    },
                    |(ct, ss)| ciphertext_and_secret(ct.as_slice(), ss),
                );
            }

            fn encaps_ready(bench: &Bench) {
                let mut ek = unpacked::$unpacked_public_key::default();
                unpacked::unpacked_public_key(&bench.array("ek").into(), &mut ek);
                bench.run(
                    (ek, bench.array("m")),
                    |(ek, m), _| unpacked::encapsulate(ek, *m),
                    |(ct, ss)| ciphertext_and_secret(ct.as_slice(), ss),
                );
            }

            fn decaps(bench: &Bench) {
                bench.run(
                    (bench.array("dk"), bench.array("ct")),
                    |(dk, ct), _| {
                        let (dk, ct) = (dk.into(), ct.into());
                        assert!(validate_private_key(&dk, &ct), "the decapsulation key is not valid");
                        decapsulate(&dk, &ct)
                    },
                    |ss| vec![("ss", ss.to_vec())],
                );
            }

            fn decaps_ready(bench: &Bench) {
                let mut pair = unpacked::init_key_pair();
                unpacked::key_pair_from_private_mut(&bench.array("dk").into(), &mut pair);
                bench.run(
                    (pair, bench.array("ct")),
                    |(pair, ct), _| unpacked::decapsulate(pair, &ct.into()),
                    |ss| vec![("ss", ss.to_vec())],
                );
            }

            fn ciphertext_and_secret(ct: &[u8], ss: &[u8]) -> Outputs {
                vec![("ct", ct.to_vec()), ("ss", ss.to_vec())]
            }
        }
    };
}

ml_kem!("512", mlkem512, MlKem512PublicKeyUnpacked);
ml_kem!("768", mlkem768, MlKem768PublicKeyUnpacked);
ml_kem!("1024", mlkem1024, MlKem1024PublicKeyUnpacked);

/// Defines a module with the operations of one ML-DSA parameter set.
macro_rules! ml_dsa {
    ($id:literal, $module:ident) => {
        mod $module {
            use libcrux_ml_dsa::$module::{generate_key_pair, sign as sign_message, verify as verify_signature};
            use libcrux_ml_dsa::{MLDSASignature, MLDSASigningKey, MLDSAVerificationKey};
            use protocol::{Bench, Case};

            pub const CASES: &[Case] = &[
                (concat!("mldsa.", $id, ".keygen"), keygen),
                (concat!("mldsa.", $id, ".sign"), sign),
                (concat!("mldsa.", $id, ".verify"), verify),
            ];

            fn keygen(bench: &Bench) {
                bench.run(
                    bench.array("xi"),
                    |xi, _| generate_key_pair(*xi),
                    |pair| {
                        vec![
                            ("pk", pair.verification_key.as_slice().to_vec()),
                            ("sk", pair.signing_key.as_slice().to_vec()),
                        ]
                    },
                );
            }

            fn sign(bench: &Bench) {
                bench.run(
                    (bench.array("sk"), bench.messages()),
                    |(sk, messages), i| {
                        sign_message(&MLDSASigningKey::new(*sk), &messages[i], b"", [0; 32]).expect("signing works")
                    },
                    |sig| vec![("sigs", sig.as_slice().to_vec())],
                );
            }

            fn verify(bench: &Bench) {
                bench.run_verify(
                    (bench.array("pk"), bench.array("sig.0"), bench.array::<32>("msg.0")),
                    |(pk, sig, message)| {
                        let (pk, sig) = (MLDSAVerificationKey::new(*pk), MLDSASignature::new(*sig));
                        verify_signature(&pk, message, b"", &sig).is_ok()
                    },
                );
            }
        }
    };
}

ml_dsa!("44", ml_dsa_44);
ml_dsa!("65", ml_dsa_65);
ml_dsa!("87", ml_dsa_87);

fn main() {
    #[cfg(not(versus_portable))]
    assert!(std::arch::is_x86_feature_detected!("avx2"), "the native build needs AVX2");
    protocol::main(&[
        mlkem512::CASES,
        mlkem768::CASES,
        mlkem1024::CASES,
        ml_dsa_44::CASES,
        ml_dsa_65::CASES,
        ml_dsa_87::CASES,
    ]);
}
