/-! The parameter sets of ML-DSA: FIPS 204, table 1. `n = 256`, `q = 8380417` and `d = 13` are fixed. -/

namespace Sanguine.MlDsa

structure Params where
  k : Nat
  l : Nat
  eta : Nat
  tau : Nat
  lambda : Nat
  gamma1 : Nat
  gamma2 : Nat
  beta : Nat
  omega : Nat
  deriving Repr, DecidableEq

/-- `bitlen` of FIPS 204, section 2.3: the number of bits of `x` without leading zeros. -/
def bitlen (x : Nat) : Nat := if x = 0 then 0 else x.log2 + 1

namespace Params

def mlDsa44 : Params :=
  { k := 4, l := 4, eta := 2, tau := 39, lambda := 128, gamma1 := 2 ^ 17, gamma2 := (8380417 - 1) / 88, beta := 78, omega := 80 }
def mlDsa65 : Params :=
  { k := 6, l := 5, eta := 4, tau := 49, lambda := 192, gamma1 := 2 ^ 19, gamma2 := (8380417 - 1) / 32, beta := 196, omega := 55 }
def mlDsa87 : Params :=
  { k := 8, l := 7, eta := 2, tau := 60, lambda := 256, gamma1 := 2 ^ 19, gamma2 := (8380417 - 1) / 32, beta := 120, omega := 75 }

/-- Bytes of the commitment hash. -/
def cTildeLen (p : Params) : Nat := p.lambda / 4

/-- Bytes of a public key. -/
def pkLen (p : Params) : Nat := 32 + 32 * p.k * (bitlen (8380417 - 1) - 13)

/-- Bytes of a secret key. -/
def skLen (p : Params) : Nat := 32 + 32 + 64 + 32 * ((p.k + p.l) * bitlen (2 * p.eta) + 13 * p.k)

/-- Bytes of a signature. -/
def sigLen (p : Params) : Nat := p.cTildeLen + p.l * 32 * (1 + bitlen (p.gamma1 - 1)) + p.omega + p.k

#guard [mlDsa44, mlDsa65, mlDsa87].map (fun p => (p.pkLen, p.skLen, p.sigLen)) =
  [(1312, 2560, 2420), (1952, 4032, 3309), (2592, 4896, 4627)]
#guard [mlDsa44, mlDsa65, mlDsa87].all fun p => p.beta = p.tau * p.eta

end Params

end Sanguine.MlDsa
