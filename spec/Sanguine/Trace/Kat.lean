import Lean.Data.Json
import Std.Data.HashMap
import Sanguine.Hash.Hmac
import Sanguine.Hash.Sha3
import Sanguine.Hash.Shake
import Sanguine.Shrincs.Cost
import Sanguine.Trace.Points

/-! Known-answer runs over the ACVP files of `vectors/acvp.lock.json` and the trace files of
`vectors/shrincs/manifest.json`: classification, mappings and report of RFC-0017. The classification is written from the rules of that RFC, apart from the one of the Blood harness. -/

namespace Sanguine.Trace.Kat
open Lean (Json FromJson toJson)

/-- Why a case fails. -/
structure Failure where
  reason : String
  member : Option String := none
  offset : Option Nat := none
  deriving Repr, DecidableEq

abbrev Check := Except Failure

def missing (member : String) : Failure := { reason := "missing_field", member }
def unknown (member : String) : Failure := { reason := "unknown_group", member }

def get (α : Type) [FromJson α] (v : Json) (member : String) : Check α :=
  (v.getObjValAs? α member).mapError fun _ => missing member

def getBytes (v : Json) (member : String) : Check ByteArray := do
  match unhex (← get String v member) with
  | some bytes => return bytes
  | none => throw (missing member)

/-! ## Classification -/

/-- The reasons of rules KS-3 to KS-6, in the order of the counts. -/
inductive Skip where
  | prehash
  | externalMu
  | largeData
  | bitLength
  deriving Repr, DecidableEq

def Skip.all : List Skip := [.prehash, .externalMu, .largeData, .bitLength]

def Skip.name : Skip → String
  | .prehash => "prehash"
  | .externalMu => "external_mu"
  | .largeData => "large_data"
  | .bitLength => "bit_length"

/-- The values that RFC-0017 lists for the members of a group. -/
def knownValues : List (String × List String) :=
  [("testType", ["AFT", "VAL", "MCT", "VOT", "LDT"]),
    ("function", ["encapsulation", "decapsulation", "encapsulationKeyCheck", "decapsulationKeyCheck"]),
    ("signatureInterface", ["external", "internal"]),
    ("preHash", ["pure", "preHash"]),
    ("mctVersion", ["alternate", "standard"])]

/-- The lengths in bits that rule KS-6 looks at. -/
def bitLengths (algorithm kind : String) (group test : Json) : Check (List Nat) :=
  if algorithm.startsWith "HMAC-" then ["keyLen", "msgLen", "macLen"].mapM (get Nat group)
  else if algorithm.startsWith "SHAKE-" && kind ≠ "MCT" then ["len", "outLen"].mapM (get Nat test)
  else ["len"].mapM (get Nat test)

/-- Rules KS-2 to KS-7: the reason for a skip, or `none` for a case in scope. A hash directory has no mode. -/
def classify (algorithm : String) (mode : Option String) (group test : Json) : Check (Option Skip) := do
  for (member, values) in knownValues do
    if (group.getObjVal? member).toBool then
      unless values.contains (← get String group member) do throw (unknown member)
  let kind ← get String group "testType"
  match mode with
  | none =>
    if kind = "LDT" then return some .largeData
    let lengths ← bitLengths algorithm kind group test
    return if lengths.all (· % 8 = 0) then none else some .bitLength
  | some mode =>
    discard <| get String group "parameterSet"
    if mode = "encapDecap" then discard <| get String group "function"
    if ["sigGen", "sigVer"].contains mode then
      if (← get String group "signatureInterface") = "external" then
        if (← get String group "preHash") = "preHash" then return some .prehash
      else if algorithm = "ML-DSA" then
        if ← get Bool group "externalMu" then return some .externalMu
    return none

/-! ## Mappings -/

/-- The first offset at which two byte strings differ. The shorter length if one begins with the other. -/
def firstDifference (a b : ByteArray) : Option Nat :=
  let n := min a.size b.size
  match (List.range n).find? fun i => a.get! i ≠ b.get! i with
  | some i => some i
  | none => if a.size = b.size then none else some n

/-- Compares a result with a member of the answer (KAT-7). `label` names it in the report. -/
def compare (answer : Json) (member : String) (result : ByteArray) (label : String := member) : Check Unit := do
  if let some offset := firstDifference result (← getBytes answer member) then
    throw { reason := "mismatch", member := label, offset }

/-- The first `bits / 8` bytes of a member. A string of no bits is written in the files as one zero byte. -/
def getPrefix (v : Json) (member : String) (bits : Nat) : Check ByteArray := do
  let bytes ← getBytes v member
  if bytes.size < bits / 8 then throw (missing member)
  return bytes.extract 0 (bits / 8)

def message (test : Json) : Check ByteArray := do getPrefix test "msg" (← get Nat test "len")

/-- `bytes` cut to `size` bytes or padded with zero bytes. -/
def fit (bytes : ByteArray) (size : Nat) : ByteArray :=
  (size - bytes.size).fold (fun _ _ out => out.push 0) (bytes.extract 0 size)

/-- One outer round of 1,000 inner steps of the procedure `alternate`, for a seed of `size` bytes at the start. -/
def alternate (digest : ByteArray → ByteArray) (size : Nat) (seed : ByteArray) : ByteArray :=
  (Nat.fold 1000 (fun _ _ (a, b, c) => (b, c, digest (fit (a ++ b ++ c) size))) (seed, seed, seed)).2.2

/-- One outer round of the procedure `standard` of SHA-3. -/
def standard (digest : ByteArray → ByteArray) (seed : ByteArray) : ByteArray :=
  Nat.fold 1000 (fun _ _ d => digest d) seed

/-- One outer round of the procedure `standard` of SHAKE: the output and the length of the next output. -/
def standardXof (strength lo hi : Nat) (start : ByteArray × Nat) : ByteArray × Nat :=
  Nat.fold 1000 (fun _ _ (d, len) =>
    let d := Hash.Shake.xof strength (fit d 16) len
    let v := (d.get! (d.size - 2)).toNat * 256 + (d.get! (d.size - 1)).toNat
    (d, lo + v % (hi - lo + 1))) start

/-- The 100 results of a Monte Carlo case. -/
def monteCarlo (group answer : Json) (version : String) (start : σ) (next : σ → σ)
    (check : Json → String → σ → Check Unit) : Check Unit := do
  if (← get String group "mctVersion") ≠ version then throw (unknown "mctVersion")
  let results ← get (Array Json) answer "resultsArray"
  if results.size ≠ 100 then throw (missing "resultsArray")
  let mut state := start
  for h : i in [0:results.size] do
    state := next state
    check results[i] s!"resultsArray[{i}]" state

/-- Runs the model on a case and compares the result: `group`, `test`, `answer`. -/
abbrev Mapping := Json → Json → Json → Check Unit

def digestMapping (digest : ByteArray → ByteArray) (version : String)
    (round : Nat → ByteArray → ByteArray) : Mapping := fun group test answer => do
  let input ← message test
  match ← get String group "testType" with
  | "AFT" => compare answer "md" (digest input)
  | "MCT" => monteCarlo group answer version input (round input.size) fun result label d =>
      compare result "md" d s!"{label}.md"
  | _ => throw (unknown "testType")

def xofMapping (strength : Nat) : Mapping := fun group test answer => do
  let input ← message test
  match ← get String group "testType" with
  | "AFT" | "VOT" => compare answer "md" (Hash.Shake.xof strength input ((← get Nat test "outLen") / 8))
  | "MCT" =>
    let lo := ((← get Nat group "minOutLen") + 7) / 8
    let hi := (← get Nat group "maxOutLen") / 8
    if lo < 2 then throw (missing "minOutLen")
    if hi < lo then throw (missing "maxOutLen")
    monteCarlo group answer "standard" (input, hi) (standardXof strength lo hi) fun result label (d, _) => do
      compare result "md" d s!"{label}.md"
      if (← get Nat result "outLen") ≠ 8 * d.size then throw { reason := "mismatch", member := s!"{label}.outLen" }
  | _ => throw (unknown "testType")

def hmacMapping (mac : ByteArray → ByteArray → ByteArray) : Mapping := fun group test answer => do
  if (← get String group "testType") ≠ "AFT" then throw (unknown "testType")
  let key ← getPrefix test "key" (← get Nat group "keyLen")
  let tag := mac key (← getPrefix test "msg" (← get Nat group "msgLen"))
  compare answer "mac" (tag.extract 0 ((← get Nat group "macLen") / 8))

/-- The parameter set of a group. -/
def paramsOf (sets : List (String × α)) (group : Json) : Check α := do
  match sets.lookup (← get String group "parameterSet") with
  | some p => return p
  | none => throw (missing "parameterSet")

/-- A `Fault` or a refused input fails the case (KAT-4). -/
def noFault (r : Except Fault α) : Check α := r.mapError fun _ => { reason := "fault" }
def noRejection (r : Except Rejection Unit) : Check Unit := r.mapError fun _ => { reason := "rejected" }

/-- Compares a verdict with `testPassed`. -/
def compareVerdict (answer : Json) (verdict : Bool) : Check Unit := do
  if verdict ≠ (← get Bool answer "testPassed") then throw { reason := "mismatch", member := "testPassed" }

/-- A key check: a refusal is a verdict only for the reason that the group tests (KAT-4). -/
def compareKeyCheck (answer : Json) (r : Except Rejection Unit) (tested : Rejection → Bool) : Check Unit := do
  match r with
  | .ok _ => compareVerdict answer true
  | .error why => if tested why then compareVerdict answer false else throw { reason := "rejected" }

def mlKemSets : List (String × MlKem.Params) :=
  [("ML-KEM-512", .mlKem512), ("ML-KEM-768", .mlKem768), ("ML-KEM-1024", .mlKem1024)]

def mlKemKeyGen : Mapping := fun group test answer => do
  let p ← paramsOf mlKemSets group
  let (ek, dk) ← noFault (MlKem.keyGenInternal p (← getBytes test "d") (← getBytes test "z"))
  compare answer "ek" ek
  compare answer "dk" dk

def mlKemEncapDecap : Mapping := fun group test answer => do
  let p ← paramsOf mlKemSets group
  match ← get String group "function" with
  | "encapsulation" =>
    let ek ← getBytes test "ek"
    noRejection (MlKem.checkEk p ek)
    let (k, c) ← noFault (MlKem.encapsInternal p ek (← getBytes test "m"))
    compare answer "c" c
    compare answer "k" k
  | "decapsulation" =>
    let dk ← getBytes test "dk"
    let c ← getBytes test "c"
    noRejection (MlKem.checkDk p dk)
    noRejection (MlKem.checkCt p c)
    compare answer "k" (← noFault (MlKem.decapsInternal p dk c))
  | "encapsulationKeyCheck" => compareKeyCheck answer (MlKem.checkEk p (← getBytes test "ek")) (· matches .encapsKeyModulus _)
  | "decapsulationKeyCheck" => compareKeyCheck answer (MlKem.checkDk p (← getBytes test "dk")) (· matches .decapsKeyHash)
  | _ => throw (unknown "function")

def mlDsaKeyGen : Mapping := fun group test answer => do
  let p ← paramsOf mlDsaSets group
  let (pk, sk) ← noFault (MlDsa.keyGenInternal p (← getBytes test "seed"))
  compare answer "pk" pk
  compare answer "sk" sk

/-- The message `M'`: the message itself for the internal interface (KAT-5), and the binding of the context for
the external one. -/
def mlDsaMessage (group test : Json) : Check ByteArray := do
  let message ← getBytes test "message"
  if (← get String group "signatureInterface") = "internal" then return message
  let ctx ← getBytes test "context"
  noRejection (MlDsa.checkContext ctx)
  return MlDsa.formatMessage ctx message

def mlDsaSigGen : Mapping := fun group test answer => do
  let p ← paramsOf mlDsaSets group
  let sk ← getBytes test "sk"
  noRejection (MlDsa.checkSk p sk)
  let rnd ← if ← get Bool group "deterministic" then pure ⟨.replicate 32 0⟩ else getBytes test "rnd"
  compare answer "signature" (← noFault (MlDsa.signInternal p sk (← mlDsaMessage group test) rnd))

def mlDsaSigVer : Mapping := fun group test answer => do
  let p ← paramsOf mlDsaSets group
  let pk ← getBytes test "pk"
  let σ ← getBytes test "signature"
  compareVerdict answer ((MlDsa.checkPk p pk).toBool && (MlDsa.checkSig p σ).toBool
    && MlDsa.verifyInternal p pk (← mlDsaMessage group test) σ)

def slhDsaKeyGen : Mapping := fun group test answer => do
  let p ← paramsOf slhDsaSets group
  let (sk, pk) := SlhDsa.keygenInternal p (← getBytes test "skSeed") (← getBytes test "skPrf") (← getBytes test "pkSeed")
  compare answer "sk" sk
  compare answer "pk" pk

/-- As `mlDsaMessage`. -/
def slhDsaMessage (group test : Json) : Check ByteArray := do
  let message ← getBytes test "message"
  if (← get String group "signatureInterface") = "internal" then return message
  let ctx ← getBytes test "context"
  noRejection (SlhDsa.checkContext ctx)
  return SlhDsa.formatMessage ctx message

def slhDsaSigGen : Mapping := fun group test answer => do
  let p ← paramsOf slhDsaSets group
  let sk ← getBytes test "sk"
  noRejection (SlhDsa.checkSk p sk)
  let addrnd ← if ← get Bool group "deterministic" then pure none else some <$> getBytes test "additionalRandomness"
  compare answer "signature" (SlhDsa.signInternal p (← slhDsaMessage group test) sk addrnd)

def slhDsaSigVer : Mapping := fun group test answer => do
  let p ← paramsOf slhDsaSets group
  let pk ← getBytes test "pk"
  let σ ← getBytes test "signature"
  compareVerdict answer ((SlhDsa.checkPk p pk).toBool && (SlhDsa.checkSig p σ).toBool
    && SlhDsa.verifyInternal p (← slhDsaMessage group test) σ pk)

/-- The mapping of a scheme directory, by the algorithm and the mode of its lock entry. -/
def schemeMapping? : String → String → Option Mapping
  | "ML-KEM", "keyGen" => mlKemKeyGen
  | "ML-KEM", "encapDecap" => mlKemEncapDecap
  | "ML-DSA", "keyGen" => mlDsaKeyGen
  | "ML-DSA", "sigGen" => mlDsaSigGen
  | "ML-DSA", "sigVer" => mlDsaSigVer
  | "SLH-DSA", "keyGen" => slhDsaKeyGen
  | "SLH-DSA", "sigGen" => slhDsaSigGen
  | "SLH-DSA", "sigVer" => slhDsaSigVer
  | _, _ => none

/-- The mapping of a hash directory, by the algorithm of its lock entry. -/
def hashMapping? : String → Option Mapping
  | "SHA2-256" => digestMapping Hash.Sha256.digest "alternate" (alternate Hash.Sha256.digest)
  | "SHA2-512" => digestMapping Hash.Sha512.digest "alternate" (alternate Hash.Sha512.digest)
  | "SHA3-256" => digestMapping Hash.Sha3.sha3_256 "standard" fun _ => standard Hash.Sha3.sha3_256
  | "SHA3-512" => digestMapping Hash.Sha3.sha3_512 "standard" fun _ => standard Hash.Sha3.sha3_512
  | "SHAKE-128" => xofMapping 128
  | "SHAKE-256" => xofMapping 256
  | "HMAC-SHA2-256" => hmacMapping Hash.Hmac.sha256
  | "HMAC-SHA2-512" => hmacMapping Hash.Hmac.sha512
  | _ => none

/-! ## Lock file -/

structure Counts where
  inScope : Nat
  /-- In the order of `Skip.all`. -/
  skipped : List Nat
  deriving Repr, DecidableEq

def Counts.members (c : Counts) : List (String × Json) :=
  [("in_scope", toJson c.inScope),
    ("skipped", .mkObj ((Skip.all.map Skip.name).zip (c.skipped.map toJson)))]

/-- The entry of a directory in the lock file. -/
structure Entry where
  name : String
  algorithm : String
  mode : Option String
  revision : String
  source : Json
  expected : List (String × Counts)
  pullRequest : List String

/-- `counted` is false for a classification, which comes before the counts are in the lock file. -/
def readEntry (lock : Json) (name : String) (counted : Bool) : Except String Entry := do
  unless (← lock.getObjValAs? String "schema") = "sanguine.vectors/v1" && (← lock.getObjValAs? String "kind") = "acvp" do
    throw "not a lock file of schema sanguine.vectors/v1, kind acvp"
  let source ← lock.getObjVal? "source"
  let sets ← lock.getObjValAs? (List Json) "sets"
  let some set := sets.find? fun s => (s.getObjValAs? String "name").toOption = some name
    | throw s!"no entry for the directory {name}"
  let expected ← if !counted then pure [] else (← set.getObjValAs? (List Json) "expected").mapM fun e => do
    let skipped ← e.getObjVal? "skipped"
    return (← e.getObjValAs? String "parameter_set",
      { inScope := ← e.getObjValAs? Nat "in_scope", skipped := ← Skip.all.mapM fun s => skipped.getObjValAs? Nat s.name : Counts })
  let pullRequest ← set.getObjValAs? (List String) "pull_request"
  if counted then
    if let some other := pullRequest.find? fun p => (expected.lookup p).isNone then
      throw s!"{name}: {other} is in pull_request and not in expected"
  return {
    name, expected, pullRequest
    algorithm := ← set.getObjValAs? String "algorithm"
    mode := (set.getObjValAs? String "mode").toOption
    revision := ← set.getObjValAs? String "revision"
    source := .mkObj [("tag", ← source.getObjVal? "tag"), ("commit", ← source.getObjVal? "commit")] }

/-! ## Run -/

structure Request where
  dir : String
  lock : Option String := none
  full : Bool := false
  parameterSet : Option String := none
  /-- `tgId/tcId`, or the case number of a SHRINCS record. -/
  case : Option String := none
  classify : Bool := false

inductive Outcome where
  | passed
  | failed (failure : Failure)
  | skipped (reason : Skip)
  /-- In scope and not run: a classification. -/
  | counted

structure Result where
  parameterSet : String
  /-- `tg_id` and `tc_id`, or `case`. -/
  id : List (String × Nat)
  outcome : Outcome

def Result.name (c : Result) : String := "/".intercalate (c.id.map (toString ·.2))

def countIf (results : Array Result) (p : Outcome → Bool) : Nat := results.countP (p ·.outcome)
def passes (results : Array Result) : Nat := countIf results (· matches .passed)
def failures (results : Array Result) : Nat := countIf results (· matches .failed _)

def countsOf (results : Array Result) : Counts where
  inScope := countIf results (!· matches .skipped _)
  skipped := Skip.all.map fun s => countIf results fun | .skipped r => r = s | _ => false

/-- The member in which a file differs from its lock entry (KS-1). -/
def otherAlgorithm (e : Entry) (file : Json) : Option String :=
  let text (member : String) := (file.getObjValAs? String member).toOption
  if text "algorithm" ≠ some e.algorithm then some "algorithm"
  else if text "mode" ≠ e.mode then some "mode"
  else if text "revision" ≠ some e.revision then some "revision"
  else none

/-- The items of a list by a numeric member. -/
def index (items : Array Json) (member : String) : Std.HashMap Nat Json :=
  items.foldl (fun map item => match item.getObjValAs? Nat member with
    | .ok id => map.insertIfNew id item
    | .error _ => map) ∅

/-- The parameter set of a group. A hash directory has one, named after the function. -/
def parameterSetOf (e : Entry) (group : Json) : String :=
  (group.getObjValAs? String "parameterSet").toOption.getD e.algorithm

/-- A parameter set that the lock entry does not name is run, and makes the counts differ. -/
def chosen (r : Request) (e : Entry) (name : String) : Bool :=
  r.case.isSome || match r.parameterSet with
    | some only => only = name
    | none => r.full || e.pullRequest.contains name || (!r.classify && (e.expected.lookup name).isNone)

/-- Every chosen case of the two files. `answers` is `none` for a classification. -/
def results (r : Request) (e : Entry) (prompt : Json) (answers : Option Json) (run : Mapping) :
    Except String (Array Result) := do
  let differs := otherAlgorithm e prompt <|> answers.bind (otherAlgorithm e)
  let answerGroups : Std.HashMap Nat Json ← match answers with
    | some file => (index · "tgId") <$> file.getObjValAs? (Array Json) "testGroups"
    | none => pure ∅
  let mut out := #[]
  for group in ← prompt.getObjValAs? (Array Json) "testGroups" do
    let tgId ← group.getObjValAs? Nat "tgId"
    let parameterSet := parameterSetOf e group
    unless chosen r e parameterSet do continue
    let answersOf := answerGroups[tgId]?.bind fun g => (g.getObjValAs? (Array Json) "tests").toOption
    let answerOf := index (answersOf.getD #[]) "tcId"
    for test in ← group.getObjValAs? (Array Json) "tests" do
      let tcId ← test.getObjValAs? Nat "tcId"
      if r.case.any (· ≠ s!"{tgId}/{tcId}") then continue
      let outcome : Check Outcome := do
        if let some member := differs then throw (missing member)
        if let some reason ← classify e.algorithm e.mode group test then return .skipped reason
        if r.classify then return .counted
        if answersOf.isNone then throw (missing "tgId")
        let some answer := answerOf[tcId]? | throw (missing "tcId")
        run group test answer
        return .passed
      out := out.push { parameterSet, id := [("tg_id", tgId), ("tc_id", tcId)], outcome := match outcome with | .ok o => o | .error f => .failed f }
  return out

/-- The command line that runs one case again (OB-5). -/
def Request.reproduce (r : Request) (c : Result) : String :=
  s!"sanguine-spec kat --dir {r.dir}" ++ (r.lock.map (" --lock " ++ ·)).getD "" ++
    (if r.full then " --subset full" else "") ++ s!" --case {c.name}"

structure Report where
  json : Json
  pass : Bool

/-- The gate rules KG-1 to KG-3 and the report. A classification runs no case and compares no count. It fails only
on a case that has no class. A full run needs cases of every parameter set in `required`. -/
def report (r : Request) (e : Entry) (required : List String) (all : Array Result) (filesMatch : Bool := true) :
    Except String Report := do
  let expected := e.expected.map (·.1)
  let listed := if r.case.isSome then [] else expected.filter (chosen r e)
  let sets := (listed ++ (all.map (·.parameterSet)).toList).eraseDups
  if sets.isEmpty then throw s!"no case of {e.name} is selected"
  let of (name : String) := all.filter (·.parameterSet = name)
  let isRun := r.case.isNone && !r.classify
  let countsMatch := !isRun || (filesMatch && sets.all fun s => e.expected.lookup s = some (countsOf (of s)))
  let covered := !(isRun && r.full && r.parameterSet.isNone) ||
    required.all fun s => (e.expected.lookup s).any (·.inScope > 0)
  let pass := failures all = 0 && countsMatch && covered
  let setJson (name : String) : Json :=
    let counts := countsOf (of name)
    let compared := if r.classify then [("classified", .mkObj counts.members)]
      else ((e.expected.lookup name).map fun c => ("expected", Json.mkObj c.members)).toList
    .mkObj ([("profile", toJson name), ("passed", toJson (passes (of name))), ("failed", toJson (failures (of name)))] ++
      counts.members.tail ++ compared)
  let failureJson (c : Result) : Option Json := match c.outcome with
    | .failed f => some (.mkObj (c.id.map (fun (name, n) => (name, toJson n)) ++
        [("parameter_set", toJson c.parameterSet), ("reason", toJson f.reason), ("reproduce", toJson (r.reproduce c))] ++
        (f.member.map fun m => ("member", toJson m)).toList ++ (f.offset.map fun o => ("offset", toJson o)).toList))
    | _ => none
  return {
    pass
    json := .mkObj [
      ("schema", "sanguine.kat-report/v1"), ("implementation", "lean"), ("set", e.name), ("source", e.source),
      ("subset", if r.full then "full" else "pr"), ("partial", toJson (r.parameterSet.isSome || r.case.isSome)),
      ("totals", .mkObj [("passed", toJson (passes all)), ("failed", toJson (failures all)),
        ("skipped_by_scope", toJson (countsOf all).skipped.sum)]),
      ("by_parameter_set", toJson (sets.map setJson)), ("counts_match", toJson countsMatch),
      ("failures", toJson (all.filterMap failureJson)), ("result", if pass then "pass" else "fail")] }

def checkParameterSet (r : Request) (e : Entry) : Except String Unit := do
  if let some name := r.parameterSet then
    unless r.classify || (e.expected.lookup name).isSome do
      throw s!"--parameter-set {name}: not in the lock entry {e.name}"

/-- A run over the two files of an ACVP directory. -/
def evaluate (r : Request) (e : Entry) (prompt : Json) (answers : Option Json) : Except String Report := do
  let run ← match e.mode.elim (hashMapping? e.algorithm) (schemeMapping? e.algorithm), r.classify with
    | some run, _ => pure run
    | none, true => pure fun _ _ _ => return
    | none, false => throw s!"{e.name} has no mapping in this build"
  checkParameterSet r e
  report r e (e.expected.map (·.1)) (← results r e prompt answers run)

/-! ## SHRINCS trace files -/

def shrincsSets : List (String × Shrincs.Params) := [("SHRINCS", Shrincs.baseline), ("ShrincsPlusRef", Shrincs.plusRef)]

/-- The profiles that a full run needs (KG-3). -/
def shrincsProfiles : List String := ["SHRINCS", "ShrincsPlusRef"]

/-- A trace file of the manifest and the number of its records. -/
structure TraceFile where
  name : String
  records : Nat

/-- The files of the subset and the counts to expect: the member `pull_request` for the subset `pr`. -/
def readManifest (manifest : Json) (r : Request) : Except String (Entry × List TraceFile) := do
  unless (← manifest.getObjValAs? String "schema") = "sanguine.vectors/v1"
      && (← manifest.getObjValAs? String "kind") = "shrincs" do
    throw "not a manifest of schema sanguine.vectors/v1, kind shrincs"
  let mut files := []
  for file in ← manifest.getObjValAs? (List Json) "files" do
    if r.full || r.case.isSome || (← file.getObjValAs? String "tier") = "pr" then
      let path ← file.getObjValAs? String "path"
      files := files ++ [{ name := (path.splitOn "/").getLastD path, records := ← file.getObjValAs? Nat "records" }]
  let expected ← (← manifest.getObjValAs? (List Json) "expected").mapM fun e => do
    let count ← e.getObjValAs? Nat (if r.full then "in_scope" else "pull_request")
    return (← e.getObjValAs? String "parameter_set", { inScope := count, skipped := Skip.all.map fun _ => 0 : Counts })
  let expected := expected.filter (·.2.inScope > 0)
  return ({ name := "shrincs", algorithm := "SHRINCS", mode := none, revision := "", source := ← manifest.getObjVal? "source"
            expected, pullRequest := expected.map (·.1) }, files)

/-- A member that a record may leave out. -/
def optional (v : Json) (member : String) (read : Json → String → Check α) : Check (Option α) :=
  if (v.getObjVal? member).toBool then some <$> read v member else return none

/-- Runs the model on a record and compares its outputs, or the refusal or the verdict in `expect`. -/
def shrincsRecord (record : Json) : Check Unit := do
  let some p := shrincsSets.lookup (← get String record "profile") | throw (missing "profile")
  let (input, output) := (← get Json record "in", ← get Json record "out")
  let expect ← optional record "expect" (get String)
  let expected (kind : Option String) : Check Unit := do
    if expect ≠ kind then throw { reason := "mismatch", member := "expect" }
  match ← get String record "point" with
  | "shrincs.keygen" =>
    match Shrincs.checkStructure p.toLeafParams (← get Nat input "shape") (← get Nat input "depth") with
    | .error why => expected (some why.variant)
    | .ok s =>
      expected none
      let (sk, pk) := Shrincs.keygen p (← getBytes input "seed") s
      compare output "sk" sk
      compare output "pk" pk
  | "shrincs.sign" =>
    expected none
    let (sk, ctx) := (← getBytes input "sk", ← getBytes input "ctx")
    noRejection (Shrincs.checkContext ctx)
    let s ← (Shrincs.checkSk p.toLeafParams sk).mapError fun _ => { reason := "rejected" }
    let sig ← noFault <| Shrincs.sign p (← getBytes input "msg") ctx sk s (← optional input "counter" (get Nat))
      (← optional input "opt_rand" getBytes)
    compare output "sig" sig
    if (← get Nat output "stateful") ≠ (if (sig.get! 0).toNat = p.treeHeight then 0 else 1) then
      throw { reason := "mismatch", member := "stateful" }
  | "shrincs.verify" =>
    let valid := Shrincs.verify p (← getBytes input "msg") (← getBytes input "sig") (← getBytes input "ctx")
      (← getBytes input "pk")
    expected (if valid then none else some "false")
    if valid then
      if (← get Nat output "valid") ≠ 1 then throw { reason := "mismatch", member := "valid" }
  | _ => throw (missing "point")

/-- A run over the records of the trace files. Every file must have the number of records that the manifest gives. -/
def evaluateShrincs (r : Request) (e : Entry) (files : List (TraceFile × Array Json)) : Except String Report := do
  checkParameterSet r e
  let mut all := #[]
  for (_, records) in files do
    for record in records do
      let case ← record.getObjValAs? Nat "case"
      let parameterSet ← record.getObjValAs? String "profile"
      if !chosen r e parameterSet || r.case.any (· ≠ toString case) then continue
      let outcome := if r.classify then .counted else match shrincsRecord record with
        | .ok () => .passed
        | .error failure => .failed failure
      all := all.push { parameterSet, id := [("case", case)], outcome }
  report r e shrincsProfiles all (files.all fun (file, records) => records.size = file.records)

/-! ## Input of the shrincspl.us checker (RFC-0014) -/

/-- The line of `sanguine.golf-input/v1` for a record of `shrincs.verify`, or none for another point. A verdict of the model
that is not the one of the record is data, and no error. -/
def golfLine (index : Nat) (record : Json) : Except String (Option String) := do
  if (← record.getObjValAs? String "point") ≠ "shrincs.verify" then return none
  let (case, profile) := (← record.getObjValAs? Nat "case", ← record.getObjValAs? String "profile")
  let some p := shrincsSets.lookup profile | throw s!"case {case}: unknown profile {profile}"
  let input ← record.getObjVal? "in"
  let bytes (member : String) : Except String ByteArray := do
    match Trace.unhex (← input.getObjValAs? String member) with
    | some value => return value
    | none => throw s!"case {case}: {member} is not hexadecimal"
  let (pk, msg, ctx, sig) := (← bytes "pk", ← bytes "msg", ← bytes "ctx", ← bytes "sig")
  let reference ← match record.getObjVal? "expect" with
    | .ok expect => if expect == "false" then pure 0 else throw s!"case {case}: unknown verdict"
    | .error _ => (← record.getObjVal? "out").getObjValAs? Nat "valid"
  let model := if Shrincs.verify p msg sig ctx pk then 1 else 0
  return some <| s!"\{\"schema\":\"sanguine.golf-input/v1\",\"index\":{index},\"case\":{case},\"profile\":\"{profile}\""
    ++ s!",\"pk\":\"{Trace.hex pk}\",\"msg\":\"{Trace.hex msg}\",\"ctx\":\"{Trace.hex ctx}\",\"sig\":\"{Trace.hex sig}\""
    ++ s!",\"reference\":{reference},\"model\":{model},\"compressions\":{Shrincs.Cost.verify p msg sig ctx pk}}"

end Sanguine.Trace.Kat
