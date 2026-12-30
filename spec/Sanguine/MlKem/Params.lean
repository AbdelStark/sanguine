/-! The parameter sets of ML-KEM: FIPS 203, table 2. `n = 256` and `q = 3329` are fixed. -/

namespace Sanguine.MlKem

structure Params where
  k : Nat
  eta1 : Nat
  eta2 : Nat
  du : Nat
  dv : Nat
  deriving Repr, DecidableEq

namespace Params

def mlKem512 : Params := { k := 2, eta1 := 3, eta2 := 2, du := 10, dv := 4 }
def mlKem768 : Params := { k := 3, eta1 := 2, eta2 := 2, du := 10, dv := 4 }
def mlKem1024 : Params := { k := 4, eta1 := 2, eta2 := 2, du := 11, dv := 5 }

/-- Bytes of an encapsulation key. -/
def ekLen (p : Params) : Nat := 384 * p.k + 32

/-- Bytes of a decapsulation key. -/
def dkLen (p : Params) : Nat := 768 * p.k + 96

/-- Bytes of a ciphertext. -/
def ctLen (p : Params) : Nat := 32 * (p.du * p.k + p.dv)

#guard [mlKem512, mlKem768, mlKem1024].map (fun p => (p.ekLen, p.dkLen, p.ctLen)) =
  [(800, 1632, 768), (1184, 2400, 1088), (1568, 3168, 1568)]

end Params

end Sanguine.MlKem
