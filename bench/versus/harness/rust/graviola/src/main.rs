//! Graviola: ML-KEM-768 and the hash functions.

use protocol::Case;

/// The public functions of the library draw their own randomness. The functions that end in `_internal` take it as an
/// argument. They are public, but hidden in the documentation.
mod mlkem768 {
    use super::Case;
    use graviola::key_agreement::mlkem768::{Ciphertext, DecapKey, EncapKey, Message, SharedSecret};
    use protocol::{Bench, Outputs};

    pub const CASES: &[Case] = &[
        ("mlkem.768.keygen", keygen),
        ("mlkem.768.encaps", encaps),
        ("mlkem.768.encaps.ready", encaps_ready),
        ("mlkem.768.decaps", decaps),
    ];

    fn seed(bench: &Bench) -> [u8; 64] {
        [bench.array::<32>("d"), bench.array::<32>("z")].concat().try_into().expect("two times 32 bytes")
    }

    fn keygen(bench: &Bench) {
        bench.run(
            seed(bench),
            |seed, _| {
                let dk = DecapKey::keygen_internal(seed);
                (dk.encapsulation_key().as_bytes(), dk.as_bytes())
            },
            |(ek, dk)| vec![("ek", ek.to_vec()), ("dk", dk.to_vec())],
        );
    }

    fn encaps(bench: &Bench) {
        bench.run(
            (bench.array("ek"), bench.array("m")),
            |(ek, m), _| EncapKey::from_bytes(ek).expect("the key is valid").encaps_internal(Message(*m)),
            secret_and_ciphertext,
        );
    }

    // Encapsulation consumes the key, so a caller who keeps the key clones it.
    fn encaps_ready(bench: &Bench) {
        let ek = EncapKey::from_bytes(&bench.array("ek")).expect("the key is valid");
        bench.run((ek, bench.array("m")), |(ek, m), _| ek.clone().encaps_internal(Message(*m)), secret_and_ciphertext);
    }

    // The library cannot read a private key, so the operation starts from the seed. It has no case for a prepared key,
    // because decapsulation consumes the key and the key cannot be cloned.
    fn decaps(bench: &Bench) {
        bench.run(
            (seed(bench), bench.array("ct")),
            |(seed, ct), _| DecapKey::keygen_internal(seed).decaps(&Ciphertext::from(*ct)),
            |ss| vec![("ss", ss.as_ref().to_vec())],
        );
    }

    fn secret_and_ciphertext((ss, ct): &(SharedSecret, Ciphertext)) -> Outputs {
        vec![("ct", ct.as_ref().to_vec()), ("ss", ss.as_ref().to_vec())]
    }
}

mod hashes {
    use super::Case;
    use graviola::hashing::sha3::{Sha3_256Context, Sha3_512Context, Shake128, Shake256};
    use graviola::hashing::{Hash, Sha256, Sha512};
    use protocol::Bench;

    pub const CASES: &[Case] = &[
        ("hash.sha256.32", sha2::<Sha256>),
        ("hash.sha256.16384", sha2::<Sha256>),
        ("hash.sha512.32", sha2::<Sha512>),
        ("hash.sha512.16384", sha2::<Sha512>),
        ("hash.sha3-256.32", sha3_256),
        ("hash.sha3-256.16384", sha3_256),
        ("hash.sha3-512.32", sha3_512),
        ("hash.sha3-512.16384", sha3_512),
        ("hash.shake128.32", shake128),
        ("hash.shake128.16384", shake128),
        ("hash.shake256.32", shake256),
        ("hash.shake256.16384", shake256),
    ];

    fn hash<R: AsRef<[u8]>>(bench: &Bench, digest: impl Fn(&[u8]) -> R) {
        bench.run(bench.hash_input(), |data, _| digest(data), |out| vec![("out", out.as_ref().to_vec())]);
    }

    fn sha2<H: Hash>(bench: &Bench) {
        hash(bench, H::hash);
    }

    fn sha3_256(bench: &Bench) {
        hash(bench, |data| {
            let mut context = Sha3_256Context::new();
            context.update(data);
            context.finish()
        });
    }

    fn sha3_512(bench: &Bench) {
        hash(bench, |data| {
            let mut context = Sha3_512Context::new();
            context.update(data);
            context.finish()
        });
    }

    fn shake128(bench: &Bench) {
        hash(bench, |data| {
            let mut out = [0; 32];
            Shake128::new(&[data]).read(&mut out);
            out
        });
    }

    fn shake256(bench: &Bench) {
        hash(bench, |data| {
            let mut out = [0; 64];
            Shake256::new(&[data]).read(&mut out);
            out
        });
    }
}

fn main() {
    protocol::main(&[mlkem768::CASES, hashes::CASES]);
}
