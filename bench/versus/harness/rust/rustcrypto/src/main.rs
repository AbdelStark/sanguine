//! RustCrypto: ML-KEM, ML-DSA, SLH-DSA and the hash functions.

/// Defines a module with the operations of one ML-KEM parameter set.
///
/// ml-kem has no switch for its portable code on x86-64. It uses AVX2 intrinsics whenever the CPU has them, so the
/// portable build has no ML-KEM cases.
#[cfg(not(versus_portable))]
macro_rules! ml_kem {
    ($id:literal, $module:ident) => {
        mod $module {
            // The library prefers seeds as private keys. This is its interface for the expanded key of FIPS 203.
            #[allow(deprecated)]
            use ml_kem::ExpandedKeyEncoding;
            use ml_kem::array::Array;
            use ml_kem::$module::{Ciphertext, DecapsulationKey, EncapsulationKey};
            use ml_kem::{Decapsulate, KeyExport, SharedKey};
            use protocol::{Bench, Case, Outputs};

            pub const CASES: &[Case] = &[
                (concat!("mlkem.", $id, ".keygen"), keygen),
                (concat!("mlkem.", $id, ".encaps"), encaps),
                (concat!("mlkem.", $id, ".encaps.ready"), encaps_ready),
                (concat!("mlkem.", $id, ".decaps"), decaps),
                (concat!("mlkem.", $id, ".decaps.ready"), decaps_ready),
            ];

            fn read_ek(ek: &[u8]) -> EncapsulationKey {
                EncapsulationKey::new(ek.try_into().expect("the length is right")).expect("the key is valid")
            }

            #[allow(deprecated)]
            fn read_dk(dk: &[u8]) -> DecapsulationKey {
                let dk = dk.try_into().expect("the length is right");
                DecapsulationKey::from_expanded_bytes(dk).expect("the key is valid")
            }

            fn read_ct(ct: &[u8]) -> &Ciphertext {
                ct.try_into().expect("the length is right")
            }

            fn keygen(bench: &Bench) {
                let seed: [u8; 64] = [bench.array::<32>("d"), bench.array::<32>("z")].concat().try_into().unwrap();
                #[allow(deprecated)]
                bench.run(
                    Array::from(seed),
                    |seed, _| {
                        let dk = DecapsulationKey::from_seed(*seed);
                        (dk.encapsulation_key().to_bytes(), dk.to_expanded_bytes())
                    },
                    |(ek, dk)| vec![("ek", ek.to_vec()), ("dk", dk.to_vec())],
                );
            }

            fn encaps(bench: &Bench) {
                bench.run(
                    (bench.bytes("ek"), Array::from(bench.array::<32>("m"))),
                    |(ek, m), _| read_ek(ek).encapsulate_deterministic(m),
                    ciphertext_and_secret,
                );
            }

            fn encaps_ready(bench: &Bench) {
                bench.run(
                    (read_ek(&bench.bytes("ek")), Array::from(bench.array::<32>("m"))),
                    |(ek, m), _| ek.encapsulate_deterministic(m),
                    ciphertext_and_secret,
                );
            }

            fn decaps(bench: &Bench) {
                bench.run(
                    (bench.bytes("dk"), bench.bytes("ct")),
                    |(dk, ct), _| read_dk(dk).decapsulate(read_ct(ct)),
                    |ss| vec![("ss", ss.to_vec())],
                );
            }

            fn decaps_ready(bench: &Bench) {
                bench.run(
                    (read_dk(&bench.bytes("dk")), bench.bytes("ct")),
                    |(dk, ct), _| dk.decapsulate(read_ct(ct)),
                    |ss| vec![("ss", ss.to_vec())],
                );
            }

            fn ciphertext_and_secret((ct, ss): &(Ciphertext, SharedKey)) -> Outputs {
                vec![("ct", ct.to_vec()), ("ss", ss.to_vec())]
            }
        }
    };
}

#[cfg(not(versus_portable))]
ml_kem!("512", ml_kem_512);
#[cfg(not(versus_portable))]
ml_kem!("768", ml_kem_768);
#[cfg(not(versus_portable))]
ml_kem!("1024", ml_kem_1024);

/// Defines a module with the operations of one ML-DSA parameter set.
macro_rules! ml_dsa {
    ($id:literal, $module:ident, $set:ident) => {
        mod $module {
            use ml_dsa::signature::Keypair;
            use ml_dsa::{EncodedSignature, ExpandedSigningKey, Signature, SigningKey, VerifyingKey, $set};
            use protocol::{Bench, Case};

            pub const CASES: &[Case] = &[
                (concat!("mldsa.", $id, ".keygen"), keygen),
                (concat!("mldsa.", $id, ".sign"), sign),
                (concat!("mldsa.", $id, ".sign.ready"), sign_ready),
                (concat!("mldsa.", $id, ".verify"), verify),
                (concat!("mldsa.", $id, ".verify.ready"), verify_ready),
            ];

            // The library prefers seeds as private keys. This is its interface for the expanded key of FIPS 204.
            #[allow(deprecated)]
            fn read_sk(sk: &[u8]) -> ExpandedSigningKey<$set> {
                ExpandedSigningKey::from_expanded(sk.try_into().expect("the length is right"))
            }

            fn read_pk(pk: &[u8]) -> VerifyingKey<$set> {
                VerifyingKey::decode(pk.try_into().expect("the length is right"))
            }

            fn sign_message(sk: &ExpandedSigningKey<$set>, message: &[u8]) -> EncodedSignature<$set> {
                sk.sign_deterministic(message, b"").expect("signing works").encode()
            }

            fn verify_signature(pk: &VerifyingKey<$set>, message: &[u8], sig: &[u8]) -> bool {
                let sig =
                    Signature::decode(sig.try_into().expect("the length is right")).expect("the encoding is valid");
                pk.verify_with_context(message, b"", &sig)
            }

            fn keygen(bench: &Bench) {
                #[allow(deprecated)]
                bench.run(
                    bench.array::<32>("xi").into(),
                    |xi, _| {
                        let key = SigningKey::<$set>::from_seed(xi);
                        (key.verifying_key().encode(), key.expanded_key().to_expanded())
                    },
                    |(pk, sk)| vec![("pk", pk.to_vec()), ("sk", sk.to_vec())],
                );
            }

            fn sign(bench: &Bench) {
                bench.run(
                    (bench.bytes("sk"), bench.messages()),
                    |(sk, messages), i| sign_message(&read_sk(sk), &messages[i]),
                    |sig| vec![("sigs", sig.to_vec())],
                );
            }

            fn sign_ready(bench: &Bench) {
                bench.run(
                    (read_sk(&bench.bytes("sk")), bench.messages()),
                    |(sk, messages), i| sign_message(sk, &messages[i]),
                    |sig| vec![("sigs", sig.to_vec())],
                );
            }

            fn verify(bench: &Bench) {
                bench.run_verify(
                    (bench.bytes("pk"), bench.bytes("sig.0"), bench.bytes("msg.0")),
                    |(pk, sig, message)| verify_signature(&read_pk(pk), message, sig),
                );
            }

            fn verify_ready(bench: &Bench) {
                bench.run_verify(
                    (read_pk(&bench.bytes("pk")), bench.bytes("sig.0"), bench.bytes("msg.0")),
                    |(pk, sig, message)| verify_signature(pk, message, sig),
                );
            }
        }
    };
}

ml_dsa!("44", ml_dsa_44, MlDsa44);
ml_dsa!("65", ml_dsa_65, MlDsa65);
ml_dsa!("87", ml_dsa_87, MlDsa87);

mod slh_dsa_sets {
    use protocol::{Bench, Case};
    use slh_dsa::{ParameterSet, Signature, SigningKey, VerifyingKey};

    fn keygen<P: ParameterSet>(bench: &Bench) {
        bench.run(
            (bench.bytes("skseed"), bench.bytes("skprf"), bench.bytes("pkseed")),
            |(skseed, skprf, pkseed), _| {
                let key = SigningKey::<P>::slh_keygen_internal(skseed, skprf, pkseed);
                let pk: &VerifyingKey<P> = key.as_ref();
                (pk.to_bytes(), key.to_bytes())
            },
            |(pk, sk)| vec![("pk", pk.to_vec()), ("sk", sk.to_vec())],
        );
    }

    fn sign<P: ParameterSet>(bench: &Bench) {
        bench.run(
            (bench.bytes("sk"), bench.bytes("msg.0")),
            |(sk, message), _| {
                let key = SigningKey::<P>::try_from(sk.as_slice()).expect("the key is valid");
                key.try_sign_with_context(message, b"", None).expect("signing works").to_bytes()
            },
            |sig| vec![("sig", sig.to_vec())],
        );
    }

    fn verify<P: ParameterSet>(bench: &Bench) {
        bench.run_verify((bench.bytes("pk"), bench.bytes("sig.0"), bench.bytes("msg.0")), |(pk, sig, message)| {
            let pk = VerifyingKey::<P>::try_from(pk.as_slice()).expect("the key is valid");
            let sig = Signature::<P>::try_from(sig.as_slice()).expect("the encoding is valid");
            pk.try_verify_with_context(message, b"", &sig).is_ok()
        });
    }

    macro_rules! cases {
        ($($id:literal: $set:ident,)*) => {
            pub const CASES: &[Case] = &[$(
                (concat!("slhdsa.", $id, ".keygen"), keygen::<slh_dsa::$set>),
                (concat!("slhdsa.", $id, ".sign"), sign::<slh_dsa::$set>),
                (concat!("slhdsa.", $id, ".verify"), verify::<slh_dsa::$set>),
            )*];
        };
    }

    cases! {
        "sha2-128s": Sha2_128s,
        "sha2-128f": Sha2_128f,
        "sha2-192s": Sha2_192s,
        "sha2-192f": Sha2_192f,
        "sha2-256s": Sha2_256s,
        "sha2-256f": Sha2_256f,
        "shake-128s": Shake128s,
        "shake-128f": Shake128f,
        "shake-192s": Shake192s,
        "shake-192f": Shake192f,
        "shake-256s": Shake256s,
        "shake-256f": Shake256f,
    }
}

mod hashes {
    use protocol::{Bench, Case};
    use sha2::{Digest, Sha256, Sha512};
    use sha3::{Sha3_256, Sha3_512};
    use shake::{ExtendableOutput, Shake128, Shake256};

    pub const CASES: &[Case] = &[
        ("hash.sha256.32", digest::<Sha256>),
        ("hash.sha256.16384", digest::<Sha256>),
        ("hash.sha512.32", digest::<Sha512>),
        ("hash.sha512.16384", digest::<Sha512>),
        ("hash.sha3-256.32", digest::<Sha3_256>),
        ("hash.sha3-256.16384", digest::<Sha3_256>),
        ("hash.sha3-512.32", digest::<Sha3_512>),
        ("hash.sha3-512.16384", digest::<Sha3_512>),
        ("hash.shake128.32", xof::<Shake128, 32>),
        ("hash.shake128.16384", xof::<Shake128, 32>),
        ("hash.shake256.32", xof::<Shake256, 64>),
        ("hash.shake256.16384", xof::<Shake256, 64>),
    ];

    fn digest<H: Digest>(bench: &Bench) {
        bench.run(bench.hash_input(), |data, _| H::digest(data), |out| vec![("out", out.to_vec())]);
    }

    fn xof<H: ExtendableOutput + Default, const N: usize>(bench: &Bench) {
        bench.run(
            bench.hash_input(),
            |data, _| {
                let mut out = [0; N];
                H::digest_xof(data, &mut out);
                out
            },
            |out| vec![("out", out.to_vec())],
        );
    }
}

fn main() {
    protocol::main(&[
        #[cfg(not(versus_portable))]
        ml_kem_512::CASES,
        #[cfg(not(versus_portable))]
        ml_kem_768::CASES,
        #[cfg(not(versus_portable))]
        ml_kem_1024::CASES,
        ml_dsa_44::CASES,
        ml_dsa_65::CASES,
        ml_dsa_87::CASES,
        slh_dsa_sets::CASES,
        hashes::CASES,
    ]);
}
