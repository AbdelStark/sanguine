/-! The trace points of RFC-0016, with the names and kinds of their members. -/

namespace Sanguine.Trace

inductive Kind where
  | bytes
  | integer
  | token (words : List String)
  deriving Repr, DecidableEq

structure Member where
  name : String
  kind : Kind
  optional : Bool := false
  deriving Repr, DecidableEq

structure Point where
  name : String
  input : List Member
  output : List Member
  /-- Whether a record must name a profile. -/
  profile : Bool := true
  deriving Repr, DecidableEq

/-- Members that hold bytes, their names separated by spaces. -/
private def bytes (names : String) : List Member := (names.splitOn " ").map ({ name := ·, kind := .bytes })

private def integers (names : String) : List Member := (names.splitOn " ").map ({ name := ·, kind := .integer })

private def token (name : String) (words : List String) : List Member := [{ name, kind := .token words }]

private def optional (members : List Member) : List Member := members.map ({ · with optional := true })

def catalogue : List Point := [
  { name := "hash.sha256.compress", input := bytes "state block", output := bytes "state", profile := false },
  { name := "hash.sha512.compress", input := bytes "state block", output := bytes "state", profile := false },
  { name := "hash.keccak.f1600", input := bytes "state", output := bytes "state", profile := false },
  { name := "hash.shake.squeeze", input := integers "bits total first" ++ bytes "data", output := bytes "out"
    profile := false },
  { name := "ntt.3329.forward", input := bytes "f", output := bytes "f_hat", profile := false },
  { name := "ntt.3329.inverse", input := bytes "f_hat", output := bytes "f", profile := false },
  { name := "ntt.3329.multiply", input := bytes "a_hat b_hat", output := bytes "c_hat", profile := false },
  { name := "ntt.8380417.forward", input := bytes "f", output := bytes "f_hat", profile := false },
  { name := "ntt.8380417.inverse", input := bytes "f_hat", output := bytes "f", profile := false },
  { name := "mlkem.sample_ntt", input := bytes "b", output := bytes "a_hat", profile := false },
  { name := "mlkem.sample_cbd", input := integers "eta" ++ bytes "b", output := bytes "f", profile := false },
  { name := "mlkem.kpke.keygen", input := bytes "d", output := bytes "ek dk_pke" },
  { name := "mlkem.kpke.encrypt", input := bytes "ek m r", output := bytes "c" },
  { name := "mlkem.kpke.decrypt", input := bytes "dk_pke c", output := bytes "m" },
  { name := "mlkem.keygen", input := bytes "d z", output := bytes "ek dk" },
  { name := "mlkem.encaps", input := bytes "ek m", output := bytes "c k" },
  { name := "mlkem.decaps", input := bytes "dk c", output := bytes "k" },
  { name := "mldsa.expand_a", input := bytes "rho", output := bytes "a_hat" },
  { name := "mldsa.expand_s", input := bytes "rho_prime", output := bytes "s1 s2" },
  { name := "mldsa.expand_mask", input := bytes "rho_pp" ++ integers "kappa", output := bytes "y" },
  { name := "mldsa.sample_in_ball", input := bytes "c_tilde", output := bytes "c" },
  { name := "mldsa.power2round", input := bytes "t", output := bytes "t1 t0" },
  { name := "mldsa.decompose", input := bytes "r", output := bytes "r1 r0" },
  { name := "mldsa.make_hint", input := bytes "z r", output := bytes "h" },
  { name := "mldsa.use_hint", input := bytes "h r", output := bytes "r1" },
  { name := "mldsa.keygen", input := bytes "xi", output := bytes "pk sk" },
  { name := "mldsa.sign", input := bytes "sk m rnd", output := bytes "sig" },
  { name := "mldsa.verify", input := bytes "pk m sig", output := integers "valid" },
  { name := "slh.wots.chain", input := integers "i s" ++ bytes "x pk_seed adrs", output := bytes "y" },
  { name := "slh.wots.pkgen", input := bytes "sk_seed pk_seed adrs", output := bytes "pk" },
  { name := "slh.wots.pk_from_sig", input := bytes "sig m pk_seed adrs", output := bytes "pk" },
  { name := "slh.xmss.node", input := integers "i z" ++ bytes "sk_seed pk_seed adrs", output := bytes "node" },
  { name := "slh.xmss.pk_from_sig", input := integers "idx" ++ bytes "sig_xmss m pk_seed adrs"
    output := bytes "root" },
  { name := "slh.fors.node", input := integers "i z" ++ bytes "sk_seed pk_seed adrs", output := bytes "node" },
  { name := "slh.fors.pk_from_sig", input := bytes "sig_fors md pk_seed adrs", output := bytes "pk" },
  { name := "slh.ht.verify", input := integers "idx_leaf" ++ bytes "m sig_ht pk_seed idx_tree pk_root"
    output := integers "valid" },
  { name := "slh.keygen", input := bytes "sk_seed sk_prf pk_seed", output := bytes "sk pk" },
  { name := "slh.sign", input := bytes "sk m" ++ optional (bytes "addrnd"), output := bytes "sig" },
  { name := "slh.verify", input := bytes "pk m sig", output := integers "valid" },
  { name := "shrincs.wotsc.grind", input := bytes "pk_seed digest" ++ integers "index height"
    output := integers "counter" ++ bytes "indexes" },
  { name := "shrincs.wotsc.pk_from_sig", input := bytes "pk_seed digest sig" ++ integers "index height"
    output := bytes "pk" },
  { name := "shrincs.fxmss.node", input := bytes "sk_seed pk_seed" ++ integers "shape depth index height"
    output := bytes "node" },
  { name := "shrincs.fxmss.pk_from_sig", input := bytes "pk_seed digest sig" ++ integers "index height"
    output := bytes "root" },
  { name := "shrincs.leaf_select", input := integers "shape depth" ++ bytes "counter"
    output := integers "selected" ++ optional (integers "index height") },
  { name := "shrincs.keygen", input := bytes "seed" ++ integers "shape depth", output := bytes "pk sk" },
  { name := "shrincs.sign"
    input := bytes "sk msg ctx" ++ optional (integers "counter" ++ bytes "opt_rand")
    output := bytes "sig" ++ integers "stateful" },
  { name := "shrincs.verify", input := bytes "pk msg ctx sig", output := integers "valid" },
  { name := "shrincs.signer.step"
    input := token "event" ["enroll", "request", "lose", "mark_uncertain", "exhaust", "fail_next_write", "seek"]
      ++ optional (integers "key shape depth capacity counter" ++ bytes "seed msg")
    output := optional (token "enrollment" ["enrolled", "known", "refused"]
      ++ token "reservation" ["reserved", "missing", "uncertain", "exhausted"]
      ++ token "path" ["stateful", "stateless"]
      ++ token "reason" ["missing", "uncertain", "exhausted", "out_of_range"]
      ++ integers "counter moved peek") },
  { name := "marrow.draws"
    input := token "op" ["keygen", "transfuse", "absorb", "seal", "seal_deterministic", "verify", "keygen_vein",
      "seal_vein_stateful", "seal_vein_stateless"]
    output := bytes "draws" }]

#guard catalogue.length = 49 && (catalogue.map (·.name)).Nodup
#guard ["hash.", "ntt.", "mlkem.", "mldsa.", "slh.", "shrincs.", "marrow."].map
  (fun area => catalogue.countP (·.name.startsWith area)) = [4, 5, 8, 11, 11, 9, 1]
#guard catalogue.all fun p => (p.input.map (·.name)).Nodup && (p.output.map (·.name)).Nodup

end Sanguine.Trace
