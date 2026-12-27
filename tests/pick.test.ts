import { expect, test } from 'vitest'
import { highlighted } from '../src/core/pick.ts'

/** Two boxes drawn one above the other and coloured in, as a top over a skirt. */
function sketch(w = 80, h = 120) {
  const ink = new Float32Array(w * h), lines = new Uint8Array(w * h), box = (x0: number, y0: number, x1: number, y1: number) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { ink[y * w + x] = 1; if (x < x0 + 2 || x > x1 - 2 || y < y0 + 2 || y > y1 - 2) lines[y * w + x] = 1 } }
  box(20, 20, 60, 50); box(20, 50, 60, 100); return { ink, lines, w, h, glow: (x: number, y: number, r = 1) => { const g = new Uint8Array(w * h); for (let b = y - r; b <= y + r; b++) for (let a = x - r; a <= x + r; a++) g[b * w + a] = 1; return g } }
}
const ys = (o: { 1: number }[]) => [Math.min(...o.map((p) => p[1])), Math.max(...o.map((p) => p[1]))]

test('a tap takes the one closed part it lands in, up to its lines', () => {
  const s = sketch(), top = highlighted(s.ink, s.lines, s.glow(40, 35), s.w, s.h, true)!, skirt = highlighted(s.ink, s.lines, s.glow(40, 80), s.w, s.h, true)!
  expect(ys(top)[0]).toBeGreaterThan(17); expect(ys(top)[1]).toBeLessThan(54); expect(ys(skirt)[0]).toBeGreaterThan(46); expect(ys(skirt)[1]).toBeLessThan(104)
})
test('a tap on bare paper takes nothing', () => { const s = sketch(); expect(highlighted(s.ink, s.lines, s.glow(8, 8), s.w, s.h, true)).toBeUndefined() })
test('a scribble over most of a part takes all of it', () => { const s = sketch(), o = highlighted(s.ink, s.lines, s.glow(40, 35, 12), s.w, s.h)!; expect(ys(o)[0]).toBeLessThan(24); expect(ys(o)[1]).toBeGreaterThan(46); expect(ys(o)[1]).toBeLessThan(54) })
