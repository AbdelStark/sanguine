import Sanguine.Ring.Blk
import Sanguine.Ring.Zeta

/-! The ring of ML-KEM: FIPS 203, section 4.3. -/

namespace Sanguine.Ring

/-- 256 coefficients modulo 3329, of a polynomial or of its transform. -/
abbrev Poly3329 := Blk 3329 8

/-- Algorithm 9: seven layers, down to pairs of coefficients. -/
def ntt3329 (f : Poly3329) : Poly3329 := Blk.fwd zeta3329 1 7 0 0 f

/-- Algorithm 10. The factor 3303 is the inverse of 128. -/
def intt3329 (f : Poly3329) : Poly3329 := Blk.smul 8 3303 (Blk.inv zeta3329 1 7 0 0 f)

def gammas3329 : Array (Fin 3329) :=
  .ofFn (n := 128) fun i => .ofNat 3329 (powMod 17 (2 * bitRev 7 i + 1) 3329)

/-- Algorithm 12: the product of `a0 + a1 X` and `b0 + b1 X` modulo `X² - γ`. -/
def baseCaseMultiply (a0 a1 b0 b1 γ : Fin 3329) : Fin 3329 × Fin 3329 :=
  (a0 * b0 + a1 * b1 * γ, a0 * b1 + a1 * b0)

/-- Algorithm 11 on a block of `2 ^ d` pairs that starts at pair `i`. -/
def multiplyPairs : (d i : Nat) → Blk 3329 (1 + d) → Blk 3329 (1 + d) → Blk 3329 (1 + d)
  | 0, i, a, b => baseCaseMultiply a.1 a.2 b.1 b.2 (gammas3329.getD i 0)
  | d + 1, i, a, b => (multiplyPairs d i a.1 b.1, multiplyPairs d (i + 2 ^ d) a.2 b.2)

/-- Algorithm 11: the product of two transforms. -/
def multiplyNTTs3329 (a b : Poly3329) : Poly3329 := multiplyPairs 7 0 a b

end Sanguine.Ring
