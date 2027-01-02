// Command versus runs one Go library under the protocol of bench/versus/PROTOCOL.md.
//
//	versus LIBRARY list
//	versus LIBRARY run CASE FIXTURES WARMUP_MS BATCH SAMPLES
package main

import (
	"bytes"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"os"
	"runtime"
	"slices"
	"strconv"
	"strings"
	"time"
)

// results holds what one operation returned, in the order of benchmark.names.
type results [2][]byte

// An operation stores its results in out, which the caller reuses, so that the loop allocates nothing of its own.
type operation func(i int, out *results)

type benchmark struct {
	names []string // the names of the results in the record
	cycle int      // the number of different inputs
	// prepare reads the fixtures and returns the operation. Nothing in it is timed.
	prepare func(fixtures) operation
}

// A library maps case ids to benchmarks.
type library map[string]benchmark

func (l library) add(id string, names []string, prepare func(fixtures) operation) {
	l[id] = benchmark{names: names, cycle: 1, prepare: prepare}
}

type fixtures map[string][]byte

func (f fixtures) get(name string) []byte {
	value, ok := f[name]
	if !ok {
		fail("the fixture file has no %s", name)
	}
	return value
}

// messages returns the 64 messages of an ML-DSA file.
func (f fixtures) messages() [][]byte {
	out := make([][]byte, signCycle)
	for i := range out {
		out[i] = f.get(fmt.Sprintf("msg.%d", i))
	}
	return out
}

func readFixtures(path string) fixtures {
	text, err := os.ReadFile(path)
	check(err)
	f := fixtures{}
	for line := range bytes.Lines(text) {
		name, value, ok := strings.Cut(strings.TrimSpace(string(line)), " ")
		if !ok {
			fail("%s: a line has no value", path)
		}
		f[name], err = hex.DecodeString(value)
		check(err)
	}
	return f
}

const signCycle = 64

var (
	sink     byte
	accepted = []byte{1}
)

// must and verified serve the operations: a library that returns an error ends the process.
func must[T any](value T, err error) T {
	check(err)
	return value
}

func verified(ok bool) []byte {
	if !ok {
		fail("the signature of the fixture was refused")
	}
	return accepted
}

func check(err error) {
	if err != nil {
		fail("%v", err)
	}
}

func fail(format string, args ...any) {
	fmt.Fprintf(os.Stderr, "versus: "+format+"\n", args...)
	os.Exit(2)
}

func runBatch(op operation, batch, cycle int, out *results) {
	fold := byte(0)
	input := 0
	for range batch {
		op(input, out)
		fold ^= out[0][0] ^ out[1][0]
		if input++; input == cycle {
			input = 0
		}
	}
	sink ^= fold
}

type record struct {
	Case    string            `json:"case"`
	Batch   int               `json:"batch"`
	Samples []int64           `json:"samples_ns"`
	Outputs map[string]string `json:"outputs"`
}

func run(b benchmark, id, path string, warmup time.Duration, batch, samples int) record {
	op := b.prepare(readFixtures(path))
	// An operation with one result leaves the second slot as it is.
	out := &results{accepted, accepted}

	outputs := map[string]string{}
	for i := range b.cycle {
		op(i, out)
		for k, name := range b.names {
			outputs[name] += hex.EncodeToString(out[k])
		}
	}

	for start := time.Now(); time.Since(start) < warmup; {
		runBatch(op, batch, b.cycle, out)
	}
	times := make([]int64, samples)
	for i := range times {
		start := time.Now()
		runBatch(op, batch, b.cycle, out)
		times[i] = time.Since(start).Nanoseconds()
	}
	return record{id, batch, times, outputs}
}

func main() {
	// The garbage collector shares the one thread, so its work is inside the samples.
	runtime.GOMAXPROCS(1)

	args := os.Args[1:]
	if len(args) < 2 {
		fail("usage: versus LIBRARY list | run CASE FIXTURES WARMUP_MS BATCH SAMPLES")
	}
	var lib library
	switch args[0] {
	case "stdlib":
		lib = standardLibrary()
	case "circl":
		lib = circl()
	default:
		fail("unknown library %s", args[0])
	}

	switch {
	case args[1] == "list" && len(args) == 2:
		ids := make([]string, 0, len(lib))
		for id := range lib {
			ids = append(ids, id)
		}
		slices.Sort(ids)
		fmt.Println(strings.Join(ids, "\n"))
	case args[1] == "run" && len(args) == 7:
		b, ok := lib[args[2]]
		if !ok {
			fail("unknown case %s", args[2])
		}
		var counts [3]int
		for i, text := range args[4:] {
			n, err := strconv.Atoi(text)
			if err != nil || n < 0 || (i > 0 && n == 0) {
				fail("not a count: %s", text)
			}
			counts[i] = n
		}
		if counts[1]%b.cycle != 0 {
			fail("BATCH is a multiple of %d for %s", b.cycle, args[2])
		}
		r := run(b, args[2], args[3], time.Duration(counts[0])*time.Millisecond, counts[1], counts[2])
		check(json.NewEncoder(os.Stdout).Encode(r))
		fmt.Fprintf(os.Stderr, "sink %d\n", sink)
	default:
		fail("usage: versus LIBRARY list | run CASE FIXTURES WARMUP_MS BATCH SAMPLES")
	}
}

// tape is a random source that returns the same bytes again after each rewind.
type tape struct{ *bytes.Reader }

func newTape(parts ...[]byte) tape { return tape{bytes.NewReader(slices.Concat(parts...))} }

func (t tape) rewind() io.Reader {
	t.Seek(0, io.SeekStart)
	return t
}
