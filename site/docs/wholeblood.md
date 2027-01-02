# WholeBlood

Most leaked secrets are forgotten, not stolen: a buffer that stays in memory after an error. sanguine uses linear types to turn that mistake into a compile error.

> [!NOTE]
> A [review of 2026-12-31](../../docs/reviews/secret-lifecycle.md) read every function of the library against these rules. It was internal, not an audit.

## Linear secrets

`WholeBlood` holds secret bytes. It is a linear struct, so each value must be consumed exactly once:

```blood
pub linear struct WholeBlood { priv cell: Vec<u8> }
```

If a function can return while it still owns a secret, it does not compile. That includes the hidden exits: a `?` that passes an error to the caller is an exit too, and the message points at it. Secret keys, shared secrets and the working memory of each scheme are linear as well.

| Id | Rule | Enforced by |
|---|---|---|
| LN-1 | Every type in the table is declared `linear`. | Review; fixtures per type |
| LN-2 | A linear secret is consumed by exactly one sink, and every sink that holds bytes overwrites them with `std.mem.volatile_zero` or `volatile_zero_slice` before releasing the cell. | Compiler (`linear_not_consumed`, `use_after_move`); ZU-7; scrub witness |
| LN-3 | A function that owns linear secrets arranges their cleanup before the first operation that can fail. | Compiler: `linear_not_consumed` at the `?` |
| LN-4 | Output buffers that may hold partial secret-derived data are zeroed on failure. | Pattern P4; `dialysis.errdefer_observed`; per-engine tests |
| LN-5 | Secret types derive nothing: no `Show`, `Eq`, `Copy` or JSON encoding. Secret bytes are compared with `dialysis.ct_eq`. | Compiler: `derive_attr`, `invalid_copy`, `trait_impl` |
| LN-6 | Secret bytes are stored in heap cells, so that there is one authoritative copy. Fixed arrays passed by value are avoided for secrets. | Review |

## Sinks

A function that consumes a secret is called a sink. It overwrites the bytes with a primitive that the optimizer may not remove, and then releases the memory.

| Value | Sink |
|---|---|
| `dialysis.WholeBlood` | `dialysis.scrub` |
| `pulse.SecretKey<P>` | `SecretKey.retire` |
| `pulse.SharedSecret` | `SharedSecret.retire` |
| Working memory of a scheme | A private sink, built on `scrub_u16`, `scrub_i32`, `scrub_u32` and `scrub_bytes` |

Register the sink on the line after the secret appears. `defer` runs on every exit:

{{code_key_exchange}}

Use `errdefer` when the secret leaves the function on success: it runs only if the function fails.

## What the compiler rejects

Each row is a program in `tests/negative/` that must not compile, with the code that the compiler must give.

| Misuse | Fixture | Diagnostic |
|---|---|---|
| A `WholeBlood` is never consumed | `linear_unconsumed_wholeblood` | `linear_not_consumed` |
| A `SecretKey` is never retired | `linear_unconsumed_secret_key` | `linear_not_consumed` |
| A `SharedSecret` is never retired | `linear_unconsumed_shared_secret` | `linear_not_consumed` |
| A secret is live across a fallible call with no cleanup registered | `secret_held_across_failure` | `linear_not_consumed` |
| A secret is moved into an `Option` that is then dropped | `secret_in_dropped_option` | `linear_not_consumed` |
| A secret is used after its sink | `secret_used_after_scrub` | `use_after_move` |
| `.clone()` on a secret | `secret_clone` | `not_copyable` |
| A linear type with `@derive(Copy)` | `secret_derive_copy` | `invalid_copy` |
| A linear type with `@derive(Show)` or `@derive(Eq)` | `secret_derive_show`, `secret_derive_eq` | `derive_attr` |
| A secret interpolated into a string | `secret_format` | `trait_impl` |
| Two secrets compared with `==` | `secret_compare` | `trait_impl` |
| A `WholeBlood` destructured outside `sanguine.dialysis` | `wholeblood_destructure_outside` | `privacy_violation` |
| The field `cell` read from another package | `wholeblood_read_cell_outside` | `sealed_field_read` |
| A secret passed to an unconstrained generic function, which could drop it | `wholeblood_into_generic` | `type_argument` |
| `drain` called from another package | `drain_outside_namespace` | `unbound_name` |

## What linearity does not guarantee

| # | Limit |
|---|---|
| L1 | Copies through views. `expose` returns bytes that code can read and copy. The compiler does not track where they go. Review covers this. |
| L2 | Copies made by generated code. Registers, stack spill slots and vector temporaries are not wiped. |
| L3 | Traps. A trap skips `defer` and `errdefer`, so secrets live at that moment stay in memory until the process or Wasm instance is discarded. NT-1 keeps untrusted input from causing traps ([spec 04](../../docs/spec/04-error-model.md#traps)). |
| L4 | History of adopted vectors. `from_bytes` wipes the cell it adopts when scrubbed. It cannot wipe earlier cells if the vector was grown before adoption. |
| L5 | Non-linear working storage. Hash states and output buffers are wiped by convention; forgetting one is not a compile error. |
| L6 | Reads inside the library package. The field is private to the package, not to one function. |
| L7 | The host. A Wasm host can read all of linear memory at any time; a debugger, a core dump or swap can expose a native process. |
| L8 | Timing. The helpers of `sanguine.dialysis` avoid branches on secret data at source level. The compiler may still emit a branch; no measurement is made in 0.1. |
| L9 | Whether a sink ran. Linearity proves that every structured exit consumes the value through some sink. That the sink's body wipes is shown by tests and the scrub witness, not by the type system. |

Linearity says nothing about timing. There is no constant-time claim. [RFC-0004](../../docs/rfcs/RFC-0004-wholeblood-and-dialysis.md) has the design.
