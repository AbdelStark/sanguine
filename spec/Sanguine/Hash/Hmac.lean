import Sanguine.Hash.Sha256
import Sanguine.Hash.Sha512

/-! HMAC of RFC 2104, section 2, over SHA-256 and SHA-512. -/

namespace Sanguine.Hash.Hmac

/-- HMAC over a hash with blocks of `block` bytes. A key longer than a block is replaced by its digest. -/
def hmac (digest : ByteArray → ByteArray) (block : Nat) (key message : ByteArray) : ByteArray :=
  let key := if key.size > block then digest key else key
  let pad (byte : UInt8) : ByteArray :=
    (block - key.size).fold (fun _ _ out => out.push byte) ⟨key.data.map (· ^^^ byte)⟩
  digest (pad 0x5c ++ digest (pad 0x36 ++ message))

def sha256 (key message : ByteArray) : ByteArray := hmac Sha256.digest 64 key message

def sha512 (key message : ByteArray) : ByteArray := hmac Sha512.digest 128 key message

/-! RFC 4231, test case 2, which tells the two pads apart. -/

#guard sha256 "Jefe".toUTF8 "what do ya want for nothing?".toUTF8 = toBytesBE
    0x5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843 32
#guard sha512 "Jefe".toUTF8 "what do ya want for nothing?".toUTF8 = toBytesBE
    0x164b7a7bfcf819e2e395fbe73b56e0a387bd64222e831fd610270cd7ea2505549758bf75c05a994a6d034f65f8f0e6fdcaeab1a34d4a6b4b636e070a38bce737 64

/-! A key is hashed when it is longer than a block, and not when it fills one. -/

private def key (size : Nat) : ByteArray := ⟨Array.replicate size 0xaa⟩
private def message : ByteArray := "message".toUTF8

#guard sha256 (key 65) message = sha256 (Sha256.digest (key 65)) message
#guard sha256 (key 64) message ≠ sha256 (Sha256.digest (key 64)) message
#guard sha512 (key 129) message = sha512 (Sha512.digest (key 129)) message
#guard sha512 (key 128) message ≠ sha512 (Sha512.digest (key 128)) message

end Sanguine.Hash.Hmac
