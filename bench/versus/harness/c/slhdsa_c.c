/* slhdsa-c through its public header. */

#include "common.h"
#include "slh_dsa.h"

static int keygen(io_t *io) {
  size_t n = io->seed_len / 3;
  return slh_keygen_internal(io->out_sk, io->out_pk, io->seed, io->seed + n, io->seed + 2 * n, io->param) == 0;
}

/* Without additional randomness this is the deterministic variant. */
static int sign(io_t *io) {
  return slh_sign(io->out_sig, io->msg, io->msg_len, NULL, 0, io->sk, NULL, io->param) == io->sig_len;
}

static int verify(io_t *io) {
  return slh_verify(io->msg, io->msg_len, io->sig, io->sig_len, NULL, 0, io->pk, io->param);
}

#define CASES(NAME, SET)                            \
  {"slhdsa." NAME ".keygen", keygen, NULL, &SET},   \
  {"slhdsa." NAME ".sign", sign, NULL, &SET},       \
  {"slhdsa." NAME ".verify", verify, NULL, &SET}

const case_t cases[] = {
    CASES("sha2-128s", slh_dsa_sha2_128s),   CASES("sha2-128f", slh_dsa_sha2_128f),
    CASES("sha2-192s", slh_dsa_sha2_192s),   CASES("sha2-192f", slh_dsa_sha2_192f),
    CASES("sha2-256s", slh_dsa_sha2_256s),   CASES("sha2-256f", slh_dsa_sha2_256f),
    CASES("shake-128s", slh_dsa_shake_128s), CASES("shake-128f", slh_dsa_shake_128f),
    CASES("shake-192s", slh_dsa_shake_192s), CASES("shake-192f", slh_dsa_shake_192f),
    CASES("shake-256s", slh_dsa_shake_256s), CASES("shake-256f", slh_dsa_shake_256f),
    {0},
};
