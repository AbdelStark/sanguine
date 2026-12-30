/-! The reductions of RFC-0008: the quotient estimate is never too large and at most one too small. -/

namespace Sanguine.Ring

theorem barrett_3329 (x : Nat) (h : x < 16777216) :
    (x * 5039 / 16777216) * 3329 ≤ x ∧ x - (x * 5039 / 16777216) * 3329 < 2 * 3329 := by
  omega

theorem barrett_8380417 (x : Nat) (h : x < 70368744177664) :
    ((x / 4194304) * 8396807 / 16777216) * 8380417 ≤ x ∧
    x - ((x / 4194304) * 8396807 / 16777216) * 8380417 < 2 * 8380417 := by
  omega

end Sanguine.Ring
