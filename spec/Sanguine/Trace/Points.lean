import Sanguine.Hash.Sha256
import Sanguine.Hash.Sha512
import Sanguine.MlDsa.Sign
import Sanguine.MlKem.Kem
import Sanguine.Ring.Ntt8380417
import Sanguine.Shrincs.Sign
import Sanguine.Shrincs.Signer
import Sanguine.SlhDsa.Sign
import Sanguine.SlhDsa.Toy
import Sanguine.Trace.Record

/-! One function per trace point: from the inputs to a record whose outputs the model computes. `golden`
and `gen` share them. A case is a list of records; `place` gives it its suite and number. -/

namespace Sanguine.Trace
open Sanguine.Ring

def place (suite : String) (case : Nat) (records : List Record) : List Record :=
  records.map ({ · with suite, case })

/-- A record whose members are all bytes. -/
private def plain (point : String) (input output : List (String × ByteArray)) (profile : Option String := none) :
    Record :=
  let values := List.map fun (name, value) => (name, Value.bytes value)
  { suite := "", case := 0, point, profile, input := values input, output := values output }

/-! Hash points. -/

def sha256Compress (state block : ByteArray) : Record :=
  plain "hash.sha256.compress" [("state", state), ("block", block)]
    [("state", (Hash.Sha256.compress (.ofBytes state) block).toBytes)]

def sha512Compress (state block : ByteArray) : Record :=
  plain "hash.sha512.compress" [("state", state), ("block", block)]
    [("state", (Hash.Sha512.compress (.ofBytes state) block).toBytes)]

def keccakF1600 (state : ByteArray) : Record :=
  plain "hash.keccak.f1600" [("state", state)] [("state", (Hash.Keccak.f1600 (.ofBytes state)).toBytes)]

def shakeSqueeze (bits : Nat) (data : ByteArray) (total first : Nat) : Record :=
  { suite := "", case := 0, point := "hash.shake.squeeze"
    input := [("bits", .integer bits), ("data", .bytes data), ("total", .integer total), ("first", .integer first)]
    output := [("out", .bytes (Hash.Shake.xof bits data total))] }

/-! Transform points. A coefficient takes 16 or 32 bits, little-endian. -/

def encode3329 (f : Poly3329) : ByteArray :=
  f.toArray.foldl (fun out c => out.push c.val.toUInt8 |>.push (c.val / 256).toUInt8) .empty

def encode8380417 (f : Poly8380417) : ByteArray :=
  f.toArray.foldl (fun out c => [0, 8, 16, 24].foldl (fun out s => out.push (c.val >>> s).toUInt8) out) .empty

def forward3329 (f : Poly3329) (profile : Option String := none) : Record :=
  plain "ntt.3329.forward" [("f", encode3329 f)] [("f_hat", encode3329 (ntt3329 f))] profile

def inverse3329 (f : Poly3329) (profile : Option String := none) : Record :=
  plain "ntt.3329.inverse" [("f_hat", encode3329 f)] [("f", encode3329 (intt3329 f))] profile

def multiply3329 (a b : Poly3329) (profile : Option String := none) : Record :=
  plain "ntt.3329.multiply" [("a_hat", encode3329 a), ("b_hat", encode3329 b)]
    [("c_hat", encode3329 (multiplyNTTs3329 a b))] profile

def forward8380417 (f : Poly8380417) (profile : Option String := none) : Record :=
  plain "ntt.8380417.forward" [("f", encode8380417 f)] [("f_hat", encode8380417 (ntt8380417 f))] profile

def inverse8380417 (f : Poly8380417) (profile : Option String := none) : Record :=
  plain "ntt.8380417.inverse" [("f_hat", encode8380417 f)] [("f", encode8380417 (intt8380417 f))] profile

/-! ML-KEM points. An input that the checks of the standard refuse gives a negative record. -/

structure MlKemSet where
  name : String
  params : MlKem.Params

def mlKemSets : List MlKemSet :=
  [⟨"ML-KEM-512", .mlKem512⟩, ⟨"ML-KEM-768", .mlKem768⟩, ⟨"ML-KEM-1024", .mlKem1024⟩]

def sampleNtt (s : MlKemSet) (b : ByteArray) : Except Fault Record := do
  return plain "mlkem.sample_ntt" [("b", b)] [("a_hat", encode3329 (← MlKem.sampleNTT b))] s.name

def sampleCbd (s : MlKemSet) (eta : Nat) (b : ByteArray) : Record :=
  { suite := "", case := 0, point := "mlkem.sample_cbd", profile := s.name
    input := [("eta", .integer eta), ("b", .bytes b)]
    output := [("f", .bytes (encode3329 (MlKem.samplePolyCBD eta b)))] }

def mlKemEncaps (s : MlKemSet) (ek m : ByteArray) : Except Fault Record := do
  let input := [("ek", ek), ("m", m)]
  match MlKem.checkEk s.params ek with
  | .error reason => return { plain "mlkem.encaps" input [] s.name with expect := some (.rejection reason) }
  | .ok () =>
    let (k, c) ← MlKem.encapsInternal s.params ek m
    return plain "mlkem.encaps" input [("c", c), ("k", k)] s.name

def mlKemDecaps (s : MlKemSet) (dk c : ByteArray) : Except Fault Record := do
  let input := [("dk", dk), ("c", c)]
  match MlKem.checkDk s.params dk >>= fun () => MlKem.checkCt s.params c with
  | .error reason => return { plain "mlkem.decaps" input [] s.name with expect := some (.rejection reason) }
  | .ok () => return plain "mlkem.decaps" input [("k", ← MlKem.decapsInternal s.params dk c)] s.name

def marrowDraws (profile : String) (op : Op) : List Record :=
  (profiles.filter (·.name = profile)).map (drawsRecord "" 0 op)

/-- Key generation, encapsulation and decapsulation, with the records of the component scheme, the first
two calls of each sampler, the first forward transform, product and inverse transform, and the draws of the
three operations. The last record decapsulates the ciphertext with `mask` added to byte `index`. -/
def mlKemFlow (s : MlKemSet) (d z m : ByteArray) (index : Nat) (mask : UInt8) : Except Fault (List Record) := do
  let p := s.params
  let point (name : String) (input output : List (String × ByteArray)) : Record :=
    plain s!"mlkem.{name}" input output s.name
  -- Key generation: ρ and σ as in algorithm 13, line 1.
  let (ρ, σ) := MlKem.hashG (d.push p.k.toUInt8)
  let noise (n : UInt8) : ByteArray := Hash.Shake.xof 256 (σ.push n) (64 * p.eta1)
  let s0 := MlKem.samplePolyCBD p.eta1 (noise 0)
  let A ← MlKem.KPke.matrix p.k ρ
  let a00 := (A.getD 0 #[]).getD 0 (.zero 8)
  let (ekPke, dkPke) ← MlKem.KPke.keyGen p d
  let (ek, dk) ← MlKem.keyGenInternal p d z
  -- Encapsulation: r as in algorithm 17, line 1, and the first component of `Aᵀ ∘ y`.
  let (_, r) := MlKem.hashG (m ++ Hash.Sha3.sha3_256 ek)
  let c ← MlKem.KPke.encrypt p ek m r
  let y := (MlKem.KPke.noise p.eta1 r 0 p.k).map ntt3329
  let u0 := MlKem.KPke.dot (A.map (·.getD 0 (.zero 8))) y
  let altered := c.set! index (c.get! index ^^^ mask)
  return [
    ← sampleNtt s (ρ.push 0 |>.push 0), ← sampleNtt s (ρ.push 1 |>.push 0),
    sampleCbd s p.eta1 (noise 0), sampleCbd s p.eta1 (noise 1),
    forward3329 s0 s.name, multiply3329 a00 (ntt3329 s0) s.name,
    point "kpke.keygen" [("d", d)] [("ek", ekPke), ("dk_pke", dkPke)],
    point "keygen" [("d", d), ("z", z)] [("ek", ek), ("dk", dk)],
    inverse3329 u0 s.name,
    point "kpke.encrypt" [("ek", ek), ("m", m), ("r", r)] [("c", c)],
    ← mlKemEncaps s ek m,
    point "kpke.decrypt" [("dk_pke", dkPke), ("c", c)] [("m", MlKem.KPke.decrypt p dkPke c)],
    ← mlKemDecaps s dk c,
    ← mlKemDecaps s dk altered]
    ++ [Op.keygen, .transfuse, .absorb].flatMap (marrowDraws s.name)

/-! ML-DSA points. -/

def mlDsaSets : List (String × MlDsa.Params) :=
  [("ML-DSA-44", .mlDsa44), ("ML-DSA-65", .mlDsa65), ("ML-DSA-87", .mlDsa87)]

/-- The answer of a verification: the integer 1, or a negative record. -/
private def verdict (r : Record) (valid : Bool) : Record :=
  if valid then { r with output := [("valid", .integer 1)] } else { r with expect := some .invalid }

private def refused (r : Record) : Except Rejection Unit → Record
  | .ok () => r
  | .error reason => { r with output := [], expect := some (.rejection reason) }

/-- Coefficient `i` of each polynomial of the result is `f i`. -/
private def tabulate (f : Nat → MlDsa.Zq) : Poly8380417 := .ofFn 8 f

/-- The four functions on single coefficients, on `r` and on the pairs `(z, r)`. The hint record takes the bits that
`MakeHint` gives for these pairs. -/
def mlDsaRounding (name : String) (p : MlDsa.Params) (t w z r : Poly8380417) : List Record :=
  let poly (f : MlDsa.Zq → Int) (a : Poly8380417) : ByteArray := encode8380417 (MlDsa.map (MlDsa.residue ∘ f) a)
  let hints := (Blk.toArray 8 z).zipWith (MlDsa.makeHint p) (Blk.toArray 8 r)
  let h : ByteArray := ⟨hints.map fun b => if b then 1 else 0⟩
  let r1 := hints.zipWith (fun b x => MlDsa.residue (MlDsa.useHint p b x)) (Blk.toArray 8 r)
  [plain "mldsa.power2round" [("t", encode8380417 t)]
      [("t1", poly (MlDsa.power2Round · |>.1) t), ("t0", poly (MlDsa.power2Round · |>.2) t)] name,
    plain "mldsa.decompose" [("r", encode8380417 w)]
      [("r1", poly (MlDsa.highBits p) w), ("r0", poly (MlDsa.lowBits p) w)] name,
    plain "mldsa.make_hint" [("z", encode8380417 z), ("r", encode8380417 r)] [("h", h)] name,
    plain "mldsa.use_hint" [("h", h), ("r", encode8380417 r)] [("r1", encode8380417 (tabulate (r1.getD · 0)))] name]

def mlDsaVerify (name : String) (p : MlDsa.Params) (pk m sig : ByteArray) : Record :=
  let r := verdict (plain "mldsa.verify" [("pk", pk), ("m", m), ("sig", sig)] [] name) (MlDsa.verifyInternal p pk m sig)
  refused r (MlDsa.checkPk p pk >>= fun () => MlDsa.checkSig p sig)

/-- Key generation, signing and verification, with the values of the first signing iteration at the kernel points and
the draws of the four operations. The last verification takes the signature with `mask` added to byte `index`. -/
def mlDsaFlow (name : String) (p : MlDsa.Params) (ξ m rnd : ByteArray) (index : Nat) (mask : UInt8) :
    Except Fault (List Record) := do
  let point (at_ : String) (input output : List (String × ByteArray)) : Record := plain s!"mldsa.{at_}" input output name
  let vector (v : Array Poly8380417) : ByteArray := v.foldl (fun out f => out ++ encode8380417 f) .empty
  let (pk, sk) ← MlDsa.keyGenInternal p ξ
  let sig ← MlDsa.signInternal p sk m rnd
  -- Key generation: ρ and ρ' as in algorithm 6, line 1, and `t` of line 5.
  let seeds := MlDsa.hashH (ξ ++ MlDsa.integerToBytes p.k 1 ++ MlDsa.integerToBytes p.l 1) 128
  let (ρ, ρ') := (seeds.extract 0 32, seeds.extract 32 96)
  let A ← MlDsa.expandA p ρ
  let (s1, s2) ← MlDsa.expandS p ρ'
  let times (v : Array Poly8380417) : Array Poly8380417 := (matrixVectorNTT A (v.map ntt8380417)).map intt8380417
  let t := (times s1).zipWith (Blk.add 8) s2
  -- Signing: lines 6 to 21 and line 28 of algorithm 7, for κ = 0.
  let key := MlDsa.skDecode p sk
  let μ := MlDsa.hashH (key.tr ++ m) 64
  let ρ'' := MlDsa.hashH (key.keySeed ++ rnd ++ μ) 64
  let y := MlDsa.expandMask p ρ'' 0
  let yHat := y.map ntt8380417
  let w := times y
  let w1 := w.map (MlDsa.map fun r => MlDsa.residue (MlDsa.highBits p r))
  let cTilde := MlDsa.hashH (μ ++ MlDsa.w1Encode p w1) p.cTildeLen
  let c ← MlDsa.sampleInBall p cTilde
  let first (v : Array Poly8380417) : Poly8380417 := v.getD 0 (.zero 8)
  let product (v : Array Poly8380417) : Poly8380417 :=
    first ((scalarVectorNTT (ntt8380417 c) (v.map ntt8380417)).map intt8380417)
  let ct0 := product key.t0
  let r := Blk.add 8 (Blk.sub 8 (first w) (product s2)) ct0
  return [
    point "expand_a" [("rho", ρ)] [("a_hat", A.foldl (fun out row => out ++ vector row) .empty)],
    point "expand_s" [("rho_prime", ρ')] [("s1", vector s1), ("s2", vector s2)],
    point "keygen" [("xi", ξ)] [("pk", pk), ("sk", sk)],
    { point "expand_mask" [("rho_pp", ρ'')] [("y", vector y)] with
      input := [("rho_pp", .bytes ρ''), ("kappa", .integer 0)] },
    forward8380417 (first y) name, inverse8380417 (first (matrixVectorNTT A yHat)) name,
    point "sample_in_ball" [("c_tilde", cTilde)] [("c", encode8380417 c)]]
    ++ mlDsaRounding name p (first t) (first w) (MlDsa.map (-·) ct0) r
    ++ [point "sign" [("sk", sk), ("m", m), ("rnd", rnd)] [("sig", sig)],
      mlDsaVerify name p pk m sig,
      mlDsaVerify name p pk m (sig.set! index (sig.get! index ^^^ mask))]
    ++ [Op.keygen, .seal, .sealDeterministic, .verify].flatMap (marrowDraws name)

/-- The rounding functions around the borders of their intervals: every border with every shift in the range of the
hint, and a mask whose counter takes two bytes. -/
def mlDsaBorders (name : String) (p : MlDsa.Params) (ρ'' : ByteArray) : List Record :=
  let pick (values : List MlDsa.Zq) (i : Nat) : MlDsa.Zq := values.getD (i % values.length) 0
  let borders := MlDsa.borders (2 * p.gamma2)
  let shifts : List MlDsa.Zq := [0, 1, .ofNat _ p.gamma2, -1, -.ofNat _ p.gamma2]
  let (r, z) := (tabulate (pick borders), tabulate fun i => pick shifts (i / borders.length))
  let y := MlDsa.expandMask p ρ'' 0x1234
  { plain "mldsa.expand_mask" [] [("y", y.foldl (fun out f => out ++ encode8380417 f) .empty)] name with
    input := [("rho_pp", .bytes ρ''), ("kappa", .integer 0x1234)] }
    :: mlDsaRounding name p (tabulate (pick (MlDsa.borders (2 ^ 13)))) r z r

/-! SLH-DSA points. -/

def slhDsaSets : List (String × SlhDsa.Params) :=
  [("128s", SlhDsa.Params.slhDsa128s), ("128f", .slhDsa128f), ("192s", .slhDsa192s), ("192f", .slhDsa192f),
    ("256s", .slhDsa256s), ("256f", .slhDsa256f)].flatMap fun (size, set) =>
      [("SLH-DSA-SHA2-" ++ size, set .sha2), ("SLH-DSA-SHAKE-" ++ size, set .shake)]

def slhKeygen (name : String) (p : SlhDsa.Params) (skSeed skPrf pkSeed : ByteArray) : Record :=
  let (sk, pk) := SlhDsa.keygenInternal p skSeed skPrf pkSeed
  plain "slh.keygen" [("sk_seed", skSeed), ("sk_prf", skPrf), ("pk_seed", pkSeed)] [("sk", sk), ("pk", pk)] name

private def slhSign (name : String) (sk m sig : ByteArray) (addrnd : Option ByteArray) : Record :=
  plain "slh.sign" ([("sk", sk), ("m", m)] ++ (addrnd.map ("addrnd", ·)).toList) [("sig", sig)] name

def slhVerify (name : String) (p : SlhDsa.Params) (pk m sig : ByteArray) : Record :=
  let r := verdict (plain "slh.verify" [("pk", pk), ("m", m), ("sig", sig)] [] name) (SlhDsa.verifyInternal p m sig pk)
  refused r (SlhDsa.checkPk p pk >>= fun () => SlhDsa.checkSig p sig)

/-- A key pair, a signature and its verification, and the draws of the four operations. -/
def slhEndToEnd (name : String) (p : SlhDsa.Params) (skSeed skPrf pkSeed m : ByteArray) (addrnd : Option ByteArray) :
    List Record :=
  let (sk, pk) := SlhDsa.keygenInternal p skSeed skPrf pkSeed
  let sig := SlhDsa.signInternal p m sk addrnd
  [slhKeygen name p skSeed skPrf pkSeed, slhSign name sk m sig addrnd, slhVerify name p pk m sig]
    ++ [Op.keygen, .seal, .sealDeterministic, .verify].flatMap (marrowDraws name)

/-- A signature alone, for the records that no SLH-DSA profile has. -/
def slhSignature (name : String) (p : SlhDsa.Params) (skSeed skPrf pkSeed m : ByteArray) (addrnd : Option ByteArray) :
    Record :=
  let (sk, _) := SlhDsa.keygenInternal p skSeed skPrf pkSeed
  slhSign name sk m (SlhDsa.signInternal p m sk addrnd) addrnd

/-- The tree and the leaf that sign a message, and the part of its digest for FORS. -/
def slhPosition (p : SlhDsa.Params) (sk m : ByteArray) (addrnd : Option ByteArray) : ByteArray × Nat × Nat :=
  let (skPrf, pkSeed, pkRoot) := (SlhDsa.chunk p sk 1, SlhDsa.chunk p sk 2, SlhDsa.chunk p sk 3)
  SlhDsa.splitDigest p (SlhDsa.hMsg p (SlhDsa.prfMsg p skPrf (addrnd.getD pkSeed) m) pkSeed pkRoot m)

private def slhKernel (name at_ : String) (pkSeed : ByteArray) (adrs : SlhDsa.Address) (integers : List (String × Nat))
    (input : List (String × ByteArray)) (out : String) (value : ByteArray) : Record :=
  { plain s!"slh.{at_}" [] [(out, value)] name with
    input := integers.map (fun (name, n) => (name, .integer n))
      ++ (input ++ [("pk_seed", pkSeed), ("adrs", adrs.full)]).map fun (name, value) => (name, .bytes value) }

def slhChain (name : String) (p : SlhDsa.Params) (x : ByteArray) (i s : Nat) (pkSeed : ByteArray) (adrs : SlhDsa.Address) :
    Record :=
  slhKernel name "wots.chain" pkSeed adrs [("i", i), ("s", s)] [("x", x)] "y" (SlhDsa.chain p x i s pkSeed adrs)

/-- Key generation, signing and verification, and one record of each kernel point with values of that signature. The
nodes stand on the way of the signature: each is the sibling at height 1 of an authentication path. The last two records
verify the hypertree signature and the signature with `mask` added to byte `index` of the latter. -/
def slhFlow (name : String) (p : SlhDsa.Params) (skSeed skPrf pkSeed m : ByteArray) (addrnd : Option ByteArray)
    (index : Nat) (mask : UInt8) : List Record :=
  let (sk, pk) := SlhDsa.keygenInternal p skSeed skPrf pkSeed
  let sig := SlhDsa.signInternal p m sk addrnd
  let (md, idxTree, idxLeaf) := slhPosition p sk m addrnd
  let sigFors := sig.extract p.n (p.n + p.forsLen)
  let sigHt := sig.extract (p.n + p.forsLen) p.sigLen
  let sigXmss := sigHt.extract 0 p.xmssLen
  let sigWots := sigHt.extract 0 (p.len * p.n)
  let (fors, tree) := (SlhDsa.forsAddress idxTree idxLeaf, (SlhDsa.layerPosition p idxTree idxLeaf 0).1)
  let wots := tree.withKeyPair .wotsHash idxLeaf
  let forsPk := SlhDsa.forsPkFromSig p sigFors md pkSeed fors
  let point (at_ : String) (adrs : SlhDsa.Address) (integers : List (String × Nat)) (input : List (String × ByteArray))
      (out : String) (value : ByteArray) : Record :=
    slhKernel name at_ pkSeed adrs integers input out value
  -- The last chain belongs to the checksum. Its first part is in the signature.
  let last := p.len - 1
  let digit := (SlhDsa.wotsDigits p forsPk).getD last 0
  let steps := 2 ^ p.lgW - 1 - digit
  let start := SlhDsa.chunk p sigWots last
  let leaf := idxLeaf / 2 ^^^ 1
  let node := (SlhDsa.base2b md p.a p.k).getD 1 0 / 2 ^^^ 1 + 2 ^ (p.a - 1)
  let hypertree (sigHt : ByteArray) : Record :=
    verdict { plain "slh.ht.verify" [] [] name with
      input := [("m", .bytes forsPk), ("sig_ht", .bytes sigHt), ("pk_seed", .bytes pkSeed),
        ("idx_tree", .bytes (toBytesBE idxTree 8)), ("idx_leaf", .integer idxLeaf), ("pk_root", .bytes (SlhDsa.chunk p pk 1))] }
      (SlhDsa.htVerify p forsPk sigHt pkSeed idxTree idxLeaf (SlhDsa.chunk p pk 1))
  let altered := sig.set! index (sig.get! index ^^^ mask)
  [slhKeygen name p skSeed skPrf pkSeed, slhSign name sk m sig addrnd, slhVerify name p pk m sig,
    point "fors.node" fors [("i", node), ("z", 1)] [("sk_seed", skSeed)] "node" (SlhDsa.forsNode p skSeed node 1 pkSeed fors),
    point "fors.pk_from_sig" fors [] [("sig_fors", sigFors), ("md", md)] "pk" forsPk,
    slhChain name p start digit steps pkSeed (wots.withChain last),
    point "wots.pkgen" wots [] [("sk_seed", skSeed)] "pk" (SlhDsa.wotsPkGen p skSeed pkSeed wots),
    point "wots.pk_from_sig" wots [] [("sig", sigWots), ("m", forsPk)] "pk" (SlhDsa.wotsPkFromSig p sigWots forsPk pkSeed wots),
    point "xmss.node" tree [("i", leaf), ("z", 1)] [("sk_seed", skSeed)] "node" (SlhDsa.xmssNode p skSeed leaf 1 pkSeed tree),
    point "xmss.pk_from_sig" tree [("idx", idxLeaf)] [("sig_xmss", sigXmss), ("m", forsPk)] "root"
      (SlhDsa.xmssPkFromSig p idxLeaf sigXmss forsPk pkSeed tree),
    hypertree sigHt, hypertree (sigHt.set! 0 (sigHt.get! 0 ^^^ mask)), slhVerify name p pk m altered]

/-! SHRINCS points. -/

private def shrincsPoint (name at_ : String) (integers : List (String × Nat)) (bytes : List (String × ByteArray))
    (output : List (String × Value)) : Record :=
  { suite := "", case := 0, point := s!"shrincs.{at_}", profile := some name, output
    input := integers.map (fun (name, n) => (name, .integer n)) ++ bytes.map fun (name, value) => (name, .bytes value) }

/-- The bytes of a result, or a negative record. -/
private def optionalBytes (r : Record) (member : String) : Option ByteArray → Record
  | some value => { r with output := [(member, .bytes value)] }
  | none => { r with expect := some .invalid }

def shrincsLeafSelect (name : String) (p : Shrincs.Params) (s : Shrincs.Structure) (counter : Nat) : Record :=
  shrincsPoint name "leaf_select" [("shape", s.shape), ("depth", s.depth)] [("counter", toBytesBE counter 8)] <|
    match Shrincs.leafSelect p.toLeafParams s counter with
    | some leaf => [("selected", .integer 1), ("index", .integer leaf.index), ("height", .integer leaf.height)]
    | none => [("selected", .integer 0)]

def shrincsKeygen (name : String) (p : Shrincs.Params) (seed : ByteArray) (shape depth : Nat) : Record :=
  let r := shrincsPoint name "keygen" [("shape", shape), ("depth", depth)] [("seed", seed)] []
  match Shrincs.checkStructure p.toLeafParams shape depth with
  | .error reason => refused r (.error reason)
  | .ok s =>
    let (sk, pk) := Shrincs.keygen p seed s
    { r with output := [("sk", .bytes sk), ("pk", .bytes pk)] }

def shrincsVerify (name : String) (p : Shrincs.Params) (pk msg ctx sig : ByteArray) : Record :=
  let r := shrincsPoint name "verify" [] [("pk", pk), ("msg", msg), ("ctx", ctx), ("sig", sig)] []
  refused (verdict r (Shrincs.verify p msg sig ctx pk)) do
    Shrincs.checkPk pk
    Shrincs.checkContext ctx
    Shrincs.checkSig p sig

def shrincsWotscPkFromSig (name : String) (p : Shrincs.Params) (pkSeed digest : ByteArray) (leaf : Shrincs.Leaf)
    (sig : ByteArray) : Record :=
  optionalBytes (shrincsPoint name "wotsc.pk_from_sig" [("index", leaf.index), ("height", leaf.height)]
    [("pk_seed", pkSeed), ("digest", digest), ("sig", sig)] []) "pk" (Shrincs.wotscPkFromSig p sig digest pkSeed leaf)

def shrincsFxmssPkFromSig (name : String) (p : Shrincs.Params) (pkSeed digest : ByteArray) (leaf : Shrincs.Leaf)
    (sig : ByteArray) : Record :=
  optionalBytes (shrincsPoint name "fxmss.pk_from_sig" [("index", leaf.index), ("height", leaf.height)]
    [("pk_seed", pkSeed), ("digest", digest), ("sig", sig)] []) "root" (Shrincs.fxmssPkFromSig p leaf sig digest pkSeed)

/-- What a caller asks of a key. -/
structure ShrincsRequest where
  msg : ByteArray
  ctx : ByteArray
  counter : Option Nat
  optRand : Option ByteArray := none

/-- A signature: the leaf, or none on the stateless path, and the bytes. -/
structure ShrincsSigned where
  leaf : Option Shrincs.Leaf
  sig : ByteArray

/-- The records of a signature and of its verification. -/
def shrincsSign (name : String) (p : Shrincs.Params) (sk : ByteArray) (s : Shrincs.Structure) (r : ShrincsRequest) :
    Except Fault (List Record × ShrincsSigned) := do
  let leaf := r.counter.bind (Shrincs.leafSelect p.toLeafParams s)
  let sig ← Shrincs.sign p r.msg r.ctx sk s r.counter r.optRand
  let record := shrincsPoint name "sign" (r.counter.map ("counter", ·)).toList
    ([("sk", sk), ("msg", r.msg), ("ctx", r.ctx)] ++ (r.optRand.map ("opt_rand", ·)).toList)
    [("sig", .bytes sig), ("stateful", .integer (if leaf.isSome then 1 else 0))]
  return ([record, shrincsVerify name p (Shrincs.pubkeyFromSeckey sk) r.msg r.ctx sig], { leaf, sig })

/-- The digest that a stateful signature signs, and the part of the signature for the tree. -/
def shrincsOpen (p : Shrincs.Params) (sk : ByteArray) (r : ShrincsRequest) (leaf : Shrincs.Leaf) (sig : ByteArray) :
    ByteArray × ByteArray :=
  let bound := SlhDsa.formatMessage r.ctx (sk.extract 48 64 ++ r.msg)
  (Shrincs.hMsgSf (sig.extract 1 17) (sk.extract 32 48) (sk.extract 66 82) leaf bound,
    sig.extract (17 + p.indexLen (p.treeHeight - leaf.height)) sig.size)

/-- One record of each kernel point below a stateful signature. The node is the parent of the leaf. -/
def shrincsKernels (name : String) (p : Shrincs.Params) (sk : ByteArray) (s : Shrincs.Structure) (r : ShrincsRequest)
    (leaf : Shrincs.Leaf) (sig : ByteArray) : Except Fault (List Record) := do
  let (skSeed, pkSeed) := (sk.extract 0 16, sk.extract 32 48)
  let (digest, sig) := shrincsOpen p sk r leaf sig
  let position (leaf : Shrincs.Leaf) := [("index", leaf.index), ("height", leaf.height)]
  let (counter, digits) ← Shrincs.wotscGrind p pkSeed digest leaf
  let parent : Shrincs.Leaf := ⟨leaf.index / 2, leaf.height + 1⟩
  return [
    shrincsPoint name "wotsc.grind" (position leaf) [("pk_seed", pkSeed), ("digest", digest)]
      [("counter", .integer counter), ("indexes", .bytes ⟨digits.map (·.toUInt8)⟩)],
    shrincsWotscPkFromSig name p pkSeed digest leaf (sig.extract 0 (2 + p.chainsLen)),
    shrincsPoint name "fxmss.node" ([("shape", s.shape), ("depth", s.depth)] ++ position parent)
      [("sk_seed", skSeed), ("pk_seed", pkSeed)]
      [("node", .bytes (Shrincs.fxmssNode p skSeed parent.index parent.height pkSeed s))],
    shrincsFxmssPkFromSig name p pkSeed digest leaf sig]

/-- A key pair, its signatures with their verification, and the kernels of the first stateful one. -/
def shrincsFlow (name : String) (p : Shrincs.Params) (seed : ByteArray) (s : Shrincs.Structure)
    (requests : List ShrincsRequest) : Except Fault (List Record) := do
  let (sk, _) := Shrincs.keygen p seed s
  let signed ← requests.mapM fun r => return (r, ← shrincsSign name p sk s r)
  let kernels ← match signed.findSome? fun (r, _, done) => done.leaf.map (r, ·, done.sig) with
    | some (r, leaf, sig) => shrincsKernels name p sk s r leaf sig
    | none => pure []
  return shrincsKeygen name p seed s.shape s.depth :: signed.flatMap (·.2.1) ++ kernels

/-! Signer scripts. -/

/-- A key of a script. Its records carry its position in the list of keys. -/
structure ScriptKey where
  seed : ByteArray
  shape : Shrincs.Structure

/-- An event on a key. The capacity of an enrolment is the leaf count of the key's structure. -/
inductive Action where
  | enroll
  | request (msg : ByteArray)
  | lose
  | markUncertain
  | exhaust
  | seek (counter : Nat)

/-- The records of a script, from the empty store. `none` is the event `fail_next_write`. -/
def signerScript (keys : Array ScriptKey) (script : List (Option (Nat × Action))) : List Record :=
  let record (event : String) (input output : List (String × Value)) : Record :=
    { suite := "", case := 0, point := "shrincs.signer.step", profile := some "SHRINCS"
      input := ("event", .token event) :: input, output }
  let next (st : Shrincs.Signer.Store) (e : Shrincs.Signer.Event) : Shrincs.Signer.Store :=
    (Shrincs.Signer.step Shrincs.baselineLeaf st e).1
  let rec go (st : Shrincs.Signer.Store) : List (Option (Nat × Action)) → List Record
    | [] => []
    | none :: rest => record "fail_next_write" [] [] :: go (next st .failNextWrite) rest
    | some (k, action) :: rest =>
      let key := keys.getD k ⟨.empty, .balanced 1⟩
      let (event, name, input, output) : Shrincs.Signer.Event × String × List (String × Value) × List (String × Value) :=
        match action with
        | .enroll =>
          let capacity := Shrincs.capacity key.shape
          let (shape, depth) := match key.shape with
            | .unbalanced depth => (0, depth)
            | .balanced depth => (1, depth)
          (.enroll k capacity, "enroll",
            [("seed", .bytes key.seed), ("shape", .integer shape), ("depth", .integer depth),
              ("capacity", .integer capacity)],
            [("enrollment", .token (match (Shrincs.Signer.enroll st k capacity).1 with
              | .enrolled => "enrolled"
              | .known => "known"
              | .refused => "refused"))])
        | .request msg =>
          (.request k key.shape, "request", [("msg", .bytes msg)],
            (match (Shrincs.Signer.reserve st k).1 with
              | .reserved c => [("reservation", .token "reserved"), ("counter", .integer c)]
              | .missing => [("reservation", .token "missing")]
              | .uncertain => [("reservation", .token "uncertain")]
              | .exhausted => [("reservation", .token "exhausted")])
            ++ (match (Shrincs.Signer.step Shrincs.baselineLeaf st (.request k key.shape)).2 with
              | none => []
              | some (.stateful _ _) => [("path", .token "stateful")]
              | some (.stateless _ why) => [("path", .token "stateless"), ("reason", .token (match why with
                | .missing => "missing"
                | .uncertain => "uncertain"
                | .exhausted => "exhausted"
                | .outOfRange => "out_of_range"))]))
        | .lose => (.lose k, "lose", [], [])
        | .markUncertain => (.markUncertain k, "mark_uncertain", [], [])
        | .exhaust => (.exhaust k, "exhaust", [], [])
        | .seek counter =>
          (.seek k counter, "seek", [("counter", .integer counter)],
            [("moved", .integer (if (Shrincs.Signer.seek st k counter).1 then 1 else 0))])
      let st := next st event
      let peek := (Shrincs.Signer.peek st k).toList.map fun n => ("peek", Value.integer n)
      record name (("key", .integer k) :: input) (output ++ peek) :: go st rest
  go .empty script

end Sanguine.Trace
