/-! The powers of the roots of unity, in the bit-reversed order of FIPS 203 and FIPS 204. -/

namespace Sanguine.Ring

def powMod (b : Nat) : Nat → Nat → Nat
  | 0, _ => 1
  | e + 1, m => (b * powMod b e m) % m

/-- The `bits` low-order bits of `i` in reverse order. -/
def bitRev (bits i : Nat) : Nat :=
  (List.range bits).foldl (fun acc k => acc * 2 + (i / 2 ^ k) % 2) 0

/-- Entry `i` is `root ^ bitRev bits i` in `Fin q`, for `i` below `2 ^ bits`. -/
def zetaTable (q root bits : Nat) [NeZero q] : Array (Fin q) :=
  .ofFn (n := 2 ^ bits) fun i => .ofNat q (powMod root (bitRev bits i) q)

def zetas3329 : Array (Fin 3329) := zetaTable 3329 17 7

/-- `17 ^ BitRev7(i) mod 3329` of FIPS 203, section 4.3. -/
def zeta3329 (i : Nat) : Fin 3329 := zetas3329.getD i 0

#guard zetas3329.extract 1 9 = #[1729, 2580, 3289, 2642, 630, 1897, 848, 1062]

def zetas8380417 : Array (Fin 8380417) := zetaTable 8380417 1753 8

/-- `1753 ^ BitRev8(i) mod 8380417` of FIPS 204, section 7.5. -/
def zeta8380417 (i : Nat) : Fin 8380417 := zetas8380417.getD i 0

#guard zetas8380417.extract 1 9 =
  #[4808194, 3765607, 3761513, 5178923, 5496691, 5234739, 5178987, 7778734]

end Sanguine.Ring
