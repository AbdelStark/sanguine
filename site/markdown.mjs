// The part of GitHub-flavoured Markdown that this repository uses. Raw HTML is shown as text.
export const escape = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')

const KEYWORDS = {
  blood: /^(?:pub|priv|fn|let|mut|move|struct|enum|service|layer|linear|trait|impl|for|in|if|else|match|return|fail|fails|needs|provide|try|catch|defer|errdefer|const|while|test|assert|requires|ensures|namespace|type|where|is|extern|use|view|break|continue|true|false|from)$/,
  lean: /^(?:theorem|def|structure|inductive|where|deriving|by|fun|let|match|with|if|then|else|open|namespace|end|import|abbrev|instance|class|private|example|have|show|from|do|return|for|in)$/,
  python: /^(?:def|class|import|from|return|if|else|for|in|with|as|None|True|False|not|and|or)$/,
  js: /^(?:const|let|function|import|from|export|return|if|else|for|of|in|new|await|async|class)$/,
}
KEYWORDS.ts = KEYWORDS.js

export function code(text, language) {
  const words = KEYWORDS[language]
  const comment = language === 'lean' ? '--.*|/-[\\s\\S]*?-/' : ['sh', 'python', 'toml', 'yaml'].includes(language) ? '#.*' : '//.*'
  if (!words && !['sh', 'toml', 'yaml', 'json'].includes(language)) return escape(text)
  const token = new RegExp(`(${comment})|("(?:[^"\\\\\\n]|\\\\.)*")|([A-Za-z_][\\w]*)`, 'g')
  let out = ''
  let at = 0
  for (const m of text.matchAll(token)) {
    out += escape(text.slice(at, m.index))
    const kind = m[1] && language !== 'json' ? 'c' : m[2] ? 's' : words?.test(m[3] ?? '') ? 'k' : ''
    out += kind ? `<span class="${kind}">${escape(m[0])}</span>` : escape(m[0])
    at = m.index + m[0].length
  }
  return out + escape(text.slice(at))
}

/** Returns `{ html, title, summary, headings }`. `link` maps each link target of the source. */
export function render(source, { link = (href) => href, highlight = true } = {}) {
  const headings = []
  const used = new Map()
  let title = ''
  let summary = ''

  function inline(text) {
    const kept = []
    const keep = (html) => `\u0000${kept.push(html) - 1}\u0000`
    let s = text.replace(/(`+)(.+?)\1(?!`)/g, (_, ticks, c) => keep(`<code>${escape(c.replace(/^ (.*) $/, '$1'))}</code>`))
    s = s.replace(/\\([\\`*_{}[\]()#+\-.!|<>~])/g, (_, c) => keep(escape(c)))
    s = s.replace(/<(https?:\/\/[^>\s]+)>/g, (_, url) => keep(`<a href="${escape(url)}">${escape(url)}</a>`))
    s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt) => keep(escape(alt)))
    s = s.replace(/\[((?:[^[\]]|\[[^\]]*\])+)\]\(([^()\s]*(?:\([^)]*\)[^()\s]*)*)(?:\s+"[^"]*")?\)/g, (_, label, href) => {
      const to = link(href)
      return `${keep(`<a href="${escape(to)}"${/^https?:/.test(to) ? ' rel="noopener noreferrer"' : ''}>`)}${label}${keep('</a>')}`
    })
    s = escape(s)
      .replace(/(^|[\s(])(https?:\/\/[^\s<)]+[^\s<).,;:])/g, (_, before, url) => `${before}<a href="${url}" rel="noopener noreferrer">${url}</a>`)
      .replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[^\w*])\*(?=\S)([^*]*?\S)\*(?![\w*])/g, '$1<em>$2</em>')
      .replace(/(^|[^\w])_(?=\S)([^_]*?\S)_(?!\w)/g, '$1<em>$2</em>')
      .replace(/~~(.+?)~~/g, '<del>$1</del>')
    while (/\u0000\d+\u0000/.test(s)) s = s.replace(/\u0000(\d+)\u0000/g, (_, i) => kept[i])
    return s
  }

  // The identifier that GitHub gives a heading.
  function slug(text) {
    const plain = text.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[`*]/g, '')
    const id = plain.toLowerCase().replace(/[^\p{L}\p{N}\p{M}\s_-]/gu, '').trim().replace(/\s/g, '-')
    const n = used.get(id) ?? 0
    used.set(id, n + 1)
    return n ? `${id}-${n}` : id
  }

  const cells = (row) => {
    const out = []
    let cell = ''
    let ticks = false
    const s = row.trim().replace(/^\|/, '').replace(/\|$/, '')
    for (let i = 0; i < s.length; i++) {
      if (s[i] === '\\' && s[i + 1] === '|') { cell += '|'; i++; continue }
      if (s[i] === '`') ticks = !ticks
      if (s[i] === '|' && !ticks) { out.push(cell.trim()); cell = ''; continue }
      cell += s[i]
    }
    return [...out, cell.trim()]
  }

  const item = /^(\s*)([-*+]|\d+[.)])(\s+)(.*)$/
  function blocks(lines) {
    let html = ''
    for (let i = 0; i < lines.length;) {
      const line = lines[i]
      if (!line.trim()) { i++; continue }
      if (/^\s*<!--/.test(line)) {
        while (i < lines.length && !lines[i].includes('-->')) i++
        i++
        continue
      }
      const fence = line.match(/^(\s*)(`{3,}|~{3,})\s*([\w-]*)/)
      if (fence) {
        const body = []
        for (i++; i < lines.length && !lines[i].trim().startsWith(fence[2]); i++) body.push(lines[i].startsWith(fence[1]) ? lines[i].slice(fence[1].length) : lines[i].trimStart())
        i++
        const text = body.join('\n')
        html += fence[3] === 'mermaid'
          ? `<details class="diagram"><summary>Diagram source (Mermaid). GitHub draws it.</summary><pre tabindex="0"><code>${escape(text)}</code></pre></details>\n`
          : `<pre tabindex="0"${fence[3] ? ` data-language="${fence[3]}"` : ''}><code>${highlight ? code(text, fence[3]) : escape(text)}</code></pre>\n`
        continue
      }
      const heading = line.match(/^(#{1,6})\s+(.*?)\s*#*$/)
      if (heading) {
        const level = heading[1].length
        const id = slug(heading[2])
        const content = inline(heading[2])
        if (level === 1 && !title) {
          title = heading[2].replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[`*]/g, '')
          html += `<h1 id="${id}">${content}</h1>\n`
        } else {
          headings.push({ level, id, html: content.replace(/<\/?a[^>]*>/g, '') })
          html += `<h${level} id="${id}">${content}<a class="anchor" href="#${id}" aria-label="Link to this section">#</a></h${level}>\n`
        }
        i++
        continue
      }
      if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) { html += '<hr>\n'; i++; continue }
      if (/^\s*>/.test(line)) {
        const body = []
        for (; i < lines.length && /^\s*>/.test(lines[i]); i++) body.push(lines[i].replace(/^\s*> ?/, ''))
        const alert = body[0].match(/^\[!(\w+)\]\s*$/)
        if (alert) body.shift()
        html += `<blockquote${alert ? ` class="note"><p class="kind">${alert[1].toLowerCase()}</p>` : '>'}\n${blocks(body)}</blockquote>\n`
        continue
      }
      if (line.includes('|') && /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/.test(lines[i + 1] ?? '') && lines[i + 1].includes('-')) {
        const top = cells(line)
        const rows = []
        for (i += 2; i < lines.length && lines[i].trim() && lines[i].includes('|'); i++) rows.push(cells(lines[i]))
        const headed = top.some((c) => c)
        html += `<div class="table" tabindex="0" role="region" aria-label="${escape(top.join(', ').replace(/[`*[\]]/g, '') || 'Table')}"><table>${headed ? `<thead><tr>${top.map((c) => `<th scope="col">${inline(c)}</th>`).join('')}</tr></thead>` : ''}<tbody>\n${rows.map((r) => `<tr>${top.map((_, n) => `<td>${inline(r[n] ?? '')}</td>`).join('')}</tr>`).join('\n')}\n</tbody></table></div>\n`
        continue
      }
      const first = line.match(item)
      if (first) {
        const indent = first[1].length
        const ordered = /\d/.test(first[2])
        const items = []
        let loose = false
        while (i < lines.length) {
          const m = lines[i].match(item)
          if (!m || m[1].length !== indent || /\d/.test(m[2]) !== ordered) break
          const inner = indent + m[2].length + Math.min(m[3].length, 4)
          const body = [m[4]]
          for (i++; i < lines.length; i++) {
            if (!lines[i].trim()) {
              let j = i
              while (j < lines.length && !lines[j].trim()) j++
              if (j < lines.length && lines[j].search(/\S/) >= inner) { body.push(''); loose = true; continue }
              if (lines[j]?.match(item)?.[1].length === indent) { loose = true; i = j }
              break
            }
            const depth = lines[i].search(/\S/)
            if (depth >= inner) body.push(lines[i].slice(inner))
            else if (lines[i].match(item) || /^\s*(#{1,6}\s|```|>)/.test(lines[i])) break
            else body.push(lines[i].trim())
          }
          items.push(body)
        }
        const start = ordered && parseInt(first[2]) !== 1 ? ` start="${parseInt(first[2])}"` : ''
        html += `<${ordered ? 'ol' : 'ul'}${start}>\n${items.map((body) => {
          let content = blocks(body)
          if (!loose) content = content.replace(/^<p>([\s\S]*?)<\/p>\n/, '$1\n')
          return `<li>${content.replace(/^\[([ x])\]\s/, (_, c) => (c === 'x' ? '<span class="done">done</span> ' : '<span class="todo">to do</span> ')).trim()}</li>`
        }).join('\n')}\n</${ordered ? 'ol' : 'ul'}>\n`
        continue
      }
      const body = []
      for (; i < lines.length && lines[i].trim() && !/^(#{1,6}\s|\s*(```|~~~|>))/.test(lines[i]) && !(body.length && /^\s{0,3}([-*+]|1[.)])\s/.test(lines[i])); i++) body.push(lines[i].trim())
      const text = body.join('\n')
      if (!summary && title) summary = text.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[`*]/g, '').replace(/\s+/g, ' ').slice(0, 220)
      html += `<p>${inline(text)}</p>\n`
    }
    return html
  }
  const html = blocks(source.replace(/\r/g, '').split('\n'))
  return { html, title, summary, headings }
}
