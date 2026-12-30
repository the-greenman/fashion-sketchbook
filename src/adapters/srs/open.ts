import { deleteDB, openDB } from 'idb'
import { inkIds, opened, type SavedBook } from '../../core/book.ts'
import { idbStore } from '../store-idb.ts'
import types from './notebook.srspkg.json?raw'
import { isPicture, srsStore, unpack, type Files, type SrsStore } from './store.ts'

/** A repository's files, kept in this browser: one entry for each, under its path. */
async function idbFiles(name: string): Promise<Files & { close(): void }> {
  const db = await openDB(name, 1, { upgrade(d) { d.createObjectStore('files') } })
  return {
    async open() {
      const paths = (await db.getAllKeys('files')) as string[], small = paths.filter((p) => !isPicture(p)), tx = db.transaction('files')
      return { files: Object.fromEntries(await Promise.all(small.map(async (p) => [p, (await tx.store.get(p)) as Uint8Array] as const))), pictures: paths.filter(isPicture) }
    },
    read: (path) => db.get('files', path),
    async write(put, drop) { const tx = db.transaction('files', 'readwrite'); for (const [p, b] of Object.entries(put)) void tx.store.put(b, p); for (const p of drop) void tx.store.delete(p); await tx.done },
    close: () => db.close(),
  }
}

const engine = async () => { const m = await import('../../../vendor/srs-bindings/srs_bindings.js'); await m.default(); return m.SrsRepository }
/** Start the SRS engine and open a notebook it keeps in this browser. The engine is large (about 2.4 MB sent), so this is asked for once the sketchbook is on the screen, never before. */
export const openSrs = async (name: string, called?: () => string): Promise<SrsStore> => srsStore(await engine(), types, await idbFiles(name), called)

const NOT_ONE = 'This file is not a notebook. A notebook’s file ends in .srs, and is made with Save the whole notebook.'
/** Put a notebook from a `.srs` file into this browser, at places nothing lies in yet, and say what it is called. What other SRS tools left in it comes along. If it cannot be read, the places are empty again. */
export async function bringSrs(bytes: Uint8Array, at: { main: string; srs: string }): Promise<string> {
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) throw new Error(NOT_ONE) // every .srs file is a zip
  const e = await engine(), tree = unpack(e, bytes), files = await idbFiles(at.srs), main = await idbStore(at.main)
  try {
    await files.write(tree, []); const s = await srsStore(e, types, files), saved = (await s.load()) as SavedBook; await opened(saved, async (id) => id) // refuses what this sketchbook cannot open, before anything is made of it
    for (const id of inkIds(saved)) { const png = await s.getInk(id); if (png) await main.putInk(id, png) }
    await main.save(saved); return s.title
  } catch (x) { files.close(); main.close(); await Promise.all([deleteDB(at.main), deleteDB(at.srs)]); throw x }
}
