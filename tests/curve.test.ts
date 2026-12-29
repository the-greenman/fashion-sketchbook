import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { pagePose, parseBody, snapshot } from '../src/adapters/figure-gltf.ts'
import { cornersOf, curved, curvedPart } from '../src/core/curve.ts'
import type { Order } from '../src/core/cutter.ts'
import { finished } from '../src/core/finished.ts'
import { length, type Pt } from '../src/core/geom.ts'
import { nearest } from '../src/core/moved.ts'
import { house } from '../src/core/pattern.ts'
import { ORDERS } from './cutter-contract.ts'

const glb = readFileSync('public/body.glb'), body = await parseBody(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length) as ArrayBuffer); pagePose(body); const cutter = house(snapshot(body)), pieces = (o: Order) => finished(cutter.cut(o).pattern!)
const ring = Array.from({ length: 16 }, (_, i): Pt => [0.1 * Math.cos((i * Math.PI) / 8), 0.1 * Math.sin((i * Math.PI) / 8)]), square: Pt[] = [[0, 0], [0.05, 0], [0.1, 0], [0.1, 0.1], [0, 0.1]]

test('a ring of a few points comes out round, and goes through every one of them', () => { const { line, at } = curved(ring); expect(at.map((i) => line[i])).toEqual(ring); for (const p of line) expect(Math.abs(Math.hypot(...p) - 0.1)).toBeLessThan(1e-4) })
test('corners stay sharp and straight lines straight', () => { expect(cornersOf(square)).toEqual([true, false, true, true, true]); expect(length([...curved(square).line, square[0]])).toBeCloseTo(0.4, 9); expect(cornersOf(ring, ring.map((_, i) => i === 3))[3]).toBe(true) })
test('a stretch is found again on the smooth line, either way round and over the end of the line', () => { const c = curved(ring), s = [ring[14], ring[15], ring[0], ring[1]], a = curvedPart(ring, c, s), b = curvedPart(ring, c, s.toReversed()); expect(length(a)).toBeCloseTo((0.1 * Math.PI * 3) / 8, 3); expect(a[0]).toEqual(ring[14]); expect(b.toReversed()).toEqual(a) })
test('a top is as long at the back as it was drawn: only its neck is higher there', () => {
  const back = pieces(ORDERS.top).find((p) => p.key === 'bodice.back')!, low = Math.min(...back.outlines.flat().map((q) => q[1])), mid = Math.min(...back.outlines[0].filter((q) => Math.abs(q[0]) < 0.02).map((q) => q[1])); expect(mid - low).toBeLessThan(0.02)
})
test('a hem does not jump where it comes to a seam', () => {
  for (const p of pieces(ORDERS.dress).filter((p) => p.key.startsWith('skirt.'))) { const l = p.outlines[0], sewn = p.edges.map((e) => e.line), free = l.map((q) => nearest(sewn, q).d > 1e-3), from = free.findIndex((f, i) => f && !free.at(i - 1)), run: Pt[] = []; for (let i = from; free[i % l.length]; i++) run.push(l[i % l.length]); expect(length(run), p.key).toBeGreaterThan(0.1)
    const way = run.slice(1).map((q, i) => Math.atan2(q[1] - run[i][1], q[0] - run[i][0])), turns = way.slice(1).map((a, i) => Math.abs(Math.atan2(Math.sin(a - way[i]), Math.cos(a - way[i])))); expect((Math.max(...turns) * 180) / Math.PI, p.key).toBeLessThan(6) }
})
test('a side seam runs down to the hem, also where the hem is cut in teeth, and is as long on both pieces', () => {
  for (const edging of [undefined, { name: 'Teeth', wide: 0.06, deep: 0.03, line: [[0, 0], [50, 100], [100, 0]] as Pt[] }]) { const l = pieces({ ...ORDERS.skirt, edging }), at = (piece: string, edge: string) => l.find((p) => p.key === piece)!.edges.find((e) => e.edge === edge)!
    for (const p of l) { const sewn = p.edges.map((e) => e.line), o = p.outlines[0], free = o.filter((q) => nearest(sewn, q).d > 1e-3), side = sewn.flat().filter((q) => Math.abs(q[1]) > 0.1), low = side.reduce((a, b) => (b[1] < a[1] ? b : a)); expect(nearest([free], low).d, p.key).toBeLessThan(0.008) }
    expect(Math.abs(at('skirt.front', 'seam.side-front.r').long - at('skirt.side-front.r', 'seam.front').long)).toBeLessThan(0.015) /* the wider piece is drafted a hundredth longer, and eased in */ }
})
