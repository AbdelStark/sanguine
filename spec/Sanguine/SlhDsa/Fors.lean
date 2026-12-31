import Sanguine.SlhDsa.Xmss

/-! The few-time signatures FORS: FIPS 205, section 8. An address has the type `forsTree` and names a key pair. -/

namespace Sanguine.SlhDsa

/-- Algorithm 14 -/
def forsSkGen (p : Params) (skSeed pkSeed : ByteArray) (adrs : Address) (idx : Nat) : ByteArray :=
  prf p pkSeed skSeed ((adrs.withKeyPair .forsPrf adrs.word1).withNode 0 idx)

/-- Algorithm 15: the node `i` at height `z`. The index counts across all `k` trees. -/
def forsNode (p : Params) (skSeed : ByteArray) (i z : Nat) (pkSeed : ByteArray) (adrs : Address) : ByteArray :=
  match z with
  | 0 => f p pkSeed (adrs.withNode 0 i) (forsSkGen p skSeed pkSeed adrs i)
  | z + 1 =>
    let left := forsNode p skSeed (2 * i) z pkSeed adrs
    let right := forsNode p skSeed (2 * i + 1) z pkSeed adrs
    h p pkSeed (adrs.withNode (z + 1) i) (left ++ right)

/-- Algorithm 16 -/
def forsSign (p : Params) (md skSeed pkSeed : ByteArray) (adrs : Address) : ByteArray :=
  let indices := base2b md p.a p.k
  concat p.k fun i =>
    let auth := concat p.a fun j => forsNode p skSeed (i * 2 ^ (p.a - j) + (indices[i]! / 2 ^ j ^^^ 1)) j pkSeed adrs
    forsSkGen p skSeed pkSeed adrs (i * 2 ^ p.a + indices[i]!) ++ auth

/-- Algorithm 17 -/
def forsPkFromSig (p : Params) (sig md pkSeed : ByteArray) (adrs : Address) : ByteArray :=
  let indices := base2b md p.a p.k
  let size := (p.a + 1) * p.n
  let roots := concat p.k fun i =>
    let part := sig.extract (i * size) ((i + 1) * size)
    let idx := i * 2 ^ p.a + indices[i]!
    let leaf := f p pkSeed (adrs.withNode 0 idx) (part.extract 0 p.n)
    rootFromPath p idx p.a leaf (part.extract p.n size) pkSeed adrs
  tl p pkSeed (adrs.withKeyPair .forsRoots adrs.word1) roots

end Sanguine.SlhDsa
