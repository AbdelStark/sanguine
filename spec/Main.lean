import Sanguine

/-! `sanguine-spec`: results on standard output, diagnostics on standard error.
Exit codes: 0 completed, 1 a model-level check failed, 2 usage error or unreadable input. -/

/-- Both zeta tables as one JSON object, in index order. -/
def zetasJson : String :=
  s!"\{\"q3329\": {Sanguine.Ring.zetas3329.toList}, \"q8380417\": {Sanguine.Ring.zetas8380417.toList}}"

/-! `spec.ntt.zeta_tables` -/
#guard zetasJson.startsWith "{\"q3329\": [1, 1729, 2580, 3289, 2642, 630, 1897, 848, 1062, "
#guard (zetasJson.splitOn "], \"q8380417\": [")[1]!.startsWith
  "1, 4808194, 3765607, 3761513, 5178923, 5496691, 5234739, 5178987, 7778734, "

def zetas (args : List String) : IO UInt32 := do
  unless args.isEmpty do
    IO.eprintln "usage: sanguine-spec zetas"
    return 2
  IO.println zetasJson
  return 0

/-- The subcommands of RFC-0015. One without an action is not implemented yet. -/
def subcommands : List (String × Option (List String → IO UInt32)) :=
  [("gen", none), ("golden", none), ("kat", none), ("zetas", some zetas), ("cost", none)]

def run (args : List String) : IO UInt32 := do
  match args.head?.bind (subcommands.lookup ·) with
  | some (some action) => action args.tail
  | some none =>
    IO.eprintln s!"sanguine-spec: {args.headD ""} is not implemented yet"
    return 2
  | none =>
    IO.eprintln s!"usage: sanguine-spec {"|".intercalate (subcommands.map (·.1))} [ARGUMENTS]"
    return 2

def main (args : List String) : IO UInt32 := do
  try run args
  catch e =>
    IO.eprintln s!"sanguine-spec: {e}"
    return 2
