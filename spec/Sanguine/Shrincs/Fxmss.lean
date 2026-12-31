import Sanguine.Shrincs.WotsC

/-! The stateful tree: BIP-363, section "FXMSS". -/

namespace Sanguine.Shrincs
open SlhDsa (concat)

/-- Leaves are the nodes of the last level and, in the unbalanced shape, every right child. -/
def Structure.isLeaf (p : LeafParams) (s : Structure) (node : Leaf) : Bool :=
  s.depth ≤ p.treeHeight - node.height || (s matches .unbalanced _ && node.index = 1)

/-- The node at `index` and `height`. -/
def fxmssNode (p : Params) (skSeed : ByteArray) (index height : Nat) (pkSeed : ByteArray) (s : Structure) : ByteArray :=
  match height with
  | 0 => wotscPkGen p skSeed pkSeed ⟨index, 0⟩ s
  | below + 1 =>
    let node : Leaf := ⟨index, below + 1⟩
    if s.isLeaf p.toLeafParams node then wotscPkGen p skSeed pkSeed node s
    else
      let left := fxmssNode p skSeed (2 * index) below pkSeed s
      let right := fxmssNode p skSeed (2 * index + 1) below pkSeed s
      h pkSeed { node, type := .fxmssTree } (left ++ right)

/-- The one-time signature of a leaf and its authentication path. -/
def fxmssSign (p : Params) (digest skSeed : ByteArray) (leaf : Leaf) (pkSeed : ByteArray) (s : Structure) :
    Except Fault ByteArray := do
  let sig ← wotscSign p digest skSeed pkSeed leaf s
  return sig ++ concat (p.treeHeight - leaf.height) fun level =>
    fxmssNode p skSeed (leaf.index / 2 ^ level ^^^ 1) (leaf.height + level) pkSeed s

/-- The root that follows from a signature, or none if its counter is not valid. -/
def fxmssPkFromSig (p : Params) (leaf : Leaf) (sig digest pkSeed : ByteArray) : Option ByteArray := do
  let split := 2 + p.chainsLen
  let node ← wotscPkFromSig p (sig.extract 0 split) digest pkSeed leaf
  return (p.treeHeight - leaf.height).fold (init := node) fun level _ node =>
    let sibling := sig.extract (split + level * hashLen) (split + (level + 1) * hashLen)
    let pair := if leaf.index / 2 ^ level % 2 = 0 then node ++ sibling else sibling ++ node
    h pkSeed { node := ⟨leaf.index / 2 ^ (level + 1), leaf.height + level + 1⟩, type := .fxmssTree } pair

end Sanguine.Shrincs
