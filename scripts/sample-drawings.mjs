// Three plain drawings of our own, made with the app's own pen, so the public repository ships nobody's notebook.
const half = (color, outline, marks = []) => ({ color, outline, marks })
const PAGES = [
  { name: 'Coat and skirt', items: [
    half('#1f7a43', [[0, 1.112], [0.112, 1.123], [0.192, 0.872], [0.24, 0.61], [0.12, 0.578], [0, 0.567]], [['#5cc02f', [[0.04, 1.068], [0.056, 0.632]]], ['#5cc02f', [[0.104, 1.068], [0.16, 0.654]]]]),
    half('#2f55c4', [[0, 1.548], [0.04, 1.635], [0.08, 1.706], [0.168, 1.668], [0.216, 1.504], [0.264, 1.264], [0.192, 1.221], [0.148, 1.417], [0.136, 1.145], [0, 1.134]], [['#4fb4dc', [[0.024, 1.482], [0.04, 1.199]]], ['#4fb4dc', [[0.096, 1.548], [0.096, 1.221]]]]) ] },
  { name: 'Sun dress', pose: 'Hand on hip', items: [half('#ee8420', [[0, 1.504], [0.048, 1.548], [0.08, 1.69], [0.12, 1.679], [0.12, 1.548], [0.136, 1.45], [0.104, 1.264], [0.176, 0.981], [0.272, 0.567], [0.16, 0.523], [0, 0.501]],
    [['#ee8420', [[0.1, 1.62], [0.1, 1.5], [0.06, 1.47], [0.11, 1.43], [0.02, 1.41], [0.1, 1.37], [0.01, 1.34], [0.09, 1.3], [0.01, 1.26], [0.1, 1.23], [0.01, 1.19], [0.12, 1.15], [0.01, 1.11], [0.13, 1.07], [0.01, 1.03], [0.15, 0.99], [0.01, 0.95], [0.17, 0.91], [0.01, 0.87], [0.19, 0.83], [0.01, 0.79], [0.21, 0.75], [0.01, 0.71], [0.23, 0.67], [0.01, 0.63], [0.24, 0.59], [0.01, 0.55]]], ['#f8da2c', [[0.024, 1.417], [0.08, 1.395]]], ['#f8da2c', [[0.016, 1.264], [0.08, 1.254]]], ['#f8da2c', [[0.024, 1.068], [0.12, 1.036]]], ['#d8352f', [[0.024, 0.872], [0.16, 0.828]]], ['#d8352f', [[0.024, 0.676], [0.2, 0.632]]]])] },
]
export const stroke = (p) => p.evaluate(async (pages) => {
  const s = window.studio, main = document.querySelector('main'), ink = document.querySelector('.ink').getBoundingClientRect(), o = main.getBoundingClientRect()
  const at = ([x, y]) => ({ x: ink.x - o.x + ((x + 0.75) / 1.5) * ink.width, y: ink.y - o.y + (1 - (y + 0.12) / 2.25) * ink.height, pressure: 0.5, id: 1, stylus: false })
  const line = (pts) => { s.down(at(pts[0])); for (let i = 1; i < pts.length; i++) for (let k = 1; k <= 6; k++) s.move(at([0, 1].map((c) => pts[i - 1][c] + ((pts[i][c] - pts[i - 1][c]) * k) / 6))); s.up() }
  s.mirror = true
  for (const page of pages) { s.newPage(); s.rename(page.name)
    for (const it of page.items) { s.selected = undefined; s.color = it.color; s.tool = 'pen'; line(it.outline); s.tool = 'crayon'; for (const [c, m] of it.marks) { s.color = c; line(m) } s.gather() }
    await s.setPose(s.poses.find((q) => q.name === page.pose)?.pose) }
  s.mirror = false
}, PAGES)
