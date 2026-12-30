import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { pagePose, parseBody, snapshot } from '../src/adapters/figure-gltf.ts'
import { calledBy, finished, stretch } from '../src/core/finished.ts'
import { length } from '../src/core/geom.ts'
import { nearest } from '../src/core/moved.ts'
import { house } from '../src/core/pattern.ts'
import type { Order } from '../src/core/cutter.ts'
import { ORDERS } from './cutter-contract.ts'

const glb = readFileSync('public/body.glb'), body = await parseBody(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length) as ArrayBuffer); pagePose(body); const cutter = house(snapshot(body))
const pieces = (o: Order) => finished(cutter.cut(o).pattern!), edge = (l: ReturnType<typeof pieces>, piece: string, name: string) => l.find((p) => p.key === piece)!.edges.filter((e) => e.edge === name)

test('a stretch of a line is as long as it says, and keeps its corners', () => {
  expect(stretch([[0, 0], [1, 0], [1, 1]], 0.25, 0.75)).toEqual([[0.5, 0], [1, 0], [1, 0.5]]); expect(stretch([[0, 0], [1, 0]], 0, 1)).toEqual([[0, 0], [1, 0]])
})
test.each(Object.entries(ORDERS))('every piece of a %s says what it is sewn to, and that says the same back', (_, o) => {
  const l = pieces(o); expect(l.length).toBeGreaterThan(1)
  for (const p of l) { expect(p.edges.length).toBeGreaterThan(0)
    for (const e of p.edges) { for (const q of e.line) expect(nearest(p.outlines.map((x) => [...x, x[0]]), q).d).toBeLessThan(0.004)
      for (const t of e.to) expect(edge(l, t.piece, t.edge).some((x) => x.to.some((b) => b.piece === p.key && b.edge === e.edge)), `${p.key} ${e.edge} and ${t.piece} ${t.edge}`).toBe(true) } }
})
test('the waist of a dress is sewn to its skirt, and the waist of a skirt and a top to nothing', () => {
  expect(edge(pieces(ORDERS.dress), 'skirt.back', 'waist')[0].to.map((t) => t.piece)).toContain('bodice.back'); expect(edge(pieces(ORDERS.dress), 'bodice.front', 'waist')[0].to.every((t) => t.piece.startsWith('skirt.'))).toBe(true)
  expect(edge(pieces(ORDERS.skirt), 'skirt.back', 'waist')[0].to).toEqual([]); expect(edge(pieces(ORDERS.top), 'bodice.front', 'waist').every((e) => !e.to.length)).toBe(true)
})
test('a file is called by what is in it', () => { const a = new Uint8Array([1, 2, 3]); expect(calledBy(a)).toBe(calledBy(a.slice())); expect(calledBy(a)).not.toBe(calledBy(new Uint8Array([1, 3, 2]))); expect(calledBy(a)).toMatch(/^[0-9a-f]{24}$/) })
test('a sleeve is sewn into its armhole and has a free cuff', () => {
  const l = pieces({ ...ORDERS.top, sleeve: { length: 0.8, width: [[0, 1.1], [1, 1.5]] } }); expect(edge(l, 'sleeve.r', 'armhole-front')[0].to).toEqual([{ piece: 'bodice.front', edge: 'armhole.r' }]); expect(edge(l, 'sleeve.r', 'cuff')[0].to).toEqual([])
})
test('a seam of your own parts a piece in two that are sewn to each other, and each half of a side seam to the half beside it', () => {
  const l = pieces({ ...ORDERS.dress, seams: [{ id: 'q', side: 'front', line: [[-0.3, 1], [0.3, 1]] }] }), [a, b] = ['skirt.front/q.a', 'skirt.front/q.b']
  expect(edge(l, a, `cut.${b}`)[0].to).toEqual([{ piece: b, edge: `cut.${a}` }]); expect(edge(l, a, 'seam.side-front.r')[0].to).toEqual([{ piece: 'skirt.side-front.r/q.a', edge: 'seam.front' }])
})
test('no edge of a piece runs the long way round it', () => {
  const orders: Order[] = [...Object.values(ORDERS), { ...ORDERS.skirt, made: { waist: 'band' } }, { ...ORDERS.top, sleeve: { length: 0.8, width: [[0, 1.1], [1, 1.5]] }, made: { cuffs: 'cuff', collar: 'stand' } }]
  for (const o of orders) for (const p of pieces(o)) { const round = p.outlines.reduce((n, l) => n + length([...l, l[0]]), 0); expect(p.edges.reduce((n, e) => n + e.long, 0), `${o.kind} ${p.key}`).toBeLessThan(round * 1.02) }
})
