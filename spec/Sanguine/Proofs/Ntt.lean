import Sanguine.Ring.Ntt3329
import Sanguine.Ring.Ntt8380417

/-! The inverse transform undoes the forward one. The argument is an induction over the layers and
needs one fact about each table of zetas: the two factors of a butterfly multiply to `-1`. -/

namespace Sanguine.Proofs
open Sanguine.Ring Sanguine.Ring.Blk

variable {q : Nat} [NeZero q]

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

theorem zeta3329_pairs : ∀ l : Fin 7, ∀ b : Fin 64, b.val < 2 ^ l.val →
    zeta3329 (2 ^ (l.val + 1) - 1 - b.val) * zeta3329 (2 ^ l.val + b.val) = -1 := by decide +kernel

theorem zeta3329_pair (l k : Nat) (hl : l < 7) (hk : k < 2 ^ l) :
    zeta3329 (2 ^ (l + 1) - 1 - k) * zeta3329 (2 ^ l + k) = -1 :=
  have : 2 ^ l ≤ 2 ^ 6 := Nat.pow_le_pow_right (by decide) (by omega)
  zeta3329_pairs ⟨l, hl⟩ ⟨k, by omega⟩ hk

theorem ntt_inverse_3329 : ∀ f : Ring.Poly3329, Ring.intt3329 (Ring.ntt3329 f) = f := by
  intro f
  show smul (1 + 7) (3303 : Fin 3329) (inv zeta3329 1 7 0 0 (fwd zeta3329 1 7 0 0 f)) = f
  rw [inv_fwd zeta3329 7 1 zeta3329_pair 7 0 0 f (by decide) (by decide), smul_smul]
  have h : (3303 : Fin 3329) * twoPow 3329 7 = 1 := by decide
  rw [h, smul_one]

theorem zeta8380417_pairs : ∀ l : Fin 8, ∀ b : Fin 128, b.val < 2 ^ l.val →
    zeta8380417 (2 ^ (l.val + 1) - 1 - b.val) * zeta8380417 (2 ^ l.val + b.val) = -1 := by decide +kernel

theorem zeta8380417_pair (l k : Nat) (hl : l < 8) (hk : k < 2 ^ l) :
    zeta8380417 (2 ^ (l + 1) - 1 - k) * zeta8380417 (2 ^ l + k) = -1 :=
  have : 2 ^ l ≤ 2 ^ 7 := Nat.pow_le_pow_right (by decide) (by omega)
  zeta8380417_pairs ⟨l, hl⟩ ⟨k, by omega⟩ hk

theorem ntt_inverse_8380417 : ∀ f : Ring.Poly8380417, Ring.intt8380417 (Ring.ntt8380417 f) = f := by
  intro f
  show smul (0 + 8) (8347681 : Fin 8380417) (inv zeta8380417 0 8 0 0 (fwd zeta8380417 0 8 0 0 f)) = f
  rw [inv_fwd zeta8380417 8 0 zeta8380417_pair 8 0 0 f (by decide) (by decide), smul_smul]
  have h : (8347681 : Fin 8380417) * twoPow 8380417 8 = 1 := by decide
  rw [h, smul_one]

end Sanguine.Proofs
