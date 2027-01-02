# Next to other libraries

How fast is sanguine, compared with the libraries that people use? We ran it next to 17 others, on the same machine, with the same inputs. Every result was compared byte by byte, and a library with one wrong byte would have stopped the run.

The short answer: among portable code, sanguine is in the front half for ML-KEM and ML-DSA, in the middle for SLH-DSA, and never first. Libraries that use assembly or vector instructions are faster, often several times. The fastest one takes about a third of sanguine's time for ML-KEM, a quarter for ML-DSA, and a sixth for SLH-DSA with SHA-2.

{{versus_places}}

"3 of 10" is the place of sanguine among the libraries that have the scheme. "1.5× mlkem-native" means that sanguine takes 1.5 times as long as mlkem-native, the fastest of them. Both use the geometric mean over all parameter sets and operations, on one Intel server.

> [!WARNING]
> Speed is the last reason to choose a cryptographic library. sanguine has had no audit and must not protect real data, keys or funds.

## How to read the figures

Left is faster. The red point is sanguine, and the dotted red line marks its time in every row. Each column has its own logarithmic scale. The bar through a point is its 95 percent interval, often smaller than the point. Libraries are sorted by their mean over the operations.

There are two figures for each scheme, because assembly and portable code answer different questions:

- **Portable code:** no assembly, no vector intrinsics, and the same compiler target for all. This is the fair comparison for sanguine, which has neither.
- **Best of each library:** everything allowed. This is what you give up today by not using the fastest one.

## ML-KEM-768

Portable code:

{{versus_mlkem_portable}}

Best of each library:

{{versus_mlkem_native}}

## ML-DSA-65

Signing is the average over 64 messages. All libraries sign the same ones, and need the same number of attempts for each.

Portable code:

{{versus_mldsa_portable}}

Best of each library:

{{versus_mldsa_native}}

## SLH-DSA

SLH-DSA-SHA2-128s has small signatures and signs slowly. Portable code:

{{versus_slhdsa_sha2_portable}}

Best of each library:

{{versus_slhdsa_sha2_native}}

SLH-DSA-SHAKE-128f signs faster and has larger signatures. Portable code:

{{versus_slhdsa_shake_portable}}

Best of each library:

{{versus_slhdsa_shake_native}}

## From JavaScript

The WebAssembly module of sanguine in Node.js, next to what npm offers. ML-KEM-768:

{{versus_mlkem_javascript}}

ML-DSA-65:

{{versus_mldsa_javascript}}

## Where the time goes

Hashing is the largest part of every operation that we sampled. This is the portable build of sanguine on the same machine:

| Operation | Share of the time in the hash function |
|---|---|
| ML-KEM-768 encapsulation | 42 percent, Keccak |
| ML-DSA-65 signing | 27 percent, Keccak |
| ML-DSA-65 verification | 50 percent, Keccak |
| SLH-DSA-SHA2-128s signing | 86 percent, SHA-256 |
| SLH-DSA-SHAKE-128f signing | 89 percent, Keccak |

The fast libraries hash four or eight inputs at once with vector instructions, or use the SHA-256 instructions of the processor. sanguine hashes one input at a time. The fastest libraries also have vector code for the polynomial arithmetic of ML-KEM and ML-DSA.

So the next step for speed is clear: hash several inputs at once. It should help every scheme here, and SLH-DSA most.

## How far to trust this

sanguine took part twice, as the same program under two names. Where the two differ, the method is wrong by that much:

{{versus_control}}

- It is one machine: a virtual server with an Intel Xeon that has AVX-512 and SHA extensions. Another processor can change the order, above all in the second figure of each pair.
- Each library was measured on its own, one process at a time, in random order, in 7 to 10 rounds. A time is the first quartile over the rounds, because neighbours on the host can only slow a run down.
- An operation starts from encoded keys. Programs that use one key many times can prepare it once in some libraries, and then these are faster. The full tables have those cases. sanguine gains little from it, because it does not keep the expanded matrix.
- Libraries check different things. OpenSSL, for example, tests an ML-KEM private key every time it reads one, which is why its decapsulation looks slow here.
- We know sanguine better than the others. If we call one of them badly, [tell us](https://github.com/AbdelStark/sanguine/issues).

[All tables](../../bench/versus/RESULTS.md) cover 78 cases, with versions, compiler flags and intervals. [The method](../../bench/versus/README.md) explains the rest, and how to run it yourself.
