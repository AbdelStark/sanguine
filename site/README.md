# Website

The source of [abdelstark.github.io/sanguine/](https://abdelstark.github.io/sanguine/).

```sh
blood --frozen build sanguine.wasm --target wasm32-unknown-unknown --emit cdylib --release --wasm-stack-size 1048576 -o sanguine.wasm
node site/stage.mjs --partial
node site/build.mjs --serve
```

The first command builds what the site runs. The second collects it in `site/in`, with the benchmark documents and the axiom report if you made them. The third writes the site to `site/dist`, checks every internal link and serves it on http://localhost:4173. They need Node.js 24 and no packages.

| Path | Content |
|---|---|
| `site.mjs` | The pages, the menu and the warning on every page |
| `pages/` | The landing page, the benchmarks and the playground |
| `docs/` | Guides. The rest of the documentation comes from `docs/` and the other files that `site.mjs` lists |
| `js/` | Scripts. `protocol.mjs` and `worker.mjs` run in the Worker and are the only ones that call the module |
| `assets/` | Styles. Colours, fonts and logos come from `branding/` |
| `tests/` | Tests in Node and in a browser |

## Tests

They read `site/dist` and the official vectors, and need the packages of `site/package.json`:

```sh
tools/vectors fetch --subset pr
(cd site && npm ci --ignore-scripts && npx playwright install chromium)
node --test 'site/tests/*.test.mjs'
```

Set `CHROMIUM` to the path of a browser that you have, and the download is not needed. The listings, the signatures and the numbers on the pages come from files of the repository, so there is nothing to update by hand.

[RFC-0020](../docs/rfcs/RFC-0020-site-docs-and-playground.md) is the design.

`build.mjs`, `markdown.mjs`, `assets/base.css`, `assets/docs.css` and `js/docs.mjs` are the same in the five projects that the footer lists. Change them in all five.
