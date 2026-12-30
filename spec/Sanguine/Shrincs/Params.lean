/-! The parameters of the SHRINCS stateful component that leaf selection reads. -/

namespace Sanguine.Shrincs

structure LeafParams where
  /-- `FXMSS_HEIGHT` of BIP-363. -/
  treeHeight : Nat
  /-- `BXMSS_MAX_DEPTH` of BIP-363. -/
  balancedMaxDepth : Nat
  deriving Repr, DecidableEq

/-- The values of BIP-363. -/
def baselineLeaf : LeafParams := { treeHeight := 255, balancedMaxDepth := 32 }

end Sanguine.Shrincs
