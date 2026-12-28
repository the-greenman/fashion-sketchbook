import { expect, test } from 'vitest'
import * as B from '../src/core/book.ts'
import { PLAIN } from '../src/core/cloth.ts'
import { COMMANDS, type World } from '../src/core/command.ts'
import { pinned } from '../src/core/edge.ts'
import { handsOn, readHands, topicOf } from '../src/core/hands.ts'
import { Session } from '../src/core/session.ts'
import { ORDERS } from './cutter-contract.ts'

const WORLD: World = { pieces: () => [], fits: () => true, edges: () => ({ edges: [], unmoved: {} }), lays: () => undefined, blank: () => 'blank', drawnOn: () => false }
function open() { let now = 0; const a = B.addSheet(B.emptyBook<string>(), 'ink', 'lines'), g = B.addGarment(a.book, a.id, 'skirt', pinned(ORDERS.skirt.front, 'skirt'), PLAIN, 'f', 'b'); return { s: new Session(g.book, WORLD, () => {}, 200, () => (now += 1000)), id: g.id, sheet: a.id } }
const said = (s: Session<string>, id: string) => handsOn(s.book, id).map((h) => `${h.by ?? 'you'} ${h.topic} ${h.when} ${h.times}`)

test('each hand on a garment is told once for each thing it did, with the last time and how often', () => {
  const { s, id } = open(); s.run({ do: 'dress', garment: id, colour: '#111111' }); s.run({ do: 'dress', garment: id, colour: '#222222' }, 'assistant'); s.run({ do: 'rename', garment: id, name: 'Sea' }); s.run({ do: 'dress', garment: id, colour: '#333333' }, 'assistant')
  expect(said(s, id)).toEqual(['assistant cloth 4000 2', 'you name 3000 1', 'you cloth 1000 1'])
})
test('what is new is not a change, a note is not one, and what is taken back is gone', () => {
  const { s, id, sheet } = open(); s.run({ do: 'write_note', on: 'garment', id, text: 'Hello' }); s.run({ do: 'new_sketch' }); expect(s.book.hands).toBeUndefined()
  s.run({ do: 'dress', garment: id, colour: '#111111' }, 'assistant', 'here'); expect(said(s, id)).toHaveLength(1); s.undo('here'); expect(said(s, id)).toEqual([]); expect(said(s, sheet)).toEqual([])
})
test('taking back one change leaves what was told of the others', () => {
  const { s, id } = open(); s.run({ do: 'dress', garment: id, colour: '#111111' }, 'assistant', 'here'); s.run({ do: 'rename', garment: id, name: 'Sea' }, 'you', 'there'); s.undo('here'); expect(s.book.garments[0].made.colour).toBe(PLAIN.colour); expect(said(s, id)).toEqual(['you name 2000 1'])
})
test('every command that changes a garment, a sketch or an outfit has a topic', () => {
  expect(Object.keys(COMMANDS).filter((k) => !topicOf({ do: k }))).toEqual(['throw_away', 'take_out', 'write_note', 'answer_note', 'change_note', 'call_note', 'take_out_note', 'new_print', 'change_print', 'take_out_print', 'new_outfit'].sort((a, b) => Object.keys(COMMANDS).indexOf(a) - Object.keys(COMMANDS).indexOf(b))); expect(topicOf('taken back')).toBeUndefined()
})
test('only hands that can be read are kept', () => { const h = { on: 'a', what: 'garment', topic: 'cloth', when: 1, times: 2 }; expect(readHands([h, { ...h, topic: 'soul' }, { ...h, times: 0 }, null, { ...h, by: 'someone' }])).toEqual([h, h]); expect(readHands('no')).toEqual([]) })
