import * as B from './book.ts'
import { CLOTHS, madeOf, PRINTS, twins } from './cloth.ts'
import type { World } from './command.ts'
import { EDGES } from './detail.ts'
import { pinsOf, type Edge } from './edge.ts'
import { noticed, type Fitting } from './hang.ts'
import { handsOn, TOPICS } from './hands.ts'
import { kindSaid } from './kind.ts'
import { sizesOf } from './measures.ts'
import { answersTo, notesOn, type Note } from './note.ts'

/**
 * The notebook as an assistant reads it: plain data and no pixels, every thing under the id a command takes.
 * Lengths are metres on the body: x from the middle, y up from the floor.
 */
type Book = B.Book<unknown>
export const mm = (v: number) => Math.round(v * 1000) / 1000 + 0 // never minus nought
const what = (m: { cloth: string; colour: string; print: string }) => ({ cloth: m.cloth, colour: m.colour, print: m.print })
const pins = (e: Edge) => ({ alike: e.left === e.right, front: pinsOf(e, false).map((p) => ({ pin: p.id, half: p.half, x: mm(p.at[0]), y: mm(p.at[1]), ...(p.alone && { alone: true }) })), back: pinsOf(e, true).filter((p) => p.free).map((p) => ({ pin: p.id, half: p.half, x: mm(p.at[0]), y: mm(p.at[1]) })) })

const who = (n: Note) => ({ by: n.by === 'assistant' ? 'assistant' : 'the person', written: new Date(n.when).toISOString() })
/** Who changed what of a thing since it was made, the last first. */
export const hands = (b: Book, id: string) => handsOn(b, id).map((h) => ({ what: TOPICS[h.topic], by: h.by ?? 'the person', last: new Date(h.when).toISOString(), times: h.times }))
/** The notes on a thing, what is wanted first, each with who wrote it and what was answered. */
export const notes = (b: Book, what: Note['about']['what'], id: string) => notesOn(b, what, id).map((n) => ({ id: n.id, kind: n.kind ?? 'note', text: n.text, ...(n.about.piece && { piece: n.about.piece }), ...(n.about.pin && { pin: n.about.pin.id, half: n.about.pin.half, side: n.about.pin.side }), ...who(n), answers: answersTo(b, n.id).map((a) => ({ id: a.id, text: a.text, ...who(a) })) }))
/** Everything there is, briefly: where to start. */
export function outline(b: Book) {
  return {
    outfits: b.outfits.map((o) => ({ id: o.id, name: o.name, sketches: o.sheets, garments: B.own(b, o.id).map((g) => g.id), worn: B.worn(b, o.id).toReversed().map((g) => g.id), notes: [...notes(b, 'outfit', o.id), ...o.sheets.flatMap((s) => notes(b, 'sketch', s).map((n) => ({ ...n, sketch: s })))] })),
    garments: b.garments.map((g) => ({ id: g.id, name: g.name, kind: g.kind, outfit: B.outfitOf(b, g.sheet)?.id ?? null, made: what(g.made), tracings: g.tries.length, pattern: !!g.cut, wornIn: B.wornIn(b, g.id).map((o) => o.id), notes: notesOn(b, 'garment', g.id).length })),
    basket: (b.basket ?? []).map((t) => ({ id: t.id, what: t.what, name: t.name, ...(B.held(b, t.id) && { held: B.held(b, t.id) }) })),
    choices: { cloths: CLOTHS.map((c) => c.id), prints: PRINTS.map((p) => p.id), ownPrints: (b.prints ?? []).map((p) => ({ id: p.id, name: p.name })), edges: EDGES.map((e) => e.id), colours: 'any, as #rrggbb' },
    howToRead: ['An outfit lists the garments traced from its own sketches, and what its figure wears, from the outermost in.', 'A garment with a pattern can be worn in any outfit. It is one garment: change it and it changes in each.', 'Read one garment for its pins and the pieces of its pattern.'],
  }
}
/** One print as it is drawn, in the form `new_print` takes. */
export const print = (b: Book, id: string) => { const own = b.prints?.find((p) => p.id === id), p = own ?? PRINTS.find((q) => q.id === id); return p && { id: p.id, name: p.name, own: !!own, times: p.times, marks: p.marks, ...(own && { printedOn: B.printedWith(b, id) }) } }
/** One garment in full: its tracings and its pattern with their pins, and what each piece of the pattern is made of. */
export function garment(b: Book, id: string, w: World) {
  const g = b.garments.find((x) => x.id === id); if (!g) return undefined; const home = B.outfitOf(b, g.sheet), { edges, unmoved, unsewn } = w.edges(g), fine = (v: number) => Math.round(v * 1000) / 1000
  return {
    id: g.id, name: g.name, kind: g.kind, outfit: home?.id ?? null, wornIn: B.wornIn(b, g.id).map((o) => o.id), made: what(g.made), ...(g.placed && { placedPrints: g.placed.map((p) => ({ id: p.id, print: p.print, side: p.side, x: mm(p.at[0]), y: mm(p.at[1]), wide: mm(p.wide), turn: p.turn ?? 0, row: p.row ?? 1, by: p.by ?? 'person' })) }), changedBy: hands(b, g.id), notes: notes(b, 'garment', g.id), notesOnOutfit: home ? notes(b, 'outfit', home.id) : [],
    tracings: g.tries.map((t, i) => ({ id: t.id, number: t.n, newest: i === g.tries.length - 1, pins: pins(t.edge) })),
    pattern: g.cut ? {
      cutFrom: g.cut.from, tracingChangedSince: !g.tries.some((t) => B.fresh(g, t)), sleeves: g.cut.sleeves === undefined ? 'drawn' : g.cut.sleeves ? 'yes' : 'no', patternBefore: !!g.was, hem: g.cut.edging ? { name: g.cut.edging.name, wide: g.cut.edging.wide, deep: g.cut.edging.deep, line: g.cut.edging.line } : 'plain', pins: pins(g.cut.edge), seams: (g.cut.seams ?? []).map((s) => ({ id: s.id, side: s.side, from: s.line[0].map(mm), to: s.line.at(-1)!.map(mm), ...(w.lays(g, s) && { notSewn: w.lays(g, s) }) })),
      movedEdges: (g.cut.moves ?? []).map((m) => ({ piece: m.piece, edge: m.edge, pins: m.pins.map((p) => [p.at, ...p.by]), by: m.by ?? 'person', ...(unmoved[`${m.piece}/${m.edge}`] && { notMoved: unmoved[`${m.piece}/${m.edge}`] }) })),
      piecesCutFor: g.cut.measures && w.sizes ? { ...Object.fromEntries(kindSaid(g.kind).measures.map((k) => [k, mm(sizesOf(g.cut!.measures, w.sizes!())[k])])), changed: Object.keys(g.cut.measures), ...(w.unsized?.(g) && { notCut: w.unsized(g) }) } : 'the figure',
      ...(unsewn && { notSewnOn: Object.values(unsewn) }),
      pieces: w.pieces(g).map((p) => ({ key: p.key, both: twins(p.key), name: p.name, ...(p.wide && { wide: mm(p.wide), tall: mm(p.tall!) }), edges: edges.filter((e) => e.piece === p.key).map((e) => ({ edge: e.edge, long: fine(e.long), from: e.from.map(mm), to: e.to.map(mm), ...(e.sewnTo && { sewnTo: `${e.sewnTo.piece}/${e.sewnTo.edge}`, thatIsLong: fine(e.sewnTo.long) }) })), made: what(madeOf(g.made, g.pieces, p.key)), own: g.pieces?.[p.key] ?? g.pieces?.[twins(p.key)] ?? null })),
    } : null,
  }
}
/** A fitting, rounded, with what stands out in it first. */
export const fitting = (f: Fitting) => {
  const pull = (p: { by: number; y: number }) => (p.by < 0.02 ? 0 : { by: Math.round(p.by * 100) / 100, y: mm(p.y) })
  return {
    noticed: noticed(f), round: f.levels.map((l) => ({ at: l.at, y: mm(l.y), ...(l.half && { half: l.half }), body: mm(l.body), clothAsCut: mm(l.cut), clothAsHung: mm(l.hung), ...(l.open && { open: true }) })),
    hem: Object.fromEntries(Object.entries(f.hem).filter(([, v]) => Number.isFinite(v)).map(([k, v]) => [k, mm(v)])), hemAsCut: mm(f.hemCut), ...(f.slipped !== undefined && { slippedDown: mm(f.slipped) }),
    pieces: f.pieces.map((p) => ({ key: p.key, pulledAcross: pull(p.across), pulledDown: pull(p.down) })), seams: f.seams.map((s) => ({ between: [s.a, s.b], edges: s.long.map(mm) })),
    howItWasMeasured: 'Alone, on the bare figure, standing still, in the cloth it is made of. Lengths in metres. Pulled 0.05 is a twentieth longer than cut. Open: the cloth does not go all the way round there, so compare nothing. The legs of the figure are taken a little thicker than they are. What hangs from the shoulders is kept from falling off, so this cannot tell whether a strap or a wide neck stays up, and a pull of less than a tenth near the shoulders may come from that.',
  }
}
