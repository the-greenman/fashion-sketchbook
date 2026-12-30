import { readFileSync } from 'node:fs'
import { beforeAll, expect, test } from 'vitest'
import { pagePose, parseBody, snapshot, type Body } from '../src/adapters/figure-gltf.ts'
import { createJoltSim } from '../src/adapters/sim-jolt.ts'
import { Walker } from '../src/adapters/walker.ts'
import type { Figure } from '../src/core/figure.ts'
import { pierced, type GarmentMesh } from '../src/core/garment.ts'
import { area, type Pt } from '../src/core/geom.ts'
import { guessKind, legs, parted } from '../src/core/kind.ts'
import { Mould } from '../src/core/mould.ts'
import { noPattern, tailor } from '../src/core/pattern.ts'
import { forked } from '../src/core/leg.ts'
import { OWN } from '../src/core/blocks.ts'
import { hipCurve, lowerOf, trouserPanels, trousers } from '../src/core/trousers.ts'

;(globalThis as { self?: unknown }).self ??= globalThis
const both = (h: Pt[]): Pt[] => [...h, ...h.toReversed().filter(([x]) => x > 0).map(([x, y]): Pt => [-x, y])]
const wobble = (o: Pt[]) => o.flatMap(([x, y], i): Pt[] => { const [u, v] = o[(i + 1) % o.length]; return Array.from({ length: 8 }, (_, k): Pt => [x + ((u - x) * k) / 8 + Math.sin(i * 7 + k * 2) * 0.006, y + ((v - y) * k) / 8 + Math.cos(i * 5 + k * 3) * 0.006]) })
// drawn from the front: across the waist, down the outside of a leg, across its hem, up its inside to where the legs part
const SHAPES: Record<string, { line: Pt[]; hem: number; waist: number; /** the drawn sides of a leg at its hem */ sides: [number, number] }> = {
  shorts: { line: both([[0, 1.34], [0.11, 1.34], [0.155, 1.14], [0.17, 0.85], [0.03, 0.85], [0, 1.07]]), hem: 0.85, waist: 1.34, sides: [0.03, 0.17] },
  straight: { line: both([[0, 1.36], [0.1, 1.36], [0.155, 1.14], [0.165, 0.6], [0.16, 0.1], [0.05, 0.1], [0.06, 0.6], [0.012, 1.05], [0, 1.07]]), hem: 0.1, waist: 1.36, sides: [0.05, 0.16] },
  'wide-leg': { line: both([[0, 1.36], [0.1, 1.36], [0.16, 1.14], [0.23, 0.6], [0.28, 0.1], [0.02, 0.1], [0.02, 0.6], [0.01, 1.0], [0, 1.06]]), hem: 0.1, waist: 1.36, sides: [0.02, 0.28] },
}
const SKIRT = both([[0, 1.32], [0.104, 1.32], [0.32, 0.62], [0, 0.55]])
let body: Body, fig: Figure, mould: Mould
beforeAll(async () => { const b = readFileSync('public/body.glb'); body = await parseBody(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer); pagePose(body); fig = snapshot(body); mould = new Mould(fig) })
/** The loops of the edge, highest first: the waist and two hems. One more would be a hole. */
const rims = (g: GarmentMesh) => { const once = new Map<string, [number, number]>(); for (const l of [g.front, g.back]) for (let t = 0; t < l.length; t++) { const a = l[t], b = l[t % 3 === 2 ? t - 2 : t + 1], k = `${Math.min(a, b)},${Math.max(a, b)}`; if (!once.delete(k)) once.set(k, [a, b]) }
  const next = new Map([...once.values()]), loops: number[][] = []; while (next.size) { let [at] = next.keys(); const l: number[] = []; while (next.has(at)) { const b = next.get(at)!; next.delete(at); l.push(at); at = b } loops.push(l) }
  const y = (l: number[]) => l.reduce((s, v) => s + g.positions[v * 3 + 1], 0) / l.length; return loops.sort((a, b) => y(b) - y(a)) }
const mean = (P: ArrayLike<number>, l: number[], k: number) => l.reduce((s, v) => s + P[v * 3 + k], 0) / l.length, ext = (P: ArrayLike<number>, l: number[], k: number) => [Math.min(...l.map((v) => P[v * 3 + k])), Math.max(...l.map((v) => P[v * 3 + k]))]

test('trousers are told from a skirt by the gap between the legs', () => {
  for (const { line } of Object.values(SHAPES)) { expect(guessKind(line, fig)).toBe('trousers'); expect(guessKind(wobble(line), fig)).toBe('trousers'); expect(noPattern({ kind: 'trousers', outlines: [line] }, fig)).toBeUndefined() }
  expect(guessKind(SKIRT, fig)).toBe('skirt')
  // the finder of outlines fills a narrow gap: what is left of it, low down, still says legs, and it still becomes a pattern
  const slit = both([[0, 1.3], [0.12, 1.3], [0.2, 0.9], [0.24, 0.12], [0.08, 0.12], [0.03, 0.44], [0, 0.45]]); expect(guessKind(slit, fig)).toBe('trousers'); expect(noPattern({ kind: 'trousers', outlines: [slit] }, fig)).toBeUndefined()
  expect(noPattern({ kind: 'trousers', outlines: [slit.map(([x, y]): Pt => [x, Math.min(y, 0.8)])] }, fig)).toMatch(/up to the waist/)
  // a hem that is higher in the middle is no pair of legs
  const arch = both([[0, 1.32], [0.104, 1.32], [0.32, 0.5], [0.24, 0.56], [0.12, 0.61], [0, 0.63]]); expect(guessKind(arch, fig)).toBe('skirt')
  // legs that touch, drawn with a line between them or with nothing, are parted; one that is parted already stays as it is
  const together = both([[0, 1.32], [0.104, 1.32], [0.17, 1.05], [0.19, 0.12], [0, 0.12]]), apart = parted(together, 1.088); expect(legs(together)).toBe(false); expect(legs(apart)).toBe(true); expect(parted(apart, 1.088)).toBe(apart)
  for (const o of [together, wobble(together), SKIRT]) { expect(noPattern({ kind: 'trousers', outlines: [o] }, fig)).toBeUndefined(); expect(rims(tailor('trousers', o, mould))).toHaveLength(3) }
  // too short for legs: it is said so, and nothing is cut
  const short = both([[0, 1.32], [0.104, 1.32], [0.17, 1.05], [0, 1.03]]); expect(noPattern({ kind: 'trousers', outlines: [short] }, fig)).toMatch(/too short/); expect(trousers(short, fig)).toBeUndefined(); expect(() => tailor('trousers', short, mould)).toThrow(/No pattern/)
})

test.each(Object.entries(SHAPES))('%s: a wobbly drawing is cut in four pieces and sewn into two legs', (name, { line, hem, waist, sides }) => {
  const g = tailor('trousers', wobble(line), mould), P = g.positions, N = P.length / 3, loops = rims(g)
  expect(loops.length).toBe(3) // the waist and two hems
  expect(Math.max(...g.front, ...g.back)).toBe(N - 1); expect(P.every(Number.isFinite)).toBe(true)
  // --- as drawn: the waist, each hem level and where it was drawn, each leg as wide as drawn
  expect(Math.abs(mean(P, loops[0], 1) - waist)).toBeLessThan(0.02)
  for (const l of loops.slice(1)) { const [y0, y1] = ext(P, l, 1), s = Math.sign(mean(P, l, 0)), xs = ext(P, l, 0).map((x) => x * s).sort((a, b) => a - b)
    expect(Math.abs(y0 - hem)).toBeLessThan(0.015); expect(y1 - y0).toBeLessThan(0.005)
    expect(Math.abs(xs[1] - sides[1]), 'the outside of the leg').toBeLessThan(0.03); expect(xs[0], 'cloth stays on its own side').toBeGreaterThan(0); expect(xs[0] - sides[0], 'the inside of the leg').toBeLessThan(0.03) }
  expect(loops.slice(1).map((l) => Math.sign(mean(P, l, 0))).sort()).toEqual([-1, 1])
  // --- the pattern: a front and a back for each leg, each one outline, left and right alike, the backs wider than the fronts
  const cut = g.pattern!.panels; expect(cut.map((p) => p.name).sort()).toEqual(['Back leg', 'Back leg', 'Front leg', 'Front leg']); for (const p of cut) expect(p.lines.length, p.name).toBe(1)
  const size = (n: string) => cut.filter((p) => p.name === n).map((p) => Math.abs(area(p.lines[0]))), f = size('Front leg'), b = size('Back leg')
  expect(f[0]).toBeCloseTo(f[1], 2); expect(b[0]).toBeCloseTo(b[1], 2); expect(b[0]).toBeGreaterThan(f[0])
  // --- sewn as cut: the cloth is not stretched to go round the body
  const seen = new Set<number>(), ratio: number[] = []; for (const l of [g.front, g.back]) for (let t = 0; t < l.length; t++) { const a = l[t], c = l[t % 3 === 2 ? t - 2 : t + 1], k = Math.min(a, c) * N + Math.max(a, c); if (seen.has(k)) continue; seen.add(k); ratio.push(Math.hypot(P[a * 3] - P[c * 3], P[a * 3 + 1] - P[c * 3 + 1], P[a * 3 + 2] - P[c * 3 + 2]) / g.pattern!.rest(a, c)!) }
  ratio.sort((x, y) => x - y); const at = (q: number) => ratio[Math.floor(q * (ratio.length - 1))]

  expect(at(0.5)).toBeGreaterThan(0.95); expect(at(0.5)).toBeLessThan(1.05); expect(at(0.02)).toBeGreaterThan(0.7); expect(at(0.98)).toBeLessThan(1.35)
})

test('longer and wider legs are cut from more cloth', () => {
  const cloth = (n: string) => tailor('trousers', SHAPES[n].line, mould).pattern!.panels.reduce((s, p) => s + Math.abs(area(p.lines[0])), 0)
  const [a, b, c] = [cloth('shorts'), cloth('straight'), cloth('wide-leg')]; expect(b).toBeGreaterThan(a * 1.6); expect(c).toBeGreaterThan(b * 1.3)
  // an outer layer is cut a little larger
  const girth = (layer: number) => { const g = tailor('trousers', SHAPES.straight.line, mould, { layer }), l = rims(g)[1]; return l.reduce((s, v, i) => { const w = l[(i + 1) % l.length]; return s + Math.hypot(g.positions[v * 3] - g.positions[w * 3], g.positions[v * 3 + 2] - g.positions[w * 3 + 2]) }, 0) }
  expect(girth(2)).toBeGreaterThan(girth(0) + 0.03)
  expect(lowerOf(fig)).toBe(lowerOf(fig)) // the dummy is measured once
})

test.each(Object.entries(SHAPES))('%s: hung and walked in, the waist stays up, the hems stay put and each leg stays in its own leg of cloth', async (name, { line }) => {
  const g = tailor('trousers', wobble(line), mould), P0 = g.positions, N = P0.length / 3, [band, ...hems] = rims(g), wide = name === 'wide-leg'
  const joints = (M: Float32Array, s: string) => ['thigh_' + s, 'calf_' + s, 'foot_' + s].map((n) => { const o = fig.bones.findIndex((b) => b.name === n) * 16 + 12; return [M[o], M[o + 1], M[o + 2]] })
  /** how far down the leg a point is, and how far from its middle */
  const down = (p: number[], J: number[][]) => { let best = { d: 0, off: 9 }, from = 0; for (let i = 0; i < 2; i++) { const e = J[i + 1].map((v, k) => v - J[i][k]), L = Math.hypot(...e), t = p.reduce((s, v, k) => s + (v - J[i][k]) * e[k], 0) / L, c = Math.max(0, Math.min(L, t)), off = Math.hypot(...p.map((v, k) => v - J[i][k] - (e[k] * c) / L)); if (off < best.off) best = { d: from + (i ? Math.max(0, t) : Math.min(L, t)), off }; from += L } return best }
  const mid = (P: ArrayLike<number>, l: number[]) => [0, 1, 2].map((k) => mean(P, l, k)), side = (l: number[]) => (mean(P0, l, 0) > 0 ? 'l' : 'r')
  const w = new Walker(body); w.update(0); const M0 = w.matrices().slice(), pelvis = fig.bones.findIndex((b) => b.name === 'pelvis') * 16 + 13
  const want = hems.map((l) => down(mid(P0, l), joints(M0, side(l))).d), fork = lowerOf(fig).skin.crotch, legs = hems.map((l) => [...Array(N).keys()].filter((v) => P0[v * 3 + 1] < fork - 0.1 && P0[v * 3] > 0 === (side(l) === 'l')))
  const sim = await createJoltSim(fig, M0); sim.setAir(0); const id = sim.addGarment(g, { weight: 0.15, stretch: 0.15, stiffness: 0.2, life: 0.6 })
  for (let k = 0; k < 40; k++) sim.step(1 / 60, M0)
  const H = sim.positions(id).slice(); expect(H.every(Number.isFinite)).toBe(true)
  const hung = { waist: mean(H, band, 1) - mean(P0, band, 1), hems: hems.map((l) => mean(H, l, 1) - mean(P0, l, 1)) }
  w.play('stroll'); let through = 0, far = 0, slid = 0, off = 0, drop = 0
  for (let k = 0; k < 150; k++) { w.blend = Math.min(1, w.blend + 1 / 60); w.stride = g.stride; w.speed = 1.1 * g.stride; w.update(1 / 60); sim.step(1 / 60, w.matrices()); if (k % 5) continue
    const P = sim.positions(id), M = w.matrices(); through += pierced(g, P, fig, M); drop = Math.max(drop, Math.abs(mean(P, band, 1) - mean(P0, band, 1) - (M[pelvis] - M0[pelvis])))
    hems.forEach((l, i) => { const J = joints(M, side(l)), at = down(mid(P, l), J); slid = Math.max(slid, Math.abs(at.d - want[i])); off = Math.max(off, at.off); for (const v of legs[i]) far = Math.max(far, down([P[v * 3], P[v * 3 + 1], P[v * 3 + 2]], J).off) }) }
  const E = sim.positions(id); expect(E.every(Number.isFinite)).toBe(true); sim.dispose()

  expect(Math.abs(hung.waist), 'the waist stays up').toBeLessThan(0.02); for (const h of hung.hems) expect(Math.abs(h), 'a hem hangs where it was drawn').toBeLessThan(wide ? 0.07 : 0.04) // the hem of a wide leg in limp cloth never comes quite to rest
  expect(through, 'no leg comes through the cloth').toBe(0); expect(drop, 'the waist stays up in walking').toBeLessThan(0.03)
  expect(slid, 'a hem stays where it was drawn on the leg').toBeLessThan(wide ? 0.16 : 0.06)
  expect(off, 'each leg stays in the middle of its own leg of cloth').toBeLessThan(wide ? 0.12 : 0.06); expect(far, 'the cloth stays round the leg').toBeLessThan(wide ? 0.32 : 0.17)
})

test('every kind a pattern is cut for has makings of its own, and a making only fits kinds that exist', async () => {
  const { CUT, KINDS, makingsFor } = await import('../src/core/kind.ts')
  for (const k of CUT) { const m = makingsFor(k); expect(m.length, k).toBeGreaterThan(1); for (const x of m) expect(x.choices.length).toBeGreaterThan(1) }
  expect(makingsFor('trousers').map((m) => m.id)).not.toContain('slit'); expect(makingsFor('skirt').map((m) => m.id)).toContain('slit'); expect(KINDS.flatMap((k) => makingsFor(k.id)).length).toBeGreaterThan(8)
})

test('the side seam is one smooth curve over the hip, though the solver’s body is made of blocks', () => {
  // flares as somebody drew them: narrower at the hip than the body is, so the seam has to be let out
  const flares = both([[0, 1.29], [0.138, 1.29], [0.149, 1.15], [0.162, 0.75], [0.183, 0.585], [0.222, 0.3375], [0.278, 0.0975], [0.053, 0.1425], [0.039, 0.345], [0.03, 0.915], [0.008, 1.14], [0, 1.155]])
  for (const line of [flares, ...Object.values(SHAPES).map((s) => s.line)]) for (const p of trouserPanels(forked(line, lowerOf(fig).skin)!, lowerOf(fig), 0.01, 0.008, OWN.trousers).filter((q) => q.key.endsWith('.l'))) {
    const l = [...p.runs[0].pts, ...p.runs[1].pts.slice(1)].filter(([, y]) => y > -0.2), way = l.slice(1).map(([x, y], i) => Math.atan2(x - l[i][0], l[i][1] - y)), turn = way.slice(1).map((a, i) => a - way[i])
    expect(Math.max(...turn.map(Math.abs)), 'no corner').toBeLessThan(0.2); expect(Math.min(...turn), 'never a hollow').toBeGreaterThan(-0.06)
  }
})
test('a hip curve goes round what it has to clear', () => {
  const need = Array.from({ length: 41 }, (_, i): Pt => [i > 14 && i < 22 ? (i % 2 ? -0.03 : -0.02) : 0.01, 0.4 - i / 100]), c = hipCurve(need)
  expect([c[0], c.at(-1)]).toEqual([need[0], need.at(-1)]); expect(Math.max(...c.map((p, i) => p[0] - need[i][0]))).toBeLessThan(0.012)
})

test('trousers hang close at the back: nothing stands out in lumps under the seat', async () => {
  // knee shorts as somebody drew them on a tablet, seen to bulge behind
  const g = tailor('trousers', both([[0, 1.31], [0.144, 1.3], [0.165, 1.16], [0.172, 1.02], [0.172, 0.7], [0.05, 0.7], [0.018, 0.92], [0, 1.03]]), mould), w = new Walker(body); w.update(0)
  const M0 = w.matrices().slice(), sim = await createJoltSim(fig, M0); sim.setAir(0); const id = sim.addGarment(g, { weight: 0.15, stretch: 0.15, stiffness: 0.2, life: 0.6 }); for (let k = 0; k < 120; k++) sim.step(1 / 60, M0)
  const P = sim.positions(id), { skin } = lowerOf(fig), behind = (y: number) => { let z = 0; for (let v = 0; v < P.length / 3; v++) if (Math.abs(P[v * 3 + 1] - y) < 0.02) z = Math.min(z, P[v * 3 + 2]); return Math.min(...skin.ring(y).p.map((p) => p[1])) - z }
  for (const y of [1.22, 1.16]) expect(behind(y), `at ${y}`).toBeLessThan(0.03); for (const y of [1.1, 1.0, 0.9]) expect(behind(y), `at ${y}`).toBeLessThan(0.065) // it was 7 to 8 cm
  sim.dispose()
})

test('a side seam that runs dead straight is no reason to fail', () => {
  // of four hundred drawings made at random, the ones that did
  const drawn = (w: number, hem: number, fork: number, out: number, k: number, inn: number, top: number): Pt[] => both([[0, w], [top, w], [k, 1.13], [(k + out) / 2, (1.1 + hem) / 2], [out, hem], [inn, hem], [0, fork]])
  let s = 7; const r = (a: number, b: number) => { s = (s * 16807) % 2147483647; return a + ((b - a) * s) / 2147483647 }
  for (let i = 0; i < 400; i++) { const w = r(1.2, 1.37), hem = r(0.08, 0.92), o = r(0.12, 0.27), k = r(0.12, 0.2), inn = r(0.015, 0.07), fork = r(0.98, 1.09), a = r(0, 9), l = drawn(w, hem, fork, o, k, inn, r(0.09, 0.15)); if (![15, 197, 247, 384].includes(i)) continue
    const line = l.flatMap(([x, y], j): Pt[] => { const [u, v] = l[(j + 1) % l.length]; return Array.from({ length: 8 }, (_, n): Pt => [x + ((u - x) * n) / 8 + Math.sin(j * 7 + n * 2 + a) * 0.005, y + ((v - y) * n) / 8 + Math.cos(j * 5 + n * 3 + a) * 0.005]) }), g = tailor('trousers', line, mould)
    expect(rims(g), `drawing ${i}`).toHaveLength(3); expect(g.pattern!.panels.every((p) => p.lines.length === 1)).toBe(true) }
})
