import Sanguine.Ring.Blk
import Sanguine.Ring.Zeta

/-! The ring of ML-DSA: FIPS 204, sections 7.5 and 7.6. -/

namespace Sanguine.Ring

/-- 256 coefficients modulo 8380417, of a polynomial or of its transform. -/
abbrev Poly8380417 := Blk 8380417 8

/-- Algorithm 41: eight layers, down to single coefficients. -/
def ntt8380417 (f : Poly8380417) : Poly8380417 := Blk.fwd zeta8380417 0 8 0 0 f

/-- Algorithm 42. The factor 8347681 is the inverse of 256. The standard multiplies `t - w` by `-zeta`
where `Blk.inv` multiplies `w - t` by `zeta`. -/
def intt8380417 (f : Poly8380417) : Poly8380417 := Blk.smul 8 8347681 (Blk.inv zeta8380417 0 8 0 0 f)

/-- Algorithm 44. -/
def addNTT (a b : Poly8380417) : Poly8380417 := Blk.add 8 a b

/-- Algorithm 45. -/
def multiplyNTT (a b : Poly8380417) : Poly8380417 := Blk.mul 8 a b

/-- Algorithm 46, for vectors of one length. -/
def addVectorNTT (v w : Array Poly8380417) : Array Poly8380417 := v.zipWith addNTT w

/-- Algorithm 47. -/
def scalarVectorNTT (c : Poly8380417) (v : Array Poly8380417) : Array Poly8380417 :=
  v.map (multiplyNTT c)

/-- Algorithm 48, for a matrix given by its rows, each as long as the vector. -/
def matrixVectorNTT (m : Array (Array Poly8380417)) (v : Array Poly8380417) : Array Poly8380417 :=
  m.map fun row => (row.zipWith multiplyNTT v).foldl addNTT (Blk.ofFn 8 fun _ => 0)

end Sanguine.Ring
