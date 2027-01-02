import java.security.SecureRandom;
import java.util.Map;
import java.util.TreeMap;
import org.bouncycastle.crypto.AsymmetricCipherKeyPair;
import org.bouncycastle.crypto.ExtendedDigest;
import org.bouncycastle.crypto.SecretWithEncapsulation;
import org.bouncycastle.crypto.digests.SHA256Digest;
import org.bouncycastle.crypto.digests.SHA3Digest;
import org.bouncycastle.crypto.digests.SHA512Digest;
import org.bouncycastle.crypto.digests.SHAKEDigest;
import org.bouncycastle.crypto.generators.MLDSAKeyPairGenerator;
import org.bouncycastle.crypto.generators.MLKEMKeyPairGenerator;
import org.bouncycastle.crypto.generators.SLHDSAKeyPairGenerator;
import org.bouncycastle.crypto.kems.MLKEMExtractor;
import org.bouncycastle.crypto.kems.MLKEMGenerator;
import org.bouncycastle.crypto.params.MLDSAKeyGenerationParameters;
import org.bouncycastle.crypto.params.MLDSAParameters;
import org.bouncycastle.crypto.params.MLDSAPrivateKeyParameters;
import org.bouncycastle.crypto.params.MLDSAPublicKeyParameters;
import org.bouncycastle.crypto.params.MLKEMKeyGenerationParameters;
import org.bouncycastle.crypto.params.MLKEMParameters;
import org.bouncycastle.crypto.params.MLKEMPrivateKeyParameters;
import org.bouncycastle.crypto.params.MLKEMPublicKeyParameters;
import org.bouncycastle.crypto.params.SLHDSAKeyGenerationParameters;
import org.bouncycastle.crypto.params.SLHDSAParameters;
import org.bouncycastle.crypto.params.SLHDSAPrivateKeyParameters;
import org.bouncycastle.crypto.params.SLHDSAPublicKeyParameters;
import org.bouncycastle.crypto.signers.MLDSASigner;
import org.bouncycastle.crypto.signers.SLHDSASigner;

/** The cases of the lightweight interface (org.bouncycastle.crypto). */
final class BouncyCastle {
    private static final int SIGN_CYCLE = 64;
    private static final byte[] ACCEPTED = {1};

    private static final Map<String, MLKEMParameters> ML_KEM = Map.of(
        "512", MLKEMParameters.ml_kem_512, "768", MLKEMParameters.ml_kem_768, "1024", MLKEMParameters.ml_kem_1024);

    private static final Map<String, MLDSAParameters> ML_DSA = Map.of(
        "44", MLDSAParameters.ml_dsa_44, "65", MLDSAParameters.ml_dsa_65, "87", MLDSAParameters.ml_dsa_87);

    private static final Map<String, SLHDSAParameters> SLH_DSA = Map.ofEntries(
        Map.entry("sha2-128s", SLHDSAParameters.sha2_128s), Map.entry("sha2-128f", SLHDSAParameters.sha2_128f),
        Map.entry("sha2-192s", SLHDSAParameters.sha2_192s), Map.entry("sha2-192f", SLHDSAParameters.sha2_192f),
        Map.entry("sha2-256s", SLHDSAParameters.sha2_256s), Map.entry("sha2-256f", SLHDSAParameters.sha2_256f),
        Map.entry("shake-128s", SLHDSAParameters.shake_128s), Map.entry("shake-128f", SLHDSAParameters.shake_128f),
        Map.entry("shake-192s", SLHDSAParameters.shake_192s), Map.entry("shake-192f", SLHDSAParameters.shake_192f),
        Map.entry("shake-256s", SLHDSAParameters.shake_256s), Map.entry("shake-256f", SLHDSAParameters.shake_256f));

    /** A random source that returns the given bytes in order, and starts again at the end. */
    private static final class Tape extends SecureRandom {
        private final byte[] bytes;
        private int at;

        Tape(byte[]... parts) {
            super(null, null); // no provider: nothing is ever drawn from one
            int length = 0;
            for (byte[] part : parts) length += part.length;
            bytes = new byte[length];
            int end = 0;
            for (byte[] part : parts) {
                System.arraycopy(part, 0, bytes, end, part.length);
                end += part.length;
            }
        }

        @Override
        public void nextBytes(byte[] out) {
            System.arraycopy(bytes, at, out, 0, out.length);
            at = (at + out.length) % bytes.length;
        }
    }

    private final TreeMap<String, Harness.Benchmark> cases = new TreeMap<>();

    static TreeMap<String, Harness.Benchmark> cases() {
        BouncyCastle all = new BouncyCastle();
        ML_KEM.forEach((set, parameters) -> all.addMLKEM("mlkem." + set, parameters));
        ML_DSA.forEach((set, parameters) -> all.addMLDSA("mldsa." + set, parameters));
        SLH_DSA.forEach((set, parameters) -> all.addSLHDSA("slhdsa." + set, parameters));
        all.addHash("sha256", new SHA256Digest());
        all.addHash("sha512", new SHA512Digest());
        all.addHash("sha3-256", new SHA3Digest(256));
        all.addHash("sha3-512", new SHA3Digest(512));
        all.addHash("shake128", new SHAKEDigest(128));
        all.addHash("shake256", new SHAKEDigest(256));
        return all.cases;
    }

    private void add(String id, int cycle, Harness.Preparation preparation, String... names) {
        cases.put(id, new Harness.Benchmark(names, cycle, preparation));
    }

    private static byte[] verified(boolean valid) {
        if (!valid) throw new IllegalStateException("the signature of the fixture was refused");
        return ACCEPTED;
    }

    private void addMLKEM(String set, MLKEMParameters parameters) {
        add(set + ".keygen", 1, f -> {
            var generator = new MLKEMKeyPairGenerator();
            generator.init(new MLKEMKeyGenerationParameters(new Tape(f.get("d"), f.get("z")), parameters));
            return (i, out) -> {
                AsymmetricCipherKeyPair pair = generator.generateKeyPair();
                out[0] = ((MLKEMPublicKeyParameters) pair.getPublic()).getEncoded();
                out[1] = ((MLKEMPrivateKeyParameters) pair.getPrivate()).getEncoded();
            };
        }, "ek", "dk");
        add(set + ".encaps", 1, f -> {
            byte[] encoded = f.get("ek");
            var generator = new MLKEMGenerator(new Tape(f.get("m")));
            return (i, out) -> encapsulate(generator, new MLKEMPublicKeyParameters(parameters, encoded), out);
        }, "ct", "ss");
        add(set + ".encaps.ready", 1, f -> {
            var key = new MLKEMPublicKeyParameters(parameters, f.get("ek"));
            var generator = new MLKEMGenerator(new Tape(f.get("m")));
            return (i, out) -> encapsulate(generator, key, out);
        }, "ct", "ss");
        add(set + ".decaps", 1, f -> {
            byte[] encoded = f.get("dk");
            byte[] ct = f.get("ct");
            return (i, out) -> out[0] = new MLKEMExtractor(new MLKEMPrivateKeyParameters(parameters, encoded)).extractSecret(ct);
        }, "ss");
        add(set + ".decaps.ready", 1, f -> {
            var extractor = new MLKEMExtractor(new MLKEMPrivateKeyParameters(parameters, f.get("dk")));
            byte[] ct = f.get("ct");
            return (i, out) -> out[0] = extractor.extractSecret(ct);
        }, "ss");
    }

    private static void encapsulate(MLKEMGenerator generator, MLKEMPublicKeyParameters key, byte[][] out) {
        SecretWithEncapsulation result = generator.generateEncapsulated(key);
        out[0] = result.getEncapsulation();
        out[1] = result.getSecret();
    }

    /** Without a random source the signers produce the deterministic variant. */
    private void addMLDSA(String set, MLDSAParameters parameters) {
        add(set + ".keygen", 1, f -> {
            var generator = new MLDSAKeyPairGenerator();
            generator.init(new MLDSAKeyGenerationParameters(new Tape(f.get("xi")), parameters));
            return (i, out) -> {
                AsymmetricCipherKeyPair pair = generator.generateKeyPair();
                out[0] = ((MLDSAPublicKeyParameters) pair.getPublic()).getEncoded();
                out[1] = ((MLDSAPrivateKeyParameters) pair.getPrivate()).getEncoded();
            };
        }, "pk", "sk");
        add(set + ".sign", SIGN_CYCLE, f -> {
            byte[] encoded = f.get("sk");
            byte[][] messages = f.messages(SIGN_CYCLE);
            return (i, out) -> {
                var signer = new MLDSASigner();
                signer.init(true, new MLDSAPrivateKeyParameters(parameters, encoded));
                out[0] = sign(signer, messages[i]);
            };
        }, "sigs");
        add(set + ".sign.ready", SIGN_CYCLE, f -> {
            var signer = new MLDSASigner();
            signer.init(true, new MLDSAPrivateKeyParameters(parameters, f.get("sk")));
            byte[][] messages = f.messages(SIGN_CYCLE);
            return (i, out) -> out[0] = sign(signer, messages[i]);
        }, "sigs");
        add(set + ".verify", 1, f -> {
            byte[] encoded = f.get("pk");
            byte[] signature = f.get("sig.0");
            byte[] message = f.get("msg.0");
            return (i, out) -> {
                var signer = new MLDSASigner();
                signer.init(false, new MLDSAPublicKeyParameters(parameters, encoded));
                out[0] = verify(signer, message, signature);
            };
        }, "ok");
        add(set + ".verify.ready", 1, f -> {
            var signer = new MLDSASigner();
            signer.init(false, new MLDSAPublicKeyParameters(parameters, f.get("pk")));
            byte[] signature = f.get("sig.0");
            byte[] message = f.get("msg.0");
            return (i, out) -> out[0] = verify(signer, message, signature);
        }, "ok");
    }

    private static byte[] sign(MLDSASigner signer, byte[] message) throws Exception {
        signer.update(message, 0, message.length);
        return signer.generateSignature();
    }

    private static byte[] verify(MLDSASigner signer, byte[] message, byte[] signature) {
        signer.update(message, 0, message.length);
        return verified(signer.verifySignature(signature));
    }

    private void addSLHDSA(String set, SLHDSAParameters parameters) {
        add(set + ".keygen", 1, f -> {
            var generator = new SLHDSAKeyPairGenerator();
            generator.init(new SLHDSAKeyGenerationParameters(new Tape(f.get("skseed"), f.get("skprf"), f.get("pkseed")), parameters));
            return (i, out) -> {
                AsymmetricCipherKeyPair pair = generator.generateKeyPair();
                out[0] = ((SLHDSAPublicKeyParameters) pair.getPublic()).getEncoded();
                out[1] = ((SLHDSAPrivateKeyParameters) pair.getPrivate()).getEncoded();
            };
        }, "pk", "sk");
        add(set + ".sign", 1, f -> {
            byte[] encoded = f.get("sk");
            byte[] message = f.get("msg.0");
            return (i, out) -> {
                var signer = new SLHDSASigner();
                signer.init(true, new SLHDSAPrivateKeyParameters(parameters, encoded));
                out[0] = signer.generateSignature(message);
            };
        }, "sig");
        add(set + ".verify", 1, f -> {
            byte[] encoded = f.get("pk");
            byte[] signature = f.get("sig.0");
            byte[] message = f.get("msg.0");
            return (i, out) -> {
                var signer = new SLHDSASigner();
                signer.init(false, new SLHDSAPublicKeyParameters(parameters, encoded));
                out[0] = verified(signer.verifySignature(message, signature));
            };
        }, "ok");
    }

    /** {@code doFinal} resets the digest, and of SHAKE128 and SHAKE256 it returns 32 and 64 bytes. */
    private void addHash(String name, ExtendedDigest digest) {
        for (int size : new int[] {32, 16384}) {
            add("hash." + name + "." + size, 1, f -> {
                byte[] data = f.get("data");
                byte[] result = new byte[digest.getDigestSize()];
                return (i, out) -> {
                    digest.update(data, 0, size);
                    digest.doFinal(result, 0);
                    out[0] = result;
                };
            }, "out");
        }
    }
}
