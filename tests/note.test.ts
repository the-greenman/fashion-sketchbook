import { expect, test } from 'vitest'
import * as B from '../src/core/book.ts'
import { PLAIN } from '../src/core/cloth.ts'
import { apply, Refused, type Command, type Who, type World } from '../src/core/command.ts'
import { told } from '../src/core/focus.ts'
import { pinned } from '../src/core/edge.ts'
import { answersTo, notesOn, readNotes } from '../src/core/note.ts'
import { garment, outline } from '../src/core/reading.ts'
import { Session } from '../src/core/session.ts'
import { ORDERS } from './cutter-contract.ts'

const WORLD: World = { pieces: () => [{ key: 'sleeve.l', name: 'Sleeve' }, { key: 'sleeve.r', name: 'Sleeve' }], fits: () => true, edges: () => ({ edges: [], unmoved: {} }), lays: () => undefined, blank: () => 'blank', drawnOn: () => false }
function open() { const a = B.addSheet(B.emptyBook<string>(), 'ink', 'lines'), g = B.addGarment(a.book, a.id, 'dress', pinned(ORDERS.dress.front, 'dress'), PLAIN, 'f', 'b'); return { book: g.book, sheet: a.id, outfit: a.outfit, dress: g.id, s: new Session(g.book, WORLD) } }
const why = (b: B.Book<string>, c: Command, by?: Who) => { try { apply(b, c, WORLD, by) } catch (e) { expect(e).toBeInstanceOf(Refused); return (e as Error).message } return 'done' }

test('a note is laid on an outfit, a sketch, a garment, a piece or a pin, and on nothing that is not there', () => {
  const o = open(), { s } = o, w = (x: object) => s.run({ do: 'write_note', text: 'x', ...x }), pin = pinsAt(s.book, o.dress)
  s.run({ do: 'cut_pattern', garment: o.dress }); expect([w({ on: 'outfit', id: o.outfit }), w({ on: 'sketch', id: o.sheet }), w({ on: 'garment', id: o.dress, piece: 'sleeve.l' }), w({ on: 'garment', id: o.dress, pin, half: 'left' })]).toEqual([true, true, true, true])
  expect(notesOn(s.book, 'garment', o.dress).map((n) => n.about)).toEqual([{ what: 'garment', id: o.dress, piece: 'sleeve' }, { what: 'garment', id: o.dress, pin: { half: 'left', id: pin, side: 'front' } }]) // a piece and its twin share a note
  const b = s.book, no = (x: object) => why(b, { do: 'write_note', text: 'x', ...x }); expect(no({ on: 'outfit', id: 'zz' })).toContain('There is no outfit zz'); expect(no({ on: 'garment', id: o.dress, piece: 'collar' })).toContain('has no piece collar'); expect(no({ on: 'garment', id: o.dress, pin: 'zz', half: 'left' })).toContain('no pin zz'); expect(no({ on: 'garment', id: o.dress, pin })).toContain('which half'); expect(no({ on: 'sketch', id: o.sheet, pin })).toContain('Only a garment'); expect(no({ on: 'outfit', id: o.outfit, text: '  ' })).toContain('at least one word')
})
const pinsAt = (b: B.Book<string>, g: string) => garment(b, g, WORLD)!.tracings[0].pins.front.find((p) => p.half === 'left')!.pin
test('an answer stays under its note, goes with it, and nobody writes the words of another again', () => {
  const o = open(), { s } = o; s.run({ do: 'write_note', on: 'garment', id: o.dress, text: 'Too long?', kind: 'question' }, 'you', 'here'); const q = s.book.notes![0].id
  s.run({ do: 'answer_note', note: q, text: 'A little.' }, 'assistant'); const a = s.book.notes![1]; expect(a).toMatchObject({ to: q, by: 'assistant', about: { what: 'garment', id: o.dress } }); expect(s.book.notes![0].by).toBeUndefined()
  s.run({ do: 'answer_note', note: a.id, text: 'Then up by a hand.' }); expect(answersTo(s.book, q).map((n) => n.text)).toEqual(['A little.', 'Then up by a hand.']) // an answer to an answer is under the same note
  expect(why(s.book, { do: 'change_note', note: q, text: 'y' }, 'assistant')).toContain('The person wrote that'); expect(why(s.book, { do: 'change_note', note: a.id, text: 'y' })).toContain('The assistant wrote that'); expect(why(s.book, { do: 'take_out_note', note: q }, 'assistant')).toContain('The person wrote that'); expect(why(s.book, { do: 'call_note', note: q, kind: 'aim' }, 'assistant')).toContain('The person wrote that')
  expect(s.run({ do: 'change_note', note: a.id, text: 'Yes, a little.' }, 'assistant')).toBe(true); expect(s.run({ do: 'call_note', note: q, kind: 'plain' })).toBe(true); expect(s.book.notes![0]).not.toHaveProperty('kind'); expect(s.run({ do: 'call_note', note: q, kind: 'plain' })).toBe(false)
  const n = s.book.notes; s.run({ do: 'take_out_note', note: q }, 'you', 'here'); expect(s.book).not.toHaveProperty('notes'); s.undo('here'); expect(s.book.notes).toEqual(n)
})
test('undo of a note leaves what was written elsewhere since, and the notes in the order they were written', () => {
  const o = open(), { s } = o, w = (text: string, at: string) => s.run({ do: 'write_note', on: 'outfit', id: o.outfit, text }, 'you', at); w('one', 'a'); w('two', 'b'); w('three', 'c'); s.undo('b'); expect(s.book.notes!.map((n) => n.text)).toEqual(['one', 'three'])
  s.run({ do: 'take_out_note', note: s.book.notes![0].id }, 'you', 'a'); w('four', 'c'); s.undo('a'); expect(s.book.notes!.map((n) => n.text)).toEqual(['one', 'three', 'four'])
})
test('a note on a pin goes along into the next try and the pattern, and a note on a thing thrown away waits for it', async () => {
  const o = open(), { s } = o, pin = pinsAt(s.book, o.dress); s.run({ do: 'write_note', on: 'garment', id: o.dress, pin, half: 'left', text: 'Up a little' }); s.run({ do: 'new_try', garment: o.dress }); s.run({ do: 'cut_pattern', garment: o.dress })
  const g = garment(s.book, o.dress, WORLD)!; expect(g.pattern!.pins.front.some((p) => p.pin === pin && p.half === 'left')).toBe(true); expect(g.notes).toMatchObject([{ pin, half: 'left', text: 'Up a little', by: 'the person' }])
  s.run({ do: 'throw_away', what: 'garment', id: o.dress }); const round = async (b: B.Book<string>) => (await B.opened(JSON.parse(JSON.stringify(await B.saved(b, async (x) => x))), async (x) => x))!; expect((await round(s.book)).notes).toEqual(s.book.notes)
  const { basket: _, ...gone } = s.book; expect(await round(gone)).not.toHaveProperty('notes') // nothing is kept about what is nowhere
})
test('what someone is after is read first, wherever an assistant looks', () => {
  const o = open(), { s } = o, w = (x: object) => s.run({ do: 'write_note', ...x }); w({ on: 'garment', id: o.dress, text: 'Silk?' }); w({ on: 'garment', id: o.dress, text: 'Like the sea', kind: 'aim' }); w({ on: 'outfit', id: o.outfit, text: 'For the beach' })
  expect(garment(s.book, o.dress, WORLD)!.notes.map((n) => n.text)).toEqual(['Like the sea', 'Silk?']); expect(garment(s.book, o.dress, WORLD)!.notesOnOutfit.map((n) => n.text)).toEqual(['For the beach']); expect(outline(s.book).outfits[0].notes.map((n) => n.text)).toEqual(['For the beach'])
  expect(told(s.book, { at: { place: 'trace', garment: o.dress, attempt: s.book.garments[0].tries[0].id } }, WORLD)).toMatchObject({ notes: [{ text: 'Like the sea' }, { text: 'Silk?' }] })
})
test('notes that cannot be read are left out', () => {
  const good = { id: 'a', about: { what: 'outfit', id: 'o' }, text: 'x', when: 1 }; expect(readNotes([good, null, { ...good, text: '' }, { ...good, about: { what: 'cloud', id: 'o' } }, { ...good, when: 'then' }])).toEqual([good]); expect(readNotes('no')).toEqual([]); expect(readNotes([{ ...good, kind: 'shout', by: 'king', about: { ...good.about, pin: { id: 'p', half: 'up' } } }])).toEqual([good])
})
