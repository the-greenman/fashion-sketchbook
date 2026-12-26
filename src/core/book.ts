import type { Pt } from './geom.ts'
import type { Edge } from './garment.ts'
import type { Fabric } from './sim.ts'

/**
 * What a sketchbook is, as plain JSON. Three things are kept apart on purpose:
 *   Material: what cloth is (how it looks, how it moves). Knows no shape.
 *   Piece:    what was drawn (outline, seams, ink). Names no material.
 *   Page:     what is worn together. The only place a piece meets a material.
 * Pixels live outside the document, in a blob store, under the ids in `Piece.ink`.
 */
export interface Book { version: 1; materials: Material[]; pieces: Piece[]; pages: Page[] }

export type Weave = 'plain' | 'stripe' | 'check' | 'dot' | 'knit'
export interface Material { id: string; name: string; color: string; weave: Weave; fabric: Fabric }

export interface Piece {
  id: string
  name: string
  /** Page metres, y up; one closed line. */
  outline: Pt[]
  /** Hand corrections to the guessed seams, as the nearest outline point. */
  edges?: { at: Pt; is: Edge }[]
  /** Blob ids. No `back` means the back looks like the front. */
  ink: { front: string; back?: string }
  /** The piece this was copied or cut from. */
  from?: string
}

/**
 * How much of the pencil the cloth keeps. The drawing is always the source: `smooth` is worked out from it again
 * whenever it changes, and nothing done to the cloth writes back into it.
 *   drawn:  every mark, on the material
 *   smooth: the drawing's few colours as clean areas, in the material's weave
 *   plain:  the material alone
 */
export type Finish = 'drawn' | 'smooth' | 'plain'
export interface Worn { piece: string; material: string; finish?: Finish }
/** `worn` runs from skin outwards. `loose` is ink not yet part of any piece. */
export interface Page { id: string; name: string; worn: Worn[]; loose?: string }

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
/** Put a new piece on a page, outermost. */
export const addPiece = (b: Book, page: string, piece: Piece, material: string): Book =>
  onPage({ ...b, pieces: [...b.pieces, piece] }, page, (w) => [...w, { piece: piece.id, material }])
/** Copy a piece onto a page. Ink ids are shared until someone draws on the copy: blobs are never rewritten, only replaced. */
export function clonePiece(b: Book, page: string, id: string, material: string, as = newId()): Book {
  const src = pieceOf(b, id)
  return addPiece(b, page, { ...src, id: as, from: id }, material)
}
export const editPiece = (b: Book, id: string, change: Partial<Omit<Piece, 'id'>>): Book =>
  ({ ...b, pieces: b.pieces.map((p) => (p.id === id ? { ...p, ...change } : p)) })
/** Off the page, but the drawing stays in the book. */
export const takeOff = (b: Book, page: string, piece: string): Book => onPage(b, page, (w) => w.filter((x) => x.piece !== piece))
export const dress = (b: Book, page: string, piece: string, change: Partial<Omit<Worn, 'piece'>>): Book =>
  onPage(b, page, (w) => w.map((x) => (x.piece === piece ? { ...x, ...change } : x)))
/** Cut one piece into several, which take its place, its layer and its material. The parts share its ink; only the outlines differ. */
export function splitPiece(b: Book, page: string, id: string, cuts: { name: string; outline: Pt[] }[]): Book {
  const src = pieceOf(b, id), parts = cuts.map((c): Piece => ({ ...src, ...c, id: newId(), from: id }))
  return onPage({ ...b, pieces: [...b.pieces, ...parts] }, page, (w) => w.flatMap((x) => (x.piece === id ? parts.map((p) => ({ ...x, piece: p.id })) : [x])))
}
/** Move one step out (+1) or in (-1). */
export const relayer = (b: Book, page: string, piece: string, by: 1 | -1): Book => onPage(b, page, (w) => {
  const i = w.findIndex((x) => x.piece === piece), j = i + by
  if (i < 0 || j < 0 || j >= w.length) return w
  const out = [...w]; [out[i], out[j]] = [out[j], out[i]]
  return out
})
/** Every blob the book still needs. */
export const inkIds = (b: Book) => new Set([...b.pieces.flatMap((p) => [p.ink.front, p.ink.back]), ...b.pages.map((p) => p.loose)].filter((x) => x !== undefined))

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
export const emptyBook = (): Book => ({ version: 1, materials: starterMaterials(), pieces: [], pages: [{ id: newId(), name: 'First page', worn: [] }] })

/** Read a book from outside: refuses what it cannot trust, rather than half-loading it. */
export function parseBook(json: unknown): Book {
  const b = json as Book
  if (b?.version !== 1 || ![b.materials, b.pieces, b.pages].every(Array.isArray)) throw new Error('This is not a sketchbook file this version can read.')
  if (!b.pages.length) throw new Error('This sketchbook has no pages.')
  for (const p of b.pages) for (const w of p.worn) { pieceOf(b, w.piece); materialOf(b, w.material) }
  for (const p of b.pieces) if (!(p.outline?.length > 2) || !p.ink?.front) throw new Error(`Piece "${p.name}" has no drawing.`)
  return b
}
