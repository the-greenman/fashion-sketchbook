import { openDB } from 'idb'

/** A notebook on the shelf. `cover` is a small picture of its first outfit, as it was last left. */
export interface Volume { id: string; name: string; cover?: string; /** when it was last opened */ opened: number }
/** Which notebooks this browser keeps, and what each is called. What is in them lies in databases of their own: see `placesOf`. */
export interface Catalogue { all(): Promise<Volume[]>; put(v: Volume): Promise<void> }

export async function idbCatalogue(name = 'fashion-sketchbook-shelf'): Promise<Catalogue> {
  const db = await openDB(name, 1, { upgrade(d) { d.createObjectStore('books', { keyPath: 'id' }) } })
  return { all: () => db.getAll('books'), async put(v) { await db.put('books', v) } }
}
/** Where a notebook lies in this browser: the store it is opened from, and its SRS repository. The first one, from before there was a shelf, has no id. */
export const placesOf = (id: string) => ({ main: `fashion-sketchbook${id && `-${id}`}`, srs: `fashion-sketchbook${id && `-${id}`}-srs` })
