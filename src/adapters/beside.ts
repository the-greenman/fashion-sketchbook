import { inkIds, type SavedBook } from '../core/book.ts'
import type { BookStore, MainStore } from '../core/store.ts'

/**
 * Two stores for one notebook. The first is the one that counts: it is read, and a save is done when it is done.
 * The second follows behind, one save at a time and always to the newest, and whatever goes wrong there never holds up or loses anything.
 */
export function beside<S extends BookStore>(main: MainStore, open: () => Promise<S>) {
  let second: S | undefined, opening: Promise<S> | undefined, next: SavedBook | undefined, going: Promise<void> | undefined, trouble: Error | undefined
  const ready = async () => (second ??= await (opening ??= (async () => { const s = await open(); await s.load(); return s })()))
  const follow = () => (going ??= (async () => {
    try { const s = await ready(); while (next) { const b = next; next = undefined; for (const id of inkIds(b)) if (!(await s.getInk(id))) { const png = await main.getInk(id); if (png) await s.putInk(id, png) } await s.save(b) } trouble = undefined }
    catch (e) { trouble = e instanceof Error ? e : new Error(String(e)); second = opening = undefined } // begun afresh from what is on the disk at the next save
    finally { going = undefined }
  })())
  return {
    load: () => main.load(), kept: () => main.kept(), getInk: (id: string) => main.getInk(id), putInk: (id: string, png: Blob) => main.putInk(id, png),
    async save(b: SavedBook) { await main.save(b); next = b; if (second || opening) void follow() },
    /** Bring the second level with the first, and hand it over. */
    async level(): Promise<S> { next ??= (await main.load()) as SavedBook | undefined; await follow(); if (next) await follow(); if (trouble) throw trouble; return ready() },
  }
}
