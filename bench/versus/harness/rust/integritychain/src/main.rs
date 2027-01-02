//! The fips203, fips204 and fips205 crates of integritychain.

/// Defines a module with the operations of one ML-KEM parameter set.
macro_rules! ml_kem {
    ($id:literal, $module:ident) => {
        mod $module {
            use fips203::traits::{Decaps, Encaps, KeyGen, SerDes};
            use fips203::$module::{CipherText, DecapsKey, EncapsKey, KG};
            use protocol::{Bench, Case};

            pub const CASES: &[Case] = &[
                (concat!("mlkem.", $id, ".keygen"), keygen),
                (concat!("mlkem.", $id, ".encaps"), encaps),
                (concat!("mlkem.", $id, ".encaps.ready"), encaps_ready),
                (concat!("mlkem.", $id, ".decaps"), decaps),
                (concat!("mlkem.", $id, ".decaps.ready"), decaps_ready),
            ];

            type Ct = <CipherText as SerDes>::ByteArray;

            fn encapsulate(ek: &EncapsKey, m: &[u8; 32]) -> (Ct, [u8; 32]) {
                let (ss, ct) = ek.encaps_from_seed(m);
                (ct.into_bytes(), ss.into_bytes())
            }

            fn decapsulate(dk: &DecapsKey, ct: &Ct) -> [u8; 32] {
                let ct = CipherText::try_from_bytes(*ct).expect("the ciphertext is valid");
                dk.try_decaps(&ct).expect("decapsulation works").into_bytes()
            }

            fn keygen(bench: &Bench) {
                bench.run(
                    (bench.array("d"), bench.array("z")),
                    |(d, z), _| {
                        let (ek, dk) = KG::keygen_from_seed(*d, *z);
                        (ek.into_bytes(), dk.into_bytes())
                    },
                    |(ek, dk)| vec![("ek", ek.to_vec()), ("dk", dk.to_vec())],
                );
            }

            fn encaps(bench: &Bench) {
                bench.run(
                    (bench.array("ek"), bench.array("m")),
                    |(ek, m), _| encapsulate(&EncapsKey::try_from_bytes(*ek).expect("the key is valid"), m),
                    |(ct, ss)| vec![("ct", ct.to_vec()), ("ss", ss.to_vec())],
                );
            }

            fn encaps_ready(bench: &Bench) {
                let ek = EncapsKey::try_from_bytes(bench.array("ek")).expect("the key is valid");
                bench.run(
                    (ek, bench.array("m")),
                    |(ek, m), _| encapsulate(ek, m),
                    |(ct, ss)| vec![("ct", ct.to_vec()), ("ss", ss.to_vec())],
                );
            }

            fn decaps(bench: &Bench) {
                bench.run(
                    (bench.array("dk"), bench.array("ct")),
                    |(dk, ct), _| decapsulate(&DecapsKey::try_from_bytes(*dk).expect("the key is valid"), ct),
                    |ss| vec![("ss", ss.to_vec())],
                );
            }

            fn decaps_ready(bench: &Bench) {
                let dk = DecapsKey::try_from_bytes(bench.array("dk")).expect("the key is valid");
                bench.run((dk, bench.array("ct")), |(dk, ct), _| decapsulate(dk, ct), |ss| vec![("ss", ss.to_vec())]);
            }
        }
    };
}

ml_kem!("512", ml_kem_512);
ml_kem!("768", ml_kem_768);
ml_kem!("1024", ml_kem_1024);

/// Defines a module with the operations of one ML-DSA parameter set.
macro_rules! ml_dsa {
    ($id:literal, $module:ident) => {
        mod $module {
            use fips204::traits::{KeyGen, SerDes, Signer, Verifier};
            use fips204::$module::{KG, PrivateKey, PublicKey};
            use protocol::{Bench, Case};

            pub const CASES: &[Case] = &[
                (concat!("mldsa.", $id, ".keygen"), keygen),
                (concat!("mldsa.", $id, ".sign"), sign),
                (concat!("mldsa.", $id, ".sign.ready"), sign_ready),
                (concat!("mldsa.", $id, ".verify"), verify),
                (concat!("mldsa.", $id, ".verify.ready"), verify_ready),
            ];

            fn sign_message(sk: &PrivateKey, message: &[u8]) -> <PrivateKey as Signer>::Signature {
                sk.try_sign_with_seed(&[0; 32], message, b"").expect("signing works")
            }

            fn keygen(bench: &Bench) {
                bench.run(
                    bench.array("xi"),
                    |xi, _| {
                        let (pk, sk) = KG::keygen_from_seed(xi);
                        (pk.into_bytes(), sk.into_bytes())
                    },
                    |(pk, sk)| vec![("pk", pk.to_vec()), ("sk", sk.to_vec())],
                );
            }

            fn sign(bench: &Bench) {
                bench.run(
                    (bench.array("sk"), bench.messages()),
                    |(sk, messages), i| {
                        sign_message(&PrivateKey::try_from_bytes(*sk).expect("the key is valid"), &messages[i])
                    },
                    |sig| vec![("sigs", sig.to_vec())],
                );
            }

            fn sign_ready(bench: &Bench) {
                let sk = PrivateKey::try_from_bytes(bench.array("sk")).expect("the key is valid");
                bench.run(
                    (sk, bench.messages()),
                    |(sk, messages), i| sign_message(sk, &messages[i]),
                    |sig| vec![("sigs", sig.to_vec())],
                );
            }

            fn verify(bench: &Bench) {
                bench.run_verify(
                    (bench.array("pk"), bench.array("sig.0"), bench.bytes("msg.0")),
                    |(pk, sig, message)| {
                        PublicKey::try_from_bytes(*pk).expect("the key is valid").verify(message, sig, b"")
                    },
                );
            }

            fn verify_ready(bench: &Bench) {
                let pk = PublicKey::try_from_bytes(bench.array("pk")).expect("the key is valid");
                bench.run_verify((pk, bench.array("sig.0"), bench.bytes("msg.0")), |(pk, sig, message)| {
                    pk.verify(message, sig, b"")
                });
            }
        }
    };
}

ml_dsa!("44", ml_dsa_44);
ml_dsa!("65", ml_dsa_65);
ml_dsa!("87", ml_dsa_87);

/// Defines a module with the operations of one SLH-DSA parameter set.
macro_rules! slh_dsa {
    ($id:literal, $module:ident) => {
        mod $module {
            use fips205::traits::{KeyGen, SerDes, Signer, Verifier};
            use fips205::$module::{KG, N, PrivateKey, PublicKey};
            use protocol::{Bench, Case};

            pub const CASES: &[Case] = &[
                (concat!("slhdsa.", $id, ".keygen"), keygen),
                (concat!("slhdsa.", $id, ".sign"), sign),
                (concat!("slhdsa.", $id, ".verify"), verify),
            ];

            fn keygen(bench: &Bench) {
                bench.run(
                    (bench.array::<N>("skseed"), bench.array::<N>("skprf"), bench.array::<N>("pkseed")),
                    |(skseed, skprf, pkseed), _| {
                        let (pk, sk) = KG::keygen_from_seed(skseed, skprf, pkseed);
                        (pk.into_bytes(), sk.into_bytes())
                    },
                    |(pk, sk)| vec![("pk", pk.to_vec()), ("sk", sk.to_vec())],
                );
            }

            fn sign(bench: &Bench) {
                bench.run(
                    (bench.array("sk"), bench.bytes("msg.0")),
                    |(sk, message), _| {
                        let sk = PrivateKey::try_from_bytes(*sk).expect("the key is valid");
                        let hedged = false; // the deterministic variant, which draws no randomness
                        sk.try_sign(message, b"", hedged).expect("signing works")
                    },
                    |sig| vec![("sig", sig.to_vec())],
                );
            }

            fn verify(bench: &Bench) {
                bench.run_verify(
                    (bench.array("pk"), bench.array("sig.0"), bench.bytes("msg.0")),
                    |(pk, sig, message)| {
                        PublicKey::try_from_bytes(*pk).expect("the key is valid").verify(message, sig, b"")
                    },
                );
            }
        }
    };
}

slh_dsa!("sha2-128s", slh_dsa_sha2_128s);
slh_dsa!("sha2-128f", slh_dsa_sha2_128f);
slh_dsa!("sha2-192s", slh_dsa_sha2_192s);
slh_dsa!("sha2-192f", slh_dsa_sha2_192f);
slh_dsa!("sha2-256s", slh_dsa_sha2_256s);
slh_dsa!("sha2-256f", slh_dsa_sha2_256f);
slh_dsa!("shake-128s", slh_dsa_shake_128s);
slh_dsa!("shake-128f", slh_dsa_shake_128f);
slh_dsa!("shake-192s", slh_dsa_shake_192s);
slh_dsa!("shake-192f", slh_dsa_shake_192f);
slh_dsa!("shake-256s", slh_dsa_shake_256s);
slh_dsa!("shake-256f", slh_dsa_shake_256f);

fn main() {
    protocol::main(&[
        ml_kem_512::CASES,
        ml_kem_768::CASES,
        ml_kem_1024::CASES,
        ml_dsa_44::CASES,
        ml_dsa_65::CASES,
        ml_dsa_87::CASES,
        slh_dsa_sha2_128s::CASES,
        slh_dsa_sha2_128f::CASES,
        slh_dsa_sha2_192s::CASES,
        slh_dsa_sha2_192f::CASES,
        slh_dsa_sha2_256s::CASES,
        slh_dsa_sha2_256f::CASES,
        slh_dsa_shake_128s::CASES,
        slh_dsa_shake_128f::CASES,
        slh_dsa_shake_192s::CASES,
        slh_dsa_shake_192f::CASES,
        slh_dsa_shake_256s::CASES,
        slh_dsa_shake_256f::CASES,
    ]);
}
