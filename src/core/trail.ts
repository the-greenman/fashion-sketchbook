import * as B from './book.ts'

/**
 * Where you are in the notebook, and the way you came. No screen: only which sheet, the sheets that hold it, and the sheets before it.
 * `book` is the notebook open at its outfits, `figure` an outfit worn. `pick` is tracing paper laid down, before a garment is chosen. `pieces` is a pattern's second sheet.
 */
export type Place = 'book' | 'sketch' | 'pick' | 'trace' | 'pattern' | 'pieces' | 'figure'
/** One sheet in front of you, and how you had it: which side up, which tool in hand. */
export interface Stop { place: Place; outfit?: string; sheet?: string; garment?: string; attempt?: string; side?: B.Side; tool?: string }
type Book = B.Book<unknown>

/** Which sheet a stop is. Two stops with one key are the same sheet, however it is held. */
export const key = (s: Stop) => (s.place === 'book' ? 'b' : s.place === 'figure' ? `f${s.outfit}` : s.place === 'pieces' ? `q${s.garment}` : s.place === 'pattern' ? `c${s.garment}` : s.place === 'trace' ? `t${s.attempt}` : `p${s.sheet}`)
/** The way you came, after a move from `was` to `now`. Staying on a sheet is no step. Tracing paper that was only laid down is not a place to come back to: its sketch is. */
export const step = (trail: readonly Stop[], was: Stop, now: Stop, most = 60): Stop[] => (key(was) === key(now) ? [...trail] : [...trail, was.place === 'pick' ? { ...was, place: 'sketch' as const } : was].slice(-most))
/** A stop can be gone to while what it shows is in the notebook. */
export function there(b: Book, s: Stop): boolean {
  const g = b.garments.find((x) => x.id === s.garment)
  if (s.place === 'book') return true
  if (s.place === 'figure') return b.outfits.some((o) => o.id === s.outfit)
  if (s.place === 'sketch' || s.place === 'pick') return !!B.outfitOf(b, s.sheet ?? '') // a sketch in the basket has left its outfit
  return !!g && (s.place === 'trace' ? g.tries.some((t) => t.id === s.attempt) : !!g.cut)
}
/** Back to a step of the way: the stop to go to, and the way that is left. Steps after it are dropped, and so are steps whose sheet is gone. Nothing comes back if there is no such step. */
export function backTo(b: Book, trail: readonly Stop[], n = trail.length - 1): { to: Stop; trail: Stop[] } | undefined {
  for (let i = Math.min(n, trail.length - 1); i >= 0; i--) if (there(b, trail[i])) return { to: trail[i], trail: trail.slice(0, i) }
}
/** One step up the line, for a notebook only just opened: from pieces to their pattern, a pattern to its tracing, a tracing to its sketch, a sketch to its outfit, an outfit to the notebook. While nothing is cut an outfit is its pages, and they lead to the notebook themselves. */
export function up(b: Book, s: Stop): Stop | undefined {
  const g = b.garments.find((x) => x.id === s.garment)
  if (s.place === 'book') return undefined
  if (s.place === 'figure') return { place: 'book' }
  if (s.place === 'sketch' || s.place === 'pick') { const o = B.outfitOf(b, s.sheet ?? ''); return o && B.begun(b, o.id) ? { place: 'figure', outfit: o.id } : { place: 'book' } }
  if (!g) return { place: 'book' }
  if (s.place === 'pieces') return { ...s, place: 'pattern' }
  if (s.place === 'pattern') return { place: 'trace', outfit: s.outfit, garment: g.id, attempt: (g.tries.find((t) => t.id === g.cut?.from) ?? g.tries.at(-1)!).id, sheet: g.sheet }
  const o = B.outfitOf(b, g.sheet); return o ? { place: 'sketch', sheet: g.sheet, outfit: o.id } : { place: 'book' }
}
/** Where a stop is, from the notebook in to the stop itself: what holds what, and not how you came. */
export function line(b: Book, s: Stop): Stop[] { const out = [s]; for (let u = up(b, s); u && out.length < 9; u = up(b, u)) out.unshift(u); return out }
/** What a stop is called on that line, where the tags before it have said the rest. */
export function short(b: Book, s: Stop): string { return s.place === 'sketch' || s.place === 'pick' ? (B.begun(b, B.outfitOf(b, s.sheet ?? '')?.id ?? '') ? name(b, s).replace(/^.*, s(?=ketch)/, 'S') : name(b, s)) : s.place === 'pattern' ? 'Pattern' : s.place === 'pieces' ? 'Pieces' : name(b, s) }
/** What a stop is called, on its tag and on the way back. */
export function name(b: Book, s: Stop): string {
  const g = b.garments.find((x) => x.id === s.garment), t = g?.tries.find((x) => x.id === s.attempt)
  if (s.place === 'book') return 'Notebook'
  if (s.place === 'figure') return b.outfits.find((o) => o.id === s.outfit)?.name ?? 'An outfit'
  if (s.place === 'sketch' || s.place === 'pick') { const o = B.outfitOf(b, s.sheet ?? ''), n = (o?.sheets.indexOf(s.sheet ?? '') ?? 0) + 1; return `${o?.name ?? 'An outfit'}, sketch${n > 1 ? ` ${n}` : ''}` }
  if (!g) return 'A garment'
  return s.place === 'pieces' ? `${g.name}, pieces` : s.place === 'pattern' ? `${g.name}, pattern` : t && t.n > 1 ? `${g.name}, try ${t.n}` : g.name
}
