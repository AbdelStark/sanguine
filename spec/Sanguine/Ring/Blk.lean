/-! Polynomials as perfect binary trees, and the butterfly layers of a number-theoretic transform. -/

namespace Sanguine.Ring

/-- Perfect binary tree of depth `e` over `Fin q`: 2^e coefficients, left-to-right leaf order. -/
def Blk (q : Nat) : Nat → Type
  | 0 => Fin q
  | e + 1 => Blk q e × Blk q e

namespace Blk
variable {q : Nat}

def add : (e : Nat) → Blk q e → Blk q e → Blk q e
  | 0, a, b => let x : Fin q := a; let y : Fin q := b; x + y
  | e + 1, a, b => (add e a.1 b.1, add e a.2 b.2)

def sub : (e : Nat) → Blk q e → Blk q e → Blk q e
  | 0, a, b => let x : Fin q := a; let y : Fin q := b; x - y
  | e + 1, a, b => (sub e a.1 b.1, sub e a.2 b.2)

/-- The coefficient-wise product. -/
def mul : (e : Nat) → Blk q e → Blk q e → Blk q e
  | 0, a, b => let x : Fin q := a; let y : Fin q := b; x * y
  | e + 1, a, b => (mul e a.1 b.1, mul e a.2 b.2)

def smul : (e : Nat) → Fin q → Blk q e → Blk q e
  | 0, c, a => let x : Fin q := a; c * x
  | e + 1, c, a => (smul e c a.1, smul e c a.2)

/-- `d` butterfly layers on a block of depth `r + d` at layer `l`, block `k` (tree node `2^l + k`). -/
def fwd (ζ : Nat → Fin q) (r : Nat) : (d l k : Nat) → Blk q (r + d) → Blk q (r + d)
  | 0, _, _, f => f
  | d + 1, l, k, f =>
    let t := smul (r + d) (ζ (2 ^ l + k)) f.2
    (fwd ζ r d (l + 1) (2 * k) (add (r + d) f.1 t), fwd ζ r d (l + 1) (2 * k + 1) (sub (r + d) f.1 t))

/-- Inverse layers, children first, without the final scaling. -/
def inv (ζ : Nat → Fin q) (r : Nat) : (d l k : Nat) → Blk q (r + d) → Blk q (r + d)
  | 0, _, _, f => f
  | d + 1, l, k, f =>
    let lo := inv ζ r d (l + 1) (2 * k) f.1
    let hi := inv ζ r d (l + 1) (2 * k + 1) f.2
    (add (r + d) lo hi, smul (r + d) (ζ (2 ^ (l + 1) - 1 - k)) (sub (r + d) hi lo))

def twoPow (q : Nat) [NeZero q] : Nat → Fin q
  | 0 => 1
  | d + 1 => 2 * twoPow q d

/-- The tree whose leaf `i` is `f i`. -/
def ofFn : (e : Nat) → (Nat → Fin q) → Blk q e
  | 0, f => f 0
  | e + 1, f => (ofFn e f, ofFn e fun i => f (2 ^ e + i))

def zero [NeZero q] (e : Nat) : Blk q e := ofFn e fun _ => 0

/-- The leaves from left to right, appended to `out`. -/
def toArray : (e : Nat) → Blk q e → (out : Array (Fin q) := #[]) → Array (Fin q)
  | 0, a, out => out.push a
  | e + 1, a, out => toArray e a.2 (toArray e a.1 out)

end Blk

end Sanguine.Ring
