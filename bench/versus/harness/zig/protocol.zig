//! The harness protocol of `bench/versus/PROTOCOL.md`.
//!
//! An operation is a type with three parts: fields with its inputs, `prepare`, which fills them from the fixtures, and
//! `call`, which runs message `i`. The fields of the result of `call` are the `outputs` of the protocol.

const std = @import("std");

pub const Case = struct {
    id: []const u8,
    run: *const fn (*const Bench) anyerror!void,

    pub fn of(comptime id: []const u8, comptime Operation: type) Case {
        return .{ .id = id, .run = struct {
            fn run(bench: *const Bench) anyerror!void {
                return bench.measure(Operation);
            }
        }.run };
    }
};

/// One `run` command: the fixtures and the amount of work.
pub const Bench = struct {
    io: std.Io,
    arena: std.mem.Allocator,
    case: []const u8,
    fixtures: []const u8,
    warmup_ns: i96,
    batch: usize,
    samples: usize,

    /// A fixture of a known length.
    pub fn array(bench: *const Bench, comptime length: usize, name: []const u8) ![length]u8 {
        var out: [length]u8 = undefined;
        const text = try bench.find(name);
        if (text.len != 2 * length) return error.FixtureLength;
        _ = try std.fmt.hexToBytes(&out, text);
        return out;
    }

    /// `msg.0` to `msg.63`.
    pub fn messages(bench: *const Bench) ![64][32]u8 {
        var out: [64][32]u8 = undefined;
        for (&out, 0..) |*message, i| {
            var name: [8]u8 = undefined;
            message.* = try bench.array(32, try std.fmt.bufPrint(&name, "msg.{d}", .{i}));
        }
        return out;
    }

    fn find(bench: *const Bench, name: []const u8) ![]const u8 {
        var lines = std.mem.tokenizeScalar(u8, bench.fixtures, '\n');
        while (lines.next()) |line| {
            const space = std.mem.indexOfScalar(u8, line, ' ') orelse return error.FixtureLine;
            if (std.mem.eql(u8, line[0..space], name)) return line[space + 1 ..];
        }
        return error.NoSuchFixture;
    }

    /// ML-DSA signing goes through 64 messages, because its time depends on the message.
    fn cycle(bench: *const Bench) usize {
        const signs = std.mem.startsWith(u8, bench.case, "mldsa.") and std.mem.indexOf(u8, bench.case, ".sign") != null;
        return if (signs) 64 else 1;
    }

    fn measure(bench: *const Bench, comptime Operation: type) !void {
        const rounds = bench.batch / bench.cycle();
        if (rounds == 0 or bench.batch % bench.cycle() != 0) return error.BatchIsNotAMultipleOfTheCycle;
        var operation = try Operation.prepare(bench);

        const Result = @typeInfo(@TypeOf(Operation.call(&operation, 0))).error_union.payload;
        const results = try bench.arena.alloc(Result, bench.cycle());
        for (results, 0..) |*result, i| result.* = try operation.call(i);

        const warmup = bench.now();
        while (bench.now() - warmup < bench.warmup_ns) try runBatch(&operation, rounds, bench.cycle());

        const samples = try bench.arena.alloc(i96, bench.samples);
        for (samples) |*sample| {
            const start = bench.now();
            try runBatch(&operation, rounds, bench.cycle());
            sample.* = bench.now() - start;
        }
        try bench.print(Result, results, samples);
    }

    fn now(bench: *const Bench) i96 {
        return std.Io.Clock.awake.now(bench.io).nanoseconds;
    }

    fn print(bench: *const Bench, comptime Result: type, results: []const Result, samples: []const i96) !void {
        var buffer: [4096]u8 = undefined;
        var file = std.Io.File.stdout().writer(bench.io, &buffer);
        const out = &file.interface;
        try out.print("{{\"case\":\"{s}\",\"batch\":{d},\"samples_ns\":[", .{ bench.case, bench.batch });
        for (samples, 0..) |sample, i| try out.print("{s}{d}", .{ if (i == 0) "" else ",", sample });
        try out.writeAll("],\"outputs\":{");
        inline for (@typeInfo(Result).@"struct".field_names, 0..) |name, i| {
            try out.print("{s}\"{s}\":\"", .{ if (i == 0) "" else ",", name });
            for (results) |*result| try out.print("{x}", .{&@field(result, name)});
            try out.writeAll("\"");
        }
        try out.writeAll("}}\n");
        try out.flush();
    }
};

/// The compiler must assume that `doNotOptimizeAway` of a pointer reads and writes all memory it can reach. So no
/// operation can be dropped or moved out of the loop.
fn runBatch(operation: anytype, rounds: usize, cycle: usize) !void {
    for (0..rounds) |_| {
        for (0..cycle) |i| {
            std.mem.doNotOptimizeAway(operation);
            const result = try operation.call(i);
            std.mem.doNotOptimizeAway(&result);
        }
    }
}

/// Entry point of a harness. Every error ends with exit code 2.
pub fn main(init: std.process.Init, cases: []const Case) void {
    command(init, cases) catch |err| {
        std.debug.print("{t}\n", .{err});
        std.process.exit(2);
    };
}

fn command(init: std.process.Init, cases: []const Case) !void {
    const arena = init.arena.allocator();
    const args = try init.minimal.args.toSlice(arena);
    if (args.len == 2 and std.mem.eql(u8, args[1], "list")) {
        for (cases) |case| {
            try std.Io.File.stdout().writeStreamingAll(init.io, try std.fmt.allocPrint(arena, "{s}\n", .{case.id}));
        }
        return;
    }
    if (args.len != 7 or !std.mem.eql(u8, args[1], "run")) return error.Usage;
    const case = for (cases) |case| {
        if (std.mem.eql(u8, case.id, args[2])) break case;
    } else return error.UnknownCase;
    const bench: Bench = .{
        .io = init.io,
        .arena = arena,
        .case = case.id,
        .fixtures = try std.Io.Dir.cwd().readFileAlloc(init.io, args[3], arena, .limited(1 << 28)),
        .warmup_ns = @as(i96, try std.fmt.parseInt(u32, args[4], 10)) * std.time.ns_per_ms,
        .batch = try std.fmt.parseInt(usize, args[5], 10),
        .samples = try std.fmt.parseInt(usize, args[6], 10),
    };
    return case.run(&bench);
}
