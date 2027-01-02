// What build.mjs needs to know about this project.
import { readFileSync, readdirSync } from 'node:fs'
import { card, lattice, signatures, tree } from './figures.mjs'
import { escape } from './markdown.mjs'
import { versus } from './versus.mjs'

// A file of the examples without its namespace line. `blood check` compiles it, so a listing cannot drift.
const listing = (source) => `<pre tabindex="0"><code>${escape(source.replace(/^namespace .*\n+/, '').trimEnd())}</code></pre>`

export default {
  name: 'sanguine',
  version: /version: "([^"]+)"/.exec(readFileSync(new URL('../pkg/sanguine/package.blood', import.meta.url), 'utf8'))[1],
  description: 'A clean-room reference library for post-quantum cryptography in Blood, with a Lean 4 specification. For study and testing only.',
  ground: 'paper',
  // The banner of RFC-0020, word for word.
  warning: ['sanguine is a reference implementation for study and testing.', 'It is not audited, makes no constant-time guarantees, and must not be used to protect real data. Keys and signatures shown on this site are demonstration values.'],
  status: 'not for production',
  // RFC-0020 has no search and no syntax highlighting.
  plain: true,
  nav: [['Documentation', 'docs/index.html'], ['Benchmarks', 'benchmarks.html'], ['Playground', 'playground.html']],
  // site/stage.mjs fills site/in. The record of the module is data/build.json, and the record of the site is beside it.
  copy: [
    ['site/in/sanguine.wasm', 'wasm/sanguine.wasm'], ['site/in/sanguine.mjs', 'js/sanguine.mjs'],
    ...['build', 'bench-native', 'bench-wasm32', 'axioms'].map((name) => [`site/in/${name}.json`, `data/${name}.json`]),
  ],
  record: 'data/site.json',
  modules: ['wasm/sanguine.wasm'],
  values: (read) => ({
    lattice: lattice(), tree: tree(),
    negative: readdirSync(new URL('../tests/negative', import.meta.url), { withFileTypes: true }).filter((e) => e.isDirectory()).length,
    card: card(read('docs/rfcs/RFC-0003-profile-dispatch.md')),
    ...Object.fromEntries(['key_exchange', 'signature', 'wire', 'state_loss'].map((name) => [`code_${name}`, listing(read(`examples/${name}.blood`))])),
    ...signatures(read('site/in/signatures.txt')),
    ...versus(),
  }),
  pages: [
    { file: 'index.html', out: 'index.html', title: 'sanguine: post-quantum cryptography, typed like blood', className: 'landing',
      description: 'A clean-room reference library for post-quantum cryptography in Blood, with a Lean 4 specification. For study and testing only.',
      css: ['theme.css', 'landing.css'], scripts: ['landing.mjs'] },
    { file: 'playground.html', out: 'playground.html', title: 'Playground · sanguine', className: 'work', nav: 'Playground',
      description: 'Run ML-KEM, ML-DSA, SLH-DSA and SHRINCS in your browser. Damage a ciphertext, break a counter, choose the random bytes.',
      css: ['theme.css', 'playground.css'], scripts: ['playground.mjs'] },
    { file: 'benchmarks.html', out: 'benchmarks.html', title: 'Benchmarks · sanguine', className: 'work', nav: 'Benchmarks',
      description: 'How long each operation of sanguine takes, native and in WebAssembly, measured for every commit.',
      css: ['theme.css', 'playground.css'], scripts: ['bench.mjs'] },
  ],
  docs: [
    { title: 'Start', pages: [['site/docs/index.md', 'index'], ['site/docs/installation.md', 'installation'], ['site/docs/examples.md', 'examples'], ['site/docs/webassembly.md', 'webassembly']] },
    { title: 'Ideas', pages: [['site/docs/profiles.md', 'profiles'], ['site/docs/services-and-layers.md', 'services-and-layers'], ['site/docs/wholeblood.md', 'wholeblood']] },
    { title: 'Trust', pages: [['site/docs/status.md', 'status'], ['site/docs/lean-architecture.md', 'lean-architecture'], ['site/docs/comparison.md', 'comparison'], ['SECURITY.md', 'security']] },
    { title: 'Reference', pages: [['site/docs/api-reference.md', 'api-reference'], ['site/docs/shrincsplus.md', 'shrincsplus'], ['CHANGELOG.md', 'changelog'], ['CONTRIBUTING.md', 'contributing']] },
    { title: 'Specification', folder: 'docs/spec', out: 'spec' },
    { title: 'Design records', folder: 'docs/rfcs', out: 'rfcs' },
  ],
}
