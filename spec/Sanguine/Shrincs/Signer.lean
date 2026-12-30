import Sanguine.Shrincs.LeafSelect

/-! The state of a SHRINCS signer: the `VeinState` contract, as the operation table of RFC-0013 gives it
for `VeinState.Volatile`, and the choice between the stateful and the stateless path. -/

namespace Sanguine.Shrincs.Signer

/-- A name for a key. The model only compares names. -/
abbrev KeyId := Nat

/-- The record of a key. -/
inductive Rec where
  | active (next cap : Nat)
  | lost
  | uncertain
  | exhausted
  deriving Repr, DecidableEq

structure Store where
  recs : KeyId → Option Rec
  /-- The next `enroll` or `reserve` that would write fails. -/
  failNext : Bool

def Store.empty : Store := { recs := fun _ => none, failNext := false }

def Store.set (st : Store) (k : KeyId) (r : Rec) : Store :=
  { st with recs := fun k' => if k' = k then some r else st.recs k' }

inductive Enrollment where
  | enrolled
  | known
  | refused
  deriving Repr, DecidableEq

inductive Reservation where
  | reserved (counter : Nat)
  | missing
  | uncertain
  | exhausted
  deriving Repr, DecidableEq

/-- `VeinState.enroll`: an existing record, a tombstone included, is never changed. -/
def enroll (st : Store) (k : KeyId) (cap : Nat) : Enrollment × Store :=
  match st.recs k with
  | some _ => (.known, st)
  | none =>
    if cap = 0 then (.refused, st)
    else if st.failNext then (.refused, { st with failNext := false })
    else (.enrolled, st.set k (.active 0 cap))

/-- `VeinState.reserve`: the advance is stored before `reserved` is returned, and the write that issues
the last counter stores `exhausted`. -/
def reserve (st : Store) (k : KeyId) : Reservation × Store :=
  match st.recs k with
  | none => (.missing, st)
  | some .lost => (.missing, st)
  | some .uncertain => (.uncertain, st)
  | some .exhausted => (.exhausted, st)
  | some (.active next cap) =>
    if st.failNext then (.uncertain, { st.set k .uncertain with failNext := false })
    else (.reserved next, st.set k (if next + 1 = cap then .exhausted else .active (next + 1) cap))

/-- `VolatileControl.seek`: forward only, on an active record only. -/
def seek (st : Store) (k : KeyId) (c : Nat) : Bool × Store :=
  match st.recs k with
  | some (.active next cap) =>
    if next ≤ c then (true, st.set k (if c < cap then .active c cap else .exhausted))
    else (false, st)
  | _ => (false, st)

/-- `VolatileControl.peek`. -/
def peek (st : Store) (k : KeyId) : Option Nat :=
  match st.recs k with
  | some (.active next _) => some next
  | _ => none

/-- `VolatileControl.lose`, `mark_uncertain` and `exhaust`: a key without a record is ignored. A lost
record stays as a tombstone, because a key that could be enrolled again would issue counter 0 twice. -/
def degrade (st : Store) (k : KeyId) (r : Rec) : Store :=
  match st.recs k with
  | some _ => st.set k r
  | none => st

inductive Event where
  | enroll (k : KeyId) (cap : Nat)
  | request (k : KeyId) (s : Structure)
  | lose (k : KeyId)
  | markUncertain (k : KeyId)
  | exhaust (k : KeyId)
  | failNextWrite
  | seek (k : KeyId) (c : Nat)
  deriving Repr, DecidableEq

/-- Why a signature is stateless. -/
inductive Reason where
  | missing
  | uncertain
  | exhausted
  | outOfRange
  deriving Repr, DecidableEq

inductive Output where
  | stateful (k : KeyId) (ctr : Nat)
  | stateless (k : KeyId) (why : Reason)
  deriving Repr, DecidableEq

/-- One transition: the new store and the path of the signature, if one was requested. -/
def step (p : LeafParams) (st : Store) : Event → Store × Option Output
  | .enroll k cap => ((enroll st k cap).2, none)
  | .request k s =>
    let (answer, st) := reserve st k
    (st, some (match answer with
      | .reserved c => if (leafSelect p s c).isSome then .stateful k c else .stateless k .outOfRange
      | .missing => .stateless k .missing
      | .uncertain => .stateless k .uncertain
      | .exhausted => .stateless k .exhausted))
  | .lose k => (degrade st k .lost, none)
  | .markUncertain k => (degrade st k .uncertain, none)
  | .exhaust k => (degrade st k .exhausted, none)
  | .failNextWrite => ({ st with failNext := true }, none)
  | .seek k c => ((seek st k c).2, none)

/-- The final store and the outputs in order. -/
def run (p : LeafParams) (st : Store) : List Event → Store × List Output
  | [] => (st, [])
  | e :: es =>
    let (st, out) := step p st e
    let (st, outs) := run p st es
    (st, out.toList ++ outs)

/-- The counter of a stateful output for key `k`. -/
def Output.counter (k : KeyId) : Output → Option Nat
  | .stateful k' c => if k' = k then some c else none
  | .stateless _ _ => none

/-- The counters of the stateful outputs for key `k`, in order. -/
def counters (k : KeyId) (outs : List Output) : List Nat := outs.filterMap (·.counter k)

/-- No write failure is armed and the record is active. An active record reached from the empty store has
a counter left. -/
def Usable (st : Store) (k : KeyId) : Prop :=
  st.failNext = false ∧ ∃ next cap, st.recs k = some (.active next cap)

/-- The record is degraded. -/
def Sticky (st : Store) (k : KeyId) : Prop :=
  st.recs k = some .lost ∨ st.recs k = some .uncertain ∨ st.recs k = some .exhausted

/-! `spec.signer.examples`: seven event lists from the empty store. -/

private def outputs (es : List Event) : List Output := (run baselineLeaf .empty es).2

example : outputs [.enroll 1 4, .request 1 (.balanced 2), .lose 1, .enroll 1 4, .request 1 (.balanced 2)] =
    [.stateful 1 0, .stateless 1 .missing] := by decide

example : outputs (.enroll 1 3 :: List.replicate 4 (.request 1 (.unbalanced 2))) =
    [.stateful 1 0, .stateful 1 1, .stateful 1 2, .stateless 1 .exhausted] := by decide

example : outputs [.enroll 1 4, .failNextWrite, .request 1 (.balanced 2), .request 1 (.balanced 2)] =
    [.stateless 1 .uncertain, .stateless 1 .uncertain] := by decide

example : outputs [.failNextWrite, .enroll 1 4, .request 1 (.balanced 2), .enroll 1 4, .request 1 (.balanced 2)] =
    [.stateless 1 .missing, .stateful 1 0] := by decide

example : outputs [.enroll 1 8, .seek 1 3, .request 1 (.unbalanced 2), .request 1 (.unbalanced 2)] =
    [.stateless 1 .outOfRange, .stateless 1 .outOfRange] := by decide

example : outputs [.enroll 1 16, .seek 1 7, .request 1 (.balanced 4), .seek 1 16, .request 1 (.balanced 4)] =
    [.stateful 1 7, .stateless 1 .exhausted] := by decide

example :
    let st := (run baselineLeaf .empty [.enroll 1 3, .exhaust 1]).1
    (enroll st 1 3).1 = .known ∧ peek st 1 = none := by decide

/-- A refused capacity leaves the write failure armed. -/
example : (enroll { Store.empty with failNext := true } 1 0).2.failNext = true := by decide

/-- A record that is not active answers without consuming the write failure. -/
example :
    let st := (run baselineLeaf .empty [.enroll 1 3, .lose 1, .failNextWrite]).1
    (reserve st 1).1 = .missing ∧ (reserve st 1).2.failNext = true := by decide

end Sanguine.Shrincs.Signer
