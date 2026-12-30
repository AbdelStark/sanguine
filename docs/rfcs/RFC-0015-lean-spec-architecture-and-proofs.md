# RFC-0015: Lean Spec Architecture and Proofs

- Status: Accepted
- Authors: AbdelStark
- Created: 2026-12-30
- Target milestone: v0.1-M1 Lean core spec and proofs

## Summary

This RFC fixes the architecture of `spec/`, the Lean 4 package that is sanguine's executable
reference and the home of its machine-checked theorems. It locks the package layout, the modelling
conventions that keep every model total and comparable with the Blood engines, the eight required
theorems with their exact statements, the axiom policy and the gate that enforces it, the
validation of the models against official vectors, and the command-line contract of the
`sanguine-spec` executable. The package depends on the Lean core distribution only. Because its
output is the reference for every Blood change, this RFC also states what the package does not
establish.

## Motivation

PRD section 3, FR7 requires that `spec/` build under `lake build` with no `sorry` and prove three
families of statements: transform invertibility for both moduli, monotonic SHRINCS state with
fallback and no index reuse, and deterministic implicit rejection in FIPS 203 decapsulation.
PRD section 3, FR8 and the first risk in PRD section 6 make the compiled Lean models the byte-level
reference for every Blood change. PRD section 2 lists the models that must exist: SHA-2, Keccak-f,
NTT, ML-KEM, ML-DSA, SLH-DSA and the SHRINCS state transitions.

No tool translates Blood to Lean (PRD section 2, out of scope). The conformance argument in
[07 — Testing strategy](../spec/07-testing-strategy.md#conformance-argument) therefore has four
steps, and three of them rest on this package: the models are validated against official vectors,
selected properties are proved, and Blood is compared with the models byte for byte.

Scenarios this RFC must serve:

1. A contributor replaces a butterfly with a lazy-reduction variant. The differential job reports
   a mismatch at `ntt.3329.forward`. That report is only meaningful if the Lean transform is
   itself right, which this RFC establishes by a theorem, a cross-check and vectors.
2. A reader sees "proved" on the landing page and asks what was proved and from which
   assumptions. The answer must be an exact statement and an axiom list, not a summary.
3. A model is edited to make a proof easier, for example by attaching a faster implementation to
   a definition. The executable would then no longer run the definition the theorem is about.
   The policy below forbids the constructs that make this possible, and a gate checks it.

## Goals

- `lake build --wfail` succeeds in `spec/` on the pinned toolchain with no dependency other than
  the Lean core distribution.
- The eight required theorems exist under their exact names and depend on no axiom other than
  `propext`, `Classical.choice` and `Quot.sound`.
- Every specification definition is total and is the code the executable runs.
- The models pass every in-scope ACVP case and every SHRINCS reference vector.
- `sanguine-spec` is deterministic: the same arguments on the same tree give byte-identical output.
- The gate `tools/gate/axioms` fails on `sorry`, a forbidden axiom, a missing required theorem or
  a banned construct, and each of these failures has a test.

## Non-Goals

- Proving anything about the Blood code. Blood is tied to the models by tests
  ([RFC-0016](RFC-0016-traces-and-differential-conformance.md),
  [RFC-0017](RFC-0017-kat-harness-and-vector-provenance.md)).
- Cryptographic security proofs, side-channel statements, or correctness theorems for the hash
  functions, ML-DSA or SLH-DSA beyond what is listed under [Required theorems](#required-theorems).
- An algebraic theory of the transforms (the NTT as a ring isomorphism, correctness of
  multiplication in the transform domain). Only invertibility is proved.
- Speed of the oracle beyond what the CI budgets in
  [08 — Performance budget](../spec/08-performance-budget.md#ci-time-budgets) need.
- The trace format and the vector tooling, which are owned by RFC-0016 and RFC-0017.

## Proposed Design

### Role and trust base

`spec/` has three roles: oracle (reference outputs), proof host, and generator of traces. Each
claim made on its behalf rests on a different mechanism.

| Claim | Established by | What is trusted |
|---|---|---|
| A required theorem holds of the Lean definitions | The Lean kernel checks the proof term | The kernel, including the arbitrary-precision arithmetic it uses for `decide +kernel`, and the three permitted axioms |
| The executable computes those definitions | The Lean compiler | Compiler and runtime. Not proven; mitigated by oracle validation and by rule AX-2 |
| The definitions transcribe the standards | Oracle validation on official vectors; review against the standards | The coverage of the vectors |
| Blood equals the definitions | Trace replay, differential fuzzing, known-answer tests | Finitely many inputs |

### Package layout

```
spec/
  lean-toolchain        leanprover/lean4:v4.37.0
  lakefile.toml         two libraries, one executable, no `require`
  lake-manifest.json    committed; "packages": []
  Sanguine.lean         root of library Sanguine: imports every specification and tooling module
  Sanguine/Basic.lean   Fault, Site, Rejection, loop-bound constants, Purpose, draw schedule
  Sanguine/Hash/        Sha256, Sha512, Keccak, Sha3, Shake, Hmac, Mgf1
  Sanguine/Ring/        Blk, Zeta, Ntt3329, Ntt8380417, Barrett
  Sanguine/MlKem/       Params, Sample, Encode, KPke, Kem
  Sanguine/MlDsa/       Params, Sample, Round, Encode, Sign
  Sanguine/SlhDsa/      Params, Address, Tweak, Wots, Xmss, Fors, Hypertree, Sign, Toy
  Sanguine/Shrincs/     Params, LeafSelect, WotsC, Fxmss, Sign, Signer, Cost
  Sanguine/Trace/       Record, Catalogue, Gen, Golden, Kat, IterNtt      (tooling)
  Sanguine/Proofs.lean  root of library Sanguine.Proofs
  Sanguine/Proofs/      Ntt, MlKem, Shrincs
  Main.lean             executable sanguine-spec
  Audit.lean            axiom audit script; belongs to no library
```

```toml
name = "sanguine"
defaultTargets = ["Sanguine", "Sanguine.Proofs", "sanguine-spec"]

[[lean_lib]]
name = "Sanguine"

[[lean_lib]]
name = "Sanguine.Proofs"

[[lean_exe]]
name = "sanguine-spec"
root = "Main"
```

A package with this manifest, a reduced module set and an empty dependency list was built with
`lake build --wfail` on v4.37.0; the generated `lake-manifest.json` lists no packages.

| Rule | Statement |
|---|---|
| LP-1 | `lakefile.toml` contains no `require`. `lake-manifest.json` is committed and its `packages` list is empty. The toolchain file names exactly `leanprover/lean4:v4.37.0` (commit `8ace68f13a4e75a6379035dc8cb6366221ca8c1d`) |
| LP-2 | Three module classes. Specification modules: everything under `Sanguine/` except `Sanguine/Trace/` and `Sanguine/Proofs/`. Proof modules: `Sanguine/Proofs/`. Tooling modules: `Sanguine/Trace/`, `Main.lean`, `Audit.lean` |
| LP-3 | Specification modules import only specification modules and core. Proof modules import specification modules. Tooling modules import specification modules. Nothing imports a proof module except `Sanguine/Proofs.lean` and `Audit.lean`, so the executable links no proof code |
| LP-4 | Every definition named by a trace point, a theorem or a vector runner lives in a specification module. Tooling modules contain input and output, JSON (core `Lean.Data.Json`), hex and argument parsing only |

A specification module may carry supporting lemmas about its own definitions.
`Sanguine/Ring/Barrett.lean` holds the two reduction bounds of
[RFC-0008](RFC-0008-ring-arithmetic-and-ntt.md), `barrett_3329` and `barrett_8380417`. Such
lemmas are checked by the build and bound by rule AX-2; they are not among the audited theorems.

### Modelling conventions

| Aspect | Convention | Reason |
|---|---|---|
| Byte strings | `ByteArray`. Hexadecimal appears only in tooling modules | One byte type across models and traces |
| Machine words | `UInt32` and `UInt64` with wrapping operations in the hash models | Matches the word semantics of FIPS 180-4 and FIPS 202 and compiles to native arithmetic |
| Ring elements | `Fin q` | A value is a canonical residue by construction; this is the model-side form of NTT-CANON |
| Polynomials | `Blk q 8`, a perfect binary tree of 256 leaves; leaf order from left to right is coefficient order 0 to 255 | The transforms become structural recursions, which is what makes the invertibility proof short |
| Randomness | Explicit function arguments | Models are functions; `marrow.Error` has no Lean counterpart ([04 — Error model](../spec/04-error-model.md)) |
| Input validation | `Except Rejection`; constructors carry the variant names of `assay.Rejection` with a lower-case initial | Negative trace records name the variant |
| Bounded loops | `Except Fault`; `Fault` and `Site` constructors are named after the Blood variants in the same way | Identical behaviour on every input, including unreachable ones |
| Parameter sets | Structures with the fields of the Blood `Params` records ([03 — Data model](../spec/03-data-model.md#parameter-records)), named in Lean's camel case (`tree_height` is `treeHeight`); non-approved records are ordinary values | The engine and the model are functions of the same record |
| Secret-dependent branches | Allowed | Models have no timing; Blood realises the same function without the branch (MK-1) |
| Draw schedule | `Sanguine.schedule : Op → Profile → List (Purpose × Nat)` in `Basic.lean` | The schedule of [RFC-0005](RFC-0005-marrow-entropy-service.md) stated once in Lean and emitted at trace point `marrow.draws` |

SHRINCS reuses SLH-DSA: `Shrincs.sign` and `Shrincs.verify` build the stateless path from
`SlhDsa.signInternal` and `SlhDsa.verifyInternal` applied to the stateless record of the SHRINCS
parameter set, which is not an approved set (for the baseline: n 16, h 45, d 5, h' 9, a 13, k 10,
lg_w 4, m 24). No second copy of the FIPS 205 algorithms exists in the package. The slot occupant
of [RFC-0014](RFC-0014-shrincsplus-profile-slot-and-checker.md) is one more value of
`Shrincs.Params`, `plusRef`, and adds no definition.

### Totality and loop bounds

Rule LM-1: every definition in a specification module is total and is accepted by Lean without
`partial`. Recursion is structural or on an explicit fuel argument.

The five rejection loops of FIPS 203 and FIPS 204 are recursions on fuel initialised with a
named constant. Fuel exhaustion returns `.error (.loopBound site)`.

| Constant (`Sanguine/Basic.lean`, type `Nat`) | Site | Source |
|---|---|---|
| `MLKEM_SAMPLE_NTT_MAX_BYTES` | `Site.mlKemSampleNtt` | FIPS 203 Appendix B |
| `MLDSA_REJ_NTT_POLY_MAX_BYTES` | `Site.mlDsaRejNttPoly` | FIPS 204 Appendix C |
| `MLDSA_REJ_BOUNDED_POLY_MAX_BYTES` | `Site.mlDsaRejBoundedPoly` | FIPS 204 Appendix C |
| `MLDSA_SAMPLE_IN_BALL_MAX_BYTES` | `Site.mlDsaSampleInBall` | FIPS 204 Appendix C |
| `MLDSA_SIGN_MAX_ITERATIONS` | `Site.mlDsaSignLoop` | FIPS 204 Appendix C |

Each definition carries a documentation comment that quotes the sentence of the appendix it is
transcribed from. This RFC does not restate the values; the pull request that adds them is
reviewed against the published standards (risk R-6). Blood mirrors the constants under the same
names. Rule LM-2: `sanguine-spec golden` writes the five values into the `constants` object of
the golden manifest, and `sanguine-harness check` on that manifest compares them with the Blood
constants before replaying any record
([RFC-0016](RFC-0016-traces-and-differential-conformance.md#golden-set)). A difference is a
failed check. The constant tests of the scheme RFCs (`mlkem.bound.constant` of RFC-0009,
`mldsa.bound.constants` of RFC-0010) pin the literal values in Blood; a library test cannot read
a file, so this check of the harness is the comparison with Lean. WOTS+C grinding in
the SHRINCS model searches the counter range `grind_range` of the parameter record and returns
`.error .grindExhausted` when no counter qualifies.

### Required theorems

All eight live in namespace `Sanguine.Proofs`. Names are exact; the gate looks them up.

| Theorem | Statement | Proof technique | Evidence at the time of writing |
|---|---|---|---|
| `ntt_inverse_3329` | `∀ f : Ring.Poly3329, Ring.intt3329 (Ring.ntt3329 f) = f` | Structural induction over layers; butterfly identities by `grind`; 127 zeta pairings by `decide +kernel` | Compiled; listing below |
| `ntt_inverse_8380417` | `∀ f : Ring.Poly8380417, Ring.intt8380417 (Ring.ntt8380417 f) = f` | Same development; 255 zeta pairings | Compiled; listing below |
| `mlkem_decaps_deterministic` | Decapsulation equals a stated function of `(params, dk, c)`: see [Decapsulation](#decapsulation-theorems) | Unfolding and case analysis | Proof pattern compiled on abstract K-PKE operations |
| `mlkem_implicit_rejection` | If re-encryption succeeds with `c' ≠ c`, decapsulation returns `J(z ‖ c)` | Corollary of the previous theorem | Same |
| `shrincs_counter_monotonic` | Along any event sequence from the empty store, the counters issued for a key strictly increase | Invariant on the store, induction on the sequence | Compiled on the model below |
| `shrincs_no_reuse` | The same list has no duplicate | From strict monotonicity | Compiled |
| `shrincs_fallback_on_degraded` | Three parts: see [Signer model](#signer-model-and-state-theorems) | Case analysis on the transition function | Compiled |
| `shrincs_leaf_select_injective` | Leaf selection is defined exactly on counters below the capacity and is injective there | `grind` after unfolding | Compiled |

They discharge PRD section 3, FR7 and the model obligations T-VS-1 to T-VS-4 of
[RFC-0013](RFC-0013-veinstate-and-safe-fallback.md) in the order of the last four rows.

### NTT development

A polynomial is a tree `Blk q e` of depth `e`. `fwd ζ r d l k` applies `d` Cooley-Tukey layers to
a block of depth `r + d` that sits at layer `l`, position `k` of the transform; its twiddle factor
is `ζ (2^l + k)`, the index used by FIPS 203 Algorithm 9 and FIPS 204 Algorithm 41. `inv` applies
the Gentleman-Sande layers bottom-up with the factor `ζ (2^(l+1) - 1 - k)`. The key lemma
`inv_fwd` needs one fact about the table: `ζ (2^(l+1) - 1 - k) * ζ (2^l + k) = -1`. ML-KEM uses
`r = 1` and seven layers (the base case is a pair of coefficients); ML-DSA uses `r = 0` and eight.

The following file is complete and was compiled as shown with Lean v4.37.0 and no imports. Both
`#print axioms` commands report `[propext, Classical.choice, Quot.sound]`.

```lean
/-- Perfect binary tree of depth `e` over `Fin q`: 2^e coefficients, left-to-right leaf order. -/
def Blk (q : Nat) : Nat → Type
  | 0 => Fin q
  | e + 1 => Blk q e × Blk q e

namespace Blk
variable {q : Nat}

def add : (e : Nat) → Blk q e → Blk q e → Blk q e
  | 0, a, b => let x : Fin q := a; let y : Fin q := b; x + y
  | e + 1, a, b => (add e a.1 b.1, add e a.2 b.2)

def sub : (e : Nat) → Blk q e → Blk q e → Blk q e
  | 0, a, b => let x : Fin q := a; let y : Fin q := b; x - y
  | e + 1, a, b => (sub e a.1 b.1, sub e a.2 b.2)

def smul : (e : Nat) → Fin q → Blk q e → Blk q e
  | 0, c, a => let x : Fin q := a; c * x
  | e + 1, c, a => (smul e c a.1, smul e c a.2)

/-- `d` butterfly layers on a block of depth `r + d` at layer `l`, block `k` (tree node `2^l + k`). -/
def fwd (ζ : Nat → Fin q) (r : Nat) : (d l k : Nat) → Blk q (r + d) → Blk q (r + d)
  | 0, _, _, f => f
  | d + 1, l, k, f =>
    let t := smul (r + d) (ζ (2 ^ l + k)) f.2
    (fwd ζ r d (l + 1) (2 * k) (add (r + d) f.1 t), fwd ζ r d (l + 1) (2 * k + 1) (sub (r + d) f.1 t))

/-- Inverse layers, children first, without the final scaling. -/
def inv (ζ : Nat → Fin q) (r : Nat) : (d l k : Nat) → Blk q (r + d) → Blk q (r + d)
  | 0, _, _, f => f
  | d + 1, l, k, f =>
    let lo := inv ζ r d (l + 1) (2 * k) f.1
    let hi := inv ζ r d (l + 1) (2 * k + 1) f.2
    (add (r + d) lo hi, smul (r + d) (ζ (2 ^ (l + 1) - 1 - k)) (sub (r + d) hi lo))

def twoPow (q : Nat) [NeZero q] : Nat → Fin q
  | 0 => 1
  | d + 1 => 2 * twoPow q d

variable [NeZero q]

theorem smul_one : ∀ (e : Nat) (a : Blk q e), smul e (1 : Fin q) a = a
  | 0, a => by
    have key : ∀ x : Fin q, (1 : Fin q) * x = x := by intro x; grind
    exact key a
  | e + 1, a => Prod.ext (smul_one e a.1) (smul_one e a.2)

theorem smul_smul : ∀ (e : Nat) (c c' : Fin q) (a : Blk q e), smul e c (smul e c' a) = smul e (c * c') a
  | 0, c, c', a => by
    have key : ∀ x : Fin q, c * (c' * x) = (c * c') * x := by intro x; grind
    exact key a
  | e + 1, c, c', a => Prod.ext (smul_smul e c c' a.1) (smul_smul e c c' a.2)

theorem bf_lo : ∀ (e : Nat) (c z : Fin q) (a b : Blk q e),
    add e (smul e c (add e a (smul e z b))) (smul e c (sub e a (smul e z b))) = smul e (2 * c) a
  | 0, c, z, a, b => by
    have key : ∀ x y : Fin q, c * (x + z * y) + c * (x - z * y) = (2 * c) * x := by intro x y; grind
    exact key a b
  | e + 1, c, z, a, b => Prod.ext (bf_lo e c z a.1 b.1) (bf_lo e c z a.2 b.2)

theorem bf_hi : ∀ (e : Nat) (c z z' : Fin q) (a b : Blk q e), z' * z = -1 →
    smul e z' (sub e (smul e c (sub e a (smul e z b))) (smul e c (add e a (smul e z b)))) = smul e (2 * c) b
  | 0, c, z, z', a, b, h => by
    have key : ∀ x y : Fin q, z' * (c * (x - z * y) - c * (x + z * y)) = (2 * c) * y := by intro x y; grind
    exact key a b
  | e + 1, c, z, z', a, b, h => Prod.ext (bf_hi e c z z' a.1 b.1 h) (bf_hi e c z z' a.2 b.2 h)

/-- Inverse layers undo forward layers up to the factor 2^d, given the zeta pairing fact. -/
theorem inv_fwd (ζ : Nat → Fin q) (L r : Nat)
    (pair : ∀ l k, l < L → k < 2 ^ l → ζ (2 ^ (l + 1) - 1 - k) * ζ (2 ^ l + k) = -1) :
    ∀ (d l k : Nat) (f : Blk q (r + d)), l + d ≤ L → k < 2 ^ l →
      inv ζ r d l k (fwd ζ r d l k f) = smul (r + d) (twoPow q d) f
  | 0, _, _, f, _, _ => (smul_one _ f).symm
  | d + 1, l, k, f, hl, hk => by
    have hk1 : 2 * k < 2 ^ (l + 1) := by rw [Nat.pow_succ]; omega
    have hk2 : 2 * k + 1 < 2 ^ (l + 1) := by rw [Nat.pow_succ]; omega
    simp only [fwd, inv]
    rw [inv_fwd ζ L r pair d (l + 1) (2 * k) _ (by omega) hk1,
        inv_fwd ζ L r pair d (l + 1) (2 * k + 1) _ (by omega) hk2,
        bf_lo, bf_hi _ _ _ _ _ _ (pair l k (by omega) hk)]
    rfl

end Blk

open Blk

def powMod (b : Nat) : Nat → Nat → Nat
  | 0, _ => 1
  | e + 1, m => (b * powMod b e m) % m

def bitRev (bits i : Nat) : Nat :=
  (List.range bits).foldl (fun acc k => acc * 2 + (i / 2 ^ k) % 2) 0

-- q = 3329 (FIPS 203): 7 layers over pairs (r = 1), zeta = 17, scale 3303 = 128^-1.
abbrev Zq := Fin 3329
def zeta (i : Nat) : Zq := ⟨powMod 17 (bitRev 7 i) 3329 % 3329, Nat.mod_lt _ (by decide)⟩

theorem zeta_pairs : ∀ l : Fin 7, ∀ b : Fin 64, b.val < 2 ^ l.val →
    zeta (2 ^ (l.val + 1) - 1 - b.val) * zeta (2 ^ l.val + b.val) = -1 := by decide +kernel

theorem zeta_pair (l k : Nat) (hl : l < 7) (hk : k < 2 ^ l) :
    zeta (2 ^ (l + 1) - 1 - k) * zeta (2 ^ l + k) = -1 :=
  have : 2 ^ l ≤ 2 ^ 6 := Nat.pow_le_pow_right (by decide) (by omega)
  zeta_pairs ⟨l, hl⟩ ⟨k, by omega⟩ hk

abbrev Poly3329 := Blk 3329 8
def ntt3329 (f : Poly3329) : Poly3329 := fwd zeta 1 7 0 0 f
def intt3329 (f : Poly3329) : Poly3329 := smul 8 (3303 : Zq) (inv zeta 1 7 0 0 f)

theorem ntt_inverse_3329 (f : Poly3329) : intt3329 (ntt3329 f) = f := by
  show smul (1 + 7) (3303 : Zq) (inv zeta 1 7 0 0 (fwd zeta 1 7 0 0 f)) = f
  rw [inv_fwd zeta 7 1 zeta_pair 7 0 0 f (by decide) (by decide), smul_smul]
  have h : (3303 : Zq) * twoPow 3329 7 = 1 := by decide
  rw [h, smul_one]

-- q = 8380417 (FIPS 204): 8 layers over single coefficients (r = 0), zeta = 1753, scale 8347681 = 256^-1.
abbrev Zd := Fin 8380417
def zetaD (i : Nat) : Zd := ⟨powMod 1753 (bitRev 8 i) 8380417 % 8380417, Nat.mod_lt _ (by decide)⟩

theorem zetaD_pairs : ∀ l : Fin 8, ∀ b : Fin 128, b.val < 2 ^ l.val →
    zetaD (2 ^ (l.val + 1) - 1 - b.val) * zetaD (2 ^ l.val + b.val) = -1 := by decide +kernel

theorem zetaD_pair (l k : Nat) (hl : l < 8) (hk : k < 2 ^ l) :
    zetaD (2 ^ (l + 1) - 1 - k) * zetaD (2 ^ l + k) = -1 :=
  have : 2 ^ l ≤ 2 ^ 7 := Nat.pow_le_pow_right (by decide) (by omega)
  zetaD_pairs ⟨l, hl⟩ ⟨k, by omega⟩ hk

abbrev Poly8380417 := Blk 8380417 8
def ntt8380417 (f : Poly8380417) : Poly8380417 := fwd zetaD 0 8 0 0 f
def intt8380417 (f : Poly8380417) : Poly8380417 := smul 8 (8347681 : Zd) (inv zetaD 0 8 0 0 f)

theorem ntt_inverse_8380417 (f : Poly8380417) : intt8380417 (ntt8380417 f) = f := by
  show smul (0 + 8) (8347681 : Zd) (inv zetaD 0 8 0 0 (fwd zetaD 0 8 0 0 f)) = f
  rw [inv_fwd zetaD 8 0 zetaD_pair 8 0 0 f (by decide) (by decide), smul_smul]
  have h : (8347681 : Zd) * twoPow 8380417 8 = 1 := by decide
  rw [h, smul_one]

#print axioms ntt_inverse_3329
#print axioms ntt_inverse_8380417
```

In the package this file is split: definitions go to `Sanguine/Ring/` in namespace
`Sanguine.Ring`, lemmas and the two theorems to `Sanguine/Proofs/Ntt.lean` in namespace
`Sanguine.Proofs`. The package differs from the listing in one point: the zetas come from a table
that is computed once (`zeta3329` reads `zetas3329`), because a power per butterfly would dominate
the running time of the oracle; `decide +kernel` proves the pairing facts over the table as well. Two
observations fixed the proof technique: plain `decide` fails on `zeta_pairs` with "maximum
recursion depth has been reached", and `decide +kernel` proves both pairing tables in about one
second of CPU time on the authoring machine with `propext` as its only axiom.

The tree transform is not the text of the standards, which use index loops over an array. Their
agreement is a test, not a theorem: `Sanguine/Trace/IterNtt.lean` holds an array transcription of
FIPS 203 Algorithms 9 and 10 and FIPS 204 Algorithms 41 and 42, and the test
`spec.ntt.tree_vs_iterative` compares it with the tree functions. A probe of that comparison on
20 pseudo-random polynomials per modulus passed.

### Decapsulation theorems

`MlKem.decapsInternal` is FIPS 203 Algorithm 18 written in the order of the standard, with a
full-length comparison `c ≠ c'` and a branch. Three projections name its parts: `reencrypt p dk c`
is the ciphertext `c'` recomputed from the decrypted message (it has type `Except Fault ByteArray`
because K-PKE encryption samples the matrix with a bounded loop), `acceptKey p dk c` is `K'`, and
`rejectKey p dk c` is `J(z ‖ c)` by definition.

Sketch (statements for the concrete model, which is written in milestone M1; the same statements
and proofs compiled against a model with abstract K-PKE operations, with axioms `propext` and
`Quot.sound`):

```lean
theorem mlkem_decaps_deterministic (p : MlKem.Params) (dk c : ByteArray) :
    MlKem.decapsInternal p dk c =
      (MlKem.reencrypt p dk c).map fun c' =>
        if c' = c then MlKem.acceptKey p dk c else MlKem.rejectKey p dk c

theorem mlkem_implicit_rejection (p : MlKem.Params) (dk c c' : ByteArray)
    (hre : MlKem.reencrypt p dk c = .ok c') (hne : c' ≠ c) :
    MlKem.decapsInternal p dk c = .ok (MlKem.rejectKey p dk c)
```

Every Lean function is deterministic, so a bare statement of determinism would be empty. The
first theorem gives it content: the result is one of exactly two keys, selected by one equality,
and the only failure is a `Fault` raised while recomputing `c'`. It holds for every parameter
record, including malformed keys, because it is a statement about the shape of the computation.
Its value is as a lock: a refactoring that compares a prefix, returns early, or signals an
error on mismatch no longer satisfies it.

### Signer model and state theorems

`Sanguine/Shrincs/Signer.lean` models the `VeinState` contract and the decision made by
`clot.seal_vein`. Its functions are the operation table of `VeinState.Volatile` in
[RFC-0013](RFC-0013-veinstate-and-safe-fallback.md#layers-shipped-in-01), row for row and with
the rows read as first match. Excerpt from a development that compiles under v4.37.0 with all
four theorems depending only on the permitted axioms (helper lemmas and proofs omitted, about 460
lines in total):

```lean
inductive Rec where
  | active (next cap : Nat)
  | lost | uncertain | exhausted

structure Store where
  recs : KeyId → Option Rec
  failNext : Bool            -- armed by `fail_next_write`

/-- `VeinState.enroll`: an existing record, a tombstone included, is never changed. -/
def enroll (st : Store) (k : KeyId) (cap : Nat) : Enrollment × Store :=
  match st.recs k with
  | some _ => (.known, st)
  | none =>
    if cap = 0 then (.refused, st)
    else if st.failNext then (.refused, { st with failNext := false })
    else (.enrolled, st.set k (.active 0 cap))

/-- `VeinState.reserve`: the advance is stored before `reserved` is returned, and the write that
issues the last counter stores `exhausted`. -/
def reserve (st : Store) (k : KeyId) : Reservation × Store :=
  match st.recs k with
  | none => (.missing, st)
  | some .lost => (.missing, st)
  | some .uncertain => (.uncertain, st)
  | some .exhausted => (.exhausted, st)
  | some (.active next cap) =>
    if st.failNext then (.uncertain, { st.set k .uncertain with failNext := false })
    else (.reserved next, st.set k (if next + 1 = cap then .exhausted else .active (next + 1) cap))

/-- `VolatileControl.seek`: forward only, on an active record only. -/
def seek (st : Store) (k : KeyId) (c : Nat) : Bool × Store :=
  match st.recs k with
  | some (.active next cap) =>
    if next ≤ c then (true, st.set k (if c < cap then .active c cap else .exhausted))
    else (false, st)
  | _ => (false, st)

/-- `VolatileControl.peek`. -/
def peek (st : Store) (k : KeyId) : Option Nat :=
  match st.recs k with
  | some (.active next _) => some next
  | _ => none

inductive Event where
  | enroll (k : KeyId) (cap : Nat) | request (k : KeyId) (s : Structure)
  | lose (k : KeyId) | markUncertain (k : KeyId) | exhaust (k : KeyId)
  | failNextWrite | seek (k : KeyId) (c : Nat)

inductive Output where
  | stateful (k : KeyId) (ctr : Nat)
  | stateless (k : KeyId) (why : Reason)      -- missing | uncertain | exhausted | outOfRange

theorem shrincs_counter_monotonic (p : LeafParams) (es : List Event) (k : KeyId) :
    (counters k (run p Store.empty es).2).Pairwise (· < ·)

theorem shrincs_no_reuse (p : LeafParams) (es : List Event) (k : KeyId) :
    (counters k (run p Store.empty es).2).Nodup

theorem shrincs_fallback_on_degraded (p : LeafParams) :
    (∀ st k s, ¬Usable st k → ∃ why, (step p st (.request k s)).2 = some (.stateless k why)) ∧
    (∀ st k s, ¬Usable st k → st.recs k ≠ none → Sticky (step p st (.request k s)).1 k) ∧
    (∀ es st k, Sticky st k → counters k (run p st es).2 = [])

theorem shrincs_leaf_select_injective (p : LeafParams) (s : Structure) (hs : s.Valid p) :
    (∀ c, (leafSelect p s c).isSome ↔ c < capacity s) ∧
    (∀ c₁ c₂ l, leafSelect p s c₁ = some l → leafSelect p s c₂ = some l → c₁ = c₂)
```

| Name | Meaning |
|---|---|
| `step p st e` | One transition: the new store and at most one output. `enroll` and `seek` apply the functions above and keep only the store. `request` calls `reserve`: a reserved counter that selects a leaf gives `stateful`, one that selects none gives `stateless outOfRange`, and any other answer gives `stateless` with the matching reason. `lose`, `markUncertain` and `exhaust` overwrite an existing record, whatever its status, and ignore a key without a record. `failNextWrite` sets `failNext` |
| `run p st es` | Fold of `step` over a list; returns the final store and the outputs in order |
| `counters k outs` | The counters of the `stateful` outputs for key `k`, in order |
| `Usable st k` | No write failure is armed and the record of `k` is active. An active record reached from the empty store has a counter left, `next < cap`, because the write that issues the last counter stores `exhausted` (lemma `run_wellFormed`) |
| `Sticky st k` | The record of `k` is `lost`, `uncertain` or `exhausted` |
| `leafSelect p s c` | BIP-363 `shrincs_sf_leaf_select`: the `(index, height)` of the leaf for counter `c`, as tabulated in [03 — Data model](../spec/03-data-model.md#shrincs-encodings). It selects none for a structure that is not valid, as `leaf_select` of [RFC-0012](RFC-0012-shrincs-baseline.md) does |
| `capacity s` | Number of leaves: `depth + 1` for the unbalanced shape, `2^depth` for the balanced shape. It is the capacity `marrow.keygen_vein` enrols with |
| `s.Valid p` | Depth 1 to `treeHeight` for the unbalanced shape and 1 to `balancedMaxDepth` for the balanced shape: 255 and 32 in the BIP. The narrower policy constant `BXMSS_ACCEPTED_DEPTH` is a facade rule and does not appear in the model |
| `LeafParams` | The two fields the statements need, `treeHeight` and `balancedMaxDepth`. They are a record of their own, which `Shrincs.Params` extends when the full parameter record arrives in `v0.1-M5` |

Where the order of tests matters, the model fixes it as the table of RFC-0013 does: `enroll`
tests an existing record first, then capacity 0, then the armed write failure, so a refused
capacity leaves the failure armed; a record that is not active answers `reserve` without
consuming an armed failure; `seek` does not consult it; `peek` is a value for an active record
only, so it is nothing after the last counter has been issued.

Two supporting lemmas are compiled with the theorems and are not among the eight audited names:
`run_wellFormed` (every store reached from the empty one keeps `next < cap` in its active
records) and `reserve_below_capacity` (in such a store `reserve` issues only counters below the
capacity). With the first part of `shrincs_leaf_select_injective` they give, by an argument on
paper that is not itself a compiled theorem, that the reason `outOfRange` needs an enrolment
whose capacity exceeds the leaf count of the structure, which `marrow.keygen_vein` never
performs (rule EN-1 of RFC-0013).

Decision SM-1: `lose` leaves the record `lost`; it does not delete it. A lost key answers
`missing` to `reserve` and `known` to `enroll`, so it cannot be enrolled again in the same store.
With deletion, the sequence enroll, request, lose, enroll, request would issue counter 0 twice
for one key, and `shrincs_no_reuse` would be false. Regenerating a key from a replayed seed makes
that sequence reachable in tests and in the playground. `VeinState.Volatile` keeps the same
tombstone, and the conformance kit of RFC-0013 rejects a layer that deletes the record. Replacing
the whole store (a new `provide` block, a wiped device) is outside the model: it is the
undetectable rollback excluded by assumptions A-VS and A-EN.

The theorems are about `step`. That `clot.seal_vein` over `VeinState.Volatile` behaves as `step`
is checked by replaying generated event scripts (trace point `shrincs.signer.step`,
[RFC-0016](RFC-0016-traces-and-differential-conformance.md#signer-scripts)); the generator fills
the expected answers of a script from `enroll`, `reserve`, `seek` and `peek` as defined here.

### Axiom policy and gate

Rule AX-1: a required theorem may depend only on `propext`, `Classical.choice` and `Quot.sound`.

Rule AX-2: the following are banned.

| Construct | Banned in | Reason |
|---|---|---|
| `sorry` | every `.lean` file under `spec/` | Unproved claim |
| `native_decide`, `decide +native`, `bv_decide` | every file | Adds the compiler to the trusted base of a theorem and an axiom per use |
| `axiom` declarations | every file | Unchecked assumption |
| `unsafe`, `@[implemented_by]`, `@[extern]` | every file | The executable would run code other than the definition the theorems and reviews are about |
| `debug.skipKernelTC` | every file | Accepts a proof that the kernel has not checked |
| `partial`, `while`, `repeat` | specification and proof modules | Opaque or non-structural definitions (LM-1) |

The gate `tools/gate/axioms` has three layers and reports violations as
`path:line: axioms: message`, one per line.

| Layer | Command | Catches | Observed on v4.37.0 |
|---|---|---|---|
| Build | `lake build --wfail` | Any error; any warning, including "declaration uses `sorry`" | Without `--wfail` a `sorry` build exits 0; with it the build fails |
| Audit | `lake env lean Audit.lean`, where `Audit.lean` imports `Sanguine.Proofs` and runs `#print axioms` on each of the eight names | A dependency outside AX-1; a missing theorem | A `sorry` proof lists `sorryAx`; a `native_decide` proof lists a generated `native_decide` axiom; an unknown name is an error with nonzero exit |
| Scan | Token search over `spec/**/*.lean`, plus LP-1 checks on the three package files | The constructs of AX-2 wherever they occur, including files no theorem depends on | Not applicable |

The audit layer parses lines of the form `'<name>' depends on axioms: [<list>]` and accepts
`'<name>' does not depend on any axioms`. It fails if a name is absent from the output or its
list is not a subset of AX-1. Before it runs, `Audit.lean` must consist of the import and the eight
`#print axioms` lines of `tools/gate/axioms.theorems` and nothing else, so that it cannot print a
result of its own. A package that violates LP-1 is scanned but not built, because `lake` would fetch
what it names. The scan matches whole tokens outside comments and string literals.
Exit codes: 0 pass, 1 violation, 2 the gate could not run (for example no toolchain).

On a pass the gate writes `spec/.lake/axioms.json`: an array with one object per required theorem, in the
order of the table under [Required theorems](#required-theorems), each with the members `name`
and `axioms`. The report, its publication by the `lean` job and its test `gate.axioms.report`
are defined in [RFC-0021](RFC-0021-ci-gates-and-change-isolation.md); the site publishes the
file as `data/axioms.json` ([RFC-0020](RFC-0020-site-docs-and-playground.md)). The fixture
packages of the six `gate.axioms.*` tests below live in `tests/gates/axioms/` and run through
`tests/gates/run axioms`.

### Oracle validation

| Rule | Statement |
|---|---|
| OV-1 | `sanguine-spec kat` passes every in-scope case of every ACVP directory named in the lock file, with the scope classification and report of [RFC-0017](RFC-0017-kat-harness-and-vector-provenance.md). Its in-scope and skipped counts equal the lock file's, and therefore the Blood harness's |
| OV-2 | The SHRINCS model reproduces every record of the trace files listed in `vectors/shrincs/manifest.json`: the baseline vectors generated from `vectors/shrincs/reference/shrincs.py`, and for `plusRef` the vectors generated from the same script under the constant overlay of rule GEN-5 ([RFC-0012](RFC-0012-shrincs-baseline.md#vectors), with the values of [RFC-0014](RFC-0014-shrincsplus-profile-slot-and-checker.md#vector-sources)). Because the stateless path is built from the SLH-DSA model with a record outside the approved sets, a pass is also the evidence for risk R-7 on the model side |
| OV-3 | A model that fails a vector is fixed before any Blood result against it is trusted; a failing oracle fails the `lean` job |

The executable is compiled natively by Lake. An interpreted model is too slow for hash-based
signing: on the authoring laptop a direct, unoptimised SHA-256 model compiled by Lake performed
one million single-block hashes in 2.6 seconds. That is one observation, not a budget.

RISK: at that rate a signature with an SLH-DSA `s` set costs several seconds in the oracle, and
the cold build time of the full package is unknown. Resolution: the first M1 issue records the
build time against the 15-minute target; the `lean` job runs the pull-request subset of the lock
file and the nightly workflow runs everything (risk R-5).

### Command-line contract

`sanguine-spec` writes results to standard output and diagnostics to standard error.

| Subcommand | Arguments | Output | Exit 1 when |
|---|---|---|---|
| `gen` | `--suite S` with S in `hash`, `ntt`, `mlkem`, `mldsa`, `slhdsa`, `shrincs`, `signer`; `--seed HEX` (1 to 64 bytes); `--count N` | `sanguine.trace/v1` records for cases 0 to N-1 on standard output | A model returns a `Fault` on a generated input |
| `gen`, plan form | `--plan FILE --tier pr` or `nightly`; `--out DIR`; `--fresh HEX` once per fresh seed of the tier | One file per suite and seed in `DIR`, with the names and case counts that the plan `vectors/fuzz.plan.json` states ([RFC-0016](RFC-0016-traces-and-differential-conformance.md#generation)). Without `--fresh`, only the fixed seeds are generated; any other number of values than the tier's is a usage error | As above |
| `golden` | `--out DIR` | Writes the golden trace files and `manifest.json` into `DIR`; prints one line per file | A model returns a `Fault` |
| `kat` | `--dir D`; optional `--lock FILE`, `--subset pr` or `full`, `--parameter-set NAME`, `--case ID` (rerun one case), `--classify` (count only, run nothing) | One `sanguine.kat-report/v1` document ([RFC-0017](RFC-0017-kat-harness-and-vector-provenance.md#runners-and-report)) | A case fails or a count differs from the lock file |
| `zetas` | none | One JSON object: `q3329` (128 integers) and `q8380417` (256 integers), index order | Never |
| `cost` | `--in FILE`, a SHRINCS vector file, of which only the `shrincs.verify` records are read | One `sanguine.golf-input/v1` object per such record, in file order, with the members `schema`, `index`, `case`, `profile`, `pk`, `msg`, `ctx`, `sig`, `reference`, `model`, `compressions`. The schema, the checks made on it and the counting convention CM-1 to CM-4 belong to [RFC-0014](RFC-0014-shrincsplus-profile-slot-and-checker.md#checker); the convention is implemented once, in `Sanguine/Shrincs/Cost.lean`. The output for `vectors/shrincs/checker.ndjson` is committed as `vectors/shrincs/golf.ndjson` and read by `sanguine-harness golf` | Never. A `model` verdict that differs from `reference` is data for check GF-2 of the checker; the model is held to the reference by OV-2 |

Exit codes: 0 the command completed, 1 a model-level check failed, 2 usage error or unreadable
input ([04 — Error model](../spec/04-error-model.md#exit-codes-of-command-line-programs)). `Main`
catches input and output exceptions and maps them to 2; left uncaught, the runtime would exit
with 1 and a missing file would look like a failed check.

Rule DT-1: output is a function of the arguments, the input files and the source tree. No clock,
environment variable, host name or ambient randomness is read. `golden` takes no seed argument,
and a fresh seed reaches `gen` only as the argument of `--fresh`. The nightly workflow runs
`cost` on `vectors/shrincs/checker.ndjson` and compares the output with the committed
`golf.ndjson` byte for byte (`golf.input.regenerate` of RFC-0014).

### Failure modes

| Failure | Detection | Response |
|---|---|---|
| Proof broken or `sorry` introduced | Build layer | `lean` job fails; merge and deployment blocked |
| Forbidden axiom or missing required theorem | Audit layer | Gate exits 1 naming the theorem and the axiom |
| Banned construct in any file | Scan layer | Gate exits 1 with `path:line` |
| Dependency added to the package | Scan layer (LP-1) | Gate exits 1 |
| Toolchain differs from the pin | Version check step before the build | Job fails before building |
| Model disagrees with an official vector | `sanguine-spec kat` | Exit 1; the model is wrong until shown otherwise (OV-3) |
| Model returns a `Fault` while generating | `gen` or `golden` | Exit 1 with suite, seed and case; the event has negligible probability and is investigated, not retried |
| Nondeterministic output | Golden regeneration diff in CI | `lean` job fails |
| Constant differs between Lean and Blood | LM-2 check in the harness | `differential` job fails |

### What is not proven

- That the models transcribe the standards. Evidence: vectors and review.
- That Blood equals the models. Evidence: finitely many traces and vectors.
- That the tree transforms equal the standards' loop forms on all inputs. Evidence: test and
  vectors.
- Anything about multiplication in the transform domain, the hash functions, ML-DSA, SLH-DSA or
  the cryptographic strength of any scheme.
- That the compiled executable computes the definitions.
- That `seal_vein` implements `step`. Evidence: scripted replay.
- Anything about a store that is replaced or rolled back (assumptions A-VS and A-EN of RFC-0013).
- Timing behaviour of anything.

## Alternatives Considered

**Mathlib-based development.** Considered because `ZMod q`, polynomial rings and the `ring`
tactic would allow a stronger statement: the transform as an isomorphism, and correctness of
multiplication. Rejected: it adds a large dependency whose own toolchain pin would dictate ours
and whose cache CI would have to fetch; executable models would have to stay clear of its
noncomputable structures; and the statements FR7 asks for are provable in core Lean in the 140
lines above.

**Array models that follow the standards' loops, with loop-invariant proofs.** Considered because
the model would read like the standard and like the Blood kernel. Rejected for the proven
definition: the invertibility proof becomes index arithmetic over three nested loops, where the
tree form needs one induction. The array form is kept as a test oracle (`IterNtt.lean`), which
recovers the textual correspondence without carrying the proof.

**`native_decide` for the finite facts.** Considered because the zeta pairing is a finite
computation that plain `decide` cannot finish. Rejected: it extends the trusted base of the NTT
theorems to the compiler and adds axioms outside AX-1. `decide +kernel` proves the same facts in
about a second.

**Interpreted models run with `lean --run`.** Considered because it removes the native build and
the compiler from the oracle's trusted base. Rejected: hash-based signatures need on the order of
a million hash calls and the interpreter is far slower than the measurement above.

**Another prover with existing ML-KEM developments.** Considered because machine-checked
specifications of ML-KEM exist in other systems. Rejected: PRD section 3, FR7 names Lean 4, the
shrincspl.us contract publishes its parameters as Lean 4 sources, and one toolchain for models,
proofs and the checker keeps the pin set small.

**Translating Blood to Lean so that proofs apply to the implementation.** Considered because it
would close the gap listed first under "not proven". Rejected: PRD section 2 puts it out of
scope and no translator exists for Blood 0.0.27.

## Drawbacks

- Every algorithm exists twice, in Lean and in Blood, and both must be maintained.
- The proofs depend on the behaviour of `grind` and `decide +kernel` in one Lean release. The pin
  is exact, and a toolchain upgrade can require proof repair.
- The proven transform has a different shape from the standards' pseudocode and from the Blood
  kernel, so a reader must accept a test as the bridge.
- The theorem list is narrow. Most of the models are validated, not proved.
- The oracle is slow on hash-based signatures, which constrains what a pull request can run.
- Contributors who change behaviour need a working Lean installation.

## Migration / Rollout

1. `v0.1-M1 Lean core spec and proofs`: package skeleton with LP-1 to LP-4 and the gate; hash
   models; `Ring` with both NTT theorems; the ML-KEM model with the two decapsulation theorems;
   the signer model with the four state theorems; `zetas`, `gen` and `golden` for the `hash`,
   `ntt`, `mlkem` and `signer` suites, `gen` in both its forms. `Audit.lean` lists all eight theorems from the first
   commit that adds it, so the gate is red until the last theorem lands and is made a required
   check at that point.
2. `v0.1-M2 Hash and lattice core`: `kat` with the classification of RFC-0017 (`--classify`)
   and the hash and HMAC mappings, because the lock file of that milestone takes its counts from
   it.
3. `v0.1-M4 FIPS 203/204/205 compliance`: ML-DSA and SLH-DSA models; the scheme mappings of
   `kat`, which the `lean` job runs from here on; OV-1.
4. `v0.1-M5 SHRINCS and differential gate`: the SHRINCS scheme model with `baseline` and
   `plusRef`; `Cost.lean` and `cost`; OV-2.
5. A Lean toolchain change is a dedicated pull request: `lake build --wfail` and the gate pass and
   regenerated golden traces are byte-identical
   ([RFC-0022](RFC-0022-versioning-licensing-and-release-policy.md)).
6. A new required theorem is added to the table above, to `Audit.lean` and to the gate's list in
   one `spec-change` pull request. A theorem is never removed from the list without a successor
   RFC.

## Testing Strategy

| Test | Input | Expected |
|---|---|---|
| `spec.build.wfail` | `lake build --wfail` on the tree | Exit 0 |
| `gate.axioms.allowlist` | Audit layer on the tree | Eight names reported, each with a subset of AX-1 |
| `gate.axioms.rejects_sorry` | Fixture package in which one required proof is `sorry` | Build layer fails; audit layer alone reports `sorryAx` for that name; gate exits 1 |
| `gate.axioms.rejects_native_decide` | Fixture in which `zeta_pairs` is proved by `native_decide` | Gate exits 1 from the audit layer and from the scan layer |
| `gate.axioms.missing_theorem` | Fixture without `shrincs_no_reuse` | Gate exits 1 naming the missing theorem |
| `gate.axioms.scan_tokens` | Fixture with `@[implemented_by]` on a definition in `Sanguine/Hash/` | One violation line with path and line number |
| `gate.axioms.no_dependencies` | Fixture `lakefile.toml` with a `require` | Gate exits 1 (LP-1) |
| `spec.ntt.zeta_tables` | `sanguine-spec zetas` | Entries 1 to 8 are 1729, 2580, 3289, 2642, 630, 1897, 848, 1062 for `q3329` and 4808194, 3765607, 3761513, 5178923, 5496691, 5234739, 5178987, 7778734 for `q8380417` |
| `spec.ntt.tree_vs_iterative` | Zero, all `q - 1`, the 256 basis polynomials and 64 seeded random polynomials per modulus | Tree and array transcription agree for forward and inverse |
| `spec.hash.known_answers` | SHA-256 of the three bytes `abc`, and the corresponding FIPS 180-4 and FIPS 202 examples for the other functions | `ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad` for SHA-256; published digests for the others |
| `spec.signer.examples` | Checked by `decide` in the package, from the empty store. (1) `enroll k 4, request, lose, enroll k 4, request`, balanced depth 2. (2) `enroll k 3`, four requests, unbalanced depth 2. (3) `enroll k 4, failNextWrite, request, request`, balanced depth 2. (4) `failNextWrite, enroll k 4, request, enroll k 4, request`, balanced depth 2. (5) `enroll k 8, seek k 3, request, request`, unbalanced depth 2. (6) `enroll k 16, seek k 7, request, seek k 16, request`, balanced depth 4. (7) `enroll k 3, exhaust k`, then the answer of `enroll k 3` and `peek k` | (1) Stateful 0, stateless missing. (2) Stateful 0, 1, 2, stateless exhausted. (3) Stateless uncertain twice. (4) Stateless missing, stateful 0. (5) Stateless out of range twice. (6) Stateful 7, stateless exhausted. (7) `known`; nothing |
| `spec.cli.cost_shape` | `cost --in` on a file with two `shrincs.verify` records and one `shrincs.sign` record between them | Two lines with `index` 0 and 1, members in the order of the `sanguine.golf-input/v1` table; the output of a second run is byte-identical |
| `spec.loop_bounds.reachable` | Each of the five loops run with a stubbed sampler that never accepts | `.error (.loopBound site)` with the matching site |
| `spec.cli.exit_codes` | `kat --dir` on a missing directory; `gen` with an unknown suite | Exit 2 in both cases |
| `oracle.kat` | `sanguine-spec kat` on every directory of the lock file and on `vectors/shrincs` | Zero failures; `counts_match` true against the lock file and the SHRINCS manifest (OV-1, OV-2) |

## Open Questions

None.

## References

- `PRD.md`: section 2 (scope), section 3 FR7 and FR8, section 5 (milestone M1), section 6 (risks).
- [00 — Overview](../spec/00-overview.md) (risks R-5, R-6, R-7),
  [03 — Data model](../spec/03-data-model.md),
  [04 — Error model](../spec/04-error-model.md),
  [07 — Testing strategy](../spec/07-testing-strategy.md).
- [RFC-0005](RFC-0005-marrow-entropy-service.md), [RFC-0008](RFC-0008-ring-arithmetic-and-ntt.md),
  [RFC-0009](RFC-0009-ml-kem.md), [RFC-0010](RFC-0010-ml-dsa.md),
  [RFC-0011](RFC-0011-slh-dsa.md), [RFC-0012](RFC-0012-shrincs-baseline.md),
  [RFC-0013](RFC-0013-veinstate-and-safe-fallback.md),
  [RFC-0014](RFC-0014-shrincsplus-profile-slot-and-checker.md),
  [RFC-0016](RFC-0016-traces-and-differential-conformance.md),
  [RFC-0017](RFC-0017-kat-harness-and-vector-provenance.md),
  [RFC-0020](RFC-0020-site-docs-and-playground.md),
  [RFC-0021](RFC-0021-ci-gates-and-change-isolation.md),
  [RFC-0022](RFC-0022-versioning-licensing-and-release-policy.md).
- FIPS 203 (2024-08-13): Algorithms 9, 10 and 18; Appendix B.
- FIPS 204 (2024-08-13): Algorithms 7, 29 to 31, 41 and 42; Appendix C.
- FIPS 205 (2024-08-13); FIPS 180-4; FIPS 202.
- BIP-363 draft 0.2.0, `SHRINCS/bips` commit `19e39029f73ff8a1b096ec67798d8d9675955406`:
  `shrincs_sf_leaf_select` and "On Managing State".
- Lean 4 release v4.37.0, commit `8ace68f13a4e75a6379035dc8cb6366221ca8c1d`.
