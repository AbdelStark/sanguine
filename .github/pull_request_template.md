## Problem

## Solution

## Validation

<!-- The commands that were run, with their results. -->

## Labels

<!-- `spec-change` if this changes `spec/` or `vectors/golden/`; `optimization` if it makes code faster or smaller. The two exclude each other. -->

## Review checklist

<!-- For a pull request that touches `pkg/sanguine/`. Answer each question; delete the section otherwise. -->

1. Does it add or change a `needs` or `fails` clause on the facade? If so, section 02 and the
   signature gate table change in the same pull request.
2. Does it introduce a value derived from a secret? If so, is it linear or scrubbed on every path?
3. Does it add arithmetic on secret data? If so, CT-1 to CT-4.
4. Does it make any function public? If so, OT-1.
5. Does it change bytes produced for any input? If so, it is a specification change and must
   carry the `spec-change` label with matching changes in `spec/`.

Closes #
