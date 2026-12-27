import { expect, test } from 'vitest'
import { pinned, pull, redraw } from '../src/core/edge.ts'
import { dist, type Pt } from '../src/core/geom.ts'

const BOX: Pt[] = [[-0.2, 0], [0.2, 0], [0.2, 0.6], [-0.2, 0.6]], edge = pinned(BOX, BOX)
const through = (...p: Pt[]): Pt[] => p.slice(1).flatMap((b, i) => Array.from({ length: 12 }, (_, k): Pt => [p[i][0] + ((b[0] - p[i][0]) * k) / 11, p[i][1] + ((b[1] - p[i][1]) * k) / 11]))
const off = (l: Pt[], p: Pt) => Math.min(...l.map((q) => dist(p, q))), gap = (l: Pt[]) => Math.max(...l.map((p, i) => dist(p, l[(i + 1) % l.length])))

test('a pin takes its thread along, and no more than its own', () => {
  const k = edge.pins.findIndex((i) => dist(edge.line[i], [0.2, 0]) < 0.01), e = pull(edge, k, [0.26, -0.05])
  expect(dist(e.line[e.pins[k]], [0.26, -0.05])).toBeLessThan(1e-9); expect(off(e.line, [-0.2, 0.3])).toBeLessThan(0.01); expect(off(e.line, [0, 0.6])).toBeLessThan(0.01); expect(gap(e.line)).toBeLessThan(0.015)
})
test('a stretch drawn again replaces that stretch, whichever way it is drawn, and nothing else', () => {
  const dip = through([-0.1, 0.61], [0, 0.45], [0.1, 0.59])
  for (const l of [dip, dip.toReversed()]) {
    const e = redraw(edge, l)!; expect(off(e.line, [0, 0.47])).toBeLessThan(0.02); expect(off(e.line, [0, 0.6])).toBeGreaterThan(0.05); expect(gap(e.line)).toBeLessThan(0.02)
    for (const p of [...BOX, [-0.2, 0.3], [0, 0], [0.16, 0.6]] as Pt[]) expect(off(e.line, p)).toBeLessThan(0.01)
    expect(e.pins.map((i) => BOX.findIndex((b) => dist(b, e.line[i]) < 0.012)).sort()).toEqual([0, 1, 2, 3])
  }
})
test('a pin on the way moves onto the new line, and one at its end holds the corner', () => {
  const e = redraw(edge, through([0, 0.6], [0.1, 0.5], [0.2, 0.3]))!; expect(e.pins).toHaveLength(4); expect(off(e.line, [0.2, 0.6])).toBeGreaterThan(0.08)
  const c = redraw(edge, through([-0.19, 0.61], [0, 0.4], [0.21, 0.59]))!; expect(off(c.line, [0.2, 0.6])).toBeLessThan(0.005); expect(off(c.line, [-0.2, 0.6])).toBeLessThan(0.005)
})
test('a line that is not along the edge is only a mark', () => { expect(redraw(edge, through([0, 0.3], [0.1, 0.35]))).toBeUndefined(); expect(redraw(edge, [[0, 0.6]])).toBeUndefined() })
