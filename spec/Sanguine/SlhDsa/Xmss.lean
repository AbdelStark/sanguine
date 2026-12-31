import Sanguine.SlhDsa.Wots

/-! Merkle trees of WOTS+ keys: FIPS 205, section 6. -/

namespace Sanguine.SlhDsa

/-- Algorithm 9: the node `i` at height `z`. -/
def xmssNode (p : Params) (skSeed : ByteArray) (i z : Nat) (pkSeed : ByteArray) (adrs : Address) : ByteArray :=
  match z with
  | 0 => wotsPkGen p skSeed pkSeed (adrs.withKeyPair .wotsHash i)
  | z + 1 =>
    let left := xmssNode p skSeed (2 * i) z pkSeed adrs
    let right := xmssNode p skSeed (2 * i + 1) z pkSeed adrs
    h p pkSeed ((adrs.withType .tree).withNode (z + 1) i) (left ++ right)

/-- The root that follows from the leaf `idx` and its authentication path: lines 6 to 18 of algorithm 11 and lines 8
to 18 of algorithm 17. -/
def rootFromPath (p : Params) (idx height : Nat) (leaf auth pkSeed : ByteArray) (adrs : Address) : ByteArray :=
  height.fold (init := leaf) fun k _ node =>
    let pair := if idx / 2 ^ k % 2 = 0 then node ++ chunk p auth k else chunk p auth k ++ node
    h p pkSeed (adrs.withNode (k + 1) (idx / 2 ^ (k + 1))) pair

/-- Algorithm 10 -/
def xmssSign (p : Params) (M skSeed : ByteArray) (idx : Nat) (pkSeed : ByteArray) (adrs : Address) : ByteArray :=
  let auth := concat p.hp fun j => xmssNode p skSeed (idx / 2 ^ j ^^^ 1) j pkSeed adrs
  wotsSign p M skSeed pkSeed (adrs.withKeyPair .wotsHash idx) ++ auth

/-- Algorithm 11 -/
def xmssPkFromSig (p : Params) (idx : Nat) (sig M pkSeed : ByteArray) (adrs : Address) : ByteArray :=
  let split := p.len * p.n
  let leaf := wotsPkFromSig p (sig.extract 0 split) M pkSeed (adrs.withKeyPair .wotsHash idx)
  rootFromPath p idx p.hp leaf (sig.extract split p.xmssLen) pkSeed (adrs.withType .tree)

end Sanguine.SlhDsa
