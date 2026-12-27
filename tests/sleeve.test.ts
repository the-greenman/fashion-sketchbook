import { readFileSync } from 'node:fs'
import { beforeAll, expect, test } from 'vitest'
import { pagePose, parseBody, snapshot } from '../src/adapters/figure-gltf.ts'
import { frontOf, pinned } from '../src/core/edge.ts'
import type { Pt } from '../src/core/geom.ts'
import { Mould } from '../src/core/mould.ts'
import { tailor } from '../src/core/pattern.ts'
import { armOf, sleevesOf } from '../src/core/sleeve.ts'

;(globalThis as { self?: unknown }).self ??= globalThis
const both = (h: Pt[]): Pt[] => [...h, ...h.toReversed().filter(([x]) => x > 0).map(([x, y]): Pt => [-x, y])]
const NECK: Pt[] = [[0, 1.548], [0.04, 1.635], [0.08, 1.706], [0.165, 1.69]], SHORT: Pt[] = [[0.211, 1.6], [0.262, 1.5], [0.17, 1.461], [0.1575, 1.4855], [0.145, 1.51]], LONG: Pt[] = [[0.293, 1.423], [0.337, 1.175], [0.259, 1.159], [0.201, 1.385], [0.145, 1.51]], BELL: Pt[] = [[0.3, 1.43], [0.4, 1.2], [0.23, 1.13], [0.2, 1.385], [0.145, 1.51]]
const BODY: Pt[] = [[0.125, 1.4], [0.136, 1.145], [0, 1.134]], drawn = (sleeve: Pt[]) => both([...NECK, ...sleeve, ...BODY])
let mould: Mould
beforeAll(async () => { const b = readFileSync('public/body.glb'), body = await parseBody(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer); pagePose(body); mould = new Mould(snapshot(body)) })

test('an arm is measured from the shoulder: elbow, wrist, fingertips, and thinner at the wrist than above the elbow', () => {
  const a = armOf(mould.fig, 1); expect(a.at[1]).toBeGreaterThan(0.2); expect(a.at[2]).toBeGreaterThan(a.at[1] + 0.15); expect(a.at[3]).toBeGreaterThan(a.at[2]); expect(a.radius(a.at[2] - 0.02)).toBeLessThan(a.radius(a.at[1] - 0.1))
})
test('cloth drawn down an arm is read as a sleeve, as long and as wide as drawn, and taken off the body', () => {
  const short = sleevesOf(drawn(SHORT), mould), long = sleevesOf(drawn(LONG), mould), bell = sleevesOf(drawn(BELL), mould)
  for (const r of [short, long, bell]) { expect(r.sleeves.map((s) => s.arm.s).sort()).toEqual([-1, 1]); expect(Math.max(...r.body.map((p) => Math.abs(p[0])))).toBeLessThan(0.26) }
  expect(long.sleeves[0].end).toBeGreaterThan(short.sleeves[0].end + 0.2); const d = long.sleeves[0].end - 0.03; expect(bell.sleeves[0].half(d)).toBeGreaterThan(long.sleeves[0].half(d) + 0.02)
})
test('a garment without sleeves has none, unless somebody says so, and then only if cloth is near the arm', () => {
  const top = both([[0, 1.504], [0.048, 1.548], [0.08, 1.69], [0.12, 1.679], [0.12, 1.548], [0.136, 1.45], [0.104, 1.37], [0.144, 1.16], [0, 1.14]])
  expect(sleevesOf(top, mould).sleeves).toEqual([]); expect(sleevesOf(top, mould, true).sleeves).toEqual([])
})
test('a sleeved drawing that has been traced and pinned is still cut with its sleeves, and without them when somebody says so', () => {
  for (const sl of [SHORT, LONG, BELL]) { const e = frontOf(pinned(drawn(sl), 'top')); expect(tailor('top', e, mould).sleeves).toBe(true); expect(tailor('top', e, mould, { sleeves: false }).sleeves).toBe(false) }
})
