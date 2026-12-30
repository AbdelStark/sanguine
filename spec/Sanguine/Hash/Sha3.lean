import Sanguine.Hash.Keccak

/-! SHA3-256 and SHA3-512 of FIPS 202, section 6.1. -/

namespace Sanguine.Hash.Sha3

def sha3_256 (message : ByteArray) : ByteArray := Keccak.sponge 136 0x06 message 32

def sha3_512 (message : ByteArray) : ByteArray := Keccak.sponge 72 0x06 message 64

/-! `spec.hash.known_answers`: the examples NIST publishes for messages of 0 and 1600 bits. -/

private def a3 : ByteArray := ⟨Array.replicate 200 0xa3⟩

#guard sha3_256 .empty = toBytesBE
    0xa7ffc6f8bf1ed76651c14756a061d662f580ff4de43b49fa82d80a4b80f8434a 32
#guard sha3_256 a3 = toBytesBE
    0x79f38adec5c20307a98ef76e8324afbfd46cfd81b22e3973c65fa1bd9de31787 32
#guard sha3_512 .empty = toBytesBE
    0xa69f73cca23a9ac5c8b567dc185a756e97c982164fe25859e0d1dcc1475c80a615b2123af1f5f94c11e3e9402c3ac558f500199d95b6d3e301758586281dcd26 64
#guard sha3_512 a3 = toBytesBE
    0xe76dfad22084a8b1467fcf2ffa58361bec7628edf5f3fdc0e4805dc48caeeca81b7c13c30adf52a3659584739a2df46be589c51ca1a4a8416df6545a1ce8ba00 64

end Sanguine.Hash.Sha3
