import { readFileSync } from 'node:fs'
import { beforeAll, expect, test } from 'vitest'
import { pagePose, parseBody, snapshot } from '../src/adapters/figure-gltf.ts'
import * as B from '../src/core/book.ts'
import { PLAIN } from '../src/core/cloth.ts'
import { apply, type Command, type World } from '../src/core/command.ts'
import { Workroom } from '../src/core/cutter.ts'
import { pinned } from '../src/core/edge.ts'
import type { Kind } from '../src/core/kind.ts'
import { house } from '../src/core/pattern.ts'
import { garment } from '../src/core/reading.ts'
import { ORDERS } from './cutter-contract.ts'

let w: World
beforeAll(async () => { const b = readFileSync('public/body.glb'), body = await parseBody(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer); pagePose(body); w = new Workroom(house(snapshot(body))).world })
const cut = (kind: Kind) => { const a = B.addSheet(B.emptyBook<unknown>(), 'ink', 'lines'), g = B.addGarment(a.book, a.id, kind, pinned(ORDERS[kind as 'top'].front, kind), PLAIN, 'f', 'b'); return B.cutPattern(g.book, g.id, g.first) }
const run = (b: B.Book<unknown>, x: object, by?: 'assistant') => { const n = apply(b, { do: 'move_edge', garment: b.garments[0].id, piece: 'bodice.front', edge: 'side.r', ...x } as Command, w, by); return by ? B.signed(n, b) : n }
const moves = (b: B.Book<unknown>) => b.garments[0].cut!.moves, why = (f: () => unknown) => { try { f() } catch (e) { return (e as Error).message } return 'not refused' }

test('an edge is moved on both sides, or on one, and goes back to where it was', () => {
  const b = cut('top'), n = run(b, { pins: '[[0.5,0.02,0],[0,0,0]]' }); expect(moves(n)).toEqual([{ piece: 'bodice.front', edge: 'side.l', pins: [{ at: 0, by: [0, 0] }, { at: 0.5, by: [-0.02, 0] }] }, { piece: 'bodice.front', edge: 'side.r', pins: [{ at: 0, by: [0, 0] }, { at: 0.5, by: [0.02, 0] }] }])
  expect(moves(b)).toBeUndefined(); expect(run(n, { pins: '[[0,0,0],[0.5,0.02,0]]' })).toBe(n); expect(moves(run(b, { pins: '[[0,0.02,0]]', both_sides: false }))).toHaveLength(1)
  expect(moves(run(n, {}))).toBeUndefined(); expect(moves(run(n, { pins: '[[0,0,0]]', both_sides: false }))!.map((m) => m.edge)).toEqual(['side.l']); expect(run(b, {})).toBe(b)
})
test('what cannot be moved is refused, and what there is instead is said', () => {
  const b = cut('top'); expect(why(() => run(b, { edge: 'hem', pins: '[[0,0,0.01]]' }))).toContain('It has: '); expect(why(() => run(b, { piece: 'sleeve.r', pins: '[[0,0,0.01]]' }))).toContain('Its pieces are: bodice.front, bodice.back.')
  for (const [pins, says] of [['nonsense', 'not a JSON list'], ['[]', '1 to 8'], ['[[2,0,0]]', '1 to 8'], ['[[0,0.2,0]]', '0.1 m at most'], ['[[0,0.01,0],[0,0.02,0]]', 'same place']]) expect(why(() => run(b, { pins })), pins).toContain(says)
  expect(why(() => run(b, { edge: 'waist-dart-in.r', pins: '[[0,0,0],[0.5,0.1,0],[1,0,0]]' }))).toContain('across itself')
})
test('reading a garment tells its edges and what was moved, and the seam then differs from what it is sewn to', () => {
  const b = cut('top'), side = (k: B.Book<unknown>) => garment(k, k.garments[0].id, w)!.pattern!.pieces.find((p) => p.key === 'bodice.front')!.edges.find((e) => e.edge === 'side.r')!, was = side(b); expect(was).toMatchObject({ sewnTo: 'bodice.back/side.r' }); expect(was.long).toBeCloseTo(was.thatIsLong!, 2)
  const n = run(b, { pins: '[[0,0,0],[0.5,0.05,0],[1,0,0]]' }, 'assistant'), now = side(n); expect(now.long).toBeGreaterThan(now.thatIsLong! + 0.005); expect(now.thatIsLong).toBe(was.thatIsLong)
  expect(garment(n, n.garments[0].id, w)!.pattern!.movedEdges).toMatchObject([{ edge: 'side.l', by: 'assistant' }, { edge: 'side.r', by: 'assistant', pins: [[0, 0, 0], [0.5, 0.05, 0], [1, 0, 0]] }])
})
test('a moved edge is kept when the pattern is saved and when it is cut again, and says who moved it', async () => {
  const b = cut('top'), n = run(b, { pins: '[[0,0.02,0]]', both_sides: false }), both = run(n, { piece: 'bodice.back', pins: '[[0,0.01,0]]', both_sides: false }, 'assistant'); expect(both.garments[0].cut!.by).toBeUndefined(); expect(moves(both)!.map((m) => [m.piece, m.by])).toEqual([['bodice.back', 'assistant'], ['bodice.front', undefined]])
  const down = JSON.parse(JSON.stringify(await B.saved(both, async (x) => String(x)))), up = (await B.opened(down, async (x) => x))!; expect(moves(up as B.Book<unknown>)).toEqual(moves(both)); const g = both.garments[0]; expect(moves(B.cutPattern(both, g.id, g.tries[0].id))).toBe(moves(both))
  down.garments[0].cut.moves.push({ piece: 'x' }, { piece: 'a', edge: 'b', pins: [{ at: 0, by: [9, 0] }] }, null); expect(moves((await B.opened(down, async (x) => x)) as B.Book<unknown>)).toHaveLength(2)
})
test('a garment that is made another kind keeps what was moved, leaves out what it has no piece for, and says so', () => {
  const b = run(cut('top'), { pins: '[[0,0.02,0]]' }), g = b.garments[0], n = B.edit(b, g.id, { kind: 'skirt', cut: { ...cut('skirt').garments[0].cut!, moves: g.cut!.moves } }), told = garment(n, g.id, w)!.pattern!; expect(told.pieces.length).toBeGreaterThan(3); expect(told.movedEdges.every((m) => m.notMoved === 'There is no piece bodice.front.')).toBe(true); expect(moves(run(n, {}))).toBeUndefined()
})
