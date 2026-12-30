// Page filter, and the contents list folded on narrow screens.
const menu = document.querySelector('.menu')
const narrow = matchMedia('(max-width: 60rem)')
const fold = () => { menu.open = !narrow.matches }
fold()
narrow.addEventListener('change', fold)
const field = menu.querySelector('input')
field?.addEventListener('input', () => {
  const words = field.value.toLowerCase().split(/\s+/).filter(Boolean)
  for (const section of menu.querySelectorAll('section')) {
    let shown = 0
    for (const entry of section.querySelectorAll('li')) {
      entry.hidden = !words.every((w) => entry.textContent.toLowerCase().includes(w))
      if (!entry.hidden) shown++
    }
    section.hidden = shown === 0
  }
})
const current = menu.querySelector('[aria-current]')
if (menu.open && current) menu.scrollTop = current.offsetTop - menu.clientHeight / 2
const links = new Map([...document.querySelectorAll('.toc a')].map((a) => [a.hash.slice(1), a]))
if (links.size) {
  const observer = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) {
      for (const a of links.values()) a.removeAttribute('data-here')
      links.get(decodeURIComponent(e.target.id))?.setAttribute('data-here', '')
    }
  }, { rootMargin: '-10% 0px -75% 0px' })
  for (const id of links.keys()) { const h = document.getElementById(decodeURIComponent(id)); if (h) observer.observe(h) }
}
