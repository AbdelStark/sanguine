//! The harness protocol of `bench/versus/PROTOCOL.md`, shared by the harnesses of all Rust libraries.

use std::collections::HashMap;
use std::hint::black_box;
use std::io::Write;
use std::process::exit;
use std::time::{Duration, Instant};

/// A case id and the function that prepares and measures it.
pub type Case = (&'static str, fn(&Bench));

/// Named results of one operation, before they are written as hexadecimal.
pub type Outputs = Vec<(&'static str, Vec<u8>)>;

/// One `run` command: the fixtures and the amount of work.
pub struct Bench {
    case: String,
    fixtures: HashMap<String, Vec<u8>>,
    warmup: Duration,
    batch: usize,
    samples: usize,
}

/// Entry point of a harness. Each group holds the cases of one parameter set or family.
pub fn main(groups: &[&[Case]]) {
    let mut cases = groups.iter().copied().flatten();
    // A library that returns an error ends in `expect` or `assert`. The protocol wants exit code 2 for it.
    std::panic::set_hook(Box::new(|info| {
        eprintln!("{info}");
        exit(2);
    }));
    let args: Vec<String> = std::env::args().skip(1).collect();
    let args: Vec<&str> = args.iter().map(String::as_str).collect();
    match args[..] {
        ["list"] => cases.for_each(|(id, _)| println!("{id}")),
        ["run", id, path, warmup, batch, samples] => {
            let (_, run) = cases.find(|(known, _)| *known == id).unwrap_or_else(|| panic!("unknown case {id}"));
            run(&Bench::new(id, path, warmup, batch, samples));
        }
        _ => panic!("usage: HARNESS list | HARNESS run CASE FIXTURES WARMUP_MS BATCH SAMPLES"),
    }
}

impl Bench {
    fn new(case: &str, path: &str, warmup: &str, batch: &str, samples: &str) -> Self {
        let text = std::fs::read_to_string(path).expect("the fixture file can be read");
        let fixtures = text
            .lines()
            .map(|line| line.split_once(' ').expect("a fixture line is a name and a value"))
            .map(|(name, value)| (name.to_string(), from_hex(value)))
            .collect();
        let bench = Self {
            case: case.to_string(),
            fixtures,
            warmup: Duration::from_millis(warmup.parse().expect("WARMUP_MS is a number")),
            batch: batch.parse().expect("BATCH is a number"),
            samples: samples.parse().expect("SAMPLES is a number"),
        };
        assert!(
            bench.batch > 0 && bench.batch.is_multiple_of(bench.cycle()),
            "BATCH is not a multiple of {}",
            bench.cycle()
        );
        bench
    }

    /// ML-DSA signing goes through 64 messages, because its time depends on the message.
    fn cycle(&self) -> usize {
        if self.case.starts_with("mldsa.") && self.case.contains(".sign") { 64 } else { 1 }
    }

    /// A fixture as bytes.
    pub fn bytes(&self, name: &str) -> Vec<u8> {
        self.fixtures.get(name).unwrap_or_else(|| panic!("no fixture {name}")).clone()
    }

    /// A fixture of a known length.
    pub fn array<const N: usize>(&self, name: &str) -> [u8; N] {
        self.bytes(name).try_into().unwrap_or_else(|_| panic!("fixture {name} does not have {N} bytes"))
    }

    /// `msg.0` to `msg.63`.
    pub fn messages(&self) -> Vec<[u8; 32]> {
        (0..64).map(|i| self.array(&format!("msg.{i}"))).collect()
    }

    /// The first `N` bytes of `data`, for a case `hash.H.N`.
    pub fn hash_input(&self) -> Vec<u8> {
        let size = self.case.rsplit('.').next().and_then(|size| size.parse().ok()).expect("a hash case ends in a size");
        self.bytes("data")[..size].to_vec()
    }

    /// Measures `operation(inputs, i)` and prints the record. `outputs` names the results of the untimed calls.
    pub fn run<I, R>(&self, inputs: I, operation: impl Fn(&I, usize) -> R, outputs: impl Fn(&R) -> Outputs) {
        let cycle = self.cycle();
        let mut named: Vec<(&'static str, String)> = Vec::new();
        for i in 0..cycle {
            for (name, value) in outputs(&operation(&inputs, i)) {
                match named.iter_mut().find(|(known, _)| *known == name) {
                    Some((_, hex)) => hex.push_str(&to_hex(&value)),
                    None => named.push((name, to_hex(&value))),
                }
            }
        }

        // The compiler must assume that `black_box` reads every byte of the result and can change what it knows about
        // the inputs, so no operation can be dropped or moved out of the loop.
        let batch = || {
            for _ in 0..self.batch / cycle {
                for i in 0..cycle {
                    black_box(&operation(black_box(&inputs), i));
                }
            }
        };
        let start = Instant::now();
        while start.elapsed() < self.warmup {
            batch();
        }
        let mut samples = Vec::with_capacity(self.samples);
        for _ in 0..self.samples {
            let start = Instant::now();
            batch();
            samples.push(start.elapsed());
        }

        let samples: Vec<String> = samples.iter().map(|sample| sample.as_nanos().to_string()).collect();
        let named: Vec<String> = named.iter().map(|(name, hex)| format!("\"{name}\":\"{hex}\"")).collect();
        let record = format!(
            "{{\"case\":\"{}\",\"batch\":{},\"samples_ns\":[{}],\"outputs\":{{{}}}}}",
            self.case,
            self.batch,
            samples.join(","),
            named.join(",")
        );
        writeln!(std::io::stdout(), "{record}").expect("standard output is open");
    }

    /// Like [`Bench::run`], for operations that check a signature and fail if it is not valid.
    pub fn run_verify<I>(&self, inputs: I, verify: impl Fn(&I) -> bool) {
        self.run(
            inputs,
            |inputs, _| {
                let valid = verify(inputs);
                assert!(valid, "the signature is not valid");
                valid
            },
            |valid| vec![("ok", vec![u8::from(*valid)])],
        );
    }
}

fn from_hex(text: &str) -> Vec<u8> {
    let digit = |byte: u8| char::from(byte).to_digit(16).expect("a fixture is hexadecimal") as u8;
    text.trim().as_bytes().chunks(2).map(|pair| digit(pair[0]) << 4 | digit(pair[1])).collect()
}

fn to_hex(bytes: &[u8]) -> String {
    bytes.iter().map(|byte| format!("{byte:02x}")).collect()
}
