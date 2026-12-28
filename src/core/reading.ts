import * as B from './book.ts'
import { CLOTHS, madeOf, PRINTS, twins } from './cloth.ts'
import type { World } from './command.ts'
import { pinsOf, type Edge } from './edge.ts'

/**
 * The notebook as an assistant reads it: plain data and no pixels, every thing under the id a command takes.
 * Lengths are metres on the body: x from the middle, y up from the floor.
 */
type Book = B.Book<unknown>
const mm = (v: number) => Math.round(v * 1000) / 1000 + 0 // never minus nought
const what = (m: { cloth: string; colour: string; print: string }) => ({ cloth: m.cloth, colour: m.colour, print: m.print })
const pins = (e: Edge) => ({ alike: e.left === e.right, front: pinsOf(e, false).map((p) => ({ pin: p.id, half: p.half, x: mm(p.at[0]), y: mm(p.at[1]) })), back: pinsOf(e, true).filter((p) => p.free).map((p) => ({ pin: p.id, half: p.half, x: mm(p.at[0]), y: mm(p.at[1]) })) })

/** Everything there is, briefly: where to start. */
export function outline(b: Book) {
  return {
    outfits: b.sheets.map((s) => ({ id: s.id, name: s.name, garments: B.outfit(b, s.id).map((g) => g.id), worn: B.worn(b, s.id).toReversed().map((g) => g.id) })),
    garments: b.garments.map((g) => ({ id: g.id, name: g.name, kind: g.kind, outfit: g.sheet, made: what(g.made), tracings: g.tries.length, pattern: !!g.cut, worn: !!g.cut && g.worn })),
    choices: { cloths: CLOTHS.map((c) => c.id), prints: PRINTS.map((p) => p.id), colours: 'any, as #rrggbb' },
    notes: ['worn lists an outfit from the outermost garment in.', 'Read one garment for its pins and the pieces of its pattern.'],
  }
}
/** One garment in full: its tracings and its pattern with their pins, and what each piece of the pattern is made of. */
export function garment(b: Book, id: string, w: World) {
  const g = b.garments.find((x) => x.id === id); if (!g) return undefined
  return {
    id: g.id, name: g.name, kind: g.kind, outfit: g.sheet, worn: !!g.cut && g.worn, made: what(g.made),
    tracings: g.tries.map((t, i) => ({ id: t.id, number: t.n, newest: i === g.tries.length - 1, pins: pins(t.edge) })),
    pattern: g.cut ? {
      cutFrom: g.cut.from, tracingChangedSince: !g.tries.some((t) => B.fresh(g, t)), sleeves: g.cut.sleeves === undefined ? 'drawn' : g.cut.sleeves ? 'yes' : 'no', patternBefore: !!g.was, pins: pins(g.cut.edge),
      pieces: w.pieces(g).map((p) => ({ key: p.key, both: twins(p.key), name: p.name, ...(p.wide && { wide: mm(p.wide), tall: mm(p.tall!) }), made: what(madeOf(g.made, g.pieces, p.key)), own: g.pieces?.[p.key] ?? g.pieces?.[twins(p.key)] ?? null })),
    } : null,
  }
}
