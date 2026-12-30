# Website

The source of [abdelstark.github.io/sanguine/](https://abdelstark.github.io/sanguine/).

```sh
blood --frozen build sanguine.wasm --target wasm32-unknown-unknown --emit cdylib --release --wasm-stack-size 1048576 -o sanguine.wasm
node site/build.mjs --serve
```

The first command builds what the front page runs. The second one writes the site to `site/dist`, checks every internal link and serves it on http://localhost:4173. It needs Node.js 22 or later and no packages.

| Path | Content |
|---|---|
| `site.mjs` | The pages, the menu and the warning on every page |
| `pages/` | The landing page |
| `docs/` | Guides. The rest of the documentation comes from `docs/` and the other files that `site.mjs` lists |
| `assets/`, `js/` | Styles and scripts. Colours, fonts and logos come from `branding/` |

The front page uses `sanguine.wasm` from the root of the repository.

`build.mjs`, `markdown.mjs`, `assets/base.css`, `assets/docs.css` and `js/docs.mjs` are the same in the five projects that the footer lists. Change them in all five.
