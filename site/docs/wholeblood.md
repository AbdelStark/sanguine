# Secrets

Wiping a key is easy. Wiping it on every path, including the one where the third call fails, is what people forget. In sanguine the compiler keeps track: a program that can lose a secret does not compile.

## Linear secrets

`WholeBlood` holds secret bytes. It is linear, which means that each value must be used up exactly once:

```blood
pub linear struct WholeBlood { priv cell: Vec<u8> }
```

A function that can return while it still owns a secret is refused. A `?` that passes an error to the caller is such a return, and the compiler points at it. Secret keys, shared secrets and the working memory of each scheme are linear too.

These are the rules that the library follows, and what enforces each one. A [review on 2026-12-31](../../docs/reviews/secret-lifecycle.md) read every function against them. It was our own, not an audit.

| Rule | Enforced by |
|---|---|
| Every type that holds a secret is `linear` | Review, and a program per type that must not compile |
| One sink uses up each secret, and it overwrites the bytes before it frees them | The compiler, a gate on the generated code, and tests |
| The cleanup of a secret is in place before the first call that can fail | The compiler, at the `?` |
| An output buffer that may hold part of a secret is zeroed when the function fails | Tests |
| A secret cannot be printed, copied, turned into JSON or compared with `==` | The compiler |
| Secret bytes live on the heap, so that there is one copy to wipe | Review |

## Sinks

A sink is the function that uses a secret up. It overwrites the bytes, with a write that the optimizer may not remove, and then frees the memory.

| Value | Sink |
|---|---|
| `dialysis.WholeBlood` | `dialysis.scrub` |
| `pulse.SecretKey<P>` | `SecretKey.retire` |
| `pulse.SharedSecret` | `SharedSecret.retire` |
| Working memory of a scheme | A private sink, built on `scrub_u16`, `scrub_i32`, `scrub_u32` and `scrub_bytes` |

Call the sink with `defer`, on the line after the secret appears. It then runs on every exit:

{{code_key_exchange}}

If the function hands the secret to its caller, use `errdefer`. It runs only when the function fails.

## What the compiler rejects

Each row is a program in [`tests/negative/`](../../tests/negative) that CI tries to compile. It has to fail, with exactly this code.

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

The type system guards the container. It does not guard everything that a secret touches.

| # | Limit |
|---|---|
| L1 | Copies through views. `expose` returns bytes that code can read and copy. The compiler does not track where they go. Review covers this. |
| L2 | Copies made by generated code. Registers, stack spill slots and vector temporaries are not wiped. |
| L3 | Traps. A trap skips `defer` and `errdefer`, so secrets live at that moment stay in memory until the process or Wasm instance is discarded. Untrusted input must never cause one ([spec 04](../../docs/spec/04-error-model.md#traps)). |
| L4 | History of adopted vectors. `from_bytes` wipes the cell it adopts when scrubbed. It cannot wipe earlier cells if the vector was grown before adoption. |
| L5 | Non-linear working storage. Hash states and output buffers are wiped by convention; forgetting one is not a compile error. |
| L6 | Reads inside the library package. The field is private to the package, not to one function. |
| L7 | The host. A Wasm host can read all of linear memory at any time; a debugger, a core dump or swap can expose a native process. |
| L8 | Timing. The helpers of `sanguine.dialysis` avoid branches on secret data at source level. The compiler may still emit a branch; no measurement is made in 0.1. |
| L9 | Whether a sink ran. Linearity proves that every structured exit consumes the value through some sink. That the sink wipes is shown by tests and by a gate on the generated code, not by the type system. |

[RFC-0004](../../docs/rfcs/RFC-0004-wholeblood-and-dialysis.md) has the design.
