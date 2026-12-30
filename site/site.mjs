// What build.mjs needs to know about this project.
import { card, lattice, tree } from './figures.mjs'

export default {
  name: 'sanguine',
  description: 'A clean-room reference library for post-quantum cryptography in Blood, with a Lean 4 specification. For study and testing only.',
  ground: 'paper',
  // The banner of RFC-0020, word for word.
  warning: ['sanguine is a reference implementation for study and testing.', 'It is not audited, makes no constant-time guarantees, and must not be used to protect real data. Keys and signatures shown on this site are demonstration values.'],
  status: 'under construction, not for production',
  // RFC-0020 has no search and no syntax highlighting.
  plain: true,
  nav: [['Docs', 'docs/index.html'], ['Profiles', 'index.html#profiles'], ['Status', 'docs/status.html']],
  copy: [['sanguine.wasm', 'wasm/sanguine.wasm']],
  modules: ['wasm/sanguine.wasm'],
  values: (read) => ({
    lattice: lattice(), tree: tree(),
    card: card(read('docs/rfcs/RFC-0003-profile-dispatch.md')),
  }),
  pages: [
    { file: 'index.html', out: 'index.html', title: 'sanguine: post-quantum cryptography, typed like blood', className: 'landing',
      description: 'A clean-room reference library for post-quantum cryptography in Blood, with a Lean 4 specification. For study and testing only.',
      css: ['theme.css', 'landing.css'], scripts: ['landing.mjs'] },
  ],
  docs: [
    { title: 'Guides', pages: [
      ['site/docs/index.md', 'index'], ['site/docs/start.md', 'start'], ['site/docs/profiles.md', 'profiles'],
      ['site/docs/services-and-layers.md', 'services-and-layers'], ['site/docs/wholeblood.md', 'wholeblood'],
      ['site/docs/lean-architecture.md', 'lean-architecture'], ['site/docs/demo.md', 'demo'], ['site/docs/status.md', 'status'],
      ['CONTRIBUTING.md', 'contributing'], ['SECURITY.md', 'security'],
    ] },
    { title: 'Specification', folder: 'docs/spec', out: 'spec' },
    { title: 'Design records', folder: 'docs/rfcs', out: 'rfcs' },
    { title: 'Reference', pages: [['CHANGELOG.md', 'changelog']] },
  ],
}
