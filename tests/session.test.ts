import { expect, test } from 'vitest'
import * as B from '../src/core/book.ts'
import { PLAIN } from '../src/core/cloth.ts'
import { Refused, type World } from '../src/core/command.ts'
import { pinned } from '../src/core/edge.ts'
import type { Pt } from '../src/core/geom.ts'
import { Session } from '../src/core/session.ts'

const both = (h: Pt[]): Pt[] => [...h, ...h.toReversed().filter((p) => p[0]).map(([x, y]): Pt => [-x, y])]
const SKIRT = pinned(both([[0, 1.36], [0.115, 1.366], [0.165, 1.1], [0.275, 0.62], [0, 0.6]]), 'skirt'), WORLD: World = { pieces: () => [], fits: () => true, edges: () => ({ edges: [], unmoved: {} }), lays: () => undefined, blank: () => "blank", drawnOn: (ink) => ink === "drawn" }
function open() { const a = B.addSheet(B.emptyBook<string>(), 'ink', 'lines'), g = B.addGarment(a.book, a.id, 'skirt', SKIRT, PLAIN, 'f', 'b'), told: number[] = [], s = new Session(g.book, WORLD, () => told.push(s.revision)); return { s, told, sheet: a.id, skirt: g.id } }

test('every change is counted and listed with who made it, and a command that changes nothing is not one', () => {
  const { s, told, skirt } = open()
  expect(s.run({ do: 'cut_pattern', garment: skirt }, 'assistant')).toBe(true); expect(s.run({ do: 'dress', garment: skirt, colour: '#ff0000' })).toBe(true); expect(s.run({ do: 'dress', garment: skirt, colour: '#ff0000' })).toBe(false)
  expect(() => s.run({ do: 'dress', garment: 'zz', colour: '#ff0000' })).toThrow(Refused); s.put(B.inkSheet(s.book, s.book.sheets[0].id, 'more'))
  expect(s.revision).toBe(3); expect(told).toEqual([1, 2, 3]); expect(s.log.map((e) => [e.revision, e.by, typeof e.what === 'string' ? e.what : e.what.do])).toEqual([[1, 'assistant', 'cut_pattern'], [2, 'you', 'dress'], [3, 'you', 'by hand']]); expect(s.since(1).map((e) => e.revision)).toEqual([2, 3])
})
test('a change is taken back at the place it was made, whatever has changed elsewhere since', () => {
  const { s, sheet, skirt } = open(), made = () => s.book.garments[0].made.colour
  s.run({ do: 'cut_pattern', garment: skirt }, 'you', 'trace'); s.run({ do: 'dress', garment: skirt, colour: '#ff0000' }, 'you', 'pattern'); s.put(B.inkSheet(s.book, sheet, 'a line'), 'you', 'by hand', 'sketch'); s.run({ do: 'dress', garment: skirt, colour: '#00ff00' }, 'assistant', 'pattern'); s.run({ do: 'rename', garment: skirt, name: 'Wrap' }) // no place: not one to take back
  expect([s.undoable('pattern'), s.undoable('sketch'), s.undoable('trace'), s.undoable('nowhere')]).toEqual([2, 1, 1, 0]); expect(s.undo('nowhere')).toBe(false)
  expect(s.undo('pattern')).toBe(true); expect(made()).toBe('#ff0000'); expect(s.book.sheets[0].ink).toBe('a line'); expect(s.book.garments[0].name).toBe('Wrap'); expect(s.log.at(-1)).toMatchObject({ by: 'you', what: 'taken back' })
  expect(s.undo('sketch')).toBe(true); expect(s.book.sheets[0].ink).toBe('ink'); expect(made()).toBe('#ff0000'); expect(s.undo('sketch')).toBe(false)
  expect(s.undo('pattern')).toBe(true); expect(made()).toBe(PLAIN.colour); expect(s.book.garments[0].cut).toBeDefined(); expect(s.undo('trace')).toBe(true); expect(s.book.garments[0].cut).toBeUndefined(); expect(B.worn(s.book, s.book.outfits[0].id)).toEqual([]); expect(s.book.garments[0].name).toBe('Wrap')
})

test('a session keeps only as many steps to take back as it is told to', () => {
  const s = new Session(B.emptyBook<string>(), WORLD, () => {}, 3); for (let i = 0; i < 5; i++) s.put(B.addSheet(s.book, 'i' + i, 'l').book, 'you', 'by hand', 'here')
  expect(s.undoable('here')).toBe(3)
})

test('what an assistant makes is signed, and what it only changes, takes out or swaps is not', () => {
  const { s, skirt } = open(), g = () => s.book.garments.find((x) => x.id === skirt)!
  s.run({ do: 'cut_pattern', garment: skirt }); s.run({ do: 'dress', garment: skirt, colour: '#ff0000' }, 'assistant'); expect([g().by, g().cut!.by]).toEqual([undefined, undefined])
  s.run({ do: 'new_outfit', name: 'Its idea' }, 'assistant'); expect(s.book.outfits.map((o) => o.by)).toEqual([undefined, 'assistant']); s.run({ do: 'name_outfit', outfit: s.book.outfits[1].id, name: 'Mine now' }); expect(s.book.outfits[1].by).toBe('assistant')
  s.run({ do: 'cut_pattern', garment: skirt }, 'assistant'); expect([g().cut!.by, g().was!.by]).toEqual(['assistant', undefined]); s.run({ do: 'pattern_before', garment: skirt }, 'assistant'); expect([g().cut!.by, g().was!.by]).toEqual([undefined, 'assistant'])
  s.run({ do: 'throw_away', what: 'garment', id: skirt }); s.run({ do: 'take_out', id: skirt }, 'assistant'); expect(g().by).toBeUndefined()
})

test('I4: what was taken back can be done again at its place, whatever has changed elsewhere, until something new is done there', () => {
  const { s, sheet, skirt } = open(), made = () => s.book.garments[0].made.colour, dye = (colour: string) => s.run({ do: 'dress', garment: skirt, colour }, 'you', 'pattern'); s.run({ do: 'cut_pattern', garment: skirt }); dye('#ff0000'); dye('#00ff00'); const tally = () => (s.book.hands ?? []).filter((h) => h.on === skirt).map((h) => `${h.topic} ${h.times}`).sort(), hands = tally()
  expect(s.redo('pattern')).toBe(false); s.undo('pattern'); s.undo('pattern'); expect([made(), s.redoable('pattern'), s.undoable('pattern')]).toEqual([PLAIN.colour, 2, 0]); s.put(B.inkSheet(s.book, sheet, 'a line'), 'you', 'by hand', 'sketch')
  expect(s.redo('pattern')).toBe(true); expect(made()).toBe('#ff0000'); expect(s.redo('pattern')).toBe(true); expect([made(), s.book.sheets[0].ink]).toEqual(['#00ff00', 'a line']); expect(tally()).toEqual(hands)
  s.undo('pattern'); expect(made()).toBe('#ff0000'); dye('#0000ff'); expect([s.redoable('pattern'), s.redo('pattern'), made()]).toEqual([0, false, '#0000ff'])
})
test('steps taken back count among those kept', () => { const s = new Session(B.emptyBook<string>(), WORLD, () => {}, 3); for (let i = 0; i < 5; i++) s.put(B.addSheet(s.book, 'i' + i, 'l').book, 'you', 'by hand', 'here'); for (let i = 0; i < 5; i++) s.undo('here'); expect([s.undoable('here'), s.redoable('here')]).toEqual([0, 3]); while (s.redo('here')); expect(s.book.sheets).toHaveLength(5) })
