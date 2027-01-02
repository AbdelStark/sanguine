#define _GNU_SOURCE
#include "common.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

static _Noreturn void fail(const char *what, const char *detail) {
  fprintf(stderr, "%s: %s\n", what, detail);
  exit(2);
}

static void *allocate(size_t size) {
  void *p = aligned_alloc(64, (size + 64) / 64 * 64);
  if (!p) fail("out of memory", "");
  return memset(p, 0, size);
}

/* ---- Fixtures: lines of `name hexadecimal` ---- */

static char *fixture_text;

static void read_fixtures(const char *path) {
  FILE *file = fopen(path, "rb");
  if (!file || fseek(file, 0, SEEK_END)) fail("cannot read", path);
  long size = ftell(file);
  rewind(file);
  fixture_text = allocate((size_t)size + 1);
  if (fread(fixture_text, 1, (size_t)size, file) != (size_t)size) fail("cannot read", path);
  fclose(file);
}

static uint8_t nibble(char c) {
  if (c >= '0' && c <= '9') return (uint8_t)(c - '0');
  if (c >= 'a' && c <= 'f') return (uint8_t)(c - 'a' + 10);
  fail("bad hexadecimal in the fixtures", "");
}

static const uint8_t *fixture(const char *name, size_t *len) {
  size_t name_len = strlen(name);
  for (const char *line = fixture_text; *line; line += strcspn(line, "\n"), line += *line == '\n') {
    if (strncmp(line, name, name_len) || line[name_len] != ' ') continue;
    const char *hex = line + name_len + 1;
    *len = strcspn(hex, "\n") / 2;
    uint8_t *bytes = allocate(*len);
    for (size_t i = 0; i < *len; i++) bytes[i] = (uint8_t)(nibble(hex[2 * i]) << 4 | nibble(hex[2 * i + 1]));
    return bytes;
  }
  fail("missing fixture", name);
}

static const uint8_t *joined_fixtures(const char *const names[], size_t *len) {
  uint8_t *all = allocate(3 * 32);
  *len = 0;
  for (; *names; names++) {
    size_t part_len;
    const uint8_t *part = fixture(*names, &part_len);
    memcpy(all + *len, part, part_len);
    *len += part_len;
  }
  return all;
}

/* ---- Cases ---- */

static io_t io;
static const uint8_t *messages[MESSAGES];

/* The results of the operation, with their names in the protocol. A verification has none but its return value. */
static struct {
  const char *name;
  const uint8_t *bytes;
  size_t len;
} results[2];
static size_t result_count;

static void add_result(const char *name, const uint8_t *bytes, size_t len) {
  results[result_count].name = name;
  results[result_count].bytes = bytes;
  results[result_count++].len = len;
}

static int ends_with_operation(const char *id, const char *operation) {
  const char *at = strchr(strchr(id, '.') + 1, '.') + 1;
  size_t len = strlen(operation);
  return !strncmp(at, operation, len) && (at[len] == 0 || at[len] == '.');
}

/* Fills `io` and `results`. Returns how many different inputs the case cycles through. */
static size_t prepare(const case_t *c) {
  const char *id = c->id;
  size_t cycle = 1;
  io.param = c->param;

  if (!strncmp(id, "hash.", 5)) {
    size_t available;
    messages[0] = fixture("data", &available);
    io.msg_len = strtoul(strrchr(id, '.') + 1, NULL, 10);
    if (io.msg_len > available) fail("the fixture is too short", id);
    io.hash_len = strstr(id, "sha512") || strstr(id, "sha3-512") || strstr(id, "shake256") ? 64 : 32;
    add_result("out", io.out_hash, io.hash_len);
  } else {
    int kem = !strncmp(id, "mlkem.", 6);
    int mldsa = !strncmp(id, "mldsa.", 6);
    io.pk = fixture(kem ? "ek" : "pk", &io.pk_len);
    io.sk = fixture(kem ? "dk" : "sk", &io.sk_len);
    io.out_pk = allocate(io.pk_len);
    io.out_sk = allocate(io.sk_len);
    if (kem) {
      size_t m_len;
      io.seed = joined_fixtures((const char *const[]){"d", "z", NULL}, &io.seed_len);
      io.m = fixture("m", &m_len);
      io.ct = fixture("ct", &io.ct_len);
      io.out_ct = allocate(io.ct_len);
    } else {
      io.seed = mldsa ? fixture("xi", &io.seed_len)
                      : joined_fixtures((const char *const[]){"skseed", "skprf", "pkseed", NULL}, &io.seed_len);
      io.sig = fixture("sig.0", &io.sig_len);
      io.out_sig = allocate(io.sig_len);
      messages[0] = fixture("msg.0", &io.msg_len);
    }

    if (ends_with_operation(id, "keygen")) {
      add_result(kem ? "ek" : "pk", io.out_pk, io.pk_len);
      add_result(kem ? "dk" : "sk", io.out_sk, io.sk_len);
    } else if (ends_with_operation(id, "encaps")) {
      add_result("ct", io.out_ct, io.ct_len);
      add_result("ss", io.out_ss, sizeof io.out_ss);
    } else if (ends_with_operation(id, "decaps")) {
      add_result("ss", io.out_ss, sizeof io.out_ss);
    } else if (ends_with_operation(id, "sign")) {
      add_result(mldsa ? "sigs" : "sig", io.out_sig, io.sig_len);
      if (mldsa) cycle = MESSAGES;
    }
  }

  for (size_t i = 1; i < MESSAGES; i++) {
    char name[16];
    snprintf(name, sizeof name, "msg.%zu", i);
    messages[i] = cycle == 1 ? messages[0] : fixture(name, &io.msg_len);
  }
  io.msg = messages[0];
  if (c->setup && !c->setup(&io)) fail("the library could not prepare", id);
  return cycle;
}

/* ---- Measurement ---- */

static volatile uint8_t sink;

static uint64_t now(void) {
  struct timespec t;
  clock_gettime(CLOCK_MONOTONIC_RAW, &t);
  return (uint64_t)t.tv_sec * 1000000000u + (uint64_t)t.tv_nsec;
}

/* The time of one batch in nanoseconds. */
static uint64_t run_batch(const case_t *c, size_t batch) {
  static const uint8_t none;
  const operation_t run = c->run;
  const uint8_t *first = result_count > 0 ? results[0].bytes : &none;
  const uint8_t *second = result_count > 1 ? results[1].bytes : &none;
  int ok = 1;

  uint64_t start = now();
  for (size_t i = 0; i < batch; i++) {
    io.msg = messages[i % MESSAGES];
    ok &= run(&io);
    sink ^= *first ^ *second;
  }
  uint64_t end = now();

  if (!ok) fail("the library returned an error", c->id);
  return end - start;
}

static size_t put_hex(char *out, const uint8_t *bytes, size_t len) {
  for (size_t i = 0; i < len; i++) {
    out[2 * i] = "0123456789abcdef"[bytes[i] >> 4];
    out[2 * i + 1] = "0123456789abcdef"[bytes[i] & 15];
  }
  return 2 * len;
}

/* Runs each different input once, untimed, and returns the protocol's `outputs` as JSON. */
static char *collect_outputs(const case_t *c, size_t cycle) {
  char *hex[2] = {0};
  size_t used[2] = {0};
  size_t total = 64;
  for (size_t r = 0; r < result_count; r++) {
    hex[r] = allocate(2 * results[r].len * cycle + 1);
    total += 2 * results[r].len * cycle + 16;
  }
  for (size_t i = 0; i < cycle; i++) {
    io.msg = messages[i];
    if (!c->run(&io)) fail("the library returned an error", c->id);
    for (size_t r = 0; r < result_count; r++) used[r] += put_hex(hex[r] + used[r], results[r].bytes, results[r].len);
  }

  char *json = allocate(total);
  size_t at = 0;
  if (!result_count) at += (size_t)snprintf(json, total, "\"ok\":\"01\"");
  for (size_t r = 0; r < result_count; r++) {
    at += (size_t)snprintf(json + at, total - at, "%s\"%s\":\"%s\"", r ? "," : "", results[r].name, hex[r]);
  }
  return json;
}

static size_t number(const char *text) {
  char *end;
  unsigned long long value = strtoull(text, &end, 10);
  if (*text < '0' || *text > '9' || *end) fail("not a number", text);
  return (size_t)value;
}

int main(int argc, char **argv) {
  if (argc == 2 && !strcmp(argv[1], "list")) {
    for (const case_t *c = cases; c->id; c++) puts(c->id);
    return 0;
  }
  if (argc != 7 || strcmp(argv[1], "run")) fail("usage", "HARNESS list | HARNESS run CASE FIXTURES WARMUP_MS BATCH SAMPLES");

  const case_t *c = cases;
  while (c->id && strcmp(c->id, argv[2])) c++;
  if (!c->id) fail("unknown case", argv[2]);
  size_t warmup_ms = number(argv[4]), batch = number(argv[5]), samples = number(argv[6]);

  read_fixtures(argv[3]);
  size_t cycle = prepare(c);
  if (!batch || batch % cycle) fail("BATCH must be a positive multiple of the cycle of", c->id);
  char *outputs = collect_outputs(c, cycle);
  uint64_t *times = allocate(samples * sizeof *times);

  uint64_t warmup_start = now();
  while (now() - warmup_start < warmup_ms * 1000000u) run_batch(c, batch);
  for (size_t i = 0; i < samples; i++) times[i] = run_batch(c, batch);

  printf("{\"case\":\"%s\",\"batch\":%zu,\"samples_ns\":[", c->id, batch);
  for (size_t i = 0; i < samples; i++) printf("%s%llu", i ? "," : "", (unsigned long long)times[i]);
  printf("],\"outputs\":{%s}}\n", outputs);
  return 0;
}
