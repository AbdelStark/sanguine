#!/usr/bin/env node
// Collects in site/in what the site takes from other programs (RFC-0020, build pipeline, step 1).
//
//   node site/stage.mjs            in CI: every input must be there
//   node site/stage.mjs --partial  on your machine: an input that you did not make becomes an empty document
//
// The inputs come from the places where the other commands of the repository write them.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ABI_VERSION } from '../tools/wasm-host/sanguine.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const partial = process.argv.includes('--partial')
const place = (name) => join(root, 'site/in', name)
const run = (program, ...args) => execFileSync(program, args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 })
function fail(message) {
  console.error(`stage: ${message}`)
  process.exit(1)
}

rmSync(join(root, 'site/in'), { recursive: true, force: true })
mkdirSync(join(root, 'site/in'), { recursive: true })

for (const [from, to, empty] of [
  ['sanguine.wasm', 'sanguine.wasm'],
  ['tools/wasm-host/sanguine.mjs', 'sanguine.mjs'],
  ['bench/out/bench-native.json', 'bench-native.json', '{}\n'],
  ['bench/out/bench-wasm32.json', 'bench-wasm32.json', '{}\n'],
  ['spec/.lake/axioms.json', 'axioms.json', '[]\n'],
]) {
  if (existsSync(join(root, from))) copyFileSync(join(root, from), place(to))
  else if (partial && empty) writeFileSync(place(to), empty)
  else fail(`${from} is missing. See site/README.md`)
  if (partial && !existsSync(join(root, from))) console.error(`stage: no ${from}, so the page shows no data`)
}

// The record of the wasm job, or one of the same shape for a local module.
const wasm = readFileSync(place('sanguine.wasm'))
const sha256 = createHash('sha256').update(wasm).digest('hex')
if (existsSync(join(root, 'build.json'))) {
  copyFileSync(join(root, 'build.json'), place('build.json'))
  const record = JSON.parse(readFileSync(place('build.json'), 'utf8'))
  if (record.wasm_sha256 !== sha256) fail(`build.json is the record of another module: ${record.wasm_sha256}, not ${sha256}`)
} else if (partial) {
  writeFileSync(place('build.json'), `${JSON.stringify({
    commit: run('git', 'rev-parse', 'HEAD').trim(), wasm_sha256: sha256, wasm_bytes: wasm.length, abi_version: ABI_VERSION,
    blood: run('blood', '--version').split(' ')[1].trim(), lean: readFileSync(join(root, 'spec/lean-toolchain'), 'utf8').replace(/.*:/, '').trim(),
  }, null, 2)}\n`)
} else fail('build.json is missing. The wasm job writes it')

// The signatures as the compiler prints them, without the files of other packages.
const map = run('blood', '--frozen', 'map', '--sig').split(/^(?=\S)/m)
const own = map.filter((file) => file.startsWith('pkg/sanguine/'))
if (!own.length) fail('blood map --sig lists no file of pkg/sanguine')
writeFileSync(place('signatures.txt'), own.join(''))
