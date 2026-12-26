import type { Book } from './book.ts'

/** Where a sketchbook is kept. IndexedDB today; a Worker with R2 can implement the same four calls. */
export interface BookStore {
  load(): Promise<Book | undefined>
  save(book: Book): Promise<void>
  getInk(id: string): Promise<Blob | undefined>
  putInk(id: string, png: Blob): Promise<void>
}

export function memoryStore(): BookStore {
  let doc: string | undefined
  const inks = new Map<string, Blob>()
  return {
    async load() { return doc ? JSON.parse(doc) : undefined },
    async save(b) { doc = JSON.stringify(b) },
    async getInk(id) { return inks.get(id) },
    async putInk(id, png) { inks.set(id, png) },
  }
}
