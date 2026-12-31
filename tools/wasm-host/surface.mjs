#!/usr/bin/env node
// Prints the imports and exports of a Wasm module and compares them with WA-1 of RFC-0018: surface.mjs FILE.
// Exit: 0 equal, 1 a difference, 2 could not run.
import { CannotRun, main, readInput } from "./cli.mjs";

const IMPORTS = ["function env.sg_host_entropy"];
const RUNTIME = ["memory memory", "function __wasm_call_ctors", "function blood_alloc", "function blood_free", "function __blood_last_trap_ptr"];
// The interface of ABI version 1, complete: a change of this table is a change of the version.
const EXPORTS = [
  "sg_abi_version", "sg_profile_sizes", "sg_session_new", "sg_session_free", "sg_marrow_mode", "sg_marrow_feed", "sg_marrow_log",
  "sg_assay_mode", "sg_assay_drain", "sg_vein_fault", "sg_vein_peek",
  "sg_keygen", "sg_transfuse", "sg_absorb", "sg_seal", "sg_seal_deterministic", "sg_keygen_vein", "sg_seal_vein", "sg_verify",
  "sg_hash", "sg_ntt", "sg_trace_point",
].map((name) => `function ${name}`);

main("surface", (args) => {
  if (args.length !== 1) throw new CannotRun("expected one file");
  const bytes = readInput(args[0]);
  let module;
  try {
    module = new WebAssembly.Module(bytes);
  } catch (e) {
    throw new CannotRun(`${args[0]}: ${e.message}`);
  }
  const imports = WebAssembly.Module.imports(module).map((i) => `${i.kind} ${i.module}.${i.name}`);
  const exports = WebAssembly.Module.exports(module).map((e) => `${e.kind} ${e.name}`);
  for (const i of imports) console.log(`import ${i}`);
  for (const e of exports) console.log(`export ${e}`);
  const differences = [
    ...imports.filter((i) => !IMPORTS.includes(i)).map((i) => `unexpected import ${i}`),
    ...IMPORTS.filter((i) => !imports.includes(i)).map((i) => `missing import ${i}`),
    ...exports.filter((e) => !RUNTIME.includes(e) && !EXPORTS.includes(e)).map((e) => `unexpected export ${e}`),
    ...[...RUNTIME, ...EXPORTS].filter((e) => !exports.includes(e)).map((e) => `missing export ${e}`),
  ];
  for (const d of differences) console.error(`surface: ${d}`);
  return differences.length === 0;
});
