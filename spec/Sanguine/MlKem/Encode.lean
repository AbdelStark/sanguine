import Sanguine.Ring.Ntt3329

/-! Conversion and compression: FIPS 203, section 4.2.1. Bits are the numbers 0 and 1. A read past
the end of a string yields 0, so every function is total. -/

namespace Sanguine.MlKem
open Sanguine.Ring

/-- Algorithm 3: eight bits to a byte, least significant first. -/
def bitsToBytes (b : Array Nat) : ByteArray :=
  (b.size / 8).fold (init := .emptyWithCapacity (b.size / 8)) fun i _ out =>
    out.push (Nat.fold 8 (fun j _ sum => sum + b.getD (8 * i + j) 0 * 2 ^ j) 0).toUInt8

/-- Algorithm 4. -/
def bytesToBits (B : ByteArray) : Array Nat :=
  B.foldl (init := .emptyWithCapacity (8 * B.size)) fun b byte =>
    Nat.fold 8 (fun j _ b => b.push (byte.toNat / 2 ^ j % 2)) b

/-- Algorithm 5: `d` bits of each integer. -/
def byteEncode (d : Nat) (F : Array Nat) : ByteArray :=
  bitsToBytes (F.foldl (init := .emptyWithCapacity (d * F.size)) fun b a =>
    d.fold (fun j _ b => b.push (a / 2 ^ j % 2)) b)

/-- Algorithm 6: 256 integers of `d` bits, reduced modulo 3329 when `d = 12`. -/
def byteDecode (d : Nat) (B : ByteArray) : Array Nat :=
  let b := bytesToBits B
  let m := if d < 12 then 2 ^ d else 3329
  .ofFn (n := 256) fun i => d.fold (fun j _ sum => sum + b.getD (i * d + j) 0 * 2 ^ j) 0 % m

/-- Equation 4.7: `2 ^ d / 3329 * x` rounded to the nearest integer, modulo `2 ^ d`. The modulus 3329
is odd, so no value lies halfway. -/
def compress (d : Nat) (x : Fin 3329) : Nat := (2 ^ d * x.val + 1664) / 3329 % 2 ^ d

/-- Equation 4.8: `3329 / 2 ^ d * y` rounded to the nearest integer, halves up, for `d` at least 1. -/
def decompress (d y : Nat) : Fin 3329 := .ofNat 3329 ((3329 * y + 2 ^ (d - 1)) / 2 ^ d)

/-- `ByteEncode12` of a polynomial. -/
def encodePoly (f : Poly3329) : ByteArray := byteEncode 12 (f.toArray.map (·.val))

/-- `ByteDecode12` of a polynomial. -/
def decodePoly (B : ByteArray) : Poly3329 :=
  let F := byteDecode 12 B
  .ofFn 8 fun i => .ofNat 3329 (F.getD i 0)

/-- `ByteEncode_d(Compress_d(f))`. -/
def compressPoly (d : Nat) (f : Poly3329) : ByteArray := byteEncode d (f.toArray.map (compress d))

/-- `Decompress_d(ByteDecode_d(B))`. -/
def decompressPoly (d : Nat) (B : ByteArray) : Poly3329 :=
  let F := byteDecode d B
  .ofFn 8 fun i => decompress d (F.getD i 0)

/-- Splits a string into `k` pieces of `32 * d` bytes and decodes each. -/
def decodeVector (decode : ByteArray → Poly3329) (d k : Nat) (B : ByteArray) : Array Poly3329 :=
  .ofFn (n := k) fun i => decode (B.extract (32 * d * i) (32 * d * (i + 1)))

/-- Encodes each polynomial and joins the results. -/
def encodeVector (encode : Poly3329 → ByteArray) (v : Array Poly3329) : ByteArray :=
  v.foldl (fun out f => out ++ encode f) .empty

/-! The bit string 11010001 is the byte 139 (the example of the standard), and compression undoes
decompression for every `d` in use. -/

#guard bitsToBytes #[1, 1, 0, 1, 0, 0, 0, 1] = ⟨#[139]⟩
#guard bytesToBits ⟨#[139]⟩ = #[1, 1, 0, 1, 0, 0, 0, 1]
#guard [1, 4, 5, 10, 11].all fun d => (List.range (2 ^ d)).all fun y => compress d (decompress d y) = y

end Sanguine.MlKem
