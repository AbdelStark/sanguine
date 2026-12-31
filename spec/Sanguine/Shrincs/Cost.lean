import Sanguine.Shrincs.Sign

/-! The number of SHA-256 compressions of a verification and of a key generation: the cost convention CM-1 to CM-4 of
RFC-0014. The functions follow the steps of `verify` and of `keygen`, and add up the cost of each hash call from the
lengths and digits that these compute. They hold for records with `n = 16` and SHA-256, as both SHRINCS records are.

The counts describe an implementation that keeps the state after the block with `pk_seed` (CM-1). The model itself hashes
the whole input each time. -/

namespace Sanguine.Shrincs.Cost
open SlhDsa (ceilDiv)

/-! The challenge contract `shrincspl.us`, commit 717265a6f14290c18a60cbd96e591e47cb477032: at most `ceilingNumerator`
compressions for each `ceilingDenominator` bytes of a signature, and the compressions of its key generation. -/

def ceilingNumerator : Nat := 4121
def ceilingDenominator : Nat := 5024
def budgetKeygen : Nat := 395263

/-- CM-3: a call of SHA-256 over `L` bytes. CM-2 has the same formula, where `L` counts the bytes after the first block. -/
def sha256 (L : Nat) : Nat := ceilDiv (L + 9) 64

/-- `F`, `H` and `T` over `count` values, and `PRF`, whose input is one value: an address of 22 bytes and the values. -/
def tweak (count : Nat) : Nat := sha256 (22 + 16 * count)

/-- `H_grind`: 10 bytes of the address, the digest, 8 zero bytes and the counter. -/
def grind : Nat := sha256 (10 + 32 + 8 + 2)

/-! The padding takes at least 9 bytes. -/
#guard [0, 55, 56, 119, 120].map sha256 = [1, 1, 2, 2, 3]
#guard [tweak 1, tweak 2, tweak 9, tweak 10, tweak 24, tweak 32, tweak 35, grind] = [1, 1, 3, 3, 7, 9, 10, 1]

/-! ## Key generation -/

/-- A one-time key: for each chain the secret value and every step, then `T` over the ends. -/
def oneTimeKey (chains steps : Nat) : Nat := chains * (tweak 1 + steps * tweak 1) + tweak chains

/-- A tree with `leaves` one-time keys has one node less than leaves above them. -/
def tree (leaves key : Nat) : Nat := leaves * key + (leaves - 1) * tweak 2

/-- The root of the top tree. -/
def statelessKeygen (p : SlhDsa.Params) : Nat := tree (2 ^ p.hp) (oneTimeKey p.len (2 ^ p.lgW - 1))

def keygen (p : Params) (s : Structure) : Nat :=
  statelessKeygen p.stateless + tree (capacity s) (oneTimeKey p.chainCount (2 ^ p.chainBits - 1))

/-! `spec.cost.bip_keygen`: the totals in the section "Performance" of BIP-363. -/
#guard [.unbalanced 31, .unbalanced 255, .balanced 5, .balanced 8, .balanced 10, .balanced 12, .balanced 16, .balanced 20].map
    (keygen baseline) =
  [309054, 425982, 309054, 425982, 826878, 2430462, 34502142, 547649022]

/-! `spec.cost.contract_keygen` -/
#guard statelessKeygen .contractReference = budgetKeygen

/-! ## Verification -/

/-- The chain steps of a WOTS+ signature whose message digits leave `s` steps: those, and the ones of the checksum. -/
def chainSteps (p : SlhDsa.Params) (s : Nat) : Nat :=
  let w := 2 ^ p.lgW
  s + p.len2 * (w - 1) - (List.range p.len2).foldl (fun total i => total + s / w ^ i % w) 0

/-- The chain steps of the signature of `M`, from its digits. -/
def wotsSteps (p : SlhDsa.Params) (M : ByteArray) : Nat :=
  (SlhDsa.wotsDigits p M).foldl (fun total digit => total + (2 ^ p.lgW - 1 - digit)) 0

/-- What does not depend on a digit: the digest of a message `M'` of `B` bytes with one block of MGF1 for each 32 bytes,
the FORS part, and for each layer `T` and the path. -/
def statelessFixed (p : SlhDsa.Params) (B : Nat) : Nat :=
  sha256 (48 + B) + ceilDiv p.m 32 * sha256 (64 + 4)
    + p.k * (tweak 1 + p.a * tweak 2) + tweak p.k
    + p.d * (tweak p.len + p.hp * tweak 2)

/-- A verification for the messages that the layers sign. -/
def stateless (p : SlhDsa.Params) (B : Nat) (layers : List ByteArray) : Nat :=
  statelessFixed p B + (layers.map (wotsSteps p · * tweak 1)).sum

/-- The digest of a stateful signature. The outer call has `R`, `pk_seed`, the inner digest and the position. -/
def statefulDigest (B : Nat) : Nat := sha256 (16 + 16 + 16 + 9 + B) + sha256 (16 + 16 + 32 + 9)

/-- After a valid counter, whose digits have the constant sum. -/
def stateful (p : Params) (B depth : Nat) : Nat :=
  statefulDigest B + grind + (p.chainCount * (2 ^ p.chainBits - 1) - p.constantSum) * tweak 1 + tweak p.chainCount
    + depth * tweak 2

/-- The messages that the layers of a signature sign: the FORS key, then the root of each layer but the last. -/
def layerMessages (p : SlhDsa.Params) (M sig pk : ByteArray) : List ByteArray :=
  let (R, pkSeed, pkRoot) := (sig.extract 0 p.n, SlhDsa.chunk p pk 0, SlhDsa.chunk p pk 1)
  let (md, idxTree, idxLeaf) := SlhDsa.splitDigest p (SlhDsa.hMsg p R pkSeed pkRoot M)
  let first := SlhDsa.forsPkFromSig p (sig.extract p.n (p.n + p.forsLen)) md pkSeed (SlhDsa.forsAddress idxTree idxLeaf)
  ((List.range (p.d - 1)).foldl (init := ([first], first)) fun (all, node) j =>
    let (adrs, leaf) := SlhDsa.layerPosition p idxTree idxLeaf j
    let start := p.n + p.forsLen + j * p.xmssLen
    let next := SlhDsa.xmssPkFromSig p leaf (sig.extract start (start + p.xmssLen)) node pkSeed adrs
    (all ++ [next], next)).1

/-- The compressions of `Shrincs.verify` for the same arguments, up to the step that decides (CM-4). -/
def verify (p : Params) (M sig ctx pk : ByteArray) : Nat :=
  let indicator := (sig.data.getD 0 0).toNat
  if ctx.size > 255 || pk.size ≠ pkLen || sig.isEmpty || p.signatureLen indicator ≠ some sig.size then 0 else
  let (pkSeed, slRoot, sfRoot) := (pk.extract 0 16, pk.extract 16 32, pk.extract 32 48)
  if indicator = p.treeHeight then
    let bound := SlhDsa.formatMessage ctx (sfRoot ++ M)
    stateless p.stateless bound.size (layerMessages p.stateless bound (sig.extract 1 sig.size) (pk.extract 0 32))
  else
    let depth := p.treeHeight - indicator
    let split := 17 + p.indexLen depth
    let index := SlhDsa.toInt (sig.extract 17 split)
    if depth < p.indexBits && index ≥ 2 ^ depth then 0 else
    let leaf : Leaf := ⟨index, indicator⟩
    let bound := SlhDsa.formatMessage ctx (slRoot ++ M)
    let digest := hMsgSf (sig.extract 1 17) pkSeed sfRoot leaf bound
    match wotscMapDigest p pkSeed digest leaf (SlhDsa.toInt (sig.extract split (split + 2))) with
    | none => statefulDigest bound.size + grind
    | some _ => stateful p bound.size depth

private def bytes (count : Nat) (byte : UInt8) : ByteArray := ⟨.replicate count byte⟩

/-- The bytes of `M'` for a message of 32 bytes and an empty context. -/
private def shortMessage : Nat := (SlhDsa.formatMessage .empty (bytes 48 0)).size

/-! The steps from the digits equal the formula, here for messages with many sums. -/
#guard [SlhDsa.Params.shrincsStateless, .contractReference].all fun p => (List.range 256).all fun i =>
  let M := Hash.Sha256.digest (bytes 1 i.toUInt8) |>.extract 0 16
  let digits := SlhDsa.base2b M p.lgW p.len1
  wotsSteps p M = chainSteps p (p.len1 * (2 ^ p.lgW - 1) - digits.sum)

/-! `spec.cost.verify_extremes`. All bits set leave the fewest steps and no bit set the most: no other sum of the digits
gives less or more. The last digit of the contract record is a multiple of 16, so its smallest sum is 15. -/
#guard [1, 255].map (stateful baseline shortMessage) = [255, 509] && [1, 255].map (stateful plusRef shortMessage) = [255, 509]
#guard [SlhDsa.Params.shrincsStateless, .contractReference].map (fun p => [0xff, 0].map fun byte =>
    stateless p shortMessage (.replicate p.d (bytes 16 byte))) =
  [[467, 2792], [865, 7480]]
#guard [(SlhDsa.Params.shrincsStateless, 0), (.contractReference, 15)].all fun (p, least) =>
  let most := p.len1 * (2 ^ p.lgW - 1)
  (List.range (most + 1)).all fun s =>
    s < least || (wotsSteps p (bytes 16 0xff) ≤ chainSteps p s && chainSteps p s ≤ wotsSteps p (bytes 16 0))

/-! `spec.cost.early_exit`: a counter that is not valid, and a length that does not fit. -/
#guard verify baseline (bytes 32 0) (bytes 1 254 ++ bytes 547 0) .empty (bytes 48 0) = 5
#guard verify baseline (bytes 32 0) (bytes 1 254 ++ bytes 548 0) .empty (bytes 48 0) = 0
#guard verify baseline (bytes 32 0) (bytes 1 254 ++ bytes 16 0 ++ bytes 531 2) .empty (bytes 48 0) = 0

/-! `spec.cost.contract_mean`. A list of weights is a polynomial, and its value at a large power of two holds each weight
in bits of its own. So a sum of independent variables is a product of integers, and every figure is exact. -/

/-- More bits than the logarithm of `64 ^ 110`, the largest weight. -/
private def width : Nat := 700

private def weights (outcomes : List Nat) : Nat := outcomes.foldl (fun total x => total + 1 <<< (width * x)) 0

private def weight (poly x : Nat) : Nat := poly >>> (width * x) % 2 ^ width

/-- For 21 uniform digits and one of `last`: the compressions of a verification times 100 and the share of those within
the ceiling times 1000, both rounded. -/
private def meanAndShare (last : List Nat) : Nat × Nat :=
  let p := SlhDsa.Params.contractReference
  let sums := weights (List.range 64) ^ 21 * weights (last.map (63 - ·))
  let layer := (List.range (22 * 63 + 1)).map fun s => (chainSteps p s, weight sums s)
  let (total, fixed) := (64 ^ 21 * last.length, statelessFixed p shortMessage)
  let mean := fixed * total + p.d * (layer.map fun (steps, count) => steps * count).sum
  let all := (layer.foldl (fun poly (steps, count) => poly + count <<< (width * steps)) 0) ^ p.d
  let within := ((List.range (ceilingNumerator - fixed + 1)).map (weight all)).sum
  ((200 * mean + total) / (2 * total), (2000 * within + total ^ p.d) / (2 * total ^ p.d))

#guard (meanAndShare (List.range 64)).1 = 412082
#guard meanAndShare [0, 16, 32, 48] = (415773, 402)

end Sanguine.Shrincs.Cost
