import Sanguine.Trace.Gen

/-! The golden set of RFC-0016. It is a function of this source tree: seeded cases take their seed from the
constant below. A suite is a function and not a constant, because a program computes its constants at every start. -/

namespace Sanguine.Trace.Golden
open Sanguine.Ring

private def seed : ByteArray := "golden".toUTF8

private def fill (size : Nat) (byte : UInt8) : ByteArray := ⟨Array.replicate size byte⟩

private def number (suite : String) (cases : List (List Record)) : List Record :=
  (cases.zipIdx.map fun (records, i) => place suite i records).flatten

/-- Boundary states and blocks, outputs around the rate in two parts, and seeded states. -/
def hash (_ : Unit) : List Record :=
  let compressions (state block : UInt8) : List Record :=
    [sha256Compress (fill 32 state) (fill 64 block), sha512Compress (fill 64 state) (fill 128 block),
      keccakF1600 (fill 200 state)]
  let squeezes (bits : Nat) : List Record :=
    let r := Hash.Shake.rate bits
    [shakeSqueeze bits .empty 0 0, shakeSqueeze bits .empty 32 0, shakeSqueeze bits (fill 1 0xa3) (r - 1) 1,
      shakeSqueeze bits (fill (r - 1) 0xa3) r r, shakeSqueeze bits (fill r 0xa3) (r + 1) (r - 1),
      shakeSqueeze bits (fill 5 0xa3) (2 * r + 1) (r + 1)]
  let boundary := [compressions 0 0, compressions 0 0xff, compressions 0xff 0xff, squeezes 128, squeezes 256]
  let seeded := (List.range 3).map fun i => runCase "hash" seed (boundary.length + i) do
    return [sha256Compress (← take 32) (← take 64), sha512Compress (← take 64) (← take 128),
      keccakF1600 (← take 200)]
  number "hash" (boundary ++ seeded)

/-- Zero, all `q - 1`, four basis polynomials and two seeded cases, at the five kernels. -/
def ntt (_ : Unit) : List Record :=
  let constant (q : Nat) [NeZero q] (c : Fin q) : Blk q 8 := .ofFn 8 fun _ => c
  let basis (q : Nat) [NeZero q] (i : Nat) : Blk q 8 := .ofFn 8 fun j => if j = i then 1 else 0
  let last := constant 3329 (-1)
  let boundary := kernels (.zero 8) last (.zero 8) :: kernels last last (constant 8380417 (-1))
    :: [0, 1, 2, 255].map fun i => kernels (basis 3329 i) (basis 3329 1) (basis 8380417 i)
  let seeded := (List.range 2).map fun i => runCase "ntt" seed (boundary.length + i) nttScript
  number "ntt" (boundary ++ seeded)

/-- Every parameter set end to end, then the five refused inputs, on the smallest set. -/
def mlkem (_ : Unit) : Except Fault (List Record) := do
  let flows ← (mlKemSets.zipIdx).mapM fun (s, i) => runCase "mlkem" seed i (mlKemScript s)
  let some s := mlKemSets.head? | return []
  let p := s.params
  let m := fill 32 3
  let (ek, dk) ← MlKem.keyGenInternal p (fill 32 1) (fill 32 2)
  let (_, c) ← MlKem.encapsInternal p ek m
  let hash := 768 * p.k + 32
  -- Coefficient 5 is the high half of bytes 6 to 8; 3329 is 0xd01.
  let unreduced := (ek.set! 7 (ek.get! 7 % 16 + 0x10)).set! 8 0xd0
  let refused ← [mlKemEncaps s (ek.extract 0 (ek.size - 1)) m, mlKemEncaps s unreduced m,
    mlKemDecaps s (dk.extract 0 (dk.size - 1)) c, mlKemDecaps s (dk.set! hash (dk.get! hash ^^^ 1)) c,
    mlKemDecaps s dk (c.extract 0 (c.size - 1))].mapM id
  return number "mlkem" (flows ++ refused.map fun r => [r])

/-- Every parameter set end to end, the rounding functions around their borders, then two refused inputs on the smallest
set. The altered signatures of the first cases are the negative records with `false`. -/
def mldsa (_ : Unit) : Except Fault (List Record) := do
  let flows ← (mlDsaSets.zipIdx).mapM fun ((name, p), i) => runCase "mldsa" seed i (mlDsaScript name p i)
  let borders := mlDsaSets.map fun (name, p) => mlDsaBorders name p (fill 64 1)
  let some (name, p) := mlDsaSets.head? | return []
  let (pk, sk) ← MlDsa.keyGenInternal p (fill 32 1)
  let m := fill 32 3
  let sig ← MlDsa.signInternal p sk m (fill 32 0)
  let refused := [mlDsaVerify name p (pk.extract 0 (pk.size - 1)) m sig, mlDsaVerify name p pk m (sig.extract 0 (sig.size - 1))]
  return number "mldsa" (flows ++ borders ++ refused.map fun r => [r])

/-- `List.map` with a task for each element. -/
private def parallel (list : List α) (f : α → β) : List β := (list.map fun x => Task.spawn fun _ => f x).map Task.get

/-- One key pair and one signature for each set. `offset` is the number of the first case. Two sets that differ only in
the family, and two sets that differ only in `n`, do not agree on `addrnd`. -/
private def slhSets (offset : Nat) (size : String) : List (List Record) :=
  let sets := slhDsaSets.filter (·.1.endsWith size)
  parallel sets.zipIdx fun ((name, p), i) => runCase "slhdsa" seed (offset + i) do
    let (skSeed, skPrf, pkSeed) := (← take p.n, ← take p.n, ← take p.n)
    let addrnd ← take p.n
    let m ← take (← below 65)
    return slhEndToEnd name p skSeed skPrf pkSeed m (if (i + i / 2) % 2 = 0 then some addrnd else none)

/-- The test-only records, each with a case after the boundary cases of the suite, then the `f` sets, then two inputs that
the facade refuses, so they have the name of a profile, and a chain without a step and a whole chain. -/
def slhdsa (_ : Unit) : List Record :=
  let toys := (SlhDsa.toySets.zipIdx).map fun ((name, p), i) => runCase "slhdsa" seed i (slhDsaScript name p (24 + i))
  let fast := slhSets toys.length "f"
  let refused := slhDsaSets.filter (·.1 == "SLH-DSA-SHA2-128f") |>.flatMap fun (name, p) =>
    let (pk, m, sig) := (fill (2 * p.n) 1, fill 5 4, fill p.sigLen 5)
    [[slhVerify name p (pk.extract 0 (pk.size - 1)) m sig], [slhVerify name p pk m (sig.extract 0 (sig.size - 1))]]
  let chains := SlhDsa.toySets.map fun (name, p) =>
    let adrs : SlhDsa.Address := ({ layer := 1, tree := 5 } : SlhDsa.Address).withKeyPair .wotsHash 6 |>.withChain 7
    [0, 2 ^ p.lgW - 1].map fun steps => slhChain name p (fill p.n 1) 0 steps (fill p.n 2) adrs
  number "slhdsa" (toys ++ fast ++ refused ++ chains)

/-- The `s` sets, and the records of the stateless part of the two SHRINCS profiles. -/
def slhdsaSlow (_ : Unit) : List Record :=
  let small := slhSets 0 "s"
  let stateless := ([("SHRINCS", .shrincsStateless), ("ShrincsPlusRef", .contractReference)] : List (String × SlhDsa.Params))
  let stateless := parallel stateless fun (name, p) => [slhSignature name p (fill p.n 1) (fill p.n 2) (fill p.n 3) (fill 32 4) none]
  number "slhdsa" (small ++ stateless)

/-- Both shapes at depth 1 and at a small depth, with the first and the last counter, then the counter after the last one
and no counter; the leaf selection at the ends of its range; the negative records, and the draws. -/
def shrincs (_ : Unit) : Except Fault (List Record) := do
  let (name, p) := ("SHRINCS", Shrincs.baseline)
  let (msg, ctx) := ("message".toUTF8, "context".toUTF8)
  let on (counter : Option Nat) : ShrincsRequest := { msg, ctx, counter }
  let flows ← [
    (Shrincs.Structure.unbalanced 1, [on (some 0), on (some 1)]),
    (.balanced 1, [{ on (some 0) with msg := .empty, ctx := .empty }, on (some 1)]),
    (.balanced 5, [on (some 31), { on (some 0) with ctx := fill 255 9 }]),
    (.unbalanced 5, [on (some 0), on (some 5), { on (some 6) with optRand := some (fill 16 8) }, on none])].zipIdx.mapM
      fun ((s, requests), i) => shrincsFlow name p (fill 48 (i + 1).toUInt8) s requests
  let selected := ([.unbalanced 1, .unbalanced 255, .balanced 1, .balanced 32] : List Shrincs.Structure).map fun s =>
    let leaves := Shrincs.capacity s
    [0, leaves - 1, leaves, 2 ^ 32, 2 ^ 64 - 1].eraseDups.map (shrincsLeafSelect name p s)
  let s : Shrincs.Structure := .unbalanced 2
  let (sk, pk) := Shrincs.keygen p (fill 48 9) s
  let (_, signed) ← shrincsSign name p sk s (on (some 1))
  let (leaf, sig) := (signed.leaf.getD ⟨0, 0⟩, signed.sig)
  let (digest, tree) := shrincsOpen p sk (on (some 1)) leaf sig
  -- The smallest valid counter is not 0 here, so counter 0 is not valid.
  let tree := (tree.set! 0 0).set! 1 0
  let refused := [shrincsVerify name p pk msg .empty sig, shrincsVerify name p pk msg ctx (sig.set! 0 255),
    shrincsVerify name p pk msg ctx (sig.push 0), shrincsVerify name p pk msg ctx (sig.extract 0 547),
    shrincsVerify name p pk msg ctx (fill 5778 255), shrincsVerify name p (pk.extract 0 47) msg ctx sig,
    shrincsVerify name p pk msg (fill 256 9) sig,
    shrincsWotscPkFromSig name p (pk.extract 0 16) digest leaf (tree.extract 0 (2 + p.chainsLen)),
    shrincsFxmssPkFromSig name p (pk.extract 0 16) digest leaf tree]
    ++ [(0, 0), (0, 256), (1, 0), (1, 33)].map fun (shape, depth) => shrincsKeygen name p (fill 48 9) shape depth
  return number "shrincs" (flows ++ selected ++ refused.map (fun r => [r])
    ++ [[Op.keygenVein, .sealVeinStateful, .sealVeinStateless].flatMap (marrowDraws name)])

/-- `ShrincsPlusRef` at every point of the baseline. The first key has the seed and the structure of the first one in
`shrincs`, so the two differ in the stateless root alone. -/
private def shrincsPlusRef (_ : Unit) : Except Fault (List (List Record)) := do
  let (name, p) := ("ShrincsPlusRef", Shrincs.plusRef)
  let (msg, ctx) := ("message".toUTF8, "context".toUTF8)
  let on (counter : Option Nat) : ShrincsRequest := { msg, ctx, counter }
  let flows := parallel [
    (Shrincs.Structure.unbalanced 1, 1, [on (some 0), on (some 1), { on (some 2) with optRand := some (fill 16 8) }]),
    (.balanced 5, 3, [on (some 0), on (some 31), { on none with msg := .empty, ctx := .empty }])]
    fun (s, byte, requests) => shrincsFlow name p (fill 48 byte) s requests
  return (← flows.mapM id) ++ [[0, 1, 2].map (shrincsLeafSelect name p (.unbalanced 1)),
    [Op.keygenVein, .sealVeinStateful, .sealVeinStateless].flatMap (marrowDraws name)]

/-- The longest signatures, and more stateless ones, then the other profile. -/
def shrincsSlow (_ : Unit) : Except Fault (List Record) := do
  let (name, p) := ("SHRINCS", Shrincs.baseline)
  let requests (counters : List Nat) : List ShrincsRequest :=
    counters.map (fun c => { msg := fill 32 c.toUInt8, ctx := .empty, counter := some c })
      ++ [{ msg := fill 10000 7, ctx := fill 255 6, counter := none, optRand := some (fill 16 5) }]
  let flows := parallel [(Shrincs.Structure.unbalanced 255, requests [0, 127, 254, 255, 256]), (.balanced 9, requests [0, 511, 512])]
    fun (s, requests) => shrincsFlow name p (fill 48 s.depth.toUInt8) s requests
  return number "shrincs" ((← flows.mapM id) ++ (← shrincsPlusRef ()))

def signer (_ : Unit) : List Record :=
  let msg := "message".toUTF8
  let on (k : Nat) (actions : List Action) : List (Option (Nat × Action)) := actions.map fun a => some (k, a)
  let script (shapes : List Shrincs.Structure) (events : List (Option (Nat × Action))) : List Record :=
    signerScript (shapes.toArray.mapIdx fun i shape => ⟨fill 48 (i + 1).toUInt8, shape⟩) events
  number "signer" [
    -- A lost key stays known: it cannot start again at counter 0.
    script [.balanced 2] (on 0 [.enroll, .request msg, .lose, .enroll, .request msg]),
    -- Every leaf, then the stateless path.
    script [.unbalanced 2] (on 0 [.enroll, .request msg, .request .empty, .request msg, .request msg]),
    -- A write failure at a reservation.
    script [.balanced 2] (on 0 [.enroll] ++ [none] ++ on 0 [.request msg, .request msg]),
    -- A write failure at an enrolment.
    script [.balanced 2] ([none] ++ on 0 [.enroll, .request msg, .enroll, .request msg]),
    -- Forward, backward and to the capacity.
    script [.balanced 4] (on 0 [.enroll, .seek 7, .request msg, .seek 3, .seek 16, .request msg]),
    script [.unbalanced 1] (on 0 [.enroll, .exhaust, .enroll, .request msg]),
    -- Two keys do not share a counter.
    script [.balanced 1, .unbalanced 3] (on 0 [.enroll] ++ on 1 [.enroll] ++ on 0 [.request msg]
      ++ on 1 [.request msg, .markUncertain, .request msg] ++ on 0 [.request msg])]

/-- A file of the set: its name, its suite, its tier and its records. -/
def files (_ : Unit) : Except Fault (List (String × String × String × List Record)) := do
  return [("hash.ndjson", "hash", "pr", hash ()), ("mldsa.ndjson", "mldsa", "pr", ← mldsa ()), ("mlkem.ndjson", "mlkem", "pr", ← mlkem ()),
    ("ntt.ndjson", "ntt", "pr", ntt ()),
    ("shrincs-slow.ndjson", "shrincs", "nightly", ← shrincsSlow ()), ("shrincs.ndjson", "shrincs", "pr", ← shrincs ()),
    ("signer.ndjson", "signer", "pr", signer ()),
    ("slhdsa-slow.ndjson", "slhdsa", "nightly", slhdsaSlow ()), ("slhdsa.ndjson", "slhdsa", "pr", slhdsa ())]

/-- The loop bounds that the harness compares with the constants of the library (rule LM-2 of RFC-0015). -/
def constants : List (String × Nat) := [
  ("MLKEM_SAMPLE_NTT_MAX_BYTES", MLKEM_SAMPLE_NTT_MAX_BYTES),
  ("MLDSA_REJ_NTT_POLY_MAX_BYTES", MLDSA_REJ_NTT_POLY_MAX_BYTES),
  ("MLDSA_REJ_BOUNDED_POLY_MAX_BYTES", MLDSA_REJ_BOUNDED_POLY_MAX_BYTES),
  ("MLDSA_SAMPLE_IN_BALL_MAX_BYTES", MLDSA_SAMPLE_IN_BALL_MAX_BYTES),
  ("MLDSA_SIGN_MAX_ITERATIONS", MLDSA_SIGN_MAX_ITERATIONS)]

/-- The files and the manifest, by name. A fault or a record outside the catalogue is an error. -/
def contents (_ : Unit) : Except String (List (String × String)) := do
  let files ← (files ()).mapError fun fault => s!"a model returned a fault: {repr fault}"
  let written ← files.mapM fun (path, suite, tier, records) => do
    let lines ← records.mapM (·.line)
    return (path, suite, tier, records.length, String.join (lines.map (· ++ "\n")))
  let entry : String × String × String × Nat × String → String := fun (path, suite, tier, records, text) =>
    let digest := hex (Hash.Sha256.digest text.toUTF8)
    s!"    \{\"path\": \"{path}\", \"suite\": \"{suite}\", \"tier\": \"{tier}\", \"records\": {records}, \"bytes\": {text.utf8ByteSize}, \"sha256\": \"{digest}\"}"
  let manifest := "{\n  \"schema\": \"sanguine.vectors/v1\",\n  \"kind\": \"golden\",\n"
    ++ s!"  \"toolchain\": \"leanprover/lean4:v{Lean.versionString}\",\n  \"constants\": \{\n"
    ++ ",\n".intercalate (constants.map fun (name, value) => s!"    \"{name}\": {value}")
    ++ "\n  },\n  \"files\": [\n" ++ ",\n".intercalate (written.map entry) ++ "\n  ]\n}\n"
  return written.map (fun (path, _, _, _, text) => (path, text)) ++ [("manifest.json", manifest)]

end Sanguine.Trace.Golden
