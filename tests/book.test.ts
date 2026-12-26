import { expect, test } from 'vitest'
import * as B from '../src/core/book.ts'
import { memoryStore } from '../src/core/store.ts'

const piece = (id: string): B.Piece => ({ id, name: id, outline: [[0, 0], [1, 0], [0, 1]], ink: { front: 'ink-' + id } })
const start = () => { const b = B.emptyBook(), page = b.pages[0].id; return { page, b: B.addPiece(B.addPiece(b, page, piece('slip'), 'cotton'), page, piece('coat'), 'wool') } }

test('a copy is its own piece, remembers its source and shares its ink', () => {
  const { b, page } = start(), c = B.clonePiece(b, page, 'coat', 'denim', 'coat2')
  expect(B.pieceOf(c, 'coat2')).toMatchObject({ from: 'coat', ink: { front: 'ink-coat' } })
  const d = B.editPiece(c, 'coat2', { ink: { front: 'new' } })
  expect(B.pieceOf(d, 'coat').ink.front).toBe('ink-coat')
})
test('cutting puts the parts where the whole was, in the same material', () => {
  const { b, page } = start(), out = (n: number): B.Piece['outline'] => [[n, 0], [n + 1, 0], [n, 1]]
  const c = B.splitPiece(b, page, 'slip', [{ name: 'Top', outline: out(0) }, { name: 'Skirt', outline: out(2) }]), worn = B.pageOf(c, page).worn
  expect(worn.map((w) => [B.pieceOf(c, w.piece).name, w.material])).toEqual([['Top', 'cotton'], ['Skirt', 'cotton'], ['coat', 'wool']])
  expect(B.pieceOf(c, 'slip')).toBeTruthy() // the original drawing is never lost
})
test('changing cloth touches neither the piece nor its ink', () => {
  const { b, page } = start(), c = B.dress(b, page, 'coat', { material: 'satin', finish: 'smooth' })
  expect(c.pieces).toBe(b.pieces)
  expect(B.pageOf(c, page).worn[1]).toEqual({ piece: 'coat', material: 'satin', finish: 'smooth' })
})
test('layers swap and stop at the ends', () => {
  const { b, page } = start(), order = (x: B.Book) => B.pageOf(x, page).worn.map((w) => w.piece)
  expect(order(B.relayer(b, page, 'coat', -1))).toEqual(['coat', 'slip'])
  expect(order(B.relayer(b, page, 'coat', 1))).toEqual(['slip', 'coat'])
})
test('a book survives the store, and a broken one is refused', async () => {
  const { b, page } = start(), s = memoryStore(); await s.save(b)
  expect(B.parseBook(await s.load())).toEqual(b)
  expect(() => B.parseBook({ version: 2 })).toThrow(/sketchbook/)
  expect(() => B.parseBook({ ...b, pages: [{ id: page, name: '', worn: [{ piece: 'gone', material: 'cotton' }] }] })).toThrow(/gone/)
})
