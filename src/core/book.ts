import type { Made, PieceMade } from './cloth.ts'
import type { Edge, Half } from './edge.ts'
import { KINDS, kindName, rank, type Kind } from './kind.ts'
import type { Pose } from './pose.ts'
import type { Fit } from './register.ts'

/**
 * The notebook: every sheet and every garment, and nothing about the screen.
 * `I` is whatever holds a sheet's pixels: a canvas while the notebook is open, an id once it is written down.
 * A book is never changed, only replaced, so an earlier book is an undo step and two books can share what did not change.
 */
/** Version 6 added what was said about sleeves, version 7 a sheet's pose and the limbs a garment's drawing followed on it. Version 8 added what single pieces of a pattern are made of. Notebooks from 5, 6 and 7 open as they are: a sheet without a pose stands straight, and every piece is made as its garment. */
export const VERSION = 8, OLDEST = 5
export type Side = 'front' | 'back'
/** A sheet of paper with a whole outfit sketched on it. */
export interface Sheet<I> { id: string; name: string; ink: I; /** the pen's lines alone: they part one garment from the next */ lines: I; /** how the figure stands on it. None is the straight figure. */ pose?: Pose }
/** One try at a garment, on its own sheet of tracing paper. */
export interface Try<I> { id: string; n: number; edge: Edge; ink: Record<Side, I> }
/** A pattern: its own edge, which can be refined, and the try it was cut from. */
export interface Cut { kind: Kind; edge: Edge; /** id of the try */ from: string; /** that try's edge when it was cut: the same object while the try has not changed since */ of: Edge; /** what was said about sleeves. Nothing said: cloth drawn down an arm is a sleeve. */ sleeves?: boolean }
/** A garment belongs to the outfit sketch it was traced from. What it is made of is kept apart from its shape. */
export interface Garment<I> { id: string; name: string; kind: Kind; sheet: string; tries: Try<I>[]; made: Made; /** only the pieces of its pattern that differ from `made`, by the piece's key, and only in what differs. One the pattern does not have now waits until it does. */ pieces?: Record<string, PieceMade>; cut?: Cut; /** the pattern before this one */ was?: Cut; worn: boolean; /** from the skin out, within its outfit */ layer: number; /** traced off a posed sheet: which limbs its drawing followed there, so the sketch can be laid straight under it the same way */ fit?: Fit }
export interface Book<I> { sheets: Sheet<I>[]; garments: Garment<I>[] }

// --- what is written down
/** Both sides alike is said in words, since two equal halves could also have been drawn that way. */
export interface SavedEdge { right: Half; left: Half | null; back: Edge['back'] }
export interface SavedCut { kind: Kind; edge: SavedEdge; from: string; /** the try has not changed since */ fresh: boolean; sleeves?: boolean }
export interface SavedGarment extends Omit<Garment<string>, 'tries' | 'cut' | 'was'> { tries: (Omit<Try<string>, 'edge'> & { edge: SavedEdge })[]; cut?: SavedCut; was?: SavedCut }
export interface SavedBook { version: typeof VERSION; sheets: Sheet<string>[]; garments: SavedGarment[] }

const packEdge = (e: Edge): SavedEdge => ({ right: e.right, left: e.left === e.right ? null : e.left, back: e.back })
const openEdge = (s: SavedEdge): Edge => ({ right: s.right, left: s.left ?? s.right, back: s.back ?? {} })
/** Write a book down. `inkId` says under which id a sheet's pixels are kept. */
export async function saved<I>(b: Book<I>, inkId: (ink: I) => Promise<string>): Promise<SavedBook> {
  const cut = (g: Garment<I>, c?: Cut): SavedCut | undefined => c && { kind: c.kind, edge: packEdge(c.edge), from: c.from, fresh: g.tries.some((t) => t.id === c.from && t.edge === c.of), sleeves: c.sleeves }
  return {
    version: VERSION,
    sheets: await Promise.all(b.sheets.map(async (s) => ({ ...s, ink: await inkId(s.ink), lines: await inkId(s.lines) }))),
    garments: await Promise.all(b.garments.map(async (g) => ({ ...g, cut: cut(g, g.cut), was: cut(g, g.was), tries: await Promise.all(g.tries.map(async (t) => ({ ...t, edge: packEdge(t.edge), ink: { front: await inkId(t.ink.front), back: await inkId(t.ink.back) } }))) }))),
  }
}
/**
 * Open what was written down. Nothing comes back for a notebook from before the sheets (version 4 and older): it cannot be read as sheets.
 * A notebook from a newer sketchbook, or one that is broken, is refused in words a person can read. A garment whose sheet is gone is left out.
 */
export async function opened<I>(json: unknown, ink: (id: string) => Promise<I>): Promise<Book<I> | undefined> {
  const j = json as Partial<SavedBook> | undefined, kinds = KINDS.map((k) => k.id as Kind)
  if (!j || typeof j !== 'object' || typeof j.version !== 'number') throw new Error('This is not a notebook.')
  if (j.version > VERSION) throw new Error('This notebook was saved by a newer sketchbook.')
  if (j.version < OLDEST) return undefined
  if (!Array.isArray(j.sheets) || !Array.isArray(j.garments)) throw new Error('This notebook is damaged.')
  const half = (h: Half | null | undefined) => !!h && Array.isArray(h.pins) && h.pins.length > 2 && Array.isArray(h.runs) && h.runs.length === h.pins.length - 1
  const good = (g: SavedGarment) => kinds.includes(g.kind) && j.sheets!.some((s) => s.id === g.sheet) && Array.isArray(g.tries) && g.tries.length > 0 && [...g.tries.map((t) => t.edge), g.cut?.edge, g.was?.edge].every((e) => !e || (half(e.right) && (e.left === null || half(e.left))))
  const sheets = await Promise.all(j.sheets.map(async (s) => ({ ...s, ink: await ink(s.ink), lines: await ink(s.lines) })))
  const garments = await Promise.all(j.garments.filter(good).map(async (g): Promise<Garment<I>> => {
    const tries = await Promise.all(g.tries.map(async (t) => ({ ...t, edge: openEdge(t.edge), ink: { front: await ink(t.ink.front), back: await ink(t.ink.back) } })))
    const cut = (c?: SavedCut): Cut | undefined => { if (!c) return; const edge = openEdge(c.edge), t = tries.find((x) => x.id === c.from); return { kind: c.kind, edge, from: c.from, of: (c.fresh && t?.edge) || edge, ...(typeof c.sleeves === 'boolean' ? { sleeves: c.sleeves } : {}) } }
    return { ...g, tries, cut: cut(g.cut), was: cut(g.was) }
  }))
  return { sheets, garments }
}
/** Every id of pixels a written book needs, so the rest can be thrown away. */
export const inkIds = (b: SavedBook) => new Set([...b.sheets.flatMap((s) => [s.ink, s.lines]), ...b.garments.flatMap((g) => g.tries.flatMap((t) => [t.ink.front, t.ink.back]))])

// --- what can be done to a book. Each gives a new book.
export const newId = () => Math.random().toString(36).slice(2, 10)
export const emptyBook = <I>(): Book<I> => ({ sheets: [], garments: [] })
/** the garments of one outfit */
export const outfit = <I>(b: Book<I>, sheet: string) => b.garments.filter((g) => g.sheet === sheet)
/** what an outfit's figure has on, from the skin out */
export const worn = <I>(b: Book<I>, sheet: string) => outfit(b, sheet).filter((g) => g.cut && g.worn).sort((a, c) => a.layer - c.layer)
export function addSheet<I>(b: Book<I>, ink: I, lines: I, pose?: Pose): { book: Book<I>; id: string } { const id = newId(); return { id, book: { ...b, sheets: [...b.sheets, { id, name: `Outfit ${b.sheets.length + 1}`, ink, lines, ...(pose && { pose }) }] } } }
/** Stand the figure of a sheet another way. For a sheet nothing is drawn on yet: a drawing belongs to the pose it was drawn in. */
export const poseSheet = <I>(b: Book<I>, id: string, pose?: Pose): Book<I> => ({ ...b, sheets: b.sheets.map((s) => (s.id === id ? { ...s, pose } : s)) })
export const inkSheet = <I>(b: Book<I>, id: string, ink: I, lines?: I): Book<I> => ({ ...b, sheets: b.sheets.map((s) => (s.id === id ? { ...s, ink, lines: lines ?? s.lines } : s)) })
export const edit = <I>(b: Book<I>, id: string, more: Partial<Garment<I>>): Book<I> => ({ ...b, garments: b.garments.map((g) => (g.id === id ? { ...g, ...more } : g)) })
/** Give a piece something of its own, or with nothing given make it as its garment again. */
export function dressPiece<I>(b: Book<I>, garment: string, key: string, more?: PieceMade): Book<I> {
  const { [key]: had, ...rest } = b.garments.find((g) => g.id === garment)!.pieces ?? {}, pieces = more ? { ...rest, [key]: { ...had, ...more } } : rest
  return edit(b, garment, { pieces: Object.keys(pieces).length ? pieces : undefined })
}
export const editTry = <I>(b: Book<I>, garment: string, id: string, more: Partial<Try<I>>): Book<I> => edit(b, garment, { tries: b.garments.find((g) => g.id === garment)!.tries.map((t) => (t.id === id ? { ...t, ...more } : t)) })
/** A garment traced off a sketch. It gets the next name of its kind, its first try, and the usual place of its kind in what is worn. */
export function addGarment<I>(b: Book<I>, sheet: string, kind: Kind, edge: Edge, made: Made, front: I, back: I, fit?: Fit): { book: Book<I>; id: string; first: string } {
  const id = newId(), first = newId(), n = b.garments.filter((g) => g.kind === kind).length
  return { id, first, book: { ...b, garments: [...b.garments, { id, name: `${kindName(kind)} ${n + 1}`, kind, sheet, tries: [{ id: first, n: 1, edge, ink: { front, back } }], made, worn: true, layer: rank(kind) * 100 + b.garments.length, ...(fit && { fit }) }] } }
}
/** A new sheet over a try. The edge comes along, the pencil marks stay behind. */
export function addTry<I>(b: Book<I>, garment: string, over: string, front: I, back: I): { book: Book<I>; id: string } {
  const g = b.garments.find((x) => x.id === garment)!, id = newId()
  return { id, book: edit(b, garment, { tries: [...g.tries, { id, n: g.tries.length + 1, edge: g.tries.find((t) => t.id === over)!.edge, ink: { front, back } }] }) }
}
/** The pattern, cut from a try. Cloth, dye and print come along, and the pattern before it is kept. */
export function cutPattern<I>(b: Book<I>, garment: string, from: string): Book<I> { const g = b.garments.find((x) => x.id === garment)!, t = g.tries.find((x) => x.id === from)!; return edit(b, garment, { cut: { kind: g.kind, edge: t.edge, from, of: t.edge, sleeves: g.cut?.sleeves }, was: g.cut, worn: true }) }
/** the pattern was cut from this try as it is now */
export const fresh = <I>(g: Garment<I>, t: Try<I>) => !!g.cut && g.cut.from === t.id && g.cut.of === t.edge
/** Back to the pattern before this one, which becomes the one before. */
export const swapCut = <I>(b: Book<I>, garment: string): Book<I> => { const g = b.garments.find((x) => x.id === garment)!; return edit(b, garment, { cut: g.was, was: g.cut }) }
/** What goes over what: one garment of what is worn moves, counted from the outermost. Only this outfit changes. */
export function relayer<I>(b: Book<I>, sheet: string, from: number, to: number): Book<I> {
  const o = worn(b, sheet).toReversed(); if (!o[from] || to < 0 || to >= o.length) return b
  o.splice(to, 0, ...o.splice(from, 1)); const at = new Map(o.toReversed().map((g, i) => [g.id, i])); return { ...b, garments: b.garments.map((g) => (at.has(g.id) ? { ...g, layer: at.get(g.id)! } : g)) }
}
