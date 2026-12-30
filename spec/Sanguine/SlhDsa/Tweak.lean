import Sanguine.Hash.Hmac
import Sanguine.Hash.Mgf1
import Sanguine.Hash.Shake
import Sanguine.SlhDsa.Address
import Sanguine.SlhDsa.Params

/-! The functions `F`, `H`, `T_l`, `H_msg`, `PRF` and `PRF_msg`: FIPS 205, sections 11.1 and 11.2. The family and
`n` choose the hash function. -/

namespace Sanguine.SlhDsa

/-- The hash of a sequence of `n`-byte strings under an address. `wide` asks for SHA-512, which the sets with SHA-2
and `n > 16` use for more than one string. A block of the hash function holds `PK.seed` and zeros. -/
def tweak (p : Params) (wide : Bool) (pkSeed : ByteArray) (adrs : Address) (M : ByteArray) : ByteArray :=
  let sha2 (digest : ByteArray → ByteArray) (block : Nat) : ByteArray :=
    (digest (pkSeed ++ ⟨.replicate (block - p.n) 0⟩ ++ adrs.compressed ++ M)).extract 0 p.n
  match p.family with
  | .shake => Hash.Shake.xof 256 (pkSeed ++ adrs.full ++ M) p.n
  | .sha2 => if wide && p.n > 16 then sha2 Hash.Sha512.digest 128 else sha2 Hash.Sha256.digest 64

def f (p : Params) (pkSeed : ByteArray) (adrs : Address) (M1 : ByteArray) : ByteArray := tweak p false pkSeed adrs M1
def h (p : Params) (pkSeed : ByteArray) (adrs : Address) (M2 : ByteArray) : ByteArray := tweak p true pkSeed adrs M2
def tl (p : Params) (pkSeed : ByteArray) (adrs : Address) (M : ByteArray) : ByteArray := tweak p true pkSeed adrs M
def prf (p : Params) (pkSeed skSeed : ByteArray) (adrs : Address) : ByteArray := tweak p false pkSeed adrs skSeed

def hMsg (p : Params) (R pkSeed pkRoot M : ByteArray) : ByteArray :=
  let input := R ++ pkSeed ++ pkRoot ++ M
  match p.family with
  | .shake => Hash.Shake.xof 256 input p.m
  | .sha2 =>
    if p.n = 16 then Hash.Mgf1.sha256 (R ++ pkSeed ++ Hash.Sha256.digest input) p.m
    else Hash.Mgf1.sha512 (R ++ pkSeed ++ Hash.Sha512.digest input) p.m

def prfMsg (p : Params) (skPrf optRand M : ByteArray) : ByteArray :=
  match p.family with
  | .shake => Hash.Shake.xof 256 (skPrf ++ optRand ++ M) p.n
  | .sha2 =>
    let hmac := if p.n = 16 then Hash.Hmac.sha256 else Hash.Hmac.sha512
    (hmac skPrf (optRand ++ M)).extract 0 p.n

end Sanguine.SlhDsa
