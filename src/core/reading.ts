import * as B from './book.ts'
import { CLOTHS, madeOf, PRINTS, twins } from './cloth.ts'
import type { World } from './command.ts'
import { pinsOf, type Edge } from './edge.ts'

/**
 * The notebook as an assistant reads it: plain data and no pixels, every thing under the id a command takes.
 * Lengths are metres on the body: x from the middle, y up from the floor.
 */
type Book = B.Book<unknown>
export const mm = (v: number) => Math.round(v * 1000) / 1000 + 0 // never minus nought
const what = (m: { cloth: string; colour: string; print: string }) => ({ cloth: m.cloth, colour: m.colour, print: m.print })
const pins = (e: Edge) => ({ alike: e.left === e.right, front: pinsOf(e, false).map((p) => ({ pin: p.id, half: p.half, x: mm(p.at[0]), y: mm(p.at[1]) })), back: pinsOf(e, true).filter((p) => p.free).map((p) => ({ pin: p.id, half: p.half, x: mm(p.at[0]), y: mm(p.at[1]) })) })

/** Everything there is, briefly: where to start. */
export function outline(b: Book) {
  return {
    outfits: b.outfits.map((o) => ({ id: o.id, name: o.name, sketches: o.sheets, garments: B.own(b, o.id).map((g) => g.id), worn: B.worn(b, o.id).toReversed().map((g) => g.id) })),
    garments: b.garments.map((g) => ({ id: g.id, name: g.name, kind: g.kind, outfit: B.outfitOf(b, g.sheet)?.id ?? null, made: what(g.made), tracings: g.tries.length, pattern: !!g.cut, wornIn: B.wornIn(b, g.id).map((o) => o.id) })),
    basket: (b.basket ?? []).map((t) => ({ id: t.id, what: t.what, name: t.name, ...(B.held(b, t.id) && { held: B.held(b, t.id) }) })),
    choices: { cloths: CLOTHS.map((c) => c.id), prints: PRINTS.map((p) => p.id), colours: 'any, as #rrggbb' },
    notes: ['An outfit lists the garments traced from its own sketches, and what its figure wears, from the outermost in.', 'A garment with a pattern can be worn in any outfit. It is one garment: change it and it changes in each.', 'Read one garment for its pins and the pieces of its pattern.'],
  }
}
/** One garment in full: its tracings and its pattern with their pins, and what each piece of the pattern is made of. */
export function garment(b: Book, id: string, w: World) {
  const g = b.garments.find((x) => x.id === id); if (!g) return undefined
  return {
    id: g.id, name: g.name, kind: g.kind, outfit: B.outfitOf(b, g.sheet)?.id ?? null, wornIn: B.wornIn(b, g.id).map((o) => o.id), made: what(g.made),
    tracings: g.tries.map((t, i) => ({ id: t.id, number: t.n, newest: i === g.tries.length - 1, pins: pins(t.edge) })),
    pattern: g.cut ? {
      cutFrom: g.cut.from, tracingChangedSince: !g.tries.some((t) => B.fresh(g, t)), sleeves: g.cut.sleeves === undefined ? 'drawn' : g.cut.sleeves ? 'yes' : 'no', patternBefore: !!g.was, pins: pins(g.cut.edge), seams: (g.cut.seams ?? []).map((s) => ({ id: s.id, side: s.side, from: s.line[0].map(mm), to: s.line.at(-1)!.map(mm), ...(w.lays(g, s) && { notSewn: w.lays(g, s) }) })),
      pieces: w.pieces(g).map((p) => ({ key: p.key, both: twins(p.key), name: p.name, ...(p.wide && { wide: mm(p.wide), tall: mm(p.tall!) }), made: what(madeOf(g.made, g.pieces, p.key)), own: g.pieces?.[p.key] ?? g.pieces?.[twins(p.key)] ?? null })),
    } : null,
  }
}
