import type { Pt } from './geom.ts'
import type { Edge } from './garment.ts'
import { kindName, KINDS, rank, swaps, type Kind } from './kind.ts'
import type { Fabric } from './sim.ts'

/**
 * What a sketchbook is, as plain JSON. Three things are kept apart on purpose:
 *   Material: what cloth is (how it looks, how it moves). Knows no shape.
 *   Piece:    what was drawn (outline, seams, ink). Names no material.
 *   Page:     what is worn together. The only place a piece meets a material.
 * Pixels live outside the document, in a blob store, under the ids in `Piece.ink`.
 */
export interface Book { version: 2; materials: Material[]; pieces: Piece[]; pages: Page[]; /** how much of the walk the cloth feels as wind, 0..1 */ air?: number }
export const AIR = 0 // still, until the reader asks for wind; from about 0.2 legs start to come through skirts

export type Weave = 'plain' | 'stripe' | 'check' | 'dot' | 'knit'
export interface Material { id: string; name: string; color: string; weave: Weave; fabric: Fabric }

export interface Piece {
  id: string
  name: string
  kind: Kind
  /** Page metres, y up; closed lines. Usually one; a pair of boots has two. */
  outlines: Pt[][]
  /** Where it was drawn from, in radians round the figure. Left out, from the front. Its outlines and ink are as seen from there. */
  angle?: number
  /** Hand corrections to the guessed seams, as the nearest outline point. */
  edges?: { at: Pt; is: Edge }[]
  /** Blob ids. No `back` means the back looks like the front. */
  ink: { front: string; back?: string }
  /** The piece this was copied or cut from. */
  from?: string
  /** Since taken apart into other pieces, which stand for it in the wardrobe. */
  apart?: true
}

/**
 * How much of the pencil the cloth keeps. The drawing is always the source: `smooth` is worked out from it again
 * whenever it changes, and nothing done to the cloth writes back into it.
 *   drawn:  every mark, on the material
 *   smooth: the drawing's few colours as clean areas, in the material's weave
 *   plain:  the material alone
 */
export type Finish = 'drawn' | 'smooth' | 'plain'
/** `tint` replaces the material's own colour, for this wearing only. */
export interface Worn { piece: string; material: string; finish?: Finish; tint?: string }
/** `worn` runs from skin outwards. `loose` is ink not yet part of any piece. `angle` is how far round the figure is turned on it, which `loose` was drawn at. `aside` is loose ink waiting on other sides. */
export interface Page { id: string; name: string; worn: Worn[]; loose?: string; angle?: number; aside?: { angle: number; ink: string }[] }
/** The shortest way from one angle to another. */
export const between = (a = 0, b = 0) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))
/** Was it drawn from here? Then it lies flat on the page. */
export const isFlat = (p: Pick<Piece, 'angle'>, angle = 0) => between(p.angle, angle) < 0.005
/** Turn a page. Loose ink stays on the side it was drawn, and is there again when the page is turned back. */
export function turnPage(b: Book, page: string, angle: number): Book {
  const { loose, angle: was = 0, aside = [] } = pageOf(b, page), all = loose ? [...aside, { angle: was, ink: loose }] : aside, here = all.find((a) => between(a.angle, angle) < 0.005), rest = all.filter((a) => a !== here)
  return editPage(b, page, { angle: angle || undefined, loose: here?.ink, aside: rest.length ? rest : undefined })
}
/** Nearly the front, the back, a side, or the angle something was drawn at, is meant to be exactly that. */
export const settle = (angle: number, drawn: number[] = []) => [...drawn, 0, Math.PI, Math.PI / 2, -Math.PI / 2].find((x) => between(x, angle) < 0.12) ?? +angle.toFixed(3)

export const newId = () => crypto.randomUUID().slice(0, 8)
const byId = <T extends { id: string }>(list: T[], id: string): T => {
  const x = list.find((i) => i.id === id)
  if (!x) throw new Error(`No such id: ${id}`)
  return x
}
export const pieceOf = (b: Book, id: string) => byId(b.pieces, id)
export const pageOf = (b: Book, id: string) => byId(b.pages, id)
export const materialOf = (b: Book, id: string) => byId(b.materials, id)

const onPage = (b: Book, page: string, f: (w: Worn[]) => Worn[]): Book =>
  ({ ...b, pages: b.pages.map((p) => (p.id === page ? { ...p, worn: f(p.worn) } : p)) })

export const editPage = (b: Book, id: string, change: Partial<Omit<Page, 'id'>>): Book =>
  ({ ...b, pages: b.pages.map((p) => (p.id === id ? { ...p, ...change } : p)) })
export const addPage = (b: Book, page: Page): Book => ({ ...b, pages: [...b.pages, page] })
/** Put a new piece on a page: over everything of its kind or closer to the skin, under the rest. */
export const addPiece = (b: Book, page: string, piece: Piece, material: string): Book =>
  onPage({ ...b, pieces: [...b.pieces, piece] }, page, (w) => { const i = w.findLastIndex((x) => rank(pieceOf(b, x.piece).kind) <= rank(piece.kind)) + 1; return w.toSpliced(i, 0, { piece: piece.id, material }) })
/** Copy a piece onto a page. Ink ids are shared until someone draws on the copy: blobs are never rewritten, only replaced. */
export function clonePiece(b: Book, page: string, id: string, material: string, as = newId()): Book {
  const src = pieceOf(b, id)
  return addPiece(b, page, { ...src, id: as, from: id, apart: undefined }, material)
}
export const editPiece = (b: Book, id: string, change: Partial<Omit<Piece, 'id'>>): Book =>
  ({ ...b, pieces: b.pieces.map((p) => (p.id === id ? { ...p, ...change } : p)) })
/** Off the page, but the drawing stays in the book. */
export const takeOff = (b: Book, page: string, piece: string): Book => onPage(b, page, (w) => w.filter((x) => x.piece !== piece))
export const dress = (b: Book, page: string, piece: string, change: Partial<Omit<Worn, 'piece'>>): Book =>
  onPage(b, page, (w) => w.map((x) => (x.piece === piece ? { ...x, ...change } : x)))
/** Make one piece into several, which take its place, its layers and its material, sorted from the skin out. They share its ink unless given their own. */
export function splitPiece(b: Book, page: string, id: string, cuts: Pick<Piece, 'name' | 'kind' | 'outlines'>[] | Omit<Piece, 'id' | 'from'>[]): Book {
  const src = pieceOf(b, id), marked = editPiece(b, id, { apart: true }), parts = cuts.toSorted((a, c) => rank(a.kind) - rank(c.kind)).map((c): Piece => ({ ...src, ...c, id: newId(), from: id }))
  return onPage({ ...marked, pieces: [...marked.pieces, ...parts] }, page, (w) => w.flatMap((x) => (x.piece === id ? parts.map((p) => ({ ...x, piece: p.id })) : [x])))
}
/** The garment a piece was cut from, if it was: copies in between are passed over. */
export function cutFrom(b: Book, id: string): Piece | undefined {
  let p = b.pieces.find((x) => x.id === id)
  while (p?.from) { p = b.pieces.find((x) => x.id === p!.from); if (p?.apart) return p }
}
/** Take a cut back: the garment as it was before, where its parts were on this page. The parts stay in the wardrobe. */
export function putBack(b: Book, page: string, part: string): Book {
  const whole = cutFrom(b, part); if (!whole) return b
  const within = (id: string): boolean => { const w = cutFrom(b, id); return !!w && (w.id === whole.id || within(w.id)) }
  return onPage(editPiece(b, whole.id, { apart: undefined }), page, (w) => { const i = w.findIndex((x) => within(x.piece)); return w.flatMap((x, k) => (k === i ? [{ ...w.find((y) => y.piece === part)!, piece: whole.id }] : within(x.piece) || x.piece === whole.id ? [] : [x])) })
}
/** Move one step out (+1) or in (-1). */
export const relayer = (b: Book, page: string, piece: string, by: 1 | -1): Book => onPage(b, page, (w) => {
  const i = w.findIndex((x) => x.piece === piece), j = i + by
  if (i < 0 || j < 0 || j >= w.length) return w
  const out = [...w]; [out[i], out[j]] = [out[j], out[i]]
  return out
})
/** The same drawing, wherever it was copied to. */
const design = (p: Piece) => `${p.ink.front}|${p.ink.back ?? ''}|${JSON.stringify(p.outlines.map((o) => [o.length, o[0]]))}`
/** Everything there is to put on, once each. Copies nobody has changed, and wholes that were since taken apart, are left out. */
export function wardrobe(b: Book, page: string) {
  const worn = new Set(b.pages.flatMap((p) => p.worn.map((w) => w.piece))), seen = new Set<string>()
  const here = new Set(pageOf(b, page).worn.map((w) => design(pieceOf(b, w.piece))))
  return b.pieces.filter((p) => { const d = design(p); if (seen.has(d) || (p.apart && !worn.has(p.id))) return false; seen.add(d); return true })
    .map((piece) => ({ piece, on: here.has(design(piece)) }))
}
/** Tap in the wardrobe: put it on, instead of what it would replace unless `over`; or take it off again. The original stays as it was drawn. */
export function tryOn(b: Book, page: string, id: string, over = false, as = newId()): Book {
  const p = pieceOf(b, id), mine = pageOf(b, page).worn.find((w) => design(pieceOf(b, w.piece)) === design(p)); if (mine) return takeOff(b, page, mine.piece)
  const last = b.pages.flatMap((q) => q.worn).findLast((w) => w.piece === id), out = over ? [] : swaps(p.kind)
  const c = clonePiece(onPage(b, page, (w) => w.filter((x) => !out.includes(pieceOf(b, x.piece).kind))), page, id, last?.material ?? BARE, as)
  return last ? dress(c, page, as, { finish: last.finish, tint: last.tint }) : c
}
/** Every blob the book still needs. */
export const inkIds = (b: Book) => new Set([...b.pieces.flatMap((p) => [p.ink.front, p.ink.back]), ...b.pages.flatMap((p) => [p.loose, ...(p.aside ?? []).map((a) => a.ink)])].filter((x) => x !== undefined))

const mat = (id: string, name: string, color: string, weave: Weave, weight: number, stretch: number, stiffness: number, life: number): Material =>
  ({ id, name, color, weave, fabric: { weight, stretch, stiffness, life } })
/** As drawn: white cotton, so the ink keeps its own colours. */
export const BARE = 'cotton'
export const starterMaterials = (): Material[] => [
  mat(BARE, 'Cotton', '#ffffff', 'plain', 0.15, 0.15, 0.2, 0.6),
  mat('chiffon', 'Chiffon', '#ffd9e4', 'plain', 0.05, 0.2, 0.02, 0.95),
  mat('denim', 'Denim', '#7f9cc9', 'stripe', 0.4, 0.03, 0.65, 0.3),
  mat('jersey', 'Jersey', '#d8d3f0', 'knit', 0.2, 0.7, 0.05, 0.5),
  mat('wool', 'Wool check', '#e9c79b', 'check', 0.35, 0.1, 0.5, 0.35),
  mat('satin', 'Dotted satin', '#bfe6dc', 'dot', 0.12, 0.05, 0.05, 0.8),
]
export const emptyBook = (): Book => ({ version: 2, materials: starterMaterials(), pieces: [], pages: [{ id: newId(), name: 'First page', worn: [] }] })

/** Read a book from outside: refuses what it cannot trust, rather than half-loading it. */
export function parseBook(json: unknown): Book {
  const b = upgrade(json) as Book
  if (b?.version !== 2 || ![b.materials, b.pieces, b.pages].every(Array.isArray)) throw new Error('This is not a sketchbook file this version can read.')
  if (!b.pages.length) throw new Error('This sketchbook has no pages.')
  for (const p of b.pages) for (const w of p.worn) { pieceOf(b, w.piece); materialOf(b, w.material) }
  for (const p of b.pieces) if (!p.outlines?.length || p.outlines.some((o) => !(o?.length > 2)) || !p.ink?.front || rank(p.kind) < 0) throw new Error(`Piece "${p.name}" has no drawing.`)
  return b
}
/** Version 1 had one outline per piece, and said what it was only in its name. */
function upgrade(json: unknown): unknown {
  const b = json as { version: number; pieces: (Partial<Piece> & { outline?: Pt[]; name: string })[] }; if (b?.version !== 1 || !Array.isArray(b.pieces)) return json
  return { ...b, version: 2, pieces: b.pieces.map(({ outline, ...p }) => ({ ...p, outlines: [outline], kind: KINDS.find((k) => p.name.startsWith(k.name))?.id ?? 'dress' })) }
}
/** A name nobody else has yet: Skirt 1, Skirt 2. */
export const nameOf = (b: Book, kind: Kind, also: string[] = []) => { const has = new Set([...b.pieces.map((p) => p.name), ...also]); let n = 1; while (has.has(`${kindName(kind)} ${n}`)) n++; return `${kindName(kind)} ${n}` }
