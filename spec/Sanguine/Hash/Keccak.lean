import Sanguine.Basic

/-! Keccak-f[1600] and the sponge of FIPS 202. Lanes are `UInt64`; bytes are little-endian. -/

namespace Sanguine.Hash.Keccak

/-- The 25 lanes of the state. Lane `l(x + 5y)` is `A[x, y]` of the standard. -/
structure Lanes where
  (l0 l1 l2 l3 l4 l5 l6 l7 l8 l9 l10 l11 l12
   l13 l14 l15 l16 l17 l18 l19 l20 l21 l22 l23 l24 : UInt64)
  deriving Repr, DecidableEq

@[inline] def rotl (x n : UInt64) : UInt64 := (x <<< n) ||| (x >>> (64 - n))

/-- Section 3.2.1: adds to each bit the parities of two columns. -/
@[inline] def theta (s : Lanes) : Lanes :=
  let c0 := s.l0 ^^^ s.l5 ^^^ s.l10 ^^^ s.l15 ^^^ s.l20
  let c1 := s.l1 ^^^ s.l6 ^^^ s.l11 ^^^ s.l16 ^^^ s.l21
  let c2 := s.l2 ^^^ s.l7 ^^^ s.l12 ^^^ s.l17 ^^^ s.l22
  let c3 := s.l3 ^^^ s.l8 ^^^ s.l13 ^^^ s.l18 ^^^ s.l23
  let c4 := s.l4 ^^^ s.l9 ^^^ s.l14 ^^^ s.l19 ^^^ s.l24
  let d0 := c4 ^^^ rotl c1 1
  let d1 := c0 ^^^ rotl c2 1
  let d2 := c1 ^^^ rotl c3 1
  let d3 := c2 ^^^ rotl c4 1
  let d4 := c3 ^^^ rotl c0 1
  .mk (s.l0 ^^^ d0) (s.l1 ^^^ d1) (s.l2 ^^^ d2) (s.l3 ^^^ d3) (s.l4 ^^^ d4)
    (s.l5 ^^^ d0) (s.l6 ^^^ d1) (s.l7 ^^^ d2) (s.l8 ^^^ d3) (s.l9 ^^^ d4)
    (s.l10 ^^^ d0) (s.l11 ^^^ d1) (s.l12 ^^^ d2) (s.l13 ^^^ d3) (s.l14 ^^^ d4)
    (s.l15 ^^^ d0) (s.l16 ^^^ d1) (s.l17 ^^^ d2) (s.l18 ^^^ d3) (s.l19 ^^^ d4)
    (s.l20 ^^^ d0) (s.l21 ^^^ d1) (s.l22 ^^^ d2) (s.l23 ^^^ d3) (s.l24 ^^^ d4)

/-- Sections 3.2.2 and 3.2.3: rotates each lane by its offset, then moves lane `[x, y]` to `[y, 2x + 3y]`. -/
@[inline] def rhoPi (s : Lanes) : Lanes :=
  .mk s.l0 (rotl s.l6 44) (rotl s.l12 43) (rotl s.l18 21) (rotl s.l24 14)
    (rotl s.l3 28) (rotl s.l9 20) (rotl s.l10 3) (rotl s.l16 45) (rotl s.l22 61)
    (rotl s.l1 1) (rotl s.l7 6) (rotl s.l13 25) (rotl s.l19 8) (rotl s.l20 18)
    (rotl s.l4 27) (rotl s.l5 36) (rotl s.l11 10) (rotl s.l17 15) (rotl s.l23 56)
    (rotl s.l2 62) (rotl s.l8 55) (rotl s.l14 39) (rotl s.l15 41) (rotl s.l21 2)

/-- Section 3.2.4: the nonlinear step along each row. -/
@[inline] def chi (s : Lanes) : Lanes :=
  .mk (s.l0 ^^^ (~~~s.l1 &&& s.l2)) (s.l1 ^^^ (~~~s.l2 &&& s.l3)) (s.l2 ^^^ (~~~s.l3 &&& s.l4))
    (s.l3 ^^^ (~~~s.l4 &&& s.l0)) (s.l4 ^^^ (~~~s.l0 &&& s.l1)) (s.l5 ^^^ (~~~s.l6 &&& s.l7))
    (s.l6 ^^^ (~~~s.l7 &&& s.l8)) (s.l7 ^^^ (~~~s.l8 &&& s.l9)) (s.l8 ^^^ (~~~s.l9 &&& s.l5))
    (s.l9 ^^^ (~~~s.l5 &&& s.l6)) (s.l10 ^^^ (~~~s.l11 &&& s.l12)) (s.l11 ^^^ (~~~s.l12 &&& s.l13))
    (s.l12 ^^^ (~~~s.l13 &&& s.l14)) (s.l13 ^^^ (~~~s.l14 &&& s.l10)) (s.l14 ^^^ (~~~s.l10 &&& s.l11))
    (s.l15 ^^^ (~~~s.l16 &&& s.l17)) (s.l16 ^^^ (~~~s.l17 &&& s.l18)) (s.l17 ^^^ (~~~s.l18 &&& s.l19))
    (s.l18 ^^^ (~~~s.l19 &&& s.l15)) (s.l19 ^^^ (~~~s.l15 &&& s.l16)) (s.l20 ^^^ (~~~s.l21 &&& s.l22))
    (s.l21 ^^^ (~~~s.l22 &&& s.l23)) (s.l22 ^^^ (~~~s.l23 &&& s.l24)) (s.l23 ^^^ (~~~s.l24 &&& s.l20))
    (s.l24 ^^^ (~~~s.l20 &&& s.l21))

/-- Section 3.2.5: the round constants. -/
def RC : List UInt64 :=
  [0x0000000000000001, 0x0000000000008082, 0x800000000000808a, 0x8000000080008000,
    0x000000000000808b, 0x0000000080000001, 0x8000000080008081, 0x8000000000008009,
    0x000000000000008a, 0x0000000000000088, 0x0000000080008009, 0x000000008000000a,
    0x000000008000808b, 0x800000000000008b, 0x8000000000008089, 0x8000000000008003,
    0x8000000000008002, 0x8000000000000080, 0x000000000000800a, 0x800000008000000a,
    0x8000000080008081, 0x8000000000008080, 0x0000000080000001, 0x8000000080008008]

/-- Section 3.3: one round, with the step iota on lane `[0, 0]`. -/
@[inline] def round (s : Lanes) (rc : UInt64) : Lanes :=
  let t := chi (rhoPi (theta s))
  { t with l0 := t.l0 ^^^ rc }

/-- Keccak-f[1600]: 24 rounds. -/
def f1600 (s : Lanes) : Lanes := RC.foldl round s

/-- Lane `i` of a byte string. Lanes past its end are zero. -/
@[inline] def lane (bytes : ByteArray) (i : Nat) : UInt64 :=
  if bytes.size < 8 * i + 8 then 0 else
  (bytes.get! (8 * i)).toUInt64 |||
    (bytes.get! (8 * i + 1)).toUInt64 <<< 8 |||
    (bytes.get! (8 * i + 2)).toUInt64 <<< 16 |||
    (bytes.get! (8 * i + 3)).toUInt64 <<< 24 |||
    (bytes.get! (8 * i + 4)).toUInt64 <<< 32 |||
    (bytes.get! (8 * i + 5)).toUInt64 <<< 40 |||
    (bytes.get! (8 * i + 6)).toUInt64 <<< 48 |||
    (bytes.get! (8 * i + 7)).toUInt64 <<< 56

/-- The lanes of the 200-byte form, or of a shorter prefix of whole lanes. -/
def Lanes.ofBytes (bytes : ByteArray) : Lanes :=
  .mk (lane bytes 0) (lane bytes 1) (lane bytes 2) (lane bytes 3) (lane bytes 4)
    (lane bytes 5) (lane bytes 6) (lane bytes 7) (lane bytes 8) (lane bytes 9)
    (lane bytes 10) (lane bytes 11) (lane bytes 12) (lane bytes 13) (lane bytes 14)
    (lane bytes 15) (lane bytes 16) (lane bytes 17) (lane bytes 18) (lane bytes 19)
    (lane bytes 20) (lane bytes 21) (lane bytes 22) (lane bytes 23) (lane bytes 24)

@[inline] def pushLane (out : ByteArray) (w : UInt64) : ByteArray :=
  out.push w.toUInt8 |>.push (w >>> 8).toUInt8 |>.push (w >>> 16).toUInt8 |>.push (w >>> 24).toUInt8
    |>.push (w >>> 32).toUInt8 |>.push (w >>> 40).toUInt8 |>.push (w >>> 48).toUInt8 |>.push (w >>> 56).toUInt8

/-- The 200-byte little-endian form of the state. -/
def Lanes.toBytes (s : Lanes) : ByteArray :=
  let out := pushLane (pushLane (pushLane (pushLane (pushLane (.emptyWithCapacity 200) s.l0) s.l1) s.l2) s.l3) s.l4
  let out := pushLane (pushLane (pushLane (pushLane (pushLane out s.l5) s.l6) s.l7) s.l8) s.l9
  let out := pushLane (pushLane (pushLane (pushLane (pushLane out s.l10) s.l11) s.l12) s.l13) s.l14
  let out := pushLane (pushLane (pushLane (pushLane (pushLane out s.l15) s.l16) s.l17) s.l18) s.l19
  pushLane (pushLane (pushLane (pushLane (pushLane out s.l20) s.l21) s.l22) s.l23) s.l24

def Lanes.xor (s t : Lanes) : Lanes :=
  .mk (s.l0 ^^^ t.l0) (s.l1 ^^^ t.l1) (s.l2 ^^^ t.l2) (s.l3 ^^^ t.l3) (s.l4 ^^^ t.l4)
    (s.l5 ^^^ t.l5) (s.l6 ^^^ t.l6) (s.l7 ^^^ t.l7) (s.l8 ^^^ t.l8) (s.l9 ^^^ t.l9)
    (s.l10 ^^^ t.l10) (s.l11 ^^^ t.l11) (s.l12 ^^^ t.l12) (s.l13 ^^^ t.l13) (s.l14 ^^^ t.l14)
    (s.l15 ^^^ t.l15) (s.l16 ^^^ t.l16) (s.l17 ^^^ t.l17) (s.l18 ^^^ t.l18) (s.l19 ^^^ t.l19)
    (s.l20 ^^^ t.l20) (s.l21 ^^^ t.l21) (s.l22 ^^^ t.l22) (s.l23 ^^^ t.l23) (s.l24 ^^^ t.l24)

def Lanes.zero : Lanes := .ofBytes .empty

/-- The message with its domain suffix and the padding `pad10*1` of section 5.1, a multiple of `rate`
bytes. The suffix byte holds the first padding bit; when it is also the last byte the two combine. -/
def pad (rate : Nat) (suffix : UInt8) (message : ByteArray) : ByteArray :=
  match rate - message.size % rate with
  | 0 | 1 => message.push (suffix ^^^ 0x80)
  | n + 2 => (n.fold (fun _ _ out => out.push 0) (message.push suffix)).push 0x80

/-- Section 4: absorbs the padded message in blocks of `rate` bytes and squeezes `total` bytes. -/
def sponge (rate : Nat) (suffix : UInt8) (message : ByteArray) (total : Nat) : ByteArray := Id.run do
  let padded := pad rate suffix message
  let mut s := Lanes.zero
  for i in [0:padded.size / rate] do
    s := f1600 (s.xor (.ofBytes (padded.extract (rate * i) (rate * (i + 1)))))
  let mut out := ByteArray.empty
  for i in [0:(total + rate - 1) / rate] do
    if i > 0 then s := f1600 s
    out := out ++ s.toBytes.extract 0 rate
  return out.extract 0 total

#guard Lanes.ofBytes (f1600 .zero).toBytes = f1600 .zero

end Sanguine.Hash.Keccak
