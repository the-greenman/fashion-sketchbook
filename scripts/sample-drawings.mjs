// Three plain drawings of our own, made with the app's own pen, so the public repository ships nobody's notebook.
const half = (color, outline, marks = []) => ({ color, outline, marks })
const PAGES = [
  { name: 'Coat and skirt', items: [
    half('#1f7a43', [[0, 1.112], [0.14, 1.123], [0.24, 0.872], [0.3, 0.61], [0.15, 0.578], [0, 0.567]], [['#5cc02f', [[0.05, 1.068], [0.07, 0.632]]], ['#5cc02f', [[0.13, 1.068], [0.2, 0.654]]]]),
    half('#2f55c4', [[0, 1.548], [0.05, 1.635], [0.1, 1.706], [0.21, 1.668], [0.27, 1.504], [0.33, 1.264], [0.24, 1.221], [0.185, 1.417], [0.17, 1.145], [0, 1.134]], [['#4fb4dc', [[0.03, 1.482], [0.05, 1.199]]], ['#4fb4dc', [[0.12, 1.548], [0.12, 1.221]]]]) ] },
  { name: 'Sun dress', items: [half('#ee8420', [[0, 1.504], [0.06, 1.548], [0.1, 1.69], [0.15, 1.679], [0.15, 1.548], [0.17, 1.45], [0.13, 1.264], [0.22, 0.981], [0.34, 0.567], [0.2, 0.523], [0, 0.501]],
    [['#f8da2c', [[0.03, 1.417], [0.1, 1.395]]], ['#f8da2c', [[0.02, 1.264], [0.1, 1.254]]], ['#f8da2c', [[0.03, 1.068], [0.15, 1.036]]], ['#d8352f', [[0.03, 0.872], [0.2, 0.828]]], ['#d8352f', [[0.03, 0.676], [0.25, 0.632]]]])] },
]
export const stroke = (p) => p.evaluate(async (pages) => {
  const s = window.studio, main = document.querySelector('main'), ink = document.querySelector('.ink').getBoundingClientRect(), o = main.getBoundingClientRect()
  const at = ([x, y]) => ({ x: ink.x - o.x + ((x + 0.75) / 1.5) * ink.width, y: ink.y - o.y + (1 - (y + 0.12) / 2.25) * ink.height, pressure: 0.5, id: 1, stylus: false })
  const line = (pts) => { s.down(at(pts[0])); for (let i = 1; i < pts.length; i++) for (let k = 1; k <= 6; k++) s.move(at([0, 1].map((c) => pts[i - 1][c] + ((pts[i][c] - pts[i - 1][c]) * k) / 6))); s.up() }
  s.mirror = true
  for (const page of pages) { s.newPage(); s.rename(page.name)
    for (const it of page.items) { s.selected = undefined; s.color = it.color; s.tool = 'pen'; line(it.outline); s.tool = 'crayon'; for (const [c, m] of it.marks) { s.color = c; line(m) } s.gather() } }
  s.mirror = false
}, PAGES)
