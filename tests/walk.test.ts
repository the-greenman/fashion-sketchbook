import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, test } from 'vitest'
import { parseBody, snapshot, type Body } from '../src/adapters/figure-gltf.ts'
import { createJoltSim } from '../src/adapters/sim-jolt.ts'
import { Walker } from '../src/adapters/walker.ts'
import { turned, type Figure } from '../src/core/figure.ts'
import { buildGarment, pierced, sewGarment } from '../src/core/garment.ts'
import type { Pt } from '../src/core/geom.ts'

;(globalThis as { self?: unknown }).self ??= globalThis
const both = (h: Pt[]): Pt[] => [...h, ...h.toReversed().filter(([x]) => x > 0).map(([x, y]): Pt => [-x, y])]
const DRESS = both([[0, 1.504], [0.048, 1.548], [0.08, 1.69], [0.12, 1.679], [0.12, 1.548], [0.136, 1.45], [0.104, 1.264], [0.176, 0.981], [0.272, 0.567], [0.16, 0.523], [0, 0.501]])
const TOP = both([[0, 1.548], [0.04, 1.635], [0.08, 1.706], [0.168, 1.668], [0.216, 1.504], [0.264, 1.264], [0.192, 1.221], [0.148, 1.417], [0.136, 1.145], [0, 1.134]])
const PENCIL = both([[0, 1.239], [0.104, 1.239], [0.152, 1.062], [0.136, 0.59], [0, 0.578]])

let body: Body, walker: Walker, fig: Figure
beforeAll(async () => { const b = readFileSync('public/body.glb'); body = await parseBody(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer) })
const fresh = () => { walker = new Walker(body); walker.update(0); fig = snapshot(body) }

test('seams are sewn and the body has somewhere to pass', () => {
  fresh(); const g = buildGarment(DRESS, fig), at = (x: number, y: number) => { let k = 0; g.lines[0].outline.forEach((p, i) => { if (Math.hypot(p[0] - x, p[1] - y) < Math.hypot(g.lines[0].outline[k][0] - x, g.lines[0].outline[k][1] - y)) k = i }); return g.lines[0].edges[k] }
  expect([at(0, 1.5), at(0, 0.5)]).toEqual(['open', 'open'])               // neck, hem
  expect([at(0.28, 0.76), at(-0.28, 0.76), at(0.125, 1.69)]).toEqual(['seam', 'seam', 'seam']) // sides, shoulder
  expect([g.sleeves, buildGarment(TOP, fig).sleeves]).toEqual([false, true])
})
test('drawn from the side, the arm comes out through a hole and the cloth still goes round the body', () => {
  fresh(); const A = Math.PI / 2, side: Pt[] = [[-0.112, 1.66], [0.096, 1.7], [0.096, 1.2], [0.16, 0.9], [0.176, 0.6], [-0.16, 0.6], [-0.144, 0.9], [-0.096, 1.2], [-0.136, 1.45]], g = sewGarment([side], fig, { angle: A }), P = g.positions
  expect(g.sleeves).toBe(false)
  for (const s of ['l', 'r']) { const { a, b } = fig.bones.find((x) => x.name === 'upperarm_' + s)!, q = a.map((v, k) => v + (b[k] - v) * 0.15); let near = 9; for (let i = 0; i < P.length; i += 3) near = Math.min(near, Math.hypot(P[i] - q[0], P[i + 1] - q[1], P[i + 2] - q[2])); expect(near).toBeGreaterThan(0.05) }
  const waist = [...P.keys()].filter((i) => i % 3 === 0 && Math.abs(P[i + 1] - 1.1) < 0.05), xs = waist.map((i) => P[i]), zs = waist.map((i) => P[i + 2])
  expect(Math.min(...xs)).toBeLessThan(-0.08); expect(Math.max(...xs)).toBeGreaterThan(0.08); expect(Math.min(...zs)).toBeLessThan(-0.05); expect(Math.max(...zs)).toBeGreaterThan(0.05)
  expect(Math.max(...g.front, ...g.back)).toBeLessThan(P.length / 3) // no triangle points at cloth that was cut away
  const back = turned(turned(fig, A), -A).positions; expect(Math.max(...back.map((v, i) => Math.abs(v - fig.positions[i])))).toBeLessThan(1e-5)
})
test('wrists stay straight and fingers relaxed on the walk', () => {
  fresh(); walker.play('runway'); walker.blend = 1
  for (let f = 0; f < 60; f++) { walker.update(1 / 60); if (f % 10) continue; const s = snapshot(body)
    for (const k of ['l', 'r']) { const dir = (a: string, b: string) => { const [p, q] = [a, b].map((n) => s.bones.find((x) => x.name === `${n}_${k}`)!.a), d = q.map((v, i) => v - p[i]), l = Math.hypot(...d); return d.map((v) => v / l) }, bend = (a: number[], b: number[]) => (Math.acos(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) * 180) / Math.PI
      expect(bend(dir('lowerarm', 'hand'), dir('hand', 'middle_01'))).toBeLessThan(35); const curl = bend(dir('hand', 'middle_01'), dir('middle_02', 'middle_03')); expect(curl).toBeGreaterThan(15); expect(curl).toBeLessThan(110) } }
})
test('a hand-set seam wins over the guess', () => {
  fresh(); const g = buildGarment(DRESS, fig, { edges: [{ at: [0, 0.501], is: 'seam' }] }), k = g.lines[0].outline.findIndex((p) => Math.hypot(p[0], p[1] - 0.501) < 0.015)
  expect(g.lines[0].edges[k]).toBe('seam')
})
/** How far below the hips its top edge is, after a while. */
const drop = async (opts: Parameters<typeof buildGarment>[2]) => {
  fresh(); const LOW = both([[0, 0.95], [0.16, 0.95], [0.24, 0.5], [0, 0.48]]), g = buildGarment(LOW, fig, opts), sim = await createJoltSim(fig, walker.matrices()), id = sim.addGarment(g, { weight: 0.15, stretch: 0.15, stiffness: 0.2, life: 0.6 })
  for (let f = 0; f < 90; f++) { walker.update(1 / 60); sim.step(1 / 60, walker.matrices()) }
  const top = Math.max(...sim.positions(id).filter((_, i) => i % 3 === 1)); sim.dispose(); return 0.95 - top
}
test('a skirt cut below the hips stays up', async () => { expect(await drop({ band: true })).toBeLessThan(0.03); expect(await drop({})).toBeGreaterThan(0.1) })
test('boots go exactly where the foot goes', async () => {
  fresh(); const g = buildGarment([[0.05, 0.05], [0.25, 0.05], [0.22, 0.4], [0.08, 0.4]], fig, { fitted: true }), sim = await createJoltSim(fig, walker.matrices()), id = sim.addGarment(g, { weight: 0.15, stretch: 0.15, stiffness: 0.2, life: 0.6 })
  const near = () => { const p = sim.positions(id), f = walker.matrices(), o = fig.bones.findIndex((b) => b.name === 'foot_l') * 16 + 12; let d = 9; for (let i = 0; i < p.length; i += 3) d = Math.min(d, Math.hypot(p[i] - f[o], p[i + 1] - f[o + 1], p[i + 2] - f[o + 2])); return d }
  const before = near(); walker.play('walk'); walker.speed = 1.2; for (let f = 0; f < 120; f++) { walker.blend = Math.min(1, walker.blend + 1 / 30); walker.update(1 / 60); sim.step(1 / 60, walker.matrices()) }
  expect(Math.abs(near() - before)).toBeLessThan(0.03); sim.dispose()
})
/** One step of the walk after another, and where the ankles are: across from her own middle, and on the floor. */
const paces = (frames: number, each: (at: (n: string) => number[], across: (n: string) => number) => void) => { for (let f = 0; f < frames; f++) { walker.update(1 / 60); const at = (n: string) => [...body.bones.find((x) => x.name === n)!.matrixWorld.elements.slice(12, 15)], o = body.bones[0].position; each(at, (n) => { const p = at(n); return Math.cos(walker.heading) * (p[0] - o.x) - Math.sin(walker.heading) * (p[2] - o.z) }) } }
test('a foot that is down stays where it is, and she walks for ever', () => {
  fresh(); walker.reset(); walker.play('runway'); walker.blend = 1; walker.update(1 / 60); const from = body.bones[0].position.clone(), slid: number[] = []; let was: number[][] | undefined
  const long = 2 * body.clips.runway.duration; paces(Math.round(long * 60), (at) => { const now = ['foot_l', 'foot_r'].map(at); if (was) now.forEach((p, i) => { if (p[1] < 0.076 && was![i][1] < 0.076) slid.push(Math.hypot(p[0] - was![i][0], p[2] - was![i][2]) * 60) }); was = now })
  expect(slid.sort((a, b) => a - b)[slid.length >> 1]).toBeLessThan(0.04); expect(body.bones[0].position.distanceTo(from)).toBeLessThan(0.05) // down and back, twice round: where she was
})
test('her feet pass clear of each other, except where she turns', () => {
  fresh(); walker.reset(); walker.play('runway'); walker.blend = 1; let crossed = 0, straight = 0, was = 0
  paces(400, (_, across) => { const turning = Math.abs(walker.heading - was) > 0.006; was = walker.heading; if (turning) return; straight++; if (across('foot_l') < across('foot_r')) crossed++ })
  expect(straight).toBeGreaterThan(200); expect(crossed / straight).toBeLessThan(0.06)
})
test('asked to stand, she comes round to face as she stood', () => {
  fresh(); walker.reset(); walker.play('runway'); walker.blend = 1; paces(330, () => {}); expect(Math.abs(walker.astray)).toBeGreaterThan(2) // on her way back
  walker.home = true; paces(150, () => { walker.blend = Math.max(0, Math.min(1, walker.blend + (Math.abs(walker.astray) > 0.2 ? 1 : -1) / 60)) }); expect(walker.blend).toBe(0); expect(Math.abs(walker.astray)).toBeLessThan(0.02); walker.home = false
})
test('still air carries the cloth along; wind makes it lag', () => {
  const lag = (air: number) => { fresh(); walker.air = air; walker.play('runway'); walker.blend = 1; for (let f = 0; f < 120; f++) { walker.heading = f / 100; walker.update(1 / 60) }
    const m = walker.matrices(), at = body.bones[0].matrixWorld.elements.slice(12, 15), back = walker.carry.elements; return [Math.hypot(m[12], m[14]), Math.hypot(back[0] * m[12] + back[8] * m[14] + back[12] - at[0], back[2] * m[12] + back[10] * m[14] + back[14] - at[2])] }
  const [still, a] = lag(0), [some, b] = lag(0.5), [full, c] = lag(1)
  expect(still).toBeCloseTo(0); expect(some).toBeGreaterThan(0.5); expect(full).toBeGreaterThan(some); expect(Math.max(a, b, c)).toBeLessThan(1e-4) // and carried back, it is always on the figure
})
describe('five seconds of walking', () => {
  test.each([['dress', DRESS], ['pencil skirt', PENCIL], ['top with sleeves', TOP]])('%s stays whole and on', async (_, outline) => {
    fresh(); const g = buildGarment(outline, fig), sim = await createJoltSim(fig, walker.matrices()), id = sim.addGarment(g, { weight: 0.15, stretch: 0.15, stiffness: 0.2, life: 0.6 })
    walker.play('runway'); walker.stride = g.stride; let bad = 0, seen = 0
    for (let f = 0; f < 300; f++) { if (f > 30) { walker.blend = Math.min(1, walker.blend + 1 / 60); }
      walker.update(1 / 60); const m = walker.matrices(); sim.step(1 / 60, m); if (f % 10 === 9) { seen++; if (pierced(g, sim.positions(id), fig, m)) bad++ } }
    const p = sim.positions(id), hips = body.bones.find((b) => b.name === 'pelvis')!.matrixWorld.elements
    for (let i = 0; i < p.length; i += 3) expect(Math.hypot(p[i] - hips[12], p[i + 1] - hips[13], p[i + 2] - hips[14])).toBeLessThan(1.3)
    expect(bad / seen).toBeLessThanOrEqual(0.1); sim.dispose()
  })
})
