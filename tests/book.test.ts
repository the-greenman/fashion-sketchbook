import { expect, test } from 'vitest'
import * as B from '../src/core/book.ts'
import { PLAIN } from '../src/core/cloth.ts'
import { memoryStore } from '../src/core/store.ts'

const WOOL = { ...PLAIN, cloth: 'wool' }, DENIM = { ...PLAIN, cloth: 'denim' }
const piece = (id: string): B.Piece => ({ id, name: id, kind: id === 'coat' ? 'coat' : 'dress', outlines: [[[0, 0], [1, 0], [0, 1]]], ink: { front: 'ink-' + id } })
const start = () => { const b = B.emptyBook(), page = b.pages[0].id; return { page, b: B.addPiece(B.addPiece(b, page, piece('slip')), page, piece('coat'), WOOL) } }

test('a copy is its own piece, remembers its source and shares its ink', () => {
  const { b, page } = start(), c = B.clonePiece(b, page, 'coat', DENIM, 'coat2')
  expect(B.pieceOf(c, 'coat2')).toMatchObject({ from: 'coat', ink: { front: 'ink-coat' } })
  const d = B.editPiece(c, 'coat2', { ink: { front: 'new' } })
  expect(B.pieceOf(d, 'coat').ink.front).toBe('ink-coat')
})
test('cutting puts the parts where the whole was, in the same cloth, the skirt under the top', () => {
  const { b, page } = start(), out = (n: number): B.Piece['outlines'] => [[[n, 0], [n + 1, 0], [n, 1]]]
  const c = B.splitPiece(b, page, 'slip', [{ name: 'Top', kind: 'top', outlines: out(0) }, { name: 'Skirt', kind: 'skirt', outlines: out(2) }]), worn = B.pageOf(c, page).worn
  expect(worn.map((w) => [B.pieceOf(c, w.piece).name, w.cloth])).toEqual([['Skirt', 'cotton'], ['Top', 'cotton'], ['coat', 'wool']])
  expect(B.pieceOf(c, 'slip')).toBeTruthy() // the original drawing is never lost
})
test('a page turned nearly to a side is turned to that side, or to where something was drawn', () => {
  expect([B.settle(1.5), B.settle(0.05), B.settle(-3.1), B.settle(0.8), B.settle(0.8, [0.75])]).toEqual([Math.PI / 2, 0, Math.PI, 0.8, 0.75])
  expect([B.isFlat({}, 0), B.isFlat({ angle: Math.PI }, -Math.PI), B.isFlat({ angle: 1 }, 0)]).toEqual([true, true, false])
})
test('an open line stays on its side, and is there when the page is turned back', () => {
  const { b, page } = start(), at = (x: B.Book) => { const { loose, angle, aside } = B.pageOf(x, page); return [loose, angle, aside?.length] }
  const side = B.turnPage(B.editPage(b, page, { loose: 'line' }), page, 1), back = B.turnPage(B.editPage(side, page, { loose: 'other' }), page, 0)
  expect([at(side), at(back), at(B.turnPage(back, page, 1))]).toEqual([[undefined, 1, 1], ['line', undefined, 1], ['other', 1, 1]])
  expect([...B.inkIds(back)]).toEqual(expect.arrayContaining(['line', 'other']))
})
test('a cut can be taken back later, even one inside another, and through a copy', () => {
  const { b, page } = start(), o = (n: number) => [[[n, 0], [n + 1, 0], [n, 1]] as [number, number][]], cut = (x: B.Book, id: string, n: number) => B.splitPiece(x, page, id, [{ name: 'a' + n, kind: 'dress', outlines: o(n) }, { name: 'b' + n, kind: 'dress', outlines: o(n + 5) }])
  const id = (x: B.Book, name: string) => x.pieces.find((p) => p.name === name)!.id, once = cut(b, 'slip', 1), twice = cut(once, id(once, 'a1'), 20), worn = (x: B.Book) => B.pageOf(x, page).worn.map((w) => B.pieceOf(x, w.piece).name)
  expect([worn(twice), B.cutFrom(twice, id(twice, 'a20'))?.name, B.cutFrom(twice, 'slip')]).toEqual([['a20', 'b20', 'b1', 'coat'], 'a1', undefined])
  expect(worn(B.putBack(twice, page, id(twice, 'a20')))).toEqual(['a1', 'b1', 'coat'])
  expect(worn(B.putBack(twice, page, id(twice, 'b1')))).toEqual(['slip', 'coat'])
  expect(B.cutFrom(B.clonePiece(once, page, id(once, 'b1'), PLAIN, 'copy'), 'copy')?.name).toBe('slip')
})
test('changing the cloth touches neither the piece, nor its ink, nor its colour or print', () => {
  const { b, page } = start(), c = B.dress(b, page, 'coat', { cloth: 'satin' })
  expect(c.pieces).toBe(b.pieces)
  expect(B.pageOf(c, page).worn[1]).toEqual({ ...PLAIN, piece: 'coat', cloth: 'satin' })
  expect(B.pageOf(B.dress(c, page, 'coat', { print: 'dot' }), page).worn[1]).toEqual({ ...PLAIN, piece: 'coat', cloth: 'satin', print: 'dot' })
})
test('layers swap and stop at the ends', () => {
  const { b, page } = start(), order = (x: B.Book) => B.pageOf(x, page).worn.map((w) => w.piece)
  expect(order(B.relayer(b, page, 'coat', -1))).toEqual(['coat', 'slip'])
  expect(order(B.relayer(b, page, 'coat', 1))).toEqual(['slip', 'coat'])
})
test('a book survives the store, and a broken one is refused', async () => {
  const { b, page } = start(), s = memoryStore(); await s.save(b)
  expect(B.parseBook(await s.load())).toEqual(b)
  expect(() => B.parseBook({ version: 4 })).toThrow(/sketchbook/)
  expect(() => B.parseBook({ ...b, pages: [{ id: page, name: '', worn: [{ ...PLAIN, piece: 'gone' }] }] })).toThrow(/gone/)
  expect(() => B.parseBook({ ...b, pages: [{ id: page, name: '', worn: [{ ...PLAIN, piece: 'slip', print: 'paisley' }] }] })).toThrow(/paisley/)
})
test('a book from the first version still opens', () => {
  const { b } = start(), old = { ...b, version: 1, materials: [], pages: [{ id: 'p', name: '', worn: [] }], pieces: b.pieces.map(({ outlines, kind, ...p }) => ({ ...p, name: 'Skirt 1', outline: outlines[0] })) }
  expect(B.parseBook(old).pieces[0]).toEqual({ id: 'slip', name: 'Skirt 1', kind: 'skirt', outlines: [[[0, 0], [0.8, 0], [0, 1]]], ink: { front: 'ink-slip' } })
})
test('a book that kept cloth, colour and print in one material looks the same', () => {
  const { b } = start(), old = { ...b, version: 2, materials: [{ id: 'wool', name: 'Wool', color: '#e9c79b', weave: 'check' }, { id: 'denim', name: 'Denim', color: '#7f9cc9', weave: 'stripe' }],
    pages: [{ id: 'p', name: '', worn: [{ piece: 'slip', material: 'wool' }, { piece: 'coat', material: 'denim', finish: 'plain', tint: '#d8352f' }, { piece: 'coat', material: 'denim', finish: 'smooth' }] }] }
  expect(B.parseBook(old).pages[0].worn).toEqual([{ piece: 'slip', cloth: 'wool', colour: '#e9c79b', print: 'check', sketch: 1, chosen: true }, { piece: 'coat', cloth: 'denim', colour: '#d8352f', print: 'none', sketch: 0, chosen: true }, { piece: 'coat', cloth: 'denim', colour: 'drawing', print: 'none', sketch: 0, chosen: true }])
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

test('a part that was cut off can be thrown away, and the garment can still be put back together', () => {
  const { b, page } = start(), cut = B.splitPiece(b, page, 'slip', [{ name: 'A', kind: 'dress', outlines: [[[5, 0], [6, 0], [5, 1]]] }, { name: 'B', kind: 'dress', outlines: [[[8, 0], [9, 0], [8, 1]]] }])
  const id = (x: B.Book, n: string) => x.pieces.find((p) => p.name === n)!.id, one = B.throwAway(cut, page, id(cut, 'B')), has = (x: B.Book) => B.wardrobe(x, page).map((w) => w.piece.name)
  expect(one.pieces.some((p) => p.name === 'B')).toBe(false); expect(has(one)).not.toContain('B'); expect(B.pageOf(B.putBack(one, page, id(one, 'A')), page).worn.map((w) => w.piece)).toContain('slip')
  const both = B.throwAway(one, page, id(one, 'A')); expect(both.pieces).toHaveLength(b.pieces.length); expect(B.wardrobe(both, page).some((w) => w.piece.id === 'slip')).toBe(true)
  const lent = B.throwAway(B.clonePiece(cut, page, id(cut, 'B'), undefined, 'copy'), page, id(cut, 'B')); expect(lent.pieces.some((p) => p.id === 'copy')).toBe(true)
  const off = B.throwAway(b, page, 'slip'); expect(off.pieces).toHaveLength(b.pieces.length); expect(B.pageOf(off, page).worn.some((w) => w.piece === 'slip')).toBe(false)
})
