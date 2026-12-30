import { LIBRARY, type Print } from './library.ts'
export type { Cloth, Print, PrintMark } from './library.ts'

/** What a garment is made of. Three choices that know nothing of each other, and how much of the sketch is seen over them, 0..1. */
export interface Made {
  cloth: string
  /** `drawing` keeps all the drawing's colours, as clean areas */
  colour: string
  print: string
  sketch: number
  /** somebody chose the colour, so it no longer follows the drawing */
  chosen?: true
}
/** What one piece of a garment has of its own. What it leaves out it has from its garment. */
export type PieceMade = Partial<Pick<Made, 'cloth' | 'colour' | 'print'>>
/** A piece and its twin are spoken of as one, unless one of them is named: `skirt.side-front` is both, `skirt.side-front.l` the one. */
export const twins = (key: string) => key.replace(/\.[lr](?=\/|$)/, '')
/** A piece by every name it can be given something under: the whole piece first, and then each part of it. */
export const namesOfPiece = (key: string) => key.split('/').flatMap((_, i, l) => { const k = l.slice(0, i + 1).join('/'); return [...new Set([twins(k), k])] })
/** What a piece is made of: its garment's cloth, dye and print, but for what was chosen for it and its twin, or for it alone. A part of a piece that a seam has cut in two has what the whole piece was given, until it is given something itself. */
export const madeOf = (made: Made, pieces: Record<string, PieceMade> | undefined, key: string): Made => namesOfPiece(key).reduce((m, k) => ({ ...m, ...pieces?.[k] }), made)
export const CLOTHS = LIBRARY.cloths, PRINTS = LIBRARY.prints
const find = <T extends { id: string }>(l: readonly T[], id: string) => { const x = l.find((i) => i.id === id); if (!x) throw new Error(`No such cloth or print: ${id}`); return x }
export const clothOf = (m: Made) => find(CLOTHS, m.cloth)
/** The print of something made: one of the library, or of those the notebook has of its own. One that is nowhere is no print. */
export const printOf = (m: Made, own: readonly Print[] = []): Print => own.find((p) => p.id === m.print) ?? PRINTS.find((p) => p.id === m.print) ?? find(PRINTS, PLAIN.print)
export const PLAIN: Made = { cloth: 'cotton', colour: '#ffffff', print: 'none', sketch: 0 }
