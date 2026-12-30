import { expect, test } from 'vitest'
import * as B from '../src/core/book.ts'
import { PLAIN } from '../src/core/cloth.ts'
import { pinned } from '../src/core/edge.ts'
import type { Pt } from '../src/core/geom.ts'
import { backTo, key, line, name, short, step, there, up, type Stop } from '../src/core/trail.ts'

const both = (h: Pt[]): Pt[] => [...h, ...h.toReversed().filter((p) => p[0]).map(([x, y]): Pt => [-x, y])]
const SKIRT = pinned(both([[0, 1.36], [0.115, 1.366], [0.165, 1.1], [0.275, 0.62], [0, 0.6]]), 'skirt')
function notebook() {
  const a = B.addSheet(B.emptyBook<string>(), 'ink', 'lines'), g = B.addGarment(a.book, a.id, 'skirt', SKIRT, PLAIN, 'f', 'b'), t = B.addTry(g.book, g.id, g.first, 'f', 'b'), book = B.cutPattern(t.book, g.id, t.id)
  const sketch: Stop = { place: 'sketch', sheet: a.id, outfit: a.outfit }, trace: Stop = { place: 'trace', garment: g.id, attempt: t.id, sheet: a.id, outfit: a.outfit }, pattern: Stop = { place: 'pattern', garment: g.id, outfit: a.outfit }
  return { book, bare: g.book, sketch, trace, first: { ...trace, attempt: g.first }, pattern, pieces: { ...pattern, place: 'pieces' } as Stop, figure: { place: 'figure', outfit: a.outfit } as Stop, garment: g.id }
}

test('a move is a step on the way, staying is not, and tracing paper only laid down is not one to come back to', () => {
  const n = notebook(), pick: Stop = { ...n.sketch, place: 'pick' }
  let way = step([], n.sketch, pick); expect(way).toEqual([]); way = step(way, pick, n.trace); expect(way).toEqual([n.sketch])
  way = step(way, n.trace, { ...n.trace, side: 'back', tool: 'pin' }); expect(way).toEqual([n.sketch]) // turned over, another tool: the same sheet
  way = step(way, n.trace, n.pattern); way = step(way, n.pattern, n.trace); way = step(way, n.trace, n.pattern); expect(way.map(key)).toEqual([key(n.sketch), key(n.trace), key(n.pattern), key(n.trace)]) // the way you really went: a sheet twice is on it twice
  expect(step(Array<Stop>(70).fill(n.sketch), n.trace, n.pattern)).toHaveLength(60); expect(key(n.pattern)).not.toBe(key(n.pieces)); expect(key(n.figure)).not.toBe(key({ place: 'figure', outfit: 'other' }))
})
test('back goes to a step as you left it and drops the steps after it, and a step whose sheet is gone is passed over', () => {
  const n = notebook(), held: Stop = { ...n.trace, side: 'back', tool: 'edge' }, way = [n.sketch, held, n.pattern]
  expect(backTo(n.book, way)).toEqual({ to: n.pattern, trail: [n.sketch, held] }); expect(backTo(n.book, way, 1)).toEqual({ to: held, trail: [n.sketch] }); expect(backTo(n.book, [])).toBeUndefined()
  expect(backTo(n.bare, way)).toEqual({ to: n.sketch, trail: [] }) // in a notebook where that try and that pattern are not
  expect(there(n.bare, n.pattern)).toBe(false); expect(there(n.bare, n.first)).toBe(true); expect(there(n.book, { place: 'figure', outfit: 'zz' })).toBe(false); expect(there(n.book, { place: 'book' })).toBe(true)
})
test('in a notebook only just opened, back leads up the line to the notebook', () => {
  const n = notebook(), line: string[] = []; let s: Stop | undefined = n.pieces
  while (s) { line.push(name(n.book, s)); expect(there(n.book, s)).toBe(true); s = up(n.book, s) }
  expect(line).toEqual(['Skirt 1, pieces', 'Skirt 1, pattern', 'Skirt 1, try 2', 'Outfit 1, sketch', 'Outfit 1', 'Notebook'])
  expect(name(n.book, n.first)).toBe('Skirt 1'); expect(up(n.book, { place: 'pattern', garment: 'gone' })).toEqual({ place: 'book' })
  const two = B.addSheet(n.book, 'i', 'l', undefined, n.figure.outfit); expect(name(two.book, { place: 'sketch', sheet: two.id })).toBe('Outfit 1, sketch 2')
})
test('where you are is one line from the notebook in, the same however you came, with nothing on it twice', () => {
  const n = notebook(), says = (s: Stop) => line(n.book, s).map((x) => short(n.book, x))
  expect(says(n.pieces)).toEqual(['Notebook', 'Outfit 1', 'Sketch', 'Skirt 1, try 2', 'Pattern', 'Pieces']); expect(says(n.figure)).toEqual(['Notebook', 'Outfit 1']); expect(says({ place: 'book' })).toEqual(['Notebook'])
  expect(says({ ...n.sketch, place: 'pick' })).toEqual(says(n.sketch)); for (const s of [n.pieces, n.trace, n.figure]) { const l = line(n.book, s); expect(l.at(-1)).toBe(s); expect(new Set(l.map(key)).size).toBe(l.length); expect(l.every((x) => there(n.book, x))).toBe(true) }
  const two = B.addSheet(n.book, 'i', 'l', undefined, n.figure.outfit); expect(short(two.book, { place: 'sketch', sheet: two.id })).toBe('Sketch 2')
})
test('while nothing is cut an outfit is its pages: they lead to the notebook, and after that to its figure', () => {
  const n = notebook(), says = (b: B.Book<string>, s: Stop) => line(b, s).map((x) => short(b, x))
  expect(B.begun(n.bare, n.figure.outfit!)).toBe(false); expect(up(n.bare, n.sketch)).toEqual({ place: 'book' }); expect(says(n.bare, n.sketch)).toEqual(['Notebook', 'Outfit 1, sketch'])
  expect(B.begun(n.book, n.figure.outfit!)).toBe(true); expect(up(n.book, n.sketch)).toEqual(n.figure)
  const other = B.addSheet(n.book, 'i', 'l'), lent = B.wear(other.book, other.outfit, n.garment, true); expect(B.begun(other.book, other.outfit)).toBe(false); expect(B.begun(lent, other.outfit)).toBe(true) // it may wear what was drawn for another
})
test('the pages lie in the order of the outfits, each with all its own', () => {
  const a = B.addSheet(B.emptyBook<string>(), 'i', 'l'), b = B.addSheet(a.book, 'i', 'l'), c = B.addSheet(b.book, 'i', 'l', undefined, a.outfit) // made last, and still a page of the first outfit
  expect(B.leaves(c.book, a.id)).toEqual({ n: 1, of: 3, after: c.id }); expect(B.leaves(c.book, c.id)).toEqual({ n: 2, of: 3, before: a.id, after: b.id }); expect(B.leaves(c.book, b.id)).toEqual({ n: 3, of: 3, before: c.id })
  const gone = B.throwAway(c.book, 'sketch', c.id); expect(B.leaves(gone, a.id)).toEqual({ n: 1, of: 2, after: b.id })
})
