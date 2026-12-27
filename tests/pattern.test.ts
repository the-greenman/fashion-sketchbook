import { readFileSync } from 'node:fs'
import { beforeAll, expect, test } from 'vitest'
import { pagePose, parseBody, snapshot, type Body } from '../src/adapters/figure-gltf.ts'
import { createJoltSim } from '../src/adapters/sim-jolt.ts'
import { Walker } from '../src/adapters/walker.ts'
import type { Figure } from '../src/core/figure.ts'
import { pierced, type GarmentMesh } from '../src/core/garment.ts'
import { area, type Pt } from '../src/core/geom.ts'
import type { Kind } from '../src/core/kind.ts'
import { Mould } from '../src/core/mould.ts'
import { noPattern, tailor } from '../src/core/pattern.ts'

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
test('a fuller skirt is cut from more cloth and looks as it was drawn', () => {
  const [kind, line] = SHAPES.skirt, size = (f: number) => { const g = tailor(kind, line, mould, { fullness: f }); return [g.pattern!.panels.reduce((s, p) => s + Math.abs(area(p.lines[0])), 0), span(g.positions, 0)[1]] }
  const [lean, full] = [size(1), size(2)]; expect(full[0] / lean[0]).toBeGreaterThan(1.3); expect(Math.abs(full[1] - lean[1])).toBeLessThan(0.02)
})
test('what has no pattern says why', () => {
  const [, line] = SHAPES.dress, sleeves = both([[0, 1.548], [0.04, 1.635], [0.08, 1.706], [0.168, 1.668], [0.216, 1.504], [0.264, 1.264], [0.192, 1.221], [0.148, 1.417], [0.136, 1.145], [0, 1.134]])
  expect(noPattern({ kind: 'dress', outlines: [line] }, fig)).toBeUndefined()
  expect(noPattern({ kind: 'top', outlines: [sleeves] }, fig)).toMatch(/sleeves/)
  expect(noPattern({ kind: 'trousers', outlines: [line] }, fig)).toMatch(/so far/); expect(noPattern({ kind: 'dress', outlines: [line], angle: 1 }, fig)).toMatch(/front/)
})
