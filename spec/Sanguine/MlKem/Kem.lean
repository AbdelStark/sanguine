import Sanguine.MlKem.KPke

/-! ML-KEM with its randomness as arguments: FIPS 203, section 6, and the input checks of section 7. -/

namespace Sanguine.MlKem

/-- The function `G`, split into its two halves of 32 bytes. -/
def hashG (message : ByteArray) : ByteArray × ByteArray :=
  let out := Hash.Sha3.sha3_512 message
  (out.extract 0 32, out.extract 32 64)

/-- The function `J`. -/
def hashJ (message : ByteArray) : ByteArray := Hash.Shake.xof 256 message 32

/-- Algorithm 16: the encapsulation key and the decapsulation key. -/
def keyGenInternal (p : Params) (d z : ByteArray) : Except Fault (ByteArray × ByteArray) := do
  let (ek, dkPke) ← KPke.keyGen p d
  return (ek, dkPke ++ ek ++ Hash.Sha3.sha3_256 ek ++ z)

/-- Algorithm 17: the shared secret and the ciphertext. -/
def encapsInternal (p : Params) (ek m : ByteArray) : Except Fault (ByteArray × ByteArray) := do
  let (K, r) := hashG (m ++ Hash.Sha3.sha3_256 ek)
  let c ← KPke.encrypt p ek m r
  return (K, c)

/-- Algorithm 18: the shared secret. -/
def decapsInternal (p : Params) (dk c : ByteArray) : Except Fault ByteArray := do
  let dkPke := dk.extract 0 (384 * p.k)
  let ekPke := dk.extract (384 * p.k) (768 * p.k + 32)
  let h := dk.extract (768 * p.k + 32) (768 * p.k + 64)
  let z := dk.extract (768 * p.k + 64) (768 * p.k + 96)
  let m' := KPke.decrypt p dkPke c
  let (K', r') := hashG (m' ++ h)
  let Kbar := hashJ (z ++ c)
  let c' ← KPke.encrypt p ekPke m' r'
  return if c ≠ c' then Kbar else K'

/-! The parts of algorithm 18 that the decapsulation theorems name. -/

/-- `K'` and `r'`, derived from the decrypted message and the stored hash. -/
def derive (p : Params) (dk c : ByteArray) : ByteArray × ByteArray :=
  hashG (KPke.decrypt p (dk.extract 0 (384 * p.k)) c ++ dk.extract (768 * p.k + 32) (768 * p.k + 64))

/-- The ciphertext `c'` that decapsulation recomputes. -/
def reencrypt (p : Params) (dk c : ByteArray) : Except Fault ByteArray :=
  KPke.encrypt p (dk.extract (384 * p.k) (768 * p.k + 32)) (KPke.decrypt p (dk.extract 0 (384 * p.k)) c)
    (derive p dk c).2

/-- The key `K'` for a ciphertext that the re-encryption reproduces. -/
def acceptKey (p : Params) (dk c : ByteArray) : ByteArray := (derive p dk c).1

/-- The key `J(z ‖ c)` for every other ciphertext. -/
def rejectKey (p : Params) (dk c : ByteArray) : ByteArray :=
  hashJ (dk.extract (768 * p.k + 64) (768 * p.k + 96) ++ c)

/-- Section 7.2: the length, then the modulus check, which names the first coefficient that `ByteDecode12`
would reduce. -/
def checkEk (p : Params) (ek : ByteArray) : Except Rejection Unit := do
  unless ek.size = p.ekLen do throw (.publicKeyLength ek.size p.ekLen)
  let field (i : Nat) : Nat :=
    let byte (j : Nat) : Nat := (ek.get! (i / 2 * 3 + j)).toNat
    if i % 2 = 0 then byte 0 + 256 * (byte 1 % 16) else byte 1 / 16 + 16 * byte 2
  if let some i := (List.range (256 * p.k)).find? (3329 ≤ field ·) then throw (.encapsKeyModulus i)

/-- Section 7.3: the length, then the hash check. -/
def checkDk (p : Params) (dk : ByteArray) : Except Rejection Unit := do
  unless dk.size = p.dkLen do throw (.secretKeyLength dk.size p.dkLen)
  let ek := dk.extract (384 * p.k) (768 * p.k + 32)
  unless Hash.Sha3.sha3_256 ek = dk.extract (768 * p.k + 32) (768 * p.k + 64) do throw .decapsKeyHash

/-- Section 7.3: the length of a ciphertext. -/
def checkCt (p : Params) (c : ByteArray) : Except Rejection Unit := do
  unless c.size = p.ctLen do throw (.ciphertextLength c.size p.ctLen)

/-! Round trip, implicit rejection, sizes and input checks for the three parameter sets. -/

private def seed (byte : UInt8) : ByteArray := ⟨Array.replicate 32 byte⟩

private def flip (b : ByteArray) (i : Nat) : ByteArray := b.set! i (b.get! i ^^^ 1)

private def rejects (r : Except Rejection Unit) (want : Rejection) : Bool :=
  match r with
  | .error got => got = want
  | .ok _ => false

private def selfCheck (p : Params) : Except Fault Bool := do
  let z := seed 2
  let (ek, dk) ← keyGenInternal p (seed 1) z
  let (K, c) ← encapsInternal p ek (seed 3)
  let accepted ← decapsInternal p dk c
  let last := flip c (c.size - 1)
  let rejected ← decapsInternal p dk (flip c 0)
  let rejectedLast ← decapsInternal p dk last
  -- Coefficient 5 is the high half of bytes 6 to 8; 3329 is 0xd01.
  let unreduced := (ek.set! 7 (ek.get! 7 % 16 + 0x10)).set! 8 0xd0
  return accepted = K && rejected = hashJ (z ++ flip c 0) && rejectedLast = hashJ (z ++ last)
    && ek.size = p.ekLen && dk.size = p.dkLen && c.size = p.ctLen && K.size = 32
    && (checkEk p ek).toBool && (checkDk p dk).toBool && (checkCt p c).toBool
    && rejects (checkEk p unreduced) (.encapsKeyModulus 5)
    && rejects (checkEk p (ek.extract 0 (p.ekLen - 1))) (.publicKeyLength (p.ekLen - 1) p.ekLen)
    && rejects (checkDk p (flip dk (768 * p.k + 32))) .decapsKeyHash
    && rejects (checkDk p (flip dk (384 * p.k))) .decapsKeyHash
    && rejects (checkDk p (dk.push 0)) (.secretKeyLength (p.dkLen + 1) p.dkLen)
    && rejects (checkCt p .empty) (.ciphertextLength 0 p.ctLen)

#guard [Params.mlKem512, .mlKem768, .mlKem1024].all fun p => (selfCheck p).toOption = some true

end Sanguine.MlKem
