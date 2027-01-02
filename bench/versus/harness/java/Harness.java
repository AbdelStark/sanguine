import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.Map;
import java.util.StringJoiner;
import java.util.TreeMap;

/**
 * Runs Bouncy Castle under the protocol of bench/versus/PROTOCOL.md.
 *
 * <pre>
 * Harness list
 * Harness run CASE FIXTURES WARMUP_MS BATCH SAMPLES
 * </pre>
 */
public final class Harness {
    /** Runs input {@code i} and stores its results in {@code out}, which the caller reuses. */
    interface Operation {
        void run(int i, byte[][] out) throws Exception;
    }

    /** Reads the fixtures and returns the operation. Nothing in it is timed. */
    interface Preparation {
        Operation prepare(Fixtures fixtures) throws Exception;
    }

    /** {@code names} are the results in the record, {@code cycle} is the number of different inputs. */
    record Benchmark(String[] names, int cycle, Preparation preparation) {}

    /** The values of one fixture file. */
    static final class Fixtures {
        private final Map<String, byte[]> values = new HashMap<>();

        Fixtures(Path file) throws IOException {
            for (String line : Files.readAllLines(file)) {
                String[] pair = line.split(" ");
                values.put(pair[0], HexFormat.of().parseHex(pair[1]));
            }
        }

        byte[] get(String name) {
            byte[] value = values.get(name);
            if (value == null) throw new IllegalArgumentException("the fixture file has no " + name);
            return value;
        }

        /** The messages {@code msg.0} to {@code msg.(count - 1)}. */
        byte[][] messages(int count) {
            byte[][] out = new byte[count][];
            for (int i = 0; i < count; i++) out[i] = get("msg." + i);
            return out;
        }
    }

    private static final String USAGE = "usage: Harness list | run CASE FIXTURES WARMUP_MS BATCH SAMPLES";

    /** Takes a byte of every result, so that the compiler cannot drop an operation. */
    private static volatile int sink;

    private static void runBatch(Operation operation, int batch, int cycle, byte[][] out) throws Exception {
        int fold = 0;
        int input = 0;
        for (int n = 0; n < batch; n++) {
            operation.run(input, out);
            fold ^= out[0][0] ^ out[1][0];
            if (++input == cycle) input = 0;
        }
        sink ^= fold;
    }

    private static String measure(String id, Benchmark benchmark, Path file, int warmupMs, int batch, int samples) throws Exception {
        Operation operation = benchmark.preparation().prepare(new Fixtures(file));
        String[] names = benchmark.names();
        int cycle = benchmark.cycle();
        // An operation with one result leaves the second slot as it is.
        byte[][] out = {new byte[1], new byte[1]};

        StringBuilder[] results = new StringBuilder[names.length];
        Arrays.setAll(results, k -> new StringBuilder());
        for (int i = 0; i < cycle; i++) {
            operation.run(i, out);
            for (int k = 0; k < names.length; k++) results[k].append(HexFormat.of().formatHex(out[k]));
        }

        long warm = System.nanoTime();
        while (System.nanoTime() - warm < warmupMs * 1_000_000L) runBatch(operation, batch, cycle, out);

        long[] times = new long[samples];
        for (int s = 0; s < samples; s++) {
            long start = System.nanoTime();
            runBatch(operation, batch, cycle, out);
            times[s] = System.nanoTime() - start;
        }

        StringJoiner outputs = new StringJoiner(",", "{", "}");
        for (int k = 0; k < names.length; k++) outputs.add("\"" + names[k] + "\":\"" + results[k] + "\"");
        return "{\"case\":\"" + id + "\",\"batch\":" + batch + ",\"samples_ns\":" + Arrays.toString(times).replace(" ", "")
            + ",\"outputs\":" + outputs + "}";
    }

    private static int count(String text, int least) {
        int value = Integer.parseInt(text);
        if (value < least) throw new IllegalArgumentException("not a count: " + text);
        return value;
    }

    public static void main(String[] args) {
        try {
            TreeMap<String, Benchmark> cases = BouncyCastle.cases();
            if (args.length == 1 && args[0].equals("list")) {
                System.out.println(String.join("\n", cases.keySet()));
                return;
            }
            if (args.length != 6 || !args[0].equals("run")) throw new IllegalArgumentException(USAGE);
            Benchmark benchmark = cases.get(args[1]);
            if (benchmark == null) throw new IllegalArgumentException("unknown case " + args[1]);
            int batch = count(args[4], 1);
            if (batch % benchmark.cycle() != 0) throw new IllegalArgumentException("BATCH is a multiple of " + benchmark.cycle() + " for " + args[1]);
            System.out.println(measure(args[1], benchmark, Path.of(args[2]), count(args[3], 0), batch, count(args[5], 1)));
            System.err.println("sink " + sink);
        } catch (Exception error) {
            System.err.println("harness: " + error);
            System.exit(2);
        }
    }
}
