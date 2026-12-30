import Lean.Data.Json
import Sanguine.Trace.Gen

/-! The differential plan `vectors/fuzz.plan.json` of RFC-0016. -/

namespace Sanguine.Trace.Plan
open Lean (Json)

/-- A file to generate. -/
structure Job where
  suite : String
  seed : ByteArray
  count : Nat

/-- `<suite>.<first eight hexadecimal digits of the seed>.ndjson` -/
def Job.file (j : Job) : String := s!"{j.suite}.{(hex j.seed).take 8}.ndjson"

/-- The jobs of a tier: per suite the fixed seeds, then the fresh ones. The number of fresh seeds is that of
the tier, or 0 for the fixed seeds alone. -/
def jobs (text tier : String) (fresh : List ByteArray) : Except String (List Job) := do
  let plan ← Json.parse text
  unless (← plan.getObjValAs? String "schema") = "sanguine.vectors/v1" && (← plan.getObjValAs? String "kind") = "fuzz" do
    throw "not a plan of schema sanguine.vectors/v1, kind fuzz"
  let wanted ← (← plan.getObjVal? "fresh").getObjValAs? Nat tier
  unless fresh.isEmpty || fresh.length = wanted do throw s!"tier {tier} takes {wanted} fresh seeds, not {fresh.length}"
  let jobs ← (← (← plan.getObjVal? "suites").getArr?).toList.mapM fun entry => do
    let suite ← entry.getObjValAs? String "suite"
    unless (script suite 0).isSome do throw s!"suite {suite} is not implemented yet"
    let count ← (← entry.getObjVal? "cases").getObjValAs? Nat tier
    let fixed ← (← entry.getObjValAs? (List String) "seeds").mapM fun s =>
      match unhex s with
      | some seed => if 4 ≤ seed.size ∧ seed.size ≤ 64 then .ok seed else .error s!"suite {suite}: seed {s} is not of 4 to 64 bytes"
      | none => .error s!"suite {suite}: seed {s} is not hexadecimal"
    return (fixed ++ fresh).map fun seed => ({ suite, seed, count } : Job)
  let jobs := jobs.flatten
  unless (jobs.map (·.file)).Nodup do throw "two seeds of a suite give one file name"
  return jobs

end Sanguine.Trace.Plan
