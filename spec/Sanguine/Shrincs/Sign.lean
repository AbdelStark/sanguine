import Sanguine.Shrincs.Fxmss
import Sanguine.SlhDsa.Sign

/-! Keys and signatures: BIP-363, section "SHRINCS". The stateless path is the model of FIPS 205. -/

namespace Sanguine.Shrincs

def checkPk (pk : ByteArray) : Except Rejection Unit := do
  unless pk.size = pkLen do throw (.publicKeyLength pk.size pkLen)

/-- The length alone. A length that does not fit the first byte is a verdict of `verify`. -/
def checkSig (p : Params) (sig : ByteArray) : Except Rejection Unit := do
  let (min, max) := (p.statefulLen 1, p.statelessLen)
  unless min ≤ sig.size ∧ sig.size ≤ max do throw (.signatureLength sig.size min max)

def checkContext (ctx : ByteArray) : Except Rejection Unit := SlhDsa.checkContext ctx

/-- The structure of a shape byte and a depth byte. -/
def checkStructure (p : LeafParams) (shape depth : Nat) : Except Rejection Structure := do
  let s : Structure ← match shape with
    | 0 => pure (.unbalanced depth)
    | 1 => pure (.balanced depth)
    | _ => throw (.structureShape shape)
  unless s.Valid p do throw (.structureDepth shape depth)
  return s

/-- The structure in a secret key. The two roots are not computed again. -/
def checkSk (p : LeafParams) (sk : ByteArray) : Except Rejection Structure := do
  unless sk.size = skLen do throw (.secretKeyLength sk.size skLen)
  checkStructure p (sk.get! 64).toNat (sk.get! 65).toNat

/-- `shrincs_keygen` for a valid structure: the secret key and the public key. -/
def keygen (p : Params) (seed : ByteArray) (s : Structure) : ByteArray × ByteArray :=
  let (skSeed, skPrf, pkSeed) := (seed.extract 0 16, seed.extract 16 32, seed.extract 32 48)
  let (skStateless, pkStateless) := SlhDsa.keygenInternal p.stateless skSeed skPrf pkSeed
  let sfRoot := fxmssNode p skSeed 0 p.treeHeight pkSeed s
  (skStateless ++ SlhDsa.toByte s.shape 1 ++ SlhDsa.toByte s.depth 1 ++ sfRoot, pkStateless ++ sfRoot)

/-- `shrincs_pubkey_from_seckey` -/
def pubkeyFromSeckey (sk : ByteArray) : ByteArray := sk.extract 32 64 ++ sk.extract 66 82

/-- `shrincs_sign` for a context and a structure that are valid. Without a counter, and with one past the last leaf,
the signature is stateless. The stateful path does not read `optRand`. -/
def sign (p : Params) (M ctx sk : ByteArray) (s : Structure) (counter : Option Nat) (optRand : Option ByteArray) :
    Except Fault ByteArray := do
  let (skSeed, skPrf, pkSeed) := (sk.extract 0 16, sk.extract 16 32, sk.extract 32 48)
  let (slRoot, sfRoot) := (sk.extract 48 64, sk.extract 66 82)
  match counter.bind (leafSelect p.toLeafParams s) with
  | none => return SlhDsa.toByte p.treeHeight 1 ++ SlhDsa.signPure p.stateless (sfRoot ++ M) ctx (sk.extract 0 64) optRand
  | some leaf =>
    let bound := SlhDsa.formatMessage ctx (slRoot ++ M)
    let R := prfMsgSf skPrf pkSeed leaf bound
    let sig ← fxmssSign p (hMsgSf R pkSeed sfRoot leaf bound) skSeed leaf pkSeed s
    return SlhDsa.toByte leaf.height 1 ++ R
      ++ SlhDsa.toByte leaf.index (p.indexLen (p.treeHeight - leaf.height)) ++ sig

/-- `shrincs_verify` -/
def verify (p : Params) (M sig ctx pk : ByteArray) : Bool :=
  let indicator := (sig.data.getD 0 0).toNat
  if ctx.size > 255 || pk.size ≠ pkLen || sig.isEmpty || p.signatureLen indicator ≠ some sig.size then false else
  let (pkSeed, slRoot, sfRoot) := (pk.extract 0 16, pk.extract 16 32, pk.extract 32 48)
  if indicator = p.treeHeight then
    SlhDsa.verifyPure p.stateless (sfRoot ++ M) (sig.extract 1 sig.size) ctx (pk.extract 0 32)
  else
    let depth := p.treeHeight - indicator
    let split := 17 + p.indexLen depth
    let (R, index) := (sig.extract 1 17, SlhDsa.toInt (sig.extract 17 split))
    if depth < p.indexBits && index ≥ 2 ^ depth then false else
    let leaf : Leaf := ⟨index, indicator⟩
    let digest := hMsgSf R pkSeed sfRoot leaf (SlhDsa.formatMessage ctx (slRoot ++ M))
    fxmssPkFromSig p leaf (sig.extract split sig.size) digest pkSeed = some sfRoot

/-! Both paths, the sizes and the refusals for a small stateless record. The vectors of `vectors/shrincs` cover the
baseline. -/

private def small : Params := { baseline with stateless := .ofSizes .sha2 16 2 2 3 3 4 }

private def bytes (count : Nat) (byte : UInt8) : ByteArray := ⟨.replicate count byte⟩

private def flip (b : ByteArray) (i : Nat) : ByteArray := b.set! i (b.get! i ^^^ 1)

/-- The signature for `counter` has `size` bytes, verifies, and does not verify after a change. -/
private def signCheck (s : Structure) (counter : Option Nat) (size : Nat) : Bool :=
  let (sk, pk) := keygen small (bytes 48 7) s
  let (M, ctx) := (bytes 5 4, bytes 3 5)
  match sign small M ctx sk s counter none with
  | .error _ => false
  | .ok sig => sk.size = skLen && pubkeyFromSeckey sk = pk && sig.size = size && (checkPk pk).toBool
      && checkSk small.toLeafParams sk matches .ok _ && verify small M sig ctx pk && !verify small (flip M 0) sig ctx pk
      && !verify small M sig .empty pk && [0, 1, 17, 18, size - 1].all (fun i => !verify small M (flip sig i) ctx pk)
      && [0, 16, 32].all (fun i => !verify small M sig ctx (flip pk i)) && !verify small M (sig.push 0) ctx pk
      && !verify small M sig ctx (pk.push 0)

#guard signCheck (.unbalanced 2) (some 0) 548
#guard signCheck (.unbalanced 2) (some 2) 564
#guard signCheck (.balanced 2) (some 3) 564
#guard signCheck (.balanced 1) (some 2) small.statelessLen
#guard signCheck (.balanced 1) none small.statelessLen
#guard !verify small .empty .empty .empty (bytes 48 0)

/-- A context of 256 bytes has the length byte of an empty one. A signature for the empty context, on a message that
holds the same bytes, must not verify for it. -/
private def longContextCheck : Bool :=
  let (sk, pk) := keygen small (bytes 48 7) (.unbalanced 1)
  let (slRoot, M) := (sk.extract 48 64, bytes 5 4)
  match sign small (bytes 240 1 ++ slRoot ++ M) .empty sk (.unbalanced 1) (some 0) none with
  | .error _ => false
  | .ok sig => verify small (bytes 240 1 ++ slRoot ++ M) sig .empty pk && !verify small M sig (slRoot ++ bytes 240 1) pk

#guard longContextCheck

/-- A key whose tree has a leaf at index 2 of depth 1, which is past the last one. Its root fits the signature, so only the
range check of the index refuses it. With index 1 the same steps give a valid signature. -/
private def sparseCheck (index : Nat) : Bool :=
  let (skSeed, pkSeed, slRoot, R, path) := (bytes 16 1, bytes 16 2, bytes 16 3, bytes 16 4, bytes 16 5)
  let (leaf, s, M) : Leaf × Structure × ByteArray := (⟨index, 254⟩, .balanced 1, bytes 5 6)
  let signed (digest : ByteArray) := (wotscSign small digest skSeed pkSeed leaf s).toOption.map (· ++ path)
  Option.getD (dflt := false) do
    let sfRoot ← fxmssPkFromSig small leaf (← signed (bytes 32 7)) (bytes 32 7) pkSeed
    let sig ← signed (hMsgSf R pkSeed sfRoot leaf (SlhDsa.formatMessage .empty (slRoot ++ M)))
    return verify small M (toBytesBE 254 1 ++ R ++ toBytesBE index 1 ++ sig) .empty (pkSeed ++ slRoot ++ sfRoot)

#guard sparseCheck 1 && !sparseCheck 2

private def variantOf (r : Except Rejection α) : Option String :=
  match r with
  | .ok _ => none
  | .error why => some why.variant

#guard [(0, 1), (0, 255), (1, 32), (0, 0), (0, 256), (1, 0), (1, 33), (2, 1)].map
    (fun (shape, depth) => variantOf (checkStructure baselineLeaf shape depth)) =
  [none, none, none, some "StructureDepth", some "StructureDepth", some "StructureDepth", some "StructureDepth",
    some "StructureShape"]
#guard [547, 548, 5777, 5778].map (fun n => variantOf (checkSig baseline (bytes n 0))) =
  [some "SignatureLength", none, none, some "SignatureLength"]
#guard variantOf (checkPk (bytes 47 0)) = some "PublicKeyLength"
#guard variantOf (checkSk baselineLeaf (bytes 81 0)) = some "SecretKeyLength"
#guard variantOf (checkContext (bytes 256 0)) = some "ContextLength"

end Sanguine.Shrincs
