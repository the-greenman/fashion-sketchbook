import { readFileSync } from 'node:fs'
import { SLEEVES } from '../src/core/detail.ts'
import { beforeAll, expect, test } from 'vitest'
import { pagePose, parseBody, snapshot, type Body } from '../src/adapters/figure-gltf.ts'
import { createJoltSim } from '../src/adapters/sim-jolt.ts'
import { Walker } from '../src/adapters/walker.ts'
import type { Figure } from '../src/core/figure.ts'
import { ARMS, pierced, type GarmentMesh } from '../src/core/garment.ts'
import { area, type Pt } from '../src/core/geom.ts'
import type { Kind } from '../src/core/kind.ts'
import { Mould } from '../src/core/mould.ts'
import { house, noPattern, tailor } from '../src/core/pattern.ts'

;(globalThis as { self?: unknown }).self ??= globalThis
const both = (h: Pt[]): Pt[] => [...h, ...h.toReversed().filter(([x]) => x > 0).map(([x, y]): Pt => [-x, y])]
const wobble = (o: Pt[]) => o.flatMap(([x, y], i): Pt[] => { const [u, v] = o[(i + 1) % o.length]; return Array.from({ length: 8 }, (_, k): Pt => [x + ((u - x) * k) / 8 + Math.sin(i * 7 + k * 2) * 0.006, y + ((v - y) * k) / 8 + Math.cos(i * 5 + k * 3) * 0.006]) })
const TOPLINE: Pt[] = [[0, 1.504], [0.048, 1.548], [0.08, 1.69], [0.12, 1.679], [0.12, 1.548], [0.136, 1.45], [0.104, 1.37]]
const SHAPES: Record<string, [Kind, Pt[]]> = {
  pointed: ['dress', both([[0, 1.5], [0.05, 1.56], [0.12, 1.655], [0.136, 1.45], [0.104, 1.37], [0.144, 1.1], [0.16, 0.7], [0, 0.68]])], // strapless, though its points come near the shoulders
  dress: ['dress', both([...TOPLINE, [0.176, 0.981], [0.272, 0.567], [0, 0.501]])], strapless: ['dress', both([[0, 1.56], [0.128, 1.58], [0.136, 1.45], [0.104, 1.37], [0.144, 1.1], [0.16, 0.7], [0, 0.68]])],
  top: ['top', both([...TOPLINE, [0.144, 1.16], [0, 1.14]])], cropped: ['top', both([...TOPLINE.slice(0, 6), [0.12, 1.43], [0, 1.43]])],
  short: ['top', both([[0, 1.5], [0.05, 1.53], [0.075, 1.6], [0.08, 1.69], [0.13, 1.679], [0.125, 1.56], [0.143, 1.47], [0.112, 1.36], [0, 1.352]])], // its straps stop a little short of the shoulder
  skirt: ['skirt', both([[0, 1.32], [0.104, 1.32], [0.32, 0.62], [0, 0.55]])], low: ['skirt', both([[0, 1.1], [0.152, 1.1], [0.176, 0.75], [0, 0.74]])],
}
// --- with sleeves: drawn round the arms as the figure holds them on the page. Each goes down the outside of the arm, across the cuff and up the inside to the underarm.
const NECK: Pt[] = [[0, 1.548], [0.04, 1.635], [0.08, 1.706], [0.165, 1.69]], SHORT: Pt[] = [[0.211, 1.6], [0.262, 1.5], [0.17, 1.461], [0.1575, 1.4855], [0.145, 1.51]], LONG: Pt[] = [[0.293, 1.423], [0.337, 1.175], [0.259, 1.159], [0.201, 1.385], [0.145, 1.51]], BELL: Pt[] = [[0.3, 1.43], [0.4, 1.2], [0.23, 1.13], [0.2, 1.385], [0.145, 1.51]]
const SLEEVED: Record<string, [Kind, Pt[], Pt[]]> = {
  'short sleeves': ['top', SHORT, [[0.125, 1.4], [0.136, 1.145], [0, 1.134]]], 'long sleeves': ['top', LONG, [[0.125, 1.4], [0.136, 1.145], [0, 1.134]]], 'bell sleeves': ['top', BELL, [[0.125, 1.4], [0.136, 1.145], [0, 1.134]]],
  'a dress with sleeves': ['dress', LONG, [[0.125, 1.4], [0.176, 0.981], [0.272, 0.567], [0, 0.501]]],
}
let body: Body, fig: Figure, mould: Mould
beforeAll(async () => { const b = readFileSync('public/body.glb'); body = await parseBody(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer); pagePose(body); fig = snapshot(body); mould = new Mould(fig) })
const span = (P: ArrayLike<number>, k: number) => { let l = 9, h = -9; for (let i = k; i < P.length; i += 3) { l = Math.min(l, P[i]); h = Math.max(h, P[i]) } return [l, h] }
/** Loops of the edge: a tube with a neck has two or more, a hole would be one too many. */
const edges = (g: GarmentMesh) => { const once = new Map<string, [number, number]>(); for (const l of [g.front, g.back]) for (let t = 0; t < l.length; t++) { const a = l[t], b = l[t % 3 === 2 ? t - 2 : t + 1], k = `${Math.min(a, b)},${Math.max(a, b)}`; if (!once.delete(k)) once.set(k, [a, b]) }
  const next = new Map([...once.values()]); let n = 0; while (next.size) { let [at] = next.keys(); n++; while (next.has(at)) { const b = next.get(at)!; next.delete(at); at = b } } return n }

test.each(Object.entries(SHAPES))('%s: a wobbly drawing is cut, sewn, hung and walked in', async (name, [kind, line]) => {
  const g = tailor(kind, wobble(line), mould), ys = line.map((p) => p[1]), [low, high] = span(g.positions, 1), bare = name === 'dress' || name === 'top' || name === 'cropped' || name === 'short' ? 4 : 2
  expect(edges(g)).toBe(bare) // hem and top; with straps also the armholes. One more would be a hole.
  expect(Math.abs(low - Math.min(...ys))).toBeLessThan(0.06); expect(Math.abs(high - Math.max(...ys))).toBeLessThan(0.09)
  expect(Math.max(...g.front, ...g.back)).toBe(g.positions.length / 3 - 1)
  for (const p of g.pattern!.panels) expect(p.lines.length, p.name).toBeLessThan(4) // darts may run right through a low back
  const cut = g.pattern!.panels.reduce((s, p) => s + p.lines.reduce((q, l) => q + Math.abs(area(l)), 0), 0); expect(cut).toBeGreaterThan(0.12)
  const w = new Walker(body); w.update(0); const sim = await createJoltSim(fig, w.matrices()); sim.setAir(0); const id = sim.addGarment(g, { weight: 0.15, stretch: 0.15, stiffness: 0.2, life: 0.6 })
  for (let k = 0; k < 40; k++) sim.step(1 / 60, w.matrices()); w.play('stroll'); let through = 0
  for (let k = 0; k < 150; k++) { w.blend = Math.min(1, w.blend + 1 / 60); w.stride = g.stride; w.speed = 1.1 * g.stride; w.update(1 / 60); sim.step(1 / 60, w.matrices()); if (k % 5 === 0) through += pierced(g, sim.positions(id), fig, w.matrices()) }
  expect(through).toBe(0); const [a, z] = span(sim.positions(id), 1); expect(Math.abs(z - high)).toBeLessThan(0.07); expect(a).toBeGreaterThan(-0.03); sim.dispose()
})
test.each(Object.entries(SLEEVED))('%s: cut with sleeves set in, sewn, hung and walked in', async (name, [kind, sleeve, rest]) => {
  const line = both([...NECK, ...sleeve, ...rest]), drawn: Pt = [(sleeve.at(-3)![0] + sleeve.at(-4)![0]) / 2, (sleeve.at(-3)![1] + sleeve.at(-4)![1]) / 2]
  expect(noPattern({ kind, outlines: [line] }, fig)).toBeUndefined(); const g = tailor(kind, wobble(line), mould), N = g.positions.length / 3
  expect(g.sleeves).toBe(true); expect(edges(g)).toBe(4) // neck, hem and two cuffs
  const cut = g.pattern!.panels.filter((p) => p.name === 'Sleeve'); expect(cut.map((p) => p.lines.length)).toEqual([1, 1]); expect(Math.abs(area(cut[0].lines[0]))).toBeCloseTo(Math.abs(area(cut[1].lines[0])), 2)
  // the points of the sleeve where x is positive, and its cuff: the edge that no piece of the trunk touches
  const tris = [...g.front, ...g.back], on = new Uint8Array(N).fill(1); tris.forEach((v, i) => { if (g.pattern!.panels[g.pattern!.panel[(i / 3) | 0]].name !== 'Sleeve' || g.positions[v * 3] < 0) on[v] = 0 })
  const once = new Map<string, number[]>(); for (let t = 0; t < tris.length; t++) { const a = tris[t], b = tris[t % 3 === 2 ? t - 2 : t + 1], k = `${Math.min(a, b)},${Math.max(a, b)}`; if (!once.delete(k)) once.set(k, [a, b]) }
  const cuff = [...new Set([...once.values()].flat())].filter((v) => on[v]), arm = [...on.keys()].filter((v) => on[v]), middle = (P: ArrayLike<number>) => [0, 1, 2].map((k) => cuff.reduce((s, v) => s + P[v * 3 + k], 0) / cuff.length)
  const joints = (M: Float32Array) => ['upperarm_l', 'lowerarm_l', 'hand_l'].map((n) => { const o = fig.bones.findIndex((b) => b.name === n) * 16 + 12; return [M[o], M[o + 1], M[o + 2]] })
  /** how far down the arm a point is, and how far from its middle */
  const down = (p: number[], J: number[][]) => { let best = { d: 0, off: 9 }, from = 0; for (let i = 0; i < 2; i++) { const e = J[i + 1].map((v, k) => v - J[i][k]), L = Math.hypot(...e), t = p.reduce((s, v, k) => s + (v - J[i][k]) * e[k], 0) / L, c = Math.max(0, Math.min(L, t)), off = Math.hypot(...p.map((v, k) => v - J[i][k] - (e[k] * c) / L)); if (off < best.off) best = { d: from + (i ? Math.max(0, t) : Math.min(L, t)), off }; from += L } return best }
  const w = new Walker(body); w.update(0); const page = joints(w.matrices()), want = down([...drawn, page[2][2]], page).d, [, high] = span(g.positions, 1)
  const sim = await createJoltSim(fig, w.matrices()); sim.setAir(0); const cloth = { weight: 0.15, stretch: 0.15, stiffness: 0.2, life: 0.6 }
  sim.addGarment(tailor(...SHAPES.low, mould), cloth) // a skirt worn with it lets the hands through itself, and must not let the arms through the sleeves
  const id = sim.addGarment(g, cloth)
  for (let k = 0; k < 40; k++) sim.step(1 / 60, w.matrices())
  const hung = middle(sim.positions(id)); expect(Math.hypot(hung[0] - drawn[0], hung[1] - drawn[1]), 'the cuff hangs where it was drawn').toBeLessThan(0.03)
  { const P = sim.positions(id); let sunk = 9; for (const v of arm) { const q = down([P[v * 3], P[v * 3 + 1], P[v * 3 + 2]], page); if (q.d > 0.05 && q.d < 0.2) sunk = Math.min(sunk, q.off) } expect(sunk, 'with a skirt on as well, the sleeve still lies on the arm, not in it').toBeGreaterThan(0.03) }
  // known limit: the solver stops points of cloth, not the cloth between them, and at this spacing a triangle is as wide as a wrist. A loose cuff can sit astride the last of the forearm, so that part is not counted.
  const loose = name === 'bell sleeves'; w.play('stroll'); let through = 0, out = 0, far = 0, slid = 0
  for (let k = 0; k < 150; k++) { w.blend = Math.min(1, w.blend + 1 / 60); w.stride = g.stride; w.speed = 1.1 * g.stride; w.update(1 / 60); sim.step(1 / 60, w.matrices()); if (k % 5) continue
    const P = sim.positions(id), M = w.matrices(), J = joints(M); through += pierced(g, P, fig, M); out += pierced(g, P, fig, M, ARMS, loose ? 0.75 : 0.85); slid = Math.max(slid, Math.abs(down(middle(P), J).d - want))
    for (const v of arm) far = Math.max(far, down([P[v * 3], P[v * 3 + 1], P[v * 3 + 2]], J).off) }
  expect(through).toBe(0); expect(out, 'no arm comes out through its sleeve').toBe(0); expect(slid, 'the cuff stays where it was drawn on the arm').toBeLessThan(0.04); expect(far, 'the sleeve stays round the arm').toBeLessThan(loose ? 0.2 : 0.1)
  const P = sim.positions(id); expect(P.every(Number.isFinite)).toBe(true); const [a, z] = span(P, 1); expect(Math.abs(z - high)).toBeLessThan(0.07); expect(a).toBeGreaterThan(-0.03); sim.dispose()
})
test('without sleeves nothing is cut differently', () => {
  for (const [name, [kind, line]] of Object.entries(SHAPES)) { const g = tailor(kind, line, mould), bare = tailor(kind, line, mould, { sleeves: false }); expect(g.sleeves, name).toBe(false); expect(g.pattern!.panels.some((p) => p.name === 'Sleeve'), name).toBe(false); expect(g.positions, name).toEqual(bare.positions); expect(g.front, name).toEqual(bare.front); expect(g.hold, name).toEqual(bare.hold) }
  // wide straps and a skirt out past the hands: cloth beside an arm, but none round it
  const wide = tailor('dress', both([[0, 1.526], [0.06, 1.57], [0.1, 1.69], [0.15, 1.668], [0.15, 1.548], [0.17, 1.45], [0.125, 1.264], [0.2, 1.036], [0.3, 0.654], [0.34, 0.491], [0.2, 0.458], [0, 0.436]]), mould); expect(wide.sleeves).toBe(false); expect(edges(wide)).toBe(4)
})
test('a sleeve is as long and as wide as it was drawn', () => {
  const cut = (sleeve: Pt[], opts = {}) => { const p = tailor('top', both([...NECK, ...sleeve, [0.125, 1.4], [0.136, 1.145], [0, 1.134]]), mould, opts).pattern!.panels.find((p) => p.name === 'Sleeve'); if (!p) return; const xs = p.lines[0].map((q) => q[0]), ys = p.lines[0].map((q) => q[1]), low = Math.min(...ys), hem = p.lines[0].filter((q) => q[1] < low + 1e-6).map((q) => q[0]); return { long: Math.max(...ys) - low, cuff: Math.max(...hem) - Math.min(...hem), wide: Math.max(...xs) - Math.min(...xs) } }
  const short = cut(SHORT)!, long = cut(LONG)!, bell = cut(BELL)!
  expect(long.long - short.long).toBeGreaterThan(0.3); expect(long.long - short.long).toBeLessThan(0.37) // drawn 20 cm and 53 cm down the arm
  expect(long.cuff).toBeLessThan(short.cuff); expect(bell.cuff).toBeGreaterThan(long.cuff * 1.3); expect(Math.abs(bell.long - long.long)).toBeLessThan(0.08)
  expect(cut(SHORT, { sleeves: false })).toBeUndefined()
})
test('a gathered sleeve is cut wider than a plain one', () => {
  const line = both([...NECK, ...SHORT, [0.125, 1.4], [0.136, 1.145], [0, 1.134]]), by = (id: string) => SLEEVES.find((x) => x.id === id)!
  const plain = tailor('top', line, mould, { sleeve: by('short') }), puff = tailor('top', line, mould, { sleeve: by('puff') }), bishop = tailor('top', line, mould, { sleeve: by('bishop') }), full = tailor('top', line, mould, { sleeve: by('full') })
  const flat = (g: ReturnType<typeof tailor>) => { const xs = g.pattern!.panels.find((p) => p.name === 'Sleeve')!.lines[0].map((q) => q[0]); return Math.max(...xs) - Math.min(...xs) }
  expect(flat(puff)).toBeGreaterThan(flat(plain) * 1.25); expect(flat(bishop)).toBeGreaterThan(flat(full) * 1.2)
  for (const g of [puff, bishop]) expect(g.positions.every(Number.isFinite)).toBe(true)
})
test('an open front, a slit and a vent are cut into the cloth', () => {
  const [kind, line] = SHAPES['dress'] ?? Object.values(SHAPES).find(([k]) => k === 'dress')!, rim = (g: GarmentMesh) => { const once = new Map<string, number>(); for (const l of [g.front, g.back]) for (let t = 0; t < l.length; t++) { const a = l[t], b = l[t % 3 === 2 ? t - 2 : t + 1], k = `${Math.min(a, b)},${Math.max(a, b)}`; once.set(k, (once.get(k) ?? 0) + 1) } return [...once.values()].filter((n) => n === 1).length }
  const plain = tailor(kind, line, mould), open = tailor(kind, line, mould, { made: { front: 'open' } }), slit = tailor(kind, line, mould, { made: { slit: 'right' } }), both = tailor(kind, line, mould, { made: { slit: 'both' } }), vent = tailor(kind, line, mould, { made: { vent: 'vent' } })
  expect(tailor(kind, line, mould, { made: { front: 'buttons', collar: 'hood' } }).positions).toEqual(plain.positions) // said and marked, but not cut
  expect(edges(open)).toBe(edges(plain) - 1) // neck and hem are one edge now
  for (const g of [slit, both, vent]) { expect(edges(g)).toBe(edges(plain)); expect(rim(g)).toBeGreaterThan(rim(plain) + 6); expect(g.positions.every(Number.isFinite)).toBe(true) }
  expect(rim(both)).toBeGreaterThan(rim(slit) + 6)
  // the slit is on the side that was said
  const lowRim = (g: GarmentMesh, s: number) => { let n = 0; for (let i = 0; i < g.positions.length; i += 3) if (g.positions[i] * s > 0.05 && g.positions[i + 1] < 0.9) n++; return n }; expect(lowRim(slit, 1)).toBeGreaterThan(lowRim(plain, 1)); expect(lowRim(slit, -1)).toBe(lowRim(plain, -1))
})
test('buttons and a zip are sewn on to the cloth they were marked on', () => {
  const [kind, line] = Object.values(SHAPES).find(([k]) => k === 'dress')!, cutter = house(fig), plain = cutter.cut({ kind, front: line }), g = cutter.cut({ kind, front: line, made: { front: 'buttons', back: 'zip', slit: 'both' } }), t = g.trims!
  expect(plain.trims).toBeUndefined(); expect(cutter.cut({ kind, front: line, made: { slit: 'both' } }).trims).toBeUndefined() // a slit is cut, nothing is sewn on for it
  expect(t.buttons.length).toBeGreaterThan(4); expect(t.lines.length).toBe(3) // the placket's line on the front, the zip's two on the back
  const inFront = new Set(g.front), at = (s: (typeof t.buttons)[number], x: number) => s.w.reduce((n, w, k) => n + w * g.positions[s.v[k] * 3 + x], 0)
  for (const b of t.buttons) { expect(b.side).toBe('front'); expect(b.w.reduce((a, c) => a + c)).toBeCloseTo(1); expect(b.v.every((v) => inFront.has(v))).toBe(true); expect(Math.abs(at(b, 0))).toBeLessThan(0.005); expect(at(b, 2)).toBeGreaterThan(0) }
  expect(t.lines.filter((l) => l[0].side === 'back')).toHaveLength(2); for (const s of t.lines.filter((l) => l[0].side === 'back').flat()) expect(at(s, 2)).toBeLessThan(0)
})
test('a hem drawn on the slant is cut on the slant', () => {
  const g = tailor('skirt', [[-0.152, 1.1], [0.152, 1.1], [0.19, 0.92], [0.17, 0.85], [-0.17, 0.42], [-0.2, 0.5]], mould), P = g.positions, low = (from: number, to: number) => { let y = 9; for (let i = 0; i < P.length; i += 3) if (P[i] > from && P[i] < to) y = Math.min(y, P[i + 1]); return y }
  expect(low(-0.2, -0.1)).toBeLessThan(0.5); expect(low(0.1, 0.2)).toBeGreaterThan(0.72); expect(low(-0.03, 0.03)).toBeGreaterThan(0.58); expect(low(-0.03, 0.03)).toBeLessThan(0.7); expect(edges(g)).toBe(2)
})

test('a fuller skirt is cut from more cloth and looks as it was drawn', () => {
  const [kind, line] = SHAPES.skirt, size = (f: number) => { const g = tailor(kind, line, mould, { fullness: f }); return [g.pattern!.panels.reduce((s, p) => s + Math.abs(area(p.lines[0])), 0), span(g.positions, 0)[1]] }
  const [lean, full] = [size(1), size(2)]; expect(full[0] / lean[0]).toBeGreaterThan(1.3); expect(Math.abs(full[1] - lean[1])).toBeLessThan(0.02)
})
test('what has no pattern says why', () => {
  const [, line] = SHAPES.dress, sleeves = both([[0, 1.548], [0.04, 1.635], [0.08, 1.706], [0.168, 1.668], [0.216, 1.504], [0.264, 1.264], [0.192, 1.221], [0.148, 1.417], [0.136, 1.145], [0, 1.134]])
  expect(noPattern({ kind: 'dress', outlines: [line] }, fig)).toBeUndefined()
  expect(noPattern({ kind: 'top', outlines: [sleeves] }, fig)).toBeUndefined() // sleeves have a pattern now. These were drawn beside the forearms more than over them: once somebody says they are sleeves they reach the cuff, and nobody is contradicted
  const reach = (opts = {}) => { const P = tailor('top', sleeves, mould, opts).positions; return Math.min(...P.filter((_, i) => i % 3 === 1 && Math.abs(P[i - 1]) > 0.2), 9) }
  const told = reach({ sleeves: true }); expect(told).toBeLessThan(1.3); expect(told).toBeLessThanOrEqual(reach() + 0.01); expect(tailor('top', sleeves, mould, { sleeves: false }).sleeves).toBe(false)
  expect(noPattern({ kind: 'trousers', outlines: [both([[0, 1.36], [0.115, 1.366], [0.165, 1.08], [0, 1.05]])] }, fig)).toMatch(/longer/); expect(noPattern({ kind: 'dress', outlines: [line], angle: 1 }, fig)).toMatch(/front/)
})

test('a gap drawn up the middle of the front is an opening, and the back stays whole', () => {
  const side: Pt[] = [[0, 1.504], [0.048, 1.548], [0.08, 1.69], [0.12, 1.679], [0.12, 1.548], [0.136, 1.45], [0.104, 1.37], [0.144, 1.1]]
  const shut = tailor('top', both([...side, [0, 1.09]]), mould), open = tailor('top', wobble(both([...side, [0.012, 1.09], [0.012, 1.46], [0, 1.47]])), mould)
  const middle = (g: GarmentMesh, front: boolean) => { let n = 0; for (let i = 0; i < g.positions.length; i += 3) if (Math.abs(g.positions[i]) < 0.008 && g.positions[i + 1] > 1.15 && g.positions[i + 1] < 1.45 && g.positions[i + 2] > 0 === front) n++; return n }
  expect(edges(shut)).toBe(4); expect(edges(open)).toBe(3) // neck and hem are one edge now, round by the opening
  expect(middle(shut, true)).toBeGreaterThan(3); expect(middle(open, true)).toBe(0); expect(middle(open, false)).toBeGreaterThan(3)
  expect(span(open.positions, 1)[0]).toBeCloseTo(span(shut.positions, 1)[0], 1)
})
