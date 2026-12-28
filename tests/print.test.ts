import { expect, test } from 'vitest'
import * as B from '../src/core/book.ts'
import { PLAIN, printOf, PRINTS } from '../src/core/cloth.ts'
import { apply, Refused, type Command, type World } from '../src/core/command.ts'
import { pinned } from '../src/core/edge.ts'
import { outline, print } from '../src/core/reading.ts'
import { Session } from '../src/core/session.ts'
import { ORDERS } from './cutter-contract.ts'

const WORLD: World = { pieces: () => [{ key: 'sleeve.l', name: 'Sleeve' }], fits: () => true, edges: () => ({ edges: [], unmoved: {} }), lays: () => undefined, blank: () => 'blank', drawnOn: () => false }
const WATER = [{ shape: 'path', d: 'M0 30 C25 10 25 10 50 30 C75 50 75 50 100 30', line: 'light', width: 4 }, { shape: 'dot', r: 3, at: [[20, 70], [70, 80]], fill: '#2b6cb0' }]
function open() { const a = B.addSheet(B.emptyBook<string>(), 'ink', 'lines'), g = B.addGarment(a.book, a.id, 'dress', pinned(ORDERS.dress.front, 'dress'), PLAIN, 'f', 'b'); return { dress: g.id, s: new Session(g.book, WORLD) } }
const why = (b: B.Book<string>, c: Command) => { try { apply(b, c, WORLD) } catch (e) { expect(e).toBeInstanceOf(Refused); return (e as Error).message } return 'done' }

test('an assistant makes a print of water, puts it on a dress and on one piece, and it is signed and kept', async () => {
  const { s, dress } = open(); s.run({ do: 'new_print', name: 'Water', times: 4, marks: JSON.stringify(WATER) }, 'assistant'); const p = s.book.prints![0]; expect(p).toMatchObject({ name: 'Water', times: 4, marks: WATER, by: 'assistant' })
  s.run({ do: 'dress', garment: dress, print: p.id }); s.run({ do: 'cut_pattern', garment: dress }); s.run({ do: 'dress_piece', garment: dress, piece: 'sleeve', print: 'dot' }); expect(printOf(s.book.garments[0].made, s.book.prints)).toBe(p)
  const back = (await B.opened(JSON.parse(JSON.stringify(await B.saved(s.book, async (x) => x))), async (x) => x))!; expect(back.prints).toEqual(s.book.prints); expect(back.garments[0].made.print).toBe(p.id)
  expect(outline(s.book).choices.ownPrints).toEqual([{ id: p.id, name: 'Water' }]); expect(print(s.book, p.id)).toMatchObject({ own: true, printedOn: ['Dress 1'], marks: WATER }); expect(print(s.book, 'tulip')).toMatchObject({ own: false, times: 2 }); expect(print(s.book, 'zz')).toBeUndefined()
})
test('what was read of any print can be given back to make one', () => {
  const { s } = open(); for (const p of PRINTS.filter((q) => q.marks.length)) { const r = print(s.book, p.id)!; s.run({ do: 'new_print', name: p.name, times: r.times, marks: JSON.stringify(r.marks) }); expect(s.book.prints!.at(-1)).toMatchObject({ times: p.times, marks: p.marks }) }
})
test('a print is changed for everything that wears it, and stays while something does', () => {
  const { s, dress } = open(); s.run({ do: 'new_print', name: 'Water', times: 4, marks: JSON.stringify(WATER) }); const id = s.book.prints![0].id; s.run({ do: 'dress', garment: dress, print: id })
  s.run({ do: 'change_print', print: id, times: 2, name: 'Sea' }); expect(s.book.prints![0]).toMatchObject({ name: 'Sea', times: 2, marks: WATER }); expect(s.run({ do: 'change_print', print: id, times: 2 })).toBe(false)
  expect(why(s.book, { do: 'take_out_print', print: id })).toBe('Sea is printed on Dress 1. Give it another print first, or take it off.'); expect(why(B.throwAway(s.book, 'garment', dress), { do: 'take_out_print', print: id })).toContain('Dress 1') // one in the basket may come back
  s.run({ do: 'dress', garment: dress, print: 'none' }); s.run({ do: 'take_out_print', print: id }, 'you', 'x'); expect(s.book).not.toHaveProperty('prints'); s.undo('x'); expect(s.book.prints).toHaveLength(1)
})
test('a print that cannot be drawn is refused in words that say what to do', () => {
  const { s, dress } = open(), no = (marks: unknown, times = 4) => why(s.book, { do: 'new_print', name: 'x', times, marks: typeof marks === 'string' ? marks : JSON.stringify(marks) }), dot = { shape: 'dot', r: 3, at: [[1, 1]], fill: 'dark' }
  expect(no('waves')).toBe('The marks are not a JSON list.'); expect(no([])).toContain('at least one mark'); expect(no([dot], 0)).toContain('from 1 to 16'); expect(no([dot], 2.5)).toContain('whole number'); expect(no([{ ...dot, shape: 'star' }])).toContain('Mark 1: its shape is dot, box or path'); expect(no([dot, { ...dot, fill: 'blue' }])).toContain('Mark 2: its fill is dark, light or #rrggbb')
  expect(no([{ ...dot, at: undefined }])).toContain('list of places'); expect(no([{ ...dot, fill: undefined }])).toContain('a fill, a line or both'); expect(no([{ ...dot, line: 'dark' }])).toContain('a line has a width'); expect(no([{ shape: 'path', d: 'M0 0 l5 5', line: 'dark', width: 1 }])).toContain('in capitals'); expect(no([{ shape: 'path', d: 'M0 0 L5000 5', line: 'dark', width: 1 }])).toContain('within'); expect(no([{ ...dot, href: 'http://x' }])).toContain('nothing called href')
  expect(no([{ ...dot, at: Array.from({ length: 300 }, () => [1, 1]) }], 16)).toContain('too much to draw'); expect(why(s.book, { do: 'dress', garment: dress, print: 'zz' })).toContain('There is no print zz. There are: none, stripe'); expect(why(s.book, { do: 'change_print', print: 'dot', times: 2 })).toContain('belongs to the library')
})
test('a print that cannot be read is left out of a notebook, and what wore it is plain', async () => {
  const { s, dress } = open(); s.run({ do: 'new_print', name: 'Water', times: 4, marks: JSON.stringify(WATER) }); s.run({ do: 'dress', garment: dress, print: s.book.prints![0].id }); const down = JSON.parse(JSON.stringify(await B.saved(s.book, async (x) => x))); down.prints[0].marks[0].shape = 'script'
  const b = (await B.opened(down, async (x) => x as string))!; expect(b).not.toHaveProperty('prints'); expect(b.garments[0].made.print).toBe('none')
})
