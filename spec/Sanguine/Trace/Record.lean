import Sanguine.Basic
import Sanguine.Trace.Catalogue

/-! Trace records in canonical form: rules TR-1 to TR-5 of RFC-0016. -/

namespace Sanguine.Trace

/-- Lower-case hexadecimal. -/
def hex (bytes : ByteArray) : String :=
  let digit (n : UInt8) : Char := Char.ofNat (n.toNat + if n < 10 then 48 else 87)
  bytes.foldl (fun out b => (out.push (digit (b >>> 4))).push (digit (b &&& 15))) ""

private def digit? (c : Char) : Option UInt8 :=
  if '0' ≤ c ∧ c ≤ '9' then some (c.toNat - 48).toUInt8
  else if 'a' ≤ c ∧ c ≤ 'f' then some (c.toNat - 87).toUInt8
  else if 'A' ≤ c ∧ c ≤ 'F' then some (c.toNat - 55).toUInt8
  else none

/-- The bytes of a hexadecimal string of even length. -/
def unhex (s : String) : Option ByteArray :=
  let rec go : List Char → ByteArray → Option ByteArray
    | [], out => some out
    | [_], _ => none
    | hi :: lo :: rest, out => do go rest (out.push ((← digit? hi) * 16 + (← digit? lo)))
  go s.toList .empty

inductive Value where
  | bytes (value : ByteArray)
  | integer (value : Nat)
  | token (word : String)

/-- The answer of a negative case. -/
inductive Expect where
  | invalid
  | rejection (reason : Rejection)

def suites : List String := ["hash", "ntt", "mlkem", "mldsa", "slhdsa", "shrincs", "signer"]

structure Record where
  suite : String
  case : Nat
  point : String
  profile : Option String := none
  input : List (String × Value)
  output : List (String × Value) := []
  expect : Option Expect := none
  seed : Option ByteArray := none

private def Value.fits : Value → Kind → Bool
  | .bytes _, .bytes => true
  | .integer n, .integer => n < 2 ^ 53
  | .token word, .token words => words.contains word
  | _, _ => false

/-- Rule TR-5: the members are those of the catalogue, each at most once and of the right kind. -/
private def check (point : String) (members : List Member) (values : List (String × Value)) : Except String Unit := do
  for (name, value) in values do
    let some member := members.find? (·.name = name) | throw s!"{point}: unknown member {name}"
    unless value.fits member.kind do throw s!"{point}: wrong value for member {name}"
    unless values.countP (·.1 = name) = 1 do throw s!"{point}: repeated member {name}"
  for member in members do
    unless member.optional || values.any (·.1 = member.name) do throw s!"{point}: missing member {member.name}"

/-- Rules TR-3 and TR-4. No name or token needs an escape. -/
private def object (values : List (String × Value)) : String :=
  let member : String × Value → String
    | (name, .bytes value) => s!"\"{name}\":\"{hex value}\""
    | (name, .integer value) => s!"\"{name}\":{value}"
    | (name, .token word) => s!"\"{name}\":\"{word}\""
  "{" ++ ",".intercalate ((values.mergeSort fun a b => a.1 ≤ b.1).map member) ++ "}"

/-- The line for a record, without its line feed. A record that the catalogue does not allow is an error. -/
def Record.line (r : Record) : Except String String := do
  let some point := catalogue.find? (·.name = r.point) | throw s!"unknown trace point {r.point}"
  unless suites.contains r.suite do throw s!"unknown suite {r.suite}"
  match r.profile with
  | none => if point.profile then throw s!"{r.point}: missing profile"
  | some name =>
    unless (profiles.any (·.name = name)) || (name.startsWith "TOY-" && name.all fun c => c.isAlphanum || c = '-') do
      throw s!"unknown profile {name}"
  check r.point point.input r.input
  match r.expect with
  | none => check r.point point.output r.output
  | some _ => unless r.output.isEmpty do throw s!"{r.point}: a negative record has an output"
  if let some seed := r.seed then if seed.isEmpty then throw "empty seed"
  let text (name : String) (value : Option String) : String := (value.map (s!",\"{name}\":\"{·}\"")).getD ""
  let expect := r.expect.map fun
    | .invalid => "false"
    | .rejection reason => reason.variant
  return s!"\{\"v\":1,\"suite\":\"{r.suite}\",\"case\":{r.case},\"point\":\"{r.point}\"" ++ text "profile" r.profile
    ++ s!",\"in\":{object r.input},\"out\":{object r.output}" ++ text "expect" expect ++ text "seed" (r.seed.map hex)
    ++ "}"

/-- The token of an operation at `marrow.draws`. -/
def opToken : Op → String
  | .keygen => "keygen"
  | .transfuse => "transfuse"
  | .absorb => "absorb"
  | .seal => "seal"
  | .sealDeterministic => "seal_deterministic"
  | .verify => "verify"
  | .keygenVein => "keygen_vein"
  | .sealVeinStateful => "seal_vein_stateful"
  | .sealVeinStateless => "seal_vein_stateless"

/-- Eight bytes per draw: the purpose code and the length, 32 bits each, big-endian. -/
def encodeDraws (draws : List (Purpose × Nat)) : ByteArray :=
  draws.foldl (fun out (purpose, length) => out ++ toBytesBE purpose.code 4 ++ toBytesBE length 4) .empty

def drawsRecord (suite : String) (case : Nat) (op : Op) (profile : Profile) : Record :=
  { suite, case, point := "marrow.draws", profile := some profile.name
    input := [("op", .token (opToken op))], output := [("draws", .bytes (encodeDraws (schedule op profile)))] }

/-! Canonical form, against literal lines. -/

private def sample : Record :=
  { suite := "mlkem", case := 17, point := "ntt.3329.forward", profile := some "ML-KEM-768"
    input := [("f", .bytes ⟨#[0x0a, 0xff]⟩)], output := [("f_hat", .bytes .empty)] }

private def writes (r : Record) (line : String) : Bool := r.line.toOption = some line

private def refuses (r : Record) : Bool := !r.line.toBool

#guard writes sample
  "{\"v\":1,\"suite\":\"mlkem\",\"case\":17,\"point\":\"ntt.3329.forward\",\"profile\":\"ML-KEM-768\",\"in\":{\"f\":\"0aff\"},\"out\":{\"f_hat\":\"\"}}"
#guard writes
  { suite := "mldsa", case := 0, point := "mldsa.verify", profile := some "ML-DSA-44", expect := some .invalid
    input := [("sig", .bytes ⟨#[3]⟩), ("pk", .bytes ⟨#[1]⟩), ("m", .bytes ⟨#[2]⟩)], seed := some ⟨#[0xab]⟩ }
  "{\"v\":1,\"suite\":\"mldsa\",\"case\":0,\"point\":\"mldsa.verify\",\"profile\":\"ML-DSA-44\",\"in\":{\"m\":\"02\",\"pk\":\"01\",\"sig\":\"03\"},\"out\":{},\"expect\":\"false\",\"seed\":\"ab\"}"
#guard writes
  { suite := "mlkem", case := 1, point := "mlkem.encaps", profile := some "ML-KEM-512"
    input := [("ek", .bytes .empty), ("m", .bytes .empty)], expect := some (.rejection (.publicKeyLength 0 800)) }
  "{\"v\":1,\"suite\":\"mlkem\",\"case\":1,\"point\":\"mlkem.encaps\",\"profile\":\"ML-KEM-512\",\"in\":{\"ek\":\"\",\"m\":\"\"},\"out\":{},\"expect\":\"PublicKeyLength\"}"
#guard writes
  { suite := "hash", case := 2, point := "hash.shake.squeeze", output := [("out", .bytes ⟨#[7]⟩)]
    input := [("total", .integer 1), ("data", .bytes .empty), ("bits", .integer 128), ("first", .integer 0)] }
  "{\"v\":1,\"suite\":\"hash\",\"case\":2,\"point\":\"hash.shake.squeeze\",\"in\":{\"bits\":128,\"data\":\"\",\"first\":0,\"total\":1},\"out\":{\"out\":\"07\"}}"

/-! Records that the catalogue does not allow. -/

#guard refuses { sample with point := "ntt.3329.backward" }
#guard refuses { sample with suite := "kem" }
#guard refuses { sample with profile := some "ML-KEM-769" }
#guard refuses { sample with input := [] }
#guard refuses { sample with input := sample.input ++ sample.input }
#guard refuses { sample with input := ("g", .bytes .empty) :: sample.input }
#guard refuses { sample with input := [("f", .integer 1)] }
#guard refuses { sample with expect := some .invalid }
#guard refuses { sample with seed := some .empty }
#guard refuses { sample with point := "mlkem.kpke.decrypt", profile := none }
#guard refuses
  { suite := "mlkem", case := 0, point := "marrow.draws", profile := some "SHRINCS", output := [("draws", .bytes .empty)]
    input := [("op", .token "open")] }
#guard refuses
  { suite := "mlkem", case := 0, point := "mlkem.sample_cbd", output := [("f", .bytes .empty)]
    input := [("b", .bytes .empty), ("eta", .integer (2 ^ 53))] }

/-! The draw schedule. -/

private def draws (op : Op) (name : String) : Option String :=
  (profiles.find? (·.name = name)).map fun p => hex (encodeDraws (schedule op p))

#guard draws .keygen "ML-KEM-768" = some "00000001000000200000000200000020"
#guard draws .keygen "SLH-DSA-SHA2-192s" = some "000000060000001800000007000000180000000800000018"
#guard draws .absorb "ML-KEM-768" = some ""
#guard draws .sealVeinStateless "SHRINCS" = some "0000000b00000010"
#guard [Op.keygen, .transfuse, .absorb, .seal, .sealDeterministic, .verify, .keygenVein, .sealVeinStateful,
  .sealVeinStateless].all fun op => profiles.all fun p => (drawsRecord "mlkem" 0 op p).line.toBool

#guard unhex "0aFf" = some ⟨#[0x0a, 0xff]⟩ && unhex "" = some .empty && unhex "abc" = none && unhex "0g" = none

end Sanguine.Trace
