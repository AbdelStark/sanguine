import Sanguine.SlhDsa.Tweak

/-! Integers and digits, and the one-time signatures WOTS+: FIPS 205, sections 4.4 and 5. -/

namespace Sanguine.SlhDsa

/-- Algorithm 2: the integer of a byte string, most significant byte first. -/
def toInt (X : ByteArray) : Nat := X.foldl (fun total byte => 256 * total + byte.toNat) 0

/-- Algorithm 3 -/
def toByte (x n : Nat) : ByteArray := toBytesBE x n

/-- Algorithm 4: `outLen` digits of `b` bits. Zeros follow a string that is too short (SLH-3). -/
def base2b (X : ByteArray) (b outLen : Nat) : Array Nat :=
  let size := ceilDiv (outLen * b) 8
  let total := toInt (X.extract 0 size) <<< (8 * (size - X.size))
  .ofFn (n := outLen) fun i => total >>> (8 * size - (i + 1) * b) % 2 ^ b

#guard base2b ⟨.replicate 16 0xff⟩ 6 22 = (Array.replicate 21 63).push 48
#guard base2b (toByte 0x12345678 4) 4 7 = #[1, 2, 3, 4, 5, 6, 7]
#guard base2b (toByte 0b101_110_01 1) 3 2 = #[0b101, 0b110]

/-- The `i`-th string of `n` bytes. -/
def chunk (p : Params) (bytes : ByteArray) (i : Nat) : ByteArray := bytes.extract (i * p.n) ((i + 1) * p.n)

/-- `part 0 ‖ ... ‖ part (count - 1)` -/
def concat (count : Nat) (part : Nat → ByteArray) : ByteArray := count.fold (fun i _ out => out ++ part i) .empty

/-- Algorithm 5 -/
def chain (p : Params) (X : ByteArray) (i s : Nat) (pkSeed : ByteArray) (adrs : Address) : ByteArray :=
  s.fold (fun j _ tmp => f p pkSeed (adrs.withHash (i + j)) tmp) X

/-- The secret value of a chain: lines 1 to 6 of algorithm 6. -/
def wotsSecret (p : Params) (skSeed pkSeed : ByteArray) (adrs : Address) (i : Nat) : ByteArray :=
  prf p pkSeed skSeed ((adrs.withKeyPair .wotsPrf adrs.word1).withChain i)

/-- Lines 10 to 13 of algorithm 6. -/
def wotsCompress (p : Params) (pkSeed : ByteArray) (adrs : Address) (ends : ByteArray) : ByteArray :=
  tl p pkSeed (adrs.withKeyPair .wotsPk adrs.word1) ends

/-- Algorithm 6 -/
def wotsPkGen (p : Params) (skSeed pkSeed : ByteArray) (adrs : Address) : ByteArray :=
  wotsCompress p pkSeed adrs <| concat p.len fun i =>
    chain p (wotsSecret p skSeed pkSeed adrs i) 0 (2 ^ p.lgW - 1) pkSeed (adrs.withChain i)

/-- The digits of a message and of its checksum: lines 1 to 7 of algorithms 7 and 8. -/
def wotsDigits (p : Params) (M : ByteArray) : Array Nat :=
  let msg := base2b M p.lgW p.len1
  let csum := msg.foldl (fun csum digit => csum + (2 ^ p.lgW - 1 - digit)) 0
  let bits := p.len2 * p.lgW
  msg ++ base2b (toByte (csum <<< ((8 - bits % 8) % 8)) (ceilDiv bits 8)) p.lgW p.len2

/-- Algorithm 7 -/
def wotsSign (p : Params) (M skSeed pkSeed : ByteArray) (adrs : Address) : ByteArray :=
  let digits := wotsDigits p M
  concat p.len fun i => chain p (wotsSecret p skSeed pkSeed adrs i) 0 digits[i]! pkSeed (adrs.withChain i)

/-- Algorithm 8 -/
def wotsPkFromSig (p : Params) (sig M pkSeed : ByteArray) (adrs : Address) : ByteArray :=
  let digits := wotsDigits p M
  wotsCompress p pkSeed adrs <| concat p.len fun i =>
    chain p (chunk p sig i) digits[i]! (2 ^ p.lgW - 1 - digits[i]!) pkSeed (adrs.withChain i)

end Sanguine.SlhDsa
