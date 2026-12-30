// Moves the red point of figure 1 by an offset that comes from sixteen bytes of the module.
const $ = (id) => document.getElementById(id)
const worker = new Worker(new URL('entropy.mjs', import.meta.url), { type: 'module' })
const [x, y] = [430, 340]

worker.onmessage = ({ data }) => {
  $('again').disabled = Boolean(data.problem)
  if (data.problem) return void ($('bytes').textContent = data.problem)
  $('bytes').textContent = [...data.bytes].map((b) => b.toString(16).padStart(2, '0')).join(' ')
  // At most 0.42 of a step along each edge, so the nearest lattice point stays the one that it left.
  const [s, t] = [data.bytes[0], data.bytes[1]].map((b) => (b / 127.5 - 1) * .42)
  $('live').setAttribute('cx', (x + s * 78 + t * 18).toFixed(1))
  $('live').setAttribute('cy', (y - s * 18 + t * 78).toFixed(1))
  $('module').textContent = `sanguine.wasm, ${data.size.toLocaleString('en')} bytes, commit ${data.commit.slice(0, 7)}, SHA-256 ${data.sha256}`
}
worker.onerror = () => { $('bytes').textContent = 'The worker did not start.' }
$('bytes').textContent = 'Asking.'
$('again').addEventListener('click', () => { $('again').disabled = true; worker.postMessage(0) })
worker.postMessage(0)
