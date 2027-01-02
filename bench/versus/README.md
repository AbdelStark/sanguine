# sanguine next to other libraries

This suite runs sanguine and 17 other libraries on the same operations, with the same inputs, on the same machine, and keeps every result. [RESULTS.md](RESULTS.md) has the tables. [RFC-0023](../../docs/rfcs/RFC-0023-comparison-with-other-implementations.md) records why it is built this way.

It measures time. It says nothing about safety, and **sanguine must not be used to protect real data, keys or funds.**

## Who is in it

| Language | Libraries |
|---|---|
| C and assembly | mlkem-native, mldsa-native, slhdsa-c, the SPHINCS+ reference repository with AVX2, OpenSSL, AWS-LC |
| Rust | libcrux, RustCrypto, the fips203, fips204 and fips205 crates, Graviola |
| Go | the standard library, CIRCL |
| Zig | the standard library |
| Java | Bouncy Castle |
| JavaScript and WebAssembly | noble, mlkem, mlkem-wasm |

Versions, compiler flags and remarks for each are at the end of [RESULTS.md](RESULTS.md). liboqs is not in the list, because it wraps libraries that are. SHRINCS is not either: its only other implementation at the same version of the draft is a reference script in Python, which is not made to be fast.

## How it measures

**Equal work.** One operation starts from encoded keys and ends with encoded results. Libraries that can keep a prepared key get a second case, `.ready`, where the key was read before the clock starts. [PROTOCOL.md](PROTOCOL.md) defines every case.

**Equal results.** All randomness is fixed, so there is one right answer for each operation. Every run prints what it computed, and the run stops if one byte differs from the fixtures. The fixtures come from noble, which shares no code with sanguine. One operation cannot be compared like that, the encapsulation of mlkem-wasm, which draws its own randomness. Its harness checks the round trip, and the tables mark it.

**The same rejection loops.** The time of an ML-DSA signature depends on how often the signer has to start over, which the message decides. Each batch signs the same 64 messages in the deterministic variant, so every library starts over equally often.

**Three lanes.** Assembly and portable code answer different questions, so they have separate tables.

| Lane | Question |
|---|---|
| `portable` | How good is the code that the compiler gets? No assembly, no intrinsics, and the same target for all, `x86-64-v3` |
| `native` | How fast can this be on this machine? Everything that a library brings is allowed |
| `javascript` | What does a program in Node.js get? JavaScript and WebAssembly |

sanguine is in all three. It has no assembly and no vector code, so its entry in the native lane is the same source compiled for the CPU of the machine.

**Separate processes, in random order.** A run is one process for one library and one case, pinned to one processor. It warms up, then times batches of at least a millisecond. One round runs everything once, in a new random order. So a slow minute of the machine hits all libraries alike, and the memory layout of one lucky process does not decide a result.

**Intervals, not only numbers.** A time is the first quartile over the rounds: one run in four is faster, three are slower. On a shared host other tenants can slow a run down to half its speed, and nothing ever speeds one up, so the slow runs say more about the machine than about the library. The interval comes from resampling the rounds (bootstrap, 95 percent). A ratio is resampled with both libraries from the same round.

**A control.** sanguine takes part twice, as the same program under two names. The difference between the two is the error of the method, and RESULTS.md reports it above each set of tables. Smaller differences between libraries mean nothing. The control also decided how a time is computed: we started with the median, and in the SLH-DSA run, which had busier neighbours, it put the two sanguines up to 76 percent apart. With the first quartile it is 4 percent. All runs are in [results/](results), so you can compute it your way.

## What to keep in mind

- **One machine.** It is a virtual machine on a server CPU from Intel, and the clock frequency is not fixed. Another CPU can change the order, above all in the native lane.
- **Different promises.** sanguine wipes its secrets, traps on arithmetic overflow and checks its inputs. Some libraries do more, for example OpenSSL, which tests an ML-KEM private key when it reads one. Some do less. The remarks in RESULTS.md say what we know.
- **We know sanguine best.** We followed the documentation of the other libraries and used their release builds. If one of them is called badly here, please open an issue.
- **Speed is the last reason to choose a library.** Several of these libraries are used in production. sanguine has had no audit.

## Run it

On Linux on x86-64, with the tools of [CONTRIBUTING.md](../../CONTRIBUTING.md), and also Rust 1.100.1, Go 1.27, a JDK 21, CMake, Ninja, Perl and Python 3. The builds download about 200 MB, pinned by hash, and take some 15 minutes.

```sh
for harness in js blood c rust zig go java; do bench/versus/harness/$harness/build; done
node bench/versus/fixtures.mjs --out bench/versus/.work/fixtures
node bench/versus/check-harness.mjs                 # every case of every library once, results only
node bench/versus/run.mjs --out bench/versus/results/NAME.json --label "Lattice schemes and hashes" --case mlkem,mldsa,hash
node bench/versus/report.mjs
```

A full run takes a few hours, and the machine should have nothing else to do. To try something, take less: `--case mlkem.768 --only sanguine,libcrux.portable --rounds 3`.

## Add a library

Write a program that follows [PROTOCOL.md](PROTOCOL.md), put it in `harness/` with a `build` script and an `implementations.json`, and run `check-harness.mjs` on it. Nothing else has to change.
