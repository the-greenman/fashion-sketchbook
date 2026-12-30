import { curved, curvedPart } from './curve.ts'
import type { Pattern } from './garment.ts'
import { dense, dist, length, type Pt } from './geom.ts'
import { nearest } from './moved.ts'
import { halfOf, MIDDLE } from './half.ts'
import type { Book } from './book.ts'
import { madeOf, type Made } from './cloth.ts'
import { LIBRARY, type Cloth, type Print } from './library.ts'

/**
 * The finished pieces of a pattern as plain values: what someone cuts out of cloth and sews together, with nothing left to work out.
 * This is what is handed over to others (`docs/plan.md`, "For others to read"). The sketchbook itself never reads it back: its pieces follow from the pattern.
 */
/** One stretch of the outline that has a name. `to` is what it is sewn to: nothing, for a cuff or the top of a skirt. What no stretch covers is a free edge too: a neck, a hem, an opening. */
export interface NamedEdge { edge: string; line: Pt[]; long: number; /** a longer one is eased in. A dart is sewn to another edge of the same piece. */ to: { piece: string; edge: string }[] }
/** `key` names it among the pieces of its pattern. Metres, x to the right and y up, seen from the right side of the cloth, with the grain running up. */
export interface Finished { key: string; name: string; outlines: Pt[][]; edges: NamedEdge[]; /** where a pocket is sewn on to it. `only` says that its twin has none */ marked?: { line: Pt[]; only: boolean }[] }

const NEAR = 0.003 // metres: an edge lies on the outline if it is no further from it than this

/** The part of a line from share `a` to share `b` of its length. */
export function stretch(l: Pt[], a: number, b: number): Pt[] {
  const all = length(l), out: Pt[] = []; let far = 0; const from = a * all, to = b * all
  for (let k = 1; k < l.length; k++) { const p = l[k - 1], q = l[k], d = dist(p, q), at = (v: number): Pt => { const t = d ? (v - far) / d : 0; return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t] }
    if (far + d >= from && far <= to) { if (!out.length) out.push(at(Math.max(from, far))); out.push(at(Math.min(to, far + d))) } far += d }
  return out.filter((p, k) => !k || dist(p, out[k - 1]) > 1e-9)
}
/** how far along a line a point on it lies */
const upTo = (l: Pt[], q: Pt) => { let far = 0, best = 0, least = Infinity; for (let i = 1; i < l.length; i++) { const n = nearest([[l[i - 1], l[i]]], q); if (n.d < least) { least = n.d; best = far + dist(l[i - 1], n.p) } far += dist(l[i - 1], l[i]) } return best }
/** The runs of a line that lie on an outline, each at least a stitch long. */
const on = (l: Pt[], outlines: Pt[][]) => { const shut = outlines.map((o) => [...o, o[0]]), out: Pt[][] = []; let run: { p: Pt; d: number }[] = []
  // past a corner it is still near for a few steps, and no longer on it
  const end = () => { const k = run.map((q) => q.d < NEAR / 6), a = k.indexOf(true), l = (a < 0 ? run : run.slice(a, k.lastIndexOf(true) + 1)).map((q) => q.p); if (l.length > 1 && length(l) > 0.01) out.push(l); run = [] }
  for (const p of dense(l, 0.005)) { const { d } = nearest(shut, p); if (d < NEAR) run.push({ p, d }); else end() } end(); return out }

export function finished(p: Pattern): Finished[] {
  const cut = p.panels.filter((c) => c.lines.length), edges = p.edges?.(true) ?? [], whole = (key: string) => key.split('/')[0]
  /** the parts of a piece that a seam of one's own has parted */
  const parts = (piece: string) => cut.filter((c) => whole(c.key) === piece)
  const lies = cut.map((c) => edges.filter((e) => e.piece === whole(c.key) && !(halfOf(c.key) && e.edge.startsWith(`${MIDDLE}.`) && e.edge !== `${MIDDLE}.${halfOf(c.key)}`)).flatMap((e) => {
    // an edge a dart parts is two lines, and `kept` counts along both
    const all = e.line.reduce((s, l) => s + length(l), 0); let far = 0
    return e.line.flatMap((l) => { const n = length(l), a = Math.max(0, (e.kept[0] * all - far) / n), b = Math.min(1, (e.kept[1] * all - far) / n); const before = far; far += n; if (b <= a) return []; const s = stretch(l, a, b); return on(s, c.lines).map((line) => { const at = (before + a * n + upTo(s, line[0])) / all; return { e, line, at: [at, at + length(line) / all] as const } }) })
  }))
  return cut.map((c, i) => {
    const sewn = lies[i].map(({ e, line, at }): NamedEdge => ({ edge: e.edge, line, long: length(line), to: (e.sewnToAll ?? (e.sewnTo ? [e.sewnTo] : [])).flatMap((t) => { const all = cut.filter((_, j) => lies[j].some((x) => x.e.piece === t.piece && x.e.edge === t.edge)), beside = cut.filter((_, j) => lies[j].some((x) => x.e.piece === t.piece && x.e.edge === t.edge && Math.min(x.at[1], at[1]) - Math.max(x.at[0], at[0]) > 0.03)), has = all.length > 1 && beside.length ? beside : all /* the same share of the way along is the same place on both */; return has.map((h) => ({ piece: h.key, edge: t.edge })) }) }))
    // two parts of one piece lie on the same flat place: where their outlines meet is the seam of one's own between them
    const own = parts(whole(c.key)).filter((d) => d !== c && (halfOf(d.key) ?? halfOf(c.key)) === (halfOf(c.key) ?? halfOf(d.key)) /* two halves meet at a seam that has its name */).flatMap((d) => c.lines.flatMap((o) => on([...o, o[0]], d.lines)).map((line): NamedEdge => ({ edge: `cut.${d.key}`, line, long: length(line), to: [{ piece: d.key, edge: `cut.${c.key}` }] })))
    // the cloth has straight threads from point to point; what is cut out is drawn smoothly through the points
    const drawn = c.lines.map((l, i) => curved(l, c.ends?.[i])), round = (e: NamedEdge): NamedEdge => { const q = e.line[e.line.length >> 1], ds = c.lines.map((o) => nearest([[...o, o[0]]], q).d), k = ds.indexOf(Math.min(...ds)), line = curvedPart(c.lines[k], drawn[k], e.line, c.ends?.[k]); return { ...e, line, long: length(line) } }
    const marked = p.marked?.filter((m) => m.piece === c.key).map(({ line, only }) => ({ line, only })); return { key: c.key, name: c.name, outlines: drawn.map((d) => d.line), edges: [...sewn, ...own].map(round), ...(marked?.length && { marked }) }
  })
}

/** What goes along with a notebook that is handed over, so that whoever gets it needs neither our cutter nor our library. `pieces` is by garment; `parts` is what the notebook names of the library. */
export interface Handed { /** what is drawn on a piece and does not repeat. `ink` names the picture; `at` is where its top left corner lies on the flat piece */ pictures?: { garment: string; piece: string; name: string; ink: string; at: Pt; wide: number; tall: number }[]; pieces: Record<string, (Finished & { made: Pick<Made, 'cloth' | 'colour' | 'print'> })[]>; parts: { cloths: Cloth[]; prints: Print[]; sleeves: { id: string; name: string }[]; kinds: { id: string; name: string }[] } }
/** `cut` gives the pattern of a garment, or nothing where none fits. */
export function handed(b: Pick<Book<unknown>, 'garments' | 'basket'>, cut: (garment: string) => Pattern | undefined): Handed {
  const all = [...b.garments, ...(b.basket ?? []).flatMap((t) => (t.what === 'garment' ? [t.garment] : []))], pieces: Handed['pieces'] = {}
  for (const g of b.garments) { const p = g.cut && cut(g.id); if (p) pieces[g.id] = finished(p).map((f) => { const { cloth, colour, print } = madeOf(g.made, g.pieces, f.key); return { ...f, made: { cloth, colour, print } } }) }
  const made = all.flatMap((g) => [g.made, ...Object.values(g.pieces ?? {})]), named = <T extends { id: string }>(l: readonly T[], ids: (string | undefined)[]) => l.filter((x) => ids.includes(x.id)), name = ({ id, name }: { id: string; name: string }) => ({ id, name })
  return { pieces, parts: { cloths: named(LIBRARY.cloths, made.map((m) => m.cloth)), prints: named(LIBRARY.prints, [...made.map((m) => m.print), ...all.flatMap((g) => (g.placed ?? []).map((p) => p.print))]).filter((p) => p.marks.length), sleeves: named(LIBRARY.sleeves, all.flatMap((g) => [g.cut?.sleeve, g.was?.sleeve])).map(name), kinds: named(LIBRARY.kinds, all.map((g) => g.kind)).map(name) } }
}
/** A name that follows from what is in a file. The browser's own hashes are not there on a page without https, as a tablet on the home network has it, and nothing here has to be kept from anyone. */
export function calledBy(bytes: Uint8Array): string { let a = 0x811c9dc5, b = 0x9e3779b9; for (const v of bytes) { a = Math.imul(a ^ v, 0x01000193); b = Math.imul(b ^ v, 0x85ebca6b); b ^= b >>> 13 } return [a, b, bytes.length].map((v) => (v >>> 0).toString(16).padStart(8, '0')).join('') }
