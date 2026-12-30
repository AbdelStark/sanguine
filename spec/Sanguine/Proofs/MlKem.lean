import Sanguine.MlKem.Kem

/-! Decapsulation returns one of two keys, selected by one comparison of the whole ciphertext, and
fails only when the re-encryption fails. -/

namespace Sanguine.Proofs

theorem mlkem_decaps_deterministic (p : MlKem.Params) (dk c : ByteArray) :
    MlKem.decapsInternal p dk c =
      (MlKem.reencrypt p dk c).map fun c' =>
        if c' = c then MlKem.acceptKey p dk c else MlKem.rejectKey p dk c := by
  show (MlKem.reencrypt p dk c >>= fun c' =>
    pure (if c ≠ c' then MlKem.rejectKey p dk c else MlKem.acceptKey p dk c)) = _
  cases MlKem.reencrypt p dk c with
  | error fault => rfl
  | ok c' =>
    show Except.ok _ = Except.ok _
    by_cases h : c' = c
    · simp [h]
    · simp [h, Ne.symm h]

theorem mlkem_implicit_rejection (p : MlKem.Params) (dk c c' : ByteArray)
    (hre : MlKem.reencrypt p dk c = .ok c') (hne : c' ≠ c) :
    MlKem.decapsInternal p dk c = .ok (MlKem.rejectKey p dk c) := by
  rw [mlkem_decaps_deterministic, hre]
  simp [Except.map, hne]

end Sanguine.Proofs
