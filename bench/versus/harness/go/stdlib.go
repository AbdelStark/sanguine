package main

import (
	"crypto/mldsa"
	"crypto/mlkem"
	"crypto/mlkem/mlkemtest"
	"crypto/sha256"
	"crypto/sha3"
	"crypto/sha512"
	"slices"
	"strconv"
)

// The standard library has no ML-KEM-512 and no SLH-DSA. Its private keys are seeds.
func standardLibrary() library {
	l := library{}
	addStdMLKEM(l, "mlkem.768", mlkem.NewEncapsulationKey768, mlkem.NewDecapsulationKey768, mlkemtest.Encapsulate768)
	addStdMLKEM(l, "mlkem.1024", mlkem.NewEncapsulationKey1024, mlkem.NewDecapsulationKey1024, mlkemtest.Encapsulate1024)
	addStdMLDSA(l, "mldsa.44", mldsa.MLDSA44())
	addStdMLDSA(l, "mldsa.65", mldsa.MLDSA65())
	addStdMLDSA(l, "mldsa.87", mldsa.MLDSA87())

	addHash(l, "sha256", 32, func(out, data []byte) { d := sha256.Sum256(data); copy(out, d[:]) })
	addHash(l, "sha512", 64, func(out, data []byte) { d := sha512.Sum512(data); copy(out, d[:]) })
	addHash(l, "sha3-256", 32, func(out, data []byte) { d := sha3.Sum256(data); copy(out, d[:]) })
	addHash(l, "sha3-512", 64, func(out, data []byte) { d := sha3.Sum512(data); copy(out, d[:]) })
	addHash(l, "shake128", 32, func(out, data []byte) { copy(out, sha3.SumSHAKE128(data, 32)) })
	addHash(l, "shake256", 64, func(out, data []byte) { copy(out, sha3.SumSHAKE256(data, 64)) })
	return l
}

type encapsulationKey interface{ Bytes() []byte }

type decapsulationKey[E encapsulationKey] interface {
	EncapsulationKey() E
	Decapsulate(ciphertext []byte) ([]byte, error)
}

// encapsulate is the one of mlkemtest, which takes the randomness. The one of the key object draws its own.
func addStdMLKEM[E encapsulationKey, D decapsulationKey[E]](
	l library, set string,
	parsePublic func([]byte) (E, error),
	parsePrivate func([]byte) (D, error),
	encapsulate func(E, []byte) (sharedKey, ciphertext []byte, err error),
) {
	seedOf := func(f fixtures) []byte { return slices.Concat(f.get("d"), f.get("z")) }

	l.add(set+".keygen", []string{"ek"}, func(f fixtures) operation {
		seed := seedOf(f)
		return func(_ int, out *results) {
			out[0] = must(parsePrivate(seed)).EncapsulationKey().Bytes()
		}
	})
	l.add(set+".encaps", []string{"ct", "ss"}, func(f fixtures) operation {
		encoded, m := f.get("ek"), f.get("m")
		return func(_ int, out *results) {
			ss, ct, err := encapsulate(must(parsePublic(encoded)), m)
			check(err)
			out[0], out[1] = ct, ss
		}
	})
	l.add(set+".encaps.ready", []string{"ct", "ss"}, func(f fixtures) operation {
		key, m := must(parsePublic(f.get("ek"))), f.get("m")
		return func(_ int, out *results) {
			ss, ct, err := encapsulate(key, m)
			check(err)
			out[0], out[1] = ct, ss
		}
	})
	l.add(set+".decaps", []string{"ss"}, func(f fixtures) operation {
		seed, ct := seedOf(f), f.get("ct")
		return func(_ int, out *results) {
			out[0] = must(must(parsePrivate(seed)).Decapsulate(ct))
		}
	})
	l.add(set+".decaps.ready", []string{"ss"}, func(f fixtures) operation {
		key, ct := must(parsePrivate(seedOf(f))), f.get("ct")
		return func(_ int, out *results) {
			out[0] = must(key.Decapsulate(ct))
		}
	})
}

func addStdMLDSA(l library, set string, params mldsa.Parameters) {
	l.add(set+".keygen", []string{"pk"}, func(f fixtures) operation {
		xi := f.get("xi")
		return func(_ int, out *results) {
			out[0] = must(mldsa.NewPrivateKey(params, xi)).PublicKey().Bytes()
		}
	})
	l[set+".sign"] = benchmark{[]string{"sigs"}, signCycle, func(f fixtures) operation {
		xi, messages := f.get("xi"), f.messages()
		return func(i int, out *results) {
			out[0] = must(must(mldsa.NewPrivateKey(params, xi)).SignDeterministic(messages[i], nil))
		}
	}}
	l[set+".sign.ready"] = benchmark{[]string{"sigs"}, signCycle, func(f fixtures) operation {
		key, messages := must(mldsa.NewPrivateKey(params, f.get("xi"))), f.messages()
		return func(i int, out *results) {
			out[0] = must(key.SignDeterministic(messages[i], nil))
		}
	}}
	l.add(set+".verify", []string{"ok"}, func(f fixtures) operation {
		encoded, sig, msg := f.get("pk"), f.get("sig.0"), f.get("msg.0")
		return func(_ int, out *results) {
			out[0] = verified(mldsa.Verify(must(mldsa.NewPublicKey(params, encoded)), msg, sig, nil) == nil)
		}
	})
	l.add(set+".verify.ready", []string{"ok"}, func(f fixtures) operation {
		key, sig, msg := must(mldsa.NewPublicKey(params, f.get("pk"))), f.get("sig.0"), f.get("msg.0")
		return func(_ int, out *results) {
			out[0] = verified(mldsa.Verify(key, msg, sig, nil) == nil)
		}
	})
}

func addHash(l library, name string, length int, sum func(out, data []byte)) {
	for _, size := range []int{32, 16384} {
		l.add("hash."+name+"."+strconv.Itoa(size), []string{"out"}, func(f fixtures) operation {
			data := f.get("data")[:size]
			digest := make([]byte, length)
			return func(_ int, out *results) {
				sum(digest, data)
				out[0] = digest
			}
		})
	}
}
