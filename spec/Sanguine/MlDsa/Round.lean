import Sanguine.MlDsa.Params
import Sanguine.Ring.Ntt8380417

/-! Centred values, and high-order and low-order bits and hints: FIPS 204, sections 2.3 and 7.4. -/

namespace Sanguine.MlDsa
open Sanguine.Ring

abbrev Zq := Fin 8380417

/-- `m mod± α` of section 2.3: the representative in `(-α/2, α/2]`, or in `[-(α-1)/2, (α-1)/2]` for an odd `α`. -/
def modPm (m α : Nat) : Int :=
  let r := m % α
  if 2 * r ≤ α then r else (r : Int) - α

/-- The representative of a residue in `[-(q-1)/2, (q-1)/2]`. -/
def centered (r : Zq) : Int := modPm r 8380417

/-- The residue of an integer. -/
def residue (x : Int) : Zq := .ofNat 8380417 (x % 8380417).toNat

/-- Applies a function to each coefficient. -/
def map (f : Zq → Zq) (a : Poly8380417) : Poly8380417 :=
  let coefficients := (Blk.toArray 8 a).map f
  .ofFn 8 fun i => coefficients.getD i 0

/-- The infinity norm of section 2.3. -/
def norm (a : Poly8380417) : Nat := (Blk.toArray 8 a).foldl (fun m r => max m (centered r).natAbs) 0

/-- The infinity norm of a vector. -/
def normVector (v : Array Poly8380417) : Nat := v.foldl (fun m a => max m (norm a)) 0

/-- Algorithm 35: `(r1, r0)`. -/
def power2Round (r : Zq) : Int × Int :=
  let r0 := modPm r (2 ^ 13)
  ((r - r0) / 2 ^ 13, r0)

/-- Algorithm 36: `(r1, r0)`. -/
def decompose (p : Params) (r : Zq) : Int × Int :=
  let r0 := modPm r (2 * p.gamma2)
  if r - r0 = 8380417 - 1 then (0, r0 - 1) else ((r - r0) / (2 * p.gamma2), r0)

/-- Algorithm 37. -/
def highBits (p : Params) (r : Zq) : Int := (decompose p r).1

/-- Algorithm 38. -/
def lowBits (p : Params) (r : Zq) : Int := (decompose p r).2

/-- Algorithm 39. -/
def makeHint (p : Params) (z r : Zq) : Bool := highBits p r ≠ highBits p (r + z)

/-- Algorithm 40. -/
def useHint (p : Params) (h : Bool) (r : Zq) : Int :=
  let m : Int := (8380417 - 1) / (2 * p.gamma2)
  let (r1, r0) := decompose p r
  if h && r0 > 0 then (r1 + 1) % m
  else if h && r0 ≤ 0 then (r1 - 1) % m
  else r1

/-! `r = r1 * α + r0` with `r0` in its range, around every border of the first two and the last two
intervals, and the hint recovers the high bits of `r + z` for `z` of norm at most `gamma2`. -/

private def borders (α : Nat) : List Zq :=
  [0, 1, 2, (8380417 - 1) / α - 1, (8380417 - 1) / α].flatMap fun n =>
    [n * α, n * α + α / 2, n * α + α / 2 + 1, n * α + 8380417 - 1].map (.ofNat 8380417 ·)

#guard (borders (2 ^ 13)).all fun r =>
  let (r1, r0) := power2Round r
  r1 * 2 ^ 13 + r0 = r && -2 ^ 12 < r0 && r0 ≤ 2 ^ 12 && 0 ≤ r1 && r1 < 2 ^ 10

#guard [Params.mlDsa44, .mlDsa65].all fun p => (borders (2 * p.gamma2)).all fun r =>
  let (r1, r0) := decompose p r
  residue (r1 * (2 * p.gamma2) + r0) = r && -(p.gamma2 : Int) ≤ r0 && r0 ≤ p.gamma2
    && 0 ≤ r1 && r1 < (8380417 - 1) / (2 * p.gamma2)
    && [0, 1, p.gamma2, 8380417 - 1, 8380417 - p.gamma2].all fun z =>
      useHint p (makeHint p (.ofNat _ z) r) r = highBits p (r + .ofNat _ z)

end Sanguine.MlDsa
