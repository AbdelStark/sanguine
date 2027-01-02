/* mlkem-native through its public header, one inclusion per parameter set. Its interface takes encoded keys. */

#include "common.h"

/* `build` passes the same MLK_CONFIG options to this file and to the library. */
#define MLK_CONFIG_PARAMETER_SET 512
#include "mlkem_native.h"
#undef MLK_H
#undef MLK_CONFIG_PARAMETER_SET
#define MLK_CONFIG_PARAMETER_SET 768
#include "mlkem_native.h"
#undef MLK_H
#undef MLK_CONFIG_PARAMETER_SET
#define MLK_CONFIG_PARAMETER_SET 1024
#include "mlkem_native.h"

#define OPERATIONS(S)                                                                                      \
  static int keygen_##S(io_t *io) { return mlkem##S##_keypair_derand(io->out_pk, io->out_sk, io->seed) == 0; }  \
  static int encaps_##S(io_t *io) { return mlkem##S##_enc_derand(io->out_ct, io->out_ss, io->pk, io->m) == 0; } \
  static int decaps_##S(io_t *io) { return mlkem##S##_dec(io->out_ss, io->ct, io->sk) == 0; }

#define CASES(S)                                     \
  {"mlkem." #S ".keygen", keygen_##S, NULL, NULL},   \
  {"mlkem." #S ".encaps", encaps_##S, NULL, NULL},   \
  {"mlkem." #S ".decaps", decaps_##S, NULL, NULL}

OPERATIONS(512)
OPERATIONS(768)
OPERATIONS(1024)

const case_t cases[] = {CASES(512), CASES(768), CASES(1024), {0}};
