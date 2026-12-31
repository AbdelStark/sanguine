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

/-- A usage error: a message on standard error and exit code 2. -/
def refuse (message : String) : IO UInt32 := do
  IO.eprintln s!"sanguine-spec: {message}"
  return 2

/-- Pairs each option with its value. Only `--fresh` may occur more than once. -/
def parseOptions (allowed : List String) : List String → Except String (List (String × String))
  | [] => .ok []
  | [name] => .error (if allowed.contains name then s!"{name} needs a value" else s!"unknown argument {name}")
  | name :: value :: rest => do
    unless allowed.contains name do throw s!"unknown argument {name}"
    let options ← parseOptions allowed rest
    if name ≠ "--fresh" && (options.lookup name).isSome then throw s!"{name} is given twice"
    return (name, value) :: options

def required (options : List (String × String)) (name : String) : Except String String :=
  match options.lookup name with
  | some value => .ok value
  | none => .error s!"{name} is missing"

def parseSeed (name value : String) : Except String ByteArray :=
  match Sanguine.Trace.unhex value with
  | some seed =>
    if 1 ≤ seed.size ∧ seed.size ≤ 64 then .ok seed else .error s!"{name} takes 1 to 64 bytes of hexadecimal"
  | none => .error s!"{name} takes 1 to 64 bytes of hexadecimal"

/-- The two forms of `gen`. -/
inductive GenRequest where
  | suite (name : String) (seed : ByteArray) (count : Nat)
  | plan (file tier out : String) (fresh : List ByteArray)

def parseGen (args : List String) : Except String GenRequest := do
  if args.contains "--plan" then
    let options ← parseOptions ["--plan", "--tier", "--out", "--fresh"] args
    let tier ← required options "--tier"
    unless ["pr", "nightly"].contains tier do throw "--tier takes pr or nightly"
    let fresh ← (options.filter (·.1 = "--fresh")).mapM fun (name, value) => parseSeed name value
    return .plan (← required options "--plan") tier (← required options "--out") fresh
  else
    let options ← parseOptions ["--suite", "--seed", "--count"] args
    let suite ← required options "--suite"
    unless Sanguine.Trace.suites.contains suite do throw s!"unknown suite {suite}"
    let seed ← parseSeed "--seed" (← required options "--seed")
    let count ← required options "--count"
    match count.toNat? with
    | some n => return .suite suite seed n
    | none => throw "--count takes a decimal number"

/-- Writes cases 0 to `count - 1`. Exit code 1 if a model returns a fault. -/
def writeCases (out : IO.FS.Stream) (suite : String) (seed : ByteArray) (count : Nat) : IO UInt32 := do
  for case in [0:count] do
    match Sanguine.Trace.genCase suite seed case with
    | .ok lines => for line in lines do out.putStrLn line
    | .error message =>
      IO.eprintln s!"sanguine-spec: gen: {message}"
      return 1
  return 0

def gen (args : List String) : IO UInt32 := do
  match parseGen args with
  | .error message => refuse message
  | .ok (.suite name seed count) =>
    if (Sanguine.Trace.script name 0).isNone then return ← refuse s!"suite {name} is not implemented yet"
    writeCases (← IO.getStdout) name seed count
  | .ok (.plan file tier out fresh) =>
    match Sanguine.Trace.Plan.jobs (← IO.FS.readFile file) tier fresh with
    | .error message => refuse s!"{file}: {message}"
    | .ok jobs =>
      IO.FS.createDirAll out
      for job in jobs do
        let code ← IO.FS.withFile (System.FilePath.mk out / job.file) .write fun handle =>
          writeCases (.ofHandle handle) job.suite job.seed job.count
        if code ≠ 0 then return code
        IO.println s!"{job.file}: {job.count} cases"
      return 0

def golden (args : List String) : IO UInt32 :=
  match parseOptions ["--out"] args >>= (required · "--out") with
  | .error message => refuse message
  | .ok dir => do
    match Sanguine.Trace.Golden.contents () with
    | .error message =>
      IO.eprintln s!"sanguine-spec: golden: {message}"
      return 1
    | .ok files =>
      IO.FS.createDirAll dir
      for (name, text) in files do
        IO.FS.writeFile (System.FilePath.mk dir / name) text
        IO.println s!"{name}: {text.utf8ByteSize} bytes"
      return 0

def parseKat (args : List String) : Except String Sanguine.Trace.Kat.Request := do
  let options ← parseOptions ["--dir", "--lock", "--subset", "--parameter-set", "--case"] (args.erase "--classify")
  let subset := (options.lookup "--subset").getD "pr"
  unless ["pr", "full"].contains subset do throw "--subset takes pr or full"
  return {
    dir := ← required options "--dir", lock := options.lookup "--lock", full := subset = "full"
    parameterSet := options.lookup "--parameter-set", case := options.lookup "--case", classify := args.contains "--classify" }

/-- Writes the report. Exit code 1 if a gate rule does not hold. -/
def kat (args : List String) : IO UInt32 := do
  let readJson (path : System.FilePath) : IO Lean.Json := do
    match Lean.Json.parse (← IO.FS.readFile path) with
    | .ok json => return json
    | .error message => throw <| .userError s!"{path}: malformed JSON: {message}"
  match parseKat args with
  | .error message => refuse message
  | .ok request =>
    let dir : System.FilePath := request.dir
    unless ← dir.isDir do return ← refuse s!"{dir} is not a directory"
    let some name := (request.dir.splitOn "/").filter (· ≠ "") |>.getLast? | refuse s!"{dir} is not a vector directory"
    let finish (evaluated : Except String Sanguine.Trace.Kat.Report) : IO UInt32 := do
      match evaluated with
      | .error message => refuse s!"{dir}: {message}"
      | .ok report =>
        IO.println report.json.compress
        IO.eprintln s!"sanguine-spec: kat: {name}: {if report.pass then "pass" else "fail"}"
        return if report.pass then 0 else 1
    if name = "shrincs" then
      let lock := request.lock.getD (dir / "manifest.json").toString
      match Sanguine.Trace.Kat.readManifest (← readJson lock) request with
      | .error message => return ← refuse s!"{lock}: {message}"
      | .ok (entry, files) =>
        let files ← files.mapM fun file => do
          let lines := (← IO.FS.lines (dir / file.name))
          return (file, ← lines.mapM fun line => IO.ofExcept (Lean.Json.parse line))
        return ← finish (Sanguine.Trace.Kat.evaluateShrincs request entry files)
    let lock := request.lock.getD "vectors/acvp.lock.json"
    match Sanguine.Trace.Kat.readEntry (← readJson lock) name (counted := !request.classify) with
    | .error message => refuse s!"{lock}: {message}"
    | .ok entry =>
      let prompt ← readJson (dir / "prompt.json")
      let answers ← if request.classify then pure none else some <$> readJson (dir / "expectedResults.json")
      finish (Sanguine.Trace.Kat.evaluate request entry prompt answers)

/-- Reads the whole input before it writes the first line. -/
def cost (args : List String) : IO UInt32 :=
  match parseOptions ["--in"] args >>= (required · "--in") with
  | .error message => refuse message
  | .ok file => do
    let mut lines := #[]
    for (text, number) in (← IO.FS.lines file).toList.zipIdx 1 do
      match Lean.Json.parse text >>= Sanguine.Trace.Kat.golfLine lines.size with
      | .error message => return ← refuse s!"{file}: line {number}: {message}"
      | .ok line => lines := lines ++ line.toArray
    for line in lines do IO.println line
    return 0

def zetas (args : List String) : IO UInt32 := do
  unless args.isEmpty do
    IO.eprintln "usage: sanguine-spec zetas"
    return 2
  IO.println zetasJson
  return 0

/-- The subcommands of RFC-0015. -/
def subcommands : List (String × (List String → IO UInt32)) :=
  [("gen", gen), ("golden", golden), ("kat", kat), ("zetas", zetas), ("cost", cost)]

def run (args : List String) : IO UInt32 := do
  match args.head?.bind (subcommands.lookup ·) with
  | some action => action args.tail
  | none =>
    IO.eprintln s!"usage: sanguine-spec {"|".intercalate (subcommands.map (·.1))} [ARGUMENTS]"
    return 2

def main (args : List String) : IO UInt32 := do
  try run args
  catch e =>
    IO.eprintln s!"sanguine-spec: {e}"
    return 2
