import { silhouette } from '../src/core/photo.ts'
import { readFileSync } from 'node:fs'
import { beforeAll, expect, test } from 'vitest'
import { bonesIn, pagePose, parseBody, snapshot, type Body } from '../src/adapters/figure-gltf.ts'
import { createJoltSim } from '../src/adapters/sim-jolt.ts'
import { Walker } from '../src/adapters/walker.ts'
import type { Figure } from '../src/core/figure.ts'
import type { Pt } from '../src/core/geom.ts'
import { Mould } from '../src/core/mould.ts'
import { tailor } from '../src/core/pattern.ts'
import { bend, mirrored, POSES, poseOf, samePose, shift, straighten, type Pose } from '../src/core/pose.ts'
import { drag, fitOf, footOf, gripAt, jointsOf } from '../src/core/register.ts'

let body: Body, fig: Figure, mould: Mould
beforeAll(async () => { const b = readFileSync('public/body.glb'); body = await parseBody(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer); pagePose(body); fig = snapshot(body); mould = new Mould(fig) })
const both = (half: Pt[]): Pt[] => [...half, ...half.slice(1, -1).reverse().map(([x, y]): Pt => [-x, y])]
const DRESS = both([[0, 1.504], [0.048, 1.548], [0.08, 1.69], [0.12, 1.679], [0.12, 1.548], [0.136, 1.45], [0.104, 1.264], [0.176, 0.981], [0.272, 0.567], [0, 0.501]])
const posed = POSES.filter((p) => p.pose) as { name: string; pose: Pose }[]

test.each(posed)('$name: the figure stands as told, on the floor, and goes back to straight', ({ pose }) => {
  const before = JSON.stringify(jointsOf(fig)), j = jointsOf({ bones: bonesIn(body, pose) }), read = poseOf(j, -1)
  for (const k of Object.keys(pose) as (keyof Pose)[]) expect(Math.abs(read[k] - pose[k]), k).toBeLessThanOrEqual(3)
  expect(Math.min(j.ankle_l[1], j.ankle_r[1])).toBeCloseTo(0.071, 2)
  expect(JSON.stringify(jointsOf(snapshot(body)))).toBe(before)
})
test.each(posed)('$name: a drawing moved into the pose and back is the drawing', ({ pose }) => {
  const a = jointsOf(fig), b = jointsOf({ bones: bonesIn(body, pose) }), { go, back } = shift(a, b, fitOf(DRESS, a))
  for (const p of DRESS) { const q = back(go(p)); expect(Math.hypot(q[0] - p[0], q[1] - p[1])).toBeLessThan(0.002) }
})
test('the dots are taken by the hand that is near, and the big ones carry the rest', () => {
  const J = Object.fromEntries(Object.entries(jointsOf(fig)).map(([k, [x, y]]) => [k, [500 + x * 400, 900 - y * 400]])) as ReturnType<typeof jointsOf>, h = 1000
  expect(gripAt(J, h, [J.elbow_l[0] + 5, J.elbow_l[1]])).toBe('elbow_l'); expect(gripAt(J, h, J.neck)).toBe('all'); expect(gripAt(J, h, footOf(J, h))).toBe('stretch'); expect(gripAt(J, h, [5, 5])).toBeUndefined()
  expect(drag(J, h, 'elbow_l', [1, 2])).toEqual({ ...J, elbow_l: [1, 2] }); const f = footOf(J, h), long = drag(J, h, 'stretch', [f[0], f[1] + 100]); expect(long.neck).toEqual(J.neck); expect(footOf(long, h)[1]).toBeCloseTo(f[1] + 100, 5)
})
test('a picture bent by nothing is the same picture', () => {
  const data = new Uint8ClampedArray(64 * 64 * 4).map((_, i) => (i % 4 === 3 ? 255 : (i * 7) % 256)), out = bend({ width: 64, height: 64, data }, (p) => p)
  expect(out.data.slice(0, 63 * 4)).toEqual(data.slice(0, 63 * 4))
})
test.each(posed)('$name: a dress drawn in it is cut straight, worn into it and walked out of it', async ({ pose }) => {
  const a = jointsOf(fig), b = jointsOf({ bones: bonesIn(body, pose) }), drawn = DRESS.map(shift(a, b, fitOf(DRESS, a)).go), flat = drawn.map(shift(b, a, fitOf(drawn, b)).go)
  const width = (o: Pt[]) => Math.max(...o.map((p) => p[0])) - Math.min(...o.map((p) => p[0])); expect(width(flat)).toBeCloseTo(width(DRESS), 1)
  const walker = new Walker(body), g = tailor('dress', flat, mould); walker.pose(pose); walker.lean = 0; walker.update(0)
  const sim = await createJoltSim(fig, walker.matrices()), id = sim.addGarment(g, { weight: 0.15, stretch: 0.15, stiffness: 0.2, life: 0.6 })
  const legs = ['thigh_l', 'thigh_r', 'calf_l', 'calf_r'].map((n) => body.bones.findIndex((x) => x.name === n)), P = () => sim.positions(id), tris = [...g.front, ...g.back]
  const crossed = () => { const M = walker.matrices(), p = P(); let n = 0 // cloth cut by a leg's own axis
    for (const [i, next] of [[legs[0], legs[2]], [legs[1], legs[3]]]) { const A = [0, 1, 2].map((c) => M[i * 16 + 12 + c]), B = [0, 1, 2].map((c) => M[next * 16 + 12 + c]); for (let t = 0; t < tris.length; t += 3) if (hits(A, B, [0, 1, 2].map((k) => [0, 1, 2].map((c) => p[tris[t + k] * 3 + c])))) n++ }
    return n }
  let bad = 0; const run = (n: number, each: (k: number) => void) => { for (let k = 1; k <= n; k++) { each(k / n); sim.step(1 / 60, walker.matrices()); bad += crossed() } }
  run(30, () => {}); run(45, (t) => { walker.lean = t * t * (3 - 2 * t); walker.update(0) }); run(40, () => {})
  expect(P().every(Number.isFinite)).toBe(true); expect(bad).toBe(0)
  walker.play('stroll'); walker.stride = g.stride; run(110, () => { walker.blend = Math.min(1, walker.blend + 1 / 50); walker.update(1 / 60) }); expect(P().every(Number.isFinite)).toBe(true); expect(bad).toBe(0)
  const y = [...P()].filter((_, i) => i % 3 === 1); expect(Math.max(...y)).toBeGreaterThan(1.55); sim.dispose(); walker.pose()
}, 30000)
function hits(a: number[], b: number[], [p, q, r]: number[][]) {
  const sub = (u: number[], v: number[]) => u.map((x, i) => x - v[i]), cross = (u: number[], v: number[]) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], dot = (u: number[], v: number[]) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2]
  const d = sub(b, a), e = sub(q, p), f = sub(r, p), h = cross(d, f), k = dot(e, h); if (Math.abs(k) < 1e-12) return false
  const s = sub(a, p), u = dot(s, h) / k, c = cross(s, e), v = dot(d, c) / k, t = dot(f, c) / k; return u >= 0 && v >= 0 && u + v <= 1 && t >= 0 && t <= 1
}
test('the figure has an edge to show under a drawing, with the shoulders of a notebook figure', () => {
  const o = silhouette(fig), at = (x: number) => Math.max(...o.filter((p) => Math.abs(p[0] - x) < 0.008 && p[1] < 1.79).map((p) => p[1])), y = (x: number) => 1.752 - (x - 0.048) * 0.5
  expect(Math.max(...o.map((p) => p[1]))).toBeGreaterThan(2.04); expect(Math.min(...o.map((p) => p[1]))).toBeLessThan(0.03)
  for (const x of [0.07, 0.09, 0.11, 0.13, 0.15]) { expect(Math.abs(at(x) - y(x))).toBeLessThan(0.012); expect(Math.abs(at(-x) - y(x))).toBeLessThan(0.012) }
})
test.each(posed)('a dress drawn on the figure in "$name" is laid straight, and each spot of the straight sheet knows where it was', ({ pose }) => {
  const a = jointsOf({ bones: bonesIn(body, pose) }), b = jointsOf(fig), drawn = DRESS.map(shift(b, a, fitOf(DRESS, b)).go), s = straighten(drawn, a, b)
  expect(Math.max(...s.outline.map((p, i) => Math.hypot(p[0] - DRESS[i][0], p[1] - DRESS[i][1])))).toBeLessThan(0.03)
  expect(Math.max(...s.outline.map((p, i) => { const q = s.back(p); return Math.hypot(q[0] - drawn[i][0], q[1] - drawn[i][1]) }))).toBeLessThan(0.002)
})
test('a pose the other way round is a pose, and twice round is the pose it was', () => {
  for (const { pose } of posed) { const m = mirrored(pose), j = jointsOf({ bones: bonesIn(body, m) }), k = jointsOf({ bones: bonesIn(body, pose) }); expect(samePose(mirrored(m), pose)).toBe(true); expect(j.wrist_l[0]).toBeCloseTo(-k.wrist_r[0], 1) }
  expect(samePose(mirrored(POSES.find((p) => p.id === 'hands')!.pose!), POSES.find((p) => p.id === 'hands')!.pose)).toBe(true)
})
