# Examples

Four small programs, in [`examples/`](../../examples). CI compiles and runs them on every change, and this page shows the files themselves.

```sh
blood run --release sanguine.examples.main
```

## Agree on a secret

Alice publishes a key, Bob answers with a ciphertext, and both hold the same 32 bytes. You name the parameter set once, where the key is made. The types carry it from there.

{{code_key_exchange}}

Delete one `defer` line and compile. The answer is `linear_not_consumed`, and it points at the exit that would leave the secret behind.

## Sign

One function signs with ML-DSA and with SLH-DSA. The caller picks the scheme with a type argument, so changing the algorithm does not change the code.

{{code_signature}}

## Read bytes from a network

Bytes from outside become a typed value in one place, `from_bytes`. A wrong length is refused there. A ciphertext that was altered is not: ML-KEM answers it with a different secret and no error, because the standard requires that.

{{code_wire}}

## Lose the counter

A SHRINCS key counts the one-time keys that it has used. This program signs twice, takes the record away and signs again. The third signature is longer and needs no counter.

{{code_state_loss}}

## Choose who provides the services

The functions above name what they need. The program decides once, at the top, where it comes from:

```blood
provide { sanguine.marrow.Marrow.Live, sanguine.assay.Assay.Strict, sanguine.clot.VeinState.Volatile } {
    // call the examples here
}
```

That is randomness from the operating system, no detail about refused input, and counters in memory. [Services and layers](services-and-layers.md) has the alternatives, and [`examples/main.blood`](../../examples/main.blood) the complete program.
