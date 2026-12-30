# 10 — Glossary

Terms are grouped: the project's own vocabulary first, then Blood language terms, then
cryptographic terms, then process terms. Within a group the order is alphabetical.

## Project vocabulary

The library uses a blood-typing metaphor for its public names. The metaphor is a naming scheme
only; every name maps to a precise technical object.

| Term | Meaning |
|---|---|
| ABO | The first component of a profile: a security tier. `TypeO` covers NIST categories 1 and 2, `TypeA` category 3, `TypeAB` category 5 |
| absorb | ML-KEM decapsulation: `pulse.absorb(dk, ct)` returns a shared secret, by implicit rejection if the ciphertext is invalid |
| Assay | The service through which a constructor reports a malformed public input. Layers: `Assay.Strict` (class only) and `Assay.Audit` (class, detail and a log) |
| clot | The namespace for signatures: the `VeinState` service, `seal`, `seal_deterministic`, `seal_vein`, `verify` |
| dialysis | The namespace for secret handling: the linear container `WholeBlood`, the scrub sinks and constant-time helpers |
| draw | One request for random bytes through `Marrow.draw(purpose, out)` |
| draw schedule | The fixed, ordered list of draws an operation makes. Part of the contract, because replay scripts depend on it |
| Fault | `sanguine.Fault`: an event of negligible probability surfaced as a typed failure, namely a bounded rejection loop reaching its bound or WOTS+C grinding finding no counter |
| LeafToken | A linear value standing for one reserved SHRINCS counter. Consumed by exactly one stateful signature or burned |
| Marrow | The service that supplies randomness. Layers: `Marrow.Live` (platform entropy) and `Marrow.KatReplay` (scripted bytes for tests) |
| profile | A triple `Profile<A, R, S>` of ABO tier, Rh marker and scheme marker that names one parameter set. Keys, ciphertexts and signatures are typed by their profile |
| pulse | The namespace for profiles, typed keys and ML-KEM: `transfuse`, `absorb` |
| retire | To consume a linear secret through its sink, wiping its bytes |
| Rh | The second component of a profile. `RhNeg` means a pure post-quantum scheme. `RhPos`, a hybrid with a classical scheme, is reserved for a later version and not defined in 0.1 |
| scrub | To overwrite secret bytes with zeros in a way the compiler does not remove |
| seal | To sign. `clot.seal` is hedged signing for ML-DSA and SLH-DSA; `clot.seal_deterministic` is the deterministic variant; `clot.seal_vein` is SHRINCS signing governed by `VeinState` |
| slot | The mechanism by which an experimental SHRINCS-family profile is added without changing the baseline profile |
| transfuse | ML-KEM encapsulation: `pulse.transfuse(ek)` returns a ciphertext and a shared secret |
| VeinState | The service that owns the one-time signing counters of SHRINCS keys. Operations: `enroll`, `reserve` |
| WholeBlood | The linear container for secret bytes. It must be consumed exactly once, normally by `dialysis.scrub` |

## Blood language terms

| Term | Meaning |
|---|---|
| capability (`caps`) | A host facility a package is allowed to use, declared in its manifest: file system, standard streams, clock and so on. The library declares none |
| `fails` clause | The part of a function signature that lists the typed failures it may end with |
| layer | An implementation of one or more services, selected by a root program with `provide`. Corresponds to "handler" in `PRD.md` |
| linear type | A type whose values must be consumed exactly once. Leaving one unconsumed is the compile error `linear_not_consumed` |
| `needs` clause | The part of a function signature that lists the services it may call. A function without one can call none. Corresponds to an effect row in `PRD.md` |
| package | The unit of compilation and of capability and foreign-interface permission, described by `package.blood` |
| root | Code that provides layers: a `main` function, a test, a benchmark, or an exported function |
| service | A named set of operations whose implementation is supplied by a layer. Corresponds to "effect" in `PRD.md` |
| trap | Abnormal termination raised by the runtime: checked-arithmetic overflow, out-of-bounds index, failed assertion, exceeded budget, allocation failure |
| view | A borrowed reference to a value or part of one. A function may return a view tied to an argument with `from { arg }` |
| workspace | A set of packages built together, described by `workspace.blood`, which also pins the toolchain version |

## Cryptographic terms

| Term | Meaning |
|---|---|
| ACVP | Automated Cryptographic Validation Protocol. NIST's vector format and server; its published JSON files are the official known-answer vectors |
| ADRS | The address structure that domain-separates tweakable-hash calls in SLH-DSA and SHRINCS |
| BXMSS | The balanced shape of FXMSS: a tree of depth `d` with `2^d` leaves |
| context string | An application-chosen byte string of at most 255 bytes bound into a signature |
| EUF-CMA | Existential unforgeability under chosen-message attack |
| FORS | Forest of Random Subsets: the few-time signature at the bottom of SLH-DSA |
| FXMSS | Flexible XMSS: the stateful component of SHRINCS, a Merkle tree over WOTS+C keys with a selectable shape |
| hedged signing | Signing that mixes fresh randomness into an otherwise deterministic nonce derivation |
| hypertree | A tree of XMSS trees; each layer signs the roots of the layer below |
| implicit rejection | The FIPS 203 behaviour on an invalid ciphertext: return a pseudorandom secret derived from the ciphertext and a secret value, with no error |
| KAT | Known-answer test: a vector of inputs and expected outputs |
| ML-DSA | Module-Lattice-Based Digital Signature Algorithm, FIPS 204 |
| ML-KEM | Module-Lattice-Based Key-Encapsulation Mechanism, FIPS 203 |
| NTT | Number-theoretic transform: the transform that makes polynomial multiplication in the lattice schemes pointwise |
| one-time material | Secret values that may be revealed for at most one message per position (WOTS+, WOTS+C) or a bounded number (FORS) |
| SHRINCS | A hash-based signature scheme specified by draft BIP-363 that pairs a compact stateful path with a stateless fallback path under one 48-byte public key |
| shrincspl.us | A public challenge to design small stateless hash-based signatures with machine-checked certificates. sanguine pins its contract by commit |
| SLH-DSA | Stateless Hash-Based Digital Signature Algorithm, FIPS 205, standardised from SPHINCS+ |
| stateful path | SHRINCS signing with an FXMSS leaf selected by a counter. Signatures of 548 to 4,615 bytes |
| stateless path | SHRINCS signing with its SLH-DSA component. Signatures of 5,777 bytes |
| tweakable hash | A hash function taking a public seed and an address in addition to its message |
| UXMSS | The unbalanced shape of FXMSS: a chain-like tree of depth `d` with `d + 1` leaves, in which early leaves have short authentication paths |
| WOTS+ | Winternitz one-time signature used by SLH-DSA |
| WOTS+C | A Winternitz variant with a constant-sum encoding found by grinding, used by FXMSS; it has no checksum chains |
| XMSS | A Merkle tree over one-time signature keys |
| XOF | Extendable-output function: SHAKE128 and SHAKE256 |

## Process terms

| Term | Meaning |
|---|---|
| conformance surface | Public but unstable functions that exist so that tests can reach the standards' internal interfaces and kernels (stability tier B) |
| differential fuzzing | Running Lean and Blood on the same generated inputs and comparing outputs byte for byte |
| facade | The stable public API: `marrow`, `pulse`, `clot`, `dialysis`, `assay` (stability tier A) |
| gate | A mechanical check in CI that blocks merging or deployment |
| golden trace | A committed file of trace records generated by the Lean models |
| oracle | The Lean executable `sanguine-spec`, used as the reference implementation |
| pin | An exact version or commit of an external dependency, recorded in the repository |
| replay by point | Checking Blood against a trace record by calling the one pure function the record names with the record's inputs and comparing outputs |
| skipped by scope | A vector group that exists upstream but belongs to a mode this version does not implement. Counted and reported, never silently ignored |
| spec lock | The rule that an optimisation pull request may not modify `spec/` or golden traces |
| toy parameter record | A reduced parameter set for hash-based schemes, used only in tests to make differential fuzzing affordable |
| trace point | A named pure function whose inputs and outputs are recorded by the Lean models and replayed against Blood |
| trace record | One line of NDJSON in the `sanguine.trace/v1` format |
