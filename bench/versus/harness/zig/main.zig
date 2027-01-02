//! `std.crypto` of Zig: ML-KEM, ML-DSA and the hash functions. It has no SLH-DSA.

const std = @import("std");
const crypto = std.crypto;
const protocol = @import("protocol.zig");
const Bench = protocol.Bench;
const Case = protocol.Case;

pub fn main(init: std.process.Init) void {
    protocol.main(init, &cases);
}

const cases = mlKem("512", crypto.kem.ml_kem.MLKem512) ++
    mlKem("768", crypto.kem.ml_kem.MLKem768) ++
    mlKem("1024", crypto.kem.ml_kem.MLKem1024) ++
    mlDsa("44", crypto.sign.mldsa.MLDSA44) ++
    mlDsa("65", crypto.sign.mldsa.MLDSA65) ++
    mlDsa("87", crypto.sign.mldsa.MLDSA87) ++
    hash("sha256", crypto.hash.sha2.Sha256, 32) ++
    hash("sha512", crypto.hash.sha2.Sha512, 64) ++
    hash("sha3-256", crypto.hash.sha3.Sha3_256, 32) ++
    hash("sha3-512", crypto.hash.sha3.Sha3_512, 64) ++
    hash("shake128", crypto.hash.sha3.Shake128, 32) ++
    hash("shake256", crypto.hash.sha3.Shake256, 64);

fn mlKem(comptime set: []const u8, comptime Kem: type) [5]Case {
    const PublicKey = Kem.PublicKey;
    const SecretKey = Kem.SecretKey;
    const Ciphertext = [Kem.ciphertext_length]u8;
    const Shared = [Kem.shared_length]u8;
    const Encapsulated = struct { ct: Ciphertext, ss: Shared };

    const Keygen = struct {
        seed: [Kem.seed_length]u8,

        pub fn prepare(bench: *const Bench) !@This() {
            return .{ .seed = try bench.array(32, "d") ++ try bench.array(32, "z") };
        }

        pub fn call(self: *const @This(), _: usize) !struct {
            ek: [PublicKey.encoded_length]u8,
            dk: [SecretKey.encoded_length]u8,
        } {
            const pair = try Kem.KeyPair.generateDeterministic(self.seed);
            return .{ .ek = pair.public_key.toBytes(), .dk = pair.secret_key.toBytes() };
        }
    };
    const Encaps = struct {
        ek: [PublicKey.encoded_length]u8,
        m: [Kem.encaps_seed_length]u8,

        pub fn prepare(bench: *const Bench) !@This() {
            return .{ .ek = try bench.array(PublicKey.encoded_length, "ek"), .m = try bench.array(32, "m") };
        }

        pub fn call(self: *const @This(), _: usize) !Encapsulated {
            const ek = try PublicKey.fromBytes(&self.ek);
            const result = ek.encapsDeterministic(&self.m);
            return .{ .ct = result.ciphertext, .ss = result.shared_secret };
        }
    };
    const EncapsReady = struct {
        ek: PublicKey,
        m: [Kem.encaps_seed_length]u8,

        pub fn prepare(bench: *const Bench) !@This() {
            const plain = try Encaps.prepare(bench);
            return .{ .ek = try PublicKey.fromBytes(&plain.ek), .m = plain.m };
        }

        pub fn call(self: *const @This(), _: usize) !Encapsulated {
            const result = self.ek.encapsDeterministic(&self.m);
            return .{ .ct = result.ciphertext, .ss = result.shared_secret };
        }
    };
    const Decaps = struct {
        dk: [SecretKey.encoded_length]u8,
        ct: Ciphertext,

        pub fn prepare(bench: *const Bench) !@This() {
            return .{
                .dk = try bench.array(SecretKey.encoded_length, "dk"),
                .ct = try bench.array(Kem.ciphertext_length, "ct"),
            };
        }

        pub fn call(self: *const @This(), _: usize) !struct { ss: Shared } {
            const dk = try SecretKey.fromBytes(&self.dk);
            return .{ .ss = try dk.decaps(&self.ct) };
        }
    };
    const DecapsReady = struct {
        dk: SecretKey,
        ct: Ciphertext,

        pub fn prepare(bench: *const Bench) !@This() {
            const plain = try Decaps.prepare(bench);
            return .{ .dk = try SecretKey.fromBytes(&plain.dk), .ct = plain.ct };
        }

        pub fn call(self: *const @This(), _: usize) !struct { ss: Shared } {
            return .{ .ss = try self.dk.decaps(&self.ct) };
        }
    };
    return .{
        .of("mlkem." ++ set ++ ".keygen", Keygen),
        .of("mlkem." ++ set ++ ".encaps", Encaps),
        .of("mlkem." ++ set ++ ".encaps.ready", EncapsReady),
        .of("mlkem." ++ set ++ ".decaps", Decaps),
        .of("mlkem." ++ set ++ ".decaps.ready", DecapsReady),
    };
}

fn mlDsa(comptime set: []const u8, comptime Dsa: type) [5]Case {
    const PublicKey = Dsa.PublicKey;
    const SecretKey = Dsa.SecretKey;
    const Signature = Dsa.Signature;
    const Valid = struct { ok: [1]u8 };

    const Keygen = struct {
        xi: [Dsa.seed_length]u8,

        pub fn prepare(bench: *const Bench) !@This() {
            return .{ .xi = try bench.array(32, "xi") };
        }

        pub fn call(self: *const @This(), _: usize) !struct {
            pk: [PublicKey.encoded_length]u8,
            sk: [SecretKey.encoded_length]u8,
        } {
            const pair = try Dsa.KeyPair.generateDeterministic(self.xi);
            return .{ .pk = pair.public_key.toBytes(), .sk = pair.secret_key.toBytes() };
        }
    };
    const SignReady = struct {
        sk: SecretKey,
        messages: [64][32]u8,

        pub fn prepare(bench: *const Bench) !@This() {
            const sk = try bench.array(SecretKey.encoded_length, "sk");
            return .{ .sk = try SecretKey.fromBytes(sk), .messages = try bench.messages() };
        }

        pub fn call(self: *const @This(), i: usize) !struct { sigs: [Signature.encoded_length]u8 } {
            return .{ .sigs = try sign(&self.sk, &self.messages[i]) };
        }

        fn sign(sk: *const SecretKey, message: []const u8) ![Signature.encoded_length]u8 {
            var signer = try sk.signer(null); // null: the deterministic variant
            signer.update(message);
            return signer.finalize().toBytes();
        }
    };
    const Sign = struct {
        sk: [SecretKey.encoded_length]u8,
        messages: [64][32]u8,

        pub fn prepare(bench: *const Bench) !@This() {
            return .{ .sk = try bench.array(SecretKey.encoded_length, "sk"), .messages = try bench.messages() };
        }

        pub fn call(self: *const @This(), i: usize) !struct { sigs: [Signature.encoded_length]u8 } {
            const sk = try SecretKey.fromBytes(self.sk);
            return .{ .sigs = try SignReady.sign(&sk, &self.messages[i]) };
        }
    };
    const Verify = struct {
        pk: [PublicKey.encoded_length]u8,
        sig: [Signature.encoded_length]u8,
        message: [32]u8,

        pub fn prepare(bench: *const Bench) !@This() {
            return .{
                .pk = try bench.array(PublicKey.encoded_length, "pk"),
                .sig = try bench.array(Signature.encoded_length, "sig.0"),
                .message = try bench.array(32, "msg.0"),
            };
        }

        pub fn call(self: *const @This(), _: usize) !Valid {
            const pk = try PublicKey.fromBytes(self.pk);
            const sig = try Signature.fromBytes(self.sig);
            try sig.verify(&self.message, pk);
            return .{ .ok = .{1} };
        }
    };
    const VerifyReady = struct {
        pk: PublicKey,
        sig: [Signature.encoded_length]u8,
        message: [32]u8,

        pub fn prepare(bench: *const Bench) !@This() {
            const plain = try Verify.prepare(bench);
            return .{ .pk = try PublicKey.fromBytes(plain.pk), .sig = plain.sig, .message = plain.message };
        }

        pub fn call(self: *const @This(), _: usize) !Valid {
            const sig = try Signature.fromBytes(self.sig);
            try sig.verify(&self.message, self.pk);
            return .{ .ok = .{1} };
        }
    };
    return .{
        .of("mldsa." ++ set ++ ".keygen", Keygen),
        .of("mldsa." ++ set ++ ".sign", Sign),
        .of("mldsa." ++ set ++ ".sign.ready", SignReady),
        .of("mldsa." ++ set ++ ".verify", Verify),
        .of("mldsa." ++ set ++ ".verify.ready", VerifyReady),
    };
}

fn hash(comptime name: []const u8, comptime Hash: type, comptime output: usize) [2]Case {
    const Digest = struct {
        fn of(comptime size: usize) type {
            return struct {
                data: []const u8,

                pub fn prepare(bench: *const Bench) !@This() {
                    const data = try bench.arena.create([16384]u8);
                    data.* = try bench.array(16384, "data");
                    return .{ .data = data[0..size] };
                }

                pub fn call(self: *const @This(), _: usize) !struct { out: [output]u8 } {
                    var out: [output]u8 = undefined;
                    Hash.hash(self.data, &out, .{});
                    return .{ .out = out };
                }
            };
        }
    };
    return .{
        .of("hash." ++ name ++ ".32", Digest.of(32)),
        .of("hash." ++ name ++ ".16384", Digest.of(16384)),
    };
}
