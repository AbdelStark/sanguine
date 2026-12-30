import Sanguine.Basic
import Sanguine.Hash.Shake
import Sanguine.MlDsa.Encode

/-! Pseudorandom sampling: FIPS 204, section 7.3. The loops run over the bytes `C` of an XOF from an offset
`pos`, and their fuel is the number of iterations that the bytes allow. -/

namespace Sanguine.MlDsa
open Sanguine.Ring

/-- The function `H` of section 3.7: `length` bytes. -/
def hashH (message : ByteArray) (length : Nat) : ByteArray := Hash.Shake.xof 256 message length

/-- Lines 7 to 10 of algorithm 29: the first byte that is at most `i`, and the offset after it. -/
def nextIndex (C : ByteArray) (i : Nat) : Nat → (pos : Nat) → Except Fault (Nat × Nat)
  | 0, _ => .error (.loopBound .mlDsaSampleInBall)
  | n + 1, pos => if (C.get! pos).toNat > i then nextIndex C i n (pos + 1) else .ok ((C.get! pos).toNat, pos + 1)

/-- Algorithm 29 over the bytes `C`. The first 8 are the signs. -/
def sampleInBallFrom (τ : Nat) (C : ByteArray) : Except Fault Poly8380417 := do
  let h := MlKem.bytesToBits (C.extract 0 8)
  let mut c : Array Zq := .replicate 256 0
  let mut pos := 8
  for i in [256 - τ:256] do
    let (j, next) ← nextIndex C i (C.size - pos) pos
    pos := next
    c := c.set! i (c.getD j 0)
    c := c.set! j (if h.getD (i + τ - 256) 0 = 1 then residue (-1) else 1)
  return .ofFn 8 fun i => c.getD i 0

/-- Algorithm 29, bounded by `MLDSA_SAMPLE_IN_BALL_MAX_BYTES`. -/
def sampleInBall (p : Params) (ρ : ByteArray) : Except Fault Poly8380417 :=
  sampleInBallFrom p.tau (hashH ρ MLDSA_SAMPLE_IN_BALL_MAX_BYTES)

/-- The loop of algorithm 30: 3 bytes in each iteration. -/
def rejNTTPolyLoop (C : ByteArray) : Nat → (pos : Nat) → Array Zq → Except Fault (Array Zq)
  | 0, _, a => if a.size < 256 then .error (.loopBound .mlDsaRejNttPoly) else .ok a
  | n + 1, pos, a =>
    if a.size < 256 then
      match coeffFromThreeBytes (C.get! pos) (C.get! (pos + 1)) (C.get! (pos + 2)) with
      | some x => rejNTTPolyLoop C n (pos + 3) (a.push x)
      | none => rejNTTPolyLoop C n (pos + 3) a
    else .ok a

/-- Algorithm 30, bounded by `MLDSA_REJ_NTT_POLY_MAX_BYTES`. -/
def rejNTTPoly (ρ : ByteArray) : Except Fault Poly8380417 := do
  let C := Hash.Shake.xof 128 ρ MLDSA_REJ_NTT_POLY_MAX_BYTES
  let a ← rejNTTPolyLoop C (MLDSA_REJ_NTT_POLY_MAX_BYTES / 3) 0 (.emptyWithCapacity 256)
  return .ofFn 8 fun i => a.getD i 0

/-- The loop of algorithm 31: one byte in each iteration. -/
def rejBoundedPolyLoop (η : Nat) (C : ByteArray) : Nat → (pos : Nat) → Array Zq → Except Fault (Array Zq)
  | 0, _, a => if a.size < 256 then .error (.loopBound .mlDsaRejBoundedPoly) else .ok a
  | n + 1, pos, a =>
    if a.size < 256 then
      let z := (C.get! pos).toNat
      let a := match coeffFromHalfByte η (z % 16) with
        | some z0 => a.push (residue z0)
        | none => a
      let a := match coeffFromHalfByte η (z / 16) with
        | some z1 => if a.size < 256 then a.push (residue z1) else a
        | none => a
      rejBoundedPolyLoop η C n (pos + 1) a
    else .ok a

/-- Algorithm 31, bounded by `MLDSA_REJ_BOUNDED_POLY_MAX_BYTES`. -/
def rejBoundedPoly (η : Nat) (ρ : ByteArray) : Except Fault Poly8380417 := do
  let C := hashH ρ MLDSA_REJ_BOUNDED_POLY_MAX_BYTES
  let a ← rejBoundedPolyLoop η C MLDSA_REJ_BOUNDED_POLY_MAX_BYTES 0 (.emptyWithCapacity 256)
  return .ofFn 8 fun i => a.getD i 0

/-- Algorithm 32: the rows of `A`. Entry `[r, s]` is sampled from `ρ ‖ s ‖ r`: the column comes first. -/
def expandA (p : Params) (ρ : ByteArray) : Except Fault (Array (Array Poly8380417)) :=
  (Array.range p.k).mapM fun r => (Array.range p.l).mapM fun s =>
    rejNTTPoly (ρ ++ integerToBytes s 1 ++ integerToBytes r 1)

/-- Algorithm 33: `s1` and `s2`. -/
def expandS (p : Params) (ρ : ByteArray) : Except Fault (Array Poly8380417 × Array Poly8380417) := do
  let s1 ← (Array.range p.l).mapM fun r => rejBoundedPoly p.eta (ρ ++ integerToBytes r 2)
  let s2 ← (Array.range p.k).mapM fun r => rejBoundedPoly p.eta (ρ ++ integerToBytes (r + p.l) 2)
  return (s1, s2)

/-- Algorithm 34. -/
def expandMask (p : Params) (ρ : ByteArray) (μ : Nat) : Array Poly8380417 :=
  let c := 1 + bitlen (p.gamma1 - 1)
  .ofFn (n := p.l) fun r => bitUnpack (hashH (ρ ++ integerToBytes (μ + r) 2) (32 * c)) (p.gamma1 - 1) p.gamma1

/-! `spec.loop_bounds.reachable`: a source of bytes `0xff` yields only `⊥` in algorithms 30 and 31, and an
index above `i` for every `i` below 255 in algorithm 29. -/

private def stub (byte : UInt8) (length : Nat) : ByteArray := ⟨.replicate length byte⟩

private def stopsAt (r : Except Fault α) (site : Site) : Bool :=
  match r with
  | .error fault => fault = .loopBound site
  | .ok _ => false

#guard stopsAt (rejNTTPolyLoop (stub 0xff MLDSA_REJ_NTT_POLY_MAX_BYTES) (MLDSA_REJ_NTT_POLY_MAX_BYTES / 3) 0 #[]) .mlDsaRejNttPoly
#guard [2, 4].all fun η => stopsAt
  (rejBoundedPolyLoop η (stub 0xff MLDSA_REJ_BOUNDED_POLY_MAX_BYTES) MLDSA_REJ_BOUNDED_POLY_MAX_BYTES 0 #[]) .mlDsaRejBoundedPoly
#guard [39, 49, 60].all fun τ => stopsAt (sampleInBallFrom τ (stub 0xff MLDSA_SAMPLE_IN_BALL_MAX_BYTES)) .mlDsaSampleInBall

/-! The least number of bytes is enough when every candidate is accepted, and one iteration less is not. -/

#guard (rejNTTPolyLoop (stub 0 768) 256 0 #[]).toBool && !(rejNTTPolyLoop (stub 0 768) 255 0 #[]).toBool
#guard (rejBoundedPolyLoop 2 (stub 0 128) 128 0 #[]).toBool && !(rejBoundedPolyLoop 2 (stub 0 128) 127 0 #[]).toBool
#guard (sampleInBallFrom 39 (stub 0 47)).toBool && !(sampleInBallFrom 39 (stub 0 46)).toBool

end Sanguine.MlDsa
