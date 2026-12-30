import Sanguine.Ring.Ntt3329
import Sanguine.Ring.Ntt8380417

/-! The transforms as the standards print them, loops over an array, compared with the tree functions
of `Sanguine/Ring/` during the build (`spec.ntt.tree_vs_iterative`). -/

namespace Sanguine.Trace.IterNtt
open Sanguine.Ring

/-- FIPS 203, Algorithm 9. -/
def ntt3329 (f : Array (Fin 3329)) : Array (Fin 3329) := Id.run do
  let mut f := f
  let mut i := 1
  for len in [128, 64, 32, 16, 8, 4, 2] do
    for block in [0:128 / len] do
      let start := 2 * len * block
      let zeta := Fin.ofNat 3329 (powMod 17 (bitRev 7 i) 3329)
      i := i + 1
      for j in [start:start + len] do
        let t := zeta * f[j + len]!
        f := f.set! (j + len) (f[j]! - t)
        f := f.set! j (f[j]! + t)
  return f

/-- FIPS 203, Algorithm 10. -/
def intt3329 (f : Array (Fin 3329)) : Array (Fin 3329) := Id.run do
  let mut f := f
  let mut i := 127
  for len in [2, 4, 8, 16, 32, 64, 128] do
    for block in [0:128 / len] do
      let start := 2 * len * block
      let zeta := Fin.ofNat 3329 (powMod 17 (bitRev 7 i) 3329)
      i := i - 1
      for j in [start:start + len] do
        let t := f[j]!
        f := f.set! j (t + f[j + len]!)
        f := f.set! (j + len) (zeta * (f[j + len]! - t))
  return f.map (· * 3303)

/-- FIPS 204, Algorithm 41. -/
def ntt8380417 (w : Array (Fin 8380417)) : Array (Fin 8380417) := Id.run do
  let mut w := w
  let mut m := 0
  for len in [128, 64, 32, 16, 8, 4, 2, 1] do
    for block in [0:128 / len] do
      let start := 2 * len * block
      m := m + 1
      let z := Fin.ofNat 8380417 (powMod 1753 (bitRev 8 m) 8380417)
      for j in [start:start + len] do
        let t := z * w[j + len]!
        w := w.set! (j + len) (w[j]! - t)
        w := w.set! j (w[j]! + t)
  return w

/-- FIPS 204, Algorithm 42. -/
def intt8380417 (w : Array (Fin 8380417)) : Array (Fin 8380417) := Id.run do
  let mut w := w
  let mut m := 256
  for len in [1, 2, 4, 8, 16, 32, 64, 128] do
    for block in [0:128 / len] do
      let start := 2 * len * block
      m := m - 1
      let z := -Fin.ofNat 8380417 (powMod 1753 (bitRev 8 m) 8380417)
      for j in [start:start + len] do
        let t := w[j]!
        w := w.set! j (t + w[j + len]!)
        w := w.set! (j + len) (t - w[j + len]!)
        w := w.set! (j + len) (z * w[j + len]!)
  return w.map (8347681 * ·)

/-- The product modulo `X²⁵⁶ + 1`, from its definition. -/
def negacyclic {q : Nat} [NeZero q] (f g : Array (Fin q)) : Array (Fin q) := Id.run do
  let mut h := Array.replicate 256 0
  for i in [0:256] do
    for j in [0:256] do
      let p := f[i]! * g[j]!
      let k := (i + j) % 256
      h := h.set! k (if i + j < 256 then h[k]! + p else h[k]! - p)
  return h

/-- 256 coefficients from a linear congruential generator. -/
def seeded (q seed : Nat) [NeZero q] : Array (Fin q) := Id.run do
  let mut x := UInt64.ofNat seed
  let mut f := Array.emptyWithCapacity 256
  for _ in [0:256] do
    x := x * 6364136223846793005 + 1442695040888963407
    f := f.push (.ofNat q (x >>> 32).toNat)
  return f

/-- Zero, all `q - 1`, the 256 basis polynomials and 64 seeded polynomials. -/
def inputs (q : Nat) [NeZero q] : List (Array (Fin q)) :=
  [.replicate 256 0, .replicate 256 (-1)]
    ++ (List.range 256).map (fun i => (Array.replicate 256 0).set! i 1)
    ++ (List.range 64).map (seeded q ·)

def tree {q : Nat} [NeZero q] (f : Array (Fin q)) : Blk q 8 := .ofFn 8 fun i => f[i]!

/-- Whether a function on trees and one on arrays agree on every input. -/
def agree {q : Nat} [NeZero q] (onTree : Blk q 8 → Blk q 8) (onArray : Array (Fin q) → Array (Fin q)) : Bool :=
  (inputs q).all fun f => (onTree (tree f)).toArray = onArray f

#guard (inputs 3329).length = 322 && (inputs 3329).all fun f => (tree f).toArray = f
#guard agree Ring.ntt3329 ntt3329
#guard agree Ring.intt3329 intt3329

#guard (inputs 8380417).length = 322 && (inputs 8380417).all fun f => (tree f).toArray = f
#guard agree Ring.ntt8380417 ntt8380417
#guard agree Ring.intt8380417 intt8380417

/-! The product of transforms is the transform of the product. -/

#guard (List.range 4).all fun n =>
  let f := seeded 3329 (2 * n)
  let g := seeded 3329 (2 * n + 1)
  (Ring.intt3329 (multiplyNTTs3329 (Ring.ntt3329 (tree f)) (Ring.ntt3329 (tree g)))).toArray = negacyclic f g

#guard (List.range 4).all fun n =>
  let f := seeded 8380417 (2 * n)
  let g := seeded 8380417 (2 * n + 1)
  (Ring.intt8380417 (multiplyNTT (Ring.ntt8380417 (tree f)) (Ring.ntt8380417 (tree g)))).toArray = negacyclic f g

/-! A 2 by 3 matrix times a vector, one row at a time. -/

#guard
  let p (n : Nat) : Poly8380417 := tree (seeded 8380417 n)
  let row (n : Nat) := addNTT (addNTT (multiplyNTT (p n) (p 6)) (multiplyNTT (p (n + 1)) (p 7))) (multiplyNTT (p (n + 2)) (p 8))
  (matrixVectorNTT #[#[p 0, p 1, p 2], #[p 3, p 4, p 5]] #[p 6, p 7, p 8]).map (·.toArray) =
    #[(row 0).toArray, (row 3).toArray]

end Sanguine.Trace.IterNtt
