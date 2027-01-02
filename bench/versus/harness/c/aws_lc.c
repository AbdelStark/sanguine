/* AWS-LC. Keys go through EVP_PKEY, whose ML-KEM and ML-DSA objects hold the encoded bytes and expand nothing.
 *
 * Deterministic ML-DSA signatures and seeded SLH-DSA keys exist only in functions of the headers inside
 * crypto/fipsmodule, which the library exports for its tests. They take encoded keys. SLH-DSA has no EVP interface
 * at all in this release. */

#include "common.h"

#include <openssl/evp.h>
#include <openssl/experimental/kem_deterministic_api.h>
#include <openssl/nid.h>
#include <openssl/sha.h>

#include "crypto/fipsmodule/ml_dsa/ml_dsa.h"
#include "crypto/fipsmodule/slh_dsa/slh_dsa.h"

static const uint8_t PURE_EMPTY_CONTEXT[2] = {0, 0}; /* FIPS 204, algorithm 2, and FIPS 205, algorithm 22 */
static const uint8_t DETERMINISTIC[32] = {0};

static int nid(const io_t *io) { return *(const int *)io->param; }

static int raw_keys(io_t *io, EVP_PKEY *key) {
  size_t pk_len = io->pk_len, sk_len = io->sk_len;
  return EVP_PKEY_get_raw_public_key(key, io->out_pk, &pk_len) && EVP_PKEY_get_raw_private_key(key, io->out_sk, &sk_len) &&
         pk_len == io->pk_len && sk_len == io->sk_len;
}

/* ---- ML-KEM ---- */

static int kem_generator(io_t *io) {
  EVP_PKEY_CTX *ctx = io->state[0] = EVP_PKEY_CTX_new_id(EVP_PKEY_KEM, NULL);
  return ctx && EVP_PKEY_CTX_kem_set_params(ctx, nid(io)) && EVP_PKEY_keygen_init(ctx);
}

static int kem_keygen(io_t *io) {
  EVP_PKEY *key = NULL;
  size_t seed_len = io->seed_len;
  int ok = EVP_PKEY_keygen_deterministic(io->state[0], &key, io->seed, &seed_len) && raw_keys(io, key);
  EVP_PKEY_free(key);
  return ok;
}

static int encaps_with(io_t *io, EVP_PKEY_CTX *ctx) {
  size_t ct_len = io->ct_len, ss_len = sizeof io->out_ss, m_len = 32;
  return ctx && EVP_PKEY_encapsulate_deterministic(ctx, io->out_ct, &ct_len, io->out_ss, &ss_len, io->m, &m_len) &&
         ct_len == io->ct_len;
}

static int decaps_with(io_t *io, EVP_PKEY_CTX *ctx) {
  size_t ss_len = sizeof io->out_ss;
  return ctx && EVP_PKEY_decapsulate(ctx, io->out_ss, &ss_len, io->ct, io->ct_len);
}

/* A context for the key that was read. The context owns the EVP_PKEY. */
static EVP_PKEY_CTX *own(EVP_PKEY *key) {
  EVP_PKEY_CTX *ctx = key ? EVP_PKEY_CTX_new(key, NULL) : NULL;
  EVP_PKEY_free(key);
  return ctx;
}

static EVP_PKEY_CTX *read_ek(io_t *io) { return own(EVP_PKEY_kem_new_raw_public_key(nid(io), io->pk, io->pk_len)); }
static EVP_PKEY_CTX *read_dk(io_t *io) { return own(EVP_PKEY_kem_new_raw_secret_key(nid(io), io->sk, io->sk_len)); }

static int encaps(io_t *io) {
  EVP_PKEY_CTX *ctx = read_ek(io);
  int ok = encaps_with(io, ctx);
  EVP_PKEY_CTX_free(ctx);
  return ok;
}

static int decaps(io_t *io) {
  EVP_PKEY_CTX *ctx = read_dk(io);
  int ok = decaps_with(io, ctx);
  EVP_PKEY_CTX_free(ctx);
  return ok;
}

static int encaps_setup(io_t *io) { return (io->state[0] = read_ek(io)) != NULL; }
static int decaps_setup(io_t *io) { return (io->state[0] = read_dk(io)) != NULL; }
static int encaps_ready(io_t *io) { return encaps_with(io, io->state[0]); }
static int decaps_ready(io_t *io) { return decaps_with(io, io->state[0]); }

/* ---- ML-DSA ---- */

static int mldsa_keygen(io_t *io) {
  EVP_PKEY *key = EVP_PKEY_pqdsa_new_raw_private_key(nid(io), io->seed, io->seed_len); /* generates from a seed */
  int ok = key && raw_keys(io, key);
  EVP_PKEY_free(key);
  return ok;
}

#define MLDSA_SIGN(S)                                                                                               \
  static int mldsa_sign_##S(io_t *io) {                                                                             \
    size_t len;                                                                                                     \
    return ml_dsa_##S##_sign_internal(io->sk, io->out_sig, &len, io->msg, io->msg_len, PURE_EMPTY_CONTEXT,          \
                                      sizeof PURE_EMPTY_CONTEXT, DETERMINISTIC) &&                                  \
           len == io->sig_len;                                                                                      \
  }

MLDSA_SIGN(44)
MLDSA_SIGN(65)
MLDSA_SIGN(87)

static int verify_with(io_t *io, EVP_PKEY *key) {
  EVP_MD_CTX ctx;
  EVP_MD_CTX_init(&ctx);
  int ok = key && EVP_DigestVerifyInit(&ctx, NULL, NULL, NULL, key) &&
           EVP_DigestVerify(&ctx, io->sig, io->sig_len, io->msg, io->msg_len) == 1;
  EVP_MD_CTX_cleanup(&ctx);
  return ok;
}

static EVP_PKEY *read_pk(io_t *io) { return EVP_PKEY_pqdsa_new_raw_public_key(nid(io), io->pk, io->pk_len); }

static int mldsa_verify(io_t *io) {
  EVP_PKEY *key = read_pk(io);
  int ok = verify_with(io, key);
  EVP_PKEY_free(key);
  return ok;
}

static int mldsa_verify_setup(io_t *io) { return (io->state[0] = read_pk(io)) != NULL; }
static int mldsa_verify_ready(io_t *io) { return verify_with(io, io->state[0]); }

/* ---- SLH-DSA ---- */

typedef const SLHDSA_PARAMS *(*slhdsa_params_t)(void);

static int slhdsa_setup(io_t *io) {
  io->state[0] = (void *)(uintptr_t)(*(const slhdsa_params_t *)io->param)();
  return io->state[0] != NULL;
}

static int slhdsa_keygen(io_t *io) {
  return slh_dsa_keypair_internal(io->state[0], io->out_pk, io->pk_len, io->out_sk, io->sk_len, io->seed, io->seed_len);
}

static int slhdsa_sign(io_t *io) {
  return slh_dsa_sign_internal(io->state[0], io->out_sig, io->sig_len, io->sk, io->sk_len, PURE_EMPTY_CONTEXT,
                               sizeof PURE_EMPTY_CONTEXT, io->msg, io->msg_len, NULL, 0);
}

static int slhdsa_verify(io_t *io) {
  return slh_dsa_verify(io->state[0], io->sig, io->sig_len, io->pk, io->pk_len, io->msg, io->msg_len, NULL, 0);
}

/* ---- Hashes: the one-shot functions for SHA-2, one EVP_MD_CTX used again for each digest of the others ---- */

static int sha256(io_t *io) { return SHA256(io->msg, io->msg_len, io->out_hash) != NULL; }
static int sha512(io_t *io) { return SHA512(io->msg, io->msg_len, io->out_hash) != NULL; }

typedef const EVP_MD *(*md_t)(void);

static int md_setup(io_t *io) {
  io->state[0] = EVP_MD_CTX_new();
  io->state[1] = (void *)(uintptr_t)(*(const md_t *)io->param)();
  return io->state[0] && io->state[1];
}

static int hash(io_t *io) {
  return EVP_DigestInit_ex(io->state[0], io->state[1], NULL) && EVP_DigestUpdate(io->state[0], io->msg, io->msg_len) &&
         EVP_DigestFinal_ex(io->state[0], io->out_hash, NULL);
}

static int xof(io_t *io) {
  return EVP_DigestInit_ex(io->state[0], io->state[1], NULL) && EVP_DigestUpdate(io->state[0], io->msg, io->msg_len) &&
         EVP_DigestFinalXOF(io->state[0], io->out_hash, io->hash_len);
}

/* ---- Cases ---- */

#define MLKEM(S)                                                                       \
  {"mlkem." #S ".keygen", kem_keygen, kem_generator, &(const int){NID_MLKEM##S}},      \
  {"mlkem." #S ".encaps", encaps, NULL, &(const int){NID_MLKEM##S}},                   \
  {"mlkem." #S ".encaps.ready", encaps_ready, encaps_setup, &(const int){NID_MLKEM##S}}, \
  {"mlkem." #S ".decaps", decaps, NULL, &(const int){NID_MLKEM##S}},                   \
  {"mlkem." #S ".decaps.ready", decaps_ready, decaps_setup, &(const int){NID_MLKEM##S}}

#define MLDSA(S)                                                                       \
  {"mldsa." #S ".keygen", mldsa_keygen, NULL, &(const int){NID_MLDSA##S}},             \
  {"mldsa." #S ".sign", mldsa_sign_##S, NULL, NULL},                                   \
  {"mldsa." #S ".verify", mldsa_verify, NULL, &(const int){NID_MLDSA##S}},             \
  {"mldsa." #S ".verify.ready", mldsa_verify_ready, mldsa_verify_setup, &(const int){NID_MLDSA##S}}

#define SLHDSA(S, PARAMS)                                                              \
  {"slhdsa." S ".keygen", slhdsa_keygen, slhdsa_setup, &(const slhdsa_params_t){PARAMS}}, \
  {"slhdsa." S ".sign", slhdsa_sign, slhdsa_setup, &(const slhdsa_params_t){PARAMS}},  \
  {"slhdsa." S ".verify", slhdsa_verify, slhdsa_setup, &(const slhdsa_params_t){PARAMS}}

#define HASH(H, FUNCTION, SETUP, MD)                                                   \
  {"hash." H ".32", FUNCTION, SETUP, MD}, {"hash." H ".16384", FUNCTION, SETUP, MD}

const case_t cases[] = {
    MLKEM(512), MLKEM(768), MLKEM(1024),
    MLDSA(44), MLDSA(65), MLDSA(87),
    SLHDSA("shake-128s", slh_dsa_shake_128s_params),
    SLHDSA("shake-192s", slh_dsa_shake_192s_params),
    SLHDSA("shake-256s", slh_dsa_shake_256s_params),
    HASH("sha256", sha256, NULL, NULL), HASH("sha512", sha512, NULL, NULL),
    HASH("sha3-256", hash, md_setup, &(const md_t){EVP_sha3_256}),
    HASH("sha3-512", hash, md_setup, &(const md_t){EVP_sha3_512}),
    HASH("shake128", xof, md_setup, &(const md_t){EVP_shake128}),
    HASH("shake256", xof, md_setup, &(const md_t){EVP_shake256}),
    {0},
};
