import { expect, test } from 'vitest'
import { beside } from '../src/adapters/beside.ts'
import * as B from '../src/core/book.ts'
import { memoryStore, type BookStore } from '../src/core/store.ts'

const down = (ink: string) => B.saved(B.addSheet(B.emptyBook<string>(), ink, 'lines').book, async (x) => x), png = (t: string) => new Blob([t])
test('the second store is not opened until it is asked for, then has everything, and follows from there', async () => {
  const main = memoryStore(), other = memoryStore(); let opened = 0; const two = beside(main, async () => (opened++, other)), a = await down('a'), b = await down('b')
  await two.putInk('a', png('a')); await two.putInk('lines', png('l')); await two.save(a); expect(opened).toBe(0); expect(await other.load()).toBeUndefined()
  expect(await two.level()).toBe(other); expect(await other.load()).toEqual(a); expect(await (await other.getInk('a'))!.text()).toBe('a')
  await two.putInk('b', png('b')); await two.save(b); await two.level(); expect(await other.load()).toEqual(b); expect(opened).toBe(1); expect(await two.load()).toEqual(b)
})
test('trouble with the second is told to who asks for it, loses nothing, and mends', async () => {
  const main = memoryStore(), other = memoryStore(); let bad = true; const sick: BookStore = { ...other, save: (b) => (bad ? Promise.reject(new Error('no room')) : other.save(b)) }, two = beside(main, async () => sick), a = await down('a')
  await two.save(a); await expect(two.level()).rejects.toThrow('no room'); await two.save(a); expect(await main.load()).toEqual(a); bad = false; await two.level(); expect(await other.load()).toEqual(a)
})
