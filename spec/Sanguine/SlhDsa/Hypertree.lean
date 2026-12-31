import Sanguine.SlhDsa.Xmss

/-! The tree of XMSS trees: FIPS 205, section 7. -/

namespace Sanguine.SlhDsa

/-- The address of layer `j` and the leaf in it. A layer takes `h'` bits of the position: the leaf in layer 0 is
`idxLeaf`, and the tree of a layer is a leaf of the layer above. -/
def layerPosition (p : Params) (idxTree idxLeaf j : Nat) : Address × Nat :=
  let position := idxTree * 2 ^ p.hp + idxLeaf
  ({ layer := j, tree := position / 2 ^ ((j + 1) * p.hp) }, position / 2 ^ (j * p.hp) % 2 ^ p.hp)

/-- Algorithm 12 -/
def htSign (p : Params) (M skSeed pkSeed : ByteArray) (idxTree idxLeaf : Nat) : ByteArray :=
  (p.d.fold (init := (ByteArray.empty, M)) fun j _ (sig, root) =>
    let (adrs, leaf) := layerPosition p idxTree idxLeaf j
    let part := xmssSign p root skSeed leaf pkSeed adrs
    (sig ++ part, xmssPkFromSig p leaf part root pkSeed adrs)).1

/-- Algorithm 13 -/
def htVerify (p : Params) (M sig pkSeed : ByteArray) (idxTree idxLeaf : Nat) (pkRoot : ByteArray) : Bool :=
  let root := p.d.fold (init := M) fun j _ node =>
    let (adrs, leaf) := layerPosition p idxTree idxLeaf j
    xmssPkFromSig p leaf (sig.extract (j * p.xmssLen) ((j + 1) * p.xmssLen)) node pkSeed adrs
  root = pkRoot

end Sanguine.SlhDsa
