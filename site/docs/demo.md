# The demo

[Figure 1 on the front page](https://abdelstark.github.io/sanguine/) runs `sanguine.wasm` from the same commit as the page.

## What happens

1. A Web Worker fetches the module and computes its SHA-256. If the hash differs from the one of the build, it stops.
2. It checks the interface version and opens a session.
3. It makes a key pair of SLH-DSA-SHA2-128f. The module asks its host three times for 16 bytes: two secret seeds and the public seed.
4. The host function answers with `crypto.getRandomValues`.
5. The worker overwrites the key pair in the buffer that it shares with the module. Other copies can remain: these are [the limits](../../docs/rfcs/RFC-0004-wholeblood-and-dialysis.md#what-linearity-does-not-guarantee). The page shows the public seed and uses its first two bytes to place the red point.

Every key generation takes this path.

## What the drawing means

Lattice schemes publish points that are a little off a lattice. Whoever knows a good description of the lattice can remove the error. For everybody else, finding the nearest lattice point is believed to be hard when there are hundreds of dimensions.

The offset on the page is limited, so that the nearest lattice point is always the one that the red point left. The real error distribution of ML-KEM is different, and [RFC-0009](../../docs/rfcs/RFC-0009-ml-kem.md) describes it.

## What is planned

The playground will run key generation, encapsulation and signing, replay test vectors, and break the SHRINCS counter on purpose. [RFC-0020](../../docs/rfcs/RFC-0020-site-docs-and-playground.md) describes it.
