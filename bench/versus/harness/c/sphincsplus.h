/* The sphincsplus repository fixes the parameter set at compile time and has no namespaces. `build` compiles it
 * once per set together with sphincsplus_set.c and keeps one global symbol of each, SPX_SET. */

#ifndef BENCH_SPHINCSPLUS_H
#define BENCH_SPHINCSPLUS_H

#include "common.h"

typedef struct {
  operation_t keygen, sign, verify;
} sphincsplus_set_t;

#endif
