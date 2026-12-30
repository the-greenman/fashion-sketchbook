import { readFileSync } from 'node:fs'
import { beforeAll, expect, test } from 'vitest'
import { pagePose, parseBody, snapshot } from '../src/adapters/figure-gltf.ts'
import type { Figure } from '../src/core/figure.ts'
import type { Pt } from '../src/core/geom.ts'
import { guessKind } from '../src/core/kind.ts'
import { forked, Legs } from '../src/core/leg.ts'
import { LEG_GAP, LEG_PADDING } from '../src/core/sim.ts'

const both = (h: Pt[]): Pt[] => [...h, ...h.toReversed().filter(([x]) => x > 0).map(([x, y]): Pt => [-x, y])]
const wobble = (o: Pt[]) => o.flatMap(([x, y], i): Pt[] => { const [u, v] = o[(i + 1) % o.length]; return Array.from({ length: 8 }, (_, k): Pt => [x + ((u - x) * k) / 8 + Math.sin(i * 7 + k * 2) * 0.006, y + ((v - y) * k) / 8 + Math.cos(i * 5 + k * 3) * 0.006]) })
const SHORTS = both([[0, 1.34], [0.11, 1.34], [0.155, 1.14], [0.17, 0.85], [0.03, 0.85], [0, 1.07]])
const STRAIGHT = both([[0, 1.36], [0.1, 1.36], [0.155, 1.14], [0.165, 0.6], [0.16, 0.1], [0.05, 0.1], [0.06, 0.6], [0.012, 1.05], [0, 1.07]])
const WIDE = both([[0, 1.36], [0.1, 1.36], [0.16, 1.14], [0.23, 0.6], [0.28, 0.1], [0.02, 0.1], [0.02, 0.6], [0.01, 1.0], [0, 1.06]])
const SKIRT = both([[0, 1.32], [0.104, 1.32], [0.32, 0.62], [0, 0.55]]), DRESS = both([[0, 1.56], [0.128, 1.58], [0.136, 1.45], [0.104, 1.37], [0.144, 1.1], [0.16, 0.7], [0, 0.68]])
let fig: Figure, skin: Legs, solid: Legs
beforeAll(async () => { const b = readFileSync('public/body.glb'), body = await parseBody(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer); pagePose(body); fig = snapshot(body); skin = new Legs(fig); solid = new Legs(fig, true) })

test('the body from the waist down: one leg below where the legs part, half the trunk above', () => {
  const hip = fig.bones.find((b) => b.name === 'thigh_l')!.a[1]
  expect(skin.crotch).toBeGreaterThan(hip - 0.15); expect(skin.crotch).toBeLessThan(hip)
  const thigh = skin.ring(skin.crotch - 0.1), knee = skin.ring(0.6), seat = skin.ring(skin.crotch + 0.06)
  expect(thigh.cf).toBe(0); expect(thigh.cb).toBe(0); expect(thigh.inner).toBeGreaterThan(0.005) // there is air between the thighs
  expect(knee.girth).toBeLessThan(thigh.girth); expect(knee.girth).toBeGreaterThan(0.25)
  // above the fork the middle of the body closes the ring, and the seams down the middle of front and back land on it
  expect(seat.inner).toBeCloseTo(0, 3); expect(seat.cf).toBeGreaterThan(0.12); expect(seat.cb).toBeGreaterThan(0.12); expect(seat.cf + seat.cb).toBeLessThan(seat.girth)
  for (const r of [thigh, knee, seat]) for (const p of r.p) expect(p[0]).toBeGreaterThanOrEqual(0)
})

test('the body as the solver has it: thicker legs that stop short of the middle', () => {
  for (const y of [0.3, 0.6, 0.9, skin.crotch - 0.03]) { const a = skin.ring(y), b = solid.ring(y)
    expect(b.girth / a.girth, `at ${y}`).toBeGreaterThan(y < 0.9 ? 1.2 : 1.05); expect(b.girth / a.girth, `at ${y}`).toBeLessThan(LEG_PADDING * 1.2) // more than the padding where the leg is hollow: the solver's shapes are convex
    expect(b.outer).toBeGreaterThan(a.outer); expect(b.inner).toBeGreaterThanOrEqual(y < 0.95 ? Math.min(LEG_GAP, a.inner) - 1e-6 : 0) } // right under the fork the skin itself comes to the middle
  // the top of a leg hardly swings: it is not thickened, or trousers would have to be cut for a seat nobody has
  for (const y of [1.12, 1.16, 1.2]) { const a = skin.ring(y), b = solid.ring(y); expect((b.cf + b.cb) / (a.cf + a.cb), `the seat at ${y}`).toBeLessThan(1.06) }
  // and the cloth can fall in under the seat: no block reaches straight from there to the knee
  const back = (l: Legs, y: number) => -Math.min(...l.ring(y).p.map((p) => p[1])); expect(back(solid, 0.98) - back(skin, 0.98)).toBeLessThan(0.015)
  // cloth is cut to go round this one: at no height is it thinner than the skin
  for (let y = 0.1; y < 1.36; y += 0.05) expect(solid.ring(y).girth, `at ${y.toFixed(2)}`).toBeGreaterThan(skin.ring(y).girth - 0.004)
})

test.each([['shorts', SHORTS, 0.85, 1.34], ['straight trousers', STRAIGHT, 0.1, 1.36], ['wide trousers', WIDE, 0.1, 1.36]] as const)('%s are read: a waist, a fork, and two legs that stop where they were drawn', (_, line, hem, waist) => {
  for (const o of [line, wobble(line)]) { const d = forked(o, skin)!
    expect(d).toBeDefined(); expect(guessKind(o, fig)).toBe('trousers')
    expect(Math.abs(d.waist - waist)).toBeLessThan(0.015); expect(d.fork).toBeLessThan(skin.crotch); expect(d.fork).toBeGreaterThan(skin.crotch - 0.06)
    expect(d.legs.map((l) => l.s)).toEqual([1, -1]); for (const l of d.legs) expect(Math.abs(l.end - hem)).toBeLessThan(0.015) }
})

test('how wide a leg was drawn is read as air beside the leg', () => {
  const s = forked(STRAIGHT, skin)!.legs[0], w = forked(WIDE, skin)!.legs[0]
  for (const y of [0.3, 0.5, 0.7]) { const r = skin.ring(y)
    expect(w.out(y)).toBeGreaterThan(s.out(y) + 0.03); expect(w.inn(y)).toBeGreaterThan(s.inn(y) + 0.01)
    // the drawn sides, to within a centimetre and a half
    expect(Math.abs(r.outer + w.out(y) - (0.23 + ((0.6 - y) / 0.5) * 0.05))).toBeLessThan(0.015); expect(Math.abs(r.inner - w.inn(y) - 0.02)).toBeLessThan(0.015) }
  expect(w.out(0.2)).toBeGreaterThan(w.out(0.8)) // flared
})

test('no gap between the legs, no trousers', () => {
  expect(forked(SKIRT, skin)).toBeUndefined(); expect(forked(DRESS, skin)).toBeUndefined(); expect(forked(wobble(SKIRT), skin)).toBeUndefined()
  // a notch in a hem is not a pair of legs
  expect(forked(both([[0, 1.32], [0.104, 1.32], [0.32, 0.62], [0.05, 0.6], [0, 0.63]]), skin)).toBeUndefined()
})
