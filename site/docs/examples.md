# Examples

The package `examples/` has three small programs. They compile and run on every change, and this page shows the files themselves.

```sh
blood run --release sanguine.examples.main
```

## Agree on a secret

ML-KEM-768. The profile appears once, in the call that makes the key. After that the types carry it.

{{code_key_exchange}}

Delete one `defer` line and try to compile. The answer is `linear_not_consumed`, and it points at the exit that would leave the secret behind.

## Sign, with lattices or with hashes

One generic function serves ML-DSA and SLH-DSA. Only the type argument of the caller changes.

{{code_signature}}

## Lose the counter

SHRINCS counts its one-time keys. This program signs twice, takes the store away, and signs again. The third signature takes the path that needs no counter.

{{code_state_loss}}

## Who provides the services

The functions above name what they need. The program chooses the layers, once, at the top:

```blood
provide { sanguine.marrow.Marrow.Live, sanguine.assay.Assay.Strict, sanguine.clot.VeinState.Volatile } {
    // call the examples here
}
```

[`examples/main.blood`](../../examples/main.blood) is the complete program, and [`examples/wire.blood`](../../examples/wire.blood) turns bytes from a network into typed values. [Services and layers](services-and-layers.md) explains the three services.
