import { expect, test } from 'vitest'
import * as B from '../src/core/book.ts'
import { memoryStore } from '../src/core/store.ts'

const piece = (id: string): B.Piece => ({ id, name: id, kind: id === 'coat' ? 'coat' : 'dress', outlines: [[[0, 0], [1, 0], [0, 1]]], ink: { front: 'ink-' + id } })
const start = () => { const b = B.emptyBook(), page = b.pages[0].id; return { page, b: B.addPiece(B.addPiece(b, page, piece('slip'), 'cotton'), page, piece('coat'), 'wool') } }

test('a copy is its own piece, remembers its source and shares its ink', () => {
  const { b, page } = start(), c = B.clonePiece(b, page, 'coat', 'denim', 'coat2')
  expect(B.pieceOf(c, 'coat2')).toMatchObject({ from: 'coat', ink: { front: 'ink-coat' } })
  const d = B.editPiece(c, 'coat2', { ink: { front: 'new' } })
  expect(B.pieceOf(d, 'coat').ink.front).toBe('ink-coat')
})
test('cutting puts the parts where the whole was, in the same material, the skirt under the top', () => {
  const { b, page } = start(), out = (n: number): B.Piece['outlines'] => [[[n, 0], [n + 1, 0], [n, 1]]]
  const c = B.splitPiece(b, page, 'slip', [{ name: 'Top', kind: 'top', outlines: out(0) }, { name: 'Skirt', kind: 'skirt', outlines: out(2) }]), worn = B.pageOf(c, page).worn
  expect(worn.map((w) => [B.pieceOf(c, w.piece).name, w.material])).toEqual([['Skirt', 'cotton'], ['Top', 'cotton'], ['coat', 'wool']])
  expect(B.pieceOf(c, 'slip')).toBeTruthy() // the original drawing is never lost
})
test('a page turned nearly to a side is turned to that side, or to where something was drawn', () => {
  expect([B.settle(1.5), B.settle(0.05), B.settle(-3.1), B.settle(0.8), B.settle(0.8, [0.75])]).toEqual([Math.PI / 2, 0, Math.PI, 0.8, 0.75])
  expect([B.isFlat({}, 0), B.isFlat({ angle: Math.PI }, -Math.PI), B.isFlat({ angle: 1 }, 0)]).toEqual([true, true, false])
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
  expect(() => B.parseBook({ version: 3 })).toThrow(/sketchbook/)
  expect(() => B.parseBook({ ...b, pages: [{ id: page, name: '', worn: [{ piece: 'gone', material: 'cotton' }] }] })).toThrow(/gone/)
})
test('a book from the first version still opens', () => {
  const { b } = start(), old = { ...b, version: 1, pieces: b.pieces.map(({ outlines, kind, ...p }) => ({ ...p, name: 'Skirt 1', outline: outlines[0] })) }
  expect(B.parseBook(old).pieces[0]).toEqual({ id: 'slip', name: 'Skirt 1', kind: 'skirt', outlines: [[[0, 0], [1, 0], [0, 1]]], ink: { front: 'ink-slip' } })
})
test('the wardrobe shows each design once, and putting one on swaps what it replaces', () => {
  const { b, page } = start(), top: B.Piece = { ...piece('tee'), kind: 'top' }, c = B.addPage({ ...b, pieces: [...b.pieces, top] }, { id: 'p2', name: '', worn: [] }), names = (x: B.Book, p = 'p2') => B.pageOf(x, p).worn.map((w) => B.pieceOf(x, w.piece).name)
  const d = B.tryOn(B.tryOn(c, 'p2', 'slip'), 'p2', 'coat')
  expect(names(d)).toEqual(['slip', 'coat']); expect(B.wardrobe(d, 'p2').map((w) => [w.piece.id, w.on])).toEqual([['slip', true], ['coat', true], ['tee', false]])
  expect(names(B.tryOn(d, 'p2', 'tee'))).toEqual(['tee', 'coat'])             // a top replaces the dress, not the coat
  expect(names(B.tryOn(d, 'p2', 'tee', true))).toEqual(['tee', 'slip', 'coat']) // unless worn over: both stay, in the order bodies wear them
  expect(names(B.tryOn(d, 'p2', 'coat'))).toEqual(['slip'])                   // again takes it off
  expect(names(d, page)).toEqual(['slip', 'coat'])
})
test('a whole that was taken apart leaves the wardrobe to its parts', () => {
  const { b, page } = start(), c = B.splitPiece(b, page, 'slip', [{ name: 'A', kind: 'top', outlines: [[[5, 0], [6, 0], [5, 1]]] }, { name: 'B', kind: 'skirt', outlines: [[[8, 0], [9, 0], [8, 1]]] }])
  expect(B.wardrobe(c, page).map((w) => w.piece.name)).toEqual(['coat', 'B', 'A'])
})
