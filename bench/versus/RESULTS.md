# Results

Written by `node bench/versus/report.mjs` from the files in [results/](results). Do not edit.

Lower is better everywhere. A time is the median over the rounds. The last two columns divide the time by the one of sanguine in the same table: 0.5 takes half as long, 2 takes twice as long. If the interval contains 1, the two are not told apart. [README.md](README.md) explains the method and its limits.

**sanguine must not be used to protect real data, keys or funds.** A fast result here says nothing about safety.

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
| Control: sanguine against itself | 42 cases; typical difference 0.5 percent, largest 1.8 percent; the interval misses 1 in 0 |

### SHA3-256 of 32 bytes

`hash.sha3-256.32`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| Zig std.crypto | Zig | 320 ns | 319 ns to 325 ns | 0.90 | 0.88 to 0.91 |
| RustCrypto | Rust | 330 ns | 329 ns to 333 ns | 0.93 | 0.90 to 0.93 |
| Go standard library | Go | 349 ns | 347 ns to 361 ns | 0.98 | 0.96 to 1.01 |
| **sanguine** | Blood | 357 ns | 355 ns to 365 ns | **1** |  |
| Bouncy Castle | Java | 459 ns | 456 ns to 465 ns | 1.29 | 1.26 to 1.30 |
| OpenSSL | C | 645 ns | 639 ns to 650 ns | 1.81 | 1.77 to 1.82 |
| AWS-LC | C | 646 ns | 639 ns to 734 ns | 1.81 | 1.76 to 2.06 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 312 ns | 310 ns to 312 ns | 0.87 | 0.85 to 0.87 |
| Graviola | Rust | 349 ns | 346 ns to 353 ns | 0.97 | 0.95 to 0.99 |
| AWS-LC | C and assembly | 354 ns | 352 ns to 359 ns | 0.99 | 0.97 to 1.00 |
| OpenSSL | C and assembly | 355 ns | 353 ns to 356 ns | 0.99 | 0.97 to 1.00 |
| **sanguine** | Blood | 359 ns | 356 ns to 364 ns | **1** |  |
| Go standard library | Go | 413 ns | 410 ns to 418 ns | 1.15 | 1.13 to 1.17 |
| Zig std.crypto | Zig | 699 ns | 697 ns to 710 ns | 1.95 | 1.92 to 1.97 |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 1.33 µs | 1.29 µs to 1.38 µs | 0.67 | 0.65 to 0.70 |
| **sanguine** | Blood (WebAssembly) | 1.97 µs | 1.94 µs to 2.01 µs | **1** |  |

### SHA3-256 of 16,384 bytes

`hash.sha3-256.16384`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| Zig std.crypto | Zig | 37.7 µs | 37.5 µs to 38.2 µs | 0.87 | 0.86 to 0.88 |
| Go standard library | Go | 40.0 µs | 39.5 µs to 41.1 µs | 0.92 | 0.91 to 0.94 |
| RustCrypto | Rust | 40.6 µs | 40.2 µs to 55.7 µs | 0.94 | 0.92 to 1.27 |
| **sanguine** | Blood | 43.4 µs | 43.0 µs to 43.8 µs | **1** |  |
| Bouncy Castle | Java | 53.8 µs | 53.4 µs to 54.2 µs | 1.24 | 1.22 to 1.26 |
| OpenSSL | C | 73.9 µs | 73.3 µs to 76.1 µs | 1.70 | 1.69 to 1.75 |
| AWS-LC | C | 74.0 µs | 73.1 µs to 74.5 µs | 1.70 | 1.67 to 1.72 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| Graviola | Rust | 35.0 µs | 34.7 µs to 35.3 µs | 0.80 | 0.80 to 0.81 |
| RustCrypto | Rust | 37.4 µs | 37.0 µs to 39.3 µs | 0.86 | 0.85 to 0.90 |
| OpenSSL | C and assembly | 39.3 µs | 39.2 µs to 39.7 µs | 0.90 | 0.90 to 0.91 |
| AWS-LC | C and assembly | 40.0 µs | 39.5 µs to 40.2 µs | 0.92 | 0.91 to 0.93 |
| **sanguine** | Blood | 43.5 µs | 43.2 µs to 43.8 µs | **1** |  |
| Go standard library | Go | 46.3 µs | 45.8 µs to 48.3 µs | 1.06 | 1.05 to 1.11 |
| Zig std.crypto | Zig | 83.5 µs | 83.3 µs to 84.3 µs | 1.92 | 1.91 to 1.95 |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| **sanguine** | Blood (WebAssembly) | 128 µs | 126 µs to 130 µs | **1** |  |
| @noble/post-quantum | JavaScript | 131 µs | 129 µs to 132 µs | 1.02 | 1.00 to 1.04 |

### SHA3-512 of 32 bytes

`hash.sha3-512.32`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| Zig std.crypto | Zig | 322 ns | 318 ns to 325 ns | 0.87 | 0.84 to 0.89 |
| RustCrypto | Rust | 340 ns | 338 ns to 343 ns | 0.91 | 0.88 to 0.94 |
| Go standard library | Go | 352 ns | 351 ns to 357 ns | 0.95 | 0.91 to 0.98 |
| **sanguine** | Blood | 372 ns | 361 ns to 385 ns | **1** |  |
| Bouncy Castle | Java | 466 ns | 464 ns to 592 ns | 1.25 | 1.23 to 1.57 |
| OpenSSL | C | 646 ns | 643 ns to 660 ns | 1.74 | 1.69 to 1.79 |
| AWS-LC | C | 649 ns | 645 ns to 655 ns | 1.75 | 1.70 to 1.79 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 318 ns | 317 ns to 321 ns | 0.87 | 0.87 to 0.88 |
| Graviola | Rust | 359 ns | 355 ns to 365 ns | 0.99 | 0.97 to 1.00 |
| AWS-LC | C and assembly | 361 ns | 358 ns to 362 ns | 0.99 | 0.98 to 1.00 |
| OpenSSL | C and assembly | 364 ns | 357 ns to 487 ns | 1.00 | 0.98 to 1.33 |
| **sanguine** | Blood | 364 ns | 360 ns to 367 ns | **1** |  |
| Go standard library | Go | 415 ns | 412 ns to 423 ns | 1.14 | 1.13 to 1.17 |
| Zig std.crypto | Zig | 704 ns | 699 ns to 709 ns | 1.93 | 1.91 to 1.95 |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 1.36 µs | 1.28 µs to 1.38 µs | 0.69 | 0.65 to 0.70 |
| **sanguine** | Blood (WebAssembly) | 1.96 µs | 1.96 µs to 2.00 µs | **1** |  |

### SHA3-512 of 16,384 bytes

`hash.sha3-512.16384`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| Zig std.crypto | Zig | 71.1 µs | 70.6 µs to 71.6 µs | 0.89 | 0.88 to 0.91 |
| Go standard library | Go | 72.9 µs | 72.3 µs to 80.1 µs | 0.91 | 0.91 to 1.00 |
| RustCrypto | Rust | 76.2 µs | 75.5 µs to 77.7 µs | 0.96 | 0.94 to 0.97 |
| **sanguine** | Blood | 79.7 µs | 78.5 µs to 81.0 µs | **1** |  |
| Bouncy Castle | Java | 97.9 µs | 96.8 µs to 144 µs | 1.23 | 1.22 to 1.79 |
| AWS-LC | C | 138 µs | 137 µs to 139 µs | 1.73 | 1.70 to 1.76 |
| OpenSSL | C | 140 µs | 138 µs to 167 µs | 1.75 | 1.73 to 2.09 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| Graviola | Rust | 65.5 µs | 65.3 µs to 65.7 µs | 0.82 | 0.80 to 0.83 |
| RustCrypto | Rust | 70.3 µs | 69.8 µs to 71.3 µs | 0.88 | 0.86 to 0.89 |
| OpenSSL | C and assembly | 74.3 µs | 73.3 µs to 78.3 µs | 0.93 | 0.91 to 0.99 |
| AWS-LC | C and assembly | 75.4 µs | 74.2 µs to 77.1 µs | 0.94 | 0.92 to 0.97 |
| **sanguine** | Blood | 80.0 µs | 78.9 µs to 81.9 µs | **1** |  |
| Go standard library | Go | 87.0 µs | 86.7 µs to 88.5 µs | 1.09 | 1.06 to 1.11 |
| Zig std.crypto | Zig | 158 µs | 157 µs to 160 µs | 1.97 | 1.92 to 2.01 |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 229 µs | 228 µs to 234 µs | 0.98 | 0.67 to 0.99 |
| **sanguine** | Blood (WebAssembly) | 234 µs | 232 µs to 340 µs | **1** |  |

### SHA-256 of 32 bytes

`hash.sha256.32`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 226 ns | 223 ns to 232 ns | 0.77 | 0.73 to 0.79 |
| AWS-LC | C | 238 ns | 233 ns to 247 ns | 0.81 | 0.78 to 0.82 |
| OpenSSL | C | 255 ns | 252 ns to 257 ns | 0.87 | 0.82 to 0.88 |
| Zig std.crypto | Zig | 285 ns | 283 ns to 358 ns | 0.97 | 0.93 to 1.21 |
| **sanguine** | Blood | 294 ns | 289 ns to 309 ns | **1** |  |
| Go standard library | Go | 306 ns | 303 ns to 439 ns | 1.04 | 0.99 to 1.48 |
| Bouncy Castle | Java | 363 ns | 354 ns to 398 ns | 1.23 | 1.16 to 1.37 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| Zig std.crypto | Zig | 68.0 ns | 67.2 ns to 68.7 ns | 0.23 | 0.22 to 0.24 |
| RustCrypto | Rust | 78.5 ns | 76.8 ns to 90.1 ns | 0.27 | 0.26 to 0.30 |
| Graviola | Rust | 79.3 ns | 78.8 ns to 81.3 ns | 0.27 | 0.26 to 0.28 |
| AWS-LC | C and assembly | 79.9 ns | 78.5 ns to 87.0 ns | 0.27 | 0.27 to 0.30 |
| OpenSSL | C and assembly | 92.2 ns | 91.5 ns to 92.6 ns | 0.32 | 0.30 to 0.32 |
| Go standard library | Go | 103 ns | 103 ns to 104 ns | 0.35 | 0.33 to 0.36 |
| **sanguine** | Blood | 291 ns | 289 ns to 309 ns | **1** |  |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 546 ns | 533 ns to 829 ns | 0.40 | 0.22 to 0.60 |
| **sanguine** | Blood (WebAssembly) | 1.37 µs | 1.35 µs to 2.53 µs | **1** |  |

### SHA-256 of 16,384 bytes

`hash.sha256.16384`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 51.8 µs | 51.3 µs to 52.6 µs | 0.77 | 0.75 to 0.78 |
| OpenSSL | C | 58.1 µs | 57.8 µs to 58.7 µs | 0.87 | 0.85 to 0.88 |
| AWS-LC | C | 58.5 µs | 58.1 µs to 59.2 µs | 0.87 | 0.85 to 0.88 |
| **sanguine** | Blood | 67.1 µs | 66.8 µs to 68.6 µs | **1** |  |
| Go standard library | Go | 67.3 µs | 66.8 µs to 68.4 µs | 1.00 | 0.98 to 1.02 |
| Zig std.crypto | Zig | 67.4 µs | 67.1 µs to 67.6 µs | 1.00 | 0.98 to 1.01 |
| Bouncy Castle | Java | 88.7 µs | 87.9 µs to 89.8 µs | 1.32 | 1.29 to 1.34 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| Graviola | Rust | 11.9 µs | 11.9 µs to 13.3 µs | 0.18 | 0.18 to 0.20 |
| OpenSSL | C and assembly | 12.0 µs | 11.9 µs to 12.0 µs | 0.18 | 0.18 to 0.18 |
| AWS-LC | C and assembly | 12.0 µs | 11.9 µs to 13.5 µs | 0.18 | 0.18 to 0.20 |
| RustCrypto | Rust | 12.1 µs | 11.9 µs to 12.4 µs | 0.18 | 0.18 to 0.18 |
| Go standard library | Go | 12.1 µs | 12.0 µs to 12.5 µs | 0.18 | 0.18 to 0.19 |
| Zig std.crypto | Zig | 13.4 µs | 13.4 µs to 13.6 µs | 0.20 | 0.20 to 0.20 |
| **sanguine** | Blood | 67.3 µs | 66.7 µs to 67.5 µs | **1** |  |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 94.3 µs | 93.1 µs to 176 µs | 0.99 | 0.63 to 1.85 |
| **sanguine** | Blood (WebAssembly) | 95.6 µs | 94.2 µs to 151 µs | **1** |  |

### SHA-512 of 32 bytes

`hash.sha512.32`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| AWS-LC | C | 268 ns | 265 ns to 277 ns | 0.68 | 0.66 to 0.70 |
| RustCrypto | Rust | 270 ns | 266 ns to 283 ns | 0.68 | 0.67 to 0.71 |
| OpenSSL | C | 275 ns | 272 ns to 279 ns | 0.69 | 0.68 to 0.71 |
| Zig std.crypto | Zig | 356 ns | 352 ns to 361 ns | 0.90 | 0.89 to 0.92 |
| Go standard library | Go | 393 ns | 392 ns to 401 ns | 0.99 | 0.98 to 1.01 |
| **sanguine** | Blood | 396 ns | 391 ns to 400 ns | **1** |  |
| Bouncy Castle | Java | 506 ns | 497 ns to 610 ns | 1.28 | 1.26 to 1.54 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| OpenSSL | C and assembly | 247 ns | 246 ns to 259 ns | 0.63 | 0.62 to 0.66 |
| AWS-LC | C and assembly | 252 ns | 250 ns to 263 ns | 0.64 | 0.63 to 0.67 |
| RustCrypto | Rust | 263 ns | 259 ns to 361 ns | 0.67 | 0.66 to 0.92 |
| Graviola | Rust | 298 ns | 296 ns to 307 ns | 0.76 | 0.75 to 0.78 |
| Go standard library | Go | 306 ns | 304 ns to 310 ns | 0.78 | 0.77 to 0.79 |
| Zig std.crypto | Zig | 371 ns | 369 ns to 380 ns | 0.94 | 0.94 to 0.96 |
| **sanguine** | Blood | 394 ns | 389 ns to 397 ns | **1** |  |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| **sanguine** | Blood (WebAssembly) | 1.57 µs | 1.56 µs to 2.17 µs | **1** |  |
| @noble/post-quantum | JavaScript | 1.76 µs | 1.71 µs to 1.82 µs | 1.12 | 0.81 to 1.14 |

### SHA-512 of 16,384 bytes

`hash.sha512.16384`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 31.8 µs | 31.6 µs to 32.2 µs | 0.72 | 0.70 to 0.73 |
| OpenSSL | C | 32.6 µs | 32.5 µs to 32.7 µs | 0.74 | 0.71 to 0.74 |
| AWS-LC | C | 32.6 µs | 32.5 µs to 32.9 µs | 0.74 | 0.71 to 0.74 |
| Go standard library | Go | 43.2 µs | 42.9 µs to 43.7 µs | 0.97 | 0.95 to 0.98 |
| Zig std.crypto | Zig | 43.3 µs | 43.0 µs to 43.8 µs | 0.98 | 0.94 to 0.99 |
| **sanguine** | Blood | 44.3 µs | 44.2 µs to 45.9 µs | **1** |  |
| Bouncy Castle | Java | 65.4 µs | 64.3 µs to 67.3 µs | 1.48 | 1.43 to 1.51 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| OpenSSL | C and assembly | 27.3 µs | 27.2 µs to 27.9 µs | 0.63 | 0.58 to 0.64 |
| AWS-LC | C and assembly | 30.3 µs | 30.0 µs to 30.5 µs | 0.70 | 0.65 to 0.71 |
| Go standard library | Go | 30.8 µs | 30.7 µs to 31.2 µs | 0.71 | 0.66 to 0.72 |
| RustCrypto | Rust | 31.7 µs | 31.5 µs to 32.9 µs | 0.73 | 0.71 to 0.76 |
| Graviola | Rust | 38.1 µs | 37.9 µs to 38.4 µs | 0.87 | 0.81 to 0.89 |
| Zig std.crypto | Zig | 43.6 µs | 43.3 µs to 44.0 µs | 1.00 | 0.93 to 1.02 |
| **sanguine** | Blood | 43.6 µs | 42.8 µs to 47.0 µs | **1** |  |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| **sanguine** | Blood (WebAssembly) | 65.2 µs | 64.8 µs to 66.0 µs | **1** |  |
| @noble/post-quantum | JavaScript | 191 µs | 189 µs to 193 µs | 2.93 | 2.88 to 2.96 |

### SHAKE128 of 32 bytes

`hash.shake128.32`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| Go standard library | Go | 343 ns | 338 ns to 448 ns | 0.93 | 0.66 to 1.20 |
| RustCrypto | Rust | 344 ns | 343 ns to 353 ns | 0.94 | 0.68 to 0.96 |
| Zig std.crypto | Zig | 367 ns | 343 ns to 536 ns | 1.00 | 0.85 to 1.46 |
| **sanguine** | Blood | 367 ns | 361 ns to 517 ns | **1** |  |
| Bouncy Castle | Java | 465 ns | 459 ns to 532 ns | 1.27 | 0.89 to 1.44 |
| OpenSSL | C | 656 ns | 652 ns to 667 ns | 1.79 | 1.28 to 1.82 |
| AWS-LC | C | 667 ns | 660 ns to 678 ns | 1.82 | 1.30 to 1.85 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 330 ns | 328 ns to 351 ns | 0.90 | 0.90 to 0.96 |
| Graviola | Rust | 360 ns | 358 ns to 370 ns | 0.99 | 0.98 to 1.01 |
| **sanguine** | Blood | 365 ns | 362 ns to 367 ns | **1** |  |
| OpenSSL | C and assembly | 369 ns | 367 ns to 374 ns | 1.01 | 1.00 to 1.03 |
| AWS-LC | C and assembly | 378 ns | 374 ns to 382 ns | 1.04 | 1.02 to 1.05 |
| Go standard library | Go | 404 ns | 401 ns to 435 ns | 1.11 | 1.10 to 1.19 |
| Zig std.crypto | Zig | 726 ns | 715 ns to 739 ns | 1.99 | 1.96 to 2.03 |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| **sanguine** | Blood (WebAssembly) | 1.97 µs | 1.94 µs to 3.44 µs | **1** |  |
| @noble/post-quantum | JavaScript | 2.22 µs | 2.18 µs to 2.30 µs | 1.13 | 0.64 to 1.17 |

### SHAKE128 of 16,384 bytes

`hash.shake128.16384`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| Zig std.crypto | Zig | 30.8 µs | 30.7 µs to 31.0 µs | 0.86 | 0.83 to 0.87 |
| RustCrypto | Rust | 32.8 µs | 32.6 µs to 33.1 µs | 0.92 | 0.88 to 0.93 |
| Go standard library | Go | 33.1 µs | 32.8 µs to 33.3 µs | 0.92 | 0.89 to 0.93 |
| **sanguine** | Blood | 35.8 µs | 35.5 µs to 37.3 µs | **1** |  |
| Bouncy Castle | Java | 46.1 µs | 44.7 µs to 74.3 µs | 1.29 | 1.25 to 2.05 |
| AWS-LC | C | 59.8 µs | 59.6 µs to 60.3 µs | 1.67 | 1.61 to 1.69 |
| OpenSSL | C | 60.8 µs | 59.8 µs to 65.0 µs | 1.70 | 1.64 to 1.82 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| Graviola | Rust | 28.5 µs | 28.3 µs to 29.0 µs | 0.79 | 0.78 to 0.82 |
| RustCrypto | Rust | 30.4 µs | 30.1 µs to 30.7 µs | 0.85 | 0.83 to 0.86 |
| OpenSSL | C and assembly | 32.1 µs | 31.8 µs to 32.9 µs | 0.89 | 0.88 to 0.92 |
| AWS-LC | C and assembly | 33.0 µs | 32.3 µs to 56.7 µs | 0.92 | 0.89 to 1.57 |
| **sanguine** | Blood | 35.8 µs | 35.5 µs to 36.3 µs | **1** |  |
| Go standard library | Go | 37.4 µs | 37.2 µs to 37.8 µs | 1.04 | 1.03 to 1.06 |
| Zig std.crypto | Zig | 68.3 µs | 67.9 µs to 68.7 µs | 1.91 | 1.88 to 1.93 |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| **sanguine** | Blood (WebAssembly) | 105 µs | 104 µs to 110 µs | **1** |  |
| @noble/post-quantum | JavaScript | 111 µs | 110 µs to 184 µs | 1.06 | 1.05 to 1.77 |

### SHAKE256 of 32 bytes

`hash.shake256.32`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| Go standard library | Go | 344 ns | 341 ns to 358 ns | 0.93 | 0.92 to 0.96 |
| Zig std.crypto | Zig | 344 ns | 340 ns to 355 ns | 0.94 | 0.92 to 0.96 |
| RustCrypto | Rust | 348 ns | 344 ns to 464 ns | 0.95 | 0.93 to 1.24 |
| **sanguine** | Blood | 368 ns | 366 ns to 374 ns | **1** |  |
| Bouncy Castle | Java | 467 ns | 465 ns to 470 ns | 1.27 | 1.25 to 1.28 |
| OpenSSL | C | 655 ns | 651 ns to 687 ns | 1.78 | 1.75 to 1.86 |
| AWS-LC | C | 665 ns | 661 ns to 673 ns | 1.81 | 1.79 to 1.83 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 357 ns | 353 ns to 370 ns | 0.96 | 0.76 to 1.00 |
| Graviola | Rust | 361 ns | 356 ns to 371 ns | 0.97 | 0.69 to 1.01 |
| OpenSSL | C and assembly | 366 ns | 365 ns to 370 ns | 0.99 | 0.71 to 1.01 |
| **sanguine** | Blood | 371 ns | 364 ns to 521 ns | **1** |  |
| AWS-LC | C and assembly | 384 ns | 379 ns to 407 ns | 1.03 | 0.77 to 1.05 |
| Go standard library | Go | 415 ns | 410 ns to 423 ns | 1.12 | 0.81 to 1.16 |
| Zig std.crypto | Zig | 725 ns | 722 ns to 738 ns | 1.95 | 1.41 to 2.01 |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| **sanguine** | Blood (WebAssembly) | 2.03 µs | 1.98 µs to 2.13 µs | **1** |  |
| @noble/post-quantum | JavaScript | 2.20 µs | 2.18 µs to 2.37 µs | 1.09 | 1.04 to 1.16 |

### SHAKE256 of 16,384 bytes

`hash.shake256.16384`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| Zig std.crypto | Zig | 37.7 µs | 37.6 µs to 38.1 µs | 0.86 | 0.84 to 0.87 |
| Go standard library | Go | 40.2 µs | 39.8 µs to 44.5 µs | 0.92 | 0.91 to 0.99 |
| RustCrypto | Rust | 40.3 µs | 40.1 µs to 40.9 µs | 0.92 | 0.91 to 0.94 |
| **sanguine** | Blood | 43.7 µs | 43.3 µs to 44.8 µs | **1** |  |
| Bouncy Castle | Java | 54.1 µs | 53.6 µs to 66.9 µs | 1.24 | 1.21 to 1.50 |
| AWS-LC | C | 73.7 µs | 73.5 µs to 74.3 µs | 1.69 | 1.64 to 1.71 |
| OpenSSL | C | 73.8 µs | 73.5 µs to 74.6 µs | 1.69 | 1.65 to 1.71 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| Graviola | Rust | 35.0 µs | 34.9 µs to 37.2 µs | 0.80 | 0.76 to 0.84 |
| RustCrypto | Rust | 38.0 µs | 37.3 µs to 46.1 µs | 0.87 | 0.86 to 1.04 |
| AWS-LC | C and assembly | 39.7 µs | 39.6 µs to 41.8 µs | 0.91 | 0.85 to 0.96 |
| OpenSSL | C and assembly | 39.8 µs | 39.0 µs to 55.5 µs | 0.91 | 0.89 to 1.27 |
| **sanguine** | Blood | 43.6 µs | 43.1 µs to 46.7 µs | **1** |  |
| Go standard library | Go | 46.1 µs | 45.7 µs to 47.2 µs | 1.06 | 1.00 to 1.08 |
| Zig std.crypto | Zig | 83.8 µs | 83.5 µs to 84.4 µs | 1.92 | 1.81 to 1.94 |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| **sanguine** | Blood (WebAssembly) | 127 µs | 127 µs to 128 µs | **1** |  |
| @noble/post-quantum | JavaScript | 137 µs | 131 µs to 218 µs | 1.08 | 1.03 to 1.72 |

### ML-DSA-44 key generation

`mldsa.44.keygen`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mldsa-native | C | 45.5 µs | 45.3 µs to 46.5 µs | 0.61 | 0.59 to 0.62 |
| libcrux | Rust | 67.0 µs | 66.4 µs to 68.2 µs | 0.89 | 0.87 to 0.90 |
| Zig std.crypto | Zig | 75.1 µs | 74.6 µs to 75.6 µs | 1.00 | 0.97 to 1.01 |
| **sanguine** | Blood | 75.2 µs | 74.9 µs to 76.8 µs | **1** |  |
| AWS-LC | C | 80.9 µs | 80.7 µs to 82.2 µs | 1.08 | 1.05 to 1.10 |
| RustCrypto | Rust | 87.2 µs | 85.9 µs to 87.8 µs | 1.16 | 1.13 to 1.17 |
| Bouncy Castle | Java | 91.0 µs | 90.4 µs to 92.9 µs | 1.21 | 1.19 to 1.23 |
| CIRCL | Go | 99.8 µs | 98.4 µs to 103 µs | 1.33 | 1.28 to 1.37 |
| OpenSSL | C | 101 µs | 101 µs to 102 µs | 1.35 | 1.32 to 1.36 |
| integritychain | Rust | 128 µs | 127 µs to 131 µs | 1.70 | 1.66 to 1.74 |
| Go standard library | Go | 164 µs | 160 µs to 165 µs | 2.18 | 2.10 to 2.20 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mldsa-native | C and assembly | 18.4 µs | 18.3 µs to 18.5 µs | 0.23 | 0.23 to 0.24 |
| AWS-LC | C and assembly | 26.8 µs | 26.6 µs to 27.0 µs | 0.34 | 0.34 to 0.35 |
| libcrux | Rust | 30.7 µs | 30.3 µs to 30.9 µs | 0.39 | 0.38 to 0.39 |
| OpenSSL | C and assembly | 36.6 µs | 36.4 µs to 36.8 µs | 0.47 | 0.46 to 0.47 |
| CIRCL | Go | 70.7 µs | 69.8 µs to 74.0 µs | 0.90 | 0.88 to 0.94 |
| **sanguine** | Blood | 78.5 µs | 78.2 µs to 79.5 µs | **1** |  |
| RustCrypto | Rust | 84.9 µs | 83.9 µs to 86.4 µs | 1.08 | 1.06 to 1.09 |
| Zig std.crypto | Zig | 113 µs | 112 µs to 114 µs | 1.44 | 1.42 to 1.46 |
| Go standard library | Go | 169 µs | 166 µs to 172 µs | 2.15 | 2.11 to 2.18 |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 174 µs | 171 µs to 216 µs | 0.97 | 0.96 to 1.21 |
| **sanguine** | Blood (WebAssembly) | 179 µs | 177 µs to 180 µs | **1** |  |

### ML-DSA-44 signing

`mldsa.44.sign`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mldsa-native | C | 150 µs | 148 µs to 155 µs | 0.58 | 0.54 to 0.60 |
| AWS-LC | C | 221 µs | 219 µs to 226 µs | 0.85 | 0.80 to 0.87 |
| libcrux | Rust | 252 µs | 247 µs to 256 µs | 0.97 | 0.92 to 1.00 |
| Zig std.crypto | Zig | 258 µs | 253 µs to 265 µs | 0.99 | 0.96 to 1.02 |
| **sanguine** | Blood | 261 µs | 254 µs to 279 µs | **1** |  |
| integritychain | Rust | 325 µs | 322 µs to 343 µs | 1.25 | 1.21 to 1.35 |
| RustCrypto | Rust | 330 µs | 326 µs to 395 µs | 1.27 | 1.21 to 1.51 |
| CIRCL | Go | 351 µs | 348 µs to 355 µs | 1.35 | 1.27 to 1.39 |
| OpenSSL | C | 453 µs | 449 µs to 457 µs | 1.74 | 1.64 to 1.79 |
| Go standard library | Go | 625 µs | 610 µs to 649 µs | 2.40 | 2.32 to 2.52 |
| Bouncy Castle | Java | 922 µs | 900 µs to 956 µs | 3.54 | 3.10 to 3.70 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mldsa-native | C and assembly | 68.4 µs | 67.6 µs to 68.8 µs | 0.26 | 0.25 to 0.27 |
| AWS-LC | C and assembly | 84.1 µs | 83.3 µs to 86.4 µs | 0.32 | 0.31 to 0.33 |
| libcrux | Rust | 112 µs | 110 µs to 119 µs | 0.43 | 0.40 to 0.46 |
| OpenSSL | C and assembly | 170 µs | 169 µs to 212 µs | 0.66 | 0.62 to 0.82 |
| CIRCL | Go | 225 µs | 223 µs to 231 µs | 0.87 | 0.83 to 0.90 |
| **sanguine** | Blood | 259 µs | 253 µs to 273 µs | **1** |  |
| RustCrypto | Rust | 319 µs | 316 µs to 331 µs | 1.23 | 1.16 to 1.29 |
| Zig std.crypto | Zig | 330 µs | 327 µs to 337 µs | 1.27 | 1.20 to 1.31 |
| Go standard library | Go | 631 µs | 621 µs to 728 µs | 2.43 | 2.30 to 2.80 |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 577 µs | 566 µs to 630 µs | 0.90 | 0.63 to 0.98 |
| **sanguine** | Blood (WebAssembly) | 640 µs | 635 µs to 914 µs | **1** |  |

### ML-DSA-44 signing, prepared key

`mldsa.44.sign.ready`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| Zig std.crypto | Zig | 210 µs | 208 µs to 214 µs | 0.83 | 0.81 to 0.84 |
| **sanguine** | Blood | 254 µs | 252 µs to 259 µs | **1** |  |
| RustCrypto | Rust | 277 µs | 273 µs to 285 µs | 1.09 | 1.07 to 1.13 |
| CIRCL | Go | 281 µs | 278 µs to 286 µs | 1.11 | 1.08 to 1.13 |
| integritychain | Rust | 310 µs | 301 µs to 327 µs | 1.22 | 1.16 to 1.29 |
| OpenSSL | C | 361 µs | 355 µs to 369 µs | 1.42 | 1.39 to 1.45 |
| Bouncy Castle | Java | 371 µs | 367 µs to 407 µs | 1.46 | 1.42 to 1.61 |
| Go standard library | Go | 442 µs | 440 µs to 446 µs | 1.74 | 1.71 to 1.76 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| OpenSSL | C and assembly | 140 µs | 137 µs to 142 µs | 0.55 | 0.54 to 0.56 |
| CIRCL | Go | 180 µs | 178 µs to 183 µs | 0.71 | 0.70 to 0.72 |
| Zig std.crypto | Zig | 250 µs | 248 µs to 251 µs | 0.99 | 0.98 to 0.99 |
| **sanguine** | Blood | 254 µs | 252 µs to 255 µs | **1** |  |
| RustCrypto | Rust | 274 µs | 271 µs to 283 µs | 1.08 | 1.07 to 1.12 |
| Go standard library | Go | 449 µs | 447 µs to 456 µs | 1.77 | 1.76 to 1.80 |

### ML-DSA-44 verification

`mldsa.44.verify`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mldsa-native | C | 45.9 µs | 45.5 µs to 46.8 µs | 0.65 | 0.64 to 0.66 |
| Zig std.crypto | Zig | 69.1 µs | 67.0 µs to 81.7 µs | 0.98 | 0.95 to 1.15 |
| libcrux | Rust | 70.4 µs | 69.3 µs to 91.6 µs | 0.99 | 0.98 to 1.28 |
| **sanguine** | Blood | 70.8 µs | 70.3 µs to 72.2 µs | **1** |  |
| RustCrypto | Rust | 75.5 µs | 74.6 µs to 77.2 µs | 1.07 | 1.05 to 1.08 |
| AWS-LC | C | 80.5 µs | 79.0 µs to 114 µs | 1.14 | 1.11 to 1.61 |
| integritychain | Rust | 83.8 µs | 83.3 µs to 86.3 µs | 1.18 | 1.18 to 1.22 |
| CIRCL | Go | 88.8 µs | 87.7 µs to 91.8 µs | 1.25 | 1.24 to 1.29 |
| Bouncy Castle | Java | 102 µs | 97.0 µs to 127 µs | 1.43 | 1.37 to 1.79 |
| OpenSSL | C | 104 µs | 103 µs to 126 µs | 1.47 | 1.45 to 1.77 |
| Go standard library | Go | 118 µs | 116 µs to 121 µs | 1.66 | 1.63 to 1.72 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mldsa-native | C and assembly | 19.7 µs | 19.5 µs to 23.1 µs | 0.27 | 0.26 to 0.32 |
| AWS-LC | C and assembly | 27.7 µs | 27.5 µs to 28.2 µs | 0.39 | 0.36 to 0.39 |
| libcrux | Rust | 33.2 µs | 32.4 µs to 49.4 µs | 0.46 | 0.44 to 0.67 |
| OpenSSL | C and assembly | 34.9 µs | 33.8 µs to 43.1 µs | 0.49 | 0.46 to 0.56 |
| CIRCL | Go | 63.3 µs | 62.6 µs to 64.0 µs | 0.88 | 0.83 to 0.89 |
| **sanguine** | Blood | 71.9 µs | 71.7 µs to 76.1 µs | **1** |  |
| RustCrypto | Rust | 72.7 µs | 72.0 µs to 75.1 µs | 1.01 | 0.96 to 1.04 |
| Zig std.crypto | Zig | 104 µs | 102 µs to 108 µs | 1.45 | 1.37 to 1.46 |
| Go standard library | Go | 125 µs | 124 µs to 126 µs | 1.73 | 1.63 to 1.75 |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| **sanguine** | Blood (WebAssembly) | 181 µs | 179 µs to 196 µs | **1** |  |
| @noble/post-quantum | JavaScript | 184 µs | 182 µs to 225 µs | 1.02 | 1.01 to 1.24 |

### ML-DSA-44 verification, prepared key

`mldsa.44.verify.ready`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| Zig std.crypto | Zig | 31.5 µs | 31.3 µs to 32.0 µs | 0.44 | 0.34 to 0.45 |
| RustCrypto | Rust | 32.6 µs | 32.4 µs to 33.0 µs | 0.46 | 0.35 to 0.47 |
| CIRCL | Go | 45.6 µs | 45.0 µs to 46.0 µs | 0.64 | 0.49 to 0.65 |
| **sanguine** | Blood | 71.3 µs | 69.9 µs to 92.8 µs | **1** |  |
| integritychain | Rust | 71.3 µs | 70.5 µs to 72.3 µs | 1.00 | 0.78 to 1.02 |
| AWS-LC | C | 78.6 µs | 78.2 µs to 79.6 µs | 1.10 | 0.85 to 1.12 |
| Bouncy Castle | Java | 93.2 µs | 92.6 µs to 95.3 µs | 1.31 | 1.01 to 1.33 |
| OpenSSL | C | 94.3 µs | 93.4 µs to 95.9 µs | 1.32 | 1.02 to 1.36 |
| Go standard library | Go | 116 µs | 115 µs to 116 µs | 1.62 | 1.25 to 1.66 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| AWS-LC | C and assembly | 27.3 µs | 27.2 µs to 27.6 µs | 0.38 | 0.36 to 0.39 |
| OpenSSL | C and assembly | 27.5 µs | 27.3 µs to 28.2 µs | 0.38 | 0.37 to 0.39 |
| CIRCL | Go | 28.1 µs | 28.0 µs to 28.5 µs | 0.39 | 0.38 to 0.40 |
| RustCrypto | Rust | 32.3 µs | 32.2 µs to 33.0 µs | 0.45 | 0.43 to 0.46 |
| Zig std.crypto | Zig | 34.3 µs | 34.0 µs to 35.0 µs | 0.48 | 0.46 to 0.49 |
| **sanguine** | Blood | 71.6 µs | 71.1 µs to 75.0 µs | **1** |  |
| Go standard library | Go | 122 µs | 122 µs to 124 µs | 1.71 | 1.63 to 1.74 |

### ML-DSA-65 key generation

`mldsa.65.keygen`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mldsa-native | C | 79.6 µs | 78.9 µs to 80.0 µs | 0.61 | 0.43 to 0.61 |
| libcrux | Rust | 120 µs | 120 µs to 125 µs | 0.92 | 0.64 to 0.96 |
| Zig std.crypto | Zig | 127 µs | 127 µs to 130 µs | 0.97 | 0.69 to 1.00 |
| **sanguine** | Blood | 131 µs | 130 µs to 187 µs | **1** |  |
| AWS-LC | C | 142 µs | 142 µs to 145 µs | 1.08 | 0.76 to 1.10 |
| RustCrypto | Rust | 150 µs | 147 µs to 155 µs | 1.14 | 0.81 to 1.18 |
| Bouncy Castle | Java | 156 µs | 153 µs to 165 µs | 1.19 | 0.84 to 1.25 |
| CIRCL | Go | 166 µs | 162 µs to 171 µs | 1.27 | 0.90 to 1.30 |
| OpenSSL | C | 186 µs | 181 µs to 217 µs | 1.42 | 1.02 to 1.55 |
| integritychain | Rust | 207 µs | 207 µs to 225 µs | 1.58 | 1.14 to 1.61 |
| Go standard library | Go | 264 µs | 263 µs to 269 µs | 2.02 | 1.42 to 2.06 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mldsa-native | C and assembly | 32.1 µs | 31.9 µs to 32.7 µs | 0.24 | 0.23 to 0.24 |
| AWS-LC | C and assembly | 45.9 µs | 45.7 µs to 63.2 µs | 0.34 | 0.33 to 0.46 |
| libcrux | Rust | 54.2 µs | 53.8 µs to 55.1 µs | 0.40 | 0.39 to 0.40 |
| OpenSSL | C and assembly | 63.1 µs | 62.4 µs to 63.5 µs | 0.46 | 0.45 to 0.47 |
| CIRCL | Go | 119 µs | 119 µs to 120 µs | 0.88 | 0.86 to 0.89 |
| **sanguine** | Blood | 136 µs | 134 µs to 139 µs | **1** |  |
| RustCrypto | Rust | 140 µs | 138 µs to 148 µs | 1.03 | 1.01 to 1.08 |
| Zig std.crypto | Zig | 198 µs | 196 µs to 199 µs | 1.46 | 1.43 to 1.48 |
| Go standard library | Go | 282 µs | 278 µs to 286 µs | 2.07 | 2.04 to 2.12 |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 290 µs | 285 µs to 303 µs | 0.92 | 0.90 to 0.96 |
| **sanguine** | Blood (WebAssembly) | 314 µs | 312 µs to 320 µs | **1** |  |

### ML-DSA-65 signing

`mldsa.65.sign`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mldsa-native | C | 233 µs | 230 µs to 239 µs | 0.56 | 0.55 to 0.58 |
| AWS-LC | C | 345 µs | 340 µs to 366 µs | 0.83 | 0.80 to 0.88 |
| libcrux | Rust | 392 µs | 387 µs to 404 µs | 0.94 | 0.91 to 0.98 |
| Zig std.crypto | Zig | 416 µs | 411 µs to 542 µs | 1.00 | 0.97 to 1.28 |
| **sanguine** | Blood | 417 µs | 406 µs to 428 µs | **1** |  |
| integritychain | Rust | 503 µs | 494 µs to 512 µs | 1.21 | 1.18 to 1.25 |
| RustCrypto | Rust | 507 µs | 494 µs to 648 µs | 1.21 | 1.18 to 1.52 |
| CIRCL | Go | 556 µs | 550 µs to 746 µs | 1.33 | 1.29 to 1.81 |
| OpenSSL | C | 727 µs | 711 µs to 891 µs | 1.74 | 1.71 to 2.08 |
| Bouncy Castle | Java | 925 µs | 781 µs to 1.36 ms | 2.22 | 1.87 to 3.27 |
| Go standard library | Go | 990 µs | 975 µs to 1.12 ms | 2.37 | 2.31 to 2.65 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mldsa-native | C and assembly | 109 µs | 105 µs to 149 µs | 0.27 | 0.25 to 0.36 |
| AWS-LC | C and assembly | 130 µs | 129 µs to 133 µs | 0.32 | 0.31 to 0.33 |
| libcrux | Rust | 174 µs | 171 µs to 176 µs | 0.42 | 0.42 to 0.43 |
| OpenSSL | C and assembly | 269 µs | 267 µs to 351 µs | 0.66 | 0.65 to 0.86 |
| CIRCL | Go | 357 µs | 354 µs to 364 µs | 0.87 | 0.86 to 0.88 |
| **sanguine** | Blood | 410 µs | 404 µs to 414 µs | **1** |  |
| RustCrypto | Rust | 493 µs | 490 µs to 529 µs | 1.20 | 1.19 to 1.29 |
| Zig std.crypto | Zig | 533 µs | 531 µs to 557 µs | 1.30 | 1.29 to 1.36 |
| Go standard library | Go | 1.02 ms | 1.01 ms to 1.06 ms | 2.48 | 2.45 to 2.59 |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 903 µs | 891 µs to 1.63 ms | 0.92 | 0.88 to 1.63 |
| **sanguine** | Blood (WebAssembly) | 985 µs | 971 µs to 1.05 ms | **1** |  |

### ML-DSA-65 signing, prepared key

`mldsa.65.sign.ready`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| Zig std.crypto | Zig | 335 µs | 330 µs to 338 µs | 0.82 | 0.80 to 0.83 |
| **sanguine** | Blood | 410 µs | 404 µs to 416 µs | **1** |  |
| RustCrypto | Rust | 414 µs | 412 µs to 422 µs | 1.01 | 0.99 to 1.03 |
| CIRCL | Go | 439 µs | 433 µs to 449 µs | 1.07 | 1.05 to 1.11 |
| integritychain | Rust | 465 µs | 463 µs to 469 µs | 1.13 | 1.12 to 1.16 |
| OpenSSL | C | 563 µs | 554 µs to 571 µs | 1.37 | 1.35 to 1.39 |
| Go standard library | Go | 711 µs | 703 µs to 726 µs | 1.73 | 1.70 to 1.78 |
| Bouncy Castle | Java | 1.23 ms | 1.19 ms to 1.25 ms | 2.99 | 2.91 to 3.04 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| OpenSSL | C and assembly | 221 µs | 219 µs to 229 µs | 0.54 | 0.53 to 0.55 |
| CIRCL | Go | 284 µs | 282 µs to 285 µs | 0.70 | 0.68 to 0.70 |
| Zig std.crypto | Zig | 392 µs | 385 µs to 402 µs | 0.96 | 0.93 to 0.98 |
| **sanguine** | Blood | 408 µs | 404 µs to 420 µs | **1** |  |
| RustCrypto | Rust | 413 µs | 411 µs to 418 µs | 1.01 | 0.98 to 1.03 |
| Go standard library | Go | 717 µs | 711 µs to 739 µs | 1.76 | 1.70 to 1.82 |

### ML-DSA-65 verification

`mldsa.65.verify`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mldsa-native | C | 77.5 µs | 76.6 µs to 78.7 µs | 0.66 | 0.65 to 0.68 |
| Zig std.crypto | Zig | 110 µs | 110 µs to 113 µs | 0.94 | 0.93 to 0.96 |
| RustCrypto | Rust | 116 µs | 114 µs to 118 µs | 0.98 | 0.97 to 1.00 |
| **sanguine** | Blood | 117 µs | 116 µs to 119 µs | **1** |  |
| libcrux | Rust | 121 µs | 121 µs to 124 µs | 1.03 | 1.02 to 1.07 |
| integritychain | Rust | 134 µs | 133 µs to 139 µs | 1.14 | 1.13 to 1.18 |
| AWS-LC | C | 135 µs | 134 µs to 137 µs | 1.15 | 1.13 to 1.17 |
| CIRCL | Go | 141 µs | 140 µs to 145 µs | 1.20 | 1.19 to 1.24 |
| Bouncy Castle | Java | 161 µs | 158 µs to 169 µs | 1.37 | 1.35 to 1.44 |
| OpenSSL | C | 169 µs | 167 µs to 170 µs | 1.44 | 1.41 to 1.46 |
| Go standard library | Go | 185 µs | 184 µs to 191 µs | 1.58 | 1.56 to 1.63 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mldsa-native | C and assembly | 32.2 µs | 32.1 µs to 32.5 µs | 0.27 | 0.27 to 0.27 |
| AWS-LC | C and assembly | 46.7 µs | 46.0 µs to 47.4 µs | 0.39 | 0.38 to 0.39 |
| OpenSSL | C and assembly | 52.1 µs | 51.5 µs to 65.8 µs | 0.43 | 0.43 to 0.55 |
| libcrux | Rust | 54.2 µs | 53.2 µs to 57.3 µs | 0.45 | 0.44 to 0.47 |
| CIRCL | Go | 107 µs | 104 µs to 126 µs | 0.90 | 0.87 to 1.05 |
| RustCrypto | Rust | 110 µs | 110 µs to 112 µs | 0.92 | 0.91 to 0.94 |
| **sanguine** | Blood | 120 µs | 119 µs to 121 µs | **1** |  |
| Zig std.crypto | Zig | 177 µs | 176 µs to 213 µs | 1.48 | 1.46 to 1.77 |
| Go standard library | Go | 198 µs | 195 µs to 257 µs | 1.65 | 1.63 to 2.14 |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 292 µs | 289 µs to 293 µs | 0.98 | 0.91 to 0.99 |
| **sanguine** | Blood (WebAssembly) | 297 µs | 294 µs to 321 µs | **1** |  |

### ML-DSA-65 verification, prepared key

`mldsa.65.verify.ready`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 40.4 µs | 40.0 µs to 40.6 µs | 0.35 | 0.34 to 0.35 |
| Zig std.crypto | Zig | 46.7 µs | 45.9 µs to 48.5 µs | 0.40 | 0.39 to 0.41 |
| CIRCL | Go | 64.8 µs | 64.1 µs to 65.6 µs | 0.55 | 0.55 to 0.56 |
| integritychain | Rust | 115 µs | 115 µs to 117 µs | 0.99 | 0.98 to 1.00 |
| **sanguine** | Blood | 117 µs | 116 µs to 118 µs | **1** |  |
| AWS-LC | C | 135 µs | 134 µs to 136 µs | 1.15 | 1.14 to 1.16 |
| Bouncy Castle | Java | 150 µs | 148 µs to 154 µs | 1.28 | 1.26 to 1.32 |
| OpenSSL | C | 154 µs | 154 µs to 158 µs | 1.32 | 1.31 to 1.35 |
| Go standard library | Go | 185 µs | 181 µs to 220 µs | 1.59 | 1.55 to 1.87 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 39.9 µs | 39.5 µs to 40.1 µs | 0.33 | 0.33 to 0.34 |
| CIRCL | Go | 40.1 µs | 39.8 µs to 41.9 µs | 0.34 | 0.33 to 0.35 |
| OpenSSL | C and assembly | 42.7 µs | 42.5 µs to 43.8 µs | 0.36 | 0.35 to 0.37 |
| AWS-LC | C and assembly | 45.8 µs | 45.5 µs to 46.3 µs | 0.38 | 0.38 to 0.39 |
| Zig std.crypto | Zig | 49.5 µs | 48.8 µs to 50.1 µs | 0.42 | 0.41 to 0.42 |
| **sanguine** | Blood | 119 µs | 119 µs to 122 µs | **1** |  |
| Go standard library | Go | 198 µs | 195 µs to 200 µs | 1.66 | 1.61 to 1.68 |

### ML-DSA-87 key generation

`mldsa.87.keygen`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mldsa-native | C | 134 µs | 133 µs to 139 µs | 0.65 | 0.64 to 0.67 |
| libcrux | Rust | 197 µs | 194 µs to 204 µs | 0.95 | 0.93 to 0.98 |
| **sanguine** | Blood | 207 µs | 206 µs to 210 µs | **1** |  |
| Zig std.crypto | Zig | 209 µs | 206 µs to 291 µs | 1.01 | 0.99 to 1.41 |
| RustCrypto | Rust | 223 µs | 221 µs to 227 µs | 1.08 | 1.06 to 1.10 |
| AWS-LC | C | 243 µs | 242 µs to 244 µs | 1.17 | 1.15 to 1.18 |
| Bouncy Castle | Java | 251 µs | 246 µs to 324 µs | 1.21 | 1.19 to 1.56 |
| CIRCL | Go | 256 µs | 254 µs to 362 µs | 1.24 | 1.21 to 1.72 |
| OpenSSL | C | 281 µs | 279 µs to 284 µs | 1.36 | 1.34 to 1.37 |
| integritychain | Rust | 313 µs | 310 µs to 317 µs | 1.51 | 1.48 to 1.53 |
| Go standard library | Go | 373 µs | 370 µs to 384 µs | 1.80 | 1.78 to 1.84 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mldsa-native | C and assembly | 50.2 µs | 49.8 µs to 55.7 µs | 0.23 | 0.23 to 0.26 |
| AWS-LC | C and assembly | 74.9 µs | 74.3 µs to 77.2 µs | 0.35 | 0.35 to 0.36 |
| libcrux | Rust | 85.6 µs | 85.1 µs to 86.1 µs | 0.40 | 0.40 to 0.40 |
| OpenSSL | C and assembly | 86.2 µs | 85.4 µs to 87.0 µs | 0.40 | 0.40 to 0.41 |
| CIRCL | Go | 187 µs | 184 µs to 189 µs | 0.88 | 0.86 to 0.88 |
| **sanguine** | Blood | 214 µs | 213 µs to 215 µs | **1** |  |
| RustCrypto | Rust | 215 µs | 213 µs to 222 µs | 1.01 | 1.00 to 1.04 |
| Zig std.crypto | Zig | 329 µs | 327 µs to 331 µs | 1.54 | 1.53 to 1.55 |
| Go standard library | Go | 401 µs | 397 µs to 409 µs | 1.88 | 1.85 to 1.92 |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 468 µs | 460 µs to 489 µs | 0.92 | 0.80 to 0.94 |
| **sanguine** | Blood (WebAssembly) | 506 µs | 501 µs to 590 µs | **1** |  |

### ML-DSA-87 signing

`mldsa.87.sign`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mldsa-native | C | 322 µs | 320 µs to 331 µs | 0.58 | 0.45 to 0.59 |
| AWS-LC | C | 496 µs | 491 µs to 503 µs | 0.89 | 0.68 to 0.90 |
| libcrux | Rust | 532 µs | 528 µs to 578 µs | 0.95 | 0.74 to 1.00 |
| **sanguine** | Blood | 559 µs | 553 µs to 724 µs | **1** |  |
| Zig std.crypto | Zig | 570 µs | 567 µs to 575 µs | 1.02 | 0.79 to 1.03 |
| RustCrypto | Rust | 648 µs | 640 µs to 677 µs | 1.16 | 0.89 to 1.20 |
| integritychain | Rust | 652 µs | 644 µs to 696 µs | 1.17 | 0.96 to 1.22 |
| CIRCL | Go | 737 µs | 733 µs to 851 µs | 1.32 | 1.09 to 1.52 |
| OpenSSL | C | 1.01 ms | 1.00 ms to 1.03 ms | 1.81 | 1.41 to 1.84 |
| Bouncy Castle | Java | 1.08 ms | 1.05 ms to 1.75 ms | 1.94 | 1.82 to 3.13 |
| Go standard library | Go | 1.33 ms | 1.30 ms to 1.36 ms | 2.38 | 1.82 to 2.44 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mldsa-native | C and assembly | 130 µs | 130 µs to 131 µs | 0.24 | 0.19 to 0.24 |
| AWS-LC | C and assembly | 175 µs | 173 µs to 178 µs | 0.32 | 0.25 to 0.32 |
| libcrux | Rust | 241 µs | 239 µs to 299 µs | 0.43 | 0.35 to 0.50 |
| OpenSSL | C and assembly | 354 µs | 350 µs to 357 µs | 0.64 | 0.51 to 0.65 |
| CIRCL | Go | 484 µs | 483 µs to 539 µs | 0.87 | 0.70 to 0.89 |
| **sanguine** | Blood | 555 µs | 548 µs to 695 µs | **1** |  |
| RustCrypto | Rust | 641 µs | 635 µs to 648 µs | 1.16 | 0.92 to 1.17 |
| Zig std.crypto | Zig | 759 µs | 748 µs to 771 µs | 1.37 | 1.08 to 1.40 |
| Go standard library | Go | 1.33 ms | 1.32 ms to 1.37 ms | 2.40 | 1.92 to 2.45 |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 1.23 ms | 1.18 ms to 1.57 ms | 0.92 | 0.88 to 1.16 |
| **sanguine** | Blood (WebAssembly) | 1.34 ms | 1.33 ms to 1.36 ms | **1** |  |

### ML-DSA-87 signing, prepared key

`mldsa.87.sign.ready`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| Zig std.crypto | Zig | 432 µs | 429 µs to 447 µs | 0.77 | 0.73 to 0.80 |
| RustCrypto | Rust | 505 µs | 500 µs to 520 µs | 0.90 | 0.86 to 0.92 |
| CIRCL | Go | 558 µs | 552 µs to 570 µs | 1.00 | 0.94 to 1.02 |
| **sanguine** | Blood | 560 µs | 554 µs to 592 µs | **1** |  |
| integritychain | Rust | 603 µs | 598 µs to 625 µs | 1.08 | 1.02 to 1.12 |
| OpenSSL | C | 753 µs | 748 µs to 786 µs | 1.35 | 1.30 to 1.39 |
| Bouncy Castle | Java | 796 µs | 786 µs to 816 µs | 1.42 | 1.36 to 1.44 |
| Go standard library | Go | 901 µs | 894 µs to 922 µs | 1.61 | 1.52 to 1.65 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| OpenSSL | C and assembly | 279 µs | 275 µs to 300 µs | 0.50 | 0.49 to 0.55 |
| CIRCL | Go | 364 µs | 361 µs to 370 µs | 0.66 | 0.64 to 0.67 |
| Zig std.crypto | Zig | 502 µs | 492 µs to 510 µs | 0.91 | 0.88 to 0.93 |
| RustCrypto | Rust | 507 µs | 493 µs to 518 µs | 0.92 | 0.88 to 0.93 |
| **sanguine** | Blood | 554 µs | 547 µs to 573 µs | **1** |  |
| Go standard library | Go | 920 µs | 906 µs to 963 µs | 1.66 | 1.60 to 1.75 |

### ML-DSA-87 verification

`mldsa.87.verify`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mldsa-native | C | 130 µs | 129 µs to 131 µs | 0.66 | 0.65 to 0.66 |
| Zig std.crypto | Zig | 188 µs | 187 µs to 192 µs | 0.96 | 0.94 to 0.97 |
| RustCrypto | Rust | 189 µs | 186 µs to 251 µs | 0.96 | 0.94 to 1.25 |
| libcrux | Rust | 197 µs | 196 µs to 246 µs | 1.00 | 0.99 to 1.22 |
| **sanguine** | Blood | 197 µs | 196 µs to 201 µs | **1** |  |
| integritychain | Rust | 222 µs | 220 µs to 223 µs | 1.12 | 1.10 to 1.14 |
| AWS-LC | C | 235 µs | 232 µs to 238 µs | 1.19 | 1.17 to 1.20 |
| CIRCL | Go | 237 µs | 229 µs to 251 µs | 1.20 | 1.16 to 1.26 |
| Bouncy Castle | Java | 261 µs | 259 µs to 287 µs | 1.32 | 1.30 to 1.42 |
| OpenSSL | C | 279 µs | 277 µs to 285 µs | 1.42 | 1.39 to 1.44 |
| Go standard library | Go | 296 µs | 294 µs to 300 µs | 1.50 | 1.47 to 1.52 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mldsa-native | C and assembly | 48.7 µs | 48.4 µs to 49.2 µs | 0.24 | 0.20 to 0.25 |
| AWS-LC | C and assembly | 73.7 µs | 73.3 µs to 98.1 µs | 0.36 | 0.30 to 0.49 |
| OpenSSL | C and assembly | 78.7 µs | 76.9 µs to 94.5 µs | 0.39 | 0.32 to 0.47 |
| libcrux | Rust | 88.4 µs | 87.0 µs to 94.3 µs | 0.44 | 0.38 to 0.46 |
| CIRCL | Go | 175 µs | 170 µs to 200 µs | 0.86 | 0.70 to 0.97 |
| RustCrypto | Rust | 182 µs | 179 µs to 194 µs | 0.90 | 0.74 to 0.96 |
| **sanguine** | Blood | 202 µs | 200 µs to 246 µs | **1** |  |
| Zig std.crypto | Zig | 303 µs | 302 µs to 336 µs | 1.50 | 1.25 to 1.64 |
| Go standard library | Go | 321 µs | 319 µs to 322 µs | 1.59 | 1.30 to 1.61 |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 483 µs | 469 µs to 485 µs | 0.96 | 0.94 to 0.97 |
| **sanguine** | Blood (WebAssembly) | 502 µs | 500 µs to 510 µs | **1** |  |

### ML-DSA-87 verification, prepared key

`mldsa.87.verify.ready`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 54.1 µs | 53.8 µs to 55.1 µs | 0.28 | 0.27 to 0.28 |
| Zig std.crypto | Zig | 69.8 µs | 69.2 µs to 70.5 µs | 0.36 | 0.35 to 0.36 |
| CIRCL | Go | 93.1 µs | 92.4 µs to 93.8 µs | 0.47 | 0.47 to 0.48 |
| **sanguine** | Blood | 196 µs | 195 µs to 198 µs | **1** |  |
| integritychain | Rust | 199 µs | 197 µs to 206 µs | 1.01 | 1.00 to 1.05 |
| AWS-LC | C | 232 µs | 231 µs to 234 µs | 1.18 | 1.17 to 1.20 |
| Bouncy Castle | Java | 248 µs | 246 µs to 250 µs | 1.26 | 1.24 to 1.28 |
| OpenSSL | C | 261 µs | 259 µs to 269 µs | 1.33 | 1.32 to 1.36 |
| Go standard library | Go | 296 µs | 294 µs to 396 µs | 1.51 | 1.49 to 2.02 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 54.1 µs | 53.4 µs to 54.5 µs | 0.27 | 0.27 to 0.27 |
| CIRCL | Go | 60.0 µs | 59.7 µs to 60.3 µs | 0.30 | 0.30 to 0.30 |
| OpenSSL | C and assembly | 66.6 µs | 66.0 µs to 67.7 µs | 0.33 | 0.33 to 0.34 |
| Zig std.crypto | Zig | 73.1 µs | 72.7 µs to 74.3 µs | 0.36 | 0.36 to 0.37 |
| AWS-LC | C and assembly | 73.7 µs | 73.3 µs to 74.4 µs | 0.37 | 0.36 to 0.37 |
| **sanguine** | Blood | 201 µs | 199 µs to 203 µs | **1** |  |
| Go standard library | Go | 318 µs | 317 µs to 333 µs | 1.59 | 1.57 to 1.67 |

### ML-KEM-512 decapsulation

`mlkem.512.decaps`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mlkem-native | C | 19.1 µs | 18.9 µs to 19.2 µs | 0.63 | 0.46 to 0.65 |
| libcrux | Rust | 27.4 µs | 27.3 µs to 27.9 µs | 0.91 | 0.66 to 0.94 |
| **sanguine** | Blood | 30.3 µs | 29.5 µs to 41.6 µs | **1** |  |
| AWS-LC | C | 31.5 µs | 30.9 µs to 34.2 µs | 1.04 | 0.82 to 1.13 |
| Zig std.crypto | Zig | 32.2 µs | 31.9 µs to 32.4 µs | 1.06 | 0.78 to 1.09 |
| CIRCL | Go | 44.7 µs | 44.0 µs to 47.0 µs | 1.48 | 1.08 to 1.59 |
| Bouncy Castle | Java | 48.4 µs | 48.1 µs to 65.6 µs | 1.60 | 1.16 to 2.13 |
| integritychain | Rust | 52.3 µs | 51.6 µs to 56.5 µs | 1.73 | 1.36 to 1.78 |
| OpenSSL | C | 86.2 µs | 85.2 µs to 91.2 µs | 2.85 | 2.10 to 3.00 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mlkem-native | C and assembly | 8.60 µs | 8.55 µs to 8.68 µs | 0.31 | 0.29 to 0.31 |
| AWS-LC | C and assembly | 11.1 µs | 11.0 µs to 11.3 µs | 0.40 | 0.38 to 0.41 |
| RustCrypto | Rust | 12.4 µs | 12.3 µs to 12.5 µs | 0.44 | 0.42 to 0.45 |
| libcrux | Rust | 15.5 µs | 15.5 µs to 16.0 µs | 0.55 | 0.53 to 0.57 |
| **sanguine** | Blood | 28.1 µs | 27.9 µs to 29.2 µs | **1** |  |
| CIRCL | Go | 28.6 µs | 28.3 µs to 36.2 µs | 1.02 | 1.00 to 1.26 |
| Zig std.crypto | Zig | 39.5 µs | 39.1 µs to 46.2 µs | 1.41 | 1.36 to 1.57 |
| OpenSSL | C and assembly | 71.7 µs | 70.8 µs to 73.6 µs | 2.56 | 2.49 to 2.61 |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| **sanguine** | Blood (WebAssembly) | 71.2 µs | 70.5 µs to 73.0 µs | **1** |  |
| @noble/post-quantum | JavaScript | 76.5 µs | 75.0 µs to 78.2 µs | 1.07 | 1.04 to 1.10 |
| mlkem | JavaScript | 176 µs | 175 µs to 182 µs | 2.48 | 2.43 to 2.53 |

### ML-KEM-512 decapsulation, prepared key

`mlkem.512.decaps.ready`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| libcrux | Rust | 19.4 µs | 19.3 µs to 19.6 µs | 0.70 | 0.42 to 0.71 |
| Zig std.crypto | Zig | 24.0 µs | 23.8 µs to 24.2 µs | 0.87 | 0.52 to 0.88 |
| OpenSSL | C | 26.0 µs | 25.8 µs to 26.6 µs | 0.94 | 0.57 to 0.97 |
| **sanguine** | Blood | 27.5 µs | 27.2 µs to 45.7 µs | **1** |  |
| AWS-LC | C | 30.9 µs | 30.5 µs to 31.5 µs | 1.12 | 0.67 to 1.15 |
| CIRCL | Go | 32.4 µs | 32.2 µs to 33.7 µs | 1.18 | 0.72 to 1.19 |
| Bouncy Castle | Java | 43.1 µs | 42.9 µs to 45.8 µs | 1.56 | 0.95 to 1.58 |
| integritychain | Rust | 47.7 µs | 47.3 µs to 49.5 µs | 1.73 | 1.04 to 1.81 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 7.57 µs | 7.40 µs to 8.71 µs | 0.29 | 0.28 to 0.34 |
| libcrux | Rust | 8.24 µs | 8.17 µs to 8.29 µs | 0.32 | 0.31 to 0.32 |
| AWS-LC | C and assembly | 10.8 µs | 10.8 µs to 11.3 µs | 0.42 | 0.41 to 0.43 |
| CIRCL | Go | 17.1 µs | 17.0 µs to 18.0 µs | 0.66 | 0.65 to 0.69 |
| OpenSSL | C and assembly | 22.9 µs | 22.7 µs to 23.9 µs | 0.89 | 0.87 to 0.91 |
| **sanguine** | Blood | 25.8 µs | 25.5 µs to 26.4 µs | **1** |  |
| Zig std.crypto | Zig | 27.8 µs | 27.5 µs to 33.2 µs | 1.08 | 1.05 to 1.27 |

### ML-KEM-512 encapsulation

`mlkem.512.encaps`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mlkem-native | C | 15.9 µs | 15.9 µs to 16.6 µs | 0.70 | 0.69 to 0.73 |
| libcrux | Rust | 21.9 µs | 21.6 µs to 22.3 µs | 0.96 | 0.95 to 0.98 |
| **sanguine** | Blood | 22.7 µs | 22.6 µs to 23.0 µs | **1** |  |
| Zig std.crypto | Zig | 25.2 µs | 25.1 µs to 25.5 µs | 1.11 | 1.10 to 1.12 |
| AWS-LC | C | 25.7 µs | 25.4 µs to 26.3 µs | 1.13 | 1.12 to 1.15 |
| OpenSSL | C | 31.5 µs | 31.3 µs to 32.0 µs | 1.39 | 1.37 to 1.40 |
| CIRCL | Go | 32.4 µs | 32.2 µs to 32.8 µs | 1.42 | 1.41 to 1.44 |
| Bouncy Castle | Java | 34.0 µs | 33.8 µs to 46.2 µs | 1.50 | 1.49 to 2.00 |
| integritychain | Rust | 36.9 µs | 36.1 µs to 38.1 µs | 1.62 | 1.59 to 1.68 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mlkem-native | C and assembly | 6.41 µs | 6.36 µs to 6.52 µs | 0.29 | 0.27 to 0.30 |
| AWS-LC | C and assembly | 8.68 µs | 8.52 µs to 8.98 µs | 0.39 | 0.37 to 0.41 |
| RustCrypto | Rust | 9.05 µs | 8.99 µs to 9.33 µs | 0.41 | 0.38 to 0.42 |
| libcrux | Rust | 13.8 µs | 13.5 µs to 14.0 µs | 0.62 | 0.57 to 0.64 |
| **sanguine** | Blood | 22.1 µs | 21.7 µs to 23.6 µs | **1** |  |
| CIRCL | Go | 22.4 µs | 22.1 µs to 23.0 µs | 1.01 | 0.95 to 1.03 |
| OpenSSL | C and assembly | 24.4 µs | 24.2 µs to 24.6 µs | 1.10 | 1.02 to 1.12 |
| Zig std.crypto | Zig | 33.0 µs | 32.7 µs to 33.4 µs | 1.49 | 1.41 to 1.52 |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| **sanguine** | Blood (WebAssembly) | 55.3 µs | 54.5 µs to 79.6 µs | **1** |  |
| @noble/post-quantum | JavaScript | 56.6 µs | 55.1 µs to 74.6 µs | 1.02 | 0.72 to 1.16 |
| mlkem | JavaScript | 127 µs | 125 µs to 130 µs | 2.29 | 1.60 to 2.37 |

### ML-KEM-512 encapsulation, prepared key

`mlkem.512.encaps.ready`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| libcrux | Rust | 12.7 µs | 12.6 µs to 12.7 µs | 0.57 | 0.56 to 0.57 |
| Zig std.crypto | Zig | 16.1 µs | 16.0 µs to 16.1 µs | 0.72 | 0.71 to 0.72 |
| OpenSSL | C | 16.3 µs | 16.1 µs to 16.6 µs | 0.73 | 0.72 to 0.74 |
| CIRCL | Go | 21.9 µs | 21.2 µs to 22.3 µs | 0.98 | 0.94 to 1.00 |
| **sanguine** | Blood | 22.4 µs | 22.2 µs to 22.7 µs | **1** |  |
| AWS-LC | C | 25.7 µs | 25.3 µs to 26.4 µs | 1.15 | 1.13 to 1.18 |
| Bouncy Castle | Java | 34.1 µs | 33.4 µs to 46.5 µs | 1.52 | 1.48 to 2.09 |
| integritychain | Rust | 34.8 µs | 34.6 µs to 35.6 µs | 1.56 | 1.53 to 1.60 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 4.50 µs | 4.47 µs to 4.57 µs | 0.21 | 0.17 to 0.21 |
| libcrux | Rust | 5.26 µs | 5.24 µs to 5.30 µs | 0.24 | 0.19 to 0.25 |
| AWS-LC | C and assembly | 8.41 µs | 8.33 µs to 8.57 µs | 0.39 | 0.31 to 0.40 |
| CIRCL | Go | 11.6 µs | 11.4 µs to 11.8 µs | 0.53 | 0.42 to 0.55 |
| OpenSSL | C and assembly | 14.1 µs | 14.0 µs to 19.0 µs | 0.65 | 0.52 to 0.82 |
| Zig std.crypto | Zig | 18.2 µs | 18.0 µs to 18.4 µs | 0.83 | 0.66 to 0.86 |
| **sanguine** | Blood | 21.8 µs | 21.1 µs to 27.6 µs | **1** |  |

### ML-KEM-512 key generation

`mlkem.512.keygen`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mlkem-native | C | 12.9 µs | 12.9 µs to 13.0 µs | 0.68 | 0.65 to 0.69 |
| libcrux | Rust | 16.2 µs | 16.0 µs to 16.3 µs | 0.86 | 0.81 to 0.87 |
| **sanguine** | Blood | 18.9 µs | 18.7 µs to 19.9 µs | **1** |  |
| Zig std.crypto | Zig | 20.4 µs | 20.3 µs to 20.7 µs | 1.08 | 1.02 to 1.10 |
| AWS-LC | C | 22.5 µs | 22.1 µs to 23.0 µs | 1.19 | 1.13 to 1.22 |
| CIRCL | Go | 27.3 µs | 27.0 µs to 28.2 µs | 1.45 | 1.38 to 1.49 |
| integritychain | Rust | 29.2 µs | 29.0 µs to 29.6 µs | 1.55 | 1.46 to 1.56 |
| OpenSSL | C | 29.3 µs | 28.7 µs to 30.2 µs | 1.56 | 1.45 to 1.60 |
| Bouncy Castle | Java | 32.7 µs | 32.4 µs to 33.0 µs | 1.73 | 1.65 to 1.77 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mlkem-native | C and assembly | 5.32 µs | 5.30 µs to 5.52 µs | 0.29 | 0.28 to 0.30 |
| AWS-LC | C and assembly | 7.45 µs | 7.41 µs to 9.96 µs | 0.41 | 0.39 to 0.54 |
| RustCrypto | Rust | 8.64 µs | 8.53 µs to 8.86 µs | 0.47 | 0.45 to 0.48 |
| libcrux | Rust | 12.3 µs | 12.2 µs to 12.4 µs | 0.67 | 0.64 to 0.68 |
| **sanguine** | Blood | 18.3 µs | 18.1 µs to 19.3 µs | **1** |  |
| CIRCL | Go | 20.5 µs | 20.4 µs to 24.0 µs | 1.13 | 1.07 to 1.15 |
| OpenSSL | C and assembly | 21.6 µs | 21.4 µs to 22.0 µs | 1.18 | 1.11 to 1.20 |
| Zig std.crypto | Zig | 29.1 µs | 28.7 µs to 29.3 µs | 1.59 | 1.51 to 1.61 |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| **sanguine** | Blood (WebAssembly) | 47.9 µs | 47.4 µs to 69.3 µs | **1** |  |
| @noble/post-quantum | JavaScript | 50.8 µs | 50.3 µs to 71.2 µs | 1.06 | 1.03 to 1.08 |
| mlkem | JavaScript | 92.7 µs | 91.2 µs to 143 µs | 1.93 | 1.40 to 3.02 |

### ML-KEM-768 decapsulation

`mlkem.768.decaps`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mlkem-native | C | 29.0 µs | 28.7 µs to 39.8 µs | 0.63 | 0.63 to 0.86 |
| libcrux | Rust | 41.1 µs | 40.7 µs to 41.4 µs | 0.89 | 0.88 to 0.90 |
| **sanguine** | Blood | 46.0 µs | 45.6 µs to 46.7 µs | **1** |  |
| AWS-LC | C | 48.0 µs | 47.9 µs to 49.1 µs | 1.04 | 1.04 to 1.06 |
| Zig std.crypto | Zig | 48.7 µs | 48.6 µs to 49.6 µs | 1.06 | 1.05 to 1.08 |
| CIRCL | Go | 70.0 µs | 69.0 µs to 71.4 µs | 1.52 | 1.50 to 1.55 |
| Bouncy Castle | Java | 72.8 µs | 72.0 µs to 75.2 µs | 1.58 | 1.57 to 1.64 |
| integritychain | Rust | 78.7 µs | 78.3 µs to 79.6 µs | 1.71 | 1.69 to 1.73 |
| Go standard library | Go | 116 µs | 115 µs to 165 µs | 2.52 | 2.48 to 3.59 |
| OpenSSL | C | 128 µs | 127 µs to 131 µs | 2.79 | 2.74 to 2.86 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mlkem-native | C and assembly | 13.2 µs | 13.2 µs to 13.3 µs | 0.30 | 0.30 to 0.31 |
| AWS-LC | C and assembly | 17.3 µs | 17.2 µs to 24.3 µs | 0.40 | 0.39 to 0.56 |
| RustCrypto | Rust | 19.2 µs | 18.9 µs to 19.4 µs | 0.44 | 0.43 to 0.45 |
| libcrux | Rust | 20.9 µs | 20.8 µs to 21.1 µs | 0.48 | 0.47 to 0.48 |
| Graviola | Rust | 21.0 µs | 20.9 µs to 21.2 µs | 0.48 | 0.48 to 0.49 |
| **sanguine** | Blood | 43.5 µs | 43.1 µs to 44.0 µs | **1** |  |
| CIRCL | Go | 45.3 µs | 45.1 µs to 46.5 µs | 1.04 | 1.03 to 1.06 |
| Zig std.crypto | Zig | 62.5 µs | 62.0 µs to 64.5 µs | 1.44 | 1.42 to 1.48 |
| OpenSSL | C and assembly | 109 µs | 108 µs to 127 µs | 2.50 | 2.48 to 2.89 |
| Go standard library | Go | 122 µs | 119 µs to 142 µs | 2.80 | 2.74 to 3.23 |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mlkem-wasm | C (WebAssembly) | 107 µs | 106 µs to 107 µs | 0.96 | 0.89 to 0.97 |
| **sanguine** | Blood (WebAssembly) | 112 µs | 111 µs to 120 µs | **1** |  |
| @noble/post-quantum | JavaScript | 115 µs | 113 µs to 205 µs | 1.03 | 0.98 to 1.77 |
| mlkem | JavaScript | 252 µs | 249 µs to 353 µs | 2.26 | 2.16 to 2.93 |

### ML-KEM-768 decapsulation, prepared key

`mlkem.768.decaps.ready`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| libcrux | Rust | 25.5 µs | 25.4 µs to 25.9 µs | 0.60 | 0.56 to 0.61 |
| Zig std.crypto | Zig | 33.0 µs | 32.8 µs to 33.2 µs | 0.78 | 0.71 to 0.78 |
| OpenSSL | C | 36.6 µs | 36.2 µs to 36.7 µs | 0.86 | 0.79 to 0.87 |
| **sanguine** | Blood | 42.5 µs | 42.2 µs to 46.3 µs | **1** |  |
| AWS-LC | C | 47.3 µs | 47.2 µs to 48.3 µs | 1.11 | 1.04 to 1.13 |
| CIRCL | Go | 48.1 µs | 47.3 µs to 50.3 µs | 1.13 | 1.06 to 1.19 |
| Go standard library | Go | 64.0 µs | 63.0 µs to 65.0 µs | 1.50 | 1.39 to 1.53 |
| Bouncy Castle | Java | 67.1 µs | 66.5 µs to 69.2 µs | 1.58 | 1.49 to 1.62 |
| integritychain | Rust | 72.3 µs | 71.9 µs to 73.5 µs | 1.70 | 1.56 to 1.72 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 9.39 µs | 9.28 µs to 9.90 µs | 0.23 | 0.23 to 0.25 |
| libcrux | Rust | 10.1 µs | 9.98 µs to 10.6 µs | 0.25 | 0.25 to 0.26 |
| AWS-LC | C and assembly | 17.0 µs | 16.8 µs to 17.0 µs | 0.42 | 0.42 to 0.43 |
| CIRCL | Go | 23.5 µs | 23.2 µs to 23.6 µs | 0.59 | 0.58 to 0.60 |
| OpenSSL | C and assembly | 33.3 µs | 33.0 µs to 34.3 µs | 0.83 | 0.82 to 0.86 |
| Zig std.crypto | Zig | 38.1 µs | 37.6 µs to 39.7 µs | 0.95 | 0.93 to 1.00 |
| **sanguine** | Blood | 40.0 µs | 39.6 µs to 40.4 µs | **1** |  |
| Go standard library | Go | 65.6 µs | 64.1 µs to 66.9 µs | 1.64 | 1.60 to 1.67 |

### ML-KEM-768 encapsulation

`mlkem.768.encaps`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mlkem-native | C | 24.8 µs | 24.8 µs to 25.4 µs | 0.68 | 0.67 to 0.70 |
| libcrux | Rust | 33.9 µs | 33.6 µs to 34.7 µs | 0.93 | 0.92 to 0.95 |
| **sanguine** | Blood | 36.4 µs | 36.0 µs to 36.9 µs | **1** |  |
| Zig std.crypto | Zig | 40.0 µs | 39.9 µs to 40.6 µs | 1.10 | 1.09 to 1.12 |
| AWS-LC | C | 40.4 µs | 40.1 µs to 40.7 µs | 1.11 | 1.09 to 1.12 |
| OpenSSL | C | 50.3 µs | 50.1 µs to 51.2 µs | 1.38 | 1.37 to 1.41 |
| CIRCL | Go | 53.5 µs | 53.2 µs to 54.1 µs | 1.47 | 1.44 to 1.48 |
| Bouncy Castle | Java | 55.0 µs | 54.2 µs to 71.5 µs | 1.51 | 1.49 to 1.94 |
| integritychain | Rust | 57.6 µs | 56.8 µs to 59.4 µs | 1.58 | 1.55 to 1.63 |
| Go standard library | Go | 79.9 µs | 79.5 µs to 110 µs | 2.20 | 2.16 to 3.00 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mlkem-native | C and assembly | 9.91 µs | 9.85 µs to 11.5 µs | 0.28 | 0.28 to 0.32 |
| Graviola | Rust | 12.5 µs | 12.5 µs to 13.1 µs | 0.36 | 0.35 to 0.37 |
| AWS-LC | C and assembly | 13.9 µs | 13.8 µs to 17.5 µs | 0.39 | 0.38 to 0.50 |
| RustCrypto | Rust | 14.2 µs | 14.0 µs to 14.4 µs | 0.40 | 0.39 to 0.41 |
| libcrux | Rust | 18.0 µs | 17.8 µs to 22.4 µs | 0.51 | 0.50 to 0.63 |
| **sanguine** | Blood | 35.2 µs | 34.7 µs to 36.0 µs | **1** |  |
| CIRCL | Go | 36.8 µs | 36.5 µs to 41.0 µs | 1.05 | 1.02 to 1.16 |
| OpenSSL | C and assembly | 39.4 µs | 39.1 µs to 40.0 µs | 1.12 | 1.10 to 1.15 |
| Zig std.crypto | Zig | 54.2 µs | 54.0 µs to 55.5 µs | 1.54 | 1.52 to 1.56 |
| Go standard library | Go | 88.6 µs | 85.7 µs to 164 µs | 2.52 | 2.43 to 4.59 |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mlkem-wasm (randomised) | C (WebAssembly) | 54.8 µs | 54.6 µs to 56.5 µs | 0.61 | 0.59 to 0.63 |
| @noble/post-quantum | JavaScript | 88.7 µs | 86.9 µs to 92.8 µs | 0.99 | 0.93 to 1.02 |
| **sanguine** | Blood (WebAssembly) | 89.8 µs | 87.9 µs to 94.3 µs | **1** |  |
| mlkem | JavaScript | 191 µs | 187 µs to 272 µs | 2.12 | 2.01 to 3.05 |

### ML-KEM-768 encapsulation, prepared key

`mlkem.768.encaps.ready`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| libcrux | Rust | 17.2 µs | 17.1 µs to 17.4 µs | 0.48 | 0.48 to 0.49 |
| Zig std.crypto | Zig | 22.5 µs | 22.4 µs to 23.0 µs | 0.63 | 0.63 to 0.65 |
| OpenSSL | C | 23.1 µs | 22.8 µs to 23.9 µs | 0.65 | 0.64 to 0.67 |
| CIRCL | Go | 32.9 µs | 32.4 µs to 34.0 µs | 0.92 | 0.91 to 0.96 |
| **sanguine** | Blood | 35.6 µs | 35.4 µs to 36.0 µs | **1** |  |
| AWS-LC | C | 40.3 µs | 39.8 µs to 41.0 µs | 1.13 | 1.12 to 1.15 |
| Bouncy Castle | Java | 54.1 µs | 53.4 µs to 55.9 µs | 1.52 | 1.49 to 1.57 |
| integritychain | Rust | 54.6 µs | 53.7 µs to 85.4 µs | 1.53 | 1.51 to 2.41 |
| Go standard library | Go | 62.6 µs | 61.8 µs to 63.0 µs | 1.76 | 1.74 to 1.77 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 5.00 µs | 4.92 µs to 5.08 µs | 0.15 | 0.10 to 0.15 |
| libcrux | Rust | 5.70 µs | 5.65 µs to 5.80 µs | 0.17 | 0.11 to 0.17 |
| Graviola | Rust | 11.4 µs | 11.3 µs to 11.5 µs | 0.33 | 0.23 to 0.34 |
| AWS-LC | C and assembly | 13.6 µs | 13.4 µs to 13.8 µs | 0.40 | 0.27 to 0.40 |
| CIRCL | Go | 15.8 µs | 15.6 µs to 20.1 µs | 0.46 | 0.32 to 0.59 |
| OpenSSL | C and assembly | 21.2 µs | 20.9 µs to 21.7 µs | 0.62 | 0.43 to 0.63 |
| Zig std.crypto | Zig | 24.7 µs | 24.5 µs to 25.3 µs | 0.72 | 0.49 to 0.73 |
| **sanguine** | Blood | 34.3 µs | 34.0 µs to 50.3 µs | **1** |  |
| Go standard library | Go | 66.0 µs | 65.8 µs to 67.4 µs | 1.93 | 1.32 to 1.96 |

### ML-KEM-768 key generation

`mlkem.768.keygen`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mlkem-native | C | 21.4 µs | 21.3 µs to 29.5 µs | 0.69 | 0.54 to 0.72 |
| libcrux | Rust | 25.2 µs | 25.1 µs to 25.7 µs | 0.81 | 0.63 to 0.84 |
| **sanguine** | Blood | 31.1 µs | 30.5 µs to 40.3 µs | **1** |  |
| Zig std.crypto | Zig | 33.4 µs | 33.3 µs to 34.2 µs | 1.07 | 0.85 to 1.09 |
| AWS-LC | C | 37.1 µs | 36.8 µs to 37.2 µs | 1.19 | 0.92 to 1.22 |
| CIRCL | Go | 46.2 µs | 45.8 µs to 46.6 µs | 1.49 | 1.15 to 1.52 |
| integritychain | Rust | 48.0 µs | 47.0 µs to 49.0 µs | 1.54 | 1.21 to 1.57 |
| OpenSSL | C | 49.5 µs | 49.0 µs to 51.8 µs | 1.59 | 1.23 to 1.67 |
| Go standard library | Go | 52.6 µs | 51.8 µs to 53.7 µs | 1.69 | 1.32 to 1.74 |
| Bouncy Castle | Java | 54.6 µs | 53.3 µs to 74.7 µs | 1.76 | 1.42 to 1.97 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mlkem-native | C and assembly | 8.96 µs | 8.91 µs to 9.01 µs | 0.30 | 0.28 to 0.30 |
| Graviola | Rust | 9.96 µs | 9.92 µs to 10.2 µs | 0.33 | 0.32 to 0.34 |
| AWS-LC | C and assembly | 12.8 µs | 12.6 µs to 13.6 µs | 0.43 | 0.40 to 0.45 |
| RustCrypto | Rust | 13.4 µs | 13.3 µs to 13.8 µs | 0.45 | 0.42 to 0.47 |
| libcrux | Rust | 15.7 µs | 15.5 µs to 15.9 µs | 0.52 | 0.50 to 0.53 |
| **sanguine** | Blood | 30.1 µs | 29.7 µs to 31.9 µs | **1** |  |
| OpenSSL | C and assembly | 33.4 µs | 33.1 µs to 33.8 µs | 1.11 | 1.05 to 1.13 |
| CIRCL | Go | 35.6 µs | 34.5 µs to 40.2 µs | 1.18 | 1.13 to 1.26 |
| Zig std.crypto | Zig | 47.4 µs | 47.1 µs to 47.9 µs | 1.57 | 1.49 to 1.60 |
| Go standard library | Go | 56.2 µs | 55.3 µs to 59.1 µs | 1.86 | 1.78 to 1.95 |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mlkem-wasm | C (WebAssembly) | 48.8 µs | 48.1 µs to 55.5 µs | 0.63 | 0.61 to 0.71 |
| **sanguine** | Blood (WebAssembly) | 78.0 µs | 76.7 µs to 78.9 µs | **1** |  |
| @noble/post-quantum | JavaScript | 79.8 µs | 79.3 µs to 82.7 µs | 1.02 | 1.02 to 1.05 |
| mlkem | JavaScript | 141 µs | 140 µs to 142 µs | 1.81 | 1.79 to 1.84 |

### ML-KEM-1024 decapsulation

`mlkem.1024.decaps`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mlkem-native | C | 42.5 µs | 42.1 µs to 61.7 µs | 0.63 | 0.49 to 0.64 |
| libcrux | Rust | 58.7 µs | 58.1 µs to 60.7 µs | 0.87 | 0.63 to 0.90 |
| **sanguine** | Blood | 67.8 µs | 66.5 µs to 96.9 µs | **1** |  |
| AWS-LC | C | 70.2 µs | 69.4 µs to 80.6 µs | 1.04 | 0.84 to 1.10 |
| Zig std.crypto | Zig | 71.3 µs | 71.1 µs to 71.4 µs | 1.05 | 0.74 to 1.07 |
| CIRCL | Go | 98.5 µs | 97.3 µs to 138 µs | 1.45 | 1.43 to 1.48 |
| Bouncy Castle | Java | 106 µs | 103 µs to 164 µs | 1.56 | 1.51 to 2.46 |
| integritychain | Rust | 111 µs | 110 µs to 113 µs | 1.64 | 1.16 to 1.68 |
| OpenSSL | C | 180 µs | 179 µs to 183 µs | 2.65 | 1.87 to 2.72 |
| Go standard library | Go | 181 µs | 178 µs to 184 µs | 2.67 | 1.88 to 2.72 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mlkem-native | C and assembly | 18.0 µs | 17.9 µs to 18.5 µs | 0.28 | 0.20 to 0.29 |
| AWS-LC | C and assembly | 24.6 µs | 24.4 µs to 24.7 µs | 0.39 | 0.27 to 0.39 |
| RustCrypto | Rust | 26.7 µs | 26.4 µs to 27.0 µs | 0.42 | 0.30 to 0.43 |
| libcrux | Rust | 28.9 µs | 28.6 µs to 29.4 µs | 0.45 | 0.32 to 0.46 |
| **sanguine** | Blood | 63.7 µs | 62.5 µs to 89.8 µs | **1** |  |
| CIRCL | Go | 66.3 µs | 65.7 µs to 68.7 µs | 1.04 | 0.74 to 1.08 |
| Zig std.crypto | Zig | 93.9 µs | 93.4 µs to 94.5 µs | 1.47 | 1.04 to 1.50 |
| OpenSSL | C and assembly | 153 µs | 151 µs to 158 µs | 2.40 | 1.70 to 2.50 |
| Go standard library | Go | 188 µs | 186 µs to 190 µs | 2.94 | 2.09 to 3.01 |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| **sanguine** | Blood (WebAssembly) | 163 µs | 160 µs to 166 µs | **1** |  |
| @noble/post-quantum | JavaScript | 163 µs | 162 µs to 164 µs | 1.00 | 0.98 to 1.02 |
| mlkem | JavaScript | 384 µs | 380 µs to 389 µs | 2.35 | 2.29 to 2.40 |

### ML-KEM-1024 decapsulation, prepared key

`mlkem.1024.decaps.ready`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| libcrux | Rust | 33.8 µs | 33.5 µs to 34.1 µs | 0.54 | 0.54 to 0.55 |
| Zig std.crypto | Zig | 45.4 µs | 45.2 µs to 46.1 µs | 0.73 | 0.72 to 0.74 |
| OpenSSL | C | 50.2 µs | 50.0 µs to 50.9 µs | 0.81 | 0.80 to 0.82 |
| **sanguine** | Blood | 62.3 µs | 61.8 µs to 62.9 µs | **1** |  |
| CIRCL | Go | 63.1 µs | 62.7 µs to 63.5 µs | 1.01 | 1.00 to 1.03 |
| AWS-LC | C | 69.7 µs | 69.1 µs to 70.1 µs | 1.12 | 1.11 to 1.13 |
| Bouncy Castle | Java | 97.0 µs | 96.1 µs to 99.7 µs | 1.56 | 1.54 to 1.60 |
| Go standard library | Go | 101 µs | 99.8 µs to 108 µs | 1.62 | 1.60 to 1.73 |
| integritychain | Rust | 103 µs | 103 µs to 137 µs | 1.66 | 1.64 to 2.21 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 12.8 µs | 12.7 µs to 14.7 µs | 0.22 | 0.22 to 0.25 |
| libcrux | Rust | 14.2 µs | 14.1 µs to 14.8 µs | 0.24 | 0.24 to 0.25 |
| AWS-LC | C and assembly | 24.3 µs | 24.1 µs to 24.3 µs | 0.41 | 0.41 to 0.42 |
| CIRCL | Go | 30.5 µs | 30.4 µs to 30.9 µs | 0.52 | 0.52 to 0.53 |
| OpenSSL | C and assembly | 45.5 µs | 45.2 µs to 46.8 µs | 0.77 | 0.77 to 0.80 |
| Zig std.crypto | Zig | 51.6 µs | 51.3 µs to 51.9 µs | 0.88 | 0.87 to 0.88 |
| **sanguine** | Blood | 58.8 µs | 58.3 µs to 59.3 µs | **1** |  |
| Go standard library | Go | 102 µs | 101 µs to 108 µs | 1.74 | 1.71 to 1.84 |

### ML-KEM-1024 encapsulation

`mlkem.1024.encaps`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mlkem-native | C | 36.9 µs | 36.7 µs to 38.0 µs | 0.67 | 0.67 to 0.69 |
| libcrux | Rust | 50.3 µs | 50.0 µs to 50.6 µs | 0.92 | 0.91 to 0.93 |
| **sanguine** | Blood | 54.7 µs | 54.0 µs to 55.2 µs | **1** |  |
| Zig std.crypto | Zig | 59.9 µs | 59.6 µs to 61.3 µs | 1.09 | 1.08 to 1.12 |
| AWS-LC | C | 60.5 µs | 59.8 µs to 62.1 µs | 1.11 | 1.09 to 1.15 |
| OpenSSL | C | 78.1 µs | 77.5 µs to 82.9 µs | 1.43 | 1.41 to 1.52 |
| CIRCL | Go | 78.7 µs | 77.6 µs to 79.3 µs | 1.44 | 1.41 to 1.46 |
| Bouncy Castle | Java | 80.7 µs | 80.5 µs to 82.9 µs | 1.47 | 1.46 to 1.52 |
| integritychain | Rust | 84.0 µs | 83.2 µs to 85.7 µs | 1.53 | 1.51 to 1.58 |
| Go standard library | Go | 130 µs | 129 µs to 131 µs | 2.38 | 2.36 to 2.41 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mlkem-native | C and assembly | 13.5 µs | 13.5 µs to 13.7 µs | 0.26 | 0.26 to 0.26 |
| AWS-LC | C and assembly | 19.8 µs | 19.7 µs to 20.2 µs | 0.38 | 0.38 to 0.39 |
| RustCrypto | Rust | 20.2 µs | 20.0 µs to 20.6 µs | 0.39 | 0.38 to 0.40 |
| libcrux | Rust | 24.5 µs | 24.3 µs to 25.2 µs | 0.47 | 0.47 to 0.48 |
| **sanguine** | Blood | 51.7 µs | 51.5 µs to 52.2 µs | **1** |  |
| CIRCL | Go | 55.1 µs | 54.7 µs to 55.7 µs | 1.07 | 1.05 to 1.08 |
| OpenSSL | C and assembly | 58.5 µs | 58.1 µs to 66.0 µs | 1.13 | 1.12 to 1.28 |
| Zig std.crypto | Zig | 83.0 µs | 82.5 µs to 84.1 µs | 1.61 | 1.59 to 1.63 |
| Go standard library | Go | 141 µs | 140 µs to 146 µs | 2.73 | 2.70 to 2.82 |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| @noble/post-quantum | JavaScript | 130 µs | 130 µs to 135 µs | 0.97 | 0.91 to 1.01 |
| **sanguine** | Blood (WebAssembly) | 134 µs | 132 µs to 143 µs | **1** |  |
| mlkem | JavaScript | 290 µs | 283 µs to 298 µs | 2.16 | 2.00 to 2.23 |

### ML-KEM-1024 encapsulation, prepared key

`mlkem.1024.encaps.ready`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| libcrux | Rust | 23.2 µs | 23.0 µs to 24.0 µs | 0.43 | 0.43 to 0.45 |
| Zig std.crypto | Zig | 31.5 µs | 31.4 µs to 32.1 µs | 0.59 | 0.58 to 0.60 |
| OpenSSL | C | 32.3 µs | 32.1 µs to 32.6 µs | 0.60 | 0.60 to 0.61 |
| CIRCL | Go | 44.8 µs | 44.4 µs to 51.6 µs | 0.84 | 0.82 to 0.96 |
| **sanguine** | Blood | 53.6 µs | 53.1 µs to 53.9 µs | **1** |  |
| AWS-LC | C | 60.3 µs | 59.9 µs to 60.9 µs | 1.12 | 1.12 to 1.14 |
| Bouncy Castle | Java | 80.2 µs | 79.8 µs to 100 µs | 1.50 | 1.49 to 1.87 |
| integritychain | Rust | 80.9 µs | 80.4 µs to 83.9 µs | 1.51 | 1.50 to 1.57 |
| Go standard library | Go | 98.9 µs | 97.4 µs to 100 µs | 1.85 | 1.82 to 1.87 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| RustCrypto | Rust | 6.69 µs | 6.62 µs to 6.84 µs | 0.13 | 0.13 to 0.13 |
| libcrux | Rust | 8.05 µs | 8.04 µs to 9.66 µs | 0.16 | 0.15 to 0.19 |
| AWS-LC | C and assembly | 19.4 µs | 19.3 µs to 19.8 µs | 0.38 | 0.37 to 0.39 |
| CIRCL | Go | 21.3 µs | 21.2 µs to 21.5 µs | 0.42 | 0.41 to 0.42 |
| OpenSSL | C and assembly | 30.0 µs | 29.7 µs to 30.3 µs | 0.59 | 0.58 to 0.59 |
| Zig std.crypto | Zig | 34.6 µs | 34.2 µs to 35.1 µs | 0.68 | 0.66 to 0.69 |
| **sanguine** | Blood | 51.1 µs | 50.9 µs to 52.0 µs | **1** |  |
| Go standard library | Go | 104 µs | 104 µs to 105 µs | 2.03 | 2.00 to 2.05 |

### ML-KEM-1024 key generation

`mlkem.1024.keygen`

| Portable | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mlkem-native | C | 32.4 µs | 32.1 µs to 32.8 µs | 0.68 | 0.67 to 0.69 |
| libcrux | Rust | 39.4 µs | 39.1 µs to 40.1 µs | 0.83 | 0.82 to 0.85 |
| **sanguine** | Blood | 47.4 µs | 47.0 µs to 48.2 µs | **1** |  |
| Zig std.crypto | Zig | 53.1 µs | 52.9 µs to 53.4 µs | 1.12 | 1.10 to 1.13 |
| AWS-LC | C | 56.4 µs | 55.6 µs to 56.8 µs | 1.19 | 1.17 to 1.21 |
| OpenSSL | C | 69.2 µs | 68.4 µs to 69.4 µs | 1.46 | 1.43 to 1.47 |
| CIRCL | Go | 70.8 µs | 69.8 µs to 99.4 µs | 1.49 | 1.48 to 2.08 |
| integritychain | Rust | 73.2 µs | 72.4 µs to 73.6 µs | 1.54 | 1.52 to 1.55 |
| Bouncy Castle | Java | 79.7 µs | 79.3 µs to 99.5 µs | 1.68 | 1.66 to 2.08 |
| Go standard library | Go | 80.8 µs | 79.2 µs to 96.9 µs | 1.70 | 1.67 to 2.02 |

| Native | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| mlkem-native | C and assembly | 12.4 µs | 12.1 µs to 19.0 µs | 0.27 | 0.27 to 0.42 |
| AWS-LC | C and assembly | 18.3 µs | 18.2 µs to 18.4 µs | 0.40 | 0.40 to 0.40 |
| RustCrypto | Rust | 19.4 µs | 19.3 µs to 19.7 µs | 0.43 | 0.42 to 0.43 |
| libcrux | Rust | 20.7 µs | 20.3 µs to 21.8 µs | 0.45 | 0.45 to 0.47 |
| **sanguine** | Blood | 45.6 µs | 45.4 µs to 46.3 µs | **1** |  |
| OpenSSL | C and assembly | 49.2 µs | 48.7 µs to 49.5 µs | 1.08 | 1.06 to 1.09 |
| CIRCL | Go | 53.8 µs | 53.0 µs to 55.2 µs | 1.18 | 1.15 to 1.21 |
| Zig std.crypto | Zig | 76.4 µs | 76.4 µs to 79.1 µs | 1.68 | 1.65 to 1.74 |
| Go standard library | Go | 86.0 µs | 85.0 µs to 89.4 µs | 1.89 | 1.86 to 1.96 |

| Javascript | Language | Time | 95% interval | sanguine = 1 | 95% interval |
|---|---|--:|--:|--:|--:|
| **sanguine** | Blood (WebAssembly) | 120 µs | 118 µs to 121 µs | **1** |  |
| @noble/post-quantum | JavaScript | 120 µs | 119 µs to 124 µs | 1.00 | 0.98 to 1.04 |
| mlkem | JavaScript | 220 µs | 219 µs to 312 µs | 1.83 | 1.81 to 2.59 |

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
