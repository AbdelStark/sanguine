import Sanguine.Hash.Sha256
import Sanguine.Hash.Sha512

/-! MGF1 of RFC 8017, appendix B.2.1, over SHA-256 and SHA-512. -/

namespace Sanguine.Hash.Mgf1

/-- The first `total` bytes of the digests of the seed followed by a 4-byte counter that starts at 0.
`size` is the length of a digest. -/
def mgf1 (digest : ByteArray → ByteArray) (size : Nat) (seed : ByteArray) (total : Nat) : ByteArray :=
  let blocks := (total + size - 1) / size
  (blocks.fold (fun i _ out => out ++ digest (seed ++ toBytesBE i 4)) .empty).extract 0 total

def sha256 (seed : ByteArray) (total : Nat) : ByteArray := mgf1 Sha256.digest 32 seed total

def sha512 (seed : ByteArray) (total : Nat) : ByteArray := mgf1 Sha512.digest 64 seed total

private def seed : ByteArray := "seed".toUTF8

#guard sha256 seed 32 = Sha256.digest (seed ++ ⟨#[0, 0, 0, 0]⟩)
#guard (sha256 seed 64).extract 32 64 = Sha256.digest (seed ++ ⟨#[0, 0, 0, 1]⟩)
#guard sha256 seed 33 = (sha256 seed 64).extract 0 33
#guard (sha512 seed 128).extract 64 128 = Sha512.digest (seed ++ ⟨#[0, 0, 0, 1]⟩)
#guard sha512 seed 65 = (sha512 seed 128).extract 0 65

end Sanguine.Hash.Mgf1
