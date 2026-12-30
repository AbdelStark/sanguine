import Sanguine.Shrincs.Signer

/-! The signer issues no counter twice, falls back when its record is degraded, and maps distinct counters
to distinct leaves. -/

namespace Sanguine.Proofs
open Sanguine.Shrincs Sanguine.Shrincs.Signer

/-- What the record of `k` guarantees about the counters still to come: none is below `n`. A key without
a record starts at 0, so it guarantees nothing more. -/
def AtLeast (st : Store) (k : KeyId) (n : Nat) : Prop :=
  match st.recs k with
  | none => n = 0
  | some (.active next _) => n ≤ next
  | some _ => True

theorem set_recs (st : Store) (k k' : KeyId) (r : Rec) :
    (st.set k r).recs k' = if k' = k then some r else st.recs k' := rfl

theorem step_atLeast (p : LeafParams) (st : Store) (e : Event) (k : KeyId) (n : Nat) (h : AtLeast st k n) :
    match (step p st e).2.bind (·.counter k) with
    | some c => n ≤ c ∧ AtLeast (step p st e).1 k (c + 1)
    | none => AtLeast (step p st e).1 k n := by
  unfold AtLeast at *
  cases e with
  | request j s =>
    cases hj : st.recs j with
    | none => simp only [step, reserve, hj, Output.counter, Option.bind]; exact h
    | some r =>
      cases r <;> cases hf : st.failNext <;>
        simp only [step, reserve, hj, hf, Output.counter, Option.bind, ite_true, ite_false, Bool.false_eq_true] <;>
        grind [set_recs, Output.counter]
  | failNextWrite => exact h
  | enroll j cap | seek j cap | lose j | markUncertain j | exhaust j =>
    simp only [step, enroll, seek, degrade, Option.bind]
    grind [set_recs]

theorem step_sticky (p : LeafParams) (st : Store) (e : Event) (k : KeyId) (h : Sticky st k) :
    (step p st e).2.bind (·.counter k) = none ∧ Sticky (step p st e).1 k := by
  unfold Sticky at *
  cases e with
  | request j s =>
    cases hj : st.recs j with
    | none => simp only [step, reserve, hj, Output.counter, Option.bind]; exact ⟨trivial, h⟩
    | some r =>
      cases r <;> cases hf : st.failNext <;>
        simp only [step, reserve, hj, hf, Output.counter, Option.bind, ite_true, ite_false, Bool.false_eq_true] <;>
        grind [set_recs, Output.counter]
  | failNextWrite => exact ⟨rfl, h⟩
  | enroll j cap | seek j cap | lose j | markUncertain j | exhaust j =>
    simp only [step, enroll, seek, degrade, Option.bind]
    grind [set_recs]

theorem counters_cons (p : LeafParams) (st : Store) (e : Event) (es : List Event) (k : KeyId) :
    counters k (run p st (e :: es)).2 =
      ((step p st e).2.bind (·.counter k)).toList ++ counters k (run p (step p st e).1 es).2 := by
  simp only [run, counters]
  cases h : (step p st e).2 with
  | none => simp
  | some out => cases hc : out.counter k <;> simp [hc]

theorem run_atLeast (p : LeafParams) (k : KeyId) : ∀ (es : List Event) (st : Store) (n : Nat), AtLeast st k n →
    (counters k (run p st es).2).Pairwise (· < ·) ∧ ∀ c ∈ counters k (run p st es).2, n ≤ c
  | [], _, _, _ => by simp [run, counters]
  | e :: es, st, n, h => by
    have hs := step_atLeast p st e k n h
    rw [counters_cons]
    cases hc : (step p st e).2.bind (·.counter k) with
    | none =>
      rw [hc] at hs
      simpa using run_atLeast p k es _ n hs
    | some c =>
      rw [hc] at hs
      have ih := run_atLeast p k es _ (c + 1) hs.2
      constructor
      · simpa using ⟨fun c' hc' => ih.2 c' hc', ih.1⟩
      · intro c' hc'
        rcases (by simpa using hc' : c' = c ∨ c' ∈ _) with rfl | hm
        · exact hs.1
        · have := ih.2 c' hm; have := hs.1; omega

theorem shrincs_counter_monotonic (p : LeafParams) (es : List Event) (k : KeyId) :
    (counters k (run p Store.empty es).2).Pairwise (· < ·) :=
  (run_atLeast p k es Store.empty 0 rfl).1

theorem shrincs_no_reuse (p : LeafParams) (es : List Event) (k : KeyId) :
    (counters k (run p Store.empty es).2).Nodup :=
  (shrincs_counter_monotonic p es k).imp Nat.ne_of_lt

theorem run_sticky (p : LeafParams) : ∀ (es : List Event) (st : Store) (k : KeyId), Sticky st k →
    counters k (run p st es).2 = []
  | [], _, _, _ => rfl
  | e :: es, st, k, h => by
    have hs := step_sticky p st e k h
    rw [counters_cons, hs.1, run_sticky p es _ k hs.2]
    rfl

theorem shrincs_fallback_on_degraded (p : LeafParams) :
    (∀ st k s, ¬Usable st k → ∃ why, (step p st (.request k s)).2 = some (.stateless k why)) ∧
    (∀ st k s, ¬Usable st k → st.recs k ≠ none → Sticky (step p st (.request k s)).1 k) ∧
    (∀ es st k, Sticky st k → counters k (run p st es).2 = []) := by
  refine ⟨?_, ?_, run_sticky p⟩
  · intro st k s h
    unfold Usable at h
    cases hk : st.recs k with
    | none => exact ⟨.missing, by simp only [step, reserve, hk]⟩
    | some r =>
      cases r <;> cases hf : st.failNext <;>
        simp only [step, reserve, hk, hf, ite_true, ite_false, Bool.false_eq_true] <;> grind
  · intro st k s h hr
    unfold Usable at h
    unfold Sticky
    cases hk : st.recs k with
    | none => exact absurd hk hr
    | some r =>
      cases r <;> cases hf : st.failNext <;>
        simp only [step, reserve, hk, hf, ite_true, ite_false, Bool.false_eq_true] <;> grind [set_recs]

theorem shrincs_leaf_select_injective (p : LeafParams) (s : Structure) (hs : s.Valid p) :
    (∀ c, (leafSelect p s c).isSome ↔ c < capacity s) ∧
    (∀ c₁ c₂ l, leafSelect p s c₁ = some l → leafSelect p s c₂ = some l → c₁ = c₂) := by
  cases s <;> grind [leafSelect, capacity, Structure.Valid]

/-! Two lemmas about reachable stores. With the first part of `shrincs_leaf_select_injective` they show that
the reason `outOfRange` needs an enrolment above the leaf count. -/

/-- Every active record has a counter left. -/
def WellFormed (st : Store) : Prop := ∀ k next cap, st.recs k = some (.active next cap) → next < cap

theorem step_wellFormed (p : LeafParams) (st : Store) (e : Event) (h : WellFormed st) :
    WellFormed (step p st e).1 := by
  intro k next cap
  have hk := h k
  cases e <;> grind [step, enroll, reserve, seek, degrade, Store.set, WellFormed]

theorem run_wellFormed (p : LeafParams) (es : List Event) : WellFormed (run p Store.empty es).1 := by
  suffices ∀ es st, WellFormed st → WellFormed (run p st es).1 from
    this es Store.empty (by intro k next cap h; cases h)
  intro es
  induction es with
  | nil => exact fun _ h => h
  | cons e es ih => exact fun st h => ih _ (step_wellFormed p st e h)

theorem reserve_below_capacity (st : Store) (h : WellFormed st) (k : KeyId) (c : Nat)
    (hr : (reserve st k).1 = .reserved c) : ∃ cap, st.recs k = some (.active c cap) ∧ c < cap := by
  have hk := h k
  grind [reserve]

end Sanguine.Proofs
