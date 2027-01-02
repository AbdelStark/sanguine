#include "sphincsplus.h"

#include "api.h"

static int keygen(io_t *io) { return crypto_sign_seed_keypair(io->out_pk, io->out_sk, io->seed) == 0; }

/* Without additional randomness this is the deterministic variant. */
static int sign(io_t *io) {
  size_t len;
  return crypto_sign_signature_derand(io->out_sig, &len, io->msg, io->msg_len, NULL, 0, io->sk, NULL) == 0 &&
         len == io->sig_len;
}

static int verify(io_t *io) {
  return crypto_sign_verify(io->sig, io->sig_len, io->msg, io->msg_len, NULL, 0, io->pk) == 0;
}

extern const sphincsplus_set_t SPX_SET;
const sphincsplus_set_t SPX_SET = {keygen, sign, verify};
