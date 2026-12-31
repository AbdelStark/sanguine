import Sanguine.MlDsa.Round
import Sanguine.MlKem.Encode

/-! Conversions and encodings: FIPS 204, sections 7.1 and 7.2. Bits are the numbers 0 and 1. A polynomial with
signed coefficients is given by their residues. A read past the end of a string yields 0, so every function is
total. Algorithms 12 and 13 are algorithms 3 and 4 of FIPS 203. -/

namespace Sanguine.MlDsa
open Sanguine.Ring
open Sanguine.MlKem (bitsToBytes bytesToBits)

/-- Algorithm 9: `α` bits, least significant first. -/
def integerToBits (x α : Nat) : Array Nat := .ofFn (n := α) fun i => x / 2 ^ i.val % 2

/-- Algorithm 10, for the `α` bits of `y` from the offset `start` on. -/
def bitsToInteger (y : Array Nat) (start α : Nat) : Nat :=
  α.fold (fun i _ x => 2 * x + y.getD (start + (α - 1 - i)) 0) 0

/-- Algorithm 11: `α` bytes, least significant first. -/
def integerToBytes (x α : Nat) : ByteArray := ⟨.ofFn (n := α) fun i => (x / 256 ^ i.val).toUInt8⟩

/-- Algorithm 14. -/
def coeffFromThreeBytes (b0 b1 b2 : UInt8) : Option Zq :=
  let b2' := if b2.toNat > 127 then b2.toNat - 128 else b2.toNat
  let z := 2 ^ 16 * b2' + 2 ^ 8 * b1.toNat + b0.toNat
  if h : z < 8380417 then some ⟨z, h⟩ else none

/-- Algorithm 15, for `η` in `{2, 4}`. -/
def coeffFromHalfByte (η b : Nat) : Option Int :=
  if η = 2 ∧ b < 15 then some (2 - (b % 5 : Nat))
  else if η = 4 ∧ b < 9 then some (4 - b)
  else none

/-- Fields of `c` bits, one for each coefficient. -/
def packFields (c : Nat) (field : Zq → Nat) (w : Poly8380417) : ByteArray :=
  bitsToBytes ((Blk.toArray 8 w).foldl (fun z r => z ++ integerToBits (field r) c) (.emptyWithCapacity (256 * c)))

/-- The polynomial of the values of 256 fields of `c` bits. -/
def unpackFields (c : Nat) (value : Nat → Zq) (v : ByteArray) : Poly8380417 :=
  let z := bytesToBits v
  .ofFn 8 fun i => value (bitsToInteger z (i * c) c)

/-- Algorithm 16. -/
def simpleBitPack (w : Poly8380417) (b : Nat) : ByteArray := packFields (bitlen b) (·.val) w

/-- Algorithm 17. -/
def bitPack (w : Poly8380417) (a b : Nat) : ByteArray :=
  packFields (bitlen (a + b)) (fun r => (b - centered r).toNat) w

/-- Algorithm 18. -/
def simpleBitUnpack (v : ByteArray) (b : Nat) : Poly8380417 := unpackFields (bitlen b) (.ofNat _ ·) v

/-- Algorithm 19. -/
def bitUnpack (v : ByteArray) (a b : Nat) : Poly8380417 := unpackFields (bitlen (a + b)) (fun x => residue (b - x)) v

/-- `k` polynomials of 256 bits: the vector `h`. -/
abbrev Hint := Array (Array Bool)

def Hint.zero (k : Nat) : Hint := .replicate k (.replicate 256 false)

/-- The number of ones. -/
def Hint.ones (h : Hint) : Nat := h.foldl (fun n a => n + a.countP (·)) 0

/-- Algorithm 20, for a hint with at most `omega` ones. -/
def hintBitPack (p : Params) (h : Hint) : ByteArray := Id.run do
  let mut y : ByteArray := ⟨.replicate (p.omega + p.k) 0⟩
  let mut index := 0
  for i in [0:p.k] do
    for j in [0:256] do
      if (h.getD i #[]).getD j false then
        y := y.set! index j.toUInt8
        index := index + 1
    y := y.set! (p.omega + i) index.toUInt8
  return y

/-- Algorithm 21. `none` stands for `⊥`. -/
def hintBitUnpack (p : Params) (y : ByteArray) : Option Hint := do
  let mut h := Hint.zero p.k
  let mut index := 0
  for i in [0:p.k] do
    let last := (y.get! (p.omega + i)).toNat
    if last < index ∨ last > p.omega then none
    let first := index
    for at' in [first:last] do
      if at' > first then
        if y.get! (at' - 1) ≥ y.get! at' then none
      h := h.modify i (·.set! (y.get! at').toNat true)
    index := last
  for i in [index:p.omega] do
    if y.get! i ≠ 0 then none
  return h

/-- `count` consecutive pieces of `size` bytes from the offset `start` on, each decoded. -/
def decodeVector (decode : ByteArray → Poly8380417) (B : ByteArray) (start size count : Nat) : Array Poly8380417 :=
  .ofFn (n := count) fun i => decode (B.extract (start + size * i) (start + size * (i + 1)))

/-- Encodes each polynomial and joins the results. -/
def encodeVector (encode : Poly8380417 → ByteArray) (v : Array Poly8380417) : ByteArray :=
  v.foldl (fun out w => out ++ encode w) .empty

/-- Algorithm 22. -/
def pkEncode (ρ : ByteArray) (t1 : Array Poly8380417) : ByteArray := ρ ++ encodeVector (simpleBitPack · (2 ^ 10 - 1)) t1

/-- Algorithm 23: `ρ` and `t1`. -/
def pkDecode (p : Params) (pk : ByteArray) : ByteArray × Array Poly8380417 :=
  (pk.extract 0 32, decodeVector (simpleBitUnpack · (2 ^ 10 - 1)) pk 32 320 p.k)

/-- The parts of a secret key. `K` is `keySeed`. -/
structure SecretKey where
  ρ : ByteArray
  keySeed : ByteArray
  tr : ByteArray
  s1 : Array Poly8380417
  s2 : Array Poly8380417
  t0 : Array Poly8380417

/-- Algorithm 24. -/
def skEncode (p : Params) (sk : SecretKey) : ByteArray :=
  sk.ρ ++ sk.keySeed ++ sk.tr ++ encodeVector (bitPack · p.eta p.eta) sk.s1 ++ encodeVector (bitPack · p.eta p.eta) sk.s2
    ++ encodeVector (bitPack · (2 ^ 12 - 1) (2 ^ 12)) sk.t0

/-- Algorithm 25. -/
def skDecode (p : Params) (sk : ByteArray) : SecretKey :=
  let size := 32 * bitlen (2 * p.eta)
  let short := decodeVector (bitUnpack · p.eta p.eta) sk
  { ρ := sk.extract 0 32, keySeed := sk.extract 32 64, tr := sk.extract 64 128
    s1 := short 128 size p.l
    s2 := short (128 + size * p.l) size p.k
    t0 := decodeVector (bitUnpack · (2 ^ 12 - 1) (2 ^ 12)) sk (128 + size * (p.l + p.k)) 416 p.k }

/-- Algorithm 26. -/
def sigEncode (p : Params) (cTilde : ByteArray) (z : Array Poly8380417) (h : Hint) : ByteArray :=
  cTilde ++ encodeVector (bitPack · (p.gamma1 - 1) p.gamma1) z ++ hintBitPack p h

/-- Algorithm 27: the commitment hash, `z` and the hint, which is `none` if it is malformed. -/
def sigDecode (p : Params) (σ : ByteArray) : ByteArray × Array Poly8380417 × Option Hint :=
  let size := 32 * (1 + bitlen (p.gamma1 - 1))
  let hint := p.cTildeLen + size * p.l
  (σ.extract 0 p.cTildeLen, decodeVector (bitUnpack · (p.gamma1 - 1) p.gamma1) σ p.cTildeLen size p.l,
    hintBitUnpack p (σ.extract hint (hint + p.omega + p.k)))

/-- Algorithm 28. -/
def w1Encode (p : Params) (w1 : Array Poly8380417) : ByteArray :=
  encodeVector (simpleBitPack · ((8380417 - 1) / (2 * p.gamma2) - 1)) w1

/-! The conversions undo each other, and algorithm 21 refuses each malformed hint. -/

#guard integerToBits 11 4 = #[1, 1, 0, 1] && bitsToInteger #[0, 1, 1, 0, 1] 1 4 = 11
#guard integerToBytes 0x1234 2 = ⟨#[0x34, 0x12]⟩

/-! The last accepted and the first refused candidate, `q - 1 = 0x7fe000` and `q`. The top bit does not count. -/

#guard (coeffFromThreeBytes 0 0xe0 0x7f).map (·.val) = some 8380416 && (coeffFromThreeBytes 1 0xe0 0x7f).isNone
#guard (coeffFromThreeBytes 3 2 0x81).map (·.val) = some 0x010203 && (coeffFromThreeBytes 0 0 0x80).map (·.val) = some 0
#guard (List.range 16).map (coeffFromHalfByte 2) =
  [2, 1, 0, -1, -2, 2, 1, 0, -1, -2, 2, 1, 0, -1, -2].map some ++ [none]
#guard (List.range 16).map (coeffFromHalfByte 4) = [4, 3, 2, 1, 0, -1, -2, -3, -4].map some ++ .replicate 7 none

#guard [(2, 2), (4, 4), (2 ^ 12 - 1, 2 ^ 12), (2 ^ 17 - 1, 2 ^ 17), (2 ^ 19 - 1, 2 ^ 19)].all fun (a, b) =>
  let w : Poly8380417 := .ofFn 8 fun i => residue (b - ((i * 7919) % (a + b + 1) : Nat))
  let v := bitPack w a b
  v.size = 32 * bitlen (a + b) && Blk.toArray 8 (bitUnpack v a b) = Blk.toArray 8 w

#guard
  let p := Params.mlDsa44
  let h : Hint := ((Hint.zero 4).modify 0 (·.set! 3 true |>.set! 7 true)).modify 1 (·.set! 5 true)
  let y := hintBitPack p h
  let refused (edits : List (Nat × UInt8)) : Bool :=
    (hintBitUnpack p (edits.foldl (fun y (i, b) => y.set! i b) y)).isNone
  hintBitUnpack p y = some h && h.ones = 3
    -- A counter below the index, one above omega, equal and decreasing positions, and padding.
    && refused [(81, 1)] && refused [(83, 81)] && refused [(1, 3)] && refused [(1, 2)] && refused [(3, 1)] && refused [(79, 1)]

end Sanguine.MlDsa
