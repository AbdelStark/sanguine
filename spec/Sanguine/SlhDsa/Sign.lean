import Sanguine.SlhDsa.Fors
import Sanguine.SlhDsa.Hypertree

/-! Keys and signatures: FIPS 205, sections 9 and 10. -/

namespace Sanguine.SlhDsa

/-- Algorithm 18: the secret key and the public key. -/
def keygenInternal (p : Params) (skSeed skPrf pkSeed : ByteArray) : ByteArray × ByteArray :=
  let pk := pkSeed ++ xmssNode p skSeed 0 p.hp pkSeed { layer := p.d - 1 }
  (skSeed ++ skPrf ++ pk, pk)

/-- The part for FORS, the tree and the leaf in a digest: lines 6 to 10 of algorithm 19. -/
def splitDigest (p : Params) (digest : ByteArray) : ByteArray × Nat × Nat :=
  let first := ceilDiv (p.k * p.a) 8
  let second := first + ceilDiv (p.h - p.hp) 8
  let third := second + ceilDiv p.hp 8
  (digest.extract 0 first, toInt (digest.extract first second) % 2 ^ (p.h - p.hp),
    toInt (digest.extract second third) % 2 ^ p.hp)

/-- The address of the FORS key: lines 11 to 13 of algorithm 19. -/
def forsAddress (idxTree idxLeaf : Nat) : Address := ({ tree := idxTree } : Address).withKeyPair .forsTree idxLeaf

/-- Algorithm 19. Without `addrnd` the signature is deterministic. -/
def signInternal (p : Params) (M sk : ByteArray) (addrnd : Option ByteArray) : ByteArray :=
  let (skSeed, skPrf, pkSeed, pkRoot) := (chunk p sk 0, chunk p sk 1, chunk p sk 2, chunk p sk 3)
  let R := prfMsg p skPrf (addrnd.getD pkSeed) M
  let (md, idxTree, idxLeaf) := splitDigest p (hMsg p R pkSeed pkRoot M)
  let adrs := forsAddress idxTree idxLeaf
  let fors := forsSign p md skSeed pkSeed adrs
  R ++ fors ++ htSign p (forsPkFromSig p fors md pkSeed adrs) skSeed pkSeed idxTree idxLeaf

/-- Algorithm 20. A public key of another length is refused too. -/
def verifyInternal (p : Params) (M sig pk : ByteArray) : Bool :=
  if sig.size ≠ p.sigLen || pk.size ≠ p.pkLen then false else
  let (R, pkSeed, pkRoot) := (sig.extract 0 p.n, chunk p pk 0, chunk p pk 1)
  let split := p.n + p.forsLen
  let (md, idxTree, idxLeaf) := splitDigest p (hMsg p R pkSeed pkRoot M)
  let forsPk := forsPkFromSig p (sig.extract p.n split) md pkSeed (forsAddress idxTree idxLeaf)
  htVerify p forsPk (sig.extract split p.sigLen) pkSeed idxTree idxLeaf pkRoot

/-- `M'`: line 8 of algorithm 22 and line 4 of algorithm 24. -/
def formatMessage (ctx M : ByteArray) : ByteArray := toByte 0 1 ++ toByte ctx.size 1 ++ ctx ++ M

/-- Algorithm 22 after `checkContext`. -/
def signPure (p : Params) (M ctx sk : ByteArray) (addrnd : Option ByteArray) : ByteArray :=
  signInternal p (formatMessage ctx M) sk addrnd

/-- Algorithm 24 after `checkContext`. -/
def verifyPure (p : Params) (M sig ctx pk : ByteArray) : Bool := verifyInternal p (formatMessage ctx M) sig pk

def checkPk (p : Params) (pk : ByteArray) : Except Rejection Unit := do
  unless pk.size = p.pkLen do throw (.publicKeyLength pk.size p.pkLen)

def checkSk (p : Params) (sk : ByteArray) : Except Rejection Unit := do
  unless sk.size = p.skLen do throw (.secretKeyLength sk.size p.skLen)

def checkSig (p : Params) (sig : ByteArray) : Except Rejection Unit := do
  unless sig.size = p.sigLen do throw (.signatureLength sig.size p.sigLen p.sigLen)

def checkContext (ctx : ByteArray) : Except Rejection Unit := do
  if ctx.size > 255 then throw (.contextLength ctx.size)

/-! Sizes, round trip and refusals for records that are small enough for a check at build time: SHAKE, SHA-512 next
to SHA-256, and digits of 6 bits. The official vectors cover the approved sets. -/

private def bytes (count : Nat) (byte : UInt8) : ByteArray := ⟨.replicate count byte⟩

private def flip (b : ByteArray) (i : Nat) : ByteArray := b.set! i (b.get! i ^^^ 1)

private def selfCheck (p : Params) : Bool :=
  let (sk, pk) := keygenInternal p (bytes p.n 1) (bytes p.n 2) (bytes p.n 3)
  let (M, ctx) := (bytes 5 4, bytes 3 5)
  let sig := signPure p M ctx sk (some (bytes p.n 6))
  let valid (M sig ctx pk : ByteArray) : Bool := verifyPure p M sig ctx pk
  pk.size = p.pkLen && sk.size = p.skLen && sig.size = p.sigLen
    && valid M sig ctx pk && !valid (flip M 0) sig ctx pk && !valid M sig .empty pk && !valid M sig ctx (flip pk 0)
    && [0, p.n, p.n + p.forsLen, p.sigLen - 1].all (fun i => !valid M (flip sig i) ctx pk)
    && !valid M (sig.extract 0 (p.sigLen - 1)) ctx pk && !valid M (sig.push 0) ctx pk && !valid M sig ctx (pk.push 0)
    && (checkPk p pk).toBool && (checkSk p sk).toBool && (checkSig p sig).toBool
    && !(checkPk p sk).toBool && !(checkSk p pk).toBool && !(checkSig p (sig.push 0)).toBool

#guard selfCheck (.ofSizes .shake 16 2 2 3 3 4)
#guard selfCheck (.ofSizes .sha2 24 2 2 3 3 4)
#guard selfCheck (.ofSizes .sha2 16 2 2 3 3 6)
#guard (checkContext (bytes 255 0)).toBool && !(checkContext (bytes 256 0)).toBool

end Sanguine.SlhDsa
