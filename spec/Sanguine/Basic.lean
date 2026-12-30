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
