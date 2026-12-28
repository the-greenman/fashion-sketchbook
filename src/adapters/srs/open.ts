import { openDB } from 'idb'
import types from './notebook.srspkg.json?raw'
import { isPicture, srsStore, type Files, type SrsStore } from './store.ts'

/** A repository's files, kept in this browser: one entry for each, under its path. */
async function idbFiles(name: string): Promise<Files> {
  const db = await openDB(name, 1, { upgrade(d) { d.createObjectStore('files') } })
  return {
    async open() {
      const paths = (await db.getAllKeys('files')) as string[], small = paths.filter((p) => !isPicture(p)), tx = db.transaction('files')
      return { files: Object.fromEntries(await Promise.all(small.map(async (p) => [p, (await tx.store.get(p)) as Uint8Array] as const))), pictures: paths.filter(isPicture) }
    },
    read: (path) => db.get('files', path),
    async write(put, drop) { const tx = db.transaction('files', 'readwrite'); for (const [p, b] of Object.entries(put)) void tx.store.put(b, p); for (const p of drop) void tx.store.delete(p); await tx.done },
  }
}

/** Start the SRS engine and open the notebook it keeps in this browser. The engine is large (about 2.4 MB sent), so this is asked for once the sketchbook is on the screen, never before. */
export async function openSrs(name = 'fashion-sketchbook-srs'): Promise<SrsStore> {
  const m = await import('../../../vendor/srs-bindings/srs_bindings.js'); await m.default(); return srsStore(m.SrsRepository, types, await idbFiles(name))
}
