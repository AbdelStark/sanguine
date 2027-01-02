/* The harness protocol (../../PROTOCOL.md) for C libraries. A library adapter is a table of cases. */

#ifndef BENCH_COMMON_H
#define BENCH_COMMON_H

#include <stddef.h>
#include <stdint.h>

enum { MESSAGES = 64 };

/* What an operation reads and writes. Everything here is ready before the clock starts.
 * Fields that the scheme does not have are NULL or 0. */
typedef struct {
  const void *param; /* `param` of the case */

  const uint8_t *seed; /* ML-KEM: d || z. ML-DSA: xi. SLH-DSA: SK.seed || SK.prf || PK.seed */
  size_t seed_len;
  const uint8_t *pk, *sk; /* the encoded keys: ek and dk for ML-KEM */
  size_t pk_len, sk_len;
  const uint8_t *m, *ct; /* ML-KEM */
  size_t ct_len;
  const uint8_t *sig; /* sig.0 */
  size_t sig_len;
  const uint8_t *msg; /* the message of this operation, or the input of a hash */
  size_t msg_len;

  uint8_t *out_pk, *out_sk;      /* pk_len and sk_len bytes */
  uint8_t *out_ct, out_ss[32];   /* ct_len bytes */
  uint8_t *out_sig, out_hash[64]; /* sig_len bytes */
  size_t hash_len;

  void *state[3]; /* for the adapter: objects that it made before the clock */
} io_t;

/* Returns 1 on success and 0 on any failure, a rejected signature included. */
typedef int (*operation_t)(io_t *io);

typedef struct {
  const char *id;
  operation_t run;   /* one operation, inside the clock */
  operation_t setup; /* runs once before everything else, or NULL */
  const void *param;
} case_t;

/* Defined by each adapter. The last entry has a NULL id. */
extern const case_t cases[];

#endif
