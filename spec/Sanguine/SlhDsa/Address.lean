import Sanguine.Basic

/-! Addresses: FIPS 205, sections 4.2, 4.3 and 11.2. -/

namespace Sanguine.SlhDsa

/-- The types of section 4.2, in the order of their numbers. -/
inductive AddressType where
  | wotsHash
  | wotsPk
  | tree
  | forsTree
  | forsRoots
  | wotsPrf
  | forsPrf
  deriving Repr, DecidableEq

/-- `ADRS`. The last three words mean something else for each type: `word1` is the key pair, `word2` the chain or
the height in a tree, and `word3` the hash or the index in a tree. -/
structure Address where
  layer : Nat := 0
  tree : Nat := 0
  type : AddressType := .wotsHash
  word1 : Nat := 0
  word2 : Nat := 0
  word3 : Nat := 0
  deriving Repr, DecidableEq

namespace Address

/-- `setTypeAndClear` -/
def withType (adrs : Address) (type : AddressType) : Address := { adrs with type, word1 := 0, word2 := 0, word3 := 0 }

/-- `setTypeAndClear` and then `setKeyPairAddress`. -/
def withKeyPair (adrs : Address) (type : AddressType) (i : Nat) : Address := { adrs.withType type with word1 := i }

def withChain (adrs : Address) (i : Nat) : Address := { adrs with word2 := i }
def withHash (adrs : Address) (i : Nat) : Address := { adrs with word3 := i }

/-- `setTreeHeight` and `setTreeIndex`. -/
def withNode (adrs : Address) (height index : Nat) : Address := { adrs with word2 := height, word3 := index }

private def words (adrs : Address) : ByteArray :=
  toBytesBE adrs.word1 4 ++ toBytesBE adrs.word2 4 ++ toBytesBE adrs.word3 4

/-- The 32 bytes of section 4.2. -/
def full (adrs : Address) : ByteArray :=
  toBytesBE adrs.layer 4 ++ toBytesBE adrs.tree 12 ++ toBytesBE adrs.type.ctorIdx 4 ++ adrs.words

/-- The 22 bytes of section 11.2, for the sets with SHA-2. -/
def compressed (adrs : Address) : ByteArray :=
  toBytesBE adrs.layer 1 ++ toBytesBE adrs.tree 8 ++ toBytesBE adrs.type.ctorIdx 1 ++ adrs.words

/-! The compressed form is `ADRS[3] ‖ ADRS[8:16] ‖ ADRS[19] ‖ ADRS[20:32]`. -/

private def sample : Address :=
  { layer := 7, tree := 0x0102030405060708, type := .forsPrf,
    word1 := 0x11121314, word2 := 0x21222324, word3 := 0x31323334 }

#guard sample.full = toBytesBE 0x0000000700000000010203040506070800000006111213142122232431323334 32
#guard sample.compressed = sample.full.extract 3 4 ++ sample.full.extract 8 16 ++ sample.full.extract 19 20
  ++ sample.full.extract 20 32
#guard sample.withKeyPair .tree 5 = { sample with type := .tree, word1 := 5, word2 := 0, word3 := 0 }

end Address

end Sanguine.SlhDsa
