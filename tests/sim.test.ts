// A garment whose pieces are of different cloths: what each point is made of, and that it falls as two cloths.
import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { pagePose, parseBody, snapshot } from '../src/adapters/figure-gltf.ts'
import { createJoltSim } from '../src/adapters/sim-jolt.ts'
import { Walker } from '../src/adapters/walker.ts'
import { CLOTHS } from '../src/core/cloth.ts'
import type { GarmentMesh } from '../src/core/garment.ts'
import type { Pt } from '../src/core/geom.ts'
import { Mould } from '../src/core/mould.ts'
import { tailor } from '../src/core/pattern.ts'
import { blend, type Fabric } from '../src/core/sim.ts'

;(globalThis as { self?: unknown }).self ??= globalThis
const cloth = (id: string): Fabric => CLOTHS.find((c) => c.id === id)!.fabric

test('each point is made of the cloths of the triangles round it: weight exact, the rest half and half on a seam', () => {
  // two unit right triangles side by side, sharing the edge 1-2, cut from two panels
  const g = { positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0]), front: new Uint32Array([0, 1, 2]), back: new Uint32Array([1, 3, 2]), pattern: { panel: new Uint8Array([0, 1]) } } as unknown as GarmentMesh
  const light: Fabric = { weight: 0.1, stretch: 0.8, stiffness: 0.1, life: 1 }, heavy: Fabric = { weight: 0.4, stretch: 0, stiffness: 0.9, life: 0 }, at = blend(g, [light, heavy])
  expect([...at.mass].reduce((a, b) => a + b)).toBeCloseTo(0.5 * 0.1 + 0.5 * 0.4, 4)
  expect(at.mass[0]).toBeCloseTo(0.05 / 3, 4); expect(at.mass[3]).toBeCloseTo(0.2 / 3, 4)
  expect(at.stretch[0]).toBeCloseTo(0.8); expect(at.stretch[3]).toBeCloseTo(0); expect(at.stretch[1]).toBeCloseTo(0.4); expect(at.stiffness[2]).toBeCloseTo(0.5)
  expect(at.life).toBeCloseTo(0.5); expect(() => blend(g, [light])).toThrow(/No cloth for piece 1/)
})

test('a dress with a denim skirt on a chiffon bodice hangs and walks, and not as an all-chiffon one does', async () => {
  const b = readFileSync('public/body.glb'), body = await parseBody(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer); pagePose(body); const fig = snapshot(body), mould = new Mould(fig)
  const half: Pt[] = [[0, 1.504], [0.048, 1.548], [0.08, 1.69], [0.12, 1.679], [0.12, 1.548], [0.136, 1.45], [0.104, 1.37], [0.176, 0.981], [0.272, 0.567], [0, 0.501]]
  const g = tailor('dress', [...half, ...half.toReversed().filter(([x]) => x > 0).map(([x, y]): Pt => [-x, y])], mould), panels = g.pattern!.panels
  const mixed = panels.map((p) => cloth(p.key.startsWith('bodice') ? 'chiffon' : 'denim')); expect(new Set(mixed).size).toBe(2)
  const w = new Walker(body); w.update(0); const sim = await createJoltSim(fig, w.matrices()); sim.setAir(0)
  const one = sim.addGarment(g, cloth('chiffon')), two = sim.addGarment(g, cloth('chiffon'), mixed), start = g.positions.slice()
  for (let k = 0; k < 40; k++) sim.step(1 / 60, w.matrices()); w.play('stroll')
  for (let k = 0; k < 90; k++) { w.blend = Math.min(1, w.blend + 1 / 60); w.stride = g.stride; w.speed = 1.1 * g.stride; w.update(1 / 60); sim.step(1 / 60, w.matrices()) }
  const A = sim.positions(one), B = sim.positions(two); let apart = 0, far = 0
  for (let i = 0; i < B.length; i += 3) { expect(Number.isFinite(B[i] + B[i + 1] + B[i + 2])).toBe(true); apart = Math.max(apart, Math.hypot(A[i] - B[i], A[i + 1] - B[i + 1], A[i + 2] - B[i + 2])); far = Math.max(far, Math.hypot(B[i] - start[i], B[i + 1] - start[i + 1])) }
  expect(apart).toBeGreaterThan(0.01) // the two fall differently
  expect(far).toBeLessThan(0.6) // and the mixed one has not flown off
  sim.dispose()
}, 60000)
