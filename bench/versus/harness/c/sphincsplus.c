#include "sphincsplus.h"

#define SETS(DO)                                                                                                 \
  DO("sha2-128s", sha2_128s) DO("sha2-128f", sha2_128f) DO("sha2-192s", sha2_192s) DO("sha2-192f", sha2_192f)     \
  DO("sha2-256s", sha2_256s) DO("sha2-256f", sha2_256f) DO("shake-128s", shake_128s) DO("shake-128f", shake_128f) \
  DO("shake-192s", shake_192s) DO("shake-192f", shake_192f) DO("shake-256s", shake_256s) DO("shake-256f", shake_256f)

#define DECLARE(NAME, SET)                                                            \
  extern const sphincsplus_set_t spx_##SET;                                           \
  static int keygen_##SET(io_t *io) { return spx_##SET.keygen(io); }                  \
  static int sign_##SET(io_t *io) { return spx_##SET.sign(io); }                      \
  static int verify_##SET(io_t *io) { return spx_##SET.verify(io); }

#define CASES(NAME, SET)                                \
  {"slhdsa." NAME ".keygen", keygen_##SET, NULL, NULL}, \
  {"slhdsa." NAME ".sign", sign_##SET, NULL, NULL},     \
  {"slhdsa." NAME ".verify", verify_##SET, NULL, NULL},

SETS(DECLARE)

const case_t cases[] = {SETS(CASES) {0}};
