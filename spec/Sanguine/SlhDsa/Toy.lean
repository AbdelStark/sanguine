import Sanguine.SlhDsa.Params

/-! The test-only parameter records of RFC-0016. They take the code paths of the approved sets, for both families and
the three values of `n`, on trees that are small enough for many random cases. No facade profile has one of them. -/

namespace Sanguine.SlhDsa

def toy (family : Family) (n : Nat) : Params := .ofSizes family n 2 3 4 4 4

def toySets : List (String × Params) :=
  [("SHA2", Family.sha2), ("SHAKE", .shake)].flatMap fun (name, family) =>
    [16, 24, 32].map fun n => (s!"TOY-SLH-{name}-{n}", toy family n)

#guard toy .shake 24 = { family := .shake, n := 24, h := 6, d := 2, hp := 3, a := 4, k := 4, lgW := 4, m := 4 }
#guard toySets.map (·.1) = ["TOY-SLH-SHA2-16", "TOY-SLH-SHA2-24", "TOY-SLH-SHA2-32", "TOY-SLH-SHAKE-16",
  "TOY-SLH-SHAKE-24", "TOY-SLH-SHAKE-32"]

end Sanguine.SlhDsa
