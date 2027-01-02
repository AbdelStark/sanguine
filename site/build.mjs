#!/usr/bin/env node
// Builds the static site into site/dist. Needs Node.js 22 or later and nothing else.
//
//   node site/build.mjs            build, then check every internal link and anchor
//   node site/build.mjs --serve    the same, then serve it on http://localhost:4173
//
// site/site.mjs describes the project. The same commit and the same demo files give the same output.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, posix } from 'node:path'
import { fileURLToPath } from 'node:url'
import { escape, render } from './markdown.mjs'
import site from './site.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const dist = join(root, 'site/dist')
const read = (path) => readFileSync(join(root, path), 'utf8')
const git = (...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8' }).trim()

const base = `https://abdelstark.github.io/${site.name}/`
const repo = `https://github.com/AbdelStark/${site.name}`
const commit = git('rev-parse', 'HEAD')
const drawn = git('show', '-s', '--format=%cs', 'HEAD')
const toolchain = read('workspace.blood').match(/toolchain:\s*"([^"]+)"/)[1]
const family = [
  ['sanguine', 'post-quantum cryptography'], ['bloodline', 'deterministic simulation'],
  ['bloodtorch', 'tensors and inference'], ['hemoterm', 'terminal interface'], ['hematome', 'WebAssembly sandbox'],
]

const written = new Map()
function write(path, content) {
  if (path.endsWith('.html')) content = content.replace(/<a (?=[^>]*href="https?:)(?![^>]*\srel=)/g, '<a rel="noopener noreferrer" ')
  mkdirSync(dirname(join(dist, path)), { recursive: true })
  writeFileSync(join(dist, path), content)
  if (path.endsWith('.html')) written.set(path, content)
}
function fail(message) {
  console.error(`site: ${message}`)
  process.exit(1)
}

rmSync(dist, { recursive: true, force: true })
mkdirSync(join(dist, 'assets'), { recursive: true })
for (const [from, to] of [
  ['branding/fonts', 'assets/fonts'], ['branding/tokens.css', 'assets/tokens.css'], ['branding/icons', 'assets/icons'],
  ['branding/logo', 'assets/logo'], ['branding/social/card.png', 'assets/card.png'], ['site/assets', 'assets'], ['site/js', 'js'],
  ...(site.copy ?? []),
]) {
  if (!existsSync(join(root, from))) fail(`${from} is missing. See site/README.md`)
  cpSync(join(root, from), join(dist, to), { recursive: true })
}
cpSync(join(root, 'branding/icons/favicon.ico'), join(dist, 'favicon.ico'))

const modules = {}
for (const path of site.modules ?? []) {
  const bytes = readFileSync(join(dist, path))
  modules[path] = { bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') }
}
write(site.record ?? 'data/build.json', JSON.stringify({ project: site.name, commit, drawn, blood: toolchain, modules }, null, 2) + '\n')

// The pages of the documentation, in reading order. `source` is a path in the repository.
const sections = site.docs.map(({ title, pages, folder, out }) => ({
  title,
  pages: folder
    ? readdirSync(join(root, folder)).filter((f) => f.endsWith('.md')).sort()
        .map((f) => ({ source: `${folder}/${f}`, path: `docs/${out}/${f.replace(/\.md$/, '.html')}` }))
    : pages.map(([source, path]) => ({ source, path: `docs/${path}.html` })),
}))
const pages = sections.flatMap((s) => s.pages.map((p) => ({ ...p, section: s.title })))
const bySource = new Map(pages.map((p) => [p.source, p]))

// Fragments that site.mjs makes from files of the repository.
const values = site.values?.(read) ?? {}

function linker(page) {
  return (href) => {
    if (/^[a-z]+:/i.test(href) || href.startsWith('#')) return href
    const [target, anchor] = href.split('#')
    const path = posix.normalize(posix.join(posix.dirname(page.source), decodeURI(target)))
    const hash = anchor ? `#${anchor}` : ''
    if (page.source.startsWith('site/docs/') && /\.(html|json)$|\/$/.test(target)) return href
    const found = bySource.get(path)
    if (found) return posix.relative(posix.dirname(page.path), found.path) + hash
    if (!existsSync(join(root, path))) fail(`${page.source} links to ${href}, which does not exist`)
    return `${repo}/blob/main/${path}${hash}`
  }
}

for (const page of pages) {
  Object.assign(page, render(read(page.source), { link: linker(page), highlight: !site.plain }))
  if (!page.title) fail(`${page.source} has no first-level heading`)
  // A paragraph that holds a placeholder and nothing else becomes a fragment of site.mjs.
  page.html = page.html.replace(/<p>\{\{(\w+)\}\}<\/p>/g, (_, key) => values[key] ?? fail(`${page.source}: unknown placeholder ${key}`))
  page.label = page.path === 'docs/index.html' ? 'Introduction' : page.title.replace(/^(RFC-\d+):\s*/, (_, id) => `${id.slice(4)} `).replace(/^(\d\d)[.\s—:-]*\s+/, '$1 ')
}

function head({ title, description, path, css, scripts = [], up }) {
  const url = base + path.replace(/(^|\/)index\.html$/, '$1')
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; font-src 'self'; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)}</title>
<meta name="description" content="${escape(description)}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${site.name}">
<meta property="og:title" content="${escape(title)}">
<meta property="og:description" content="${escape(description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${base}assets/card.png">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="${site.ground === 'paper' ? '#F3EEE6' : '#090909'}">
<link rel="icon" href="${up}assets/icons/favicon.svg" type="image/svg+xml">
<link rel="icon" href="${up}assets/icons/favicon.ico" sizes="32x32">
<link rel="apple-touch-icon" href="${up}assets/icons/apple-touch-icon.png">
<link rel="preload" href="${up}assets/fonts/archivo-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${up}assets/tokens.css">
<link rel="stylesheet" href="${up}assets/base.css">
${css.map((f) => `<link rel="stylesheet" href="${up}assets/${f}">`).join('\n')}
${scripts.map((f) => `<script type="module" src="${up}js/${f}"></script>`).join('\n')}
</head>`
}

// A page with a demo has its own red element, so its header shows the mark in one colour.
const plainMark = read('branding/logo/lockup-mono.svg').trim().replace('<svg ', '<svg height="40" ').replace(/ role="img"/, ` role="img" aria-label="${site.name}"`)

function header(up, current, plain = false) {
  const links = site.nav.map(([label, path]) =>
    `<a href="${/^https:/.test(path) ? path : up + path}"${current === label ? ' aria-current="page"' : ''}>${label}</a>`)
  return `<a class="skip" href="#main">Skip to content</a>
<header class="top">
<a class="home" href="${up}index.html">${plain ? plainMark : `<img src="${up}assets/logo/lockup-${site.ground === 'paper' ? 'light' : 'dark'}.svg" alt="${site.name}" height="40">`}</a>
<nav aria-label="Main">${links.join('')}<a href="${repo}">Source</a></nav>
</header>
<p class="warning"><strong>${site.warning[0]}</strong> ${site.warning[1]}</p>`
}

function footer(up) {
  return `<footer class="foot">
<dl class="specimen">
<div><dt>Specimen</dt><dd>${site.name}, ${site.version ?? 'unreleased'}</dd></div>
<div><dt>Drawn</dt><dd><a href="${repo}/commit/${commit}">${commit.slice(0, 7)}</a> ${drawn}</dd></div>
<div><dt>Toolchain</dt><dd>blood ${toolchain}</dd></div>
<div><dt>Status</dt><dd>${site.status}</dd></div>
</dl>
<nav class="family" aria-label="Sibling projects"><p>Five projects in <a href="https://github.com/anomalyco/blood">Blood</a>, one laboratory.</p>
<ul>${family.map(([n, what]) => `<li>${n === site.name ? `<b>${n}</b>` : `<a href="https://abdelstark.github.io/${n}/">${n}</a>`} <span>${what}</span></li>`).join('')}</ul></nav>
</footer>`
}

const fill = (template, values, where) => template.replace(/\{\{(\w+)\}\}/g, (_, key) => values[key] ?? fail(`${where}: unknown placeholder ${key}`))

for (const page of site.pages) {
  const up = '../'.repeat(page.out.split('/').length - 1)
  const body = fill(read(`site/pages/${page.file}`), { up, repo, commit: commit.slice(0, 7), blood: toolchain, ...values }, page.file)
  write(page.out, `${head({ ...page, path: page.out, up })}
<body class="${page.className}">
${header(up, page.nav, true)}
<main id="main">
${body}
</main>
${footer(up)}
</body>
</html>
`)
}

pages.forEach((page, i) => {
  const up = '../'.repeat(page.path.split('/').length - 1)
  const to = (p) => posix.relative(posix.dirname(page.path), p.path)
  const menu = sections.map((s) => `<section><h2>${s.title}</h2><ul>${s.pages.map((p) => {
    const q = bySource.get(p.source)
    return `<li><a href="${to(q)}"${q.path === page.path ? ' aria-current="page"' : ''}>${escape(q.label)}</a></li>`
  }).join('')}</ul></section>`).join('\n')
  const toc = page.headings.filter((h) => h.level === 2 || (h.level === 3 && page.headings.length < 24))
  const [previous, next] = [pages[i - 1], pages[i + 1]]
  const title = page.path === 'docs/index.html' ? `${site.name} documentation` : `${page.title} · ${site.name}`
  write(page.path, `${head({ title, description: page.summary || site.description, path: page.path, css: ['docs.css', 'theme.css'], scripts: ['docs.mjs'], up })}
<body class="docs">
${header(up, site.nav.find(([, path]) => path.startsWith('docs/'))?.[0])}
<div class="shelf">
<details class="menu" open><summary>Contents</summary>
<nav aria-label="Documentation">
${site.plain ? '' : '<label class="find">Filter pages <input type="search" autocomplete="off" spellcheck="false"></label>'}
${menu}
</nav></details>
<main id="main"><p class="where">${escape(page.section)}</p>
<article>
${page.html}
</article>
<p class="edit"><a href="${repo}/blob/main/${page.source}">${page.source}</a></p>
<nav class="turn" aria-label="Previous and next page">${previous ? `<a rel="prev" href="${to(previous)}"><small>Previous</small>${escape(previous.label)}</a>` : '<span></span>'}${next ? `<a rel="next" href="${to(next)}"><small>Next</small>${escape(next.label)}</a>` : ''}</nav>
</main>
${toc.length > 1 ? `<nav class="toc" aria-label="On this page"><h2>On this page</h2><ul>${toc.map((h) => `<li class="l${h.level}"><a href="#${h.id}">${h.html}</a></li>`).join('')}</ul></nav>` : ''}
</div>
${footer(up)}
</body>
</html>
`)
})

write('404.html', `${head({ title: `Not found · ${site.name}`, description: site.description, path: '404.html', css: ['docs.css', 'theme.css'], up: `/${site.name}/` })}
<body class="docs">
${header(`/${site.name}/`)}
<main id="main" class="lost"><h1>Nothing at this address.</h1><p>Try the <a href="/${site.name}/">front page</a> or the <a href="/${site.name}/docs/">documentation</a>.</p></main>
${footer(`/${site.name}/`)}
</body>
</html>
`)
const listed = [...written.keys()].filter((p) => p !== '404.html').sort()
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${listed.map((p) => `<url><loc>${base}${p.replace(/(^|\/)index\.html$/, '$1')}</loc></url>`).join('\n')}
</urlset>
`)

// Every internal link must lead somewhere, and no page may load anything from another origin.
const ids = new Map([...written].map(([path, html]) => [path, new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]))]))
const problems = []
for (const [path, html] of written) {
  if (/<style|\sstyle="|\son[a-z]+="|<script(?![^>]*\ssrc=)/.test(html.replace(/<pre[\s\S]*?<\/pre>|<code[\s\S]*?<\/code>/g, ''))) problems.push(`${path}: inline code or style`)
  for (const [, attribute, raw] of html.matchAll(/\s(href|src)="([^"]*)"/g)) {
    const url = raw.replaceAll('&amp;', '&')
    if (/^[a-z]+:/i.test(url)) {
      if (attribute === 'src') problems.push(`${path}: loads ${url}`)
      continue
    }
    const [target, anchor] = url.split('#')
    let file = !target ? path : target.startsWith(`/${site.name}/`) ? target.slice(site.name.length + 2) : posix.join(posix.dirname(path), target)
    file = file.replace(/^\.?$|\/$/, (m) => `${m === '/' ? '/' : ''}index.html`)
    if (!existsSync(join(dist, file))) problems.push(`${path}: ${url} does not exist`)
    else if (anchor && ids.has(file) && !ids.get(file).has(decodeURIComponent(anchor))) problems.push(`${path}: ${url} has no such anchor`)
  }
}
if (problems.length) fail(`${problems.length} problems\n${[...new Set(problems)].join('\n')}`)
console.log(`site: ${written.size} pages, commit ${commit.slice(0, 7)}`)

if (process.argv.includes('--serve')) {
  const { createServer } = await import('node:http')
  const types = { html: 'text/html; charset=utf-8', css: 'text/css', mjs: 'text/javascript', json: 'application/json', svg: 'image/svg+xml', png: 'image/png', woff2: 'font/woff2', wasm: 'application/wasm', ico: 'image/x-icon' }
  createServer((request, response) => {
    let path = posix.normalize(decodeURIComponent(new URL(request.url, 'http://x').pathname)).replace(`/${site.name}/`, '/')
    if (path.endsWith('/')) path += 'index.html'
    const file = join(dist, path)
    const found = existsSync(file) && /\.\w+$/.test(path)
    response.writeHead(found ? 200 : 404, { 'content-type': types[path.split('.').pop()] ?? 'application/octet-stream' })
    response.end(readFileSync(found ? file : join(dist, '404.html')))
  }).listen(Number(process.env.PORT ?? 4173), '127.0.0.1', () => console.log(`http://localhost:${process.env.PORT ?? 4173}/${site.name}/`))
}
