import type { Book } from './book.ts'
import { apply, type Command, type Who, type World } from './command.ts'

export interface Entry { revision: number; by: Who; what: Command | string }
/**
 * The notebook while it is open, with no screen: the book, how often it has changed, and who changed it.
 * The screen and an assistant both work on one of these. Neither the count nor the list is saved.
 */
export class Session<I> {
  revision = 0; log: Entry[] = []
  /** `changed` is told of every new book, with the one before it. */
  constructor(public book: Book<I>, readonly world: World, private changed: (now: Book<I>, was: Book<I>) => void = () => {}) {}
  /** A change made some other way than by a command: a pen stroke, a pin dragged, a step taken back. */
  put(book: Book<I>, by: Who = 'you', what: Command | string = 'by hand') { const was = this.book; this.book = book; this.log = [...this.log.slice(-199), { revision: ++this.revision, by, what }]; this.changed(book, was) }
  /** Do a command, or throw `Refused` with the reason. False if the notebook was already so. */
  run(c: Command, by: Who = 'you') { const now = apply(this.book, c, this.world); if (now === this.book) return false; this.put(now, by, c); return true }
  /** What has changed after a revision, or the last twenty changes. */
  since(revision?: number) { return revision === undefined ? this.log.slice(-20) : this.log.filter((e) => e.revision > revision) }
}
