import Sanguine.Trace.Points

/-! Seeded cases: rules TD-1 to TD-3 of RFC-0016. A script reads its inputs from the stream of its case in a
fixed order. A change of that order changes every generated case. -/

namespace Sanguine.Trace
open Sanguine.Ring

/-- Rule TD-1. -/
def caseSeed (suite : String) (seed : ByteArray) (case : Nat) : ByteArray :=
  Hash.Shake.xof 256 ("sanguine.trace/v1".toUTF8.push 0 ++ suite.toUTF8.push 0 ++ seed ++ toBytesBE case 4) 32

/-- The stream `SHAKE256(seed)`, of which `buffer` is a prefix and `pos` bytes have been read. -/
structure Stream where
  seed : ByteArray
  buffer : ByteArray := .empty
  pos : Nat := 0

abbrev Draw := StateM Stream

/-- The next `n` bytes of the stream. -/
def take (n : Nat) : Draw ByteArray := do
  let mut s ← get
  if s.buffer.size < s.pos + n then
    s := { s with buffer := Hash.Shake.xof 256 s.seed (2 * (s.pos + n)) }
  set { s with pos := s.pos + n }
  return s.buffer.extract s.pos (s.pos + n)

/-- Rule TD-2: four bytes, big-endian, reduced modulo `n`. -/
def below (n : Nat) : Draw Nat := do
  return (← take 4).foldl (fun x b => 256 * x + b.toNat) 0 % n

def polynomial (q : Nat) [NeZero q] : Draw (Blk q 8) := do
  let mut f := Array.emptyWithCapacity 256
  for _ in [0:256] do f := f.push (Fin.ofNat q (← below q))
  return .ofFn 8 fun i => f.getD i 0

/-- Runs the script of a case on its stream. -/
def runCase (suite : String) (seed : ByteArray) (case : Nat) (script : Draw α) : α :=
  (script.run { seed := caseSeed suite seed case }).1

/-! The stream does not depend on how it is read, and the polynomial reader takes integers in order. -/

#guard runCase "ntt" ⟨#[1]⟩ 0 (do return (← take 3) ++ (← take 0) ++ (← take 300) ++ (← take 7)) =
  Hash.Shake.xof 256 (caseSeed "ntt" ⟨#[1]⟩ 0) 310
#guard runCase "ntt" ⟨#[1]⟩ 0 (do return (← polynomial 3329).toArray.map (·.val)) =
  runCase "ntt" ⟨#[1]⟩ 0 (do (Array.range 256).mapM fun _ => below 3329)

/-! The scripts, one per suite. -/

def hashScript : Draw (List Record) := do
  let compressions := [sha256Compress (← take 32) (← take 64), sha512Compress (← take 64) (← take 128),
    keccakF1600 (← take 200)]
  let bits := 128 * (1 + (← below 2))
  let data ← take (← below 301)
  -- Up to three blocks at the larger rate.
  let total ← below (3 * 168 + 1)
  return compressions ++ [shakeSqueeze bits data total (← below (total + 1))]

def kernels (f g : Poly3329) (h : Poly8380417) : List Record :=
  [forward3329 f, inverse3329 f, multiply3329 f g, forward8380417 h, inverse8380417 h]

def nttScript : Draw (List Record) := do
  return kernels (← polynomial 3329) (← polynomial 3329) (← polynomial 8380417)

def mlKemScript (s : MlKemSet) : Draw (Except Fault (List Record)) := do
  let d ← take 32
  let z ← take 32
  let m ← take 32
  let index ← below s.params.ctLen
  return mlKemFlow s d z m index (1 + (← below 255)).toUInt8

/-- The length of the message, the message and `rnd` are read in every case, so that both kinds of case read alike. -/
def mlDsaScript (name : String) (p : MlDsa.Params) (case : Nat) : Draw (Except Fault (List Record)) := do
  let ξ ← take 32
  let m ← take (← below 65)
  let rnd ← take 32
  let index ← below p.sigLen
  return mlDsaFlow name p ξ m (if case % 2 = 0 then rnd else ⟨.replicate 32 0⟩) index (1 + (← below 255)).toUInt8

/-- Messages of 16 bytes until one is signed at the wanted position. Each has one chance in 64. -/
def search (wanted : ByteArray → Bool) : Nat → Draw ByteArray
  | 0 => take 16
  | n + 1 => do
    let m ← take 16
    if wanted m then return m else search wanted n

/-- Cases 0 to 5 have zero seeds and the empty message, 6 to 11 seeds of `0xff` and a message of 10,000 bytes, 12 to 17
a message for the first leaf, and 18 to 23 one for the last leaf. The six records of a group agree on `addrnd`. -/
def slhDsaScript (name : String) (p : SlhDsa.Params) (case : Nat) : Draw (List Record) := do
  let group := case / 6
  let seed (random : ByteArray) : ByteArray := match group with
    | 0 => ⟨.replicate p.n 0⟩
    | 1 => ⟨.replicate p.n 0xff⟩
    | _ => random
  let skSeed := seed (← take p.n)
  let skPrf := seed (← take p.n)
  let pkSeed := seed (← take p.n)
  let addrnd := seed (← take p.n)
  let addrnd := if group % 2 = 0 then some addrnd else none
  let index ← below p.sigLen
  let mask := (1 + (← below 255)).toUInt8
  let (sk, _) := SlhDsa.keygenInternal p skSeed skPrf pkSeed
  let position (m : ByteArray) : Nat :=
    let (_, idxTree, idxLeaf) := slhPosition p sk m addrnd
    idxTree * 2 ^ p.hp + idxLeaf
  let m ← match group with
    | 0 => pure .empty
    | 1 => take 10000
    | 2 => search (position · = 0) 10000
    | 3 => search (position · = 2 ^ p.h - 1) 10000
    | _ => do take (← below 65)
  return slhFlow name p skSeed skPrf pkSeed m addrnd index mask

/-- One stateful signature. Every fourth case also has a stateless one, in turn without a counter and with the leaf count
as counter; `opt_rand` changes every eighth case. The last verification has `mask` added to byte `index`. -/
def shrincsScript (name : String) (p : Shrincs.Params) (case : Nat) : Draw (Except Fault (List Record)) := do
  let seed ← take 48
  let shape ← below 2
  let depth := 1 + (← below 8)
  let s : Shrincs.Structure := if shape = 0 then .unbalanced depth else .balanced depth
  let leaves := Shrincs.capacity s
  let counter ← below leaves
  let (msg, ctx) := (← take (← below 65), ← take (← below 33))
  let optRand ← take 16
  let any ← take 8
  let index ← below (p.statefulLen (p.treeHeight - ((Shrincs.leafSelect p.toLeafParams s counter).getD ⟨0, 0⟩).height))
  let mask := (1 + (← below 255)).toUInt8
  let stateful : ShrincsRequest := { msg, ctx, counter := some counter }
  let stateless : ShrincsRequest :=
    { msg, ctx, counter := if case % 8 = 0 then none else some leaves, optRand := if case % 16 < 8 then some optRand else none }
  return do
    let records ← shrincsFlow name p seed s (if case % 4 = 0 then [stateful, stateless] else [stateful])
    let (sk, pk) := Shrincs.keygen p seed s
    let sig ← Shrincs.sign p msg ctx sk s (some counter) none
    return records ++ [shrincsVerify name p pk msg ctx (sig.set! index (sig.get! index ^^^ mask))]
      ++ [counter, leaves, SlhDsa.toInt any].map (shrincsLeafSelect name p s)

private def scriptKey : Draw ScriptKey := do
  let seed ← take 48
  let shape ← below 2
  -- Small trees, so that a script can use up its counters and a replay can build them.
  let depth := 1 + (← below 4)
  return ⟨seed, if shape = 0 then .unbalanced depth else .balanced depth⟩

/-- 8 to 24 events over one or two keys. The first event that names a key is its `enroll`. Requests are
frequent and the three events that end a record are rare, so that most scripts sign for a while. -/
def signerScriptDraw : Draw (List Record) := do
  let keys ← (Array.range (1 + (← below 2))).mapM fun _ => scriptKey
  let count := 8 + (← below 17)
  let mut enrolled : List Nat := []
  let mut script := #[]
  for _ in [0:count] do
    let k ← below keys.size
    if !enrolled.contains k then
      enrolled := k :: enrolled
      script := script.push (some (k, .enroll))
    else
      let kind ← below 24
      if kind < 12 then script := script.push (some (k, .request (← take (← below 33))))
      else if kind < 16 then
        let leaves := Shrincs.capacity (keys.getD k ⟨.empty, .balanced 1⟩).shape
        script := script.push (some (k, .seek (← below (leaves + 2))))
      else if kind < 19 then script := script.push (some (k, .enroll))
      else if kind < 21 then script := script.push none
      else if kind = 21 then script := script.push (some (k, .lose))
      else if kind = 22 then script := script.push (some (k, .markUncertain))
      else script := script.push (some (k, .exhaust))
  return signerScript keys script.toList

/-- The script of a suite for a case, or nothing for a suite that has none yet. -/
def script (suite : String) (case : Nat) : Option (Draw (Except Fault (List Record))) :=
  match suite with
  | "hash" => some (.ok <$> hashScript)
  | "ntt" => some (.ok <$> nttScript)
  | "mlkem" => mlKemSets[case % 3]?.map mlKemScript
  | "mldsa" => mlDsaSets[case % 3]?.map fun (name, p) => mlDsaScript name p case
  | "slhdsa" => SlhDsa.toySets[case % 6]?.map fun (name, p) => .ok <$> slhDsaScript name p case
  | "shrincs" => some (shrincsScript "SHRINCS" Shrincs.baseline case)
  | "signer" => some (.ok <$> signerScriptDraw)
  | _ => none

/-- The lines of a case. Its first record carries the seed of the run. -/
def genCase (suite : String) (seed : ByteArray) (case : Nat) : Except String (List String) := do
  let some draw := script suite case | throw s!"suite {suite} is not implemented yet"
  let records ← (runCase suite seed case draw).mapError fun fault =>
    s!"suite {suite}, seed {hex seed}, case {case}: a model returned a fault: {repr fault}"
  match place suite case records with
  | [] => return []
  | first :: rest => ({ first with seed := some seed } :: rest).mapM (·.line)

end Sanguine.Trace
