import Sanguine.Trace.Points

/-! Seeded inputs: rules TD-1 and TD-2 of RFC-0016. -/

namespace Sanguine.Trace
open Sanguine.Ring

/-- Rule TD-1. -/
def caseSeed (suite : String) (seed : ByteArray) (case : Nat) : ByteArray :=
  Hash.Shake.xof 256 ("sanguine.trace/v1".toUTF8.push 0 ++ suite.toUTF8.push 0 ++ seed ++ toBytesBE case 4) 32

/-- The stream `SHAKE256(seed)`, of which `buffer` is a prefix and `pos` bytes have been read. -/
structure Stream where
  seed : ByteArray
  buffer : ByteArray := .empty
  pos : Nat := 0

abbrev Draw := StateM Stream

/-- The next `n` bytes of the stream. -/
def take (n : Nat) : Draw ByteArray := do
  let mut s ← get
  if s.buffer.size < s.pos + n then
    s := { s with buffer := Hash.Shake.xof 256 s.seed (2 * (s.pos + n)) }
  set { s with pos := s.pos + n }
  return s.buffer.extract s.pos (s.pos + n)

/-- Rule TD-2: four bytes, big-endian, reduced modulo `n`. -/
def below (n : Nat) : Draw Nat := do
  return (← take 4).foldl (fun x b => 256 * x + b.toNat) 0 % n

def polynomial (q : Nat) [NeZero q] : Draw (Blk q 8) := do
  let mut f := Array.emptyWithCapacity 256
  for _ in [0:256] do f := f.push (Fin.ofNat q (← below q))
  return .ofFn 8 fun i => f.getD i 0

/-- Runs the script of a case on its stream. -/
def runCase (suite : String) (seed : ByteArray) (case : Nat) (script : Draw α) : α :=
  (script.run { seed := caseSeed suite seed case }).1

/-! The stream does not depend on how it is read, and the polynomial reader takes integers in order. -/

#guard runCase "ntt" ⟨#[1]⟩ 0 (do return (← take 3) ++ (← take 0) ++ (← take 300) ++ (← take 7)) =
  Hash.Shake.xof 256 (caseSeed "ntt" ⟨#[1]⟩ 0) 310
#guard runCase "ntt" ⟨#[1]⟩ 0 (do return (← polynomial 3329).toArray.map (·.val)) =
  runCase "ntt" ⟨#[1]⟩ 0 (do (Array.range 256).mapM fun _ => below 3329)

end Sanguine.Trace
