import Sanguine.Basic

/-! SHA-512 of FIPS 180-4. Words are `UInt64`; bytes are big-endian. -/

namespace Sanguine.Hash.Sha512

/-- Section 4.2.3: the first 64 bits of the fractional parts of the cube roots of the first 80 primes. -/
def K : Array UInt64 :=
  #[0x428a2f98d728ae22, 0x7137449123ef65cd, 0xb5c0fbcfec4d3b2f, 0xe9b5dba58189dbbc,
    0x3956c25bf348b538, 0x59f111f1b605d019, 0x923f82a4af194f9b, 0xab1c5ed5da6d8118,
    0xd807aa98a3030242, 0x12835b0145706fbe, 0x243185be4ee4b28c, 0x550c7dc3d5ffb4e2,
    0x72be5d74f27b896f, 0x80deb1fe3b1696b1, 0x9bdc06a725c71235, 0xc19bf174cf692694,
    0xe49b69c19ef14ad2, 0xefbe4786384f25e3, 0x0fc19dc68b8cd5b5, 0x240ca1cc77ac9c65,
    0x2de92c6f592b0275, 0x4a7484aa6ea6e483, 0x5cb0a9dcbd41fbd4, 0x76f988da831153b5,
    0x983e5152ee66dfab, 0xa831c66d2db43210, 0xb00327c898fb213f, 0xbf597fc7beef0ee4,
    0xc6e00bf33da88fc2, 0xd5a79147930aa725, 0x06ca6351e003826f, 0x142929670a0e6e70,
    0x27b70a8546d22ffc, 0x2e1b21385c26c926, 0x4d2c6dfc5ac42aed, 0x53380d139d95b3df,
    0x650a73548baf63de, 0x766a0abb3c77b2a8, 0x81c2c92e47edaee6, 0x92722c851482353b,
    0xa2bfe8a14cf10364, 0xa81a664bbc423001, 0xc24b8b70d0f89791, 0xc76c51a30654be30,
    0xd192e819d6ef5218, 0xd69906245565a910, 0xf40e35855771202a, 0x106aa07032bbd1b8,
    0x19a4c116b8d2d0c8, 0x1e376c085141ab53, 0x2748774cdf8eeb99, 0x34b0bcb5e19b48a8,
    0x391c0cb3c5c95a63, 0x4ed8aa4ae3418acb, 0x5b9cca4f7763e373, 0x682e6ff3d6b2b8a3,
    0x748f82ee5defb2fc, 0x78a5636f43172f60, 0x84c87814a1f0ab72, 0x8cc702081a6439ec,
    0x90befffa23631e28, 0xa4506cebde82bde9, 0xbef9a3f7b2c67915, 0xc67178f2e372532b,
    0xca273eceea26619c, 0xd186b8c721c0c207, 0xeada7dd6cde0eb1e, 0xf57d4f7fee6ed178,
    0x06f067aa72176fba, 0x0a637dc5a2c898a6, 0x113f9804bef90dae, 0x1b710b35131c471b,
    0x28db77f523047d84, 0x32caab7b40c72493, 0x3c9ebe0a15c9bebc, 0x431d67c49c100d4c,
    0x4cc5d4becb3e42b6, 0x597f299cfc657e2a, 0x5fcb6fab3ad6faec, 0x6c44198c4a475817]

/-- The eight working variables. -/
structure State where
  (a b c d e f g h : UInt64)
  deriving Repr, DecidableEq

/-- Section 5.3.5: the first 64 bits of the fractional parts of the square roots of the first 8 primes. -/
def initial : State :=
  .mk 0x6a09e667f3bcc908 0xbb67ae8584caa73b 0x3c6ef372fe94f82b 0xa54ff53a5f1d36f1
    0x510e527fade682d1 0x9b05688c2b3e6c1f 0x1f83d9abfb41bd6b 0x5be0cd19137e2179

/-- The big-endian word that starts at byte `i`. -/
def word (bytes : ByteArray) (i : Nat) : UInt64 :=
  (bytes.get! i).toUInt64 <<< 56 |||
    (bytes.get! (i + 1)).toUInt64 <<< 48 |||
    (bytes.get! (i + 2)).toUInt64 <<< 40 |||
    (bytes.get! (i + 3)).toUInt64 <<< 32 |||
    (bytes.get! (i + 4)).toUInt64 <<< 24 |||
    (bytes.get! (i + 5)).toUInt64 <<< 16 |||
    (bytes.get! (i + 6)).toUInt64 <<< 8 |||
    (bytes.get! (i + 7)).toUInt64

@[inline] def pushWord (out : ByteArray) (w : UInt64) : ByteArray :=
  out.push (w >>> 56).toUInt8 |>.push (w >>> 48).toUInt8 |>.push (w >>> 40).toUInt8 |>.push (w >>> 32).toUInt8
    |>.push (w >>> 24).toUInt8 |>.push (w >>> 16).toUInt8 |>.push (w >>> 8).toUInt8 |>.push w.toUInt8

/-- The 64-byte big-endian form of a state. -/
def State.toBytes (s : State) : ByteArray :=
  let out := pushWord (pushWord (pushWord (pushWord (.emptyWithCapacity 64) s.a) s.b) s.c) s.d
  pushWord (pushWord (pushWord (pushWord out s.e) s.f) s.g) s.h

/-- The state whose big-endian form is the first 64 bytes of `bytes`. -/
def State.ofBytes (bytes : ByteArray) : State :=
  .mk (word bytes 0) (word bytes 8) (word bytes 16) (word bytes 24)
    (word bytes 32) (word bytes 40) (word bytes 48) (word bytes 56)

@[inline] def rotr (x n : UInt64) : UInt64 := (x >>> n) ||| (x <<< (64 - n))

/-- Section 6.4.2, step 1: the message schedule of a 128-byte block. -/
def schedule (block : ByteArray) : Array UInt64 := Id.run do
  let mut w := Array.emptyWithCapacity 80
  for t in [0:16] do
    w := w.push (word block (8 * t))
  for t in [16:80] do
    let x := w[t - 15]!
    let y := w[t - 2]!
    let s0 := rotr x 1 ^^^ rotr x 8 ^^^ (x >>> 7)
    let s1 := rotr y 19 ^^^ rotr y 61 ^^^ (y >>> 6)
    w := w.push (s1 + w[t - 7]! + s0 + w[t - 16]!)
  return w

/-- Section 6.4.2, step 3: one round. -/
@[inline] def round (s : State) (k w : UInt64) : State :=
  let t1 := s.h + (rotr s.e 14 ^^^ rotr s.e 18 ^^^ rotr s.e 41) + ((s.e &&& s.f) ^^^ (~~~s.e &&& s.g)) + k + w
  let t2 := (rotr s.a 28 ^^^ rotr s.a 34 ^^^ rotr s.a 39) + ((s.a &&& s.b) ^^^ (s.a &&& s.c) ^^^ (s.b &&& s.c))
  .mk (t1 + t2) s.a s.b s.c (s.d + t1) s.e s.f s.g

/-- Section 6.4.2: the state after one 128-byte block. -/
def compress (s : State) (block : ByteArray) : State := Id.run do
  let w := schedule block
  let mut v := s
  for t in [0:80] do
    v := round v K[t]! w[t]!
  return .mk (s.a + v.a) (s.b + v.b) (s.c + v.c) (s.d + v.d) (s.e + v.e) (s.f + v.f) (s.g + v.g) (s.h + v.h)

/-- Section 5.1.2: `0x80`, zeros, and the length in bits as 16 bytes, up to a multiple of 128 bytes. -/
def pad (message : ByteArray) : ByteArray :=
  let zeros := (128 - (message.size + 1 + 16) % 128) % 128
  zeros.fold (fun _ _ out => out.push 0) (message.push 0x80) ++ toBytesBE (8 * message.size) 16

/-- The 64-byte digest of a message. -/
def digest (message : ByteArray) : ByteArray := Id.run do
  let padded := pad message
  let mut s := initial
  for i in [0:padded.size / 128] do
    s := compress s (padded.extract (128 * i) (128 * (i + 1)))
  return s.toBytes

/-! `spec.hash.known_answers`: the examples NIST publishes for FIPS 180-4, one block and two blocks. -/

#guard digest "abc".toUTF8 = State.toBytes (.mk
    0xddaf35a193617aba 0xcc417349ae204131 0x12e6fa4e89a97ea2 0x0a9eeee64b55d39a
    0x2192992a274fc1a8 0x36ba3c23a3feebbd 0x454d4423643ce80e 0x2a9ac94fa54ca49f)
#guard digest "abcdefghbcdefghicdefghijdefghijkefghijklfghijklmghijklmnhijklmnoijklmnopjklmnopqklmnopqrlmnopqrsmnopqrstnopqrstu".toUTF8 = State.toBytes (.mk
    0x8e959b75dae313da 0x8cf4f72814fc143f 0x8f7779c6eb9f7fa1 0x7299aeadb6889018
    0x501d289e4900f7e4 0x331b99dec4b5433a 0xc7d329eeb6dd2654 0x5e96e55b874be909)
#guard State.ofBytes initial.toBytes = initial

end Sanguine.Hash.Sha512
