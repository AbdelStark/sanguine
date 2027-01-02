# Results

Written by `node bench/versus/report.mjs` from the files in [results/](results). Do not edit.

Lower is better everywhere. A time is the first quartile over the rounds, because interference from outside only makes a run slower. The last two columns divide the time by the one of sanguine in the same table: 0.5 takes half as long, 2 takes twice as long. If the interval contains 1, the two are not told apart. [README.md](README.md) explains the method and its limits.

**sanguine must not be used to protect real data, keys or funds.** A fast result here says nothing about safety.

## Overview

The geometric mean of the relative times over all parameter sets and operations that start from encoded keys. sanguine is 1. Brackets show how many cases a library has where that is not all of them.

**Portable code: no assembly and no intrinsics, compiled for x86-64-v3**

| Family | Fastest first |
|---|---|
| ML-KEM | mlkem-native 0.67, libcrux 0.89, **sanguine 1**, Zig std.crypto 1.09, AWS-LC 1.12, CIRCL 1.47, Bouncy Castle 1.60, integritychain 1.61, OpenSSL 1.82, Go standard library 2.16 (6 of 9) |
| ML-DSA | mldsa-native 0.62, libcrux 0.96, Zig std.crypto 0.98, **sanguine 1**, AWS-LC 1.03, RustCrypto 1.11, CIRCL 1.27, integritychain 1.31, OpenSSL 1.52, Bouncy Castle 1.57, Go standard library 1.95 |
| SLH-DSA with SHA-2 | RustCrypto 0.79, slhdsa-c 0.82, OpenSSL 0.84, **sanguine 1**, Bouncy Castle 1.37, integritychain 1.54, CIRCL 1.87 |
| SLH-DSA with SHAKE | RustCrypto 0.94, slhdsa-c 0.95, CIRCL 0.96, **sanguine 1**, Bouncy Castle 1.36, AWS-LC 1.68 (9 of 18), OpenSSL 1.77, integritychain 1.95 |
| Hash functions | RustCrypto 0.86, Zig std.crypto 0.92, Go standard library 0.96, **sanguine 1**, Bouncy Castle 1.28, AWS-LC 1.33, OpenSSL 1.34 |

**Best of each library: assembly, intrinsics and CPU detection allowed**

| Family | Fastest first |
|---|---|
| ML-KEM | mlkem-native 0.29, Graviola 0.39 (3 of 9), AWS-LC 0.40, RustCrypto 0.43, libcrux 0.52, **sanguine 1**, CIRCL 1.08, OpenSSL 1.46, Zig std.crypto 1.54, Go standard library 2.40 (6 of 9) |
| ML-DSA | mldsa-native 0.25, AWS-LC 0.35, libcrux 0.42, OpenSSL 0.50, CIRCL 0.88, **sanguine 1**, RustCrypto 1.06, Zig std.crypto 1.42, Go standard library 2.02 |
| SLH-DSA with SHA-2 | sphincsplus 0.16, OpenSSL 0.30, RustCrypto 0.33, CIRCL 0.58, **sanguine 1** |
| SLH-DSA with SHAKE | sphincsplus 0.24, RustCrypto 0.92, AWS-LC 0.92 (9 of 18), CIRCL 0.95, OpenSSL 0.98, **sanguine 1** |
| Hash functions | RustCrypto 0.67, Graviola 0.70, OpenSSL 0.71, AWS-LC 0.71, Go standard library 0.81, **sanguine 1**, Zig std.crypto 1.21 |

**From JavaScript: everything in the same Node.js**

| Family | Fastest first |
|---|---|
| ML-KEM | mlkem-wasm 0.72 (3 of 9), **sanguine 1**, @noble/post-quantum 1.02, mlkem 2.13 |
| ML-DSA | @noble/post-quantum 0.94, **sanguine 1** |
| SLH-DSA with SHA-2 | @noble/post-quantum 0.75, **sanguine 1** |
| SLH-DSA with SHAKE | @noble/post-quantum 0.89, **sanguine 1** |
| Hash functions | @noble/post-quantum 0.98, **sanguine 1** |

## ML-KEM, ML-DSA and hash functions

| | |
|---|---|
| Machine | Intel(R) Xeon(R) Processor @ 2.10GHz, virtual machine, 4 processors, pinned to processor 2 |
| CPU features used by libraries | avx2, avx512f, avx512vl, sha_ni |
| System | Ubuntu 24.04.5 LTS, Linux 6.18.44-fc-v5796 |
| Started | 2027-01-02T13:12:09.994Z, took 64 minutes |
| Rounds | 10, one process per library, case and round, in random order (seed 1) |
| Stolen processor time | 0.05 percent |
| sanguine | tree `18db898a4a91` of `pkg/sanguine` |
| Control: sanguine against itself | 42 cases; typical difference 0.4 percent, largest 1.2 percent; cases whose interval does not contain 1: 1 |

### SHA3-256 of 32 bytes

`hash.sha3-256.32`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| Zig std.crypto | Zig | 319 ns | 316 ns to 320 ns | 0.90 | 0.89 to 0.91 |
| RustCrypto | Rust | 330 ns | 328 ns to 330 ns | 0.93 | 0.92 to 0.94 |
| Go standard library | Go | 347 ns | 345 ns to 350 ns | 0.98 | 0.97 to 0.99 |
| **sanguine** | Blood | 356 ns | 352 ns to 358 ns | **1** |  |
| Bouncy Castle | Java | 456 ns | 454 ns to 462 ns | 1.28 | 1.28 to 1.30 |
| AWS-LC | C | 639 ns | 638 ns to 648 ns | 1.80 | 1.79 to 1.84 |
| OpenSSL | C | 639 ns | 638 ns to 647 ns | 1.80 | 1.79 to 1.82 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 310 ns | 310 ns to 312 ns | 0.87 | 0.86 to 0.88 |
| Graviola | Rust | 347 ns | 345 ns to 351 ns | 0.97 | 0.96 to 0.98 |
| AWS-LC | C and assembly | 352 ns | 350 ns to 355 ns | 0.99 | 0.98 to 1.00 |
| OpenSSL | C and assembly | 353 ns | 351 ns to 355 ns | 0.99 | 0.98 to 1.00 |
| **sanguine** | Blood | 357 ns | 354 ns to 360 ns | **1** |  |
| Go standard library | Go | 410 ns | 407 ns to 414 ns | 1.15 | 1.14 to 1.17 |
| Zig std.crypto | Zig | 697 ns | 697 ns to 699 ns | 1.96 | 1.94 to 1.98 |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 1.30 µs | 1.26 µs to 1.34 µs | 0.67 | 0.64 to 0.69 |
| **sanguine** | Blood (WebAssembly) | 1.95 µs | 1.92 µs to 1.98 µs | **1** |  |

### SHA3-256 of 16,384 bytes

`hash.sha3-256.16384`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| Zig std.crypto | Zig | 37.5 µs | 37.4 µs to 37.8 µs | 0.87 | 0.86 to 0.89 |
| Go standard library | Go | 39.5 µs | 39.4 µs to 40.0 µs | 0.92 | 0.91 to 0.93 |
| RustCrypto | Rust | 40.2 µs | 39.9 µs to 40.8 µs | 0.93 | 0.92 to 0.95 |
| **sanguine** | Blood | 43.0 µs | 42.5 µs to 43.4 µs | **1** |  |
| Bouncy Castle | Java | 53.4 µs | 53.0 µs to 53.8 µs | 1.24 | 1.22 to 1.26 |
| AWS-LC | C | 73.1 µs | 73.0 µs to 74.0 µs | 1.70 | 1.68 to 1.72 |
| OpenSSL | C | 73.4 µs | 73.0 µs to 74.0 µs | 1.71 | 1.69 to 1.72 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| Graviola | Rust | 34.8 µs | 34.7 µs to 35.0 µs | 0.80 | 0.80 to 0.82 |
| RustCrypto | Rust | 37.0 µs | 37.0 µs to 37.5 µs | 0.86 | 0.85 to 0.87 |
| OpenSSL | C and assembly | 39.2 µs | 39.0 µs to 39.3 µs | 0.91 | 0.90 to 0.91 |
| AWS-LC | C and assembly | 39.5 µs | 39.3 µs to 40.1 µs | 0.91 | 0.90 to 0.93 |
| **sanguine** | Blood | 43.3 µs | 42.6 µs to 43.6 µs | **1** |  |
| Go standard library | Go | 45.8 µs | 45.3 µs to 46.5 µs | 1.06 | 1.05 to 1.08 |
| Zig std.crypto | Zig | 83.3 µs | 83.3 µs to 83.5 µs | 1.93 | 1.91 to 1.95 |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| **sanguine** | Blood (WebAssembly) | 126 µs | 126 µs to 128 µs | **1** |  |
| @noble/post-quantum | JavaScript | 129 µs | 129 µs to 131 µs | 1.03 | 1.01 to 1.04 |

### SHA3-512 of 32 bytes

`hash.sha3-512.32`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| Zig std.crypto | Zig | 318 ns | 316 ns to 322 ns | 0.88 | 0.85 to 0.89 |
| RustCrypto | Rust | 339 ns | 337 ns to 340 ns | 0.94 | 0.90 to 0.94 |
| Go standard library | Go | 351 ns | 348 ns to 353 ns | 0.97 | 0.94 to 0.98 |
| **sanguine** | Blood | 361 ns | 361 ns to 374 ns | **1** |  |
| Bouncy Castle | Java | 465 ns | 463 ns to 466 ns | 1.29 | 1.24 to 1.29 |
| OpenSSL | C | 643 ns | 640 ns to 647 ns | 1.78 | 1.72 to 1.79 |
| AWS-LC | C | 645 ns | 641 ns to 649 ns | 1.79 | 1.73 to 1.80 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 317 ns | 315 ns to 318 ns | 0.88 | 0.87 to 0.89 |
| Graviola | Rust | 355 ns | 355 ns to 361 ns | 0.98 | 0.97 to 1.00 |
| OpenSSL | C and assembly | 357 ns | 356 ns to 369 ns | 0.99 | 0.98 to 1.02 |
| AWS-LC | C and assembly | 358 ns | 354 ns to 361 ns | 0.99 | 0.98 to 1.01 |
| **sanguine** | Blood | 362 ns | 358 ns to 365 ns | **1** |  |
| Go standard library | Go | 413 ns | 411 ns to 416 ns | 1.14 | 1.13 to 1.16 |
| Zig std.crypto | Zig | 699 ns | 695 ns to 704 ns | 1.93 | 1.92 to 1.96 |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 1.28 µs | 1.21 µs to 1.37 µs | 0.65 | 0.62 to 0.70 |
| **sanguine** | Blood (WebAssembly) | 1.96 µs | 1.94 µs to 1.97 µs | **1** |  |

### SHA3-512 of 16,384 bytes

`hash.sha3-512.16384`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| Zig std.crypto | Zig | 70.8 µs | 70.2 µs to 71.1 µs | 0.90 | 0.89 to 0.91 |
| Go standard library | Go | 72.4 µs | 72.0 µs to 73.2 µs | 0.92 | 0.90 to 0.93 |
| RustCrypto | Rust | 75.6 µs | 74.8 µs to 76.4 µs | 0.96 | 0.95 to 0.97 |
| **sanguine** | Blood | 78.5 µs | 78.0 µs to 79.7 µs | **1** |  |
| Bouncy Castle | Java | 97.2 µs | 96.2 µs to 98.3 µs | 1.24 | 1.21 to 1.26 |
| AWS-LC | C | 137 µs | 136 µs to 138 µs | 1.75 | 1.72 to 1.76 |
| OpenSSL | C | 138 µs | 137 µs to 140 µs | 1.76 | 1.73 to 1.79 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| Graviola | Rust | 65.3 µs | 65.1 µs to 65.5 µs | 0.83 | 0.82 to 0.83 |
| RustCrypto | Rust | 69.8 µs | 69.4 µs to 70.3 µs | 0.88 | 0.87 to 0.89 |
| OpenSSL | C and assembly | 73.3 µs | 72.9 µs to 74.4 µs | 0.93 | 0.91 to 0.95 |
| AWS-LC | C and assembly | 74.2 µs | 73.7 µs to 75.7 µs | 0.94 | 0.93 to 0.96 |
| **sanguine** | Blood | 79.0 µs | 78.6 µs to 80.1 µs | **1** |  |
| Go standard library | Go | 86.7 µs | 86.5 µs to 87.0 µs | 1.10 | 1.08 to 1.11 |
| Zig std.crypto | Zig | 157 µs | 157 µs to 158 µs | 1.99 | 1.96 to 2.00 |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 228 µs | 226 µs to 229 µs | 0.98 | 0.97 to 1.00 |
| **sanguine** | Blood (WebAssembly) | 232 µs | 230 µs to 235 µs | **1** |  |

### SHA-256 of 32 bytes

`hash.sha256.32`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 223 ns | 223 ns to 227 ns | 0.77 | 0.75 to 0.79 |
| AWS-LC | C | 233 ns | 231 ns to 240 ns | 0.81 | 0.79 to 0.82 |
| OpenSSL | C | 252 ns | 251 ns to 255 ns | 0.87 | 0.85 to 0.88 |
| Zig std.crypto | Zig | 283 ns | 281 ns to 286 ns | 0.98 | 0.96 to 0.99 |
| **sanguine** | Blood | 289 ns | 288 ns to 297 ns | **1** |  |
| Go standard library | Go | 303 ns | 302 ns to 307 ns | 1.05 | 1.02 to 1.06 |
| Bouncy Castle | Java | 354 ns | 353 ns to 363 ns | 1.23 | 1.19 to 1.26 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| Zig std.crypto | Zig | 67.2 ns | 66.9 ns to 68.3 ns | 0.23 | 0.23 to 0.24 |
| RustCrypto | Rust | 76.8 ns | 76.2 ns to 79.0 ns | 0.27 | 0.26 to 0.27 |
| AWS-LC | C and assembly | 78.7 ns | 78.3 ns to 80.9 ns | 0.27 | 0.27 to 0.28 |
| Graviola | Rust | 78.8 ns | 78.0 ns to 79.3 ns | 0.27 | 0.27 to 0.28 |
| OpenSSL | C and assembly | 91.7 ns | 90.6 ns to 92.3 ns | 0.32 | 0.31 to 0.32 |
| Go standard library | Go | 103 ns | 102 ns to 104 ns | 0.36 | 0.35 to 0.36 |
| **sanguine** | Blood | 289 ns | 287 ns to 292 ns | **1** |  |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 541 ns | 520 ns to 546 ns | 0.40 | 0.39 to 0.40 |
| **sanguine** | Blood (WebAssembly) | 1.35 µs | 1.34 µs to 1.37 µs | **1** |  |

### SHA-256 of 16,384 bytes

`hash.sha256.16384`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 51.3 µs | 51.2 µs to 51.8 µs | 0.77 | 0.76 to 0.78 |
| OpenSSL | C | 57.8 µs | 57.3 µs to 58.4 µs | 0.87 | 0.85 to 0.87 |
| AWS-LC | C | 58.1 µs | 58.0 µs to 58.5 µs | 0.87 | 0.86 to 0.88 |
| Go standard library | Go | 66.8 µs | 66.7 µs to 67.4 µs | 1.00 | 0.99 to 1.01 |
| **sanguine** | Blood | 66.8 µs | 66.3 µs to 67.2 µs | **1** |  |
| Zig std.crypto | Zig | 67.1 µs | 65.7 µs to 67.4 µs | 1.00 | 0.98 to 1.01 |
| Bouncy Castle | Java | 87.9 µs | 87.2 µs to 89.1 µs | 1.32 | 1.30 to 1.33 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| AWS-LC | C and assembly | 11.9 µs | 11.8 µs to 12.0 µs | 0.18 | 0.18 to 0.18 |
| OpenSSL | C and assembly | 11.9 µs | 11.9 µs to 12.0 µs | 0.18 | 0.18 to 0.18 |
| Graviola | Rust | 11.9 µs | 11.8 µs to 11.9 µs | 0.18 | 0.18 to 0.18 |
| RustCrypto | Rust | 12.0 µs | 11.8 µs to 12.1 µs | 0.18 | 0.18 to 0.18 |
| Go standard library | Go | 12.0 µs | 11.9 µs to 12.1 µs | 0.18 | 0.18 to 0.18 |
| Zig std.crypto | Zig | 13.4 µs | 13.3 µs to 13.5 µs | 0.20 | 0.20 to 0.20 |
| **sanguine** | Blood | 66.9 µs | 66.2 µs to 67.3 µs | **1** |  |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 93.2 µs | 92.6 µs to 95.2 µs | 0.99 | 0.97 to 1.00 |
| **sanguine** | Blood (WebAssembly) | 94.2 µs | 93.0 µs to 95.6 µs | **1** |  |

### SHA-512 of 32 bytes

`hash.sha512.32`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| AWS-LC | C | 265 ns | 264 ns to 269 ns | 0.68 | 0.67 to 0.69 |
| RustCrypto | Rust | 266 ns | 265 ns to 271 ns | 0.68 | 0.67 to 0.69 |
| OpenSSL | C | 272 ns | 271 ns to 275 ns | 0.69 | 0.69 to 0.70 |
| Zig std.crypto | Zig | 352 ns | 352 ns to 357 ns | 0.90 | 0.89 to 0.91 |
| **sanguine** | Blood | 391 ns | 390 ns to 397 ns | **1** |  |
| Go standard library | Go | 392 ns | 391 ns to 393 ns | 1.00 | 0.99 to 1.01 |
| Bouncy Castle | Java | 498 ns | 493 ns to 506 ns | 1.27 | 1.25 to 1.29 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| OpenSSL | C and assembly | 246 ns | 244 ns to 247 ns | 0.63 | 0.62 to 0.63 |
| AWS-LC | C and assembly | 250 ns | 249 ns to 252 ns | 0.64 | 0.63 to 0.65 |
| RustCrypto | Rust | 259 ns | 258 ns to 263 ns | 0.67 | 0.65 to 0.68 |
| Graviola | Rust | 296 ns | 295 ns to 299 ns | 0.76 | 0.75 to 0.77 |
| Go standard library | Go | 304 ns | 303 ns to 307 ns | 0.78 | 0.77 to 0.79 |
| Zig std.crypto | Zig | 369 ns | 366 ns to 371 ns | 0.95 | 0.94 to 0.95 |
| **sanguine** | Blood | 389 ns | 388 ns to 394 ns | **1** |  |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| **sanguine** | Blood (WebAssembly) | 1.56 µs | 1.52 µs to 1.58 µs | **1** |  |
| @noble/post-quantum | JavaScript | 1.71 µs | 1.69 µs to 1.76 µs | 1.10 | 1.08 to 1.14 |

### SHA-512 of 16,384 bytes

`hash.sha512.16384`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 31.6 µs | 31.5 µs to 31.9 µs | 0.72 | 0.71 to 0.72 |
| OpenSSL | C | 32.5 µs | 32.1 µs to 32.6 µs | 0.74 | 0.72 to 0.74 |
| AWS-LC | C | 32.5 µs | 32.2 µs to 32.6 µs | 0.74 | 0.73 to 0.74 |
| Go standard library | Go | 42.9 µs | 42.7 µs to 43.2 µs | 0.97 | 0.96 to 0.98 |
| Zig std.crypto | Zig | 43.1 µs | 42.8 µs to 43.3 µs | 0.98 | 0.97 to 0.98 |
| **sanguine** | Blood | 44.2 µs | 43.8 µs to 44.4 µs | **1** |  |
| Bouncy Castle | Java | 64.7 µs | 63.3 µs to 65.6 µs | 1.46 | 1.43 to 1.49 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| OpenSSL | C and assembly | 27.2 µs | 27.0 µs to 27.3 µs | 0.63 | 0.62 to 0.64 |
| AWS-LC | C and assembly | 30.0 µs | 29.8 µs to 30.4 µs | 0.70 | 0.69 to 0.71 |
| Go standard library | Go | 30.7 µs | 30.7 µs to 30.9 µs | 0.72 | 0.70 to 0.72 |
| RustCrypto | Rust | 31.5 µs | 31.4 µs to 31.8 µs | 0.73 | 0.72 to 0.74 |
| Graviola | Rust | 37.9 µs | 37.7 µs to 38.2 µs | 0.89 | 0.87 to 0.89 |
| **sanguine** | Blood | 42.8 µs | 42.7 µs to 43.7 µs | **1** |  |
| Zig std.crypto | Zig | 43.3 µs | 43.2 µs to 43.6 µs | 1.01 | 0.99 to 1.02 |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| **sanguine** | Blood (WebAssembly) | 64.8 µs | 64.2 µs to 65.4 µs | **1** |  |
| @noble/post-quantum | JavaScript | 189 µs | 188 µs to 191 µs | 2.92 | 2.89 to 2.95 |

### SHAKE128 of 32 bytes

`hash.shake128.32`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| Go standard library | Go | 339 ns | 335 ns to 343 ns | 0.94 | 0.91 to 0.95 |
| Zig std.crypto | Zig | 343 ns | 337 ns to 371 ns | 0.95 | 0.93 to 1.03 |
| RustCrypto | Rust | 343 ns | 341 ns to 345 ns | 0.95 | 0.93 to 0.96 |
| **sanguine** | Blood | 361 ns | 356 ns to 369 ns | **1** |  |
| Bouncy Castle | Java | 460 ns | 456 ns to 465 ns | 1.27 | 1.25 to 1.29 |
| OpenSSL | C | 652 ns | 648 ns to 656 ns | 1.81 | 1.77 to 1.84 |
| AWS-LC | C | 660 ns | 654 ns to 670 ns | 1.83 | 1.79 to 1.87 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 328 ns | 326 ns to 331 ns | 0.90 | 0.90 to 0.92 |
| Graviola | Rust | 359 ns | 358 ns to 361 ns | 0.99 | 0.98 to 1.01 |
| **sanguine** | Blood | 364 ns | 354 ns to 365 ns | **1** |  |
| OpenSSL | C and assembly | 367 ns | 364 ns to 370 ns | 1.01 | 1.00 to 1.03 |
| AWS-LC | C and assembly | 374 ns | 368 ns to 379 ns | 1.03 | 1.03 to 1.04 |
| Go standard library | Go | 401 ns | 398 ns to 405 ns | 1.10 | 1.10 to 1.12 |
| Zig std.crypto | Zig | 715 ns | 714 ns to 727 ns | 1.97 | 1.96 to 2.03 |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| **sanguine** | Blood (WebAssembly) | 1.94 µs | 1.93 µs to 1.98 µs | **1** |  |
| @noble/post-quantum | JavaScript | 2.18 µs | 2.15 µs to 2.23 µs | 1.13 | 1.10 to 1.15 |

### SHAKE128 of 16,384 bytes

`hash.shake128.16384`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| Zig std.crypto | Zig | 30.7 µs | 30.6 µs to 30.8 µs | 0.86 | 0.86 to 0.88 |
| RustCrypto | Rust | 32.6 µs | 32.5 µs to 32.8 µs | 0.92 | 0.91 to 0.93 |
| Go standard library | Go | 32.8 µs | 32.5 µs to 33.2 µs | 0.92 | 0.91 to 0.94 |
| **sanguine** | Blood | 35.5 µs | 35.1 µs to 35.8 µs | **1** |  |
| Bouncy Castle | Java | 44.7 µs | 44.2 µs to 46.8 µs | 1.26 | 1.24 to 1.31 |
| AWS-LC | C | 59.6 µs | 59.5 µs to 59.9 µs | 1.68 | 1.66 to 1.70 |
| OpenSSL | C | 59.8 µs | 59.6 µs to 61.1 µs | 1.68 | 1.66 to 1.72 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| Graviola | Rust | 28.3 µs | 28.1 µs to 28.6 µs | 0.80 | 0.78 to 0.81 |
| RustCrypto | Rust | 30.1 µs | 30.0 µs to 30.6 µs | 0.85 | 0.83 to 0.86 |
| OpenSSL | C and assembly | 31.9 µs | 31.5 µs to 32.2 µs | 0.90 | 0.88 to 0.91 |
| AWS-LC | C and assembly | 32.3 µs | 31.9 µs to 33.0 µs | 0.91 | 0.90 to 0.94 |
| **sanguine** | Blood | 35.5 µs | 35.2 µs to 36.1 µs | **1** |  |
| Go standard library | Go | 37.3 µs | 37.1 µs to 37.4 µs | 1.05 | 1.03 to 1.06 |
| Zig std.crypto | Zig | 67.9 µs | 67.8 µs to 68.5 µs | 1.91 | 1.88 to 1.94 |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| **sanguine** | Blood (WebAssembly) | 104 µs | 103 µs to 105 µs | **1** |  |
| @noble/post-quantum | JavaScript | 110 µs | 109 µs to 112 µs | 1.06 | 1.05 to 1.07 |

### SHAKE256 of 32 bytes

`hash.shake256.32`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| Zig std.crypto | Zig | 340 ns | 337 ns to 345 ns | 0.93 | 0.92 to 0.94 |
| Go standard library | Go | 341 ns | 337 ns to 344 ns | 0.93 | 0.92 to 0.94 |
| RustCrypto | Rust | 345 ns | 341 ns to 351 ns | 0.94 | 0.93 to 0.96 |
| **sanguine** | Blood | 366 ns | 365 ns to 368 ns | **1** |  |
| Bouncy Castle | Java | 466 ns | 461 ns to 467 ns | 1.27 | 1.26 to 1.28 |
| OpenSSL | C | 651 ns | 647 ns to 659 ns | 1.78 | 1.76 to 1.80 |
| AWS-LC | C | 661 ns | 657 ns to 668 ns | 1.80 | 1.79 to 1.82 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 354 ns | 350 ns to 359 ns | 0.97 | 0.95 to 0.98 |
| Graviola | Rust | 356 ns | 352 ns to 363 ns | 0.98 | 0.94 to 1.00 |
| **sanguine** | Blood | 364 ns | 362 ns to 374 ns | **1** |  |
| OpenSSL | C and assembly | 365 ns | 363 ns to 367 ns | 1.00 | 0.98 to 1.01 |
| AWS-LC | C and assembly | 379 ns | 375 ns to 384 ns | 1.04 | 1.01 to 1.05 |
| Go standard library | Go | 410 ns | 401 ns to 416 ns | 1.13 | 1.09 to 1.14 |
| Zig std.crypto | Zig | 723 ns | 721 ns to 726 ns | 1.99 | 1.93 to 2.00 |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| **sanguine** | Blood (WebAssembly) | 1.99 µs | 1.94 µs to 2.03 µs | **1** |  |
| @noble/post-quantum | JavaScript | 2.18 µs | 2.14 µs to 2.21 µs | 1.10 | 1.07 to 1.12 |

### SHAKE256 of 16,384 bytes

`hash.shake256.16384`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| Zig std.crypto | Zig | 37.6 µs | 37.4 µs to 37.7 µs | 0.87 | 0.86 to 0.88 |
| Go standard library | Go | 39.9 µs | 39.4 µs to 40.3 µs | 0.92 | 0.90 to 0.93 |
| RustCrypto | Rust | 40.1 µs | 39.9 µs to 40.4 µs | 0.93 | 0.91 to 0.94 |
| **sanguine** | Blood | 43.3 µs | 43.0 µs to 43.7 µs | **1** |  |
| Bouncy Castle | Java | 53.6 µs | 53.3 µs to 54.5 µs | 1.24 | 1.22 to 1.25 |
| OpenSSL | C | 73.5 µs | 73.2 µs to 73.8 µs | 1.70 | 1.68 to 1.71 |
| AWS-LC | C | 73.6 µs | 73.4 µs to 73.7 µs | 1.70 | 1.68 to 1.71 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| Graviola | Rust | 34.9 µs | 34.8 µs to 35.1 µs | 0.81 | 0.80 to 0.82 |
| RustCrypto | Rust | 37.3 µs | 37.0 µs to 38.1 µs | 0.87 | 0.86 to 0.88 |
| OpenSSL | C and assembly | 39.0 µs | 38.8 µs to 40.0 µs | 0.91 | 0.89 to 0.93 |
| AWS-LC | C and assembly | 39.6 µs | 39.4 µs to 39.8 µs | 0.92 | 0.90 to 0.93 |
| **sanguine** | Blood | 43.1 µs | 42.8 µs to 43.7 µs | **1** |  |
| Go standard library | Go | 45.7 µs | 45.5 µs to 46.2 µs | 1.06 | 1.04 to 1.07 |
| Zig std.crypto | Zig | 83.6 µs | 83.4 µs to 83.9 µs | 1.94 | 1.92 to 1.95 |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| **sanguine** | Blood (WebAssembly) | 127 µs | 127 µs to 127 µs | **1** |  |
| @noble/post-quantum | JavaScript | 131 µs | 130 µs to 142 µs | 1.04 | 1.02 to 1.12 |

### ML-DSA-44 key generation

`mldsa.44.keygen`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mldsa-native | C | 45.3 µs | 44.7 µs to 45.6 µs | 0.60 | 0.60 to 0.61 |
| libcrux | Rust | 66.4 µs | 65.8 µs to 67.0 µs | 0.89 | 0.88 to 0.89 |
| Zig std.crypto | Zig | 74.6 µs | 74.3 µs to 75.1 µs | 1.00 | 0.99 to 1.00 |
| **sanguine** | Blood | 74.9 µs | 74.8 µs to 75.3 µs | **1** |  |
| AWS-LC | C | 80.7 µs | 80.1 µs to 80.9 µs | 1.08 | 1.07 to 1.08 |
| RustCrypto | Rust | 85.9 µs | 85.6 µs to 87.3 µs | 1.15 | 1.14 to 1.17 |
| Bouncy Castle | Java | 90.4 µs | 89.6 µs to 91.1 µs | 1.21 | 1.19 to 1.22 |
| CIRCL | Go | 98.4 µs | 97.5 µs to 101 µs | 1.31 | 1.30 to 1.34 |
| OpenSSL | C | 101 µs | 99.9 µs to 102 µs | 1.34 | 1.33 to 1.36 |
| integritychain | Rust | 127 µs | 126 µs to 128 µs | 1.69 | 1.68 to 1.71 |
| Go standard library | Go | 160 µs | 158 µs to 164 µs | 2.13 | 2.10 to 2.19 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mldsa-native | C and assembly | 18.3 µs | 18.2 µs to 18.4 µs | 0.23 | 0.23 to 0.24 |
| AWS-LC | C and assembly | 26.6 µs | 26.5 µs to 26.9 µs | 0.34 | 0.34 to 0.34 |
| libcrux | Rust | 30.3 µs | 30.2 µs to 30.7 µs | 0.39 | 0.38 to 0.39 |
| OpenSSL | C and assembly | 36.4 µs | 36.0 µs to 36.7 µs | 0.47 | 0.46 to 0.47 |
| CIRCL | Go | 69.9 µs | 68.9 µs to 70.9 µs | 0.89 | 0.88 to 0.91 |
| **sanguine** | Blood | 78.2 µs | 77.7 µs to 78.5 µs | **1** |  |
| RustCrypto | Rust | 83.9 µs | 83.0 µs to 85.1 µs | 1.07 | 1.07 to 1.09 |
| Zig std.crypto | Zig | 112 µs | 111 µs to 114 µs | 1.43 | 1.42 to 1.46 |
| Go standard library | Go | 166 µs | 163 µs to 169 µs | 2.13 | 2.08 to 2.17 |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 171 µs | 168 µs to 175 µs | 0.97 | 0.94 to 0.98 |
| **sanguine** | Blood (WebAssembly) | 177 µs | 176 µs to 179 µs | **1** |  |

### ML-DSA-44 signing

`mldsa.44.sign`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mldsa-native | C | 148 µs | 147 µs to 151 µs | 0.59 | 0.57 to 0.59 |
| AWS-LC | C | 219 µs | 216 µs to 221 µs | 0.86 | 0.83 to 0.88 |
| libcrux | Rust | 247 µs | 245 µs to 253 µs | 0.97 | 0.94 to 1.00 |
| Zig std.crypto | Zig | 253 µs | 252 µs to 259 µs | 1.00 | 0.97 to 1.02 |
| **sanguine** | Blood | 254 µs | 252 µs to 262 µs | **1** |  |
| integritychain | Rust | 322 µs | 319 µs to 326 µs | 1.27 | 1.23 to 1.29 |
| RustCrypto | Rust | 327 µs | 316 µs to 331 µs | 1.29 | 1.25 to 1.31 |
| CIRCL | Go | 348 µs | 346 µs to 351 µs | 1.37 | 1.33 to 1.39 |
| OpenSSL | C | 450 µs | 443 µs to 455 µs | 1.78 | 1.72 to 1.80 |
| Go standard library | Go | 610 µs | 599 µs to 637 µs | 2.41 | 2.33 to 2.51 |
| Bouncy Castle | Java | 900 µs | 524 µs to 930 µs | 3.55 | 2.08 to 3.66 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mldsa-native | C and assembly | 67.6 µs | 67.3 µs to 68.5 µs | 0.27 | 0.26 to 0.27 |
| AWS-LC | C and assembly | 83.5 µs | 82.5 µs to 84.3 µs | 0.33 | 0.32 to 0.33 |
| libcrux | Rust | 110 µs | 110 µs to 112 µs | 0.44 | 0.42 to 0.44 |
| OpenSSL | C and assembly | 169 µs | 169 µs to 171 µs | 0.67 | 0.65 to 0.68 |
| CIRCL | Go | 224 µs | 220 µs to 226 µs | 0.89 | 0.86 to 0.89 |
| **sanguine** | Blood | 253 µs | 252 µs to 260 µs | **1** |  |
| RustCrypto | Rust | 317 µs | 314 µs to 320 µs | 1.26 | 1.21 to 1.27 |
| Zig std.crypto | Zig | 328 µs | 324 µs to 331 µs | 1.30 | 1.26 to 1.31 |
| Go standard library | Go | 622 µs | 612 µs to 634 µs | 2.46 | 2.37 to 2.51 |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 566 µs | 558 µs to 578 µs | 0.89 | 0.88 to 0.92 |
| **sanguine** | Blood (WebAssembly) | 635 µs | 629 µs to 640 µs | **1** |  |

### ML-DSA-44 signing, prepared key

`mldsa.44.sign.ready`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| Zig std.crypto | Zig | 208 µs | 207 µs to 210 µs | 0.82 | 0.81 to 0.83 |
| **sanguine** | Blood | 253 µs | 251 µs to 254 µs | **1** |  |
| RustCrypto | Rust | 273 µs | 270 µs to 278 µs | 1.08 | 1.07 to 1.10 |
| CIRCL | Go | 279 µs | 276 µs to 282 µs | 1.10 | 1.09 to 1.12 |
| integritychain | Rust | 301 µs | 295 µs to 313 µs | 1.19 | 1.16 to 1.25 |
| OpenSSL | C | 355 µs | 354 µs to 362 µs | 1.40 | 1.40 to 1.44 |
| Bouncy Castle | Java | 367 µs | 361 µs to 372 µs | 1.45 | 1.42 to 1.47 |
| Go standard library | Go | 440 µs | 436 µs to 443 µs | 1.74 | 1.72 to 1.75 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| OpenSSL | C and assembly | 137 µs | 136 µs to 141 µs | 0.54 | 0.54 to 0.56 |
| CIRCL | Go | 178 µs | 177 µs to 180 µs | 0.71 | 0.70 to 0.71 |
| Zig std.crypto | Zig | 248 µs | 248 µs to 250 µs | 0.98 | 0.98 to 1.00 |
| **sanguine** | Blood | 252 µs | 250 µs to 254 µs | **1** |  |
| RustCrypto | Rust | 271 µs | 269 µs to 275 µs | 1.08 | 1.06 to 1.09 |
| Go standard library | Go | 448 µs | 443 µs to 449 µs | 1.78 | 1.76 to 1.78 |

### ML-DSA-44 verification

`mldsa.44.verify`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mldsa-native | C | 45.5 µs | 45.1 µs to 46.0 µs | 0.65 | 0.64 to 0.65 |
| Zig std.crypto | Zig | 67.0 µs | 66.2 µs to 69.2 µs | 0.95 | 0.94 to 0.98 |
| libcrux | Rust | 69.3 µs | 69.0 µs to 70.5 µs | 0.98 | 0.98 to 1.00 |
| **sanguine** | Blood | 70.6 µs | 69.9 µs to 70.9 µs | **1** |  |
| RustCrypto | Rust | 74.6 µs | 73.4 µs to 75.7 µs | 1.06 | 1.04 to 1.07 |
| AWS-LC | C | 79.0 µs | 78.7 µs to 80.5 µs | 1.12 | 1.11 to 1.14 |
| integritychain | Rust | 83.3 µs | 81.6 µs to 83.9 µs | 1.18 | 1.17 to 1.19 |
| CIRCL | Go | 87.7 µs | 87.1 µs to 89.0 µs | 1.24 | 1.23 to 1.27 |
| Bouncy Castle | Java | 97.0 µs | 96.0 µs to 103 µs | 1.37 | 1.36 to 1.45 |
| OpenSSL | C | 103 µs | 102 µs to 104 µs | 1.46 | 1.44 to 1.48 |
| Go standard library | Go | 116 µs | 115 µs to 118 µs | 1.65 | 1.63 to 1.68 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mldsa-native | C and assembly | 19.5 µs | 19.2 µs to 19.7 µs | 0.27 | 0.27 to 0.28 |
| AWS-LC | C and assembly | 27.5 µs | 27.3 µs to 27.9 µs | 0.38 | 0.38 to 0.39 |
| libcrux | Rust | 32.4 µs | 32.1 µs to 33.6 µs | 0.45 | 0.45 to 0.47 |
| OpenSSL | C and assembly | 33.8 µs | 33.6 µs to 35.1 µs | 0.47 | 0.47 to 0.49 |
| CIRCL | Go | 62.6 µs | 61.9 µs to 63.4 µs | 0.87 | 0.86 to 0.89 |
| **sanguine** | Blood | 71.7 µs | 71.5 µs to 72.0 µs | **1** |  |
| RustCrypto | Rust | 72.1 µs | 71.5 µs to 72.7 µs | 1.01 | 1.00 to 1.01 |
| Zig std.crypto | Zig | 102 µs | 102 µs to 104 µs | 1.43 | 1.42 to 1.45 |
| Go standard library | Go | 124 µs | 124 µs to 125 µs | 1.73 | 1.73 to 1.74 |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| **sanguine** | Blood (WebAssembly) | 179 µs | 178 µs to 181 µs | **1** |  |
| @noble/post-quantum | JavaScript | 182 µs | 179 µs to 185 µs | 1.01 | 1.01 to 1.02 |

### ML-DSA-44 verification, prepared key

`mldsa.44.verify.ready`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| Zig std.crypto | Zig | 31.3 µs | 31.2 µs to 31.6 µs | 0.45 | 0.44 to 0.45 |
| RustCrypto | Rust | 32.4 µs | 32.3 µs to 32.8 µs | 0.46 | 0.45 to 0.47 |
| CIRCL | Go | 45.0 µs | 44.8 µs to 45.7 µs | 0.64 | 0.63 to 0.65 |
| **sanguine** | Blood | 69.9 µs | 69.6 µs to 71.5 µs | **1** |  |
| integritychain | Rust | 70.7 µs | 69.9 µs to 71.6 µs | 1.01 | 0.98 to 1.02 |
| AWS-LC | C | 78.2 µs | 77.9 µs to 78.8 µs | 1.12 | 1.10 to 1.12 |
| Bouncy Castle | Java | 92.6 µs | 91.5 µs to 93.3 µs | 1.33 | 1.30 to 1.34 |
| OpenSSL | C | 93.4 µs | 93.3 µs to 94.4 µs | 1.34 | 1.31 to 1.36 |
| Go standard library | Go | 115 µs | 114 µs to 116 µs | 1.65 | 1.62 to 1.66 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| AWS-LC | C and assembly | 27.2 µs | 27.2 µs to 27.4 µs | 0.38 | 0.38 to 0.39 |
| OpenSSL | C and assembly | 27.3 µs | 27.1 µs to 27.5 µs | 0.38 | 0.38 to 0.39 |
| CIRCL | Go | 28.0 µs | 27.8 µs to 28.2 µs | 0.39 | 0.39 to 0.40 |
| RustCrypto | Rust | 32.2 µs | 32.1 µs to 32.3 µs | 0.45 | 0.45 to 0.46 |
| Zig std.crypto | Zig | 34.1 µs | 33.6 µs to 34.4 µs | 0.48 | 0.47 to 0.49 |
| **sanguine** | Blood | 71.2 µs | 70.6 µs to 71.6 µs | **1** |  |
| Go standard library | Go | 122 µs | 122 µs to 123 µs | 1.71 | 1.70 to 1.73 |

### ML-DSA-65 key generation

`mldsa.65.keygen`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mldsa-native | C | 78.9 µs | 78.8 µs to 79.6 µs | 0.60 | 0.60 to 0.62 |
| libcrux | Rust | 120 µs | 119 µs to 120 µs | 0.92 | 0.91 to 0.94 |
| Zig std.crypto | Zig | 127 µs | 126 µs to 128 µs | 0.97 | 0.96 to 0.99 |
| **sanguine** | Blood | 130 µs | 128 µs to 131 µs | **1** |  |
| AWS-LC | C | 142 µs | 142 µs to 142 µs | 1.09 | 1.08 to 1.10 |
| RustCrypto | Rust | 148 µs | 146 µs to 150 µs | 1.13 | 1.11 to 1.16 |
| Bouncy Castle | Java | 153 µs | 151 µs to 156 µs | 1.17 | 1.17 to 1.21 |
| CIRCL | Go | 162 µs | 159 µs to 167 µs | 1.24 | 1.21 to 1.29 |
| OpenSSL | C | 181 µs | 178 µs to 186 µs | 1.39 | 1.36 to 1.44 |
| integritychain | Rust | 207 µs | 204 µs to 207 µs | 1.58 | 1.55 to 1.61 |
| Go standard library | Go | 263 µs | 259 µs to 265 µs | 2.01 | 1.98 to 2.05 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mldsa-native | C and assembly | 31.9 µs | 31.6 µs to 32.2 µs | 0.24 | 0.23 to 0.24 |
| AWS-LC | C and assembly | 45.7 µs | 45.7 µs to 46.0 µs | 0.34 | 0.34 to 0.34 |
| libcrux | Rust | 53.8 µs | 53.5 µs to 54.2 µs | 0.40 | 0.39 to 0.40 |
| OpenSSL | C and assembly | 62.4 µs | 62.2 µs to 63.2 µs | 0.47 | 0.46 to 0.47 |
| CIRCL | Go | 119 µs | 117 µs to 120 µs | 0.88 | 0.87 to 0.89 |
| **sanguine** | Blood | 134 µs | 134 µs to 136 µs | **1** |  |
| RustCrypto | Rust | 138 µs | 137 µs to 140 µs | 1.03 | 1.01 to 1.04 |
| Zig std.crypto | Zig | 196 µs | 195 µs to 198 µs | 1.46 | 1.44 to 1.48 |
| Go standard library | Go | 278 µs | 275 µs to 283 µs | 2.07 | 2.03 to 2.11 |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 285 µs | 281 µs to 290 µs | 0.91 | 0.90 to 0.93 |
| **sanguine** | Blood (WebAssembly) | 312 µs | 310 µs to 315 µs | **1** |  |

### ML-DSA-65 signing

`mldsa.65.sign`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mldsa-native | C | 232 µs | 228 µs to 234 µs | 0.57 | 0.55 to 0.58 |
| AWS-LC | C | 340 µs | 334 µs to 347 µs | 0.84 | 0.81 to 0.85 |
| libcrux | Rust | 387 µs | 384 µs to 392 µs | 0.95 | 0.91 to 0.97 |
| **sanguine** | Blood | 406 µs | 402 µs to 424 µs | **1** |  |
| Zig std.crypto | Zig | 411 µs | 409 µs to 417 µs | 1.01 | 0.97 to 1.03 |
| integritychain | Rust | 494 µs | 489 µs to 504 µs | 1.22 | 1.18 to 1.25 |
| RustCrypto | Rust | 496 µs | 491 µs to 512 µs | 1.22 | 1.18 to 1.26 |
| CIRCL | Go | 553 µs | 541 µs to 556 µs | 1.36 | 1.29 to 1.38 |
| OpenSSL | C | 711 µs | 701 µs to 727 µs | 1.75 | 1.70 to 1.79 |
| Bouncy Castle | Java | 795 µs | 733 µs to 978 µs | 1.96 | 1.81 to 2.41 |
| Go standard library | Go | 980 µs | 961 µs to 992 µs | 2.41 | 2.33 to 2.44 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mldsa-native | C and assembly | 105 µs | 104 µs to 110 µs | 0.26 | 0.25 to 0.27 |
| AWS-LC | C and assembly | 130 µs | 129 µs to 130 µs | 0.32 | 0.31 to 0.32 |
| libcrux | Rust | 171 µs | 171 µs to 174 µs | 0.42 | 0.42 to 0.43 |
| OpenSSL | C and assembly | 267 µs | 266 µs to 271 µs | 0.66 | 0.65 to 0.66 |
| CIRCL | Go | 354 µs | 352 µs to 358 µs | 0.88 | 0.86 to 0.89 |
| **sanguine** | Blood | 405 µs | 403 µs to 410 µs | **1** |  |
| RustCrypto | Rust | 490 µs | 485 µs to 494 µs | 1.21 | 1.18 to 1.22 |
| Zig std.crypto | Zig | 531 µs | 522 µs to 533 µs | 1.31 | 1.28 to 1.32 |
| Go standard library | Go | 1.01 ms | 986 µs to 1.02 ms | 2.50 | 2.44 to 2.52 |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 891 µs | 868 µs to 904 µs | 0.92 | 0.88 to 0.93 |
| **sanguine** | Blood (WebAssembly) | 971 µs | 970 µs to 985 µs | **1** |  |

### ML-DSA-65 signing, prepared key

`mldsa.65.sign.ready`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| Zig std.crypto | Zig | 330 µs | 328 µs to 336 µs | 0.82 | 0.80 to 0.83 |
| **sanguine** | Blood | 404 µs | 403 µs to 411 µs | **1** |  |
| RustCrypto | Rust | 412 µs | 407 µs to 414 µs | 1.02 | 1.00 to 1.03 |
| CIRCL | Go | 433 µs | 431 µs to 440 µs | 1.07 | 1.05 to 1.09 |
| integritychain | Rust | 463 µs | 456 µs to 466 µs | 1.15 | 1.12 to 1.15 |
| OpenSSL | C | 554 µs | 552 µs to 563 µs | 1.37 | 1.35 to 1.40 |
| Go standard library | Go | 705 µs | 694 µs to 712 µs | 1.75 | 1.70 to 1.76 |
| Bouncy Castle | Java | 1.19 ms | 1.17 ms to 1.23 ms | 2.95 | 2.87 to 3.03 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| OpenSSL | C and assembly | 219 µs | 218 µs to 221 µs | 0.54 | 0.54 to 0.55 |
| CIRCL | Go | 282 µs | 280 µs to 284 µs | 0.70 | 0.69 to 0.70 |
| Zig std.crypto | Zig | 385 µs | 384 µs to 393 µs | 0.95 | 0.94 to 0.97 |
| **sanguine** | Blood | 405 µs | 403 µs to 410 µs | **1** |  |
| RustCrypto | Rust | 411 µs | 410 µs to 414 µs | 1.02 | 1.00 to 1.02 |
| Go standard library | Go | 713 µs | 707 µs to 719 µs | 1.76 | 1.74 to 1.78 |

### ML-DSA-65 verification

`mldsa.65.verify`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mldsa-native | C | 76.7 µs | 75.7 µs to 77.9 µs | 0.66 | 0.65 to 0.67 |
| Zig std.crypto | Zig | 110 µs | 110 µs to 110 µs | 0.95 | 0.93 to 0.95 |
| RustCrypto | Rust | 114 µs | 114 µs to 116 µs | 0.98 | 0.97 to 0.99 |
| **sanguine** | Blood | 116 µs | 116 µs to 118 µs | **1** |  |
| libcrux | Rust | 121 µs | 120 µs to 122 µs | 1.04 | 1.02 to 1.05 |
| integritychain | Rust | 134 µs | 133 µs to 134 µs | 1.15 | 1.13 to 1.16 |
| AWS-LC | C | 134 µs | 132 µs to 135 µs | 1.15 | 1.13 to 1.16 |
| CIRCL | Go | 140 µs | 139 µs to 141 µs | 1.20 | 1.19 to 1.22 |
| Bouncy Castle | Java | 158 µs | 156 µs to 162 µs | 1.36 | 1.34 to 1.39 |
| OpenSSL | C | 167 µs | 166 µs to 169 µs | 1.43 | 1.41 to 1.46 |
| Go standard library | Go | 184 µs | 182 µs to 186 µs | 1.58 | 1.56 to 1.60 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mldsa-native | C and assembly | 32.1 µs | 31.9 µs to 32.2 µs | 0.27 | 0.27 to 0.27 |
| AWS-LC | C and assembly | 46.0 µs | 45.4 µs to 46.8 µs | 0.39 | 0.38 to 0.40 |
| OpenSSL | C and assembly | 51.5 µs | 50.3 µs to 52.4 µs | 0.43 | 0.42 to 0.44 |
| libcrux | Rust | 53.2 µs | 52.7 µs to 54.7 µs | 0.45 | 0.44 to 0.46 |
| CIRCL | Go | 104 µs | 103 µs to 108 µs | 0.87 | 0.86 to 0.90 |
| RustCrypto | Rust | 110 µs | 110 µs to 111 µs | 0.92 | 0.91 to 0.94 |
| **sanguine** | Blood | 119 µs | 117 µs to 120 µs | **1** |  |
| Zig std.crypto | Zig | 176 µs | 176 µs to 177 µs | 1.48 | 1.47 to 1.51 |
| Go standard library | Go | 195 µs | 194 µs to 199 µs | 1.64 | 1.63 to 1.68 |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 289 µs | 285 µs to 292 µs | 0.98 | 0.97 to 0.99 |
| **sanguine** | Blood (WebAssembly) | 295 µs | 293 µs to 298 µs | **1** |  |

### ML-DSA-65 verification, prepared key

`mldsa.65.verify.ready`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 40.0 µs | 39.5 µs to 40.4 µs | 0.34 | 0.34 to 0.35 |
| Zig std.crypto | Zig | 45.9 µs | 45.5 µs to 46.7 µs | 0.40 | 0.39 to 0.40 |
| CIRCL | Go | 64.2 µs | 63.9 µs to 64.8 µs | 0.55 | 0.55 to 0.56 |
| integritychain | Rust | 115 µs | 113 µs to 116 µs | 0.99 | 0.97 to 1.00 |
| **sanguine** | Blood | 116 µs | 116 µs to 117 µs | **1** |  |
| AWS-LC | C | 134 µs | 132 µs to 135 µs | 1.16 | 1.13 to 1.16 |
| Bouncy Castle | Java | 148 µs | 147 µs to 151 µs | 1.28 | 1.26 to 1.30 |
| OpenSSL | C | 154 µs | 154 µs to 155 µs | 1.33 | 1.31 to 1.33 |
| Go standard library | Go | 181 µs | 181 µs to 186 µs | 1.56 | 1.55 to 1.60 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 39.7 µs | 38.7 µs to 39.9 µs | 0.33 | 0.33 to 0.34 |
| CIRCL | Go | 39.8 µs | 39.5 µs to 40.2 µs | 0.34 | 0.33 to 0.34 |
| OpenSSL | C and assembly | 42.5 µs | 42.3 µs to 42.7 µs | 0.36 | 0.35 to 0.36 |
| AWS-LC | C and assembly | 45.5 µs | 45.2 µs to 46.0 µs | 0.38 | 0.38 to 0.39 |
| Zig std.crypto | Zig | 48.8 µs | 48.7 µs to 49.6 µs | 0.41 | 0.41 to 0.42 |
| **sanguine** | Blood | 119 µs | 118 µs to 120 µs | **1** |  |
| Go standard library | Go | 196 µs | 192 µs to 198 µs | 1.65 | 1.62 to 1.67 |

### ML-DSA-87 key generation

`mldsa.87.keygen`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mldsa-native | C | 133 µs | 132 µs to 134 µs | 0.65 | 0.64 to 0.65 |
| libcrux | Rust | 194 µs | 194 µs to 198 µs | 0.95 | 0.94 to 0.96 |
| **sanguine** | Blood | 206 µs | 205 µs to 208 µs | **1** |  |
| Zig std.crypto | Zig | 206 µs | 205 µs to 210 µs | 1.00 | 1.00 to 1.02 |
| RustCrypto | Rust | 222 µs | 219 µs to 224 µs | 1.08 | 1.06 to 1.09 |
| AWS-LC | C | 242 µs | 240 µs to 243 µs | 1.17 | 1.16 to 1.18 |
| Bouncy Castle | Java | 246 µs | 246 µs to 252 µs | 1.20 | 1.19 to 1.23 |
| CIRCL | Go | 254 µs | 252 µs to 257 µs | 1.23 | 1.21 to 1.25 |
| OpenSSL | C | 280 µs | 278 µs to 282 µs | 1.36 | 1.34 to 1.37 |
| integritychain | Rust | 310 µs | 307 µs to 314 µs | 1.51 | 1.49 to 1.53 |
| Go standard library | Go | 370 µs | 365 µs to 375 µs | 1.80 | 1.78 to 1.82 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mldsa-native | C and assembly | 49.8 µs | 49.5 µs to 50.3 µs | 0.23 | 0.23 to 0.24 |
| AWS-LC | C and assembly | 74.3 µs | 73.8 µs to 74.9 µs | 0.35 | 0.35 to 0.35 |
| libcrux | Rust | 85.1 µs | 84.4 µs to 85.9 µs | 0.40 | 0.40 to 0.40 |
| OpenSSL | C and assembly | 85.7 µs | 84.5 µs to 86.4 µs | 0.40 | 0.40 to 0.41 |
| CIRCL | Go | 184 µs | 182 µs to 188 µs | 0.87 | 0.85 to 0.88 |
| **sanguine** | Blood | 213 µs | 213 µs to 214 µs | **1** |  |
| RustCrypto | Rust | 213 µs | 212 µs to 217 µs | 1.00 | 1.00 to 1.02 |
| Zig std.crypto | Zig | 327 µs | 326 µs to 330 µs | 1.54 | 1.53 to 1.55 |
| Go standard library | Go | 397 µs | 395 µs to 401 µs | 1.86 | 1.85 to 1.88 |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 460 µs | 453 µs to 470 µs | 0.92 | 0.90 to 0.94 |
| **sanguine** | Blood (WebAssembly) | 501 µs | 500 µs to 510 µs | **1** |  |

### ML-DSA-87 signing

`mldsa.87.sign`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mldsa-native | C | 320 µs | 316 µs to 323 µs | 0.58 | 0.57 to 0.59 |
| AWS-LC | C | 491 µs | 485 µs to 496 µs | 0.89 | 0.87 to 0.90 |
| libcrux | Rust | 529 µs | 524 µs to 532 µs | 0.96 | 0.94 to 0.97 |
| **sanguine** | Blood | 553 µs | 547 µs to 560 µs | **1** |  |
| Zig std.crypto | Zig | 567 µs | 561 µs to 570 µs | 1.03 | 1.01 to 1.03 |
| RustCrypto | Rust | 642 µs | 638 µs to 652 µs | 1.16 | 1.14 to 1.18 |
| integritychain | Rust | 644 µs | 637 µs to 652 µs | 1.16 | 1.16 to 1.17 |
| CIRCL | Go | 735 µs | 731 µs to 738 µs | 1.33 | 1.31 to 1.35 |
| OpenSSL | C | 1.01 ms | 992 µs to 1.01 ms | 1.82 | 1.80 to 1.83 |
| Bouncy Castle | Java | 1.08 ms | 1.00 ms to 1.09 ms | 1.96 | 1.83 to 1.97 |
| Go standard library | Go | 1.30 ms | 1.26 ms to 1.33 ms | 2.35 | 2.31 to 2.41 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mldsa-native | C and assembly | 130 µs | 129 µs to 131 µs | 0.24 | 0.23 to 0.24 |
| AWS-LC | C and assembly | 173 µs | 171 µs to 176 µs | 0.31 | 0.31 to 0.32 |
| libcrux | Rust | 239 µs | 236 µs to 241 µs | 0.44 | 0.43 to 0.44 |
| OpenSSL | C and assembly | 350 µs | 348 µs to 355 µs | 0.64 | 0.63 to 0.65 |
| CIRCL | Go | 483 µs | 477 µs to 484 µs | 0.88 | 0.87 to 0.88 |
| **sanguine** | Blood | 548 µs | 547 µs to 557 µs | **1** |  |
| RustCrypto | Rust | 637 µs | 627 µs to 643 µs | 1.16 | 1.14 to 1.17 |
| Zig std.crypto | Zig | 752 µs | 742 µs to 765 µs | 1.37 | 1.35 to 1.40 |
| Go standard library | Go | 1.32 ms | 1.31 ms to 1.33 ms | 2.41 | 2.36 to 2.43 |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 1.18 ms | 1.17 ms to 1.27 ms | 0.89 | 0.87 to 0.96 |
| **sanguine** | Blood (WebAssembly) | 1.33 ms | 1.32 ms to 1.34 ms | **1** |  |

### ML-DSA-87 signing, prepared key

`mldsa.87.sign.ready`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| Zig std.crypto | Zig | 429 µs | 425 µs to 433 µs | 0.77 | 0.76 to 0.79 |
| RustCrypto | Rust | 501 µs | 495 µs to 505 µs | 0.90 | 0.89 to 0.92 |
| **sanguine** | Blood | 554 µs | 549 µs to 561 µs | **1** |  |
| CIRCL | Go | 555 µs | 547 µs to 559 µs | 1.00 | 0.98 to 1.01 |
| integritychain | Rust | 598 µs | 596 µs to 604 µs | 1.08 | 1.06 to 1.10 |
| OpenSSL | C | 748 µs | 741 µs to 756 µs | 1.35 | 1.34 to 1.36 |
| Bouncy Castle | Java | 787 µs | 774 µs to 798 µs | 1.42 | 1.40 to 1.43 |
| Go standard library | Go | 894 µs | 892 µs to 903 µs | 1.61 | 1.59 to 1.63 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| OpenSSL | C and assembly | 275 µs | 275 µs to 279 µs | 0.50 | 0.49 to 0.51 |
| CIRCL | Go | 361 µs | 360 µs to 365 µs | 0.66 | 0.65 to 0.67 |
| Zig std.crypto | Zig | 492 µs | 491 µs to 502 µs | 0.90 | 0.88 to 0.92 |
| RustCrypto | Rust | 493 µs | 491 µs to 507 µs | 0.90 | 0.88 to 0.93 |
| **sanguine** | Blood | 548 µs | 543 µs to 557 µs | **1** |  |
| Go standard library | Go | 906 µs | 906 µs to 921 µs | 1.65 | 1.63 to 1.69 |

### ML-DSA-87 verification

`mldsa.87.verify`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mldsa-native | C | 130 µs | 129 µs to 130 µs | 0.66 | 0.66 to 0.66 |
| RustCrypto | Rust | 186 µs | 186 µs to 190 µs | 0.95 | 0.94 to 0.97 |
| Zig std.crypto | Zig | 187 µs | 186 µs to 189 µs | 0.95 | 0.94 to 0.96 |
| libcrux | Rust | 196 µs | 196 µs to 197 µs | 1.00 | 0.99 to 1.01 |
| **sanguine** | Blood | 196 µs | 195 µs to 197 µs | **1** |  |
| integritychain | Rust | 220 µs | 219 µs to 222 µs | 1.12 | 1.11 to 1.13 |
| CIRCL | Go | 229 µs | 226 µs to 239 µs | 1.16 | 1.15 to 1.22 |
| AWS-LC | C | 233 µs | 231 µs to 235 µs | 1.18 | 1.17 to 1.20 |
| Bouncy Castle | Java | 259 µs | 258 µs to 262 µs | 1.32 | 1.31 to 1.34 |
| OpenSSL | C | 278 µs | 275 µs to 279 µs | 1.42 | 1.40 to 1.42 |
| Go standard library | Go | 294 µs | 291 µs to 297 µs | 1.49 | 1.48 to 1.51 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mldsa-native | C and assembly | 48.4 µs | 48.1 µs to 48.7 µs | 0.24 | 0.24 to 0.24 |
| AWS-LC | C and assembly | 73.3 µs | 73.2 µs to 74.0 µs | 0.37 | 0.36 to 0.37 |
| OpenSSL | C and assembly | 76.9 µs | 75.7 µs to 79.1 µs | 0.39 | 0.38 to 0.40 |
| libcrux | Rust | 87.1 µs | 85.4 µs to 88.8 µs | 0.44 | 0.43 to 0.44 |
| CIRCL | Go | 170 µs | 168 µs to 178 µs | 0.85 | 0.83 to 0.89 |
| RustCrypto | Rust | 179 µs | 178 µs to 183 µs | 0.90 | 0.87 to 0.91 |
| **sanguine** | Blood | 200 µs | 199 µs to 204 µs | **1** |  |
| Zig std.crypto | Zig | 302 µs | 301 µs to 304 µs | 1.51 | 1.48 to 1.52 |
| Go standard library | Go | 319 µs | 315 µs to 321 µs | 1.60 | 1.57 to 1.61 |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 469 µs | 458 µs to 483 µs | 0.94 | 0.92 to 0.96 |
| **sanguine** | Blood (WebAssembly) | 501 µs | 497 µs to 502 µs | **1** |  |

### ML-DSA-87 verification, prepared key

`mldsa.87.verify.ready`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 53.9 µs | 53.5 µs to 54.2 µs | 0.28 | 0.27 to 0.28 |
| Zig std.crypto | Zig | 69.2 µs | 68.8 µs to 69.9 µs | 0.35 | 0.35 to 0.36 |
| CIRCL | Go | 92.5 µs | 91.8 µs to 93.3 µs | 0.47 | 0.47 to 0.48 |
| **sanguine** | Blood | 195 µs | 195 µs to 196 µs | **1** |  |
| integritychain | Rust | 197 µs | 195 µs to 200 µs | 1.01 | 1.00 to 1.02 |
| AWS-LC | C | 231 µs | 230 µs to 233 µs | 1.18 | 1.18 to 1.19 |
| Bouncy Castle | Java | 246 µs | 244 µs to 249 µs | 1.26 | 1.24 to 1.28 |
| OpenSSL | C | 259 µs | 258 µs to 262 µs | 1.33 | 1.32 to 1.34 |
| Go standard library | Go | 294 µs | 293 µs to 297 µs | 1.51 | 1.50 to 1.52 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 53.4 µs | 53.0 µs to 54.2 µs | 0.27 | 0.26 to 0.27 |
| CIRCL | Go | 59.7 µs | 59.4 µs to 60.0 µs | 0.30 | 0.30 to 0.30 |
| OpenSSL | C and assembly | 66.0 µs | 65.4 µs to 66.7 µs | 0.33 | 0.33 to 0.34 |
| Zig std.crypto | Zig | 72.7 µs | 71.9 µs to 73.3 µs | 0.37 | 0.36 to 0.37 |
| AWS-LC | C and assembly | 73.4 µs | 72.6 µs to 73.7 µs | 0.37 | 0.36 to 0.37 |
| **sanguine** | Blood | 199 µs | 197 µs to 201 µs | **1** |  |
| Go standard library | Go | 317 µs | 315 µs to 319 µs | 1.59 | 1.58 to 1.61 |

### ML-KEM-512 decapsulation

`mlkem.512.decaps`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mlkem-native | C | 19.0 µs | 18.8 µs to 19.1 µs | 0.64 | 0.62 to 0.65 |
| libcrux | Rust | 27.3 µs | 27.2 µs to 27.4 µs | 0.93 | 0.89 to 0.94 |
| **sanguine** | Blood | 29.5 µs | 29.1 µs to 30.5 µs | **1** |  |
| AWS-LC | C | 30.9 µs | 30.7 µs to 31.5 µs | 1.05 | 1.03 to 1.07 |
| Zig std.crypto | Zig | 32.0 µs | 31.8 µs to 32.2 µs | 1.09 | 1.05 to 1.09 |
| CIRCL | Go | 44.0 µs | 43.6 µs to 45.0 µs | 1.49 | 1.44 to 1.53 |
| Bouncy Castle | Java | 48.1 µs | 47.5 µs to 48.4 µs | 1.63 | 1.58 to 1.66 |
| integritychain | Rust | 51.6 µs | 51.0 µs to 52.4 µs | 1.75 | 1.69 to 1.78 |
| OpenSSL | C | 85.3 µs | 84.8 µs to 86.8 µs | 2.89 | 2.80 to 2.95 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mlkem-native | C and assembly | 8.55 µs | 8.53 µs to 8.62 µs | 0.31 | 0.30 to 0.31 |
| AWS-LC | C and assembly | 11.0 µs | 11.0 µs to 11.2 µs | 0.40 | 0.39 to 0.40 |
| RustCrypto | Rust | 12.3 µs | 12.2 µs to 12.4 µs | 0.44 | 0.43 to 0.45 |
| libcrux | Rust | 15.5 µs | 15.3 µs to 15.5 µs | 0.56 | 0.55 to 0.56 |
| **sanguine** | Blood | 27.9 µs | 27.8 µs to 28.2 µs | **1** |  |
| CIRCL | Go | 28.3 µs | 27.9 µs to 28.7 µs | 1.01 | 1.00 to 1.02 |
| Zig std.crypto | Zig | 39.1 µs | 39.0 µs to 39.5 µs | 1.40 | 1.40 to 1.42 |
| OpenSSL | C and assembly | 70.8 µs | 70.6 µs to 72.3 µs | 2.54 | 2.51 to 2.59 |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| **sanguine** | Blood (WebAssembly) | 70.5 µs | 69.5 µs to 71.3 µs | **1** |  |
| @noble/post-quantum | JavaScript | 75.0 µs | 72.9 µs to 77.0 µs | 1.06 | 1.05 to 1.09 |
| mlkem | JavaScript | 176 µs | 171 µs to 176 µs | 2.49 | 2.47 to 2.50 |

### ML-KEM-512 decapsulation, prepared key

`mlkem.512.decaps.ready`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| libcrux | Rust | 19.3 µs | 19.2 µs to 19.4 µs | 0.70 | 0.70 to 0.72 |
| Zig std.crypto | Zig | 23.9 µs | 23.6 µs to 24.0 µs | 0.87 | 0.86 to 0.89 |
| OpenSSL | C | 25.8 µs | 25.5 µs to 26.1 µs | 0.94 | 0.93 to 0.96 |
| **sanguine** | Blood | 27.3 µs | 27.0 µs to 27.7 µs | **1** |  |
| AWS-LC | C | 30.5 µs | 30.3 µs to 31.1 µs | 1.12 | 1.10 to 1.14 |
| CIRCL | Go | 32.2 µs | 32.1 µs to 32.5 µs | 1.18 | 1.16 to 1.19 |
| Bouncy Castle | Java | 42.9 µs | 42.2 µs to 43.1 µs | 1.57 | 1.52 to 1.59 |
| integritychain | Rust | 47.3 µs | 47.0 µs to 48.0 µs | 1.73 | 1.71 to 1.77 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 7.40 µs | 7.35 µs to 7.61 µs | 0.29 | 0.28 to 0.30 |
| libcrux | Rust | 8.17 µs | 8.14 µs to 8.26 µs | 0.32 | 0.31 to 0.33 |
| AWS-LC | C and assembly | 10.8 µs | 10.7 µs to 10.8 µs | 0.42 | 0.41 to 0.43 |
| CIRCL | Go | 17.0 µs | 17.0 µs to 17.2 µs | 0.67 | 0.65 to 0.68 |
| OpenSSL | C and assembly | 22.7 µs | 22.6 µs to 23.0 µs | 0.89 | 0.87 to 0.90 |
| **sanguine** | Blood | 25.5 µs | 25.2 µs to 26.1 µs | **1** |  |
| Zig std.crypto | Zig | 27.5 µs | 27.3 µs to 27.9 µs | 1.08 | 1.05 to 1.10 |

### ML-KEM-512 encapsulation

`mlkem.512.encaps`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mlkem-native | C | 15.9 µs | 15.8 µs to 15.9 µs | 0.70 | 0.70 to 0.71 |
| libcrux | Rust | 21.6 µs | 21.5 µs to 22.0 µs | 0.95 | 0.95 to 0.97 |
| **sanguine** | Blood | 22.6 µs | 22.5 µs to 22.7 µs | **1** |  |
| Zig std.crypto | Zig | 25.1 µs | 25.1 µs to 25.2 µs | 1.11 | 1.10 to 1.12 |
| AWS-LC | C | 25.5 µs | 25.3 µs to 25.7 µs | 1.13 | 1.12 to 1.14 |
| OpenSSL | C | 31.3 µs | 31.1 µs to 31.5 µs | 1.38 | 1.38 to 1.40 |
| CIRCL | Go | 32.2 µs | 31.7 µs to 32.4 µs | 1.42 | 1.39 to 1.43 |
| Bouncy Castle | Java | 33.8 µs | 33.6 µs to 34.0 µs | 1.49 | 1.48 to 1.50 |
| integritychain | Rust | 36.1 µs | 35.9 µs to 37.0 µs | 1.60 | 1.59 to 1.64 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mlkem-native | C and assembly | 6.36 µs | 6.33 µs to 6.42 µs | 0.29 | 0.29 to 0.29 |
| AWS-LC | C and assembly | 8.52 µs | 8.42 µs to 8.77 µs | 0.39 | 0.38 to 0.40 |
| RustCrypto | Rust | 9.00 µs | 8.93 µs to 9.05 µs | 0.41 | 0.40 to 0.42 |
| libcrux | Rust | 13.5 µs | 13.4 µs to 13.8 µs | 0.62 | 0.61 to 0.63 |
| **sanguine** | Blood | 21.7 µs | 21.7 µs to 22.2 µs | **1** |  |
| CIRCL | Go | 22.1 µs | 22.1 µs to 22.4 µs | 1.02 | 1.00 to 1.03 |
| OpenSSL | C and assembly | 24.2 µs | 24.1 µs to 24.4 µs | 1.11 | 1.09 to 1.12 |
| Zig std.crypto | Zig | 32.7 µs | 32.5 µs to 33.1 µs | 1.50 | 1.47 to 1.52 |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| **sanguine** | Blood (WebAssembly) | 54.5 µs | 54.3 µs to 55.8 µs | **1** |  |
| @noble/post-quantum | JavaScript | 55.1 µs | 54.7 µs to 56.8 µs | 1.01 | 0.99 to 1.04 |
| mlkem | JavaScript | 126 µs | 124 µs to 128 µs | 2.31 | 2.25 to 2.33 |

### ML-KEM-512 encapsulation, prepared key

`mlkem.512.encaps.ready`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| libcrux | Rust | 12.6 µs | 12.5 µs to 12.7 µs | 0.57 | 0.56 to 0.58 |
| Zig std.crypto | Zig | 16.0 µs | 16.0 µs to 16.1 µs | 0.72 | 0.71 to 0.73 |
| OpenSSL | C | 16.2 µs | 15.9 µs to 16.3 µs | 0.73 | 0.72 to 0.74 |
| CIRCL | Go | 21.2 µs | 21.2 µs to 22.0 µs | 0.96 | 0.95 to 1.00 |
| **sanguine** | Blood | 22.2 µs | 21.9 µs to 22.5 µs | **1** |  |
| AWS-LC | C | 25.3 µs | 25.3 µs to 25.8 µs | 1.14 | 1.13 to 1.16 |
| Bouncy Castle | Java | 33.4 µs | 33.3 µs to 34.7 µs | 1.50 | 1.49 to 1.56 |
| integritychain | Rust | 34.6 µs | 34.2 µs to 34.8 µs | 1.56 | 1.54 to 1.58 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 4.47 µs | 4.42 µs to 4.50 µs | 0.21 | 0.20 to 0.21 |
| libcrux | Rust | 5.24 µs | 5.19 µs to 5.27 µs | 0.25 | 0.24 to 0.25 |
| AWS-LC | C and assembly | 8.37 µs | 8.25 µs to 8.43 µs | 0.40 | 0.38 to 0.40 |
| CIRCL | Go | 11.4 µs | 11.2 µs to 11.6 µs | 0.54 | 0.51 to 0.55 |
| OpenSSL | C and assembly | 14.0 µs | 13.9 µs to 14.1 µs | 0.66 | 0.63 to 0.67 |
| Zig std.crypto | Zig | 18.1 µs | 17.9 µs to 18.2 µs | 0.85 | 0.82 to 0.86 |
| **sanguine** | Blood | 21.1 µs | 21.0 µs to 22.1 µs | **1** |  |

### ML-KEM-512 key generation

`mlkem.512.keygen`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mlkem-native | C | 12.9 µs | 12.8 µs to 12.9 µs | 0.69 | 0.68 to 0.70 |
| libcrux | Rust | 16.0 µs | 16.0 µs to 16.2 µs | 0.86 | 0.85 to 0.87 |
| **sanguine** | Blood | 18.7 µs | 18.5 µs to 18.9 µs | **1** |  |
| Zig std.crypto | Zig | 20.3 µs | 20.2 µs to 20.4 µs | 1.08 | 1.07 to 1.10 |
| AWS-LC | C | 22.1 µs | 22.1 µs to 22.5 µs | 1.18 | 1.17 to 1.21 |
| CIRCL | Go | 27.0 µs | 26.4 µs to 27.3 µs | 1.44 | 1.42 to 1.47 |
| OpenSSL | C | 28.7 µs | 28.5 µs to 29.7 µs | 1.53 | 1.51 to 1.59 |
| integritychain | Rust | 29.1 µs | 28.8 µs to 29.2 µs | 1.55 | 1.53 to 1.56 |
| Bouncy Castle | Java | 32.4 µs | 32.0 µs to 32.7 µs | 1.73 | 1.70 to 1.76 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mlkem-native | C and assembly | 5.30 µs | 5.29 µs to 5.32 µs | 0.29 | 0.29 to 0.29 |
| AWS-LC | C and assembly | 7.41 µs | 7.33 µs to 7.46 µs | 0.41 | 0.40 to 0.41 |
| RustCrypto | Rust | 8.53 µs | 8.45 µs to 8.65 µs | 0.47 | 0.46 to 0.48 |
| libcrux | Rust | 12.2 µs | 12.1 µs to 12.3 µs | 0.67 | 0.66 to 0.68 |
| **sanguine** | Blood | 18.1 µs | 18.0 µs to 18.3 µs | **1** |  |
| CIRCL | Go | 20.4 µs | 20.2 µs to 20.6 µs | 1.12 | 1.11 to 1.14 |
| OpenSSL | C and assembly | 21.5 µs | 21.3 µs to 21.6 µs | 1.19 | 1.17 to 1.20 |
| Zig std.crypto | Zig | 28.7 µs | 28.6 µs to 29.2 µs | 1.58 | 1.57 to 1.60 |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| **sanguine** | Blood (WebAssembly) | 47.4 µs | 46.4 µs to 48.0 µs | **1** |  |
| @noble/post-quantum | JavaScript | 50.3 µs | 49.9 µs to 51.1 µs | 1.06 | 1.04 to 1.09 |
| mlkem | JavaScript | 91.2 µs | 88.4 µs to 93.2 µs | 1.92 | 1.86 to 1.97 |

### ML-KEM-768 decapsulation

`mlkem.768.decaps`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mlkem-native | C | 28.7 µs | 28.6 µs to 29.1 µs | 0.63 | 0.63 to 0.63 |
| libcrux | Rust | 40.9 µs | 40.3 µs to 41.1 µs | 0.90 | 0.88 to 0.91 |
| **sanguine** | Blood | 45.6 µs | 45.2 µs to 46.0 µs | **1** |  |
| AWS-LC | C | 47.9 µs | 47.4 µs to 48.1 µs | 1.05 | 1.04 to 1.06 |
| Zig std.crypto | Zig | 48.6 µs | 48.5 µs to 48.8 µs | 1.07 | 1.05 to 1.08 |
| CIRCL | Go | 69.0 µs | 67.8 µs to 70.1 µs | 1.51 | 1.48 to 1.55 |
| Bouncy Castle | Java | 72.1 µs | 71.1 µs to 73.0 µs | 1.58 | 1.56 to 1.61 |
| integritychain | Rust | 78.3 µs | 77.7 µs to 78.7 µs | 1.72 | 1.71 to 1.73 |
| Go standard library | Go | 115 µs | 114 µs to 117 µs | 2.52 | 2.49 to 2.55 |
| OpenSSL | C | 127 µs | 125 µs to 128 µs | 2.78 | 2.73 to 2.82 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mlkem-native | C and assembly | 13.2 µs | 13.1 µs to 13.2 µs | 0.31 | 0.30 to 0.31 |
| AWS-LC | C and assembly | 17.3 µs | 17.1 µs to 17.4 µs | 0.40 | 0.40 to 0.40 |
| RustCrypto | Rust | 18.9 µs | 18.6 µs to 19.2 µs | 0.44 | 0.43 to 0.44 |
| libcrux | Rust | 20.8 µs | 20.6 µs to 20.9 µs | 0.48 | 0.47 to 0.49 |
| Graviola | Rust | 20.9 µs | 20.8 µs to 21.0 µs | 0.48 | 0.48 to 0.49 |
| **sanguine** | Blood | 43.1 µs | 42.5 µs to 43.5 µs | **1** |  |
| CIRCL | Go | 45.2 µs | 44.8 µs to 45.4 µs | 1.05 | 1.03 to 1.06 |
| Zig std.crypto | Zig | 62.2 µs | 61.7 µs to 62.5 µs | 1.44 | 1.42 to 1.45 |
| OpenSSL | C and assembly | 108 µs | 105 µs to 109 µs | 2.51 | 2.44 to 2.52 |
| Go standard library | Go | 120 µs | 118 µs to 122 µs | 2.77 | 2.72 to 2.83 |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mlkem-wasm | C (WebAssembly) | 106 µs | 105 µs to 107 µs | 0.96 | 0.94 to 0.97 |
| **sanguine** | Blood (WebAssembly) | 111 µs | 109 µs to 112 µs | **1** |  |
| @noble/post-quantum | JavaScript | 113 µs | 113 µs to 115 µs | 1.02 | 1.01 to 1.04 |
| mlkem | JavaScript | 249 µs | 246 µs to 252 µs | 2.25 | 2.22 to 2.30 |

### ML-KEM-768 decapsulation, prepared key

`mlkem.768.decaps.ready`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| libcrux | Rust | 25.4 µs | 25.2 µs to 25.5 µs | 0.60 | 0.60 to 0.61 |
| Zig std.crypto | Zig | 32.9 µs | 32.8 µs to 33.1 µs | 0.78 | 0.77 to 0.79 |
| OpenSSL | C | 36.2 µs | 35.8 µs to 36.7 µs | 0.86 | 0.84 to 0.87 |
| **sanguine** | Blood | 42.2 µs | 41.9 µs to 42.5 µs | **1** |  |
| AWS-LC | C | 47.2 µs | 47.1 µs to 47.4 µs | 1.12 | 1.11 to 1.13 |
| CIRCL | Go | 47.5 µs | 46.1 µs to 48.3 µs | 1.13 | 1.09 to 1.14 |
| Go standard library | Go | 63.3 µs | 62.5 µs to 64.5 µs | 1.50 | 1.47 to 1.53 |
| Bouncy Castle | Java | 66.6 µs | 66.0 µs to 67.3 µs | 1.58 | 1.56 to 1.59 |
| integritychain | Rust | 72.0 µs | 71.6 µs to 72.4 µs | 1.71 | 1.69 to 1.72 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 9.28 µs | 9.21 µs to 9.41 µs | 0.23 | 0.23 to 0.24 |
| libcrux | Rust | 9.98 µs | 9.84 µs to 10.1 µs | 0.25 | 0.25 to 0.26 |
| AWS-LC | C and assembly | 16.8 µs | 16.7 µs to 17.0 µs | 0.42 | 0.42 to 0.43 |
| CIRCL | Go | 23.2 µs | 23.2 µs to 23.6 µs | 0.59 | 0.58 to 0.60 |
| OpenSSL | C and assembly | 33.0 µs | 32.6 µs to 33.3 µs | 0.83 | 0.82 to 0.85 |
| Zig std.crypto | Zig | 37.6 µs | 37.4 µs to 38.3 µs | 0.95 | 0.94 to 0.97 |
| **sanguine** | Blood | 39.6 µs | 39.1 µs to 40.0 µs | **1** |  |
| Go standard library | Go | 64.1 µs | 63.8 µs to 65.7 µs | 1.62 | 1.60 to 1.67 |

### ML-KEM-768 encapsulation

`mlkem.768.encaps`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mlkem-native | C | 24.8 µs | 24.6 µs to 24.9 µs | 0.69 | 0.68 to 0.69 |
| libcrux | Rust | 33.6 µs | 33.5 µs to 34.0 µs | 0.93 | 0.92 to 0.94 |
| **sanguine** | Blood | 36.0 µs | 35.9 µs to 36.4 µs | **1** |  |
| Zig std.crypto | Zig | 39.9 µs | 39.7 µs to 40.0 µs | 1.11 | 1.09 to 1.11 |
| AWS-LC | C | 40.1 µs | 40.0 µs to 40.4 µs | 1.11 | 1.10 to 1.12 |
| OpenSSL | C | 50.1 µs | 49.8 µs to 50.4 µs | 1.39 | 1.37 to 1.40 |
| CIRCL | Go | 53.2 µs | 52.5 µs to 53.5 µs | 1.48 | 1.46 to 1.49 |
| Bouncy Castle | Java | 54.2 µs | 53.4 µs to 55.3 µs | 1.51 | 1.47 to 1.53 |
| integritychain | Rust | 56.8 µs | 56.5 µs to 57.8 µs | 1.58 | 1.55 to 1.61 |
| Go standard library | Go | 79.7 µs | 78.8 µs to 80.0 µs | 2.21 | 2.17 to 2.22 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mlkem-native | C and assembly | 9.85 µs | 9.75 µs to 9.93 µs | 0.28 | 0.28 to 0.29 |
| Graviola | Rust | 12.5 µs | 12.4 µs to 12.5 µs | 0.36 | 0.35 to 0.36 |
| AWS-LC | C and assembly | 13.8 µs | 13.6 µs to 13.9 µs | 0.40 | 0.39 to 0.40 |
| RustCrypto | Rust | 14.0 µs | 13.8 µs to 14.2 µs | 0.40 | 0.39 to 0.41 |
| libcrux | Rust | 17.8 µs | 17.7 µs to 18.1 µs | 0.51 | 0.50 to 0.53 |
| **sanguine** | Blood | 34.7 µs | 34.2 µs to 35.2 µs | **1** |  |
| CIRCL | Go | 36.5 µs | 36.2 µs to 36.9 µs | 1.05 | 1.04 to 1.07 |
| OpenSSL | C and assembly | 39.1 µs | 39.0 µs to 39.5 µs | 1.13 | 1.11 to 1.15 |
| Zig std.crypto | Zig | 54.1 µs | 53.5 µs to 54.2 µs | 1.56 | 1.53 to 1.58 |
| Go standard library | Go | 85.7 µs | 85.5 µs to 89.4 µs | 2.47 | 2.43 to 2.57 |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mlkem-wasm (randomised) | C (WebAssembly) | 54.6 µs | 54.1 µs to 54.8 µs | 0.62 | 0.60 to 0.63 |
| @noble/post-quantum | JavaScript | 86.9 µs | 86.3 µs to 88.9 µs | 0.98 | 0.96 to 1.02 |
| **sanguine** | Blood (WebAssembly) | 88.3 µs | 86.7 µs to 90.5 µs | **1** |  |
| mlkem | JavaScript | 187 µs | 180 µs to 191 µs | 2.12 | 2.08 to 2.20 |

### ML-KEM-768 encapsulation, prepared key

`mlkem.768.encaps.ready`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| libcrux | Rust | 17.1 µs | 17.0 µs to 17.2 µs | 0.48 | 0.48 to 0.49 |
| Zig std.crypto | Zig | 22.4 µs | 22.2 µs to 22.5 µs | 0.63 | 0.63 to 0.64 |
| OpenSSL | C | 22.8 µs | 22.7 µs to 23.1 µs | 0.64 | 0.64 to 0.66 |
| CIRCL | Go | 32.5 µs | 32.0 µs to 33.0 µs | 0.92 | 0.90 to 0.93 |
| **sanguine** | Blood | 35.4 µs | 35.2 µs to 35.6 µs | **1** |  |
| AWS-LC | C | 39.8 µs | 39.6 µs to 40.4 µs | 1.12 | 1.12 to 1.15 |
| Bouncy Castle | Java | 53.4 µs | 53.0 µs to 54.8 µs | 1.51 | 1.49 to 1.55 |
| integritychain | Rust | 53.7 µs | 53.2 µs to 54.8 µs | 1.52 | 1.51 to 1.55 |
| Go standard library | Go | 61.8 µs | 61.1 µs to 62.6 µs | 1.74 | 1.73 to 1.77 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 4.94 µs | 4.87 µs to 5.04 µs | 0.14 | 0.14 to 0.15 |
| libcrux | Rust | 5.65 µs | 5.63 µs to 5.72 µs | 0.17 | 0.16 to 0.17 |
| Graviola | Rust | 11.3 µs | 11.3 µs to 11.4 µs | 0.33 | 0.33 to 0.34 |
| AWS-LC | C and assembly | 13.4 µs | 13.3 µs to 13.6 µs | 0.39 | 0.39 to 0.40 |
| CIRCL | Go | 15.6 µs | 15.5 µs to 15.9 µs | 0.46 | 0.45 to 0.47 |
| OpenSSL | C and assembly | 20.9 µs | 20.7 µs to 21.3 µs | 0.61 | 0.60 to 0.63 |
| Zig std.crypto | Zig | 24.5 µs | 24.3 µs to 24.8 µs | 0.72 | 0.72 to 0.73 |
| **sanguine** | Blood | 34.1 µs | 33.7 µs to 34.3 µs | **1** |  |
| Go standard library | Go | 65.9 µs | 65.1 µs to 66.0 µs | 1.93 | 1.90 to 1.96 |

### ML-KEM-768 key generation

`mlkem.768.keygen`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mlkem-native | C | 21.3 µs | 21.3 µs to 21.5 µs | 0.70 | 0.68 to 0.70 |
| libcrux | Rust | 25.1 µs | 25.0 µs to 25.2 µs | 0.82 | 0.81 to 0.83 |
| **sanguine** | Blood | 30.5 µs | 30.4 µs to 31.1 µs | **1** |  |
| Zig std.crypto | Zig | 33.3 µs | 33.2 µs to 33.5 µs | 1.09 | 1.07 to 1.09 |
| AWS-LC | C | 36.8 µs | 36.5 µs to 37.2 µs | 1.21 | 1.18 to 1.22 |
| CIRCL | Go | 45.8 µs | 45.4 µs to 46.3 µs | 1.50 | 1.46 to 1.52 |
| integritychain | Rust | 47.0 µs | 46.9 µs to 48.1 µs | 1.54 | 1.51 to 1.57 |
| OpenSSL | C | 49.2 µs | 48.5 µs to 49.6 µs | 1.62 | 1.57 to 1.63 |
| Go standard library | Go | 51.9 µs | 51.6 µs to 52.8 µs | 1.70 | 1.66 to 1.72 |
| Bouncy Castle | Java | 53.6 µs | 52.4 µs to 54.9 µs | 1.76 | 1.70 to 1.80 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mlkem-native | C and assembly | 8.91 µs | 8.87 µs to 8.97 µs | 0.30 | 0.29 to 0.30 |
| Graviola | Rust | 9.93 µs | 9.90 µs to 9.98 µs | 0.33 | 0.33 to 0.34 |
| AWS-LC | C and assembly | 12.7 µs | 12.5 µs to 12.9 µs | 0.43 | 0.42 to 0.44 |
| RustCrypto | Rust | 13.3 µs | 13.2 µs to 13.5 µs | 0.45 | 0.44 to 0.46 |
| libcrux | Rust | 15.5 µs | 15.5 µs to 15.8 µs | 0.52 | 0.51 to 0.53 |
| **sanguine** | Blood | 29.7 µs | 29.4 µs to 30.2 µs | **1** |  |
| OpenSSL | C and assembly | 33.1 µs | 32.6 µs to 33.5 µs | 1.11 | 1.10 to 1.13 |
| CIRCL | Go | 34.5 µs | 34.2 µs to 36.1 µs | 1.16 | 1.13 to 1.21 |
| Zig std.crypto | Zig | 47.1 µs | 47.0 µs to 47.4 µs | 1.59 | 1.57 to 1.61 |
| Go standard library | Go | 55.4 µs | 54.8 µs to 56.6 µs | 1.87 | 1.82 to 1.92 |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mlkem-wasm | C (WebAssembly) | 48.2 µs | 47.6 µs to 49.1 µs | 0.63 | 0.61 to 0.64 |
| **sanguine** | Blood (WebAssembly) | 76.7 µs | 76.4 µs to 78.2 µs | **1** |  |
| @noble/post-quantum | JavaScript | 79.3 µs | 77.3 µs to 79.9 µs | 1.03 | 1.01 to 1.04 |
| mlkem | JavaScript | 140 µs | 139 µs to 142 µs | 1.82 | 1.79 to 1.84 |

### ML-KEM-1024 decapsulation

`mlkem.1024.decaps`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mlkem-native | C | 42.1 µs | 41.9 µs to 42.7 µs | 0.63 | 0.62 to 0.64 |
| libcrux | Rust | 58.1 µs | 57.9 µs to 58.9 µs | 0.87 | 0.85 to 0.89 |
| **sanguine** | Blood | 66.5 µs | 65.7 µs to 68.3 µs | **1** |  |
| AWS-LC | C | 69.4 µs | 69.0 µs to 70.5 µs | 1.04 | 1.02 to 1.06 |
| Zig std.crypto | Zig | 71.1 µs | 71.0 µs to 71.3 µs | 1.07 | 1.04 to 1.08 |
| CIRCL | Go | 97.3 µs | 96.5 µs to 98.6 µs | 1.46 | 1.44 to 1.49 |
| Bouncy Castle | Java | 103 µs | 103 µs to 107 µs | 1.55 | 1.52 to 1.60 |
| integritychain | Rust | 110 µs | 109 µs to 111 µs | 1.65 | 1.62 to 1.69 |
| Go standard library | Go | 178 µs | 177 µs to 181 µs | 2.68 | 2.61 to 2.75 |
| OpenSSL | C | 179 µs | 179 µs to 180 µs | 2.70 | 2.63 to 2.73 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mlkem-native | C and assembly | 17.9 µs | 17.8 µs to 18.0 µs | 0.29 | 0.28 to 0.29 |
| AWS-LC | C and assembly | 24.5 µs | 24.3 µs to 24.7 µs | 0.39 | 0.38 to 0.39 |
| RustCrypto | Rust | 26.4 µs | 26.1 µs to 26.7 µs | 0.42 | 0.41 to 0.43 |
| libcrux | Rust | 28.7 µs | 28.5 µs to 28.9 µs | 0.46 | 0.45 to 0.46 |
| **sanguine** | Blood | 62.5 µs | 62.0 µs to 64.0 µs | **1** |  |
| CIRCL | Go | 65.7 µs | 65.1 µs to 66.4 µs | 1.05 | 1.03 to 1.06 |
| Zig std.crypto | Zig | 93.4 µs | 93.0 µs to 93.9 µs | 1.50 | 1.46 to 1.51 |
| OpenSSL | C and assembly | 151 µs | 149 µs to 153 µs | 2.42 | 2.35 to 2.47 |
| Go standard library | Go | 186 µs | 183 µs to 188 µs | 2.97 | 2.89 to 3.02 |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| **sanguine** | Blood (WebAssembly) | 160 µs | 160 µs to 164 µs | **1** |  |
| @noble/post-quantum | JavaScript | 163 µs | 161 µs to 164 µs | 1.01 | 0.99 to 1.02 |
| mlkem | JavaScript | 380 µs | 375 µs to 384 µs | 2.37 | 2.30 to 2.40 |

### ML-KEM-1024 decapsulation, prepared key

`mlkem.1024.decaps.ready`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| libcrux | Rust | 33.5 µs | 33.0 µs to 33.8 µs | 0.54 | 0.54 to 0.55 |
| Zig std.crypto | Zig | 45.2 µs | 45.1 µs to 45.4 µs | 0.73 | 0.72 to 0.74 |
| OpenSSL | C | 50.1 µs | 49.1 µs to 50.3 µs | 0.81 | 0.79 to 0.81 |
| **sanguine** | Blood | 61.8 µs | 61.6 µs to 62.4 µs | **1** |  |
| CIRCL | Go | 62.7 µs | 62.4 µs to 63.1 µs | 1.01 | 1.00 to 1.03 |
| AWS-LC | C | 69.1 µs | 68.9 µs to 69.7 µs | 1.12 | 1.11 to 1.13 |
| Bouncy Castle | Java | 96.1 µs | 95.3 µs to 97.1 µs | 1.55 | 1.53 to 1.57 |
| Go standard library | Go | 99.8 µs | 98.7 µs to 101 µs | 1.61 | 1.59 to 1.63 |
| integritychain | Rust | 103 µs | 102 µs to 104 µs | 1.66 | 1.64 to 1.68 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 12.7 µs | 12.6 µs to 12.8 µs | 0.22 | 0.22 to 0.22 |
| libcrux | Rust | 14.1 µs | 14.0 µs to 14.3 µs | 0.24 | 0.24 to 0.25 |
| AWS-LC | C and assembly | 24.1 µs | 23.8 µs to 24.3 µs | 0.41 | 0.41 to 0.42 |
| CIRCL | Go | 30.4 µs | 30.3 µs to 30.6 µs | 0.52 | 0.52 to 0.53 |
| OpenSSL | C and assembly | 45.4 µs | 44.9 µs to 45.5 µs | 0.78 | 0.77 to 0.78 |
| Zig std.crypto | Zig | 51.3 µs | 51.1 µs to 51.7 µs | 0.88 | 0.87 to 0.89 |
| **sanguine** | Blood | 58.4 µs | 57.7 µs to 58.9 µs | **1** |  |
| Go standard library | Go | 101 µs | 100 µs to 103 µs | 1.73 | 1.71 to 1.79 |

### ML-KEM-1024 encapsulation

`mlkem.1024.encaps`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mlkem-native | C | 36.7 µs | 36.5 µs to 36.9 µs | 0.68 | 0.67 to 0.68 |
| libcrux | Rust | 50.0 µs | 49.2 µs to 50.4 µs | 0.93 | 0.91 to 0.93 |
| **sanguine** | Blood | 54.0 µs | 53.9 µs to 54.8 µs | **1** |  |
| Zig std.crypto | Zig | 59.7 µs | 59.4 µs to 59.9 µs | 1.11 | 1.09 to 1.11 |
| AWS-LC | C | 59.8 µs | 59.5 µs to 60.6 µs | 1.11 | 1.09 to 1.12 |
| OpenSSL | C | 77.6 µs | 76.9 µs to 78.5 µs | 1.44 | 1.41 to 1.45 |
| CIRCL | Go | 77.6 µs | 77.2 µs to 78.8 µs | 1.44 | 1.41 to 1.46 |
| Bouncy Castle | Java | 80.5 µs | 80.2 µs to 80.7 µs | 1.49 | 1.47 to 1.50 |
| integritychain | Rust | 83.2 µs | 82.9 µs to 84.2 µs | 1.54 | 1.52 to 1.56 |
| Go standard library | Go | 129 µs | 128 µs to 130 µs | 2.39 | 2.36 to 2.41 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mlkem-native | C and assembly | 13.5 µs | 13.4 µs to 13.5 µs | 0.26 | 0.26 to 0.26 |
| AWS-LC | C and assembly | 19.7 µs | 19.6 µs to 19.8 µs | 0.38 | 0.38 to 0.38 |
| RustCrypto | Rust | 20.0 µs | 19.9 µs to 20.3 µs | 0.39 | 0.38 to 0.39 |
| libcrux | Rust | 24.3 µs | 24.0 µs to 24.6 µs | 0.47 | 0.47 to 0.48 |
| **sanguine** | Blood | 51.5 µs | 51.2 µs to 51.7 µs | **1** |  |
| CIRCL | Go | 54.7 µs | 54.6 µs to 55.3 µs | 1.06 | 1.06 to 1.07 |
| OpenSSL | C and assembly | 58.1 µs | 57.5 µs to 58.5 µs | 1.13 | 1.12 to 1.14 |
| Zig std.crypto | Zig | 82.5 µs | 82.3 µs to 83.2 µs | 1.60 | 1.59 to 1.62 |
| Go standard library | Go | 140 µs | 139 µs to 141 µs | 2.72 | 2.68 to 2.75 |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 130 µs | 127 µs to 131 µs | 0.98 | 0.95 to 0.99 |
| **sanguine** | Blood (WebAssembly) | 133 µs | 131 µs to 134 µs | **1** |  |
| mlkem | JavaScript | 284 µs | 276 µs to 293 µs | 2.14 | 2.06 to 2.22 |

### ML-KEM-1024 encapsulation, prepared key

`mlkem.1024.encaps.ready`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| libcrux | Rust | 23.0 µs | 22.9 µs to 23.2 µs | 0.43 | 0.43 to 0.44 |
| Zig std.crypto | Zig | 31.4 µs | 31.3 µs to 31.6 µs | 0.59 | 0.58 to 0.60 |
| OpenSSL | C | 32.1 µs | 31.7 µs to 32.3 µs | 0.60 | 0.60 to 0.61 |
| CIRCL | Go | 44.4 µs | 43.9 µs to 45.0 µs | 0.84 | 0.82 to 0.85 |
| **sanguine** | Blood | 53.1 µs | 53.0 µs to 53.6 µs | **1** |  |
| AWS-LC | C | 59.9 µs | 59.3 µs to 60.3 µs | 1.13 | 1.12 to 1.14 |
| Bouncy Castle | Java | 79.9 µs | 79.1 µs to 80.4 µs | 1.51 | 1.48 to 1.51 |
| integritychain | Rust | 80.4 µs | 79.7 µs to 81.0 µs | 1.52 | 1.50 to 1.53 |
| Go standard library | Go | 97.4 µs | 97.2 µs to 99.2 µs | 1.83 | 1.82 to 1.87 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 6.65 µs | 6.46 µs to 6.70 µs | 0.13 | 0.13 to 0.13 |
| libcrux | Rust | 8.04 µs | 8.01 µs to 8.05 µs | 0.16 | 0.16 to 0.16 |
| AWS-LC | C and assembly | 19.3 µs | 19.2 µs to 19.4 µs | 0.38 | 0.38 to 0.38 |
| CIRCL | Go | 21.2 µs | 21.1 µs to 21.3 µs | 0.42 | 0.41 to 0.42 |
| OpenSSL | C and assembly | 29.7 µs | 29.3 µs to 30.2 µs | 0.58 | 0.57 to 0.59 |
| Zig std.crypto | Zig | 34.2 µs | 34.0 µs to 34.9 µs | 0.67 | 0.67 to 0.69 |
| **sanguine** | Blood | 51.0 µs | 50.7 µs to 51.1 µs | **1** |  |
| Go standard library | Go | 104 µs | 103 µs to 104 µs | 2.03 | 2.01 to 2.04 |

### ML-KEM-1024 key generation

`mlkem.1024.keygen`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mlkem-native | C | 32.1 µs | 31.8 µs to 32.4 µs | 0.68 | 0.67 to 0.69 |
| libcrux | Rust | 39.1 µs | 38.8 µs to 39.5 µs | 0.83 | 0.82 to 0.85 |
| **sanguine** | Blood | 47.2 µs | 46.6 µs to 47.5 µs | **1** |  |
| Zig std.crypto | Zig | 52.9 µs | 52.5 µs to 53.1 µs | 1.12 | 1.12 to 1.14 |
| AWS-LC | C | 55.6 µs | 55.1 µs to 56.4 µs | 1.18 | 1.16 to 1.21 |
| OpenSSL | C | 68.4 µs | 67.7 µs to 69.2 µs | 1.45 | 1.43 to 1.48 |
| CIRCL | Go | 70.3 µs | 68.2 µs to 71.2 µs | 1.49 | 1.44 to 1.51 |
| integritychain | Rust | 72.4 µs | 71.7 µs to 73.2 µs | 1.53 | 1.51 to 1.57 |
| Go standard library | Go | 79.2 µs | 78.5 µs to 80.9 µs | 1.68 | 1.66 to 1.73 |
| Bouncy Castle | Java | 79.4 µs | 78.3 µs to 79.8 µs | 1.68 | 1.67 to 1.70 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mlkem-native | C and assembly | 12.1 µs | 12.0 µs to 12.5 µs | 0.27 | 0.26 to 0.28 |
| AWS-LC | C and assembly | 18.2 µs | 18.1 µs to 18.3 µs | 0.40 | 0.40 to 0.40 |
| RustCrypto | Rust | 19.3 µs | 19.1 µs to 19.4 µs | 0.43 | 0.42 to 0.43 |
| libcrux | Rust | 20.3 µs | 20.3 µs to 20.7 µs | 0.45 | 0.44 to 0.46 |
| **sanguine** | Blood | 45.4 µs | 45.2 µs to 45.6 µs | **1** |  |
| OpenSSL | C and assembly | 48.7 µs | 48.4 µs to 49.4 µs | 1.07 | 1.07 to 1.09 |
| CIRCL | Go | 53.1 µs | 52.8 µs to 54.3 µs | 1.17 | 1.16 to 1.20 |
| Zig std.crypto | Zig | 76.4 µs | 75.9 µs to 76.4 µs | 1.68 | 1.67 to 1.69 |
| Go standard library | Go | 85.0 µs | 83.9 µs to 86.5 µs | 1.87 | 1.85 to 1.91 |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| **sanguine** | Blood (WebAssembly) | 118 µs | 118 µs to 121 µs | **1** |  |
| @noble/post-quantum | JavaScript | 119 µs | 119 µs to 121 µs | 1.01 | 0.99 to 1.02 |
| mlkem | JavaScript | 219 µs | 217 µs to 220 µs | 1.85 | 1.81 to 1.86 |

## SLH-DSA

| | |
|---|---|
| Machine | Intel(R) Xeon(R) Processor @ 2.10GHz, virtual machine, 4 processors, pinned to processor 2 |
| CPU features used by libraries | avx2, avx512f, avx512vl, sha_ni |
| System | Ubuntu 24.04.5 LTS, Linux 6.18.44-fc-v5796 |
| Started | 2027-01-02T14:28:23.979Z, took 74 minutes |
| Rounds | 7, one process per library, case and round, in random order (seed 1) |
| Stolen processor time | 0.08 percent |
| sanguine | tree `18db898a4a91` of `pkg/sanguine` |
| Control: sanguine against itself | 36 cases; typical difference 0.8 percent, largest 4.1 percent; cases whose interval does not contain 1: 2 |

### SLH-DSA-SHA2-128f key generation

`slhdsa.sha2-128f.keygen`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| OpenSSL | C | 1.10 ms | 1.10 ms to 1.10 ms | 0.82 | 0.80 to 0.82 |
| RustCrypto | Rust | 1.11 ms | 1.10 ms to 1.15 ms | 0.82 | 0.80 to 0.85 |
| slhdsa-c | C | 1.13 ms | 1.13 ms to 1.47 ms | 0.84 | 0.82 to 1.09 |
| **sanguine** | Blood | 1.35 ms | 1.35 ms to 1.38 ms | **1** |  |
| Bouncy Castle | Java | 1.84 ms | 1.82 ms to 3.15 ms | 1.36 | 1.32 to 2.32 |
| integritychain | Rust | 2.07 ms | 2.06 ms to 2.11 ms | 1.53 | 1.49 to 1.56 |
| CIRCL | Go | 2.58 ms | 2.58 ms to 2.66 ms | 1.91 | 1.87 to 1.94 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| sphincsplus | C | 193 µs | 192 µs to 205 µs | 0.14 | 0.14 to 0.15 |
| OpenSSL | C and assembly | 344 µs | 344 µs to 354 µs | 0.25 | 0.25 to 0.26 |
| RustCrypto | Rust | 412 µs | 400 µs to 422 µs | 0.30 | 0.29 to 0.31 |
| CIRCL | Go | 721 µs | 721 µs to 731 µs | 0.53 | 0.53 to 0.54 |
| **sanguine** | Blood | 1.35 ms | 1.34 ms to 1.37 ms | **1** |  |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 1.26 ms | 1.24 ms to 1.28 ms | 0.65 | 0.63 to 0.66 |
| **sanguine** | Blood (WebAssembly) | 1.95 ms | 1.93 ms to 2.00 ms | **1** |  |

### SLH-DSA-SHA2-128f signing

`slhdsa.sha2-128f.sign`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 26.0 ms | 25.9 ms to 27.0 ms | 0.79 | 0.79 to 0.82 |
| OpenSSL | C | 26.3 ms | 25.9 ms to 27.6 ms | 0.80 | 0.78 to 0.83 |
| slhdsa-c | C | 27.5 ms | 26.6 ms to 40.1 ms | 0.84 | 0.82 to 1.20 |
| **sanguine** | Blood | 32.9 ms | 31.4 ms to 33.5 ms | **1** |  |
| Bouncy Castle | Java | 44.7 ms | 43.3 ms to 70.2 ms | 1.36 | 1.33 to 2.10 |
| integritychain | Rust | 52.6 ms | 50.0 ms to 75.7 ms | 1.60 | 1.57 to 2.26 |
| CIRCL | Go | 60.7 ms | 60.5 ms to 66.0 ms | 1.84 | 1.80 to 1.99 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| sphincsplus | C | 4.57 ms | 4.56 ms to 4.84 ms | 0.14 | 0.13 to 0.14 |
| OpenSSL | C and assembly | 8.02 ms | 7.98 ms to 8.31 ms | 0.25 | 0.24 to 0.25 |
| RustCrypto | Rust | 9.78 ms | 9.62 ms to 10.1 ms | 0.31 | 0.29 to 0.32 |
| CIRCL | Go | 17.3 ms | 17.3 ms to 19.5 ms | 0.54 | 0.51 to 0.57 |
| **sanguine** | Blood | 31.9 ms | 31.6 ms to 34.2 ms | **1** |  |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 30.1 ms | 30.0 ms to 56.4 ms | 0.67 | 0.66 to 1.24 |
| **sanguine** | Blood (WebAssembly) | 45.2 ms | 44.7 ms to 47.6 ms | **1** |  |

### SLH-DSA-SHA2-128f verification

`slhdsa.sha2-128f.verify`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 1.61 ms | 1.61 ms to 1.69 ms | 0.81 | 0.81 to 0.86 |
| OpenSSL | C | 1.64 ms | 1.62 ms to 2.02 ms | 0.83 | 0.82 to 0.99 |
| slhdsa-c | C | 1.67 ms | 1.65 ms to 1.69 ms | 0.84 | 0.83 to 0.85 |
| **sanguine** | Blood | 1.98 ms | 1.96 ms to 2.03 ms | **1** |  |
| Bouncy Castle | Java | 2.69 ms | 2.67 ms to 2.78 ms | 1.36 | 1.34 to 1.39 |
| integritychain | Rust | 2.98 ms | 2.97 ms to 3.04 ms | 1.51 | 1.48 to 1.52 |
| CIRCL | Go | 3.74 ms | 3.69 ms to 3.86 ms | 1.89 | 1.83 to 1.94 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| sphincsplus | C | 444 µs | 438 µs to 451 µs | 0.22 | 0.22 to 0.22 |
| OpenSSL | C and assembly | 512 µs | 504 µs to 534 µs | 0.26 | 0.25 to 0.27 |
| RustCrypto | Rust | 610 µs | 604 µs to 618 µs | 0.31 | 0.30 to 0.31 |
| CIRCL | Go | 1.16 ms | 1.15 ms to 1.34 ms | 0.58 | 0.56 to 0.66 |
| **sanguine** | Blood | 1.98 ms | 1.97 ms to 2.06 ms | **1** |  |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 1.93 ms | 1.93 ms to 1.96 ms | 0.67 | 0.35 to 0.68 |
| **sanguine** | Blood (WebAssembly) | 2.89 ms | 2.86 ms to 5.52 ms | **1** |  |

### SLH-DSA-SHA2-128s key generation

`slhdsa.sha2-128s.keygen`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| OpenSSL | C | 71.3 ms | 70.3 ms to 78.1 ms | 0.82 | 0.80 to 0.87 |
| RustCrypto | Rust | 71.8 ms | 71.0 ms to 73.4 ms | 0.83 | 0.78 to 0.83 |
| slhdsa-c | C | 73.1 ms | 72.5 ms to 82.0 ms | 0.84 | 0.80 to 0.90 |
| **sanguine** | Blood | 86.9 ms | 86.9 ms to 93.9 ms | **1** |  |
| Bouncy Castle | Java | 125 ms | 120 ms to 128 ms | 1.44 | 1.35 to 1.47 |
| integritychain | Rust | 134 ms | 132 ms to 143 ms | 1.55 | 1.49 to 1.65 |
| CIRCL | Go | 171 ms | 165 ms to 217 ms | 1.97 | 1.86 to 2.50 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| sphincsplus | C | 12.3 ms | 12.2 ms to 12.4 ms | 0.14 | 0.14 to 0.14 |
| OpenSSL | C and assembly | 22.0 ms | 21.8 ms to 22.3 ms | 0.25 | 0.25 to 0.25 |
| RustCrypto | Rust | 26.5 ms | 26.3 ms to 27.4 ms | 0.30 | 0.30 to 0.31 |
| CIRCL | Go | 46.2 ms | 46.0 ms to 47.4 ms | 0.53 | 0.53 to 0.54 |
| **sanguine** | Blood | 86.8 ms | 86.4 ms to 87.7 ms | **1** |  |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 81.6 ms | 81.3 ms to 87.5 ms | 0.67 | 0.62 to 0.72 |
| **sanguine** | Blood (WebAssembly) | 122 ms | 122 ms to 138 ms | **1** |  |

### SLH-DSA-SHA2-128s signing

`slhdsa.sha2-128s.sign`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| OpenSSL | C | 547 ms | 534 ms to 575 ms | 0.83 | 0.79 to 0.83 |
| RustCrypto | Rust | 552 ms | 534 ms to 678 ms | 0.83 | 0.81 to 0.93 |
| slhdsa-c | C | 558 ms | 557 ms to 586 ms | 0.84 | 0.80 to 0.85 |
| **sanguine** | Blood | 662 ms | 656 ms to 727 ms | **1** |  |
| Bouncy Castle | Java | 932 ms | 892 ms to 1.44 s | 1.41 | 1.35 to 2.18 |
| integritychain | Rust | 1.15 s | 1.15 s to 1.45 s | 1.74 | 1.73 to 2.00 |
| CIRCL | Go | 1.28 s | 1.27 s to 1.33 s | 1.93 | 1.85 to 2.00 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| sphincsplus | C | 96.0 ms | 92.6 ms to 100 ms | 0.15 | 0.14 to 0.15 |
| OpenSSL | C and assembly | 168 ms | 166 ms to 178 ms | 0.26 | 0.24 to 0.26 |
| RustCrypto | Rust | 201 ms | 201 ms to 203 ms | 0.31 | 0.28 to 0.31 |
| CIRCL | Go | 360 ms | 358 ms to 402 ms | 0.55 | 0.53 to 0.55 |
| **sanguine** | Blood | 657 ms | 653 ms to 721 ms | **1** |  |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 636 ms | 622 ms to 980 ms | 0.65 | 0.65 to 0.78 |
| **sanguine** | Blood (WebAssembly) | 978 ms | 939 ms to 1.04 s | **1** |  |

### SLH-DSA-SHA2-128s verification

`slhdsa.sha2-128s.verify`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 502 µs | 501 µs to 512 µs | 0.81 | 0.80 to 0.83 |
| OpenSSL | C | 515 µs | 509 µs to 520 µs | 0.83 | 0.82 to 0.84 |
| slhdsa-c | C | 518 µs | 517 µs to 705 µs | 0.83 | 0.83 to 0.96 |
| **sanguine** | Blood | 622 µs | 617 µs to 627 µs | **1** |  |
| Bouncy Castle | Java | 859 µs | 856 µs to 863 µs | 1.38 | 1.38 to 1.39 |
| integritychain | Rust | 938 µs | 931 µs to 953 µs | 1.51 | 1.49 to 1.54 |
| CIRCL | Go | 1.17 ms | 1.17 ms to 1.19 ms | 1.88 | 1.88 to 1.91 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| OpenSSL | C and assembly | 161 µs | 161 µs to 163 µs | 0.26 | 0.26 to 0.26 |
| sphincsplus | C | 175 µs | 170 µs to 191 µs | 0.28 | 0.27 to 0.30 |
| RustCrypto | Rust | 191 µs | 190 µs to 206 µs | 0.31 | 0.31 to 0.32 |
| CIRCL | Go | 356 µs | 355 µs to 361 µs | 0.57 | 0.57 to 0.58 |
| **sanguine** | Blood | 624 µs | 623 µs to 628 µs | **1** |  |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 635 µs | 634 µs to 702 µs | 0.70 | 0.65 to 0.76 |
| **sanguine** | Blood (WebAssembly) | 902 µs | 895 µs to 976 µs | **1** |  |

### SLH-DSA-SHA2-192f key generation

`slhdsa.sha2-192f.keygen`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 1.62 ms | 1.61 ms to 1.64 ms | 0.79 | 0.77 to 0.80 |
| OpenSSL | C | 1.66 ms | 1.64 ms to 1.67 ms | 0.81 | 0.78 to 0.83 |
| slhdsa-c | C | 1.69 ms | 1.69 ms to 1.79 ms | 0.82 | 0.80 to 0.86 |
| **sanguine** | Blood | 2.05 ms | 2.02 ms to 2.10 ms | **1** |  |
| Bouncy Castle | Java | 2.73 ms | 2.73 ms to 2.77 ms | 1.33 | 1.30 to 1.36 |
| integritychain | Rust | 3.05 ms | 3.02 ms to 3.27 ms | 1.49 | 1.44 to 1.59 |
| CIRCL | Go | 3.81 ms | 3.78 ms to 3.82 ms | 1.86 | 1.81 to 1.87 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| sphincsplus | C | 273 µs | 272 µs to 276 µs | 0.14 | 0.13 to 0.14 |
| OpenSSL | C and assembly | 565 µs | 564 µs to 568 µs | 0.28 | 0.28 to 0.28 |
| RustCrypto | Rust | 622 µs | 620 µs to 631 µs | 0.31 | 0.31 to 0.31 |
| CIRCL | Go | 1.14 ms | 1.13 ms to 1.17 ms | 0.57 | 0.56 to 0.58 |
| **sanguine** | Blood | 2.01 ms | 2.01 ms to 2.05 ms | **1** |  |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 1.94 ms | 1.89 ms to 1.96 ms | 0.51 | 0.34 to 0.61 |
| **sanguine** | Blood (WebAssembly) | 3.79 ms | 3.19 ms to 5.94 ms | **1** |  |

### SLH-DSA-SHA2-192f signing

`slhdsa.sha2-192f.sign`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 42.2 ms | 42.0 ms to 69.9 ms | 0.77 | 0.73 to 1.18 |
| slhdsa-c | C | 44.5 ms | 44.3 ms to 48.3 ms | 0.82 | 0.77 to 0.89 |
| OpenSSL | C | 45.3 ms | 45.2 ms to 46.4 ms | 0.83 | 0.80 to 0.86 |
| **sanguine** | Blood | 54.5 ms | 52.8 ms to 59.3 ms | **1** |  |
| Bouncy Castle | Java | 73.9 ms | 73.2 ms to 84.1 ms | 1.36 | 1.34 to 1.59 |
| integritychain | Rust | 85.1 ms | 83.4 ms to 145 ms | 1.56 | 1.50 to 2.49 |
| CIRCL | Go | 101 ms | 99.3 ms to 105 ms | 1.85 | 1.75 to 1.88 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| sphincsplus | C | 7.59 ms | 7.51 ms to 7.63 ms | 0.14 | 0.14 to 0.14 |
| RustCrypto | Rust | 17.8 ms | 17.8 ms to 17.9 ms | 0.33 | 0.32 to 0.34 |
| OpenSSL | C and assembly | 18.0 ms | 17.9 ms to 18.8 ms | 0.33 | 0.32 to 0.34 |
| CIRCL | Go | 33.5 ms | 33.5 ms to 34.1 ms | 0.62 | 0.60 to 0.63 |
| **sanguine** | Blood | 54.1 ms | 53.0 ms to 56.0 ms | **1** |  |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 62.6 ms | 62.4 ms to 66.4 ms | 0.81 | 0.81 to 0.86 |
| **sanguine** | Blood (WebAssembly) | 77.0 ms | 76.2 ms to 78.3 ms | **1** |  |

### SLH-DSA-SHA2-192f verification

`slhdsa.sha2-192f.verify`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 2.35 ms | 2.34 ms to 2.50 ms | 0.79 | 0.78 to 0.84 |
| slhdsa-c | C | 2.42 ms | 2.42 ms to 2.47 ms | 0.82 | 0.81 to 0.83 |
| OpenSSL | C | 2.60 ms | 2.60 ms to 2.71 ms | 0.88 | 0.87 to 0.91 |
| **sanguine** | Blood | 2.97 ms | 2.97 ms to 3.02 ms | **1** |  |
| Bouncy Castle | Java | 3.93 ms | 3.92 ms to 4.05 ms | 1.32 | 1.30 to 1.36 |
| integritychain | Rust | 4.39 ms | 4.37 ms to 4.50 ms | 1.48 | 1.47 to 1.51 |
| CIRCL | Go | 5.52 ms | 5.51 ms to 5.55 ms | 1.86 | 1.84 to 1.87 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| sphincsplus | C | 611 µs | 606 µs to 621 µs | 0.21 | 0.20 to 0.21 |
| OpenSSL | C and assembly | 950 µs | 944 µs to 968 µs | 0.32 | 0.32 to 0.33 |
| RustCrypto | Rust | 984 µs | 979 µs to 1.00 ms | 0.33 | 0.33 to 0.33 |
| CIRCL | Go | 1.93 ms | 1.92 ms to 1.95 ms | 0.65 | 0.64 to 0.66 |
| **sanguine** | Blood | 2.96 ms | 2.94 ms to 3.00 ms | **1** |  |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 3.50 ms | 3.49 ms to 4.05 ms | 0.82 | 0.81 to 0.87 |
| **sanguine** | Blood (WebAssembly) | 4.27 ms | 4.24 ms to 4.34 ms | **1** |  |

### SLH-DSA-SHA2-192s key generation

`slhdsa.sha2-192s.keygen`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 105 ms | 104 ms to 106 ms | 0.80 | 0.64 to 0.81 |
| slhdsa-c | C | 110 ms | 109 ms to 134 ms | 0.84 | 0.68 to 0.84 |
| OpenSSL | C | 117 ms | 106 ms to 175 ms | 0.89 | 0.65 to 1.11 |
| **sanguine** | Blood | 132 ms | 131 ms to 162 ms | **1** |  |
| Bouncy Castle | Java | 175 ms | 172 ms to 299 ms | 1.33 | 1.21 to 1.84 |
| integritychain | Rust | 198 ms | 194 ms to 209 ms | 1.51 | 1.20 to 1.57 |
| CIRCL | Go | 245 ms | 244 ms to 261 ms | 1.86 | 1.51 to 1.92 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| sphincsplus | C | 17.4 ms | 17.3 ms to 21.1 ms | 0.13 | 0.13 to 0.16 |
| OpenSSL | C and assembly | 36.5 ms | 36.3 ms to 39.6 ms | 0.28 | 0.26 to 0.30 |
| RustCrypto | Rust | 39.8 ms | 39.7 ms to 41.2 ms | 0.30 | 0.29 to 0.31 |
| CIRCL | Go | 73.3 ms | 73.2 ms to 76.6 ms | 0.56 | 0.54 to 0.59 |
| **sanguine** | Blood | 131 ms | 129 ms to 142 ms | **1** |  |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 123 ms | 121 ms to 130 ms | 0.64 | 0.63 to 0.69 |
| **sanguine** | Blood (WebAssembly) | 192 ms | 185 ms to 195 ms | **1** |  |

### SLH-DSA-SHA2-192s signing

`slhdsa.sha2-192s.sign`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 948 ms | 938 ms to 1.37 s | 0.79 | 0.78 to 0.87 |
| slhdsa-c | C | 999 ms | 991 ms to 1.41 s | 0.83 | 0.81 to 0.90 |
| OpenSSL | C | 1.04 s | 1.04 s to 1.15 s | 0.87 | 0.71 to 0.88 |
| **sanguine** | Blood | 1.20 s | 1.19 s to 1.52 s | **1** |  |
| Bouncy Castle | Java | 1.69 s | 1.64 s to 2.22 s | 1.41 | 1.38 to 1.58 |
| integritychain | Rust | 2.18 s | 2.02 s to 2.61 s | 1.82 | 1.70 to 2.01 |
| CIRCL | Go | 2.24 s | 2.20 s to 2.54 s | 1.86 | 1.59 to 2.02 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| sphincsplus | C | 175 ms | 168 ms to 192 ms | 0.15 | 0.09 to 0.15 |
| RustCrypto | Rust | 419 ms | 412 ms to 443 ms | 0.35 | 0.22 to 0.35 |
| OpenSSL | C and assembly | 439 ms | 436 ms to 449 ms | 0.37 | 0.23 to 0.38 |
| CIRCL | Go | 810 ms | 780 ms to 929 ms | 0.67 | 0.47 to 0.71 |
| **sanguine** | Blood | 1.20 s | 1.20 s to 1.99 s | **1** |  |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 1.59 s | 1.56 s to 1.81 s | 0.90 | 0.85 to 0.97 |
| **sanguine** | Blood (WebAssembly) | 1.76 s | 1.76 s to 1.96 s | **1** |  |

### SLH-DSA-SHA2-192s verification

`slhdsa.sha2-192s.verify`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 783 µs | 781 µs to 788 µs | 0.79 | 0.78 to 0.80 |
| slhdsa-c | C | 819 µs | 819 µs to 837 µs | 0.83 | 0.82 to 0.85 |
| OpenSSL | C | 891 µs | 881 µs to 939 µs | 0.90 | 0.88 to 0.94 |
| **sanguine** | Blood | 988 µs | 985 µs to 998 µs | **1** |  |
| Bouncy Castle | Java | 1.37 ms | 1.36 ms to 2.25 ms | 1.39 | 1.36 to 2.26 |
| integritychain | Rust | 1.47 ms | 1.47 ms to 1.49 ms | 1.49 | 1.48 to 1.52 |
| CIRCL | Go | 1.88 ms | 1.87 ms to 1.95 ms | 1.90 | 1.87 to 1.95 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| sphincsplus | C | 257 µs | 252 µs to 310 µs | 0.26 | 0.25 to 0.30 |
| RustCrypto | Rust | 365 µs | 363 µs to 373 µs | 0.37 | 0.36 to 0.37 |
| OpenSSL | C and assembly | 396 µs | 396 µs to 409 µs | 0.40 | 0.39 to 0.41 |
| CIRCL | Go | 702 µs | 699 µs to 712 µs | 0.71 | 0.70 to 0.71 |
| **sanguine** | Blood | 995 µs | 988 µs to 1.01 ms | **1** |  |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 1.43 ms | 1.43 ms to 1.50 ms | 0.99 | 0.54 to 1.04 |
| **sanguine** | Blood (WebAssembly) | 1.45 ms | 1.44 ms to 2.73 ms | **1** |  |

### SLH-DSA-SHA2-256f key generation

`slhdsa.sha2-256f.keygen`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 4.22 ms | 4.22 ms to 4.33 ms | 0.78 | 0.78 to 0.79 |
| slhdsa-c | C | 4.35 ms | 4.34 ms to 4.51 ms | 0.81 | 0.80 to 0.81 |
| OpenSSL | C | 4.45 ms | 4.43 ms to 4.54 ms | 0.82 | 0.82 to 0.84 |
| **sanguine** | Blood | 5.40 ms | 5.38 ms to 5.42 ms | **1** |  |
| Bouncy Castle | Java | 7.48 ms | 7.41 ms to 12.7 ms | 1.39 | 1.38 to 2.35 |
| integritychain | Rust | 8.01 ms | 7.95 ms to 9.05 ms | 1.48 | 1.47 to 1.67 |
| CIRCL | Go | 9.84 ms | 9.80 ms to 10.1 ms | 1.82 | 1.81 to 1.86 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| sphincsplus | C | 687 µs | 678 µs to 697 µs | 0.13 | 0.12 to 0.13 |
| OpenSSL | C and assembly | 1.56 ms | 1.55 ms to 1.58 ms | 0.29 | 0.28 to 0.29 |
| RustCrypto | Rust | 1.73 ms | 1.72 ms to 1.78 ms | 0.32 | 0.31 to 0.33 |
| CIRCL | Go | 2.81 ms | 2.81 ms to 2.83 ms | 0.52 | 0.51 to 0.52 |
| **sanguine** | Blood | 5.43 ms | 5.43 ms to 5.55 ms | **1** |  |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 5.15 ms | 5.09 ms to 5.46 ms | 0.66 | 0.66 to 0.69 |
| **sanguine** | Blood (WebAssembly) | 7.82 ms | 7.77 ms to 7.89 ms | **1** |  |

### SLH-DSA-SHA2-256f signing

`slhdsa.sha2-256f.sign`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 88.0 ms | 87.1 ms to 93.0 ms | 0.79 | 0.76 to 0.82 |
| slhdsa-c | C | 90.8 ms | 90.0 ms to 92.6 ms | 0.81 | 0.79 to 0.83 |
| OpenSSL | C | 97.3 ms | 96.4 ms to 163 ms | 0.87 | 0.84 to 1.46 |
| **sanguine** | Blood | 112 ms | 111 ms to 116 ms | **1** |  |
| Bouncy Castle | Java | 151 ms | 149 ms to 247 ms | 1.35 | 1.29 to 2.14 |
| integritychain | Rust | 174 ms | 174 ms to 181 ms | 1.56 | 1.51 to 1.58 |
| CIRCL | Go | 206 ms | 203 ms to 211 ms | 1.85 | 1.80 to 1.87 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| sphincsplus | C | 14.7 ms | 14.6 ms to 15.2 ms | 0.13 | 0.13 to 0.13 |
| OpenSSL | C and assembly | 38.6 ms | 37.9 ms to 40.1 ms | 0.34 | 0.32 to 0.35 |
| RustCrypto | Rust | 38.9 ms | 38.1 ms to 40.2 ms | 0.35 | 0.33 to 0.36 |
| CIRCL | Go | 65.6 ms | 65.2 ms to 66.6 ms | 0.58 | 0.55 to 0.59 |
| **sanguine** | Blood | 113 ms | 112 ms to 119 ms | **1** |  |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 133 ms | 131 ms to 212 ms | 0.81 | 0.52 to 1.31 |
| **sanguine** | Blood (WebAssembly) | 164 ms | 162 ms to 312 ms | **1** |  |

### SLH-DSA-SHA2-256f verification

`slhdsa.sha2-256f.verify`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 2.24 ms | 2.24 ms to 2.28 ms | 0.75 | 0.44 to 0.77 |
| slhdsa-c | C | 2.29 ms | 2.29 ms to 2.37 ms | 0.77 | 0.45 to 0.79 |
| OpenSSL | C | 2.46 ms | 2.44 ms to 2.77 ms | 0.83 | 0.48 to 0.85 |
| **sanguine** | Blood | 2.98 ms | 2.91 ms to 5.12 ms | **1** |  |
| Bouncy Castle | Java | 3.87 ms | 3.82 ms to 4.12 ms | 1.30 | 0.75 to 1.33 |
| integritychain | Rust | 4.11 ms | 4.09 ms to 4.16 ms | 1.38 | 0.80 to 1.43 |
| CIRCL | Go | 5.26 ms | 5.24 ms to 9.86 ms | 1.77 | 1.09 to 1.91 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| sphincsplus | C | 581 µs | 580 µs to 588 µs | 0.20 | 0.20 to 0.20 |
| OpenSSL | C and assembly | 977 µs | 970 µs to 990 µs | 0.34 | 0.33 to 0.34 |
| RustCrypto | Rust | 1.01 ms | 1.01 ms to 1.04 ms | 0.35 | 0.35 to 0.36 |
| CIRCL | Go | 1.74 ms | 1.74 ms to 1.78 ms | 0.61 | 0.59 to 0.62 |
| **sanguine** | Blood | 2.88 ms | 2.87 ms to 2.93 ms | **1** |  |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 3.53 ms | 3.50 ms to 4.08 ms | 0.83 | 0.80 to 0.97 |
| **sanguine** | Blood (WebAssembly) | 4.24 ms | 4.23 ms to 4.69 ms | **1** |  |

### SLH-DSA-SHA2-256s key generation

`slhdsa.sha2-256s.keygen`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 69.6 ms | 68.6 ms to 74.6 ms | 0.80 | 0.75 to 0.82 |
| slhdsa-c | C | 70.3 ms | 69.9 ms to 76.8 ms | 0.80 | 0.77 to 0.81 |
| OpenSSL | C | 71.3 ms | 71.1 ms to 78.8 ms | 0.82 | 0.78 to 0.88 |
| **sanguine** | Blood | 87.4 ms | 87.3 ms to 91.2 ms | **1** |  |
| Bouncy Castle | Java | 116 ms | 114 ms to 192 ms | 1.33 | 1.31 to 2.03 |
| integritychain | Rust | 129 ms | 126 ms to 138 ms | 1.48 | 1.39 to 1.58 |
| CIRCL | Go | 167 ms | 162 ms to 286 ms | 1.91 | 1.77 to 3.02 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| sphincsplus | C | 10.8 ms | 10.7 ms to 11.3 ms | 0.12 | 0.12 to 0.12 |
| OpenSSL | C and assembly | 25.3 ms | 25.2 ms to 25.9 ms | 0.29 | 0.29 to 0.29 |
| RustCrypto | Rust | 27.7 ms | 27.6 ms to 28.7 ms | 0.32 | 0.32 to 0.32 |
| CIRCL | Go | 45.6 ms | 45.4 ms to 46.0 ms | 0.52 | 0.51 to 0.53 |
| **sanguine** | Blood | 87.0 ms | 86.7 ms to 90.2 ms | **1** |  |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 88.9 ms | 86.6 ms to 106 ms | 0.68 | 0.43 to 0.75 |
| **sanguine** | Blood (WebAssembly) | 131 ms | 126 ms to 216 ms | **1** |  |

### SLH-DSA-SHA2-256s signing

`slhdsa.sha2-256s.sign`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 833 ms | 825 ms to 875 ms | 0.77 | 0.71 to 0.79 |
| slhdsa-c | C | 890 ms | 862 ms to 1.07 s | 0.82 | 0.72 to 0.89 |
| OpenSSL | C | 968 ms | 955 ms to 1.29 s | 0.90 | 0.79 to 1.07 |
| **sanguine** | Blood | 1.08 s | 1.07 s to 1.36 s | **1** |  |
| Bouncy Castle | Java | 1.56 s | 1.45 s to 1.92 s | 1.44 | 1.27 to 1.65 |
| integritychain | Rust | 1.74 s | 1.70 s to 1.81 s | 1.61 | 1.41 to 1.68 |
| CIRCL | Go | 2.12 s | 1.96 s to 2.18 s | 1.96 | 1.70 to 2.02 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| sphincsplus | C | 147 ms | 147 ms to 149 ms | 0.13 | 0.10 to 0.14 |
| RustCrypto | Rust | 403 ms | 400 ms to 410 ms | 0.35 | 0.28 to 0.38 |
| OpenSSL | C and assembly | 438 ms | 435 ms to 445 ms | 0.38 | 0.30 to 0.41 |
| CIRCL | Go | 693 ms | 691 ms to 740 ms | 0.59 | 0.48 to 0.65 |
| **sanguine** | Blood | 1.16 s | 1.07 s to 1.44 s | **1** |  |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 1.57 s | 1.55 s to 1.62 s | 0.99 | 0.95 to 0.99 |
| **sanguine** | Blood (WebAssembly) | 1.58 s | 1.56 s to 1.66 s | **1** |  |

### SLH-DSA-SHA2-256s verification

`slhdsa.sha2-256s.verify`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 1.12 ms | 1.12 ms to 1.19 ms | 0.78 | 0.77 to 0.82 |
| slhdsa-c | C | 1.15 ms | 1.14 ms to 1.23 ms | 0.80 | 0.78 to 0.84 |
| OpenSSL | C | 1.29 ms | 1.25 ms to 2.20 ms | 0.89 | 0.87 to 1.52 |
| **sanguine** | Blood | 1.44 ms | 1.44 ms to 1.46 ms | **1** |  |
| Bouncy Castle | Java | 1.97 ms | 1.96 ms to 2.08 ms | 1.36 | 1.35 to 1.42 |
| integritychain | Rust | 2.06 ms | 2.05 ms to 2.15 ms | 1.42 | 1.41 to 1.48 |
| CIRCL | Go | 2.60 ms | 2.58 ms to 2.79 ms | 1.80 | 1.77 to 1.92 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| sphincsplus | C | 347 µs | 338 µs to 642 µs | 0.24 | 0.22 to 0.43 |
| RustCrypto | Rust | 541 µs | 538 µs to 543 µs | 0.37 | 0.35 to 0.37 |
| OpenSSL | C and assembly | 558 µs | 555 µs to 564 µs | 0.38 | 0.36 to 0.39 |
| CIRCL | Go | 965 µs | 947 µs to 972 µs | 0.66 | 0.62 to 0.67 |
| **sanguine** | Blood | 1.47 ms | 1.45 ms to 1.56 ms | **1** |  |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| **sanguine** | Blood (WebAssembly) | 2.12 ms | 2.11 ms to 2.18 ms | **1** |  |
| @noble/post-quantum | JavaScript | 2.29 ms | 1.99 ms to 2.66 ms | 1.08 | 0.94 to 1.26 |

### SLH-DSA-SHAKE-128f key generation

`slhdsa.shake-128f.keygen`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 1.56 ms | 1.56 ms to 1.65 ms | 0.94 | 0.92 to 0.97 |
| slhdsa-c | C | 1.61 ms | 1.60 ms to 1.71 ms | 0.97 | 0.90 to 1.02 |
| CIRCL | Go | 1.63 ms | 1.62 ms to 1.65 ms | 0.98 | 0.91 to 1.00 |
| **sanguine** | Blood | 1.66 ms | 1.65 ms to 1.78 ms | **1** |  |
| Bouncy Castle | Java | 2.21 ms | 2.20 ms to 2.46 ms | 1.33 | 1.24 to 1.46 |
| OpenSSL | C | 2.97 ms | 2.95 ms to 3.02 ms | 1.79 | 1.66 to 1.83 |
| integritychain | Rust | 3.22 ms | 3.21 ms to 3.31 ms | 1.94 | 1.84 to 1.94 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| sphincsplus | C | 364 µs | 364 µs to 401 µs | 0.22 | 0.21 to 0.24 |
| RustCrypto | Rust | 1.55 ms | 1.55 ms to 1.61 ms | 0.93 | 0.90 to 0.96 |
| CIRCL | Go | 1.63 ms | 1.62 ms to 1.69 ms | 0.98 | 0.95 to 0.99 |
| OpenSSL | C and assembly | 1.66 ms | 1.65 ms to 1.68 ms | 1.00 | 0.96 to 1.00 |
| **sanguine** | Blood | 1.67 ms | 1.66 ms to 1.76 ms | **1** |  |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 4.18 ms | 4.09 ms to 7.04 ms | 0.87 | 0.74 to 1.27 |
| **sanguine** | Blood (WebAssembly) | 4.80 ms | 4.78 ms to 5.66 ms | **1** |  |

### SLH-DSA-SHAKE-128f signing

`slhdsa.shake-128f.sign`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 36.7 ms | 36.6 ms to 38.5 ms | 0.95 | 0.92 to 0.96 |
| CIRCL | Go | 38.1 ms | 37.8 ms to 39.7 ms | 0.98 | 0.97 to 0.99 |
| slhdsa-c | C | 38.3 ms | 37.8 ms to 38.5 ms | 0.99 | 0.94 to 0.99 |
| **sanguine** | Blood | 38.8 ms | 38.6 ms to 40.8 ms | **1** |  |
| Bouncy Castle | Java | 52.1 ms | 51.6 ms to 94.1 ms | 1.34 | 1.33 to 2.36 |
| OpenSSL | C | 69.4 ms | 69.0 ms to 81.2 ms | 1.79 | 1.76 to 1.99 |
| integritychain | Rust | 77.8 ms | 77.7 ms to 85.6 ms | 2.01 | 1.98 to 2.14 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| sphincsplus | C | 8.52 ms | 8.52 ms to 8.88 ms | 0.22 | 0.13 to 0.22 |
| RustCrypto | Rust | 36.0 ms | 35.8 ms to 36.4 ms | 0.91 | 0.56 to 0.92 |
| OpenSSL | C and assembly | 38.5 ms | 38.5 ms to 41.3 ms | 0.97 | 0.60 to 1.04 |
| CIRCL | Go | 38.6 ms | 37.6 ms to 39.7 ms | 0.97 | 0.62 to 0.99 |
| **sanguine** | Blood | 39.6 ms | 39.1 ms to 65.2 ms | **1** |  |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 100 ms | 99.0 ms to 112 ms | 0.84 | 0.55 to 0.86 |
| **sanguine** | Blood (WebAssembly) | 119 ms | 116 ms to 184 ms | **1** |  |

### SLH-DSA-SHAKE-128f verification

`slhdsa.shake-128f.verify`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 2.25 ms | 2.23 ms to 2.32 ms | 0.95 | 0.83 to 0.95 |
| slhdsa-c | C | 2.27 ms | 2.27 ms to 3.77 ms | 0.96 | 0.89 to 1.48 |
| CIRCL | Go | 2.33 ms | 2.31 ms to 2.47 ms | 0.99 | 0.86 to 1.03 |
| **sanguine** | Blood | 2.36 ms | 2.35 ms to 2.80 ms | **1** |  |
| Bouncy Castle | Java | 3.17 ms | 3.15 ms to 3.31 ms | 1.34 | 1.18 to 1.35 |
| OpenSSL | C | 4.25 ms | 4.22 ms to 4.36 ms | 1.80 | 1.56 to 1.82 |
| integritychain | Rust | 4.50 ms | 4.48 ms to 4.58 ms | 1.91 | 1.72 to 1.95 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| sphincsplus | C | 659 µs | 656 µs to 680 µs | 0.27 | 0.27 to 0.28 |
| RustCrypto | Rust | 2.20 ms | 2.20 ms to 2.28 ms | 0.91 | 0.88 to 0.94 |
| CIRCL | Go | 2.36 ms | 2.35 ms to 2.64 ms | 0.98 | 0.97 to 1.06 |
| OpenSSL | C and assembly | 2.39 ms | 2.37 ms to 2.41 ms | 0.99 | 0.97 to 1.01 |
| **sanguine** | Blood | 2.41 ms | 2.39 ms to 2.49 ms | **1** |  |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 6.05 ms | 5.97 ms to 6.19 ms | 0.87 | 0.80 to 0.89 |
| **sanguine** | Blood (WebAssembly) | 6.92 ms | 6.90 ms to 7.74 ms | **1** |  |

### SLH-DSA-SHAKE-128s key generation

`slhdsa.shake-128s.keygen`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 101 ms | 99.9 ms to 103 ms | 0.93 | 0.85 to 0.95 |
| CIRCL | Go | 104 ms | 104 ms to 116 ms | 0.96 | 0.88 to 1.01 |
| slhdsa-c | C | 105 ms | 104 ms to 128 ms | 0.96 | 0.89 to 1.18 |
| **sanguine** | Blood | 109 ms | 106 ms to 121 ms | **1** |  |
| Bouncy Castle | Java | 141 ms | 141 ms to 158 ms | 1.29 | 1.19 to 1.32 |
| AWS-LC | C | 183 ms | 183 ms to 186 ms | 1.68 | 1.55 to 1.72 |
| OpenSSL | C | 189 ms | 189 ms to 196 ms | 1.74 | 1.61 to 1.78 |
| integritychain | Rust | 206 ms | 204 ms to 230 ms | 1.90 | 1.75 to 1.92 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| sphincsplus | C | 23.8 ms | 23.2 ms to 28.8 ms | 0.22 | 0.21 to 0.23 |
| RustCrypto | Rust | 100 ms | 100 ms to 102 ms | 0.90 | 0.87 to 0.92 |
| AWS-LC | C and assembly | 100 ms | 99.3 ms to 108 ms | 0.91 | 0.87 to 0.98 |
| CIRCL | Go | 104 ms | 103 ms to 117 ms | 0.94 | 0.90 to 1.08 |
| OpenSSL | C and assembly | 110 ms | 108 ms to 205 ms | 0.99 | 0.96 to 1.77 |
| **sanguine** | Blood | 111 ms | 109 ms to 115 ms | **1** |  |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 279 ms | 272 ms to 468 ms | 0.87 | 0.82 to 0.97 |
| **sanguine** | Blood (WebAssembly) | 320 ms | 306 ms to 341 ms | **1** |  |

### SLH-DSA-SHAKE-128s signing

`slhdsa.shake-128s.sign`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 782 ms | 778 ms to 1.01 s | 0.97 | 0.87 to 1.06 |
| **sanguine** | Blood | 808 ms | 803 ms to 913 ms | **1** |  |
| slhdsa-c | C | 810 ms | 778 ms to 1.12 s | 1.00 | 0.85 to 1.29 |
| CIRCL | Go | 825 ms | 785 ms to 873 ms | 1.02 | 0.93 to 1.03 |
| Bouncy Castle | Java | 1.11 s | 1.07 s to 1.25 s | 1.37 | 1.21 to 1.43 |
| AWS-LC | C | 1.42 s | 1.40 s to 1.81 s | 1.75 | 1.55 to 2.07 |
| OpenSSL | C | 1.45 s | 1.45 s to 1.57 s | 1.80 | 1.62 to 1.80 |
| integritychain | Rust | 1.82 s | 1.76 s to 2.09 s | 2.26 | 2.19 to 2.31 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| sphincsplus | C | 177 ms | 177 ms to 181 ms | 0.21 | 0.20 to 0.22 |
| RustCrypto | Rust | 758 ms | 756 ms to 787 ms | 0.89 | 0.85 to 0.95 |
| AWS-LC | C and assembly | 784 ms | 764 ms to 1.14 s | 0.92 | 0.88 to 1.28 |
| CIRCL | Go | 798 ms | 793 ms to 968 ms | 0.93 | 0.91 to 1.10 |
| OpenSSL | C and assembly | 830 ms | 801 ms to 922 ms | 0.97 | 0.94 to 1.07 |
| **sanguine** | Blood | 854 ms | 814 ms to 896 ms | **1** |  |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 2.13 s | 2.10 s to 2.46 s | 0.77 | 0.69 to 0.97 |
| **sanguine** | Blood (WebAssembly) | 2.75 s | 2.51 s to 3.22 s | **1** |  |

### SLH-DSA-SHAKE-128s verification

`slhdsa.shake-128s.verify`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 762 µs | 761 µs to 777 µs | 0.93 | 0.91 to 0.94 |
| slhdsa-c | C | 774 µs | 768 µs to 782 µs | 0.95 | 0.91 to 0.96 |
| CIRCL | Go | 796 µs | 796 µs to 855 µs | 0.97 | 0.95 to 1.04 |
| **sanguine** | Blood | 819 µs | 809 µs to 947 µs | **1** |  |
| Bouncy Castle | Java | 1.08 ms | 1.08 ms to 1.12 ms | 1.32 | 1.30 to 1.38 |
| AWS-LC | C | 1.40 ms | 1.39 ms to 1.44 ms | 1.71 | 1.52 to 1.74 |
| OpenSSL | C | 1.44 ms | 1.43 ms to 1.72 ms | 1.76 | 1.53 to 2.06 |
| integritychain | Rust | 1.54 ms | 1.54 ms to 2.72 ms | 1.89 | 1.87 to 2.63 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| sphincsplus | C | 260 µs | 258 µs to 296 µs | 0.32 | 0.30 to 0.36 |
| RustCrypto | Rust | 751 µs | 750 µs to 780 µs | 0.91 | 0.88 to 0.94 |
| AWS-LC | C and assembly | 761 µs | 760 µs to 776 µs | 0.93 | 0.89 to 0.94 |
| CIRCL | Go | 788 µs | 786 µs to 947 µs | 0.96 | 0.92 to 1.15 |
| OpenSSL | C and assembly | 814 µs | 811 µs to 852 µs | 0.99 | 0.95 to 1.05 |
| **sanguine** | Blood | 821 µs | 813 µs to 853 µs | **1** |  |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 2.12 ms | 2.08 ms to 2.25 ms | 0.90 | 0.78 to 0.92 |
| **sanguine** | Blood (WebAssembly) | 2.36 ms | 2.34 ms to 2.90 ms | **1** |  |

### SLH-DSA-SHAKE-192f key generation

`slhdsa.shake-192f.keygen`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| CIRCL | Go | 2.34 ms | 2.32 ms to 2.40 ms | 0.96 | 0.94 to 0.98 |
| RustCrypto | Rust | 2.34 ms | 2.29 ms to 2.47 ms | 0.97 | 0.92 to 1.00 |
| slhdsa-c | C | 2.36 ms | 2.34 ms to 2.79 ms | 0.98 | 0.95 to 0.99 |
| **sanguine** | Blood | 2.42 ms | 2.41 ms to 2.50 ms | **1** |  |
| Bouncy Castle | Java | 3.26 ms | 3.24 ms to 3.30 ms | 1.35 | 1.33 to 1.35 |
| OpenSSL | C | 4.40 ms | 4.31 ms to 4.66 ms | 1.81 | 1.79 to 1.86 |
| integritychain | Rust | 4.77 ms | 4.71 ms to 5.13 ms | 1.97 | 1.90 to 2.10 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| sphincsplus | C | 534 µs | 532 µs to 618 µs | 0.22 | 0.17 to 0.25 |
| RustCrypto | Rust | 2.33 ms | 2.31 ms to 2.34 ms | 0.95 | 0.64 to 0.95 |
| CIRCL | Go | 2.36 ms | 2.36 ms to 4.14 ms | 0.96 | 0.91 to 1.67 |
| **sanguine** | Blood | 2.46 ms | 2.45 ms to 3.68 ms | **1** |  |
| OpenSSL | C and assembly | 2.48 ms | 2.47 ms to 2.58 ms | 1.01 | 0.70 to 1.02 |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 6.27 ms | 6.21 ms to 10.5 ms | 0.87 | 0.86 to 1.08 |
| **sanguine** | Blood (WebAssembly) | 7.18 ms | 7.01 ms to 9.20 ms | **1** |  |

### SLH-DSA-SHAKE-192f signing

`slhdsa.shake-192f.sign`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 59.0 ms | 58.9 ms to 61.4 ms | 0.90 | 0.84 to 0.93 |
| CIRCL | Go | 62.5 ms | 61.8 ms to 73.8 ms | 0.95 | 0.94 to 1.08 |
| slhdsa-c | C | 65.3 ms | 62.1 ms to 114 ms | 1.00 | 0.95 to 1.68 |
| **sanguine** | Blood | 65.5 ms | 63.3 ms to 70.3 ms | **1** |  |
| Bouncy Castle | Java | 101 ms | 90.0 ms to 163 ms | 1.54 | 1.42 to 2.49 |
| OpenSSL | C | 114 ms | 112 ms to 116 ms | 1.74 | 1.64 to 1.77 |
| integritychain | Rust | 127 ms | 126 ms to 136 ms | 1.93 | 1.90 to 2.08 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| sphincsplus | C | 14.6 ms | 14.2 ms to 20.1 ms | 0.22 | 0.21 to 0.30 |
| RustCrypto | Rust | 59.7 ms | 59.7 ms to 62.7 ms | 0.90 | 0.89 to 0.95 |
| CIRCL | Go | 62.9 ms | 61.4 ms to 64.0 ms | 0.95 | 0.92 to 0.97 |
| OpenSSL | C and assembly | 64.2 ms | 63.6 ms to 67.2 ms | 0.97 | 0.94 to 1.02 |
| **sanguine** | Blood | 66.0 ms | 64.6 ms to 68.4 ms | **1** |  |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 165 ms | 158 ms to 184 ms | 0.89 | 0.72 to 0.98 |
| **sanguine** | Blood (WebAssembly) | 187 ms | 186 ms to 237 ms | **1** |  |

### SLH-DSA-SHAKE-192f verification

`slhdsa.shake-192f.verify`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 3.23 ms | 3.20 ms to 3.31 ms | 0.93 | 0.90 to 0.96 |
| CIRCL | Go | 3.33 ms | 3.32 ms to 3.38 ms | 0.96 | 0.93 to 0.97 |
| slhdsa-c | C | 3.34 ms | 3.32 ms to 3.36 ms | 0.97 | 0.93 to 0.98 |
| **sanguine** | Blood | 3.46 ms | 3.44 ms to 3.58 ms | **1** |  |
| Bouncy Castle | Java | 4.65 ms | 4.63 ms to 4.70 ms | 1.34 | 1.29 to 1.36 |
| OpenSSL | C | 6.13 ms | 6.08 ms to 6.19 ms | 1.77 | 1.71 to 1.78 |
| integritychain | Rust | 6.74 ms | 6.57 ms to 7.05 ms | 1.95 | 1.88 to 2.04 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| sphincsplus | C | 947 µs | 946 µs to 974 µs | 0.27 | 0.26 to 0.28 |
| RustCrypto | Rust | 3.28 ms | 3.25 ms to 3.29 ms | 0.94 | 0.92 to 0.94 |
| CIRCL | Go | 3.30 ms | 3.27 ms to 3.35 ms | 0.94 | 0.92 to 0.96 |
| OpenSSL | C and assembly | 3.46 ms | 3.43 ms to 3.62 ms | 0.99 | 0.96 to 1.04 |
| **sanguine** | Blood | 3.49 ms | 3.48 ms to 3.61 ms | **1** |  |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 9.02 ms | 8.70 ms to 9.26 ms | 0.90 | 0.86 to 0.93 |
| **sanguine** | Blood (WebAssembly) | 9.99 ms | 9.94 ms to 10.3 ms | **1** |  |

### SLH-DSA-SHAKE-192s key generation

`slhdsa.shake-192s.keygen`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 150 ms | 147 ms to 164 ms | 0.96 | 0.94 to 1.02 |
| CIRCL | Go | 151 ms | 151 ms to 156 ms | 0.97 | 0.95 to 1.00 |
| slhdsa-c | C | 153 ms | 152 ms to 156 ms | 0.98 | 0.96 to 1.00 |
| **sanguine** | Blood | 156 ms | 155 ms to 161 ms | **1** |  |
| Bouncy Castle | Java | 214 ms | 214 ms to 221 ms | 1.38 | 1.34 to 1.39 |
| AWS-LC | C | 270 ms | 269 ms to 272 ms | 1.73 | 1.69 to 1.75 |
| OpenSSL | C | 281 ms | 280 ms to 295 ms | 1.81 | 1.76 to 1.85 |
| integritychain | Rust | 308 ms | 306 ms to 321 ms | 1.98 | 1.92 to 2.03 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| sphincsplus | C | 34.2 ms | 34.1 ms to 34.8 ms | 0.21 | 0.20 to 0.22 |
| AWS-LC | C and assembly | 147 ms | 146 ms to 154 ms | 0.92 | 0.89 to 0.98 |
| RustCrypto | Rust | 150 ms | 150 ms to 156 ms | 0.94 | 0.90 to 0.99 |
| CIRCL | Go | 150 ms | 149 ms to 157 ms | 0.94 | 0.93 to 0.95 |
| **sanguine** | Blood | 160 ms | 157 ms to 168 ms | **1** |  |
| OpenSSL | C and assembly | 162 ms | 157 ms to 168 ms | 1.01 | 0.98 to 1.03 |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 431 ms | 406 ms to 741 ms | 0.95 | 0.89 to 1.63 |
| **sanguine** | Blood (WebAssembly) | 456 ms | 452 ms to 468 ms | **1** |  |

### SLH-DSA-SHAKE-192s signing

`slhdsa.shake-192s.sign`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 1.34 s | 1.31 s to 1.79 s | 0.90 | 0.74 to 1.20 |
| slhdsa-c | C | 1.37 s | 1.36 s to 1.77 s | 0.92 | 0.66 to 1.19 |
| CIRCL | Go | 1.42 s | 1.37 s to 1.51 s | 0.96 | 0.71 to 1.02 |
| **sanguine** | Blood | 1.48 s | 1.40 s to 2.14 s | **1** |  |
| Bouncy Castle | Java | 2.01 s | 1.94 s to 2.27 s | 1.36 | 0.96 to 1.39 |
| AWS-LC | C | 2.44 s | 2.40 s to 2.76 s | 1.65 | 1.27 to 1.83 |
| OpenSSL | C | 2.51 s | 2.49 s to 2.59 s | 1.70 | 1.21 to 1.77 |
| integritychain | Rust | 3.06 s | 3.06 s to 3.47 s | 2.07 | 1.62 to 2.34 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| sphincsplus | C | 315 ms | 306 ms to 327 ms | 0.22 | 0.19 to 0.23 |
| RustCrypto | Rust | 1.33 s | 1.33 s to 1.42 s | 0.93 | 0.80 to 0.96 |
| AWS-LC | C and assembly | 1.34 s | 1.34 s to 1.76 s | 0.93 | 0.87 to 1.16 |
| CIRCL | Go | 1.43 s | 1.37 s to 2.48 s | 0.99 | 0.94 to 1.48 |
| OpenSSL | C and assembly | 1.44 s | 1.40 s to 1.63 s | 1.00 | 0.84 to 1.04 |
| **sanguine** | Blood | 1.44 s | 1.44 s to 1.74 s | **1** |  |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| **sanguine** | Blood (WebAssembly) | 4.55 s | 4.10 s to 7.17 s | **1** |  |
| @noble/post-quantum | JavaScript | 4.71 s | 3.69 s to 7.16 s | 1.03 | 0.70 to 1.29 |

### SLH-DSA-SHAKE-192s verification

`slhdsa.shake-192s.verify`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 1.13 ms | 1.13 ms to 1.15 ms | 0.92 | 0.89 to 0.93 |
| CIRCL | Go | 1.17 ms | 1.17 ms to 1.19 ms | 0.95 | 0.93 to 0.97 |
| slhdsa-c | C | 1.18 ms | 1.17 ms to 1.19 ms | 0.96 | 0.94 to 0.97 |
| **sanguine** | Blood | 1.23 ms | 1.22 ms to 1.27 ms | **1** |  |
| Bouncy Castle | Java | 1.63 ms | 1.62 ms to 1.66 ms | 1.33 | 1.30 to 1.34 |
| AWS-LC | C | 2.09 ms | 2.08 ms to 2.13 ms | 1.70 | 1.65 to 1.72 |
| OpenSSL | C | 2.16 ms | 2.15 ms to 2.19 ms | 1.75 | 1.70 to 1.78 |
| integritychain | Rust | 2.34 ms | 2.32 ms to 2.34 ms | 1.90 | 1.84 to 1.91 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| sphincsplus | C | 374 µs | 373 µs to 382 µs | 0.30 | 0.30 to 0.31 |
| AWS-LC | C and assembly | 1.14 ms | 1.14 ms to 1.16 ms | 0.92 | 0.90 to 0.95 |
| RustCrypto | Rust | 1.15 ms | 1.14 ms to 1.15 ms | 0.92 | 0.91 to 0.94 |
| CIRCL | Go | 1.17 ms | 1.16 ms to 1.20 ms | 0.94 | 0.92 to 0.97 |
| OpenSSL | C and assembly | 1.22 ms | 1.21 ms to 1.23 ms | 0.98 | 0.96 to 1.00 |
| **sanguine** | Blood | 1.24 ms | 1.22 ms to 1.26 ms | **1** |  |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 3.23 ms | 3.16 ms to 3.30 ms | 0.89 | 0.85 to 0.93 |
| **sanguine** | Blood (WebAssembly) | 3.63 ms | 3.52 ms to 3.78 ms | **1** |  |

### SLH-DSA-SHAKE-256f key generation

`slhdsa.shake-256f.keygen`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| CIRCL | Go | 6.04 ms | 5.99 ms to 6.39 ms | 0.93 | 0.92 to 0.98 |
| RustCrypto | Rust | 6.12 ms | 6.03 ms to 6.45 ms | 0.94 | 0.93 to 0.98 |
| slhdsa-c | C | 6.16 ms | 6.15 ms to 6.27 ms | 0.95 | 0.94 to 0.96 |
| **sanguine** | Blood | 6.51 ms | 6.49 ms to 6.56 ms | **1** |  |
| Bouncy Castle | Java | 8.71 ms | 8.59 ms to 14.5 ms | 1.34 | 1.32 to 2.22 |
| OpenSSL | C | 11.4 ms | 11.4 ms to 11.7 ms | 1.75 | 1.73 to 1.80 |
| integritychain | Rust | 12.3 ms | 12.1 ms to 13.1 ms | 1.89 | 1.85 to 2.00 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| sphincsplus | C | 1.42 ms | 1.41 ms to 1.45 ms | 0.22 | 0.21 to 0.22 |
| RustCrypto | Rust | 6.08 ms | 6.07 ms to 6.17 ms | 0.92 | 0.92 to 0.95 |
| CIRCL | Go | 6.08 ms | 6.08 ms to 6.17 ms | 0.92 | 0.92 to 0.95 |
| OpenSSL | C and assembly | 6.42 ms | 6.38 ms to 6.72 ms | 0.97 | 0.97 to 1.02 |
| **sanguine** | Blood | 6.59 ms | 6.51 ms to 6.62 ms | **1** |  |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 16.7 ms | 16.5 ms to 16.9 ms | 0.88 | 0.54 to 0.90 |
| **sanguine** | Blood (WebAssembly) | 18.9 ms | 18.8 ms to 31.3 ms | **1** |  |

### SLH-DSA-SHAKE-256f signing

`slhdsa.shake-256f.sign`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| CIRCL | Go | 124 ms | 122 ms to 207 ms | 0.91 | 0.82 to 1.08 |
| slhdsa-c | C | 125 ms | 125 ms to 207 ms | 0.92 | 0.83 to 1.24 |
| RustCrypto | Rust | 125 ms | 123 ms to 186 ms | 0.92 | 0.82 to 1.36 |
| **sanguine** | Blood | 136 ms | 131 ms to 151 ms | **1** |  |
| Bouncy Castle | Java | 208 ms | 190 ms to 295 ms | 1.53 | 1.38 to 1.77 |
| OpenSSL | C | 264 ms | 259 ms to 282 ms | 1.94 | 1.72 to 2.03 |
| integritychain | Rust | 274 ms | 268 ms to 301 ms | 2.01 | 1.78 to 2.29 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| sphincsplus | C | 28.9 ms | 28.8 ms to 30.5 ms | 0.21 | 0.21 to 0.22 |
| CIRCL | Go | 122 ms | 122 ms to 138 ms | 0.90 | 0.88 to 0.93 |
| RustCrypto | Rust | 128 ms | 122 ms to 144 ms | 0.94 | 0.88 to 0.99 |
| OpenSSL | C and assembly | 130 ms | 129 ms to 148 ms | 0.95 | 0.91 to 1.03 |
| **sanguine** | Blood | 137 ms | 132 ms to 152 ms | **1** |  |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 340 ms | 317 ms to 622 ms | 0.84 | 0.68 to 1.23 |
| **sanguine** | Blood (WebAssembly) | 402 ms | 389 ms to 624 ms | **1** |  |

### SLH-DSA-SHAKE-256f verification

`slhdsa.shake-256f.verify`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 3.27 ms | 3.26 ms to 3.40 ms | 0.93 | 0.92 to 0.96 |
| CIRCL | Go | 3.27 ms | 3.22 ms to 3.35 ms | 0.93 | 0.92 to 0.95 |
| slhdsa-c | C | 3.28 ms | 3.27 ms to 3.33 ms | 0.93 | 0.93 to 0.95 |
| **sanguine** | Blood | 3.51 ms | 3.49 ms to 3.53 ms | **1** |  |
| Bouncy Castle | Java | 4.98 ms | 4.68 ms to 5.36 ms | 1.42 | 1.33 to 1.54 |
| OpenSSL | C | 6.07 ms | 6.01 ms to 6.08 ms | 1.73 | 1.71 to 1.74 |
| integritychain | Rust | 6.47 ms | 6.47 ms to 6.56 ms | 1.84 | 1.84 to 1.86 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| sphincsplus | C | 960 µs | 960 µs to 967 µs | 0.27 | 0.25 to 0.27 |
| RustCrypto | Rust | 3.24 ms | 3.24 ms to 3.40 ms | 0.91 | 0.83 to 0.96 |
| CIRCL | Go | 3.25 ms | 3.23 ms to 3.30 ms | 0.91 | 0.85 to 0.93 |
| OpenSSL | C and assembly | 3.40 ms | 3.38 ms to 3.45 ms | 0.96 | 0.88 to 0.97 |
| **sanguine** | Blood | 3.55 ms | 3.53 ms to 3.91 ms | **1** |  |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 9.26 ms | 9.21 ms to 9.52 ms | 0.91 | 0.82 to 0.92 |
| **sanguine** | Blood (WebAssembly) | 10.2 ms | 10.2 ms to 11.6 ms | **1** |  |

### SLH-DSA-SHAKE-256s key generation

`slhdsa.shake-256s.keygen`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| CIRCL | Go | 97.5 ms | 96.0 ms to 110 ms | 0.90 | 0.87 to 1.02 |
| slhdsa-c | C | 97.9 ms | 97.8 ms to 101 ms | 0.91 | 0.88 to 0.92 |
| RustCrypto | Rust | 101 ms | 100 ms to 115 ms | 0.93 | 0.91 to 1.02 |
| **sanguine** | Blood | 108 ms | 107 ms to 113 ms | **1** |  |
| Bouncy Castle | Java | 139 ms | 138 ms to 157 ms | 1.29 | 1.25 to 1.45 |
| AWS-LC | C | 177 ms | 177 ms to 180 ms | 1.64 | 1.61 to 1.66 |
| OpenSSL | C | 184 ms | 181 ms to 201 ms | 1.70 | 1.64 to 1.86 |
| integritychain | Rust | 198 ms | 198 ms to 202 ms | 1.83 | 1.79 to 1.86 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| sphincsplus | C | 22.5 ms | 22.5 ms to 22.8 ms | 0.21 | 0.19 to 0.22 |
| AWS-LC | C and assembly | 95.9 ms | 95.7 ms to 126 ms | 0.90 | 0.89 to 0.92 |
| RustCrypto | Rust | 99.8 ms | 97.9 ms to 110 ms | 0.94 | 0.86 to 1.04 |
| OpenSSL | C and assembly | 102 ms | 101 ms to 103 ms | 0.96 | 0.88 to 0.98 |
| CIRCL | Go | 105 ms | 97.9 ms to 107 ms | 0.99 | 0.91 to 1.01 |
| **sanguine** | Blood | 106 ms | 105 ms to 117 ms | **1** |  |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 272 ms | 267 ms to 281 ms | 0.89 | 0.73 to 0.92 |
| **sanguine** | Blood (WebAssembly) | 306 ms | 299 ms to 375 ms | **1** |  |

### SLH-DSA-SHAKE-256s signing

`slhdsa.shake-256s.sign`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| slhdsa-c | C | 1.18 s | 1.17 s to 1.20 s | 0.92 | 0.87 to 0.94 |
| CIRCL | Go | 1.24 s | 1.21 s to 1.47 s | 0.96 | 0.91 to 1.09 |
| **sanguine** | Blood | 1.29 s | 1.24 s to 1.35 s | **1** |  |
| RustCrypto | Rust | 1.42 s | 1.20 s to 1.67 s | 1.10 | 0.97 to 1.24 |
| Bouncy Castle | Java | 1.75 s | 1.70 s to 2.02 s | 1.36 | 1.26 to 1.50 |
| AWS-LC | C | 2.11 s | 2.11 s to 2.38 s | 1.63 | 1.58 to 1.76 |
| OpenSSL | C | 2.21 s | 2.19 s to 2.49 s | 1.71 | 1.63 to 1.89 |
| integritychain | Rust | 2.64 s | 2.60 s to 3.05 s | 2.05 | 1.94 to 2.26 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| sphincsplus | C | 279 ms | 274 ms to 291 ms | 0.21 | 0.19 to 0.22 |
| RustCrypto | Rust | 1.19 s | 1.16 s to 1.55 s | 0.90 | 0.81 to 1.06 |
| AWS-LC | C and assembly | 1.24 s | 1.15 s to 1.52 s | 0.94 | 0.79 to 1.16 |
| OpenSSL | C and assembly | 1.25 s | 1.24 s to 1.48 s | 0.95 | 0.92 to 1.12 |
| CIRCL | Go | 1.27 s | 1.24 s to 1.43 s | 0.96 | 0.94 to 1.14 |
| **sanguine** | Blood | 1.31 s | 1.26 s to 1.46 s | **1** |  |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| **sanguine** | Blood (WebAssembly) | 3.88 s | 3.68 s to 4.40 s | **1** |  |
| @noble/post-quantum | JavaScript | 3.93 s | 3.28 s to 5.03 s | 1.01 | 0.89 to 1.27 |

### SLH-DSA-SHAKE-256s verification

`slhdsa.shake-256s.verify`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 1.64 ms | 1.63 ms to 1.69 ms | 0.92 | 0.91 to 0.95 |
| slhdsa-c | C | 1.65 ms | 1.65 ms to 1.68 ms | 0.92 | 0.90 to 0.94 |
| CIRCL | Go | 1.67 ms | 1.67 ms to 1.77 ms | 0.94 | 0.93 to 0.98 |
| **sanguine** | Blood | 1.79 ms | 1.76 ms to 1.83 ms | **1** |  |
| Bouncy Castle | Java | 2.34 ms | 2.33 ms to 2.54 ms | 1.31 | 1.30 to 1.35 |
| AWS-LC | C | 2.99 ms | 2.99 ms to 3.03 ms | 1.68 | 1.66 to 1.72 |
| OpenSSL | C | 3.05 ms | 3.05 ms to 3.20 ms | 1.71 | 1.67 to 1.79 |
| integritychain | Rust | 3.30 ms | 3.28 ms to 3.33 ms | 1.85 | 1.83 to 1.89 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| sphincsplus | C | 526 µs | 518 µs to 539 µs | 0.29 | 0.29 to 0.30 |
| RustCrypto | Rust | 1.65 ms | 1.64 ms to 1.72 ms | 0.91 | 0.91 to 0.96 |
| CIRCL | Go | 1.65 ms | 1.64 ms to 1.67 ms | 0.91 | 0.91 to 0.92 |
| AWS-LC | C and assembly | 1.66 ms | 1.65 ms to 1.68 ms | 0.92 | 0.91 to 0.94 |
| OpenSSL | C and assembly | 1.73 ms | 1.71 ms to 1.74 ms | 0.96 | 0.95 to 0.97 |
| **sanguine** | Blood | 1.81 ms | 1.79 ms to 1.83 ms | **1** |  |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 4.58 ms | 4.54 ms to 4.70 ms | 0.89 | 0.85 to 0.92 |
| **sanguine** | Blood (WebAssembly) | 5.15 ms | 5.10 ms to 5.55 ms | **1** |  |

## Libraries and builds

| Library | Version | Lane | Build | Notes |
|---|---|---|---|---|
| [sanguine](https://github.com/AbdelStark/sanguine) | 0.1.0 | portable | blood 0.0.27 and clang-18, --release, default CPU x86-64-v3 | Arithmetic overflow traps in release builds of Blood, and secrets are wiped on every path. The commit is in the result document. |
| [sanguine](https://github.com/AbdelStark/sanguine) | 0.1.0 | native | blood 0.0.27 and clang-18, --release, BLOOD_CPU=native | The same source, compiled for the CPU of the machine. |
| [mlkem-native](https://github.com/pq-code-package/mlkem-native) | 2.1.0 | portable | clang-18 -O3 -march=x86-64-v3 -fomit-frame-pointer, C backend, one translation unit per parameter set | The value barriers are empty inline assembly statements: they emit no instruction. |
| [mlkem-native](https://github.com/pq-code-package/mlkem-native) | 2.1.0 | native | clang-18 -O3 -march=x86-64-v3 -fomit-frame-pointer -mavx2 -mbmi2, x86-64 backends for arithmetic and FIPS 202; if the CPU has AVX-512 F, VL and DQ also -mavx512f -mavx512vl -mavx512dq -mprefer-vector-width=256 | The flags are those of the library's test/mk/auto.mk. The arithmetic is AVX2. Keccak is AVX-512VL on a CPU that has it. |
| [mldsa-native](https://github.com/pq-code-package/mldsa-native) | 2.1.0 | portable | clang-18 -O3 -march=x86-64-v3 -fomit-frame-pointer, C backend, one translation unit per parameter set | Key generation and signing use the _internal functions of the public header, which take the seed and the randomness. The value barriers are empty inline assembly statements: they emit no instruction. |
| [mldsa-native](https://github.com/pq-code-package/mldsa-native) | 2.1.0 | native | clang-18 -O3 -march=x86-64-v3 -fomit-frame-pointer -mavx2 -mbmi2, x86-64 backends for arithmetic and FIPS 202; if the CPU has AVX-512 F, VL and DQ also -mavx512f -mavx512vl -mavx512dq -mprefer-vector-width=256 | The flags are those of the library's test/mk/auto.mk. The arithmetic is AVX2. Keccak is AVX-512VL on a CPU that has it. Key generation and signing use the _internal functions of the public header. |
| [slhdsa-c](https://github.com/pq-code-package/slhdsa-c) | 1e70e4cf6183 | portable | clang-18 -O3 -march=x86-64-v3 -fomit-frame-pointer -std=c99 | A commit, not a release. The library has no x86-64 assembly or intrinsics, so there is no native entry. |
| [sphincsplus](https://github.com/sphincs/sphincsplus) | ef36d20ff358 (branch bas/fips205) | native | clang-18 -O3 -std=c99 -march=native -fomit-frame-pointer -flto, directories sha2-avx2 and shake-avx2 | The reference repository of the SPHINCS+ team. Its master branch is round 3.1 and gives other signatures, so this is its branch for FIPS 205. AVX2 intrinsics: 8 lanes of SHA-256, 4 of SHA-512, 4 of Keccak. The flags are those of its makefiles, which use gcc. |
| [OpenSSL](https://github.com/openssl/openssl) | 4.1.1 | portable | clang-18 -O3 -march=x86-64-v3, Configure linux-x86_64-clang no-shared no-asm | Through EVP. The plain cases read the key into an EVP_PKEY and make a context for it inside the clock. The ready cases use one initialised context again. An encapsulation context always looks its algorithm up by name, because EVP has no call that takes a fetched EVP_KEM. Reading an ML-KEM private key also encapsulates and decapsulates once as a check, which is the default, so the plain decaps case contains that. no-asm makes the value barriers volatile variables. |
| [OpenSSL](https://github.com/openssl/openssl) | 4.1.1 | native | clang-18 -O3 -march=x86-64-v3, Configure linux-x86_64-clang no-shared; assembly chosen at run time | Through EVP, as the no-asm entry, with the same check of ML-KEM private keys. There is assembly for SHA-2, Keccak and the ML-DSA transforms. ML-KEM arithmetic is C on x86-64. The default build of OpenSSL targets older processors, so a packaged OpenSSL can be slower than this entry. |
| [AWS-LC](https://github.com/aws/aws-lc) | 5.19.0 | portable | clang-18 -O3 -march=x86-64-v3, CMake Release with OPENSSL_NO_ASM=1, static | ML-KEM and ML-DSA are copies of mlkem-native and mldsa-native in the library, used through EVP_PKEY, which keeps the encoded bytes: a ready case saves one copy. Deterministic ML-DSA signatures and all of SLH-DSA are functions of internal headers. SLH-DSA has three parameter sets: shake-128s, shake-192s and shake-256s. |
| [AWS-LC](https://github.com/aws/aws-lc) | 5.19.0 | native | clang-18 -O3 -march=x86-64-v3, CMake Release, static; assembly chosen at run time | As the no-asm entry, with the assembly of the library. |
| [Go standard library](https://go.dev/src/crypto/) | 1.27.5 | portable | go 1.27.5, -tags purego, GOAMD64=v3, CGO_ENABLED=0 | Reads private keys as seeds. crypto/mlkem, crypto/mldsa, crypto/sha256, crypto/sha512 and crypto/sha3. The build script checks that no assembly of these packages is linked. Encapsulation with given randomness is in crypto/mlkem/mlkemtest. ML-KEM-512 and SLH-DSA do not exist. The collector runs on the one thread (GOMAXPROCS 1). |
| [Go standard library](https://go.dev/src/crypto/) | 1.27.5 | native | go 1.27.5, GOAMD64=v3, CGO_ENABLED=0 | Reads private keys as seeds. As go-stdlib.portable, with the assembly of SHA-2 and Keccak. The arithmetic of ML-KEM and ML-DSA has no assembly. Go compiles for GOAMD64=v1 by default; this build uses v3. |
| [CIRCL](https://github.com/cloudflare/circl) | 1.6.5 | portable | go 1.27.5, -tags purego, GOAMD64=v3, CGO_ENABLED=0 | The build script checks that no assembly of cryptography is linked. Without the GODEBUG setting, CIRCL finds AVX2 on the processor and prepares four Keccak states for a permutation that the purego build does not have, which is slower. SHA-2 comes from the standard library, also built with purego. |
| [CIRCL](https://github.com/cloudflare/circl) | 1.6.5 | native | go 1.27.5, GOAMD64=v3, CGO_ENABLED=0 | AVX2 assembly for the arithmetic and for four Keccak states at once. SHA-2 comes from the standard library, with its assembly. |
| [Bouncy Castle](https://github.com/bcgit/bc-java) | 1.87 | portable | OpenJDK 21, HotSpot C2, -XX:UseAVX=2 -XX:-UseSHA, serial collector, heap of 512 MiB | The lightweight interface of the unchanged jar, which has no native code. The SHA and SHA-3 intrinsics of HotSpot belong to the classes of the JDK, which are not called here; -XX:-UseSHA makes that certain. -XX:UseAVX=2 keeps the compiler at the vector width of x86-64-v3. Key generation and encapsulation take the fixed bytes from a SecureRandom that replays them. Reading an encoded ML-DSA private key derives the public key again to check it, and mldsa.S.sign includes that. In the ready cases the signer or extractor is initialised before the clock starts. |
| [@noble/post-quantum](https://github.com/paulmillr/noble-post-quantum) | 0.8.2 | javascript | Node.js 24.24.0, the npm packages @noble/post-quantum 0.8.2 and @noble/hashes 2.5.1 as published | The fixtures were generated with this library. The ready cases of ML-KEM use prepare(), which its documentation calls experimental; decapsulation with it still reads the private key on every call. |
| [mlkem](https://github.com/dajiaji/webpqc) | 4.0.0 | javascript | Node.js 24.24.0, the npm package mlkem 4.0.0 as published | ML-KEM only. By default the package calls the Web Cryptography API, which is OpenSSL in Node.js; forceFallback selects its own TypeScript code. The interface returns promises, and the loop awaits each one. Key generation returns the seed as the private key, and decapsulation reads the expanded form. |
| [mlkem-wasm](https://github.com/dchest/mlkem-wasm) | 0.0.7 | javascript | Node.js 24.24.0, the module inside the npm package mlkem-wasm 0.0.7 as published, without Wasm SIMD | Reads private keys as seeds. mlkem-native compiled with Emscripten, ML-KEM-768 only. The interface follows the Web Cryptography API: it returns promises, and the loop awaits each one. Encapsulation draws 32 bytes from the system inside the clock. |
| [sanguine](https://github.com/AbdelStark/sanguine) | 0.1.0 | javascript | Node.js 24.24.0, blood 0.0.27 and clang 18, --release --target wasm32-unknown-unknown, the command of ci.yml | Called through tools/wasm-host/sanguine.mjs, which copies every argument into the module and clears it after the call. The source has no vector code, but the compiler emits Wasm SIMD. Randomness comes from an import that replays the fixed bytes. |
| [libcrux](https://github.com/celabshq/libcrux) | ml-kem 0.0.13, ml-dsa 0.0.13 | portable | rustc 1.100.1, profile release: opt-level 3, lto fat, codegen-units 1, panic abort, -C target-cpu=x86-64-v3, LIBCRUX_DISABLE_SIMD256=1 | The plain ML-KEM cases call validate_public_key and validate_private_key, as the documentation asks and FIPS 203 requires. The .ready cases use the unpacked keys. ML-DSA has no prepared key. |
| [libcrux](https://github.com/celabshq/libcrux) | ml-kem 0.0.13, ml-dsa 0.0.13 | native | rustc 1.100.1, profile release: opt-level 3, lto fat, codegen-units 1, panic abort, -C target-cpu=x86-64-v3 with run-time detection (AVX2) | The plain ML-KEM cases call validate_public_key and validate_private_key, as the documentation asks and FIPS 203 requires. The .ready cases use the unpacked keys. ML-DSA has no prepared key. The .ready cases call the AVX2 module directly, because the unpacked keys exist only there. |
| [RustCrypto](https://github.com/RustCrypto) | ml-dsa 0.1.3, slh-dsa 0.2.0, sha2 0.11.3, sha3 0.12.0, shake 0.1.0 | portable | rustc 1.100.1, profile release: opt-level 3, lto fat, codegen-units 1, panic abort, -C target-cpu=x86-64-v3, --cfg sha2_backend="soft" --cfg keccak_backend="soft" | Expanded private keys go through an interface that the crates mark as deprecated, because they prefer seeds. The zeroize features are off, which is the default. Selection of secret values goes through the cmov crate, which is inline assembly (test and cmov) and has no switch. SLH-DSA key generation from seeds is public but hidden in the documentation. No ML-KEM cases: ml-kem 0.3.8 uses AVX2 intrinsics whenever the CPU has AVX2 and has no switch for its portable code. |
| [RustCrypto](https://github.com/RustCrypto) | ml-kem 0.3.8, ml-dsa 0.1.3, slh-dsa 0.2.0, sha2 0.11.3, sha3 0.12.0, shake 0.1.0 | native | rustc 1.100.1, profile release: opt-level 3, lto fat, codegen-units 1, panic abort, -C target-cpu=x86-64-v3 with run-time detection (SHA-NI, AVX2, AVX-512VL) | Expanded private keys go through an interface that the crates mark as deprecated, because they prefer seeds. The zeroize features are off, which is the default. Selection of secret values goes through the cmov crate, which is inline assembly (test and cmov) and has no switch. SLH-DSA key generation from seeds is public but hidden in the documentation. ml-dsa has no intrinsics of its own. |
| [integritychain](https://github.com/integritychain) | fips203 0.5.0, fips204 0.5.2, fips205 0.5.0 | portable | rustc 1.100.1, profile release: opt-level 3, lto fat, codegen-units 1, panic abort, -C target-cpu=x86-64-v3, feature force-soft of sha2 0.10.9 | By default the sha2 crate under fips205 uses SHA-NI when the CPU has it. This build turns that off for the portable lane. The prepared ML-KEM keys of fips203 are validated bytes, without an expanded matrix. |
| [Graviola](https://github.com/ctz/graviola) | 0.4.6 | native | rustc 1.100.1, profile release: opt-level 3, lto fat, codegen-units 1, panic abort, -C target-cpu=x86-64-v3 with run-time detection (assembly, AVX2, AVX-512, SHA-NI) | Reads private keys as seeds. ML-KEM-768 only. Operations with given randomness use the functions ending in _internal, which are public but hidden in the documentation. They skip the CPU check and the clearing of registers that the documented functions do on entry and exit. The library cannot read a private key, so decapsulation starts from the seed. It has no prepared case for decapsulation, because that consumes the key. The prepared encapsulation key is validated bytes, cloned in every operation. |
| [Zig std.crypto](https://ziglang.org/) | 0.17.1 | portable | zig 0.17.1 build-exe -O ReleaseFast -mcpu=x86_64_v3 | std.crypto has no SLH-DSA. Reading an ML-KEM private key does not check the hash of the public key inside it. ML-KEM, ML-DSA, SHA-512 and Keccak have neither assembly nor vector types in their source. SHA-256 has assembly for SHA-NI, chosen at compile time, and x86_64_v3 does not include it. |
| [Zig std.crypto](https://ziglang.org/) | 0.17.1 | native | zig 0.17.1 build-exe -O ReleaseFast -mcpu=native | std.crypto has no SLH-DSA. Reading an ML-KEM private key does not check the hash of the public key inside it. -mcpu=native is the compiler's default. SHA-256 uses SHA-NI if the CPU has it. For the rest the difference from the portable entry is what the compiler does with more instructions. |
