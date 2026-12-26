import { openDB } from 'idb'
import { inkIds, parseBook } from '../core/book.ts'
import type { BookStore } from '../core/store.ts'

/** A sketchbook in this browser. */
export async function idbStore(name = 'fashion-sketchbook'): Promise<BookStore> {
  const db = await openDB(name, 1, { upgrade(d) { d.createObjectStore('book'); d.createObjectStore('ink') } })
  return {
    async load() { const b = await db.get('book', 'book'); return b && parseBook(b) },
    async save(b) {
      await db.put('book', JSON.parse(JSON.stringify(b)), 'book')
      const keep = inkIds(b)
      for (const id of await db.getAllKeys('ink')) if (!keep.has(id as string)) await db.delete('ink', id)
    },
    getInk: (id) => db.get('ink', id),
    async putInk(id, png) { await db.put('ink', png, id) },
  }
}
