import type { Book, Signed } from './book.ts'

/**
 * Words laid on a thing in the notebook: what someone is after, a question, something decided and why.
 * Notes are a list beside the drawings and the cloth, in the order they were written. Nothing is cut or sewn by them.
 */
export const NOTE_KINDS = ['aim', 'question', 'decision'] as const
export type NoteKind = (typeof NOTE_KINDS)[number]
/** What a note is laid on: a thing by its id, and with a garment maybe one piece or one pin of it. A pin keeps its name from try to try and into the pattern, so its note goes along. */
export interface About { what: 'outfit' | 'sketch' | 'garment'; id: string; /** the piece's key, shared with its twin */ piece?: string; pin?: { half: 'left' | 'right'; id: string; side: 'front' | 'back' } }
export interface Note extends Signed { id: string; about: About; text: string; /** when it was written, in milliseconds. No two are the same, so it is also their order. */ when: number; /** left out: only a note */ kind?: NoteKind; /** the note this one answers */ to?: string }

type Noted = Pick<Book<unknown>, 'sheets' | 'outfits'> & { garments: { id: string }[]; basket?: { what: string; id: string }[]; notes?: Note[] }
/** Whether what a note is about is in the notebook, or in its basket. */
const stands = (b: Noted, { what, id }: About) => (what === 'sketch' ? b.sheets : what === 'outfit' ? b.outfits : b.garments).some((x) => x.id === id) || !!b.basket?.some((t) => t.what === what && t.id === id)
/** The notes worth writing down: what they are about is still there, and what they answer. */
export function kept(b: Noted): Note[] { const on = (b.notes ?? []).filter((n) => stands(b, n.about)), has = new Set(on.filter((n) => !n.to).map((n) => n.id)); return on.filter((n) => !n.to || has.has(n.to)) }

const KEYS = ['outfit', 'sketch', 'garment'], text = (v: unknown): v is string => typeof v === 'string' && !!v
/** Only the notes that can be read. */
export const readNotes = (l: unknown): Note[] => (Array.isArray(l) ? l : []).filter((n) => n && text(n.id) && text(n.text) && Number.isFinite(n.when) && n.about && KEYS.includes(n.about.what) && text(n.about.id)).map(({ id, text: said, when, about: { what, id: of, piece, pin }, kind, to, by }): Note => ({
  id, text: said, when, about: { what, id: of, ...(text(piece) && { piece }), ...(pin && text(pin.id) && ['left', 'right'].includes(pin.half) && { pin: { half: pin.half, id: pin.id, side: pin.side === 'back' ? 'back' as const : 'front' as const } }) }, ...(NOTE_KINDS.includes(kind) && { kind }), ...(text(to) && { to }), ...(by === 'assistant' && { by }),
}))

const put = <I>(b: Book<I>, notes: Note[]): Book<I> => { const { notes: _, ...rest } = b; return notes.length ? { ...rest, notes } : rest }
/** Lay a note on something. */
export function addNote<I>(b: Book<I>, id: string, about: About, text: string, more: { kind?: NoteKind; to?: string } = {}): Book<I> {
  const l = b.notes ?? [], when = Math.max(Date.now(), (l.at(-1)?.when ?? 0) + 1); return put(b, [...l, { id, about, text, when, ...(more.kind && { kind: more.kind }), ...(more.to && { to: more.to }) }])
}
/** Write a note again, or call it something else. With `plain` it is only a note again. */
export const changeNote = <I>(b: Book<I>, id: string, more: { text?: string; kind?: NoteKind | 'plain' }): Book<I> => put(b, (b.notes ?? []).map((n) => { if (n.id !== id) return n; const { kind, ...rest } = { ...n, ...(more.text && { text: more.text }) }, k = more.kind ?? kind; return k && k !== 'plain' ? { ...rest, kind: k } : rest }))
/** Take a note away, with the answers to it. */
export const takeNote = <I>(b: Book<I>, id: string): Book<I> => put(b, (b.notes ?? []).filter((n) => n.id !== id && n.to !== id))
/** The notes laid on a thing and on every part of it, without the answers: what someone is after comes first, then as they were written. */
export const notesOn = (b: Pick<Book<unknown>, 'notes'>, what: About['what'], id: string): Note[] => (b.notes ?? []).filter((n) => !n.to && n.about.what === what && n.about.id === id).sort((x, y) => +(y.kind === 'aim') - +(x.kind === 'aim') || x.when - y.when)
export const answersTo = (b: Pick<Book<unknown>, 'notes'>, id: string): Note[] => (b.notes ?? []).filter((n) => n.to === id)
