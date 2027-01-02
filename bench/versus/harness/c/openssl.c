/* OpenSSL through EVP.
 *
 * Before the clock: the algorithms are fetched, and the contexts for key generation and for reading keys are made.
 * A plain case reads the encoded key into an EVP_PKEY, makes a context for it, and frees both.
 * A `.ready` case keeps one initialised context with its EVP_PKEY, and calls the operation on it again and again. */

#include "common.h"

#include <openssl/core_names.h>
#include <openssl/evp.h>
#include <openssl/params.h>

enum { KEY, OPERATION, READER }; /* io->state: EVP_PKEY_CTX of the key, EVP_SIGNATURE or EVP_MD, EVP_PKEY_CTX */

static OSSL_PARAM octets(const char *name, const uint8_t *bytes, size_t len) {
  return OSSL_PARAM_construct_octet_string(name, (void *)(uintptr_t)bytes, len);
}

/* ---- Keys ---- */

static int generator(io_t *io) {
  io->state[KEY] = EVP_PKEY_CTX_new_from_name(NULL, io->param, NULL);
  return io->state[KEY] && EVP_PKEY_keygen_init(io->state[KEY]) == 1;
}

static int keygen(io_t *io) {
  EVP_PKEY_CTX *ctx = io->state[KEY];
  /* The three schemes use the same name, "seed". */
  OSSL_PARAM params[] = {octets(OSSL_PKEY_PARAM_ML_KEM_SEED, io->seed, io->seed_len), OSSL_PARAM_construct_end()};
  EVP_PKEY *key = NULL;
  size_t pk_len, sk_len;
  int ok = EVP_PKEY_CTX_set_params(ctx, params) == 1 && EVP_PKEY_generate(ctx, &key) == 1 &&
           EVP_PKEY_get_octet_string_param(key, OSSL_PKEY_PARAM_PUB_KEY, io->out_pk, io->pk_len, &pk_len) == 1 &&
           EVP_PKEY_get_octet_string_param(key, OSSL_PKEY_PARAM_PRIV_KEY, io->out_sk, io->sk_len, &sk_len) == 1 &&
           pk_len == io->pk_len && sk_len == io->sk_len;
  EVP_PKEY_free(key);
  return ok;
}

static int reader(io_t *io) {
  io->state[READER] = EVP_PKEY_CTX_new_from_name(NULL, io->param, NULL);
  return io->state[READER] && EVP_PKEY_fromdata_init(io->state[READER]) == 1;
}

/* A context for the key that was read. The context owns the EVP_PKEY. */
static EVP_PKEY_CTX *read_key(io_t *io, int selection, const char *name, const uint8_t *bytes, size_t len) {
  OSSL_PARAM params[] = {octets(name, bytes, len), OSSL_PARAM_construct_end()};
  EVP_PKEY *key = NULL;
  if (EVP_PKEY_fromdata(io->state[READER], &key, selection, params) != 1) return NULL;
  EVP_PKEY_CTX *ctx = EVP_PKEY_CTX_new_from_pkey(NULL, key, NULL);
  EVP_PKEY_free(key);
  return ctx;
}

static EVP_PKEY_CTX *read_public(io_t *io) {
  return read_key(io, EVP_PKEY_PUBLIC_KEY, OSSL_PKEY_PARAM_PUB_KEY, io->pk, io->pk_len);
}

static EVP_PKEY_CTX *read_private(io_t *io) {
  return read_key(io, EVP_PKEY_KEYPAIR, OSSL_PKEY_PARAM_PRIV_KEY, io->sk, io->sk_len);
}

/* ---- ML-KEM ---- */

static int encapsulate(io_t *io, EVP_PKEY_CTX *ctx) {
  size_t ct_len = io->ct_len, ss_len = sizeof io->out_ss;
  return EVP_PKEY_encapsulate(ctx, io->out_ct, &ct_len, io->out_ss, &ss_len) == 1 && ct_len == io->ct_len;
}

static int encaps(io_t *io) {
  OSSL_PARAM params[] = {octets(OSSL_KEM_PARAM_IKME, io->m, 32), OSSL_PARAM_construct_end()};
  EVP_PKEY_CTX *ctx = read_public(io);
  int ok = ctx && EVP_PKEY_encapsulate_init(ctx, params) == 1 && encapsulate(io, ctx);
  EVP_PKEY_CTX_free(ctx);
  return ok;
}

static int encaps_setup(io_t *io) {
  return reader(io) && (io->state[KEY] = read_public(io)) && EVP_PKEY_encapsulate_init(io->state[KEY], NULL) == 1;
}

/* OpenSSL uses `ikme` for one encapsulation, so it is set for each. */
static int encaps_ready(io_t *io) {
  OSSL_PARAM params[] = {octets(OSSL_KEM_PARAM_IKME, io->m, 32), OSSL_PARAM_construct_end()};
  return EVP_PKEY_CTX_set_params(io->state[KEY], params) == 1 && encapsulate(io, io->state[KEY]);
}

static int decapsulate(io_t *io, EVP_PKEY_CTX *ctx) {
  size_t ss_len = sizeof io->out_ss;
  return EVP_PKEY_decapsulate(ctx, io->out_ss, &ss_len, io->ct, io->ct_len) == 1;
}

static int decaps(io_t *io) {
  EVP_PKEY_CTX *ctx = read_private(io);
  int ok = ctx && EVP_PKEY_decapsulate_init(ctx, NULL) == 1 && decapsulate(io, ctx);
  EVP_PKEY_CTX_free(ctx);
  return ok;
}

static int decaps_setup(io_t *io) {
  return reader(io) && (io->state[KEY] = read_private(io)) && EVP_PKEY_decapsulate_init(io->state[KEY], NULL) == 1;
}

static int decaps_ready(io_t *io) { return decapsulate(io, io->state[KEY]); }

/* ---- ML-DSA and SLH-DSA ---- */

static int signature_setup(io_t *io) {
  return reader(io) && (io->state[OPERATION] = EVP_SIGNATURE_fetch(NULL, io->param, NULL));
}

static int sign_init(io_t *io, EVP_PKEY_CTX *ctx) {
  int deterministic = 1;
  /* Both schemes use the same name, "deterministic". */
  OSSL_PARAM params[] = {OSSL_PARAM_construct_int(OSSL_SIGNATURE_PARAM_DETERMINISTIC, &deterministic),
                         OSSL_PARAM_construct_end()};
  return ctx && EVP_PKEY_sign_message_init(ctx, io->state[OPERATION], params) == 1;
}

static int sign_with(io_t *io, EVP_PKEY_CTX *ctx) {
  size_t len = io->sig_len;
  return EVP_PKEY_sign(ctx, io->out_sig, &len, io->msg, io->msg_len) == 1 && len == io->sig_len;
}

static int sign(io_t *io) {
  EVP_PKEY_CTX *ctx = read_private(io);
  int ok = sign_init(io, ctx) && sign_with(io, ctx);
  EVP_PKEY_CTX_free(ctx);
  return ok;
}

static int sign_setup(io_t *io) { return signature_setup(io) && sign_init(io, io->state[KEY] = read_private(io)); }

static int sign_ready(io_t *io) { return sign_with(io, io->state[KEY]); }

static int verify_init(io_t *io, EVP_PKEY_CTX *ctx) {
  return ctx && EVP_PKEY_verify_message_init(ctx, io->state[OPERATION], NULL) == 1;
}

static int verify_with(io_t *io, EVP_PKEY_CTX *ctx) {
  return EVP_PKEY_verify(ctx, io->sig, io->sig_len, io->msg, io->msg_len) == 1;
}

static int verify(io_t *io) {
  EVP_PKEY_CTX *ctx = read_public(io);
  int ok = verify_init(io, ctx) && verify_with(io, ctx);
  EVP_PKEY_CTX_free(ctx);
  return ok;
}

static int verify_setup(io_t *io) { return signature_setup(io) && verify_init(io, io->state[KEY] = read_public(io)); }

static int verify_ready(io_t *io) { return verify_with(io, io->state[KEY]); }

/* ---- Hashes: one EVP_MD_CTX, used again for each digest ---- */

static int hash_setup(io_t *io) {
  io->state[OPERATION] = EVP_MD_fetch(NULL, io->param, NULL);
  io->state[KEY] = EVP_MD_CTX_new();
  return io->state[OPERATION] && io->state[KEY];
}

static int hash(io_t *io) {
  EVP_MD_CTX *ctx = io->state[KEY];
  return EVP_DigestInit_ex2(ctx, io->state[OPERATION], NULL) == 1 &&
         EVP_DigestUpdate(ctx, io->msg, io->msg_len) == 1 && EVP_DigestFinal_ex(ctx, io->out_hash, NULL) == 1;
}

static int xof(io_t *io) {
  EVP_MD_CTX *ctx = io->state[KEY];
  return EVP_DigestInit_ex2(ctx, io->state[OPERATION], NULL) == 1 &&
         EVP_DigestUpdate(ctx, io->msg, io->msg_len) == 1 && EVP_DigestFinalXOF(ctx, io->out_hash, io->hash_len) == 1;
}

/* ---- Cases ---- */

#define MLKEM(S)                                                              \
  {"mlkem." S ".keygen", keygen, generator, "ML-KEM-" S},                     \
  {"mlkem." S ".encaps", encaps, reader, "ML-KEM-" S},                        \
  {"mlkem." S ".encaps.ready", encaps_ready, encaps_setup, "ML-KEM-" S},      \
  {"mlkem." S ".decaps", decaps, reader, "ML-KEM-" S},                        \
  {"mlkem." S ".decaps.ready", decaps_ready, decaps_setup, "ML-KEM-" S}

#define MLDSA(S)                                                              \
  {"mldsa." S ".keygen", keygen, generator, "ML-DSA-" S},                     \
  {"mldsa." S ".sign", sign, signature_setup, "ML-DSA-" S},                   \
  {"mldsa." S ".sign.ready", sign_ready, sign_setup, "ML-DSA-" S},            \
  {"mldsa." S ".verify", verify, signature_setup, "ML-DSA-" S},               \
  {"mldsa." S ".verify.ready", verify_ready, verify_setup, "ML-DSA-" S}

#define SLHDSA(S, NAME)                                                       \
  {"slhdsa." S ".keygen", keygen, generator, "SLH-DSA-" NAME},                \
  {"slhdsa." S ".sign", sign, signature_setup, "SLH-DSA-" NAME},              \
  {"slhdsa." S ".verify", verify, signature_setup, "SLH-DSA-" NAME}

#define HASH(H, NAME, FUNCTION)                       \
  {"hash." H ".32", FUNCTION, hash_setup, NAME},      \
  {"hash." H ".16384", FUNCTION, hash_setup, NAME}

const case_t cases[] = {
    MLKEM("512"), MLKEM("768"), MLKEM("1024"),
    MLDSA("44"), MLDSA("65"), MLDSA("87"),
    SLHDSA("sha2-128s", "SHA2-128s"), SLHDSA("sha2-128f", "SHA2-128f"),
    SLHDSA("sha2-192s", "SHA2-192s"), SLHDSA("sha2-192f", "SHA2-192f"),
    SLHDSA("sha2-256s", "SHA2-256s"), SLHDSA("sha2-256f", "SHA2-256f"),
    SLHDSA("shake-128s", "SHAKE-128s"), SLHDSA("shake-128f", "SHAKE-128f"),
    SLHDSA("shake-192s", "SHAKE-192s"), SLHDSA("shake-192f", "SHAKE-192f"),
    SLHDSA("shake-256s", "SHAKE-256s"), SLHDSA("shake-256f", "SHAKE-256f"),
    HASH("sha256", "SHA2-256", hash), HASH("sha512", "SHA2-512", hash),
    HASH("sha3-256", "SHA3-256", hash), HASH("sha3-512", "SHA3-512", hash),
    HASH("shake128", "SHAKE-128", xof), HASH("shake256", "SHAKE-256", xof),
    {0},
};
