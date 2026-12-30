import Sanguine.MlDsa.Sample

/-! ML-DSA with its randomness as arguments: FIPS 204, sections 5 and 6, and the length checks of section 3.6.2. -/

namespace Sanguine.MlDsa
open Sanguine.Ring

/-- Algorithm 6: the public key and the secret key. -/
def keyGenInternal (p : Params) (ξ : ByteArray) : Except Fault (ByteArray × ByteArray) := do
  let seeds := hashH (ξ ++ integerToBytes p.k 1 ++ integerToBytes p.l 1) 128
  let ρ := seeds.extract 0 32
  let ρ' := seeds.extract 32 96
  let keySeed := seeds.extract 96 128
  let A ← expandA p ρ
  let (s1, s2) ← expandS p ρ'
  let t := ((matrixVectorNTT A (s1.map ntt8380417)).map intt8380417).zipWith (Blk.add 8) s2
  let t1 := t.map (map fun r => residue (power2Round r).1)
  let t0 := t.map (map fun r => residue (power2Round r).2)
  let pk := pkEncode ρ t1
  return (pk, skEncode p { ρ, keySeed, tr := hashH pk 64, s1, s2, t0 })

/-- Lines 10 to 32 of algorithm 7: `attempt κ` until it gives a signature. The first argument is the number of
iterations left. -/
def signLoop (l : Nat) (attempt : Nat → Except Fault (Option ByteArray)) : Nat → (κ : Nat) → Except Fault ByteArray
  | 0, _ => .error (.loopBound .mlDsaSignLoop)
  | n + 1, κ => do
    match ← attempt κ with
    | some σ => return σ
    | none => signLoop l attempt n (κ + l)

/-- `MakeHint` for vectors. -/
def makeHintVector (p : Params) (z r : Array Poly8380417) : Hint :=
  z.zipWith (fun a b => (Blk.toArray 8 a).zipWith (makeHint p) (Blk.toArray 8 b)) r

/-- `UseHint` for vectors. -/
def useHintVector (p : Params) (h : Hint) (r : Array Poly8380417) : Array Poly8380417 :=
  h.zipWith (fun bits w =>
    let r1 := bits.zipWith (fun b x => residue (useHint p b x)) (Blk.toArray 8 w)
    .ofFn 8 fun i => r1.getD i 0) r

/-- Algorithm 7 with `zBound` for the bound `gamma1 - beta` of line 23. A larger one gives signatures that only the norm
check of verification refuses. -/
def signWith (p : Params) (zBound : Nat) (sk M' rnd : ByteArray) : Except Fault ByteArray := do
  let { ρ, keySeed, tr, s1, s2, t0 } := skDecode p sk
  let s1Hat := s1.map ntt8380417
  let s2Hat := s2.map ntt8380417
  let t0Hat := t0.map ntt8380417
  let A ← expandA p ρ
  let μ := hashH (tr ++ M') 64
  let ρ'' := hashH (keySeed ++ rnd ++ μ) 64
  let attempt (κ : Nat) : Except Fault (Option ByteArray) := do
    let y := expandMask p ρ'' κ
    let w := (matrixVectorNTT A (y.map ntt8380417)).map intt8380417
    let w1 := w.map (map fun r => residue (highBits p r))
    let cTilde := hashH (μ ++ w1Encode p w1) p.cTildeLen
    let c ← sampleInBall p cTilde
    let cHat := ntt8380417 c
    let times (v : Array Poly8380417) := (scalarVectorNTT cHat v).map intt8380417
    let cs1 := times s1Hat
    let cs2 := times s2Hat
    let z := y.zipWith (Blk.add 8) cs1
    let r := w.zipWith (Blk.sub 8) cs2
    let r0 := r.map (map fun x => residue (lowBits p x))
    if normVector z ≥ zBound ∨ normVector r0 ≥ p.gamma2 - p.beta then return none
    let ct0 := times t0Hat
    let h := makeHintVector p (ct0.map (map (-·))) (r.zipWith (Blk.add 8) ct0)
    if normVector ct0 ≥ p.gamma2 ∨ h.ones > p.omega then return none
    return some (sigEncode p cTilde z h)
  signLoop p.l attempt MLDSA_SIGN_MAX_ITERATIONS 0

/-- Algorithm 7, bounded by `MLDSA_SIGN_MAX_ITERATIONS`. -/
def signInternal (p : Params) (sk M' rnd : ByteArray) : Except Fault ByteArray := signWith p (p.gamma1 - p.beta) sk M' rnd

/-- Algorithm 8. A key or a signature of another length is not valid (section 3.6.2), and neither is a signature
whose verification reaches the bound of a sampler. -/
def verifyInternal (p : Params) (pk M' σ : ByteArray) : Bool :=
  if pk.size ≠ p.pkLen ∨ σ.size ≠ p.sigLen then false else
  let (ρ, t1) := pkDecode p pk
  let (cTilde, z, hint) := sigDecode p σ
  match hint, expandA p ρ, sampleInBall p cTilde with
  | some h, .ok A, .ok c =>
    let μ := hashH (hashH pk 64 ++ M') 64
    let ct1 := scalarVectorNTT (ntt8380417 c) (t1.map fun t => ntt8380417 (Blk.smul 8 (2 ^ 13) t))
    let w' := ((matrixVectorNTT A (z.map ntt8380417)).zipWith (Blk.sub 8) ct1).map intt8380417
    let cTilde' := hashH (μ ++ w1Encode p (useHintVector p h w')) p.cTildeLen
    normVector z < p.gamma1 - p.beta && cTilde = cTilde'
  | _, _, _ => false

/-- The message `M'` of algorithms 2 and 3, for a context of at most 255 bytes. -/
def formatMessage (ctx M : ByteArray) : ByteArray := integerToBytes 0 1 ++ integerToBytes ctx.size 1 ++ ctx ++ M

/-- Algorithm 2 after `checkContext`. The deterministic variant has 32 zero bytes for `rnd`. -/
def signPure (p : Params) (sk M ctx rnd : ByteArray) : Except Fault ByteArray := signInternal p sk (formatMessage ctx M) rnd

/-- Algorithm 3 after `checkContext`. -/
def verifyPure (p : Params) (pk M σ ctx : ByteArray) : Bool := verifyInternal p pk (formatMessage ctx M) σ

def checkPk (p : Params) (pk : ByteArray) : Except Rejection Unit := do
  unless pk.size = p.pkLen do throw (.publicKeyLength pk.size p.pkLen)

def checkSk (p : Params) (sk : ByteArray) : Except Rejection Unit := do
  unless sk.size = p.skLen do throw (.secretKeyLength sk.size p.skLen)

def checkSig (p : Params) (σ : ByteArray) : Except Rejection Unit := do
  unless σ.size = p.sigLen do throw (.signatureLength σ.size p.sigLen p.sigLen)

/-- Lines 1 to 3 of algorithms 2 and 3. -/
def checkContext (ctx : ByteArray) : Except Rejection Unit := do
  if ctx.size > 255 then throw (.contextLength ctx.size)

/-! `spec.loop_bounds.reachable`: an attempt that never succeeds. The counter grows by `l`. -/

#guard match signLoop 4 (fun _ => .ok none) MLDSA_SIGN_MAX_ITERATIONS 0 with
  | .error fault => fault = .loopBound .mlDsaSignLoop
  | .ok _ => false
#guard (signLoop 7 (fun κ => .ok (if κ = 7 * 813 then some .empty else none)) MLDSA_SIGN_MAX_ITERATIONS 0).toBool
#guard !(signLoop 7 (fun κ => .ok (if κ = 7 * 814 then some .empty else none)) MLDSA_SIGN_MAX_ITERATIONS 0).toBool

/-! Sizes, round trip and refusals for the three parameter sets. -/

private def seed (byte : UInt8) : ByteArray := ⟨.replicate 32 byte⟩

private def flip (b : ByteArray) (i : Nat) : ByteArray := b.set! i (b.get! i ^^^ 1)

private def selfCheck (p : Params) : Except Fault Bool := do
  let (pk, sk) ← keyGenInternal p (seed 1)
  let (M, ctx) := (seed 3, seed 4)
  let σ ← signPure p sk M ctx (seed 2)
  let valid (pk M σ ctx : ByteArray) : Bool := verifyPure p pk M σ ctx
  return pk.size = p.pkLen && sk.size = p.skLen && σ.size = p.sigLen
    && valid pk M σ ctx && !valid pk (flip M 0) σ ctx && !valid pk M σ .empty && !valid (flip pk 40) M σ ctx
    && !valid pk M (flip σ 0) ctx && !valid pk M (flip σ p.cTildeLen) ctx
    && !valid pk M (σ.extract 0 (p.sigLen - 1)) ctx && !valid pk M (σ.push 0) ctx && !valid (pk.push 0) M σ ctx
    && (checkPk p pk).toBool && (checkSk p sk).toBool && (checkSig p σ).toBool && (checkContext ctx).toBool
    && !(checkPk p σ).toBool && !(checkSk p pk).toBool && !(checkSig p (σ.push 0)).toBool
    && !(checkContext ⟨.replicate 256 0⟩).toBool && (checkContext ⟨.replicate 255 0⟩).toBool

#guard [Params.mlDsa44, .mlDsa65, .mlDsa87].all fun p => (selfCheck p).toOption = some true

/-! Verification refuses a signature whose only fault is the norm of `z`. No official vector has one. -/

private def largeZ (p : Params) : Except Fault Bool := do
  let (pk, sk) ← keyGenInternal p (seed 1)
  let signatures ← (List.range 8).mapM fun i => signWith p (p.gamma1 + 1) sk (seed 3) (seed i.toUInt8)
  let isLarge (σ : ByteArray) : Bool := normVector (sigDecode p σ).2.1 ≥ p.gamma1 - p.beta
  return signatures.any isLarge && signatures.any (!isLarge ·)
    && signatures.all fun σ => verifyInternal p pk (seed 3) σ = !isLarge σ

#guard [Params.mlDsa44, .mlDsa65, .mlDsa87].all fun p => (largeZ p).toOption = some true

end Sanguine.MlDsa
