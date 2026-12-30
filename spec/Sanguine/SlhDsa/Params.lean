/-! The parameter records of SLH-DSA: FIPS 205, section 11, and two records that are not approved. -/

namespace Sanguine.SlhDsa

/-- The hash functions of a parameter set. -/
inductive Family where
  | sha2
  | shake
  deriving Repr, DecidableEq

/-- `hp` is `h'`, the height of an XMSS tree, and `m` the number of bytes of the message digest. -/
structure Params where
  family : Family
  n : Nat
  h : Nat
  d : Nat
  hp : Nat
  a : Nat
  k : Nat
  lgW : Nat
  m : Nat
  deriving Repr, DecidableEq

/-- `⌈x / y⌉` -/
def ceilDiv (x y : Nat) : Nat := (x + y - 1) / y

/-- Algorithm 1: the smallest `len2 ≥ 1` with `w ^ len2 > len1 * (w - 1)`, so the digits of the largest checksum. -/
def genLen2 (n lgW : Nat) : Nat := (ceilDiv (8 * n) lgW * (2 ^ lgW - 1)).log2 / lgW + 1

namespace Params

/-- A record from its free values: `h = d * h'`, and `m` as at the start of section 9. -/
def ofSizes (family : Family) (n d hp a k lgW : Nat) : Params :=
  { family, n, h := d * hp, d, hp, a, k, lgW, m := ceilDiv (d * hp - hp) 8 + ceilDiv hp 8 + ceilDiv (k * a) 8 }

def slhDsa128s (family : Family) : Params := ofSizes family 16 7 9 12 14 4
def slhDsa128f (family : Family) : Params := ofSizes family 16 22 3 6 33 4
def slhDsa192s (family : Family) : Params := ofSizes family 24 7 9 14 17 4
def slhDsa192f (family : Family) : Params := ofSizes family 24 22 3 8 33 4
def slhDsa256s (family : Family) : Params := ofSizes family 32 8 8 14 22 4
def slhDsa256f (family : Family) : Params := ofSizes family 32 17 4 9 35 4

/-- The stateless component of SHRINCS (BIP-363). Not an approved set. -/
def shrincsStateless : Params := ofSizes .sha2 16 5 9 13 10 4

/-- The reference set of the challenge contract (RFC-0014). Not an approved set. -/
def contractReference : Params := ofSizes .sha2 16 5 8 16 9 6

def len1 (p : Params) : Nat := ceilDiv (8 * p.n) p.lgW
def len2 (p : Params) : Nat := genLen2 p.n p.lgW

/-- The chains of a WOTS+ key. -/
def len (p : Params) : Nat := p.len1 + p.len2

/-- Bytes of a public key, a secret key, an XMSS signature, a FORS signature and a signature. -/
def pkLen (p : Params) : Nat := 2 * p.n
def skLen (p : Params) : Nat := 4 * p.n
def xmssLen (p : Params) : Nat := (p.hp + p.len) * p.n
def forsLen (p : Params) : Nat := p.k * (p.a + 1) * p.n
def sigLen (p : Params) : Nat := p.n + p.forsLen + p.d * p.xmssLen

/-! The rows of Table 2 and the tables of RFC-0011: `h`, `m`, `len` and the bytes of a signature. -/

#guard [slhDsa128s, slhDsa128f, slhDsa192s, slhDsa192f, slhDsa256s, slhDsa256f].all fun set =>
  set .sha2 = { set .shake with family := .sha2 }
#guard ([slhDsa128s .sha2, slhDsa128f .sha2, slhDsa192s .sha2, slhDsa192f .sha2, slhDsa256s .sha2, slhDsa256f .sha2,
    shrincsStateless, contractReference].map fun p => (p.h, p.m, p.len, p.pkLen, p.skLen, p.sigLen)) =
  [(63, 30, 35, 32, 64, 7856), (66, 34, 35, 32, 64, 17088), (63, 39, 51, 48, 96, 16224), (66, 42, 51, 48, 96, 35664),
    (64, 47, 67, 64, 128, 29792), (68, 49, 67, 64, 128, 49856), (45, 24, 35, 32, 64, 5776), (40, 23, 24, 32, 64, 5024)]

/-! `genLen2` against its definition. -/

#guard [16, 24, 32].all fun n => [4, 6].all fun lgW =>
  let (len2, largest) := (genLen2 n lgW, ceilDiv (8 * n) lgW * (2 ^ lgW - 1))
  (2 ^ lgW) ^ len2 > largest && (2 ^ lgW) ^ (len2 - 1) ≤ largest

end Params

end Sanguine.SlhDsa
