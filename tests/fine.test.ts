import { readFileSync } from 'node:fs'
import { beforeAll, expect, test } from 'vitest'
import { parseBody, snapshot, type Body } from '../src/adapters/figure-gltf.ts'
import { posesOf } from '../src/adapters/rehearsal.ts'
import { Walker } from '../src/adapters/walker.ts'
import type { Cutter } from '../src/core/cutter.ts'
import type { Figure } from '../src/core/figure.ts'
import { carriedBy, closed, holdsOf, laidOn, Round, strained, threadsOf } from '../src/core/fine.ts'
import type { GarmentMesh } from '../src/core/garment.ts'
import type { Pt } from '../src/core/geom.ts'
import { house } from '../src/core/pattern.ts'

;(globalThis as { self?: unknown }).self ??= globalThis
const both = (h: Pt[]): Pt[] => [...h, ...h.toReversed().filter(([x]) => x > 0).map(([x, y]): Pt => [-x, y])]
const DRESS = both([[0, 1.504], [0.048, 1.548], [0.08, 1.69], [0.12, 1.679], [0.12, 1.548], [0.136, 1.45], [0.104, 1.264], [0.176, 0.981], [0.272, 0.567], [0.16, 0.523], [0, 0.501]]), COTTON = { weight: 0.15, stretch: 0.15, stiffness: 0.2, life: 0.6 }
let body: Body, fig: Figure, cutter: Cutter, coarse: GarmentMesh, fine: GarmentMesh
beforeAll(async () => { const b = readFileSync('public/body.glb'); body = await parseBody(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer); new Walker(body).update(0); fig = snapshot(body); cutter = house(fig); coarse = cutter.cut({ kind: 'dress', front: DRESS }); fine = cutter.cut({ kind: 'dress', front: DRESS, thread: 0.014 }) })
const threads = () => threadsOf(fine, fine.pattern!.panels.map(() => COTTON))

test('finer thread is the same garment with more points', () => {
  expect(fine.positions.length).toBeGreaterThan(coarse.positions.length * 2.5); expect(fine.pattern!.panels.map((p) => p.key)).toEqual(coarse.pattern!.panels.map((p) => p.key))
})
test('in one colour no two threads, and no two folds, share a point', () => {
  const t = threads(); expect(t.colours.length).toBeLessThan(30)
  for (const [list, per, starts] of [[t.ends, 2, t.colours], [t.folds, 4, t.foldColours]] as const) { expect(starts.at(-1)! * per).toBe(list.length); for (let c = 0; c + 1 < starts.length; c++) { const l = [...list.slice(starts[c] * per, starts[c + 1] * per)]; expect(new Set(l).size).toBe(l.length) } }
})
test('it weighs what its cloth weighs, and a flat piece is at rest', () => {
  const t = threads(), kg = t.mass.reduce((a, b) => a + b, 0), m2 = t.span.reduce((a, b) => a + b, 0); expect(kg / m2).toBeCloseTo(0.15, 2)
  // laid on the table, no fold inside a piece pulls: its weights cancel out on any flat cloth
  const P = fine.pattern!, T = [...fine.front, ...fine.back], at = new Map<number, [number, number, number]>(); T.forEach((v, c) => at.set(v, [P.grain[c * 2], P.grain[c * 2 + 1], P.panel[(c / 3) | 0]])); const seam = new Set(P.seams.flat()); let seen = 0
  for (let i = 0; i < t.eases.length; i++) { const v = [...t.folds.slice(i * 4, i * 4 + 4)], q = v.map((x) => at.get(x)!); if (v.some((x) => seam.has(x)) || Math.max(...t.bend.slice(i * 4, i * 4 + 4).map(Math.abs)) > 11) continue; seen++; for (const c of [0, 1]) expect(Math.abs(q.reduce((s, p, k) => s + p[c] * t.bend[i * 4 + k], 0))).toBeLessThan(1e-3) }
  expect(seen).toBeGreaterThan(1000)
})
test('the fine cloth lies on the coarse, wherever that is', () => {
  const l = laidOn(coarse, fine), out = carriedBy(l, coarse.positions, new Float32Array(fine.positions.length)), off: number[] = []; for (let i = 0; i < out.length; i += 3) off.push(Math.hypot(out[i] - fine.positions[i], out[i + 1] - fine.positions[i + 1], out[i + 2] - fine.positions[i + 2])); off.sort((a, b) => a - b)
  expect(off[off.length >> 1]).toBeLessThan(0.012); const moved = carriedBy(l, coarse.positions.map((v, i) => v + (i % 3 === 0 ? 1 : 0)), new Float32Array(out.length)); for (let i = 0; i < 300; i += 3) expect(moved[i] - out[i]).toBeCloseTo(1, 4)
})
test('a dress is held at its neck and a skirt at its waistband, and the rest is free', () => {
  const t = threads(), neck = holdsOf(fine, false, t.rim), band = holdsOf(fine, true, t.rim); for (const h of [neck, band]) { const held = [...h].filter((x) => x < 50).length; expect(held).toBeGreaterThan(5); expect(held / h.length).toBeLessThan(0.3) }
})
test('torn cloth is known by its threads', () => { const t = threads(); expect(strained(t, fine.positions).middle).toBeLessThan(1.3); expect(strained(t, fine.positions.map((v) => v * 3)).most).toBeGreaterThan(2.5) })
test('a round closes', () => {
  const f = (v: number) => Int16Array.from([v, 0, 0]), frames = Array.from({ length: 20 }, (_, i) => f(i * 100)), r = closed(frames, [f(-300), f(-200), f(-100)], 2), at = (t: number) => r.at(t, new Float32Array(3))[0] / Round.STEP
  expect(at(0)).toBeCloseTo(0, 1); expect(at(1.9)).toBeCloseTo(-100, 1); expect(Math.abs(at(1.95) - at(2.05))).toBeLessThan(110); expect(at(2.5)).toBeCloseTo(at(0.5), 1)
})
test('she is posed for every moment beforehand, and is left as she stood', () => {
  const w = new Walker(body); w.reset(); const was = w.matrices().slice(), p = posesOf(body, 'runway', 0.6, 0); w.root.updateMatrixWorld(true); const now = w.matrices(); expect(Math.max(...now.map((v, i) => Math.abs(v - was[i])))).toBeLessThan(1e-5)
  expect(p.bones.length).toBe(p.from + p.round); expect(p.arms[0]).toBe(false); expect(p.arms.at(-1)).toBe(true)
  // one round on she is in the same pose, seen from herself: so what was solved for one round does for all
  const own = (f: number) => { const o = p.own[f], b = p.bones[f], i = 20 * 16 + 12, d = [b[i] - o[12], b[i + 1] - o[13], b[i + 2] - o[14]]; return [0, 1, 2].map((c) => d[0] * o[c * 4] + d[1] * o[c * 4 + 1] + d[2] * o[c * 4 + 2]) }
  const a = own(p.from + p.round - 1), b = own(p.from - 1); a.forEach((v, c) => expect(Math.abs(v - b[c])).toBeLessThan(0.003))
})
