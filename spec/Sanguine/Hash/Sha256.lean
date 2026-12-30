import Sanguine.Basic

/-! SHA-256 of FIPS 180-4. Words are `UInt32`; bytes are big-endian. -/

namespace Sanguine.Hash.Sha256

/-- Section 4.2.2: the first 32 bits of the fractional parts of the cube roots of the first 64 primes. -/
def K : Array UInt32 :=
  #[0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]

/-- The eight working variables. -/
structure State where
  (a b c d e f g h : UInt32)
  deriving Repr, DecidableEq

/-- Section 5.3.3: the first 32 bits of the fractional parts of the square roots of the first 8 primes. -/
def initial : State :=
  .mk 0x6a09e667 0xbb67ae85 0x3c6ef372 0xa54ff53a
    0x510e527f 0x9b05688c 0x1f83d9ab 0x5be0cd19

/-- The big-endian word that starts at byte `i`. -/
def word (bytes : ByteArray) (i : Nat) : UInt32 :=
  (bytes.get! i).toUInt32 <<< 24 |||
    (bytes.get! (i + 1)).toUInt32 <<< 16 |||
    (bytes.get! (i + 2)).toUInt32 <<< 8 |||
    (bytes.get! (i + 3)).toUInt32

@[inline] def pushWord (out : ByteArray) (w : UInt32) : ByteArray :=
  out.push (w >>> 24).toUInt8 |>.push (w >>> 16).toUInt8 |>.push (w >>> 8).toUInt8 |>.push w.toUInt8

/-- The 32-byte big-endian form of a state. -/
def State.toBytes (s : State) : ByteArray :=
  let out := pushWord (pushWord (pushWord (pushWord (.emptyWithCapacity 32) s.a) s.b) s.c) s.d
  pushWord (pushWord (pushWord (pushWord out s.e) s.f) s.g) s.h

/-- The state whose big-endian form is the first 32 bytes of `bytes`. -/
def State.ofBytes (bytes : ByteArray) : State :=
  .mk (word bytes 0) (word bytes 4) (word bytes 8) (word bytes 12)
    (word bytes 16) (word bytes 20) (word bytes 24) (word bytes 28)

@[inline] def rotr (x n : UInt32) : UInt32 := (x >>> n) ||| (x <<< (32 - n))

/-- Section 6.2.2, step 1: the message schedule of a 64-byte block. -/
def schedule (block : ByteArray) : Array UInt32 := Id.run do
  let mut w := Array.emptyWithCapacity 64
  for t in [0:16] do
    w := w.push (word block (4 * t))
  for t in [16:64] do
    let x := w[t - 15]!
    let y := w[t - 2]!
    let s0 := rotr x 7 ^^^ rotr x 18 ^^^ (x >>> 3)
    let s1 := rotr y 17 ^^^ rotr y 19 ^^^ (y >>> 10)
    w := w.push (s1 + w[t - 7]! + s0 + w[t - 16]!)
  return w

/-- Section 6.2.2, step 3: one round. -/
@[inline] def round (s : State) (k w : UInt32) : State :=
  let t1 := s.h + (rotr s.e 6 ^^^ rotr s.e 11 ^^^ rotr s.e 25) + ((s.e &&& s.f) ^^^ (~~~s.e &&& s.g)) + k + w
  let t2 := (rotr s.a 2 ^^^ rotr s.a 13 ^^^ rotr s.a 22) + ((s.a &&& s.b) ^^^ (s.a &&& s.c) ^^^ (s.b &&& s.c))
  .mk (t1 + t2) s.a s.b s.c (s.d + t1) s.e s.f s.g

/-- Section 6.2.2: the state after one 64-byte block. -/
def compress (s : State) (block : ByteArray) : State := Id.run do
  let w := schedule block
  let mut v := s
  for t in [0:64] do
    v := round v K[t]! w[t]!
  return .mk (s.a + v.a) (s.b + v.b) (s.c + v.c) (s.d + v.d) (s.e + v.e) (s.f + v.f) (s.g + v.g) (s.h + v.h)

/-- Section 5.1.1: `0x80`, zeros, and the length in bits as 8 bytes, up to a multiple of 64 bytes. -/
def pad (message : ByteArray) : ByteArray :=
  let zeros := (64 - (message.size + 1 + 8) % 64) % 64
  zeros.fold (fun _ _ out => out.push 0) (message.push 0x80) ++ toBytesBE (8 * message.size) 8

/-- The 32-byte digest of a message. -/
def digest (message : ByteArray) : ByteArray := Id.run do
  let padded := pad message
  let mut s := initial
  for i in [0:padded.size / 64] do
    s := compress s (padded.extract (64 * i) (64 * (i + 1)))
  return s.toBytes

/-! `spec.hash.known_answers`: the examples NIST publishes for FIPS 180-4, one block and two blocks. -/

#guard digest "abc".toUTF8 = State.toBytes (.mk
    0xba7816bf 0x8f01cfea 0x414140de 0x5dae2223
    0xb00361a3 0x96177a9c 0xb410ff61 0xf20015ad)
#guard digest "abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq".toUTF8 = State.toBytes (.mk
    0x248d6a61 0xd20638b8 0xe5c02693 0x0c3e6039
    0xa33ce459 0x64ff2167 0xf6ecedd4 0x19db06c1)
#guard State.ofBytes initial.toBytes = initial

end Sanguine.Hash.Sha256
