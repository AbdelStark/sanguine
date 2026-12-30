import Sanguine.Basic
import Sanguine.Hash.Shake
import Sanguine.MlKem.Encode

/-! Sampling: FIPS 203, section 4.2.2. -/

namespace Sanguine.MlKem
open Sanguine.Ring

/-- The loop of algorithm 7 over the bytes `C` of the XOF, from offset `pos`. Each iteration reads 3
bytes; the first argument is the number of iterations left. -/
def sampleNTTLoop (C : ByteArray) : Nat → (pos : Nat) → Array (Fin 3329) → Except Fault (Array (Fin 3329))
  | 0, _, a => if a.size < 256 then .error (.loopBound .mlKemSampleNtt) else .ok a
  | n + 1, pos, a =>
    if a.size < 256 then
      let c (i : Nat) : Nat := (C.get! (pos + i)).toNat
      let d1 := c 0 + 256 * (c 1 % 16)
      let d2 := c 1 / 16 + 16 * c 2
      let a := if h : d1 < 3329 then a.push ⟨d1, h⟩ else a
      let a := if h : d2 < 3329 ∧ a.size < 256 then a.push ⟨d2, h.1⟩ else a
      sampleNTTLoop C n (pos + 3) a
    else .ok a

/-- Algorithm 7 for a 34-byte seed, bounded by `MLKEM_SAMPLE_NTT_MAX_BYTES`. -/
def sampleNTT (B : ByteArray) : Except Fault Poly3329 := do
  let C := Hash.Shake.xof 128 B MLKEM_SAMPLE_NTT_MAX_BYTES
  let a ← sampleNTTLoop C (MLKEM_SAMPLE_NTT_MAX_BYTES / 3) 0 (.emptyWithCapacity 256)
  return .ofFn 8 fun i => a.getD i 0

/-- Algorithm 8 for a string of `64 * η` bytes. -/
def samplePolyCBD (η : Nat) (B : ByteArray) : Poly3329 :=
  let b := bytesToBits B
  let sum (start : Nat) : Fin 3329 := .ofNat 3329 (η.fold (fun j _ x => x + b.getD (start + j) 0) 0)
  .ofFn 8 fun i => sum (2 * i * η) - sum (2 * i * η + η)

/-! `spec.loop_bounds.reachable`: a source of bytes `0xff` yields only the candidate 4095. -/

#guard
  let stub : ByteArray := ⟨Array.replicate MLKEM_SAMPLE_NTT_MAX_BYTES 0xff⟩
  match sampleNTTLoop stub (MLKEM_SAMPLE_NTT_MAX_BYTES / 3) 0 #[] with
  | .error fault => fault = .loopBound .mlKemSampleNtt
  | .ok _ => false

/-! 128 iterations are enough when every candidate is accepted, and 127 are not. -/

#guard
  let zeros : ByteArray := ⟨Array.replicate 384 0⟩
  (sampleNTTLoop zeros 128 0 #[]).toBool && !(sampleNTTLoop zeros 127 0 #[]).toBool

end Sanguine.MlKem
