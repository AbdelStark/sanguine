// Byte strings on the page: a name, a length, the first bytes, a picture with one square for each byte, and the full
// value in a text field that a screen reader can skip.
import { toHex } from './hex.mjs'

/** An element with attributes and children. Text goes in as text. */
export function el(name, attributes = {}, ...children) {
  const e = document.createElement(name)
  for (const [key, value] of Object.entries(attributes)) {
    if (key.startsWith('on')) e.addEventListener(key.slice(2), value)
    else if (value === true) e.setAttribute(key, '')
    else if (value !== false && value != null) e.setAttribute(key, value)
  }
  e.append(...children.filter((c) => c != null))
  return e
}

const number = (n) => n.toLocaleString('en')
const colour = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim()

// The squares shrink as the value grows, so that a signature of 49,856 bytes still fits.
const cellOf = (length) => (length <= 64 ? 12 : length <= 2000 ? 7 : length <= 8000 ? 4 : 2)

/** Draws one square for each byte, darker for a larger value. `marked` is the one that changed. */
export function picture(bytes, { marked = -1, onpick, width = 560 } = {}) {
  const cell = cellOf(bytes.length)
  const columns = bytes.length <= 64 ? 16 : Math.floor(width / cell)
  const canvas = el('canvas', { width: columns * cell * 2, height: Math.ceil(bytes.length / columns) * cell * 2, 'aria-hidden': 'true', class: onpick ? 'bytes pick' : 'bytes' })
  // Two device pixels for each CSS pixel. A style set from a script is not an inline style of the page.
  canvas.style.width = `${columns * cell}px`
  const g = canvas.getContext('2d')
  const gap = cell > 4 ? 2 : cell > 2 ? 1 : 0
  const at = (i) => [(i % columns) * cell * 2, Math.floor(i / columns) * cell * 2]
  g.fillStyle = colour('--structure')
  bytes.forEach((b, i) => {
    g.globalAlpha = .08 + .92 * b / 255
    g.fillRect(...at(i), cell * 2 - gap, cell * 2 - gap)
  })
  if (marked >= 0 && marked < bytes.length) {
    const [x, y] = at(marked)
    const grow = Math.max(0, 14 - cell * 2) / 2
    g.globalAlpha = 1
    g.fillStyle = colour('--live')
    g.fillRect(x - grow, y - grow, cell * 2 - gap + 2 * grow, cell * 2 - gap + 2 * grow)
  }
  if (onpick) {
    canvas.addEventListener('click', (event) => {
      const box = canvas.getBoundingClientRect()
      const [x, y] = [(event.clientX - box.left) / box.width * columns, (event.clientY - box.top) / box.height * (canvas.height / cell / 2)]
      const i = Math.floor(y) * columns + Math.floor(x)
      if (i < bytes.length) onpick(i)
    })
  }
  return canvas
}

/** Fills `box` with the display of a value. */
export function show(box, name, bytes, options = {}) {
  const head = toHex(bytes.subarray(0, 16)).replace(/../g, '$& ').trim()
  const id = `${box.id || name.replace(/\W+/g, '-')}-full`
  const open = box.querySelector('details')?.open ?? false
  box.replaceChildren(
    el('h3', {}, name, ' ', el('span', {}, `${number(bytes.length)} bytes`)),
    picture(bytes, options),
    el('p', { class: 'head' }, head, bytes.length > 16 ? ' …' : ''),
    el('details', { open }, el('summary', {}, `All ${number(bytes.length)} bytes`),
      el('label', { for: id }, `${name}, hexadecimal`), el('textarea', { id, readonly: true, rows: 5, spellcheck: 'false' }, toHex(bytes)),
      el('button', { type: 'button', onclick: (e) => copy(e.target, toHex(bytes)) }, 'Copy')),
  )
  return box
}

async function copy(button, text) {
  try {
    await navigator.clipboard.writeText(text)
    button.textContent = 'Copied'
  } catch {
    button.textContent = 'Not copied: select the text'
  }
}
