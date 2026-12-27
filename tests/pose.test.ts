import { silhouette } from '../src/core/photo.ts'
import { readFileSync } from 'node:fs'
import { beforeAll, expect, test } from 'vitest'
import { bonesIn, pagePose, parseBody, snapshot, type Body } from '../src/adapters/figure-gltf.ts'
import { createJoltSim } from '../src/adapters/sim-jolt.ts'
import { Walker } from '../src/adapters/walker.ts'
import { Posing } from '../src/app/posing.ts'
import * as B from '../src/core/book.ts'
import type { Figure } from '../src/core/figure.ts'
import type { Pt } from '../src/core/geom.ts'
import { Mould } from '../src/core/mould.ts'
import { tailor } from '../src/core/pattern.ts'
import { bend, POSES, poseOf, shift, type Pose } from '../src/core/pose.ts'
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
test('after saving, a page set back to the pose it was drawn in shows the first drawing again', () => {
  const posing = new Posing(body, fig, { get: () => undefined, add: () => 'x' }), pose = posed[0].pose, drawn = { outlines: [DRESS], ink: { front: 'first' } }
  const b = B.parseBook(JSON.parse(JSON.stringify({ version: 4, pieces: [{ id: 'd', name: 'Dress 1', kind: 'dress', outlines: [[[0, 0], [1, 0], [0, 1]]], edges: [{ at: [0, 0], as: 'open' }], ink: { front: 'bent' }, pose, drawn }], pages: [{ id: 'p', name: '', worn: [{ piece: 'd', cloth: 'cotton', colour: '#ffffff', print: 'none', sketch: 0 }] }] }))) , p = B.pieceOf(posing.settle(b, 'p'), 'd')
  expect(p).toEqual({ id: 'd', name: 'Dress 1', kind: 'dress', ...drawn }); expect(p.pose).toBeUndefined()
})
test('a drawing made on another figure follows once its joints are shown, each arm on its own', () => {
  const added: string[] = [], posing = new Posing(body, fig, { get: () => undefined, add: () => (added.push('x'), 'x') }), S = jointsOf(fig), pose = posed[0].pose, T = jointsOf({ bones: bonesIn(body, pose) })
  const dots = { ...S, elbow_l: [0.17, 1.4] as Pt, wrist_l: [0.2, 1.15] as Pt }, sleeve: Pt[] = [[-0.12, 1.68], [0.13, 1.7], [0.17, 1.55], [0.19, 1.38], [0.26, 1.1], [0.14, 1.1], [0.12, 1.3], [0.12, 0.6], [-0.12, 0.6]]
  expect(fitOf(sleeve, S).arm_l).toBe(false); expect(fitOf(sleeve, dots)).toMatchObject({ arm_l: true, arm_r: false })
  const wide = { ...dots, elbow_l: [0.25, 1.4] as Pt }; expect(fitOf(sleeve, wide).arm_l).toBe(false); expect(fitOf(sleeve, wide, true).arm_l).toBe(true); expect(fitOf(sleeve, dots, false).arm_l).toBe(false); expect(fitOf(DRESS, S)).toMatchObject({ arm_l: false, arm_r: false })
  const { go } = shift(dots, T, fitOf(sleeve, dots), false), [x, y] = go(dots.elbow_l); expect(Math.hypot(x - T.elbow_l[0], y - T.elbow_l[1])).toBeLessThan(0.01); expect(posing.shown({ outlines: [sleeve], drawn: { outlines: [sleeve], ink: { front: '' }, joints: dots } } as unknown as B.Piece)).toBe(dots)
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
