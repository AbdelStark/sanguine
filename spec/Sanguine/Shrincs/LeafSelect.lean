import Sanguine.Shrincs.Params

/-! The map from counters to leaves: `shrincs_sf_leaf_select` of BIP-363. -/

namespace Sanguine.Shrincs

/-- The shape and depth of the stateful tree of a key. -/
inductive Structure where
  | unbalanced (depth : Nat)
  | balanced (depth : Nat)
  deriving Repr, DecidableEq

/-- The shape byte and the depth byte. -/
def Structure.shape : Structure → Nat
  | .unbalanced _ => 0
  | .balanced _ => 1

def Structure.depth : Structure → Nat
  | .unbalanced depth | .balanced depth => depth

def Structure.Valid (p : LeafParams) : Structure → Prop
  | .unbalanced depth => 1 ≤ depth ∧ depth ≤ p.treeHeight
  | .balanced depth => 1 ≤ depth ∧ depth ≤ p.balancedMaxDepth

instance (p : LeafParams) (s : Structure) : Decidable (s.Valid p) := by
  cases s <;> exact inferInstanceAs (Decidable (_ ∧ _))

/-- The number of leaves. -/
def capacity : Structure → Nat
  | .unbalanced depth => depth + 1
  | .balanced depth => 2 ^ depth

structure Leaf where
  index : Nat
  height : Nat
  deriving Repr, DecidableEq

/-- The leaf for counter `c`. A counter past the last leaf selects none, and so does an invalid structure.
In the unbalanced shape the first counters select the shallowest leaves. -/
def leafSelect (p : LeafParams) (s : Structure) (c : Nat) : Option Leaf :=
  if s.Valid p then
    match s with
    | .unbalanced depth =>
      if c < depth then some ⟨1, p.treeHeight - 1 - c⟩
      else if c = depth then some ⟨0, p.treeHeight - depth⟩
      else none
    | .balanced depth => if c < 2 ^ depth then some ⟨c, p.treeHeight - depth⟩ else none
  else none

#guard [0, 1, 2, 3].map (leafSelect baselineLeaf (.unbalanced 2)) =
  [some ⟨1, 254⟩, some ⟨1, 253⟩, some ⟨0, 253⟩, none]
#guard [0, 3, 4].map (leafSelect baselineLeaf (.balanced 2)) = [some ⟨0, 253⟩, some ⟨3, 253⟩, none]
#guard [.unbalanced 0, .unbalanced 256, .balanced 0, .balanced 33].all fun s =>
  leafSelect baselineLeaf s 0 = none

end Sanguine.Shrincs
