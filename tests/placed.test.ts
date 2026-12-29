import { expect, test } from 'vitest'
import * as B from '../src/core/book.ts'
import { PLAIN } from '../src/core/cloth.ts'
import { apply, Refused, type Command } from '../src/core/command.ts'
import { Workroom } from '../src/core/cutter.ts'
import { pinned } from '../src/core/edge.ts'
import type { Pt } from '../src/core/geom.ts'
import { affine, covers, frameOf, holdsOf, moved, seenFrom, sized, turned, type Placed } from '../src/core/placed.ts'
import { garment } from '../src/core/reading.ts'
import { Session } from '../src/core/session.ts'
import { ORDERS } from './cutter-contract.ts'

const P: Placed = { id: 'p', print: 'tulip', side: 'front', at: [0.1, 1], wide: 0.2 }, near = (a: Pt, b: Pt) => { expect(a[0]).toBeCloseTo(b[0]); expect(a[1]).toBeCloseTo(b[1]) }
test('a frame lies round its middle, turns clockwise, and is as long as its row', () => {
  near(frameOf(P)[0], [0, 1.1]); near(frameOf({ ...P, turn: 90 })[0], [0.2, 1.1]); near(frameOf({ ...P, row: 3 })[2], [0.4, 0.9]); expect(covers({ ...P, row: 3 }, [0.35, 1])).toBe(true); expect(covers(P, [0.35, 1])).toBe(false); expect(covers({ ...P, turn: 45 }, [0.1, 1.13])).toBe(true)
})
test('its pins do what they say: the corner goes where it is dragged, the top points at the other, and near upright it stands straight', () => {
  for (const p of [P, { ...P, turn: 30 }, { ...P, turn: -50, row: 4 }]) { const big = { ...p, wide: 0.31 }; expect(sized(p, holdsOf(big, 0).size).wide).toBeCloseTo(0.31, 3); expect(turned(p, holdsOf({ ...p, turn: 67 }, 0.03).turn).turn).toBe(67) }
  expect(turned({ ...P, turn: 40 }, [0.103, 1.2])).toEqual(P); expect(sized(P, [0.1, 1]).wide).toBe(0.02); expect(moved(P, [5, 0]).at).toEqual([0.9, 1])
})
test('one that goes all round comes through to the back, the other way round', () => { const all: Placed[] = [P, { ...P, id: 'b', side: 'back' }, { ...P, id: 'r', side: 'round' }]; expect(seenFrom(all, 'front').map((x) => [x.p.id, x.over])).toEqual([['p', false], ['r', false]]); expect(seenFrom(all, 'back').map((x) => [x.p.id, x.over])).toEqual([['b', false], ['r', true]]) })
test('three places are taken to three others, and what lies between goes along', () => { const [a, b, c, d, e, f] = affine([[0, 0], [2, 0], [0, 2]], [[10, 10], [10, 14], [6, 10]])!; near([a * 1 + c * 1 + e, b * 1 + d * 1 + f], [8, 12]); expect(affine([[0, 0], [1, 1], [2, 2]], [[0, 0], [1, 0], [0, 1]])).toBeUndefined() })

const room = new Workroom({ waist: 1.37, crotch: 1.09, sizes: {} as never, refuses: () => undefined, cut: () => ({ lines: [] }) as never })
function open() { const a = B.addSheet(B.emptyBook<string>(), 'ink', 'lines'), g = B.addGarment(a.book, a.id, 'dress', pinned(ORDERS.dress.front, 'dress'), PLAIN, 'f', 'b'), s = new Session(g.book, room.world); s.run({ do: 'cut_pattern', garment: g.id }); return { id: g.id, s } }
const why = (b: B.Book<string>, c: Command) => { try { apply(b, c, room.world) } catch (e) { expect(e).toBeInstanceOf(Refused); return (e as Error).message } return 'done' }
test('an assistant puts a flame of its own at the hem, it is signed and kept, and the pattern has no seam more', async () => {
  const { id, s } = open(), cut = s.book.garments[0].cut; s.run({ do: 'new_print', name: 'Flame', times: 1, marks: '[{"shape":"path","d":"M20 100 C10 50 50 50 50 0 C90 50 90 70 80 100 Z","fill":"#d9372c"}]' }, 'assistant'); const print = s.book.prints![0].id
  s.run({ do: 'place_print', garment: id, print, side: 'round', x: 0, y: 0.6, wide: 0.12, row: 6 }, 'assistant'); const g = s.book.garments[0]; expect(g.placed).toMatchObject([{ print, side: 'round', at: [0, 0.6], wide: 0.12, by: 'assistant' }]); expect(g.placed![0].row, 'a ring is as many as there is room for').toBeUndefined(); expect(g.cut).toBe(cut)
  s.run({ do: 'place_print', garment: id, print: 'tulip' }); expect(s.book.garments[0].placed!.map((p) => p.by)).toEqual(['assistant', undefined]); expect(garment(s.book, id, room.world)!.placedPrints).toHaveLength(2)
  const back = (await B.opened(JSON.parse(JSON.stringify(await B.saved(s.book, async (x) => x))), async (x) => x))!; expect(back.garments[0].placed).toEqual(s.book.garments[0].placed)
  expect(why(s.book, { do: 'take_out_print', print })).toContain('take it off'); const at = g.placed![0].id; s.run({ do: 'move_print', garment: id, placed: at, turn: 20 }); expect(s.book.garments[0].placed![0]).toMatchObject({ turn: 20, wide: 0.12, by: 'assistant' }); s.run({ do: 'move_print', garment: id, placed: at, turn: 0, row: 1 }); expect(Object.keys(s.book.garments[0].placed![0])).not.toContain('turn')
  for (const p of s.book.garments[0].placed!) s.run({ do: 'take_off_print', garment: id, placed: p.id }); expect(Object.keys(s.book.garments[0])).not.toContain('placed')
})
test('a sleeve from the library hangs outside the drawn edge, and a picture can lie on it all the same', () => {
  const { id, s } = open(), c = { do: 'place_print', garment: id, print: 'tulip', x: 0.6, y: 1, wide: 0.05 }; expect(why(s.book, c)).toContain('touch the cloth'); expect(() => apply(s.book, c, { ...room.world, reach: () => [[-0.65, 0.5], [0.65, 1.5]] })).not.toThrow()
})
test('what cannot be is refused in words', () => {
  const { id, s } = open(), c = { do: 'place_print', garment: id, print: 'tulip' }; expect(why(s.book, { ...c, x: 0.85, y: 1.9, wide: 0.05 })).toContain('touch the cloth'); expect(why(s.book, { ...c, wide: 3 })).toContain('metres wide'); expect(why(s.book, { ...c, row: 2.5 })).toContain('whole numbers'); expect(why(s.book, { ...c, print: 'none' })).toContain('Nothing is drawn'); expect(why(s.book, { ...c, print: 'x' })).toContain('no print'); expect(why(s.book, { do: 'take_off_print', garment: id, placed: 'x' })).toContain('put on once')
})
