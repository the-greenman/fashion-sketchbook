import { idbCatalogue, placesOf, type Catalogue, type Volume } from '../adapters/books-idb.ts'
import * as B from '../core/book.ts'

/** The shelf of notebooks in this browser, and which one is open. Taking another one down opens the page afresh with it: nothing of the one before stays on the table. */
export class Books {
  list = $state.raw<Volume[]>([]); /** what this one's leaving waits for: it is saved, and its cover drawn */ leave: () => Promise<string | undefined> = async () => undefined
  private constructor(private catalogue: Catalogue, list: Volume[], readonly here: string) { this.list = list }
  /** The shelf, with the notebook last opened in hand. */
  static async open(): Promise<Books> {
    const c = await idbCatalogue(); let all = await c.all(); if (!all.length) { const first = { id: '', name: 'Notebook', opened: Date.now() }; await c.put(first); all = [first] }
    return new Books(c, all, all.reduce((a, b) => (b.opened > a.opened ? b : a)).id)
  }
  get now() { return this.list.find((v) => v.id === this.here)! }
  get title() { return this.now.name }
  get places() { return placesOf(this.here) }
  async rename(name: string) { const n = name.trim(); if (n) await this.put({ ...this.now, name: n }) }
  private async put(v: Volume) { await this.catalogue.put(v); this.list = this.list.some((x) => x.id === v.id) ? this.list.map((x) => (x.id === v.id ? v : x)) : [...this.list, v] }
  /** Take a notebook down from the shelf. */
  async take(id: string) { const v = this.list.find((x) => x.id === id); if (!v || id === this.here) return; const cover = await this.leave(); await this.put({ ...this.now, ...(cover && { cover }) }); await this.put({ ...v, opened: Date.now() }); location.reload() }
  /** A new one, with nothing in it. */
  async begin() { const v = { id: B.newId(), name: `Notebook ${this.list.length + 1}`, opened: 0 }; await this.put(v); await this.take(v.id) }
  /** Put a notebook that came as a file on the shelf, and open it. The one in hand is not touched. If it cannot be read, nothing is left of it. */
  async bring(file: Blob) {
    const { bringSrs } = await import('../adapters/srs/open.ts'), id = B.newId(), name = await bringSrs(new Uint8Array(await file.arrayBuffer()), placesOf(id))
    const same = this.list.filter((v) => v.name === name || v.name.startsWith(`${name} (`)).length; await this.put({ id, name: same ? `${name} (${same + 1})` : name, opened: 0 }); await this.take(id)
  }
}
