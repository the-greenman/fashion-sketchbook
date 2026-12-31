import { expect, test } from 'vitest'
import type { Pt } from '../src/core/geom.ts'
import { evened, figuresOn, findPage, layFlat, liftDrawing, onto, paleLines, stature, type Corners } from '../src/core/page.ts'
import type { Raster } from '../src/core/photo.ts'

type C = [number, number, number]
const PAPER: C = [205, 208, 214], BLUE: C = [40, 60, 170], RED: C = [200, 40, 60], PALE: C = [186, 200, 214]
/** a made-up page, 700 by 1000: two printed figures as pale lines, and what is drawn on them */
const on = (x: number, y: number, a: number, b: number, c: number, d: number) => x >= a && x < c && y >= b && y < d
const printed = (cx: number) => (x: number, y: number) => y > 80 && y < 860 && (Math.abs(Math.abs(x - cx) - 30 - 9 * Math.sin(y / 45)) < 1.5 || (Math.abs(x - cx) < 32 && (y < 84 || y > 856)))
type Paint = (x: number, y: number) => C | undefined
const dress = (cx: number, c: C, top = 230, foot = 620): Paint => (x, y) => (y > top && y < foot && Math.abs(x - cx) < 40 + (y - top) * 0.16 && (x + y) % 9 > 1 ? c : undefined)
const shoe = (cx: number, c: C): Paint => (x, y) => (on(x, y, cx - 25, 810, cx + 25, 860) ? c : undefined)
const page = (...paint: Paint[]): Paint => (x, y) => { for (const p of paint) { const c = p(x, y); if (c) return c } return printed(190)(x, y) || printed(500)(x, y) ? PALE : y > 900 && y % 24 < 1 ? PALE : PAPER }
/** the photo of it: a dark table, the page at a slant, the next page past a fold, light that falls off, and a finger on the edge */
const at: Corners = [[150, 90], [780, 60], [820, 1130], [100, 1080]]
function photo(what: Paint, { table = true, next = true, finger = true } = {}): Raster {
  const w = 960, h = 1200, data = new Uint8ClampedArray(w * h * 4), to = onto(at), inv = new Float32Array(w * h * 2).fill(-1)
  const wide = next ? 1.3 : 1; for (let v = 0; v < 1; v += 0.0004) for (let u = 0; u < wide; u += 0.0005) { const [x, y] = to([u, v]), i = Math.round(y) * w + Math.round(x); if (x >= 0 && x < w - 1 && y >= 0 && y < h - 1) { inv[i * 2] = u; inv[i * 2 + 1] = v } }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, u = inv[i * 2], v = inv[i * 2 + 1]; let c: C = table ? [105, 74, 48] : PAPER
    if (u >= 0) c = u > 1 ? PAPER : what(u * 700, v * 1000) ?? PAPER
    let light = 0.78 + 0.2 * (y / h); if (u >= 0 && next) light *= 1 - 0.3 * Math.exp(-(((u - 1) / 0.012) ** 2)); if (finger && Math.hypot(x - 330, (y - 1130) / 1.6) < 45) { c = [196, 138, 112]; light = 1 }
    for (let k = 0; k < 3; k++) data[i * 4 + k] = c[k] * light; data[i * 4 + 3] = 255
  }
  return { width: w, height: h, data }
}
const read = (p: Raster) => { const { page, ink } = evened(layFlat(p, findPage(p), 1000)); return { page, ink, found: figuresOn(ink, page.width, page.height) } }

test('the page is found on the table, up to the fold, at whatever slant it lies', () => {
  const c = findPage(photo(page(dress(190, BLUE), dress(500, RED))))
  c.forEach((p, i) => expect(Math.hypot(p[0] - at[i][0], p[1] - at[i][1]), `corner ${i}`).toBeLessThan(18))
})
test('a picture that is nothing but paper is the page itself', () => {
  const p = photo(page(dress(190, BLUE)), { table: false, next: false, finger: false }); expect(findPage(p)).toEqual([[0, 0], [p.width, 0], [p.width, p.height], [0, p.height]])
})
test('the flat page has its corners where they were', () => {
  const to = onto(at); [[0, 0], [1, 0], [1, 1], [0, 1]].forEach((q, i) => { const [x, y] = to(q as Pt); expect(x).toBeCloseTo(at[i][0]); expect(y).toBeCloseTo(at[i][1]) })
})
test('two drawings are two, each with its shoes, and the finger is nobody\'s', () => {
  const { found, page: p } = read(photo(page(dress(190, BLUE), shoe(190, BLUE), dress(500, RED), shoe(500, RED)))); expect(found.length).toBe(2)
  for (const [i, cx] of [190, 500].entries()) { const [a, b, c, d] = found[i].box; expect(Math.abs((a + c) / 2 / p.width - cx / 700)).toBeLessThan(0.03); expect(b).toBeGreaterThan(200); expect(d).toBeGreaterThan(830); expect(d).toBeLessThan(890) }
})
test('a printed figure with nothing drawn on it is no drawing, and an empty page has none', () => {
  expect(read(photo(page(dress(190, BLUE)))).found.length).toBe(1); expect(read(photo(page())).found.length).toBe(0)
})
test('drawings that lie close are parted between them, however crooked the way', () => {
  const lean = (cx: number, c: C, s: number): Paint => (x, y) => (y > 200 && y < 700 && Math.abs(x - cx - s * (y - 450)) < 90 ? c : undefined), { found, page: p } = read(photo(page(lean(240, BLUE, 0.25), lean(450, RED, 0.25)))); expect(found.length).toBe(2)
  const mine = (i: number, u: number, v: number) => found[i].part[Math.round(v * p.height) * p.width + Math.round(u * p.width)]; expect([mine(0, 0.43, 0.68), mine(1, 0.43, 0.68), mine(0, 0.55, 0.23), mine(1, 0.55, 0.23)]).toEqual([1, 0, 0, 1])
})
test('how the figure stands is read off its pale lines, whatever is drawn on it', () => {
  const { found, ink, page: p } = read(photo(page(dress(190, BLUE), dress(500, RED, 230, 480)))); for (const [i, cx] of [190, 500].entries()) { const s = stature(paleLines(ink, p.width, p.height), p.width, p.height, found, found[i]); expect(Math.abs(s.top - 80)).toBeLessThan(15); expect(Math.abs(s.foot - 860)).toBeLessThan(15); expect(Math.abs(s.x / p.width - cx / 700)).toBeLessThan(0.02) }
})
test('a drawing is lifted as it was drawn: its colour, clear paper round it, and no printed lines', () => {
  const { found, ink, page: p } = read(photo(page(dress(190, BLUE), dress(500, RED)))), out = liftDrawing(p, ink, found[0], (q) => q, p.width, p.height), dot = (u: number, v: number) => { const n = [0, 0, 0, 0]; for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) { const i = ((Math.round(v * p.height) + y) * p.width + Math.round(u * p.width) + x) * 4; for (let k = 0; k < 4; k++) n[k] += out.data[i + k] / 169 } return n }
  const [r, , b, a] = dot(190 / 700, 0.45); expect(b).toBeGreaterThan(r + 60); expect(a).toBeGreaterThan(120); for (const [u, v] of [[500 / 700, 0.4], [190 / 700, 0.15], [220 / 700, 0.75], [0.5, 0.4]]) expect(dot(u, v)[3], `${u} ${v}`).toBeLessThan(3)
})
