import { openDB } from 'idb'
import { inkIds } from '../core/book.ts'
import type { MainStore } from '../core/store.ts'

/** A notebook in this browser. */
export async function idbStore(name = 'fashion-sketchbook'): Promise<MainStore & { close(): void }> {
  const db = await openDB(name, 1, { upgrade(d) { d.createObjectStore('book'); d.createObjectStore('ink') } })
  return {
    load: () => db.get('book', 'book'),
    async save(b) {
      await db.put('book', JSON.parse(JSON.stringify(b)), 'book')
      const keep = inkIds(b)
      for (const id of await db.getAllKeys('ink')) if (!keep.has(id as string)) await db.delete('ink', id)
    },
    kept: async () => (await db.getAllKeys('ink')) as string[],
    getInk: (id) => db.get('ink', id),
    async putInk(id, png) { await db.put('ink', png, id) },
    close: () => db.close(),
  }
}
