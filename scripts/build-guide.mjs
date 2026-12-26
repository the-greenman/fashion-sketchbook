// Pictures for the style guide, taken from the sketchbook itself: the bare figure, and each sample garment on its own.
// Run with the dev server up: node scripts/build-guide.mjs [url]
import { createRequire } from 'node:module'
import { writeFileSync } from 'node:fs'
const { chromium } = createRequire(import.meta.url)('playwright')
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: 1180, height: 1000 }, deviceScaleFactor: 1.5, reducedMotion: 'reduce' })
await p.goto(process.argv[2] ?? 'http://localhost:5199/'); await p.waitForFunction('window.studio?.croquis')
const out = await p.evaluate(async () => {
  const s = window.studio, W = 720, H = 1080, at = ([x, y]) => [Math.round(((x + 0.75) / 1.5) * W), Math.round((1 - (y + 0.12) / 2.25) * H)]
  const save = async (c, quality) => [...new Uint8Array(await (await c.convertToBlob({ type: 'image/webp', quality })).arrayBuffer())]
  const shot = async (d) => { const i = await createImageBitmap(await s.picture()), k = i.width / innerWidth, r = s.rect, c = new OffscreenCanvas(W, H), g = c.getContext('2d'); if (d) g.clip(new Path2D(d)); g.drawImage(i, r.x * k, r.y * k, r.w * k, r.h * k, 0, 0, W, H); return save(c, 0.82) }
  const off = () => { for (const w of [...s.worn]) { s.selected = w.piece.id; s.takeOff() } }
  const pieces = [...new Map(s.book.pieces.map((x) => [x.kind, x])).values()], files = {}, garments = []
  off(); await s.setPose(); files.figure = await shot()
  for (const { id } of pieces) { off(); await s.tryOn(id); const q = s.worn[0].piece, d = q.outlines.map((o) => 'M' + o.map((x) => at(x).join(' ')).join('L') + 'Z').join(''), xy = q.outlines.flat().map(at), x = xy.map((v) => v[0]), y = xy.map((v) => v[1]); const t = await createImageBitmap(await (await fetch(s.thumb({ piece: q.id }))).blob()), tc = new OffscreenCanvas(t.width, t.height); tc.getContext('2d').drawImage(t, 0, 0); files[q.kind + '-small'] = await save(tc, 0.85); s.selected = undefined; files[q.kind] = await shot(d); garments.push({ id: q.kind, name: q.name, d, box: [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)] }) }
  return { files, garments }
})
for (const [n, bytes] of Object.entries(out.files)) writeFileSync(`public/guide/${n}.webp`, Buffer.from(bytes))
writeFileSync('src/app/guide-garments.json', JSON.stringify(out.garments) + '\n'); console.log(out.garments.map((g) => [g.id, g.name, g.box, g.d.length].join(' ')).join('\n')); await b.close()
