import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, test } from 'vitest'
import { parseBody, snapshot, type Body } from '../src/adapters/figure-gltf.ts'
import { createJoltSim } from '../src/adapters/sim-jolt.ts'
import { Walker } from '../src/adapters/walker.ts'
import type { Figure } from '../src/core/figure.ts'
import { buildGarment, pierced } from '../src/core/garment.ts'
import type { Pt } from '../src/core/geom.ts'

;(globalThis as { self?: unknown }).self ??= globalThis
const both = (h: Pt[]): Pt[] => [...h, ...h.toReversed().filter(([x]) => x > 0).map(([x, y]): Pt => [-x, y])]
const DRESS = both([[0, 1.504], [0.06, 1.548], [0.1, 1.69], [0.15, 1.679], [0.15, 1.548], [0.17, 1.45], [0.13, 1.264], [0.22, 0.981], [0.34, 0.567], [0.2, 0.523], [0, 0.501]])
const TOP = both([[0, 1.548], [0.05, 1.635], [0.1, 1.706], [0.21, 1.668], [0.27, 1.504], [0.33, 1.264], [0.24, 1.221], [0.185, 1.417], [0.17, 1.145], [0, 1.134]])
const PENCIL = both([[0, 1.239], [0.13, 1.239], [0.19, 1.062], [0.17, 0.59], [0, 0.578]])

let body: Body, walker: Walker, fig: Figure
beforeAll(async () => { const b = readFileSync('public/body.glb'); body = await parseBody(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer) })
const fresh = () => { walker = new Walker(body); walker.update(0); fig = snapshot(body) }

test('seams are sewn and the body has somewhere to pass', () => {
  fresh(); const g = buildGarment(DRESS, fig), at = (x: number, y: number) => { let k = 0; g.outline.forEach((p, i) => { if (Math.hypot(p[0] - x, p[1] - y) < Math.hypot(g.outline[k][0] - x, g.outline[k][1] - y)) k = i }); return g.edges[k] }
  expect([at(0, 1.5), at(0, 0.5)]).toEqual(['open', 'open'])               // neck, hem
  expect([at(0.28, 0.76), at(-0.28, 0.76), at(0.125, 1.69)]).toEqual(['seam', 'seam', 'seam']) // sides, shoulder
  expect([g.sleeves, buildGarment(TOP, fig).sleeves]).toEqual([false, true])
})
test('a hand-set seam wins over the guess', () => {
  fresh(); const g = buildGarment(DRESS, fig, { edges: [{ at: [0, 0.501], is: 'seam' }] }), k = g.outline.findIndex((p) => Math.hypot(p[0], p[1] - 0.501) < 0.015)
  expect(g.edges[k]).toBe('seam')
})
describe('five seconds of walking', () => {
  test.each([['dress', DRESS], ['pencil skirt', PENCIL], ['top with sleeves', TOP]])('%s stays whole and on', async (_, outline) => {
    fresh(); const g = buildGarment(outline, fig), sim = await createJoltSim(fig, walker.matrices()), id = sim.addGarment(g, { weight: 0.15, stretch: 0.15, stiffness: 0.2, life: 0.6 })
    walker.play('stroll'); walker.stride = g.stride; let bad = 0, seen = 0
    for (let f = 0; f < 300; f++) { if (f > 30) { walker.blend = Math.min(1, walker.blend + 1 / 60); walker.speed = 1.1 * g.stride }
      walker.update(1 / 60); const m = walker.matrices(); sim.step(1 / 60, m); if (f % 10 === 9) { seen++; if (pierced(g, sim.positions(id), fig, m)) bad++ } }
    const p = sim.positions(id), hips = body.bones.find((b) => b.name === 'pelvis')!.matrixWorld.elements
    for (let i = 0; i < p.length; i += 3) expect(Math.hypot(p[i] - hips[12], p[i + 1] - hips[13], p[i + 2] - hips[14])).toBeLessThan(1.3)
    expect(bad / seen).toBeLessThanOrEqual(0.1); sim.dispose()
  })
})
