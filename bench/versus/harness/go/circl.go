package main

import (
	"slices"

	"github.com/cloudflare/circl/kem"
	"github.com/cloudflare/circl/kem/mlkem/mlkem1024"
	"github.com/cloudflare/circl/kem/mlkem/mlkem512"
	"github.com/cloudflare/circl/kem/mlkem/mlkem768"
	"github.com/cloudflare/circl/sign"
	"github.com/cloudflare/circl/sign/mldsa/mldsa44"
	"github.com/cloudflare/circl/sign/mldsa/mldsa65"
	"github.com/cloudflare/circl/sign/mldsa/mldsa87"
	"github.com/cloudflare/circl/sign/slhdsa"
)

func circl() library {
	l := library{}
	addCirclMLKEM(l, "mlkem.512", mlkem512.Scheme())
	addCirclMLKEM(l, "mlkem.768", mlkem768.Scheme())
	addCirclMLKEM(l, "mlkem.1024", mlkem1024.Scheme())
	addCirclMLDSA(l, "mldsa.44", mldsa44.Scheme())
	addCirclMLDSA(l, "mldsa.65", mldsa65.Scheme())
	addCirclMLDSA(l, "mldsa.87", mldsa87.Scheme())
	for set, id := range map[string]slhdsa.ID{
		"sha2-128s": slhdsa.SHA2_128s, "sha2-128f": slhdsa.SHA2_128f,
		"sha2-192s": slhdsa.SHA2_192s, "sha2-192f": slhdsa.SHA2_192f,
		"sha2-256s": slhdsa.SHA2_256s, "sha2-256f": slhdsa.SHA2_256f,
		"shake-128s": slhdsa.SHAKE_128s, "shake-128f": slhdsa.SHAKE_128f,
		"shake-192s": slhdsa.SHAKE_192s, "shake-192f": slhdsa.SHAKE_192f,
		"shake-256s": slhdsa.SHAKE_256s, "shake-256f": slhdsa.SHAKE_256f,
	} {
		addCirclSLHDSA(l, "slhdsa."+set, id)
	}
	return l
}

func addCirclMLKEM(l library, set string, scheme kem.Scheme) {
	l.add(set+".keygen", []string{"ek", "dk"}, func(f fixtures) operation {
		seed := slices.Concat(f.get("d"), f.get("z"))
		return func(_ int, out *results) {
			public, private := scheme.DeriveKeyPair(seed)
			out[0], out[1] = must(public.MarshalBinary()), must(private.MarshalBinary())
		}
	})
	l.add(set+".encaps", []string{"ct", "ss"}, func(f fixtures) operation {
		encoded, m := f.get("ek"), f.get("m")
		return func(_ int, out *results) {
			ct, ss, err := scheme.EncapsulateDeterministically(must(scheme.UnmarshalBinaryPublicKey(encoded)), m)
			check(err)
			out[0], out[1] = ct, ss
		}
	})
	l.add(set+".encaps.ready", []string{"ct", "ss"}, func(f fixtures) operation {
		key, m := must(scheme.UnmarshalBinaryPublicKey(f.get("ek"))), f.get("m")
		return func(_ int, out *results) {
			ct, ss, err := scheme.EncapsulateDeterministically(key, m)
			check(err)
			out[0], out[1] = ct, ss
		}
	})
	l.add(set+".decaps", []string{"ss"}, func(f fixtures) operation {
		encoded, ct := f.get("dk"), f.get("ct")
		return func(_ int, out *results) {
			out[0] = must(scheme.Decapsulate(must(scheme.UnmarshalBinaryPrivateKey(encoded)), ct))
		}
	})
	l.add(set+".decaps.ready", []string{"ss"}, func(f fixtures) operation {
		key, ct := must(scheme.UnmarshalBinaryPrivateKey(f.get("dk"))), f.get("ct")
		return func(_ int, out *results) {
			out[0] = must(scheme.Decapsulate(key, ct))
		}
	})
}

// The Sign of these schemes is the deterministic variant.
func addCirclMLDSA(l library, set string, scheme sign.Scheme) {
	l.add(set+".keygen", []string{"pk", "sk"}, func(f fixtures) operation {
		xi := f.get("xi")
		return func(_ int, out *results) {
			public, private := scheme.DeriveKey(xi)
			out[0], out[1] = must(public.MarshalBinary()), must(private.MarshalBinary())
		}
	})
	l[set+".sign"] = benchmark{[]string{"sigs"}, signCycle, func(f fixtures) operation {
		encoded, messages := f.get("sk"), f.messages()
		return func(i int, out *results) {
			out[0] = scheme.Sign(must(scheme.UnmarshalBinaryPrivateKey(encoded)), messages[i], nil)
		}
	}}
	l[set+".sign.ready"] = benchmark{[]string{"sigs"}, signCycle, func(f fixtures) operation {
		key, messages := must(scheme.UnmarshalBinaryPrivateKey(f.get("sk"))), f.messages()
		return func(i int, out *results) {
			out[0] = scheme.Sign(key, messages[i], nil)
		}
	}}
	l.add(set+".verify", []string{"ok"}, func(f fixtures) operation {
		encoded, sig, msg := f.get("pk"), f.get("sig.0"), f.get("msg.0")
		return func(_ int, out *results) {
			out[0] = verified(scheme.Verify(must(scheme.UnmarshalBinaryPublicKey(encoded)), msg, sig, nil))
		}
	})
	l.add(set+".verify.ready", []string{"ok"}, func(f fixtures) operation {
		key, sig, msg := must(scheme.UnmarshalBinaryPublicKey(f.get("pk"))), f.get("sig.0"), f.get("msg.0")
		return func(_ int, out *results) {
			out[0] = verified(scheme.Verify(key, msg, sig, nil))
		}
	})
}

// The package functions are used and not the generic scheme, which derives other seeds and signs with fresh randomness.
func addCirclSLHDSA(l library, set string, id slhdsa.ID) {
	l.add(set+".keygen", []string{"pk", "sk"}, func(f fixtures) operation {
		random := newTape(f.get("skseed"), f.get("skprf"), f.get("pkseed"))
		return func(_ int, out *results) {
			public, private, err := slhdsa.GenerateKey(random.rewind(), id)
			check(err)
			out[0], out[1] = must(public.MarshalBinary()), must(private.MarshalBinary())
		}
	})
	l.add(set+".sign", []string{"sig"}, func(f fixtures) operation {
		encoded, msg := f.get("sk"), f.get("msg.0")
		return func(_ int, out *results) {
			key := slhdsa.PrivateKey{ID: id}
			check(key.UnmarshalBinary(encoded))
			out[0] = must(slhdsa.SignDeterministic(&key, slhdsa.NewMessage(msg), nil))
		}
	})
	l.add(set+".verify", []string{"ok"}, func(f fixtures) operation {
		encoded, sig, msg := f.get("pk"), f.get("sig.0"), f.get("msg.0")
		return func(_ int, out *results) {
			key := slhdsa.PublicKey{ID: id}
			check(key.UnmarshalBinary(encoded))
			out[0] = verified(slhdsa.Verify(&key, slhdsa.NewMessage(msg), sig, nil))
		}
	})
}
