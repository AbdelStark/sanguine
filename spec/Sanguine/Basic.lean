/-! Failures, rejections and loop bounds shared by every model. -/

namespace Sanguine

/-- The loops of FIPS 203 and FIPS 204 that have no deterministic bound. -/
inductive Site where
  | mlKemSampleNtt
  | mlDsaRejNttPoly
  | mlDsaRejBoundedPoly
  | mlDsaSampleInBall
  | mlDsaSignLoop
  deriving Repr, DecidableEq

/-- An event of negligible probability that ends an operation. -/
inductive Fault where
  | loopBound (site : Site)
  | grindExhausted
  deriving Repr, DecidableEq

/-- Why a facade constructor refuses its input. -/
inductive Rejection where
  | publicKeyLength (got want : Nat)
  | secretKeyLength (got want : Nat)
  | ciphertextLength (got want : Nat)
  | signatureLength (got min max : Nat)
  | encapsKeyModulus (coefficient : Nat)
  | decapsKeyHash
  | secretKeyInconsistent
  | contextLength (got : Nat)
  | structureShape (shape : Nat)
  | structureDepth (shape depth : Nat)
  deriving Repr, DecidableEq

/-- The name of the variant in `assay.Rejection`. -/
def Rejection.variant : Rejection → String
  | .publicKeyLength .. => "PublicKeyLength"
  | .secretKeyLength .. => "SecretKeyLength"
  | .ciphertextLength .. => "CiphertextLength"
  | .signatureLength .. => "SignatureLength"
  | .encapsKeyModulus .. => "EncapsKeyModulus"
  | .decapsKeyHash => "DecapsKeyHash"
  | .secretKeyInconsistent => "SecretKeyInconsistent"
  | .contextLength .. => "ContextLength"
  | .structureShape .. => "StructureShape"
  | .structureDepth .. => "StructureDepth"

/-- What the bytes of a draw are for. -/
inductive Purpose where
  | mlKemD
  | mlKemZ
  | mlKemM
  | mlDsaXi
  | mlDsaRnd
  | slhSkSeed
  | slhSkPrf
  | slhPkSeed
  | slhAddRnd
  | shrincsSeed
  | shrincsOptRand
  deriving Repr, DecidableEq

/-- The code of RFC-0005, 1 to 11 in the order of the constructors. -/
def Purpose.code (p : Purpose) : Nat := p.ctorIdx + 1

/-- The operations of the facade. -/
inductive Op where
  | keygen
  | transfuse
  | absorb
  | seal
  | sealDeterministic
  | verify
  | keygenVein
  | sealVeinStateful
  | sealVeinStateless
  deriving Repr, DecidableEq

inductive Family where
  | mlKem
  | mlDsa
  | slhDsa
  | shrincs
  deriving Repr, DecidableEq

/-- A profile of the facade. `n` is the hash length of an SLH-DSA or SHRINCS set and 0 elsewhere. -/
structure Profile where
  name : String
  family : Family
  n : Nat := 0
  deriving Repr, DecidableEq

def profiles : List Profile :=
  ["ML-KEM-512", "ML-KEM-768", "ML-KEM-1024"].map (fun name => { name, family := .mlKem })
    ++ ["ML-DSA-44", "ML-DSA-65", "ML-DSA-87"].map (fun name => { name, family := .mlDsa })
    ++ ["SHA2", "SHAKE"].flatMap (fun hash => [16, 24, 32].flatMap fun n => ["s", "f"].map fun speed =>
      { name := s!"SLH-DSA-{hash}-{8 * n}{speed}", family := .slhDsa, n })
    ++ ["SHRINCS", "ShrincsPlusRef"].map (fun name => { name, family := .shrincs, n := 16 })

#guard profiles.length = 20 && (profiles.map (·.name)).Nodup

/-- The draws of an operation in order, with their lengths: the draw schedule of RFC-0005. An operation
that a profile does not have draws nothing. -/
def schedule (op : Op) (profile : Profile) : List (Purpose × Nat) :=
  match op, profile.family with
  | .keygen, .mlKem => [(.mlKemD, 32), (.mlKemZ, 32)]
  | .keygen, .mlDsa => [(.mlDsaXi, 32)]
  | .keygen, .slhDsa => [(.slhSkSeed, profile.n), (.slhSkPrf, profile.n), (.slhPkSeed, profile.n)]
  | .keygenVein, .shrincs => [(.shrincsSeed, 48)]
  | .transfuse, .mlKem => [(.mlKemM, 32)]
  | .seal, .mlDsa => [(.mlDsaRnd, 32)]
  | .seal, .slhDsa => [(.slhAddRnd, profile.n)]
  | .sealVeinStateless, .shrincs => [(.shrincsOptRand, 16)]
  | _, _ => []

/-- XOF bytes that SampleNTT may read: 280 iterations of 3 bytes.

FIPS 203, Appendix B: "If an implementation does bound the number of iterations of SampleNTT, it
shall not use a limit lower than those presented in Table 4." Table 4, number of iterations: 280. -/
def MLKEM_SAMPLE_NTT_MAX_BYTES : Nat := 840

/-- XOF bytes that RejNTTPoly may read.

FIPS 204, Appendix C: "If an implementation bounds the number of iterations or the number of bytes
that may be extracted from the XOF, it shall not use a limit lower than those presented in Table 3."
Table 3, RejNTTPoly, XOF output bytes: 894. -/
def MLDSA_REJ_NTT_POLY_MAX_BYTES : Nat := 894

/-- XOF bytes that RejBoundedPoly may read.

FIPS 204, Appendix C: "If an implementation bounds the number of iterations or the number of bytes
that may be extracted from the XOF, it shall not use a limit lower than those presented in Table 3."
Table 3, RejBoundedPoly, XOF output bytes: 481. -/
def MLDSA_REJ_BOUNDED_POLY_MAX_BYTES : Nat := 481

/-- XOF bytes that SampleInBall may read.

FIPS 204, Appendix C: "If an implementation bounds the number of iterations or the number of bytes
that may be extracted from the XOF, it shall not use a limit lower than those presented in Table 3."
Table 3, SampleInBall, XOF output bytes: 221. -/
def MLDSA_SAMPLE_IN_BALL_MAX_BYTES : Nat := 221

/-- Iterations that the rejection loop of ML-DSA.Sign_internal may make.

FIPS 204, Appendix C: "If an implementation bounds the number of iterations or the number of bytes
that may be extracted from the XOF, it shall not use a limit lower than those presented in Table 3."
Table 3, ML-DSA.Sign_internal, loop iterations: 814. -/
def MLDSA_SIGN_MAX_ITERATIONS : Nat := 814

/-- The `length` low-order bytes of `n`, most significant first: `toByte` of FIPS 205. -/
def toBytesBE (n length : Nat) : ByteArray :=
  (List.range length).foldl (fun out i => out.push (n >>> (8 * (length - 1 - i))).toUInt8) .empty

end Sanguine
