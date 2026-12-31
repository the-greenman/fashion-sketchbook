import { readMeasured, type Measured } from './measures.ts'
import { readHands, untold, type Hand } from './hands.ts'
import { FURTHEST, MOST_PINS, type Move } from './moved.ts'
import { wholeOf } from './half.ts'
import { CLOTHS, namesOfPiece, PLAIN, PRINTS, type Made, type PieceMade, type Print } from './cloth.ts'
import { readEdging, readPrint, type Edging } from './library.ts'
import { tautEdge, type Edge, type Half } from './edge.ts'
import type { Pt } from './geom.ts'
import { KINDS, kindName, rank, type Kind } from './kind.ts'
import { kept, readNotes, type Note } from './note.ts'
import { MOST, type Known } from './known.ts'
import type { Pose } from './pose.ts'
import { JOINTS, type Fit } from './register.ts'
import { readPlaced, type Placed } from './placed.ts'

/**
 * The notebook: every sheet and every garment, and nothing about the screen.
 * `I` is whatever holds a sheet's pixels: a canvas while the notebook is open, an id once it is written down.
 * A book is never changed, only replaced, so an earlier book is an undo step and two books can share what did not change.
 */
/** Version 27 added the pages of a paper notebook, as photographed. Version 26 added the printed figures of a paper notebook. Version 25 added the measurements a pattern's pieces are cut for. Version 22 added prints put on a garment once, at a place. Version 21 added the edges of a pattern's pieces that were moved by hand. Version 20 writes down the makings each pattern was cut for, which were lost before: an open front came back sewn shut. Older patterns take them from their garment. Version 19 added how a pattern's hem is cut. Version 18 added prints of a notebook's own. Version 17 added notes. Version 16 says what an assistant made. Version 11 added seams of one's own to a pattern. Version 10 added the basket: what was thrown away, kept so that it can be taken out again. Version 9 made an outfit a thing of its own: a name, its sketches, and what it wears from the skin out. A garment no longer says whether it is worn: any outfit may wear it. Older notebooks open as one outfit a sketch, wearing what was worn. Version 6 added what was said about sleeves, version 7 a sheet's pose and the limbs a garment's drawing followed on it. Version 8 added what single pieces of a pattern are made of. Notebooks from 5 to 8 open: a sheet without a pose stands straight, and every piece is made as its garment. */
export const VERSION = 27, OLDEST = 5
export type Side = 'front' | 'back'
/** Who made a thing, where that was not you. Said once, when it is made: a change by someone else does not alter it. */
export interface Signed { by?: 'assistant' }
/** A sheet of paper with a whole outfit sketched on it. It belongs to one outfit. */
export interface Sheet<I> extends Signed { id: string; ink: I; /** the pen's lines alone: they part one garment from the next */ lines: I; /** how the figure stands on it. None is the straight figure. */ pose?: Pose }
/** A page of a paper notebook, laid flat, and the sheets that were lifted from it. Its photo is only to be looked at: it stays shut until somebody does. */
export interface Paper<I> { id: string; photo: I; sheets: string[] }
/** One try at a garment, on its own sheet of tracing paper. */
export interface Try<I> extends Signed { id: string; n: number; edge: Edge; ink: Record<Side, I> }
/** A pattern: its own edge, which can be refined, and the try it was cut from. */
/** A seam of one's own: a line drawn across the pattern from edge to edge, in body metres as seen from the side it was drawn on. */
export interface Seam { id: string; side: 'front' | 'back'; line: Pt[] }
export interface Cut extends Signed { kind: Kind; edge: Edge; /** id of the try */ from: string; /** that try's edge when it was cut: the same object while the try has not changed since */ of: Edge; /** what was said about sleeves. Nothing said: cloth drawn down an arm is a sleeve. */ sleeves?: boolean; /** the id of a sleeve from the library (`detail.ts`): both sleeves are cut to it instead of as drawn */ sleeve?: string; /** the garment's makings as this pattern was cut for them */ makings?: Record<string, string>; /** seams of one's own, in the order they were cut. Left out while there are none. */ seams?: Seam[]; /** how the hem is cut, a copy of its own. Left out, it is plain. */ edging?: Edging & Signed; /** edges of its pieces moved by hand, one for each edge. Left out while there are none. */ moves?: (Move & Signed)[]; /** cut for these measurements in place of the figure's: its pieces are, and what the figure wears stays cut for the figure. Only those that were changed. */ measures?: Measured }
/** A garment knows the sketch it was traced from, and belongs to the notebook: any outfit may wear it once it is cut. What it is made of is kept apart from its shape. */
export interface Garment<I> extends Signed { id: string; name: string; kind: Kind; sheet: string; tries: Try<I>[]; made: Made; /** what was said about its standard elements, by the making's id (`kind.ts`): how it opens, its shaping, its slit. One left out is plain. */ makings?: Record<string, string>; /** only the pieces of its pattern that differ from `made`, by the piece's key, and only in what differs. One the pattern does not have now waits until it does. */ pieces?: Record<string, PieceMade>; cut?: Cut; /** the pattern before this one */ was?: Cut; /** what is painted on its cloth, by the key of the piece it is on: pixels that fill that piece's box as it lies flat. It lies over the print and stays when cloth, dye or print change */ paint?: Record<string, I>; /** prints put on it once, the lowest first: over the cloth and its print, under the paint. Left out while there are none. */ placed?: (Placed & Signed)[]; /** traced off a posed sheet: which limbs its drawing followed there, so the sketch can be laid straight under it the same way */ fit?: Fit }
/** An outfit: its sketches, and the garments its figure has on, from the skin out. A garment it wears may have been traced in another outfit. */
export interface Outfit extends Signed { id: string; name: string; sheets: string[]; wears: string[] }
/**
 * Something thrown away, with what it takes to put it back where it was. `id` is the id of the thing itself.
 * A sketch only leaves its outfit, and an outfit takes its sketches along the same way: their paper stays in `sheets`, so a garment traced from it still knows its sketch. A garment and a try are taken out whole.
 */
export const THROWN = ['sketch', 'try', 'garment', 'outfit'] as const
export type Thrown<I, G = Garment<I>, T = Try<I>> = { id: string; name: string; at: number } & ({ what: 'sketch'; outfit: string } | { what: 'outfit'; outfit: Outfit } | { what: 'garment'; garment: G; /** the outfits that wore it, and where among what each wore */ worn: [string, number][] } | { what: 'try'; garment: string; try: T })
export interface Book<I> { sheets: Sheet<I>[]; garments: Garment<I>[]; outfits: Outfit[]; /** what was thrown away, the last first. Left out while there is nothing in it. */ basket?: Thrown<I>[]; /** words laid on things (`note.ts`), in the order they were written. Left out while there are none. */ notes?: Note[]; /** prints made in this notebook, beside those of the library. Any garment may name one. */ prints?: OwnPrint[]; /** who changed what of the things in it (`hands.ts`). Left out while nobody has. */ hands?: Hand[]; /** the printed figures of a paper notebook that were stood once, so that they are known again (`known.ts`), the one told last at the end */ figures?: Known<I>[]; /** the paper pages that sheets came from. Left out while there are none. */ papers?: Paper<I>[] }
/** A print made in this notebook. */
export interface OwnPrint extends Print, Signed {}

// --- what is written down
/** Both sides alike is said in words, since two equal halves could also have been drawn that way. */
export interface SavedEdge { right: Half; left: Half | null; back: Edge['back']; /** since version 24: the pins that still move as a pair, while the halves are two */ pairs?: string[] }
export interface SavedCut extends Signed { kind: Kind; edge: SavedEdge; from: string; /** the try has not changed since */ fresh: boolean; sleeves?: boolean; sleeve?: string; /** since version 20 */ makings?: Record<string, string>; seams?: Seam[]; edging?: Edging & Signed; moves?: (Move & Signed)[]; /** since version 25 */ measures?: Measured }
export interface SavedGarment extends Omit<Garment<string>, 'tries' | 'cut' | 'was'> { /** `paint` holds ids, as `ink` does */ tries: (Omit<Try<string>, 'edge'> & { edge: SavedEdge })[]; cut?: SavedCut; was?: SavedCut }
type SavedTry = Omit<Try<string>, 'edge'> & { edge: SavedEdge }
export interface SavedBook { version: typeof VERSION; sheets: Sheet<string>[]; garments: SavedGarment[]; outfits: Outfit[]; basket?: Thrown<string, SavedGarment, SavedTry>[]; notes?: Note[]; prints?: OwnPrint[]; /** since version 23 */ hands?: Hand[]; /** since version 26 */ figures?: Known<string>[]; /** since version 27 */ papers?: Paper<string>[] }
/** what a notebook before version 9 kept: an outfit was the name of a sketch, and a garment said whether it was worn */
type Before = { sheets: (Sheet<string> & { name?: string })[]; garments: (SavedGarment & { worn?: boolean; layer?: number })[] }

const signature = (x: { by?: unknown }): Signed => (x.by === 'assistant' ? { by: 'assistant' } : {})
const packEdge = (e: Edge): SavedEdge => ({ right: e.right, left: e.left === e.right ? null : e.left, back: e.back, ...(e.left !== e.right && e.pairs?.length && { pairs: e.pairs }) })
/** threads kept before version 13 were as drawn: `tautEdge` gives them the pins that hold their shape */
const openEdge = (s: SavedEdge): Edge => tautEdge({ right: s.right, left: s.left ?? s.right, back: s.back ?? {}, ...(s.left && s.pairs?.length && { pairs: s.pairs }) })
/** Write a book down. `inkId` says under which id a sheet's pixels are kept. */
export async function saved<I>(b: Book<I>, inkId: (ink: I) => Promise<string>): Promise<SavedBook> {
  const cut = (g: Garment<I>, c?: Cut): SavedCut | undefined => c && { kind: c.kind, edge: packEdge(c.edge), from: c.from, fresh: g.tries.some((t) => t.id === c.from && t.edge === c.of), sleeves: c.sleeves, ...(c.sleeve && { sleeve: c.sleeve }), ...(c.makings && { makings: c.makings }), ...(c.seams?.length && { seams: c.seams }), ...(c.edging && { edging: c.edging }), ...(c.moves?.length && { moves: c.moves }), ...(c.measures && { measures: c.measures }), ...signature(c) }
  const attempt = async (t: Try<I>): Promise<SavedTry> => { const [front, back] = await Promise.all([inkId(t.ink.front), inkId(t.ink.back)]); return { ...t, edge: packEdge(t.edge), ink: { front, back } } }, painted = async (p?: Record<string, I>) => p && Object.fromEntries(await Promise.all(Object.entries(p).map(async ([k, i]) => [k, await inkId(i)] as const))), garment = async ({ paint, ...g }: Garment<I>): Promise<SavedGarment> => ({ ...g, cut: cut(g as Garment<I>, g.cut), was: cut(g as Garment<I>, g.was), tries: await Promise.all(g.tries.map(attempt)), ...(paint && Object.keys(paint).length && { paint: await painted(paint) }) }), notes = kept(b)
  const basket = await Promise.all((b.basket ?? []).map(async (t) => (t.what === 'garment' ? { ...t, garment: await garment(t.garment) } : t.what === 'try' ? { ...t, try: await attempt(t.try) } : t)))
  const there = new Set([...b.sheets, ...b.outfits, ...b.garments, ...(b.basket ?? [])].map((x) => x.id)), hands = (b.hands ?? []).filter((h) => there.has(h.on)) // what is gone for good takes its tally along
  const papers = (b.papers ?? []).map((p) => ({ ...p, sheets: p.sheets.filter((s) => there.has(s)) })).filter((p) => p.sheets.length) // and its photo, once no sheet is left of it
  return {
    version: VERSION,
    sheets: await Promise.all(b.sheets.map(async (s) => { const [ink, lines] = await Promise.all([inkId(s.ink), inkId(s.lines)]); return { ...s, ink, lines } })),
    outfits: b.outfits,
    garments: await Promise.all(b.garments.map(garment)),
    ...(basket.length && { basket }),
    ...(notes.length && { notes }),
    ...(b.prints?.length && { prints: b.prints }),
    ...(hands.length && { hands }),
    ...(b.figures?.length && { figures: await Promise.all(b.figures.map(async (f) => ({ ...f, lines: await inkId(f.lines) }))) }),
    ...(papers.length && { papers: await Promise.all(papers.map(async (p) => ({ ...p, photo: await inkId(p.photo) }))) }),
  }
}
/**
 * Open what was written down. Nothing comes back for a notebook from before the sheets (version 4 and older): it cannot be read as sheets.
 * A notebook from a newer sketchbook, or one that is broken, is refused in words a person can read. A garment whose sheet is gone is left out.
 */
export async function opened<I>(json: unknown, ink: (id: string) => Promise<I>, /** a photo, which can stay shut */ photo = ink): Promise<Book<I> | undefined> {
  const j = json as (Partial<SavedBook> & Partial<Before>) | undefined, kinds = KINDS.map((k) => k.id as Kind)
  if (!j || typeof j !== 'object' || typeof j.version !== 'number') throw new Error('This is not a notebook.')
  if (j.version > VERSION) throw new Error('This notebook was saved by a newer sketchbook.')
  if (j.version < OLDEST) return undefined
  if (!Array.isArray(j.sheets) || !Array.isArray(j.garments)) throw new Error('This notebook is damaged.')
  const half = (h: Half | null | undefined) => !!h && Array.isArray(h.pins) && h.pins.length > 2 && Array.isArray(h.runs) && h.runs.length === h.pins.length - 1
  const good = (g: SavedGarment) => kinds.includes(g.kind) && j.sheets!.some((s) => s.id === g.sheet) && Array.isArray(g.tries) && g.tries.length > 0 && [...g.tries.map((t) => t.edge), g.cut?.edge, g.was?.edge].every((e) => !e || (half(e.right) && (e.left === null || half(e.left))))
  const prints = printsOf(j.prints), printed = [...PRINTS, ...prints]
  const sheets = await Promise.all(j.sheets.map(async ({ name: _, ...s }: Before['sheets'][number]) => ({ ...s, ink: await ink(s.ink), lines: await ink(s.lines) })))
  const attempt = async (t: SavedTry): Promise<Try<I>> => ({ ...t, edge: openEdge(t.edge), ink: { front: await ink(t.ink.front), back: await ink(t.ink.back) } })
  const garment = async ({ worn: _, layer: __, ...g }: Before['garments'][number]): Promise<Garment<I>> => {
    const tries = await Promise.all(g.tries.map(attempt))
    const cut = (c?: SavedCut): Cut | undefined => { if (!c) return; const makings = j.version! < 20 ? g.makings : c.makings, edge = openEdge(c.edge), t = tries.find((x) => x.id === c.from); return { kind: c.kind, edge, from: c.from, of: (c.fresh && t?.edge) || edge, ...(typeof c.sleeves === 'boolean' ? { sleeves: c.sleeves } : {}), ...(typeof c.sleeve === 'string' && { sleeve: c.sleeve }), ...(makings && typeof makings === 'object' && { makings }), ...(seamsOf(c.seams).length && { seams: seamsOf(c.seams) }), ...edgingOf(c.edging), ...movesOf(c.moves), ...measuresOf(c.measures), ...signature(c) } }
    // a cloth or a print this sketchbook no longer has is plain again, and a pattern is the kind its garment is
    const known = (m: PieceMade): PieceMade => ({ ...m, ...(m.cloth !== undefined && !CLOTHS.some((c) => c.id === m.cloth) && { cloth: PLAIN.cloth }), ...(m.print !== undefined && !printed.some((p) => p.id === m.print) && { print: PLAIN.print }) }), same = (c?: Cut) => c && (c.kind === g.kind ? c : { ...c, kind: g.kind })
    const paint = g.paint && typeof g.paint === 'object' ? Object.fromEntries(await Promise.all(Object.entries(g.paint).filter(([, i]) => typeof i === 'string').map(async ([k, i]) => [k, await ink(i)] as const))) : undefined
    return { ...g, ...(paint && Object.keys(paint).length ? { paint } : { paint: undefined }), ...placedOf(g.placed, printed), made: known(g.made) as Made, ...(g.pieces && { pieces: Object.fromEntries(Object.entries(g.pieces).map(([k, m]) => [k, known(m)])) }), tries, cut: same(cut(g.cut)), was: same(cut(g.was)) }
  }
  const hands = readHands(j.hands), spot = (p: unknown) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite)
  const figures = await Promise.all((Array.isArray(j.figures) ? j.figures : []).filter((f) => f && typeof f.id === 'string' && typeof f.lines === 'string' && f.joints && JOINTS.every((k) => spot(f.joints[k]))).map(async (f) => ({ id: f.id, lines: await ink(f.lines), ...(f.pose && Object.values(f.pose).every(Number.isFinite) && { pose: f.pose }), joints: f.joints })))
  const papers = await Promise.all((Array.isArray(j.papers) ? j.papers : []).filter((p) => p && typeof p.id === 'string' && typeof p.photo === 'string' && Array.isArray(p.sheets) && p.sheets.some((s) => j.sheets!.some((x) => x.id === s))).map(async (p) => ({ id: p.id, photo: await photo(p.photo), sheets: p.sheets.filter((s) => j.sheets!.some((x) => x.id === s)) })))
  const garments = await Promise.all((j.garments as Before['garments']).filter(good).map(garment))
  // the basket: only what can be read is kept
  const basket = (await Promise.all((Array.isArray(j.basket) ? j.basket : []).filter((t) => t && typeof t.id === 'string' && typeof t.name === 'string' && typeof t.at === 'number').map(async (t): Promise<Thrown<I> | undefined> =>
    t.what === 'garment' ? (t.garment && good(t.garment) && Array.isArray(t.worn) ? { ...t, garment: await garment(t.garment) } : undefined) : t.what === 'try' ? (t.try && half(t.try.edge?.right) ? { ...t, try: await attempt(t.try) } : undefined) : t.what === 'outfit' ? (t.outfit && Array.isArray(t.outfit.sheets) && Array.isArray(t.outfit.wears) ? t : undefined) : t.what === 'sketch' && typeof t.outfit === 'string' ? t : undefined))).filter((t) => !!t)
  const away = new Set(basket.flatMap((t) => (t.what === 'sketch' ? [t.id] : t.what === 'outfit' ? t.outfit.sheets : [])))
  const has = (id: string) => garments.some((g) => g.id === id), old = j as Before
  const listed: Outfit[] = j.version! >= 9
    ? (Array.isArray(j.outfits) ? j.outfits : []).filter((o) => o && Array.isArray(o.sheets) && Array.isArray(o.wears)).map((o) => ({ id: String(o.id), name: String(o.name), sheets: o.sheets.filter((s) => sheets.some((x) => x.id === s)), wears: o.wears.filter(has), ...signature(o) }))
    : old.sheets.map((s, i) => ({ id: newId(), name: s.name ?? `Outfit ${i + 1}`, sheets: [s.id], wears: old.garments.filter((g) => g.sheet === s.id && g.worn && g.cut && has(g.id)).sort((a, c) => (a.layer ?? 0) - (c.layer ?? 0)).map((g) => g.id) }))
  const loose = sheets.filter((s) => !away.has(s.id) && !listed.some((o) => o.sheets.includes(s.id))) // no sketch is left without an outfit, but for those in the basket
  const b: Book<I> = { sheets, garments, outfits: [...listed, ...loose.map((s, i) => ({ id: newId(), name: `Outfit ${listed.length + i + 1}`, sheets: [s.id], wears: [] }))], ...(basket.length && { basket }), ...(prints.length && { prints }), ...(hands.length && { hands }), ...(figures.length && { figures }), ...(papers.length && { papers }) }, notes = kept({ ...b, notes: readNotes(j.notes) })
  return notes.length ? { ...b, notes } : b
}
/** Every id of pixels a written book needs, so the rest can be thrown away. */
/** every drawing of an open notebook, in the basket too */
export const inksOf = <I>(b: Book<I>): I[] => { const of = (t: Try<I>) => [t.ink.front, t.ink.back], g = (x: Garment<I>) => [...x.tries.flatMap(of), ...Object.values(x.paint ?? {})]; return [...b.sheets.flatMap((s) => [s.ink, s.lines]), ...(b.figures ?? []).map((f) => f.lines), ...b.garments.flatMap(g), ...(b.basket ?? []).flatMap((t) => (t.what === 'garment' ? g(t.garment) : t.what === 'try' ? of(t.try) : []))] }
export const inkIds = (b: SavedBook) => new Set([...b.sheets.flatMap((s) => [s.ink, s.lines]), ...(b.figures ?? []).map((f) => f.lines), ...(b.papers ?? []).map((p) => p.photo), ...[...b.garments, ...(b.basket ?? []).flatMap((t) => (t.what === 'garment' ? [t.garment] : []))].flatMap((g) => g.tries).concat((b.basket ?? []).flatMap((t) => (t.what === 'try' ? [t.try] : []))).flatMap((t) => [t.ink.front, t.ink.back]), ...[...b.garments, ...(b.basket ?? []).flatMap((t) => (t.what === 'garment' ? [t.garment] : []))].flatMap((g) => Object.values(g.paint ?? {}))])

/** Sign what is new in a book since the one before it: the sheets, tries, garments, outfits, patterns, cut hems, notes and prints an assistant made. What only came back out of the basket, or was swapped with the pattern before, is not new. */
export function signed<I>(now: Book<I>, was: Book<I>): Book<I> {
  const all = (b: Book<I>) => [...b.garments, ...(b.basket ?? []).flatMap((t) => (t.what === 'garment' ? [t.garment] : []))], had = new Set([...was.sheets, ...was.outfits, ...all(was), ...all(was).flatMap((g) => g.tries), ...(was.basket ?? []), ...(was.notes ?? []), ...(was.prints ?? [])].map((x) => x.id)), mine = { by: 'assistant' } as const
  const sign = <T extends { id: string }>(l: T[]): T[] => (l.every((x) => had.has(x.id)) ? l : l.map((x) => (had.has(x.id) ? x : { ...x, ...mine })))
  const garment = (g: Garment<I>): Garment<I> => { const old = was.garments.find((x) => x.id === g.id), tries = sign(g.tries), hem = g.cut?.edging, cut_ = hem && hem !== old?.cut?.edging && hem !== old?.was?.edging ? { ...g.cut!, edging: { ...hem, ...mine } } : g.cut, moved = new Set([...(old?.cut?.moves ?? []), ...(old?.was?.moves ?? [])]), cut__ = cut_?.moves?.some((m) => !moved.has(m)) ? { ...cut_, moves: cut_.moves.map((m) => (moved.has(m) ? m : { ...m, ...mine })) } : cut_, cut = g.cut && g.cut !== old?.was && (!old?.cut || g.was === old.cut) && g.cut !== old?.cut ? { ...cut__!, ...mine } : cut__, old_ = new Set(old?.placed?.map((p) => p.id)), placed = g.placed?.some((p) => !old_.has(p.id)) ? g.placed.map((p) => (old_.has(p.id) ? p : { ...p, ...mine })) : g.placed; return tries === g.tries && cut === g.cut && placed === g.placed ? g : { ...g, tries, cut, ...(placed && { placed }) } }
  return { ...now, ...(now.notes && { notes: sign(now.notes) }), ...(now.prints && { prints: sign(now.prints) }), sheets: sign(now.sheets), outfits: sign(now.outfits), garments: sign(now.garments.map((g) => (was.garments.includes(g) ? g : garment(g)))) }
}

// --- what can be done to a book. Each gives a new book.
export const newId = () => Math.random().toString(36).slice(2, 10)
export const emptyBook = <I>(): Book<I> => ({ sheets: [], garments: [], outfits: [] })
/** the outfit a sketch belongs to */
export const outfitOf = <I>(b: Book<I>, sheet: string) => b.outfits.find((o) => o.sheets.includes(sheet))
/** the garments traced from an outfit's own sketches */
export const own = <I>(b: Book<I>, outfit: string) => { const o = b.outfits.find((x) => x.id === outfit); return o ? b.garments.filter((g) => o.sheets.includes(g.sheet)) : [] }
/** what an outfit's figure has on, from the skin out. Only what has a pattern can be worn. */
export const worn = <I>(b: Book<I>, outfit: string) => (b.outfits.find((o) => o.id === outfit)?.wears ?? []).flatMap((id) => b.garments.filter((g) => g.id === id && g.cut))
/** Whether there is something to see on an outfit's figure: it wears something, or a garment of its own is cut. Before that an outfit is only drawn, and its pages are the place to be. */
export const begun = <I>(b: Book<I>, outfit: string) => worn(b, outfit).length > 0 || own(b, outfit).some((g) => !!g.cut)
/** The pages of the notebook in order: each outfit after the one before it, with all its sketches. `n` is the place of this one, from 1. */
export function leaves<I>(b: Book<I>, sheet: string): { n: number; of: number; before?: string; after?: string } { const l = b.outfits.flatMap((o) => o.sheets), i = l.indexOf(sheet); return { n: i + 1, of: l.length, ...(i > 0 && { before: l[i - 1] }), ...(i >= 0 && i + 1 < l.length && { after: l[i + 1] }) } }
/** every outfit that wears a garment */
export const wornIn = <I>(b: Book<I>, garment: string) => b.outfits.filter((o) => o.wears.includes(garment))
const inOutfit = <I>(b: Book<I>, id: string, more: (o: Outfit) => Partial<Outfit>): Book<I> => ({ ...b, outfits: b.outfits.map((o) => (o.id === id ? { ...o, ...more(o) } : o)) })
/** A new sheet of paper. It begins an outfit of its own, or with `to` is one more sketch of an outfit there is. */
export function addSheet<I>(b: Book<I>, ink: I, lines: I, pose?: Pose, to?: string): { book: Book<I>; id: string; outfit: string } {
  const id = newId(), sheets = [...b.sheets, { id, ink, lines, ...(pose && { pose }) }]
  if (to && b.outfits.some((o) => o.id === to)) return { id, outfit: to, book: inOutfit({ ...b, sheets }, to, (o) => ({ sheets: [...o.sheets, id] })) }
  const outfit = newId(); return { id, outfit, book: { ...b, sheets, outfits: [...b.outfits, { id: outfit, name: `Outfit ${b.outfits.length + 1}`, sheets: [id], wears: [] }] } }
}
/** An outfit with no sketch: one to dress from what is already cut. */
export function addOutfit<I>(b: Book<I>, name?: string): { book: Book<I>; id: string } { const id = newId(); return { id, book: { ...b, outfits: [...b.outfits, { id, name: name || `Outfit ${b.outfits.length + 1}`, sheets: [], wears: [] }] } } }
export const nameOutfit = <I>(b: Book<I>, id: string, name: string): Book<I> => inOutfit(b, id, () => ({ name }))
/** Put a garment on an outfit's figure, at the usual place of its kind, or take it off. Any outfit may wear any garment that is cut. */
export function wear<I>(b: Book<I>, outfit: string, garment: string, on: boolean): Book<I> {
  const o = b.outfits.find((x) => x.id === outfit), g = b.garments.find((x) => x.id === garment); if (!o || !g || o.wears.includes(garment) === on) return b
  if (!on) return inOutfit(b, outfit, (o) => ({ wears: o.wears.filter((id) => id !== garment) }))
  const over = o.wears.findIndex((id) => rank(b.garments.find((x) => x.id === id)?.kind ?? g.kind) > rank(g.kind)); return inOutfit(b, outfit, (o) => ({ wears: over < 0 ? [...o.wears, garment] : o.wears.toSpliced(over, 0, garment) }))
}
/** Stand the figure of a sheet another way. For a sheet nothing is drawn on yet: a drawing belongs to the pose it was drawn in. */
export const poseSheet = <I>(b: Book<I>, id: string, pose?: Pose): Book<I> => ({ ...b, sheets: b.sheets.map((s) => (s.id === id ? { ...s, pose } : s)) })
/** Remember how a printed figure stands. One that was known already is told anew. The one told longest ago is forgotten when there are more than any notebook prints. */
export const knowFigure = <I>(b: Book<I>, f: Omit<Known<I>, 'id'>, was?: string): Book<I> => ({ ...b, figures: [...(b.figures ?? []).filter((x) => x.id !== was), { ...f, id: was ?? newId() }].slice(-MOST) })
/** Keep the page of paper some sheets were lifted from. */
export const addPaper = <I>(b: Book<I>, photo: I, sheets: string[]): Book<I> => ({ ...b, papers: [...(b.papers ?? []), { id: newId(), photo, sheets }] })
/** the page of paper a sheet was lifted from */
export const paperOf = <I>(b: Book<I>, sheet: string) => b.papers?.find((p) => p.sheets.includes(sheet))
export const inkSheet = <I>(b: Book<I>, id: string, ink: I, lines?: I): Book<I> => ({ ...b, sheets: b.sheets.map((s) => (s.id === id ? { ...s, ink, lines: lines ?? s.lines } : s)) })
export const edit = <I>(b: Book<I>, id: string, more: Partial<Garment<I>>): Book<I> => ({ ...b, garments: b.garments.map((g) => (g.id === id ? { ...g, ...more } : g)) })
/** Give a piece something of its own, or with nothing given make it as its garment again. A part of a piece has something also from what was given to the whole, so that goes too. */
export function dressPiece<I>(b: Book<I>, garment: string, key: string, more?: PieceMade): Book<I> {
  const all = b.garments.find((g) => g.id === garment)!.pieces ?? {}, from = key.includes('/') ? [...namesOfPiece(key).filter((k) => !k.includes('/')), key] : [key], pieces = more ? { ...all, [key]: { ...all[key], ...more } } : Object.fromEntries(Object.entries(all).filter(([k]) => !from.includes(k)))
  return edit(b, garment, { pieces: Object.keys(pieces).length ? pieces : undefined })
}
export const editTry = <I>(b: Book<I>, garment: string, id: string, more: Partial<Try<I>>): Book<I> => edit(b, garment, { tries: b.garments.find((g) => g.id === garment)!.tries.map((t) => (t.id === id ? { ...t, ...more } : t)) })
/** A garment traced off a sketch. It gets the next name of its kind and its first try. Nothing wears it until it is cut. */
export function addGarment<I>(b: Book<I>, sheet: string, kind: Kind, edge: Edge, made: Made, front: I, back: I, fit?: Fit): { book: Book<I>; id: string; first: string } {
  const id = newId(), first = newId(), n = b.garments.filter((g) => g.kind === kind).length
  return { id, first, book: { ...b, garments: [...b.garments, { id, name: `${kindName(kind)} ${n + 1}`, kind, sheet, tries: [{ id: first, n: 1, edge, ink: { front, back } }], made, ...(fit && { fit }) }] } }
}
/** A new sheet over a try. The edge comes along, the pencil marks stay behind. */
export function addTry<I>(b: Book<I>, garment: string, over: string, front: I, back: I): { book: Book<I>; id: string } {
  const g = b.garments.find((x) => x.id === garment)!, id = newId()
  return { id, book: edit(b, garment, { tries: [...g.tries, { id, n: g.tries.length + 1, edge: g.tries.find((t) => t.id === over)!.edge, ink: { front, back } }] }) }
}
/** The pattern, cut from a try. Cloth, dye and print come along, and the pattern before it is kept. The outfit it was traced in puts it on. */
export function cutPattern<I>(b: Book<I>, garment: string, from: string): Book<I> { const g = b.garments.find((x) => x.id === garment)!, t = g.tries.find((x) => x.id === from)!, home = outfitOf(b, g.sheet), next = edit(b, garment, { cut: { kind: g.kind, edge: t.edge, from, of: t.edge, sleeves: g.cut?.sleeves, ...(g.cut?.sleeve && { sleeve: g.cut.sleeve }), ...(g.makings && { makings: g.makings }), ...(g.cut?.seams && { seams: g.cut.seams }), ...(g.cut?.edging && { edging: g.cut.edging }), ...(g.cut?.moves && { moves: g.cut.moves }), ...(g.cut?.measures && { measures: g.cut.measures }) }, was: g.cut }); return home ? wear(next, home.id, garment, true) : next }
/** the pattern was cut from this try as it is now */
export const fresh = <I>(g: Garment<I>, t: Try<I>) => !!g.cut && g.cut.from === t.id && g.cut.of === t.edge
/** Back to the pattern before this one, which becomes the one before. */
export const swapCut = <I>(b: Book<I>, garment: string): Book<I> => { const g = b.garments.find((x) => x.id === garment)!; return edit(b, garment, { cut: g.was, was: g.cut, makings: g.was?.makings /* what is said of a garment is what its pattern is cut for */ }) }
/**
 * Take one change back out of a later book. Whatever that change made different is put as it was before it; what has changed elsewhere since stays.
 * It is done thing by thing and part by part: a garment's dye taken back leaves its shape, and one try taken back leaves the others.
 */
export function takeBack<I>(cur: Book<I>, was: Book<I>, now: Book<I>): Book<I> {
  if (cur === now) return was
  type Thing = { id: string }
  const part = <T extends object>(x: T, a: T, b: T): T => {
    const out = { ...x } as Record<string, unknown>
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const p = (a as Record<string, unknown>)[k], q = (b as Record<string, unknown>)[k], r = out[k]; if (p === q) continue; if (things(p) && things(q) && things(r)) out[k] = list(r, p, q); else if (k in a) out[k] = p; else delete out[k] }
    return out as T
  }
  const things = (v: unknown): v is Thing[] => Array.isArray(v) && v.every((x) => x && typeof x === 'object' && 'id' in x)
  const list = <T extends Thing>(c: readonly T[], w: readonly T[], n: readonly T[]): T[] => {
    if (w === n) return [...c]; const W = new Map(w.map((x) => [x.id, x])), N = new Map(n.map((x) => [x.id, x]))
    return [...c.flatMap((x) => { const a = W.get(x.id), b = N.get(x.id); return b && !a ? [] : !a || !b || a === b ? [x] : [part(x, a, b)] }), ...w.filter((x) => !N.has(x.id) && !c.some((y) => y.id === x.id))] // what the change added goes, what it took away comes back
  }
  const basket = list(cur.basket ?? [], was.basket ?? [], now.basket ?? []), notes = list(cur.notes ?? [], was.notes ?? [], now.notes ?? []).sort((x, y) => x.when - y.when), prints = list(cur.prints ?? [], was.prints ?? [], now.prints ?? []), hands = untold(cur.hands, was.hands, now.hands), figures = list(cur.figures ?? [], was.figures ?? [], now.figures ?? []), papers = list(cur.papers ?? [], was.papers ?? [], now.papers ?? [])
  return { sheets: list(cur.sheets, was.sheets, now.sheets), garments: list(cur.garments, was.garments, now.garments), outfits: list(cur.outfits, was.outfits, now.outfits), ...(basket.length && { basket }), ...(notes.length && { notes }), ...(prints.length && { prints }), ...(hands.length && { hands }), ...(figures.length && { figures }), ...(papers.length && { papers }) }
}
/** What goes over what: one garment of what is worn moves, counted from the outermost. Only this outfit changes. */
export function relayer<I>(b: Book<I>, outfit: string, from: number, to: number): Book<I> {
  const o = worn(b, outfit).toReversed().map((g) => g.id); if (!o[from] || to < 0 || to >= o.length || from === to) return b
  o.splice(to, 0, ...o.splice(from, 1)); return inOutfit(b, outfit, (x) => ({ wears: [...o.toReversed(), ...x.wears.filter((id) => !o.includes(id))] }))
}

/** Call a garment another kind of thing. Its pattern is that kind too, and a name it was given for its kind follows. The same book comes back if it is that kind already. */
export function setKind<I>(b: Book<I>, garment: string, kind: Kind): Book<I> {
  const g = b.garments.find((x) => x.id === garment); if (!g || g.kind === kind) return b
  const named = new RegExp(`^${kindName(g.kind)} \\d+$`).test(g.name), n = b.garments.filter((x) => x.kind === kind).length
  return edit(b, garment, { kind, ...(named && { name: `${kindName(kind)} ${n + 1}` }), ...(g.cut && { cut: { ...g.cut, kind } }), ...(g.was && { was: { ...g.was, kind } }) })
}

/** Paint for some pieces of a garment: each key's pixels are put in place of what that piece had. */
export const paintPieces = <I>(b: Book<I>, garment: string, paint: Record<string, I>): Book<I> => { const g = b.garments.find((x) => x.id === garment); return g ? edit(b, garment, { paint: { ...Object.fromEntries(Object.entries(g.paint ?? {}).filter(([k]) => !((wholeOf(k) ?? '') in paint))), ...paint } }) : b }

// --- seams of one's own
/** only the seams that can be read */
/** a hem that cannot be read is a plain one */
const edgingOf = (e?: Edging & Signed): { edging?: Edging & Signed } => { if (!e || typeof e.name !== 'string') return {}; try { return { edging: { name: e.name, ...readEdging(e, (why) => { throw new Error(why) }), ...signature(e) } } } catch { return {} } }
const measuresOf = (m: unknown): { measures?: Measured } => { const measures = readMeasured(m); return measures ? { measures } : {} }
/** the order moved edges are kept in: they do not depend on one another, so there is only one way to write them down */
export const byEdge = (a: Move, b: Move) => { const [p, q] = [a, b].map((m) => `${m.piece}/${m.edge}`); return p < q ? -1 : p > q ? 1 : 0 }
const isMove = (m: Move) => !!m && typeof m.piece === 'string' && typeof m.edge === 'string' && Array.isArray(m.pins) && m.pins.length > 0 && m.pins.length <= MOST_PINS && m.pins.every((p) => p && p.at >= 0 && p.at <= 1 && Array.isArray(p.by) && p.by.length === 2 && p.by.every((v) => Math.abs(v) <= FURTHEST))
const movesOf = (l: unknown): { moves?: (Move & Signed)[] } => { const good = Array.isArray(l) ? l.filter(isMove).map((m): Move & Signed => ({ piece: m.piece, edge: m.edge, pins: m.pins, ...signature(m) })) : []; return good.length ? { moves: good } : {} }
const seamsOf = (l: unknown): Seam[] => (Array.isArray(l) ? l.filter((s) => s && typeof s.id === 'string' && (s.side === 'front' || s.side === 'back') && Array.isArray(s.line) && s.line.length > 1 && s.line.every((p: unknown) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite))) : [])
/** Cut a seam of one's own into a garment's pattern. The edge stays as it is. */
export function addSeam<I>(b: Book<I>, garment: string, side: Seam['side'], line: Pt[]): { book: Book<I>; id: string } { const g = b.garments.find((x) => x.id === garment), id = newId(); return g?.cut ? { book: edit(b, garment, { cut: { ...g.cut, seams: [...(g.cut.seams ?? []), { id, side, line }] } }), id } : { book: b, id: '' } }
/** Take a seam of one's own out again. The same book comes back if the pattern has no such seam. */
export function takeSeam<I>(b: Book<I>, garment: string, id: string): Book<I> { const c = b.garments.find((x) => x.id === garment)?.cut; if (!c?.seams?.some((s) => s.id === id)) return b; const { seams, ...rest } = c, left = seams.filter((s) => s.id !== id); return edit(b, garment, { cut: left.length ? { ...rest, seams: left } : rest }) }

// --- prints put on once
const placedOf = (l: unknown, prints: readonly Print[]): { placed?: (Placed & Signed)[] } => { const good = readPlaced(l, (id) => prints.some((p) => p.id === id)).map(({ id, print, side, at, wide, turn, row, ...x }) => ({ id, print, side, at, wide, ...(turn && { turn }), ...(row && row > 1 && { row }), ...signature(x) })); return { placed: good.length ? good : undefined } }
/** The prints put on a garment once, all of them anew. */
export const setPlaced = <I>(b: Book<I>, garment: string, placed: (Placed & Signed)[]): Book<I> => { const g = b.garments.find((x) => x.id === garment); if (!g) return b; const { placed: _, ...rest } = g; return { ...b, garments: b.garments.map((x) => (x === g ? (placed.length ? { ...rest, placed } : rest) : x)) } }

// --- prints of the notebook's own
/** only the prints that can be read, and none that has the name of one in the library */
const printsOf = (l: unknown): OwnPrint[] => (Array.isArray(l) ? l : []).flatMap((p): OwnPrint[] => { if (!p || typeof p.id !== 'string' || !p.id || typeof p.name !== 'string' || PRINTS.some((q) => q.id === p.id)) return []; try { return [{ id: p.id, name: p.name, ...readPrint(p, (why) => { throw new Error(why) }), ...signature(p) }] } catch { return [] } })
export const addPrint = <I>(b: Book<I>, print: OwnPrint): Book<I> => ({ ...b, prints: [...(b.prints ?? []), print] })
export const changePrint = <I>(b: Book<I>, id: string, more: Partial<Print>): Book<I> => ({ ...b, prints: (b.prints ?? []).map((p) => (p.id === id ? { ...p, ...more } : p)) })
export const takePrint = <I>(b: Book<I>, id: string): Book<I> => { const { prints, ...rest } = b, left = (prints ?? []).filter((p) => p.id !== id); return left.length ? { ...rest, prints: left } : rest }
/** the garments that are printed with it, in whole or in part, the ones in the basket too */
export const printedWith = <I>(b: Book<I>, id: string): string[] => [...b.garments, ...(b.basket ?? []).flatMap((t) => (t.what === 'garment' ? [t.garment] : []))].filter((g) => g.made.print === id || Object.values(g.pieces ?? {}).some((m) => m.print === id) || g.placed?.some((p) => p.print === id)).map((g) => g.name)

// --- the basket
const put = <T>(l: readonly T[], at: number, x: T) => l.toSpliced(Math.min(Math.max(at, 0), l.length), 0, x)
const into = <I>(b: Book<I>, t: Thrown<I>): Book<I> => ({ ...b, basket: [t, ...(b.basket ?? [])] })
/**
 * Throw a sketch, a try, a garment or an outfit into the basket. The same book comes back if there is no such thing, or if it is a garment's only try.
 * A garment comes off every outfit that wears it. An outfit takes its sketches with it and leaves its garments. A sketch leaves the garments traced from it: those with a pattern stay in the wardrobe.
 */
export function throwAway<I>(b: Book<I>, what: Thrown<I>['what'], id: string): Book<I> {
  if (what === 'sketch') { const o = outfitOf(b, id); if (!o) return b; const at = o.sheets.indexOf(id); return into(inOutfit(b, o.id, (x) => ({ sheets: x.sheets.filter((s) => s !== id) })), { id, what, name: `${o.name}, sketch${at ? ` ${at + 1}` : ''}`, at, outfit: o.id }) }
  if (what === 'outfit') { const at = b.outfits.findIndex((o) => o.id === id); return at < 0 ? b : into({ ...b, outfits: b.outfits.toSpliced(at, 1) }, { id, what, name: b.outfits[at].name, at, outfit: b.outfits[at] }) }
  if (what === 'garment') { const at = b.garments.findIndex((g) => g.id === id); if (at < 0) return b; const worn = b.outfits.flatMap((o): [string, number][] => (o.wears.includes(id) ? [[o.id, o.wears.indexOf(id)]] : []))
    return into({ ...b, garments: b.garments.toSpliced(at, 1), outfits: b.outfits.map((o) => (o.wears.includes(id) ? { ...o, wears: o.wears.filter((x) => x !== id) } : o)) }, { id, what, name: b.garments[at].name, at, garment: b.garments[at], worn }) }
  const g = b.garments.find((x) => x.tries.some((t) => t.id === id)), at = g?.tries.findIndex((t) => t.id === id) ?? -1; if (!g || g.tries.length < 2) return b
  return into(edit(b, g.id, { tries: g.tries.toSpliced(at, 1) }), { id, what, name: `${g.name}, try ${g.tries[at].n}`, at, garment: g.id, try: g.tries[at] })
}
/** Why something in the basket cannot be taken out yet: what it belongs to lies in the basket too. Nothing if it can. */
export function held<I>(b: Book<I>, id: string): string | undefined {
  const t = b.basket?.find((x) => x.id === id), of = (x: string) => b.basket?.find((y) => y.id === x)?.name
  if (t?.what === 'sketch' && !b.outfits.some((o) => o.id === t.outfit)) return `Its outfit, ${of(t.outfit) ?? 'which is gone'}, is in the basket. Take that out first.`
  if (t?.what === 'try' && !b.garments.some((g) => g.id === t.garment)) return `Its garment, ${of(t.garment) ?? 'which is gone'}, is in the basket. Take that out first.`
}
/** Take something out of the basket: it is back where it was, and a garment is worn where it was worn. The same book comes back if it is not there or is held. */
export function takeOut<I>(b: Book<I>, id: string): Book<I> {
  const t = b.basket?.find((x) => x.id === id); if (!t || held(b, id)) return b
  const rest = b.basket!.filter((x) => x !== t), { basket: _, ...bare } = b, c: Book<I> = rest.length ? { ...b, basket: rest } : bare
  if (t.what === 'sketch') return inOutfit(c, t.outfit, (o) => ({ sheets: put(o.sheets, t.at, id) }))
  if (t.what === 'outfit') return { ...c, outfits: put(c.outfits, t.at, { ...t.outfit, wears: t.outfit.wears.filter((g) => c.garments.some((x) => x.id === g)) }) }
  if (t.what === 'garment') return { ...c, garments: put(c.garments, t.at, t.garment), outfits: c.outfits.map((o) => { const w = t.worn.find(([x]) => x === o.id); return w && !o.wears.includes(id) ? { ...o, wears: put(o.wears, w[1], id) } : o }) }
  return edit(c, t.garment, { tries: put(c.garments.find((g) => g.id === t.garment)!.tries, t.at, t.try) })
}
