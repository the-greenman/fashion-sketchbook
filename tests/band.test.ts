import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { pagePose, parseBody, snapshot } from '../src/adapters/figure-gltf.ts'
import { createJoltSim } from '../src/adapters/sim-jolt.ts'
import { Walker } from '../src/adapters/walker.ts'
import { banded } from '../src/core/band.ts'
import { finished } from '../src/core/finished.ts'
import { pierced, type GarmentMesh } from '../src/core/garment.ts'
import { putShape, SHAPES } from '../src/core/detail.ts'
import { frontOf, pinned } from '../src/core/edge.ts'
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
  expect(banded(s, { key: 'waistband', name: 'Waistband', edge: 'waist', deep: 0.03 }, { on: (_, [, y]) => y > 0.4, out: (p) => p }).sewn).toBe(s); expect(pieceOn('skirt', 'waist', { waist: 'tie' })).toBeUndefined(); expect(pieceOn('dress', 'waist', { waist: 'band' })).toBeUndefined()
})

const NECK: Pt[] = [[0, 1.548], [0.04, 1.635], [0.08, 1.706], [0.165, 1.69]], LONG: Pt[] = [[0.293, 1.423], [0.337, 1.175], [0.259, 1.159], [0.201, 1.385], [0.145, 1.51]], REST: Pt[] = [[0.125, 1.4], [0.136, 1.145], [0, 1.134]]
test.each([['a plain sleeve', { length: 1, width: [[0, 1.1], [1, 1.1]] }], ['a bishop sleeve', { length: 1, width: [[0, 1.1], [0.3, 1.2], [1, 2]], drawnIn: true }], ['a short sleeve', { length: 0.3, width: [[0, 1.15], [1, 1.15]] }]] as [string, object][])('I58: %s ends in a cuff, one piece round the arm', async (name, sleeve) => {
  const o = { kind: 'top', front: both([...NECK, ...LONG, ...REST]), sleeve } as Parameters<typeof cutter.cut>[0], plain = cutter.cut(o), g = cutter.cut({ ...o, made: { cuffs: 'cuff' } }), l = finished(g.pattern!), cuff = l.find((p) => p.key === 'sleeve-cuff.r')!, on = l.find((p) => p.key === 'sleeve.r')!.edges.find((e) => e.edge === 'cuff')!
  expect(loops(g)).toBe(loops(plain)); expect(l.filter((p) => p.name === 'Cuff')).toHaveLength(2); expect(plain.pattern!.panels.some((p) => p.name === 'Cuff')).toBe(false); const ys = cuff.outlines[0].map((p) => p[1]); expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(0.05, 3)
  const mine = cuff.edges.find((e) => e.edge === 'sleeve')!; expect(mine.to).toEqual([{ piece: 'sleeve.r', edge: 'cuff' }]); expect(on.to).toEqual([{ piece: 'sleeve-cuff.r', edge: 'sleeve' }]); expect(mine.long).toBeLessThan(on.long + 0.004); if (name.includes('bishop')) expect(on.long / mine.long).toBeGreaterThan(1.3)
  expect(cuff.edges.find((e) => e.edge === 'end.l')!.to).toEqual([{ piece: 'sleeve-cuff.r', edge: 'end.r' }]); expect(g.pattern!.edges!(false).find((e) => e.piece === 'sleeve.r' && e.edge === 'cuff')!.sewnTo?.piece).toBe('sleeve-cuff.r')
  // the sleeve ends where it did
  const foot = (m: GarmentMesh) => { const T = [...m.front, ...m.back]; let y = 9; T.forEach((v, i) => { if (m.pattern!.panels[m.pattern!.panel[(i / 3) | 0]].key.startsWith('sleeve')) y = Math.min(y, m.positions[v * 3 + 1]) }); return y }; expect(Math.abs(foot(g) - foot(plain))).toBeLessThan(0.03)
  const w = new Walker(body); w.update(0); const sim = await createJoltSim(fig, w.matrices()); sim.setAir(0); const id = sim.addGarment(g, { weight: 0.15, stretch: 0.15, stiffness: 0.2, life: 0.6 }); for (let k = 0; k < 40; k++) sim.step(1 / 60, w.matrices()); w.play('stroll'); let through = 0
  for (let k = 0; k < 120; k++) { w.blend = Math.min(1, w.blend + 1 / 60); w.stride = g.stride; w.speed = 1.1 * g.stride; w.update(1 / 60); sim.step(1 / 60, w.matrices()); if (k % 5 === 0) through += pierced(g, sim.positions(id), fig, w.matrices()) }
  expect(through).toBe(0); expect(sim.positions(id).every(Number.isFinite)).toBe(true); sim.dispose()
})

const TOP = pinned(both([[0, 1.5], [0.05, 1.53], [0.075, 1.6], [0.08, 1.69], [0.13, 1.679], [0.125, 1.56], [0.143, 1.42], [0.13, 1.2], [0.17, 0.98], [0, 0.97]]), 'top'), necked = (id: string) => frontOf(putShape(TOP, 'neck', SHAPES.neck.shapes.find((s) => s.id === id)!))
test.each([['closed', 'back', undefined], ['buttons', 'front', undefined], ['open', 'front', undefined], ['closed', 'back', { length: 1, width: [[0, 1.1], [1, 1.1]] }]] as [string, string, object | undefined][])('I58: a stand collar on a front that is %s is one curved piece whose ends meet at the %s', async (front, meets, sleeve) => {
  const o = { kind: 'top', front: necked('round'), sleeve, made: { front } } as Parameters<typeof cutter.cut>[0], plain = cutter.cut(o), g = cutter.cut({ ...o, made: { front, collar: 'stand' } }), l = finished(g.pattern!), collar = l.find((p) => p.key === 'collar')!, rows = collar.edges.filter((e) => e.edge.startsWith('neck'))
  expect(plain.pattern!.panels.some((p) => p.key === 'collar')).toBe(false); expect(g.pattern!.unsewn).toBeUndefined(); expect(collar.outlines).toHaveLength(1); expect(loops(g)).toBe(loops(plain))
  // it is as long as the neck it is sewn to, stitch by stitch, and both sides say so; its other edge is shorter, so it leans in, and its ends curl up
  expect(rows).toHaveLength(3); for (const e of rows) { const under = l.find((p) => p.key === e.to[0].piece)!.edges.find((x) => x.edge === e.to[0].edge)!; expect(under.to).toEqual([{ piece: 'collar', edge: e.edge }]); expect(Math.abs(under.long - e.long)).toBeLessThan(0.004) }
  expect(rows.filter((e) => e.edge.startsWith(`neck.${meets}`)).map((e) => e.edge).sort()).toEqual([`neck.${meets}.l`, `neck.${meets}.r`])
  const [a, b] = rows.filter((e) => e.edge.startsWith(`neck.${meets}`)).map((e) => e.long); expect(Math.abs(a - b)).toBeLessThan(0.006) // the middle is the middle
  const ends = collar.edges.filter((e) => e.edge.startsWith('end')); expect(ends.map((e) => e.to[0]?.edge)).toEqual(front === 'open' ? [undefined, undefined] : ends.map((e) => (e.edge === 'end.l' ? 'end.r' : 'end.l')))
  const pts = collar.outlines[0], mid = pts.filter((p) => Math.abs(p[0]) < 0.03), low = (q: Pt[]) => Math.min(...q.map((p) => p[1])); expect(low(pts.filter((p) => Math.abs(p[0]) > 0.17))).toBeGreaterThan(low(mid) + 0.01)
  const w = new Walker(body); w.update(0); const sim = await createJoltSim(fig, w.matrices()); sim.setAir(0); const id = sim.addGarment(g, { weight: 0.15, stretch: 0.15, stiffness: 0.2, life: 0.6 }); for (let k = 0; k < 40; k++) sim.step(1 / 60, w.matrices()); const stood = top(sim.positions(id)); w.play('stroll'); let through = 0
  for (let k = 0; k < 120; k++) { w.blend = Math.min(1, w.blend + 1 / 60); w.stride = g.stride; w.speed = 1.1 * g.stride; w.update(1 / 60); sim.step(1 / 60, w.matrices()); if (k % 5 === 0) through += pierced(g, sim.positions(id), fig, w.matrices()) }
  expect(through).toBe(0); expect(stood).toBeGreaterThan(top(plain.positions) + 0.005); sim.dispose()
})
test('a part that has no edge to go on is not sewn on, and the pattern says why', () => {
  const why = (id: string) => cutter.cut({ kind: 'top', front: necked(id), made: { collar: 'stand' } } as Parameters<typeof cutter.cut>[0]).pattern!.unsewn?.neck
  for (const id of ['scoop', 'v', 'deep-v', 'square', 'sweetheart', 'keyhole']) expect(why(id), id).toContain('too low'); expect(why('boat')).toContain('too wide'); expect(why('round')).toBeUndefined()
  expect(cutter.cut({ kind: 'top', front: necked('round'), made: { cuffs: 'cuff' } } as Parameters<typeof cutter.cut>[0]).pattern!.unsewn?.cuff).toContain('no sleeves')
})
/** the example's top as the app traces it, with the round neckline: a thread at its hem runs straight across the middle */
const TRACED: Pt[] = [[0,1.6062],[0.0115,1.6069],[0.0234,1.6088],[0.0354,1.6119],[0.0469,1.6161],[0.0573,1.6212],[0.0662,1.6272],[0.0738,1.6352],[0.0797,1.6448],[0.0847,1.6552],[0.0894,1.666],[0.0946,1.6762],[0.1014,1.6753],[0.1083,1.6744],[0.1151,1.6736],[0.1163,1.6617],[0.1177,1.6496],[0.1193,1.6375],[0.1209,1.6253],[0.1226,1.6131],[0.1243,1.6009],[0.126,1.5887],[0.1275,1.5766],[0.129,1.5645],[0.1302,1.5526],[0.1311,1.5409],[0.1318,1.5293],[0.1321,1.518],[0.132,1.507],[0.1315,1.4962],[0.1306,1.4827],[0.1296,1.4688],[0.1284,1.4548],[0.1269,1.441],[0.1249,1.4276],[0.1223,1.4149],[0.1189,1.4032],[0.1146,1.3926],[0.1092,1.3836],[0.1027,1.3763],[0.0944,1.3709],[0.0847,1.3672],[0.0738,1.365],[0.062,1.364],[0.0496,1.3638],[0.0369,1.3642],[0.0242,1.3649],[0.0118,1.3655],[0,1.3658],[-0.0118,1.3655],[-0.0242,1.3649],[-0.0369,1.3642],[-0.0496,1.3638],[-0.062,1.364],[-0.0738,1.365],[-0.0847,1.3672],[-0.0944,1.3709],[-0.1027,1.3763],[-0.1092,1.3836],[-0.1146,1.3926],[-0.1189,1.4032],[-0.1223,1.4149],[-0.1249,1.4276],[-0.1269,1.441],[-0.1284,1.4548],[-0.1296,1.4688],[-0.1306,1.4827],[-0.1315,1.4962],[-0.132,1.507],[-0.1321,1.518],[-0.1318,1.5293],[-0.1311,1.5409],[-0.1302,1.5526],[-0.129,1.5645],[-0.1275,1.5766],[-0.126,1.5887],[-0.1243,1.6009],[-0.1226,1.6131],[-0.1209,1.6253],[-0.1193,1.6375],[-0.1177,1.6496],[-0.1163,1.6617],[-0.1151,1.6736],[-0.1083,1.6744],[-0.1014,1.6753],[-0.0946,1.6762],[-0.0894,1.666],[-0.0847,1.6552],[-0.0797,1.6448],[-0.0738,1.6352],[-0.0662,1.6272],[-0.0573,1.6212],[-0.0469,1.6161],[-0.0354,1.6119],[-0.0234,1.6088],[-0.0115,1.6069]]
test.each([0.97, 1.37, 1.42, 0])('an open front is two whole pieces with a straight edge and a corner at the neck, also when it ends at %s', (low) => {
  const e = pinned(both([[0, 1.5], [0.05, 1.53], [0.075, 1.6], [0.08, 1.69], [0.13, 1.679], [0.125, 1.56], [0.143, 1.42], [low < 1 ? 0.17 : 0.12, low], [0, low]]), 'top'), front = low ? frontOf(putShape(e, 'neck', SHAPES.neck.shapes.find((s) => s.id === 'round')!)) : TRACED
  const of = (made?: object) => cutter.cut({ kind: 'top', front, made } as Parameters<typeof cutter.cut>[0]).pattern!.panels.find((p) => p.key === 'bodice.front')!.lines, l = of({ front: 'open' }), was = of()[0]
  expect(l).toHaveLength(2); const long = l.map((o) => { const edge = o.filter((p) => Math.abs(Math.abs(p[0]) - 0.012) < 1e-6).map((p) => p[1]); expect(o.every((p) => Math.abs(p[0]) > 0.0119)).toBe(true); expect(edge.length).toBeGreaterThan(4); return [Math.max(...edge), Math.min(...edge)] })
  const neck = Math.max(...was.filter((p) => Math.abs(p[0]) < 0.02).map((p) => p[1])); for (const [top] of long) expect(Math.abs(top - neck)).toBeLessThan(0.01); expect(Math.abs(long[0][1] - long[1][1])).toBeLessThan(0.008)
})
