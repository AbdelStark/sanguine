import Sanguine

/-! `sanguine-spec`: results on standard output, diagnostics on standard error.
Exit codes: 0 completed, 1 a model-level check failed, 2 usage error or unreadable input. -/

/-- The subcommands of RFC-0015. One without an action is not implemented yet. -/
def subcommands : List (String × Option (List String → IO UInt32)) :=
  [("gen", none), ("golden", none), ("kat", none), ("zetas", none), ("cost", none)]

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
