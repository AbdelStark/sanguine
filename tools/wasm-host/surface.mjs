#!/usr/bin/env node
// Prints the imports and exports of a Wasm module, one per line: surface.mjs FILE.
// Exit: 0 printed, 2 could not run.
import { readFileSync } from "node:fs";

try {
  const module = new WebAssembly.Module(readFileSync(process.argv[2]));
  for (const i of WebAssembly.Module.imports(module)) console.log(`import ${i.kind} ${i.module}.${i.name}`);
  for (const e of WebAssembly.Module.exports(module)) console.log(`export ${e.kind} ${e.name}`);
} catch (e) {
  console.error(`surface: ${e.message}`);
  process.exit(2);
}
