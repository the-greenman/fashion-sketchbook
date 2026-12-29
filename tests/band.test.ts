import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { pagePose, parseBody, snapshot } from '../src/adapters/figure-gltf.ts'
import { createJoltSim } from '../src/adapters/sim-jolt.ts'
import { Walker } from '../src/adapters/walker.ts'
import { banded } from '../src/core/band.ts'
import { finished } from '../src/core/finished.ts'
import { pierced, type GarmentMesh } from '../src/core/garment.ts'
import type { Pt } from '../src/core/geom.ts'
import { pieceOn, type Kind } from '../src/core/kind.ts'
import { nearest } from '../src/core/moved.ts'
import { house } from '../src/core/pattern.ts'
import type { Sewn } from '../src/core/sew.ts'

;(globalThis as { self?: unknown }).self ??= globalThis
const glb = readFileSync('public/body.glb'), body = await parseBody(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length) as ArrayBuffer); pagePose(body); const fig = snapshot(body), cutter = house(fig)
const both = (h: Pt[]): Pt[] => [...h, ...h.toReversed().filter(([x]) => x > 0).map(([x, y]): Pt => [-x, y])]
const DRAWN: Record<string, [Kind, Pt[], number]> = {
  skirt: ['skirt', both([[0, 1.32], [0.104, 1.32], [0.32, 0.62], [0, 0.55]]), 1.32], 'a skirt on the hip': ['skirt', both([[0, 1.1], [0.152, 1.1], [0.176, 0.75], [0, 0.74]]), 1.1],
  trousers: ['trousers', both([[0, 1.36], [0.1, 1.36], [0.155, 1.14], [0.165, 0.6], [0.16, 0.1], [0.05, 0.1], [0.06, 0.6], [0.012, 1.05], [0, 1.07]]), 1.36], 'trousers on the hip': ['trousers', both([[0, 1.2], [0.14, 1.2], [0.155, 1.14], [0.165, 0.6], [0.16, 0.1], [0.05, 0.1], [0.06, 0.6], [0.012, 1.05], [0, 1.07]]), 1.2],
}
const cut = (n: string, made?: Record<string, string>) => cutter.cut({ kind: DRAWN[n][0], front: DRAWN[n][1], made } as Parameters<typeof cutter.cut>[0])
const loops = (g: GarmentMesh) => { const once = new Map<string, [number, number]>(); for (const l of [g.front, g.back]) l.forEach((a, t) => { const b = l[t % 3 === 2 ? t - 2 : t + 1], k = `${Math.min(a, b)},${Math.max(a, b)}`; if (!once.delete(k)) once.set(k, [a, b]) }); const next = new Map(once.values()); let n = 0; while (next.size) { let [at] = next.keys(); n++; while (next.has(at)) { const b = next.get(at)!; next.delete(at); at = b } } return n }
const top = (P: ArrayLike<number>) => { let h = -9; for (let i = 1; i < P.length; i += 3) h = Math.max(h, P[i]); return h }

test.each(Object.keys(DRAWN))('I58: the waistband of a %s is cloth of its own, as long as the edge it is sewn to', async (name) => {
  const plain = cut(name), g = cut(name, { waist: 'band' }), deep = pieceOn(DRAWN[name][0], 'waist', { waist: 'band' })!.deep, keys = g.pattern!.panels.map((p) => p.key)
  expect(plain.pattern!.panels.map((p) => p.key).some((k) => k.startsWith('waistband'))).toBe(false); expect(keys.filter((k) => k.startsWith('waistband')).sort()).toEqual(['waistband.back', 'waistband.front'])
  expect(loops(g)).toBe(loops(plain)); expect(Math.abs(top(g.positions) - DRAWN[name][2])).toBeLessThan(0.03) // no hole, and its top is where it was drawn
  // flat it is a straight strip
  const l = finished(g.pattern!), bands = l.filter((p) => p.key.startsWith('waistband')); for (const b of bands) { expect(b.outlines).toHaveLength(1); const ys = b.outlines[0].map((p) => p[1]); expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(deep, 3) }
  // every piece under it is sewn to it and says so, and nothing is eased in
  const under = bands.flatMap((b) => b.edges.filter((e) => e.edge.startsWith('waist')).map((e) => ({ b, e }))); expect(under.length).toBe(name.includes('trousers') ? 4 : 6)
  for (const { b, e } of under) { expect(e.to).toHaveLength(1); const o = l.find((p) => p.key === e.to[0].piece)!.edges.find((x) => x.edge === 'waist')!; expect(o.to).toEqual([{ piece: b.key, edge: e.edge }]); expect(Math.abs(o.long - e.long)).toBeLessThan(0.004); for (const q of e.line) expect(nearest(b.outlines.map((x) => [...x, x[0]]), q).d).toBeLessThan(0.004) }
  for (const b of bands) expect(b.edges.filter((e) => e.edge.startsWith('side')).map((e) => e.to[0].edge).sort()).toEqual(['side.l', 'side.r'])
  // Pins offer none of it: it follows the edge under it
  expect(g.pattern!.edges!(false).some((e) => e.piece.startsWith('waistband'))).toBe(false); expect(g.trims?.lines.length ?? 0).toBe(0)
  // worn, it stays where it is and lets no skin through
  const w = new Walker(body); w.update(0); const sim = await createJoltSim(fig, w.matrices()); sim.setAir(0); const id = sim.addGarment(g, { weight: 0.15, stretch: 0.15, stiffness: 0.2, life: 0.6 }); for (let k = 0; k < 40; k++) sim.step(1 / 60, w.matrices()); w.play('stroll'); let through = 0
  for (let k = 0; k < 120; k++) { w.blend = Math.min(1, w.blend + 1 / 60); w.stride = g.stride; w.speed = 1.1 * g.stride; w.update(1 / 60); sim.step(1 / 60, w.matrices()); if (k % 5 === 0) through += pierced(g, sim.positions(id), fig, w.matrices()) }
  expect(through).toBe(0); expect(Math.abs(top(sim.positions(id)) - DRAWN[name][2])).toBeLessThan(0.07); sim.dispose()
})
test('a band goes on what was changed by hand, and is as long as that', () => {
  const o = { kind: 'skirt', front: DRAWN.skirt[1], made: { waist: 'band' } } as Parameters<typeof cutter.cut>[0], long = (g: GarmentMesh) => g.pattern!.edges!(true).filter((e) => e.piece === 'waistband.front').reduce((s, e) => s + (e.edge.startsWith('waist') ? e.long : 0), 0)
  const more = cutter.cut({ ...o, moves: [{ piece: 'skirt.front', edge: 'seam.side-front.r', pins: [{ at: 0, by: [0.02, 0] }, { at: 1, by: [0.02, 0] }] }] }); expect(long(more) - long(cutter.cut(o))).toBeCloseTo(0.02, 2)
})
test('without an edge that goes all the way round nothing is sewn on', () => {
  const s: Sewn = { pos: [0, 0, 0, 1, 0, 0, 0, 1, 0], tri: [0, 1, 2], flat: [[0, 0], [1, 0], [0, 1]], panel: [0], panels: [{ key: 'a', name: 'A', side: 'front', runs: [], place: () => [0, 0, 0] }], seams: [] }
  expect(banded(s, { key: 'waistband', name: 'Waistband', edge: 'waist', deep: 0.03 }, 0.4).sewn).toBe(s); expect(pieceOn('skirt', 'waist', { waist: 'tie' })).toBeUndefined(); expect(pieceOn('dress', 'waist', { waist: 'band' })).toBeUndefined()
})
