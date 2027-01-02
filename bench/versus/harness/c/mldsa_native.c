/* mldsa-native through its public header, one inclusion per parameter set. Its interface takes encoded keys.
 * Seeds and the deterministic variant are only in the `_internal` functions of that header. */

#include "common.h"

/* `build` passes the same MLD_CONFIG options to this file and to the library. */
#define MLD_CONFIG_PARAMETER_SET 44
#include "mldsa_native.h"
#undef MLD_H
#undef MLD_CONFIG_PARAMETER_SET
#define MLD_CONFIG_PARAMETER_SET 65
#include "mldsa_native.h"
#undef MLD_H
#undef MLD_CONFIG_PARAMETER_SET
#define MLD_CONFIG_PARAMETER_SET 87
#include "mldsa_native.h"

static const uint8_t PURE_EMPTY_CONTEXT[2] = {0, 0}; /* FIPS 204, algorithm 2, line 10 */
static const uint8_t DETERMINISTIC[32] = {0};

#define OPERATIONS(S)                                                                                            \
  static int keygen_##S(io_t *io) { return mldsa##S##_keypair_internal(io->out_pk, io->out_sk, io->seed) == 0; } \
  static int sign_##S(io_t *io) {                                                                                \
    return mldsa##S##_signature_internal(io->out_sig, io->msg, io->msg_len, PURE_EMPTY_CONTEXT,                  \
                                         sizeof PURE_EMPTY_CONTEXT, DETERMINISTIC, io->sk, 0) == 0;              \
  }                                                                                                              \
  static int verify_##S(io_t *io) { return mldsa##S##_verify(io->sig, io->msg, io->msg_len, NULL, 0, io->pk) == 0; }

#define CASES(S)                                   \
  {"mldsa." #S ".keygen", keygen_##S, NULL, NULL}, \
  {"mldsa." #S ".sign", sign_##S, NULL, NULL},     \
  {"mldsa." #S ".verify", verify_##S, NULL, NULL}

OPERATIONS(44)
OPERATIONS(65)
OPERATIONS(87)

const case_t cases[] = {CASES(44), CASES(65), CASES(87), {0}};
