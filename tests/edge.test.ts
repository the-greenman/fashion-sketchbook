import { expect, test } from 'vitest'
import { addPin, backOf, frontOf, lay, meant, movePin, pinCorner, pinned, pinsOf, pull, pullBack, takePin, taut, tautEdge } from '../src/core/edge.ts'
import { area, dist, type Pt } from '../src/core/geom.ts'

const both = (h: Pt[]): Pt[] => [...h, ...h.toReversed().filter((p) => p[0]).map(([x, y]): Pt => [-x, y])]
const TOP = both([[0, 1.5], [0.05, 1.53], [0.075, 1.6], [0.08, 1.69], [0.13, 1.679], [0.125, 1.56], [0.143, 1.47], [0.112, 1.36], [0, 1.352]]), SKIRT = both([[0, 1.36], [0.115, 1.366], [0.165, 1.1], [0.275, 0.62], [0, 0.6]])
const through = (...p: Pt[]): Pt[] => p.slice(1).flatMap((b, i) => Array.from({ length: 20 }, (_, k): Pt => [p[i][0] + ((b[0] - p[i][0]) * (k + 1)) / 20, p[i][1] + ((b[1] - p[i][1]) * (k + 1)) / 20]))
const off = (l: Pt[], p: Pt) => Math.min(...l.map((q) => dist(p, q))), gap = (l: Pt[]) => Math.max(...l.map((p, i) => dist(p, l[(i + 1) % l.length])))
const top = pinned(TOP, 'top'), skirt = pinned(SKIRT, 'skirt')

test('pins go where a dressmaker would put them, and both sides are one', () => {
  const named = (e: typeof top) => e.right.pins.map((p) => p.id).filter((id) => !/^p\d+$/.test(id)); expect(named(top)).toEqual(['mid', 'in', 'out', 'arm', 'hem', 'low']); expect(named(skirt)).toEqual(['mid', 'in', 'hem', 'low'])
  expect(top.right).toBe(top.left); expect(gap(frontOf(top))).toBeLessThan(0.03); expect(gap(backOf(top))).toBeLessThan(0.03)
})
test('a pin takes its thread along, as far as the next pins', () => {
  const r = pull(skirt.right, 'hem', [0.32, 0.6]), e = { ...skirt, right: r, left: r }; expect(off(frontOf(e), [0.32, 0.6])).toBeLessThan(1e-9); expect(off(frontOf(e), [-0.32, 0.6])).toBeLessThan(1e-9); expect(off(frontOf(e), [0.115, 1.366])).toBeLessThan(0.012); expect(gap(frontOf(e))).toBeLessThan(0.03)
})
test('a stretch drawn again replaces that stretch on both sides, whichever way it is drawn, and nothing else', () => {
  const bulge = through([0.15, 1.2], [0.26, 1.05], [0.215, 0.9])
  for (const l of [bulge, bulge.toReversed(), bulge.map(([x, y]): Pt => [-x, y])]) {
    const f = frontOf(lay(skirt, l, false)!); expect(off(f, [0.25, 1.05])).toBeLessThan(0.02); expect(off(f, [-0.25, 1.05])).toBeLessThan(0.02); expect(off(f, [0.18, 1.05])).toBeGreaterThan(0.04); expect(gap(f)).toBeLessThan(0.03)
    for (const p of [[0.115, 1.366], [0.275, 0.62], [0, 0.6], [0.13, 1.3], [0.25, 0.73]] as Pt[]) expect(off(f, p), String(p)).toBeLessThan(0.012)
  }
  const e = lay(skirt, bulge, false)!; expect(e.right).toBe(e.left); expect(e.right.pins.map((p) => p.id).filter((id) => !/^p\d+$/.test(id))).toEqual(['mid', 'in', 'hem', 'low'])
})
test('a line across the middle is a new neck or a new hem', () => {
  const hem = frontOf(lay(skirt, through([-0.27, 0.63], [0, 0.4], [0.27, 0.63]), false)!); expect(off(hem, [0, 0.42])).toBeLessThan(0.03); expect(off(hem, [0, 0.6])).toBeGreaterThan(0.1); expect(off(hem, [0.115, 1.366])).toBeLessThan(0.012)
  const part = frontOf(lay(skirt, through([-0.12, 0.61], [0, 0.5], [0.12, 0.61]), false)!); expect(off(part, [0, 0.51])).toBeLessThan(0.03); expect(off(part, [0.275, 0.62])).toBeLessThan(0.012); expect(off(part, [0.2, 0.612])).toBeLessThan(0.012)
})
test('a hem drawn alike keeps the sides one, and a slanted hem makes them two', () => {
  expect(skirt.right).toBe(skirt.left); const even = lay(skirt, through([-0.27, 0.63], [0, 0.4], [0.27, 0.63]), false)!; expect(even.right).toBe(even.left)
  const slant = lay(skirt, through([-0.21, 0.9], [-0.25, 0.42], [0.245, 0.75]), false)!, hem = frontOf(slant); expect(slant.right).not.toBe(slant.left)
  expect(off(hem, [-0.25, 0.44])).toBeLessThan(0.04); expect(off(hem, [0.25, 0.44])).toBeGreaterThan(0.15); expect(off(hem, [0.245, 0.75])).toBeLessThan(0.03); expect(gap(hem)).toBeLessThan(0.05)
})
test('the back owns its neck and hem, and hangs on the front for the rest', () => {
  const b = pullBack(top, 'mid', 1.42), top_ = (l: Pt[]) => Math.max(...l.filter((p) => Math.abs(p[0]) < 0.02).map((p) => p[1])); expect(top_(backOf(b))).toBeCloseTo(1.42, 2); expect(top_(frontOf(b))).toBeCloseTo(top_(frontOf(top)), 5)
  const n = lay(top, through([-0.05, 1.66], [-0.03, 1.5], [0.01, 1.44], [0.04, 1.5], [0.11, 1.65]), true)!; expect(top_(backOf(n))).toBeLessThan(1.47); expect(frontOf(n)).toEqual(frontOf(top)); expect(gap(backOf(n))).toBeLessThan(0.05)
  const moved = pull(b.right, 'in', [0.06, 1.71]); expect(off(backOf({ ...b, right: moved, left: moved }), [0.06, 1.71])).toBeLessThan(1e-6)
})
test('a line that is not along the edge is only a mark', () => { expect(lay(top, through([0, 0.9], [0.1, 0.8]), false)).toBeUndefined(); expect(lay(skirt, through([0.05, 1.0], [0.1, 0.95]), false)).toBeUndefined() })
test('what you see of the pins, and what a pin takes along', () => {
  expect(pinsOf(skirt, false).map((p) => p.half[0] + p.id)).toEqual(['rmid', 'rin', 'rhem', 'rlow', 'lin', 'lhem']); expect(pinsOf(skirt, true).filter((p) => p.free).map((p) => p.id)).toEqual(['mid', 'low'])
  const down = movePin(skirt, 'left', 'hem', [-0.3, 0.5], false), at = (e: typeof skirt, id: string) => e.right.pins.find((p) => p.id === id)!.p; expect(down.left).toBe(down.right); expect(at(down, 'hem')).toEqual([0.3, 0.5]); expect(at(down, 'low')[1] - at(skirt, 'low')[1]).toBeCloseTo(0.5 - at(skirt, 'hem')[1], 5) // the hem goes down as a whole
  const loose = { ...skirt, left: { ...skirt.left } }, one = movePin(loose, 'left', 'in', [-0.2, 1.4], false); expect(one.right).toBe(loose.right); expect(one.left.pins.find((p) => p.id === 'in')!.p).toEqual([0.2, 1.4])
  const narrowTop = pinsOf(top, false).map((p) => p.id); expect(narrowTop.includes('out')).toBe(false); const moved = movePin(top, 'right', 'in', [0.09, 1.7], false); expect(at(moved, 'out')[0] - at(top, 'out')[0]).toBeCloseTo(0.09 - at(top, 'in')[0], 5)
  expect(movePin(top, 'right', 'arm', [0.3, 1.2], true)).toBe(top); expect(frontOf(movePin(top, 'right', 'mid', [0, 1.4], true))).toEqual(frontOf(top))
})
test('no stretch drawn along the edge folds a garment flat, wherever it starts, ends or strays over the middle', () => {
  const lop: Pt[] = [], c: Pt[] = [[-0.13, 1.0], [0.13, 1.0], [0.15, 0.55], [0, 0.47], [-0.14, 0.45]]; c.forEach((a, i) => { const b = c[(i + 1) % c.length]; for (let t = 0; t < 1; t += 0.02) lop.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]) })
  let seed = 7, taken = 0; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (const e of [pinned(lop, 'skirt'), skirt, top]) { // a skirt whose sides differ, and two whose sides are one
    const f = frontOf(e), A = Math.abs(area(f))
    for (let n = 0; n < 500; n++) {
      const i = Math.floor(rnd() * f.length), span = 5 + Math.floor(rnd() * f.length * 0.5), dir = rnd() < 0.5 ? 1 : -1, bow = (rnd() - 0.5) * 0.06, jit = () => (rnd() - 0.5) * 0.02
      const l = Array.from({ length: span + 1 }, (_, k): Pt => { const p = f[(((i + dir * k) % f.length) + f.length) % f.length], w = Math.sin((k / span) * Math.PI), j = k % span ? 0.3 : 1; return [p[0] + bow * w + jit() * j, p[1] + bow * w + jit() * j] })
      const r = lay(e, l, false); if (!r) continue; taken++
      const g = frontOf(r), B = Math.abs(area(g)); expect(B / A, `stretch ${n}`).toBeGreaterThan(0.6); expect(B / A, `stretch ${n}`).toBeLessThan(1.5) // a bow of three centimetres is a third of a small top, and no more; expect(g.filter((p) => Math.abs(p[0]) < 0.0041).length, `stretch ${n}`).toBeLessThan(7)
    }
  }
  expect(taken).toBeGreaterThan(1200)
})

test('the thread is taut: it follows from its pins alone, and a pin can be put in, made a corner and taken out', () => {
  expect(taut(skirt.right.pins).runs).toEqual(skirt.right.runs); expect(tautEdge(skirt)).toEqual(skirt)
  const n = skirt.right.pins.length, more = addPin(skirt, [-0.2, 0.95])!; expect(more.right).toBe(more.left); expect(more.right.pins.length).toBe(n + 1); expect(gap(frontOf(more))).toBeLessThan(0.03)
  for (const p of [[0.115, 1.366], [0.275, 0.62], [0.2, 0.95]] as Pt[]) expect(off(frontOf(more), p), String(p)).toBeLessThan(0.012)
  expect(addPin(skirt, [0.6, 1])).toBeUndefined(); expect(addPin(more, [0.2, 0.95])).toBeUndefined() // off the thread, and on a pin
  const id = more.right.pins.find((p) => !skirt.right.pins.some((q) => q.id === p.id))!.id, sharp = pinCorner(more, 'right', id, true)!; expect(pinsOf(sharp, false).find((p) => p.id === id)!.corner).toBe(true); expect(frontOf(sharp)).not.toEqual(frontOf(more))
  expect(takePin(sharp, 'left', id)!.right.pins.map((p) => p.id)).toEqual(skirt.right.pins.map((p) => p.id)); expect(takePin(skirt, 'right', 'mid')).toBeUndefined()
})
test('I34: a tap on the thread is for the thread, however near a pin is; off both, it goes to the nearest pin', () => {
  const pins: Pt[] = [[0, 0], [40, 0]], thread = Array.from({ length: 41 }, (_, i): Pt => [i, 0]); expect(meant(pins, thread, [5, 3], 24)).toBe(0); expect(meant(pins, thread, [20, 4], 24)).toBe('thread'); expect(meant(pins, thread, [38, 40], 24)).toBe(1); expect(meant(pins, thread, [20, 90], 24)).toBeUndefined(); expect(meant([], [], [0, 0], 24)).toBeUndefined()
})
