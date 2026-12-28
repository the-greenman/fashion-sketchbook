import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { pagePose, parseBody, snapshot } from '../src/adapters/figure-gltf.ts'
import { mcp } from '../src/adapters/mcp.ts'
import * as B from '../src/core/book.ts'
import { PLAIN } from '../src/core/cloth.ts'
import { Workroom } from '../src/core/cutter.ts'
import { deskOf } from '../src/core/desk.ts'
import type { Focus } from '../src/core/focus.ts'
import { pinned } from '../src/core/edge.ts'
import { house } from '../src/core/pattern.ts'
import { Session } from '../src/core/session.ts'
import { ORDERS } from './cutter-contract.ts'

const glb = readFileSync('public/body.glb'), body = await parseBody(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length) as ArrayBuffer); pagePose(body); const fig = snapshot(body)
function open() {
  const a = B.addSheet(B.emptyBook<unknown>(), 'ink', 'lines'), d = B.addGarment(a.book, a.id, 'dress', pinned(ORDERS.dress.front, 'dress'), PLAIN, 'f', 'b'), seen: number[] = []
  const session = new Session(d.book, new Workroom(house(fig)).world, () => seen.push(session.revision)), at: { now: Focus } = { now: { at: { place: 'book' } } }, desk = deskOf(session, { focus: () => at.now, tryOn: () => { throw new Error('No solver here.') } }); let n = 0
  const door = mcp(desk), call = (name: string, args: object = {}) => { const r = JSON.parse(door.handle(JSON.stringify({ jsonrpc: '2.0', id: ++n, method: 'tools/call', params: { name, arguments: args } }))!).result; let t = r.content[0].text; try { t = JSON.parse(t) } catch { /* words */ } return { t, failed: !!r.isError } }
  return { at, session, desk, call, dress: d.id, seen }
}

test('with no screen at all, an assistant reads a notebook, cuts a pattern with the real engine, and dresses its pieces', () => {
  const { session, call, dress, seen } = open(), first = session.book
  expect(call('read_notebook').t).toMatchObject({ revision: 0, garments: [{ id: dress, kind: 'dress', pattern: false }] }); expect(call('wear', { garment: dress, on: true })).toEqual({ t: 'Dress 1 has no pattern. Cut one first.', failed: true })
  expect(call('cut_pattern', { garment: dress }).t).toEqual({ done: true, revision: 1 })
  const g = call('read_garment', { garment: dress }).t, keys: string[] = g.pattern.pieces.map((p: { key: string }) => p.key); expect(keys).toEqual(expect.arrayContaining(['bodice.front', 'bodice.back', 'skirt.front', 'skirt.side-front.l', 'skirt.side-front.r']))
  expect(call('dress_piece', { garment: dress, piece: 'skirt.side-front', colour: '#24305e' }).t).toEqual({ done: true, revision: 2 }); expect(call('dress_piece', { garment: dress, piece: 'skirt.side-front', colour: '#24305e' }).t).toEqual({ done: false, revision: 2, note: 'It was already so.' })
  expect(call('dress_piece', { garment: dress, piece: 'collar', colour: '#000000' })).toMatchObject({ failed: true }); expect(call('read_garment', { garment: 'zz' })).toEqual({ t: 'There is no garment zz. read_notebook lists them.', failed: true })
  const hem = g.pattern.pins.front.filter((p: { half: string }) => p.half === 'right').sort((a: { y: number }, b: { y: number }) => a.y - b.y)[0]
  expect(call('move_pin', { garment: dress, on: 'pattern', side: 'front', half: 'right', pin: hem.pin, x: hem.x, y: hem.y - 0.15 }).t).toEqual({ done: true, revision: 3 })
  expect(call('read_garment', { garment: dress }).t.pattern.pieces.find((p: { key: string }) => p.key === 'skirt.side-front.l').made.colour).toBe('#24305e') // the piece keeps its key, and so its dye, when the hem moves
  expect(call('changes', { since: 1 }).t.changes.map((c: { by: string; what: { do: string } }) => [c.by, c.what.do])).toEqual([['assistant', 'dress_piece'], ['assistant', 'move_pin']])
  expect(seen).toEqual([1, 2, 3]); expect(first.garments[0].cut).toBeUndefined() // every change is told, and the first book is as it was
})
test('what a person does by hand is in the same list, and a step taken back is a change like any other', () => {
  const { session, call, dress } = open(), was = session.book
  session.run({ do: 'rename', garment: dress, name: 'Sundress' }); session.put(was, 'you', 'taken back'); expect(session.book).toBe(was)
  expect(call('changes').t).toEqual({ revision: 2, changes: [{ revision: 1, by: 'you', what: { do: 'rename', garment: dress, name: 'Sundress' } }, { revision: 2, by: 'you', what: 'taken back' }] })
  for (let i = 0; i < 230; i++) session.put(was); expect(session.log).toHaveLength(200); expect(session.since(230)).toHaveLength(2); expect(session.since()).toHaveLength(20)
})
test('an assistant is told what is in front of the person, in the names its commands take', () => {
  const { at, session, call, dress } = open(), g = () => session.book.garments[0], t = g().tries[0].id, look = () => call('looking_at').t
  expect(look()).toEqual({ revision: 0, sheet: 'Notebook', place: 'book', chosen: null })
  const p = call('read_garment', { garment: dress }).t.tracings[0].pins.front[3]; at.now = { at: { place: 'trace', garment: dress, attempt: t, side: 'front', tool: 'pin' }, pin: { half: p.half, id: p.pin } }
  const seen = look(); expect(seen).toMatchObject({ sheet: 'Dress 1', garment: dress, on: 'tracing', try: t, chosen: { pin: p.pin, half: p.half, side: 'front', x: p.x, y: p.y } })
  // what it was told is enough to act on
  const { garment, on, chosen: c } = seen; expect(call('move_pin', { garment, on, try: seen.try, side: c.side, half: c.half, pin: c.pin, x: c.x + 0.01, y: c.y }).failed).toBe(false); expect(look().chosen.x).toBeCloseTo(c.x + 0.01, 2)
  at.now = { ...at.now, pin: { half: 'right', id: 'gone' } }; expect(look().chosen).toBeNull()
  call('cut_pattern', { garment: dress }); at.now = { at: { place: 'pieces', garment: dress, side: 'front' }, piece: 'skirt.front' }; expect(look()).toMatchObject({ sheet: 'Dress 1, pieces', chosen: { piece: 'skirt.front' } })
  at.now = { ...at.now, piece: 'skirt.side-front' }; expect(look().chosen).toMatchObject({ piece: 'skirt.side-front', names: [expect.any(String), expect.any(String)] }); expect(call('dress_piece', { garment: dress, piece: look().chosen.piece, colour: '#24305e' }).t.done).toBe(true); expect(look().chosen.made.colour).toBe('#24305e')
  at.now = { at: { place: 'trace', garment: 'zz', attempt: 'zz' } }; expect(look().chosen).toBeNull(); expect(look().sheet).toMatch(/still in the notebook/)
  // with no screen there is no such thing to ask, and it is not spoken of
  const bare = deskOf(session); expect(bare.tools().map((x) => x.name)).not.toContain('looking_at'); expect(bare.says).not.toContain('looking_at'); expect(() => bare.call('looking_at', {})).toThrow()
})
test('the tools an assistant is shown are the ones written down', async () => {
  const { desk } = open(), eyes = { tool: { name: 'look', description: 'A small picture.', inputSchema: {} }, look: () => ({ text: 'seen' }) }
  expect(deskOf(open().session, { eyes }).tools().map((t) => t.name)).toContain('look'); expect(deskOf(open().session, { eyes }).call('look', {})).toEqual({ text: 'seen' })
  await expect(JSON.stringify({ says: desk.says, tools: desk.tools() }, null, 2) + '\n').toMatchFileSnapshot('../docs/assistant-tools.json') // run vitest with -u to write it again, on purpose
})
