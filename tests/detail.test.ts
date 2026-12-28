import { expect, test } from 'vitest'
import { putShape, SHAPES, shelf } from '../src/core/detail.ts'
import { frontOf, pinned } from '../src/core/edge.ts'
import type { Pt } from '../src/core/geom.ts'
import { KINDS } from '../src/core/kind.ts'

const both = (h: Pt[]): Pt[] => [...h, ...h.toReversed().filter((p) => p[0]).map(([x, y]): Pt => [-x, y])]
const TOP = pinned(both([[0, 1.5], [0.05, 1.53], [0.075, 1.6], [0.08, 1.69], [0.13, 1.679], [0.125, 1.56], [0.143, 1.42], [0.13, 1.2], [0.17, 0.98], [0, 0.97]]), 'top')
const at = (l: Pt[], x: number, top: boolean) => { const y = l.filter((p) => Math.abs(p[0] - x) < 0.012).map((p) => p[1]); return top ? Math.max(...y) : Math.min(...y) }

test('every shape in the library goes on, on both sides, and leaves the rest of the edge alone', () => {
  const was = frontOf(TOP), shoulder = TOP.right.pins.find((p) => p.id === 'in')!.p
  for (const where of ['neck', 'hem'] as const) for (const s of SHAPES[where].shapes) {
    const e = putShape(TOP, where, s), l = frontOf(e); expect(e.right, s.id).toBe(e.left); expect(l.every((p) => p.every(Number.isFinite)), s.id).toBe(true)
    expect(e.right.pins.map((p) => p.id)).toEqual(expect.arrayContaining(['mid', 'in', 'hem', 'low'])); expect(new Set(e.right.pins.map((p) => p.id)).size).toBe(e.right.pins.length)
    for (let i = 1; i < l.length; i++) expect(Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]), s.id).toBeLessThan(0.05)
    if (where === 'neck') { expect(at(l, 0.17, false), s.id).toBeCloseTo(at(was, 0.17, false), 2); expect(e.right.pins[0].p[1], s.id).toBeCloseTo(shoulder[1] - s.mid * s.deep, 6) } else expect(at(l, 0, true), s.id).toBeCloseTo(at(was, 0, true), 6)
  }
  expect(putShape(TOP, 'neck', SHAPES.neck.shapes.find((s) => s.id === 'deep-v')!).right.pins[0]).toMatchObject({ corner: true })
})
test('a kind names the libraries that fit it, and each library it names exists', () => {
  for (const k of KINDS) for (const w of k.shapes) expect(shelf(w).shapes.length, `${k.id} ${w}`).toBeGreaterThan(2)
  expect(KINDS.find((k) => k.id === 'skirt')!.shapes).not.toContain('neck')
})
