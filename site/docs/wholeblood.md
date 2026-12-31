# WholeBlood

Most leaked secrets are forgotten, not stolen: a buffer that stays in memory after an error. sanguine uses linear types to turn that mistake into a compile error.

> [!NOTE]
> A [review of 2026-12-31](../../docs/reviews/secret-lifecycle.md) read every function of the library against these rules. It was internal, not an audit.

## One container, few exits

`WholeBlood` holds secret bytes. It is a linear struct, so each value must be consumed exactly once:

```blood
pub linear struct WholeBlood { priv cell: Vec<u8> }
```

The function that consumes it, `scrub`, is called a sink. Secret keys, shared secrets and the working memory of each scheme are linear too, and their sinks use the same wipe. A sink first overwrites the bytes with a primitive that the optimizer may not remove, and then releases the memory.

## What the compiler checks

If a function can return while it still owns a secret, it does not compile. That includes the hidden exits: a `?` that passes an error to the caller is an exit too, and the message points at it.

Secret types cannot be printed, copied or compared with `==`.

## What this does not give you

- Registers, spilled stack slots and copies that the compiler makes are not wiped.
- A host that can read the memory of the process can read the secret.
- Storage that is not linear, such as a hash state, is wiped by convention. The compiler does not check it.
- Linearity says nothing about timing. There is no constant-time claim.

[RFC-0004](../../docs/rfcs/RFC-0004-wholeblood-and-dialysis.md#what-linearity-does-not-guarantee) has the complete list.
