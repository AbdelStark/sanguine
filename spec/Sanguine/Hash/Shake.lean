import Sanguine.Hash.Keccak

/-! SHAKE128 and SHAKE256 of FIPS 202, section 6.2. -/

namespace Sanguine.Hash.Shake

/-- The rate in bytes for a strength of 128 or 256 bits: 168 or 136. -/
def rate (strength : Nat) : Nat := 200 - strength / 4

/-- The first `total` bytes of output for a message. -/
def xof (strength : Nat) (message : ByteArray) (total : Nat) : ByteArray :=
  Keccak.sponge (rate strength) 0x1f message total

/-! `spec.hash.known_answers`: the first 32 bytes of the examples NIST publishes for messages of 0
and 1600 bits. -/

private def a3 : ByteArray := ⟨Array.replicate 200 0xa3⟩

#guard xof 128 .empty 32 = toBytesBE
    0x7f9c2ba4e88f827d616045507605853ed73b8093f6efbc88eb1a6eacfa66ef26 32
#guard xof 128 a3 32 = toBytesBE
    0x131ab8d2b594946b9c81333f9bb6e0ce75c3b93104fa3469d3917457385da037 32
#guard xof 256 .empty 32 = toBytesBE
    0x46b9dd2b0ba88d13233b3feb743eeb243fcd52ea62b81b82b50c27646ed5762f 32
#guard xof 256 a3 32 = toBytesBE
    0xcd8a920ed141aa0407a22d59288652e9d9f1a7ee0c1e7c1ca699424da84a904d 32

/-! A shorter output is a prefix of a longer one, on both sides of a block boundary. -/

#guard [128, 256].all fun strength =>
  let r := rate strength
  let long := xof strength a3 (3 * r)
  long.size = 3 * r && [1, r - 1, r, r + 1].all fun n => xof strength a3 n = long.extract 0 n

end Sanguine.Hash.Shake
