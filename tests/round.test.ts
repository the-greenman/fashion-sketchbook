import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { pagePose, parseBody, snapshot } from '../src/adapters/figure-gltf.ts'
import { house } from '../src/core/pattern.ts'
import { manyRound, roundOf } from '../src/core/round.ts'
import { ORDERS } from './cutter-contract.ts'

const glb = readFileSync('public/body.glb'), body = await parseBody(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length) as ArrayBuffer); pagePose(body); const cutter = house(snapshot(body))
/** every thread with its tube, its height and its shares */
const threads = (m: ReturnType<typeof cutter.cut>) => { const r = roundOf(m)!, tri = [...m.front, ...m.back]; return { r, l: Array.from(r.tube, (tube, t) => { const v = [0, 1, 2].map((k) => tri[t * 3 + k] * 3); return { tube, s: r.at(t), high: r.high(t), x: v.map((i) => m.positions[i]), y: v.map((i) => m.positions[i + 1]), z: v.map((i) => m.positions[i + 2]), grain: [0, 1, 2].map((k) => m.pattern!.grain[(t * 3 + k) * 2 + 1]) } }) } }
const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length

test('pictures go round in whole ones', () => { expect(manyRound(1, 0.3)).toBe(3); expect(manyRound(0.1, 0.3)).toBe(1) })
test('the way round a skirt starts at the middle of the front and is as long as the cloth', () => {
  const { r, l } = threads(cutter.cut(ORDERS.skirt)), ys = l.flatMap((t) => t.y), low = Math.min(...ys), y = low + (Math.max(...ys) - low) * 0.3; expect(new Set(r.tube)).toEqual(new Set([0]))
  for (const t of l) { if (Math.abs(mean(t.x)) < 0.02 && mean(t.z) > 0.05) expect(Math.abs(mean(t.s) - Math.round(mean(t.s)))).toBeLessThan(0.06); expect(Math.max(...t.s) - Math.min(...t.s)).toBeLessThan(0.5) }
  const at = l.filter((t) => Math.min(...t.y) < y && Math.max(...t.y) > y), wide = Math.max(...at.flatMap((t) => t.x)) - Math.min(...at.flatMap((t) => t.x)); expect(r.girth(0, y)).toBeGreaterThan(wide * 2); expect(r.girth(0, y)).toBeLessThan(wide * 5)
})
test('each sleeve and each leg has a way round of its own, and above the fork the legs are one', () => {
  const top = threads(cutter.cut({ ...ORDERS.top, sleeve: { length: 0.8, width: [[0, 1.1], [1, 1.5]] } })); expect(new Set(top.r.tube)).toEqual(new Set([0, 1, 2]))
  const legs = threads(cutter.cut(ORDERS.trousers)); expect(new Set(legs.r.tube)).toEqual(new Set([0, 3, 4])); const up = legs.l.filter((t) => t.tube === 0), down = legs.l.filter((t) => t.tube > 0); expect(Math.min(...up.map((t) => mean(t.y)))).toBeGreaterThanOrEqual(Math.max(...down.map((t) => mean(t.y))) - 1e-6)
})
test('a ring on a sleeve is square to the arm: all of the cuff is at one height', () => {
  const { l } = threads(cutter.cut({ ...ORDERS.top, sleeve: { length: 0.8, width: [[0, 1.1], [1, 1.5]] } })), arm = l.filter((t) => t.tube === 1), low = Math.min(...arm.flatMap((t) => t.grain)), cuff = arm.flatMap((t) => t.high.filter((_, i) => t.grain[i] < low + 0.002)); expect(cuff.length).toBeGreaterThan(4); expect(Math.max(...cuff) - Math.min(...cuff)).toBeLessThan(0.01)
  const round = arm.flatMap((t) => t.s); expect(Math.max(...round) - Math.min(...round)).toBeGreaterThan(0.85); expect(Math.max(...round) - Math.min(...round)).toBeLessThan(1.15)
})
