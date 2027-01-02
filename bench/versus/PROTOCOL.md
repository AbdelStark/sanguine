# Harness protocol

A harness is one program that runs one library. It knows nothing about other libraries, statistics or results. The orchestrator [`run.mjs`](run.mjs) starts it, one process per measurement.

## Commands

```text
HARNESS list
HARNESS run CASE FIXTURES WARMUP_MS BATCH SAMPLES
```

`list` prints one case id per line, for the cases that the library supports.

`run` reads the fixture file, prepares the operation, repeats untimed batches until `WARMUP_MS` milliseconds have passed (0 means none), then times `SAMPLES` batches of `BATCH` operations. It prints one line of JSON and exits 0:

```json
{"case":"mlkem.768.encaps","batch":8,"samples_ns":[123456,123400],"outputs":{"ct":"…","ss":"…"}}
```

| Field | Meaning |
|---|---|
| `samples_ns` | The time of each whole batch, in nanoseconds, from a monotonic clock. The harness does not divide, sort or drop anything |
| `outputs` | Lower-case hexadecimal results of untimed calls of the same operation, made before the warmup |

Exit code 2 and a message on standard error: unknown case, bad usage, or a library that returned an error. A verification that fails is an error.

## Rules

1. The clock is read directly before and directly after the batch. The loop holds the operation and nothing else: no hexadecimal, no printing, no file access, no fresh randomness.
2. Operation `i` of a batch uses input `i mod CYCLE`, and `BATCH` is always a multiple of `CYCLE`. `CYCLE` is 64 for `mldsa.*.sign*` and 1 for everything else.
3. The results are kept alive: the harness folds a byte of every result into a value that it cannot discard, such as a volatile variable, `std::hint::black_box` or a field that is printed to standard error at the end.
4. One thread. No pools, no asynchronous work.
5. The library is called through the interface that its users call. No internals, unless a deterministic variant exists only there.
6. Temporary buffers that the interface asks the caller for are allocated before the clock starts. Buffers that the library returns are part of the cost.

## Cases

| Case | One operation | Starts from | `outputs` |
|---|---|---|---|
| `mlkem.S.keygen` | Key pair from the seeds `d`, `z` | `d`, `z` | `ek`, and `dk` if the library can give the expanded form of FIPS 203 |
| `mlkem.S.encaps` | Read the encoded `ek`, encapsulate with `m` | `ek`, `m` | `ct`, `ss` |
| `mlkem.S.decaps` | Read the encoded `dk`, decapsulate `ct` | `dk`, `ct` | `ss` |
| `mldsa.S.keygen` | Key pair from the seed `xi` | `xi` | `pk`, and `sk` if the library can give the expanded form of FIPS 204 |
| `mldsa.S.sign` | Read the encoded `sk`, sign message `i`, deterministic variant, empty context | `sk`, `msg.i` | `sigs`: the 64 signatures, one after the other |
| `mldsa.S.verify` | Read the encoded `pk`, verify `sig.0` of `msg.0` | `pk`, `sig.0`, `msg.0` | `ok`: `01` |
| `slhdsa.S.keygen` | Key pair from the three seeds | `skseed`, `skprf`, `pkseed` | `pk`, `sk` |
| `slhdsa.S.sign` | Sign `msg.0`, deterministic variant, empty context | `sk`, `msg.0` | `sig` |
| `slhdsa.S.verify` | Verify `sig.0` of `msg.0` | `pk`, `sig.0`, `msg.0` | `ok`: `01` |
| `hash.H.N` | Digest of the first `N` bytes of `data` | `data` | `out` |

`S` is `512`, `768`, `1024` for ML-KEM, `44`, `65`, `87` for ML-DSA, and `sha2-128s` … `shake-256f` for SLH-DSA. `H` is `sha256`, `sha512`, `sha3-256`, `sha3-512`, `shake128` (32 bytes of output) or `shake256` (64 bytes of output). `N` is `32` or `16384`.

Every result is encoded: keys, ciphertexts and signatures end as bytes, and that is inside the clock.

### `.ready` cases

`mlkem.S.encaps.ready`, `mlkem.S.decaps.ready`, `mldsa.S.sign.ready` and `mldsa.S.verify.ready` are the same operations on a key object that was read before the clock started. A harness lists them only if the library has such an object, because some libraries expand the matrix once and keep it. A library whose interface takes bytes has one way to be called, and only the plain case.

### Seeds as private keys

Some libraries read private keys only as the seed (`d` and `z`, or `xi`). Their plain `decaps` or `sign` case then reads the seed, which includes a key generation. The harness's `implementations.json` says so with `"private_key": "seed"`.

### Randomised interfaces

If a library has no deterministic variant in any interface, the harness uses its randomised one, `implementations.json` names the operations in `"randomised"`, and `outputs` is empty for them. Before the clock starts, the harness then checks one result by decapsulating or verifying it with the same library.

## Fixtures

Text, one `name hexadecimal` pair per line, one file per parameter set: `mlkem.768.txt`, `mldsa.65.txt`, `slhdsa.sha2-128s.txt`, `hash.txt`.

| File | Names |
|---|---|
| `mlkem.S.txt` | `d`, `z`, `m` (32 bytes each), `ek`, `dk`, `ct`, `ss` |
| `mldsa.S.txt` | `xi`, `pk`, `sk`, `msg.0` … `msg.63` (32 bytes each), `sig.0` … `sig.63` |
| `slhdsa.S.txt` | `skseed`, `skprf`, `pkseed`, `pk`, `sk`, `msg.0`, `sig.0` |
| `hash.txt` | `data` (16,384 bytes) |

The expected results are in the files because later operations start from them. They come from [`fixtures.mjs`](fixtures.mjs). A harness must not compare its results with them: it prints what it computed, and the orchestrator compares.

## `implementations.json`

Each harness directory holds a `build` script (run from any directory, output under `bench/versus/.work/`, exit 0 when everything is built) and an `implementations.json`, an array of entries. One library in two builds is two entries.

```json
{
  "id": "mlkem-native.c",
  "library": "mlkem-native",
  "version": "2.1.0",
  "language": "C",
  "lane": "portable",
  "command": [".work/c/mlkem-native-portable"],
  "warmup_ms": 100,
  "build": "clang-18 -O3, backend of portable C",
  "source": "https://github.com/pq-code-package/mlkem-native",
  "licence": "Apache-2.0 OR ISC OR MIT",
  "private_key": "expanded",
  "randomised": [],
  "notes": ""
}
```

`lane` is one of three:

| Lane | Meaning |
|---|---|
| `portable` | The code path without assembly and without vector intrinsics, compiled for `x86-64-v3` (`-march=x86-64-v3`, `-C target-cpu=x86-64-v3`, `GOAMD64=v3`), because that is the default target of Blood on x86-64. What the compiler vectorises on its own counts |
| `native` | The library at its best on the machine: its assembly, its intrinsics, run-time detection, or the compiler flag for the CPU if its documentation recommends one. Compiled code targets at least `x86-64-v3`, so that this lane never has the weaker compiler flags of the two |
| `javascript` | What a JavaScript program can call: JavaScript itself, and WebAssembly modules. Everything runs in the same Node.js |

`command` is relative to `bench/versus/`. `version` and `build` are facts, read from the build. Everything downloaded is pinned by version and SHA-256, in the lock file of the language's package manager or in the `build` script.
