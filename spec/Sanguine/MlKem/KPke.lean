import Sanguine.Hash.Sha3
import Sanguine.MlKem.Params
import Sanguine.MlKem.Sample

/-! The component scheme K-PKE: FIPS 203, section 5. -/

namespace Sanguine.MlKem.KPke
open Sanguine.Ring

/-- The matrix `A`. Entry `[i, j]` is sampled from `ρ ‖ j ‖ i`: the column comes first. -/
def matrix (k : Nat) (ρ : ByteArray) : Except Fault (Array (Array Poly3329)) :=
  (Array.range k).mapM fun i => (Array.range k).mapM fun j =>
    sampleNTT (ρ.push j.toUInt8 |>.push i.toUInt8)

def transpose (k : Nat) (A : Array (Array Poly3329)) : Array (Array Poly3329) :=
  .ofFn (n := k) fun j => A.map (·.getD j (.zero 8))

/-- `SamplePolyCBD_η(PRF_η(seed, N))` for `count` consecutive values of `N`. -/
def noise (η : Nat) (seed : ByteArray) (first count : Nat) : Array Poly3329 :=
  .ofFn (n := count) fun i =>
    samplePolyCBD η (Hash.Shake.xof 256 (seed.push (first + i).toUInt8) (64 * η))

/-- The product of a row and a column of transforms. -/
def dot (a b : Array Poly3329) : Poly3329 :=
  (a.zipWith multiplyNTTs3329 b).foldl (Blk.add 8) (.zero 8)

/-- Algorithm 13: the encryption key and the decryption key. -/
def keyGen (p : Params) (d : ByteArray) : Except Fault (ByteArray × ByteArray) := do
  let seeds := Hash.Sha3.sha3_512 (d.push p.k.toUInt8)
  let ρ := seeds.extract 0 32
  let σ := seeds.extract 32 64
  let A ← matrix p.k ρ
  let s := (noise p.eta1 σ 0 p.k).map ntt3329
  let e := (noise p.eta1 σ p.k p.k).map ntt3329
  let t := (A.map (dot · s)).zipWith (Blk.add 8) e
  return (encodeVector encodePoly t ++ ρ, encodeVector encodePoly s)

/-- Algorithm 14. -/
def encrypt (p : Params) (ek m r : ByteArray) : Except Fault ByteArray := do
  let t := decodeVector decodePoly 12 p.k ek
  let ρ := ek.extract (384 * p.k) (384 * p.k + 32)
  let A ← matrix p.k ρ
  let y := (noise p.eta1 r 0 p.k).map ntt3329
  let e1 := noise p.eta2 r p.k p.k
  let e2 := noise p.eta2 r (2 * p.k) 1
  let u := ((transpose p.k A).map fun column => intt3329 (dot column y)).zipWith (Blk.add 8) e1
  let μ := decompressPoly 1 m
  let v := Blk.add 8 (Blk.add 8 (intt3329 (dot t y)) (e2.getD 0 (.zero 8))) μ
  return encodeVector (compressPoly p.du) u ++ compressPoly p.dv v

/-- Algorithm 15. -/
def decrypt (p : Params) (dk c : ByteArray) : ByteArray :=
  let u := decodeVector (decompressPoly p.du) p.du p.k c
  let v := decompressPoly p.dv (c.extract (32 * p.du * p.k) (32 * (p.du * p.k + p.dv)))
  let s := decodeVector decodePoly 12 p.k dk
  compressPoly 1 (Blk.sub 8 v (intt3329 (dot s (u.map ntt3329))))

end Sanguine.MlKem.KPke
