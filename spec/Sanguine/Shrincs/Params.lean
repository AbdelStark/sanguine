import Sanguine.SlhDsa.Params

/-! The parameters of SHRINCS: BIP-363, section "Parameters". -/

namespace Sanguine.Shrincs

/-- The parameters that leaf selection reads. -/
structure LeafParams where
  /-- `FXMSS_HEIGHT` of BIP-363. -/
  treeHeight : Nat
  /-- `BXMSS_MAX_DEPTH` of BIP-363. -/
  balancedMaxDepth : Nat
  deriving Repr, DecidableEq

/-- The values of BIP-363. -/
def baselineLeaf : LeafParams := { treeHeight := 255, balancedMaxDepth := 32 }

structure Params extends LeafParams where
  /-- The record of the stateless component, for the model of FIPS 205. -/
  stateless : SlhDsa.Params
  /-- `WOTS_C_CHAIN_BITS` -/
  chainBits : Nat
  /-- `WOTS_C_CHAIN_COUNT` -/
  chainCount : Nat
  /-- `WOTS_C_CONSTANT_SUM` -/
  constantSum : Nat
  /-- `FXMSS_INDEX_BITS` -/
  indexBits : Nat
  /-- The number of counters that the grinding tries. -/
  grindRange : Nat
  deriving Repr, DecidableEq

/-- The values of BIP-363. -/
def baseline : Params :=
  { baselineLeaf with
    stateless := .shrincsStateless, chainBits := 4, chainCount := 32, constantSum := 240, indexBits := 32
    grindRange := 2 ^ 16 }

/-- `ShrincsPlusRef` of RFC-0014: the baseline with the stateless record of the challenge contract. It is experimental, and
no security category is claimed for it. -/
def plusRef : Params := { baseline with stateless := .contractReference }

/-- Bytes of a hash, of the seed of a key pair, and of the two keys. -/
def hashLen : Nat := 16
def seedLen : Nat := 3 * hashLen
def pkLen : Nat := 3 * hashLen
def skLen : Nat := 5 * hashLen + 2

namespace Params

/-- `WOTS_C_CHAINS_SIZE` -/
def chainsLen (p : Params) : Nat := p.chainCount * hashLen

/-- Bytes of the leaf index in the signature of a leaf at `depth`. -/
def indexLen (p : Params) (depth : Nat) : Nat := SlhDsa.ceilDiv (min depth p.indexBits) 8

/-- Bytes of a stateless signature: `SHRINCS_SL_SIGNATURE_SIZE`. -/
def statelessLen (p : Params) : Nat := 1 + p.stateless.sigLen

/-- Bytes of the stateful signature of a leaf at `depth`. -/
def statefulLen (p : Params) (depth : Nat) : Nat :=
  1 + hashLen + p.indexLen depth + 2 + p.chainsLen + depth * hashLen

/-- The length that the first byte of a signature asks for. -/
def signatureLen (p : Params) (indicator : Nat) : Option Nat :=
  if indicator = p.treeHeight then some p.statelessLen
  else if indicator < p.treeHeight then some (p.statefulLen (p.treeHeight - indicator))
  else none

end Params

/-! The constant sum against its formula, and the sizes of the section "Derived Constants". -/

#guard baseline.constantSum = SlhDsa.ceilDiv ((baseline.chainCount - 1) * (2 ^ baseline.chainBits - 1)
  + 2 ^ baseline.chainBits - 2 ^ (baseline.chainBits * baseline.chainCount - 128)) 2
#guard (baseline.chainsLen, baseline.stateless.xmssLen, baseline.stateless.forsLen) = (512, 704, 2240)
#guard [254, 247, 246, 239, 238, 231, 230, 0, 255, 256].map baseline.signatureLen =
  [some 548, some 660, some 677, some 789, some 806, some 918, some 935, some 4615, some 5777, none]
#guard [254, 0, 255, 256].map plusRef.signatureLen = [some 548, some 4615, some 5025, none]

end Sanguine.Shrincs
