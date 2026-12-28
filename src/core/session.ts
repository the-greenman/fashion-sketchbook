import { signed, takeBack, type Book } from './book.ts'
import { told, topicOf } from './hands.ts'
import { apply, type Command, type Who, type World } from './command.ts'

export interface Entry { revision: number; by: Who; what: Command | string }
/**
 * The notebook while it is open, with no screen: the book, how often it has changed, and who changed it.
 * The screen and an assistant both work on one of these. Neither the count nor the list is saved.
 * A change made `at` a place can be taken back there, however much has changed elsewhere since.
 */
export class Session<I> {
  revision = 0; log: Entry[] = []; private steps: { at: string; was: Book<I>; now: Book<I> }[] = []
  /** `changed` is told of every new book, with the one before it. */
  constructor(public book: Book<I>, readonly world: World, private changed: (now: Book<I>, was: Book<I>) => void = () => {}, /** how many changes can be taken back. Each keeps the book as it was, drawings and all, so where drawings are large this is small */ private keep = 200, /** what time it is */ private clock: () => number = Date.now) {}
  /** A change made some other way than by a command: a pen stroke, a pin dragged, a step taken back. */
  put(book: Book<I>, by: Who = 'you', what: Command | string = 'by hand', at?: string) { const was = this.book; if (by === 'assistant') book = signed(book, was); book = told(book, was, topicOf(what), by, this.clock()); this.book = book; this.log = [...this.log.slice(-199), { revision: ++this.revision, by, what }]; if (at !== undefined) this.steps = [...this.steps.slice(1 - this.keep), { at, was, now: book }]; this.changed(book, was) }
  /** Do a command, or throw `Refused` with the reason. False if the notebook was already so. */
  run(c: Command, by: Who = 'you', at?: string) { const now = apply(this.book, c, this.world, by); if (now === this.book) return false; this.put(now, by, c, at); return true }
  /** how many changes made at a place can be taken back */
  undoable(at: string) { return this.steps.reduce((n, s) => n + +(s.at === at), 0) }
  /** Take back the last change made at a place. What has changed elsewhere since stays. False if there is none. */
  undo(at: string, by: Who = 'you') { const i = this.steps.findLastIndex((s) => s.at === at); if (i < 0) return false; const s = this.steps[i]; this.steps = this.steps.toSpliced(i, 1); this.put(takeBack(this.book, s.was, s.now), by, 'taken back'); return true }
  /** What has changed after a revision, or the last twenty changes. */
  since(revision?: number) { return revision === undefined ? this.log.slice(-20) : this.log.filter((e) => e.revision > revision) }
}
