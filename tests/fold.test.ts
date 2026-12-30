import { expect, test } from 'vitest'
import { empty, fold, unfold } from '../src/core/fold.ts'
import * as B from '../src/core/book.ts'
import { memoryStore } from '../src/core/store.ts'

const back = (px: Uint32Array) => expect(unfold(fold(px), px.length)).toEqual(px)
test('what is folded up comes back exactly', () => {
  back(new Uint32Array(0)); back(new Uint32Array([1])); back(new Uint32Array([1, 1])); back(new Uint32Array([1, 2, 2, 2, 3])); back(new Uint32Array([0xffffffff, 0xffffffff, 0xffffffff, 0x80000001, 0]))
  let s = 7; const r = () => (s = (s * 16807) % 2147483647); back(Uint32Array.from({ length: 5000 }, () => (r() % 4 ? 0 : (r() * 2) >>> 0))); back(Uint32Array.from({ length: 5000 }, r))
})
test('a page with a few lines is folded up hundreds of times smaller, and an empty one is known', () => {
  const page = new Uint32Array(1024 * 1536); expect(empty(fold(page))).toBe(true); for (let y = 200; y < 900; y++) for (let x = 0; x < 9; x++) page[y * 1024 + 300 + x] = x && x < 8 ? 0xff5e3024 : 0x405e3024
  const f = fold(page); expect(empty(f)).toBe(false); expect(f.length * 200).toBeLessThan(page.length); expect(unfold(f, page.length)).toEqual(page)
})
test('every drawing of a notebook is named, and the store that counts says which it has', async () => {
  const { book } = B.addSheet(B.emptyBook<string>(), 'ink', 'lines'); expect(B.inksOf(book)).toEqual(['ink', 'lines'])
  const s = memoryStore(); for (const id of ['ink', 'lines', 'old']) await s.putInk(id, new Blob([id])); await s.save(await B.saved(book, async (x) => x)); expect((await s.kept()).sort()).toEqual(['ink', 'lines'])
})
