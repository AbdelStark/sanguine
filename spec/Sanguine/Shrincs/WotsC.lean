import Sanguine.Hash.Hmac
import Sanguine.Shrincs.LeafSelect
import Sanguine.SlhDsa.Wots

/-! Addresses, hash functions and one-time signatures of the stateful component: BIP-363, sections "ADRS",
"Hash and Pseudorandom Functions" and "WOTS+C". -/

namespace Sanguine.Shrincs
open SlhDsa (concat base2b toByte toInt)

/-- The types of the stateful addresses. -/
inductive AddressType where
  | wotscHash
  | wotscPk
  | fxmssTree
  | wotscPrf
  | wotscGrind
  deriving Repr, DecidableEq

def AddressType.number : AddressType → Nat
  | .wotscHash => 16
  | .wotscPk => 17
  | .fxmssTree => 18
  | .wotscPrf => 21
  | .wotscGrind => 22

/-- The stateful `ADRS`: a node, a type and the three words of the payload. -/
structure Address where
  node : Leaf
  type : AddressType
  word1 : Nat := 0
  word2 : Nat := 0
  word3 : Nat := 0

/-- One byte of height and eight bytes of index. The digest of a message uses it too. -/
def Leaf.bytes (node : Leaf) : ByteArray := toByte node.height 1 ++ toByte node.index 8

def Address.bytes (adrs : Address) : ByteArray :=
  adrs.node.bytes ++ toByte adrs.type.number 1 ++ toByte adrs.word1 4 ++ toByte adrs.word2 4 ++ toByte adrs.word3 4

/-- `SF_WOTS_C_HASH` -/
def Address.hash (node : Leaf) (chain step : Nat) : Address := { node, type := .wotscHash, word2 := chain, word3 := step }

/-- `SF_WOTS_C_PRF`: the shape and the depth of the tree are the first two bytes of the payload. -/
def Address.prf (node : Leaf) (s : Structure) (chain : Nat) : Address :=
  { node, type := .wotscPrf, word1 := s.shape <<< 24 + s.depth <<< 16, word2 := chain }

private def zeros (count : Nat) : ByteArray := ⟨.replicate count 0⟩

/-- SHA-256 over a block with `pk_seed`, an address and `M`, cut to 16 bytes. -/
def tweak (pkSeed adrs M : ByteArray) : ByteArray :=
  (Hash.Sha256.digest (pkSeed ++ zeros 48 ++ adrs ++ M)).extract 0 hashLen

def tSf (pkSeed : ByteArray) (adrs : Address) (M : ByteArray) : ByteArray := tweak pkSeed adrs.bytes M
def f (pkSeed : ByteArray) (adrs : Address) (M1 : ByteArray) : ByteArray := tweak pkSeed adrs.bytes M1
def h (pkSeed : ByteArray) (adrs : Address) (M2 : ByteArray) : ByteArray := tweak pkSeed adrs.bytes M2
def prf (pkSeed skSeed : ByteArray) (adrs : Address) : ByteArray := tweak pkSeed adrs.bytes skSeed

/-- Only the first 10 bytes of the address enter. -/
def hGrind (pkSeed : ByteArray) (adrs : Address) (digest : ByteArray) (counter : Nat) : ByteArray :=
  tweak pkSeed (adrs.bytes.extract 0 10) (digest ++ zeros 8 ++ toByte counter 2)

/-- The key is filled with `0xFF` to a block, apart from the stateless path. -/
def prfMsgSf (skPrf pkSeed : ByteArray) (leaf : Leaf) (M : ByteArray) : ByteArray :=
  (Hash.Hmac.sha256 (skPrf ++ ⟨.replicate 48 0xff⟩) (pkSeed ++ leaf.bytes ++ M)).extract 0 hashLen

def hMsgSf (R pkSeed sfRoot : ByteArray) (leaf : Leaf) (M : ByteArray) : ByteArray :=
  Hash.Sha256.digest (R ++ pkSeed ++ Hash.Sha256.digest (R ++ pkSeed ++ sfRoot ++ leaf.bytes ++ M) ++ leaf.bytes)

/-- The value at `stop` of a chain with `node` at `start`. -/
def wotscChain (node : ByteArray) (start stop : Nat) (pkSeed : ByteArray) (leaf : Leaf) (chain : Nat) : ByteArray :=
  (stop - start).fold (fun j _ node => f pkSeed (.hash leaf chain (start + j)) node) node

/-- The digits for a counter, or none if their sum is not the constant. -/
def wotscMapDigest (p : Params) (pkSeed digest : ByteArray) (leaf : Leaf) (counter : Nat) : Option (Array Nat) :=
  let digits := base2b (hGrind pkSeed { node := leaf, type := .wotscGrind } digest counter) p.chainBits p.chainCount
  if digits.sum = p.constantSum then some digits else none

/-- The smallest valid counter and its digits. -/
def wotscGrind (p : Params) (pkSeed digest : ByteArray) (leaf : Leaf) : Except Fault (Nat × Array Nat) :=
  match (List.range p.grindRange).findSome? fun c => (wotscMapDigest p pkSeed digest leaf c).map (c, ·) with
  | some found => .ok found
  | none => .error .grindExhausted

/-- The secret value of a chain. -/
def wotscSecret (skSeed pkSeed : ByteArray) (leaf : Leaf) (s : Structure) (chain : Nat) : ByteArray :=
  prf pkSeed skSeed (.prf leaf s chain)

def wotscPkGen (p : Params) (skSeed pkSeed : ByteArray) (leaf : Leaf) (s : Structure) : ByteArray :=
  tSf pkSeed { node := leaf, type := .wotscPk } <| concat p.chainCount fun i =>
    wotscChain (wotscSecret skSeed pkSeed leaf s i) 0 (2 ^ p.chainBits - 1) pkSeed leaf i

/-- The counter and one value of each chain. -/
def wotscSign (p : Params) (digest skSeed pkSeed : ByteArray) (leaf : Leaf) (s : Structure) : Except Fault ByteArray := do
  let (counter, digits) ← wotscGrind p pkSeed digest leaf
  return toByte counter 2 ++ concat p.chainCount fun i =>
    wotscChain (wotscSecret skSeed pkSeed leaf s i) 0 digits[i]! pkSeed leaf i

/-- None if the counter of the signature is not valid. -/
def wotscPkFromSig (p : Params) (sig digest pkSeed : ByteArray) (leaf : Leaf) : Option ByteArray := do
  let digits ← wotscMapDigest p pkSeed digest leaf (toInt (sig.extract 0 2))
  return tSf pkSeed { node := leaf, type := .wotscPk } <| concat p.chainCount fun i =>
    wotscChain (sig.extract (2 + i * hashLen) (2 + (i + 1) * hashLen)) digits[i]! (2 ^ p.chainBits - 1) pkSeed leaf i

/-! The 22 bytes of an address, and the grinding: the smallest valid counter, and a fault without one. -/

#guard (Address.prf ⟨0x01020304, 0xfe⟩ (.balanced 5) 7).bytes =
  toBytesBE 0xfe_0000000001020304_15_01050000_00000007_00000000 22
#guard (Address.hash ⟨1, 0⟩ 2 3).bytes = toBytesBE 0x00_0000000000000001_10_00000000_00000002_00000003 22

private def grindCheck (digest : ByteArray) : Bool :=
  let (pkSeed, leaf) := (zeros 16, (⟨1, 254⟩ : Leaf))
  let valid := (wotscMapDigest baseline pkSeed digest leaf ·)
  match wotscGrind baseline pkSeed digest leaf with
  | .ok (counter, digits) => 0 < counter && valid counter = some digits && digits.size = 32 && digits.sum = 240
      && (List.range counter).all (valid · = none)
      && (wotscGrind { baseline with grindRange := 1 } pkSeed digest leaf matches .error .grindExhausted)
      && (wotscGrind { baseline with grindRange := counter } pkSeed digest leaf matches .error .grindExhausted)
  | .error _ => false

#guard grindCheck (zeros 32)

end Sanguine.Shrincs
