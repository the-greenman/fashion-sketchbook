import type { Finished } from './finished.ts'
import { stretch } from './finished.ts'
import { length, type Pt } from './geom.ts'
import { HUNG, isBand, opensOf, saidOf, type Kind } from './kind.ts'
import type { Opening } from './library.ts'
import type { Sizes } from './measures.ts'
import { halfOf, MIDDLE } from './half.ts'

/**
 * Where a garment opens so that it can be put on, as it is found on its finished pieces: which edges stay open and how far. What was said about it comes first.
 * Where nothing was said and a waist is too narrow for what goes through it, the left side opens. The printed pattern and what is told about sewing both go by this.
 */
export interface Asked { name: string; kind: Kind; made?: Record<string, string>; /** the body it is cut for */ sizes: Sizes }
/** A stretch of an edge that stays open. `stop` is where it ends and the seam begins; nothing where it is open to its end. */
export interface Stretch { piece: string; edge: string; line: Pt[]; stop?: Pt }
export interface Opened extends Opening { /** somebody chose it */ said: boolean; /** how far it is open, in metres, above the waist and below it. A garment that is one with its waist has only the second */ above: number; below: number; /** open from one end of the garment to the other */ whole: boolean; on: Stretch[]; /** the same place on the other side of the garment, which is cut alike and sewn shut */ like: Stretch[] }

/** a seam under an opening is at least this long, or it holds nothing */
const LEAST = 0.05
/** as far as the left side opens above a waist and below it, and from the top of a skirt */
const SIDE = { above: 0.12, below: 0.15, hung: 0.18 }

/** The waist and what has to go through it, if that is wider. */
export function narrow(pieces: readonly Finished[], o: Asked): { waist: number; over: number } | undefined {
  if (saidOf(o.kind, o.made).front === 'open') return
  const hung = HUNG.includes(o.kind), sewn = pieces.some((p) => p.key.startsWith('bodice')) && pieces.some((p) => p.key.startsWith('skirt')); if (!hung && !sewn) return
  const waist = pieces.filter((p) => (hung ? !isBand(o.kind)(p.key) : p.key.startsWith('bodice'))).flatMap((p) => p.edges).filter((e) => /^waist(\.[lr])?(#\d+)?$/.test(e.edge)).reduce((s, e) => s + e.long, 0), over = hung ? o.sizes.hip : o.sizes.bust
  return waist && waist < over + 0.04 ? { waist, over } : undefined
}

interface Way { piece: string; edge: string; line: Pt[] }
/** The edges that are meant, on every piece, each running down, or up from its lower end, and one after another as they lie. */
const ways = (pieces: readonly Finished[], is: (p: Finished, edge: string) => boolean, up = false): Way[] => pieces.flatMap((p) => p.edges.filter((e) => is(p, e.edge)).map((e) => ({ piece: p.key, edge: e.edge, line: e.line[0][1] < e.line.at(-1)![1] === up ? e.line : e.line.toReversed() }))).sort((a, b) => (up ? a.line[0][1] - b.line[0][1] : b.line[0][1] - a.line[0][1]))
const all = (l: Way[]) => l.reduce((s, w) => s + length(w.line), 0)
/** As much of them as is open, from where they begin. */
const take = (l: Way[], far: number): Stretch[] => l.flatMap((w): Stretch[] => { const n = length(w.line), a = Math.min(far, n); far -= a; if (a < 0.001) return []; if (n - a < 0.001) return [w]; const line = stretch(w.line, 0, a / n); return [{ ...w, line, stop: line.at(-1)! }] })
/** the same on each half or leg by itself */
const each = (l: Way[], f: (l: Way[]) => Stretch[]) => { const by = new Map<string, Way[]>(); for (const w of l) { const k = halfOf(w.piece) ?? /\.([lr])(?=\/|$)/.exec(w.piece)?.[1] ?? ''; by.set(k, [...(by.get(k) ?? []), w]) } return [...by.values()].flatMap(f) }
const swap = (k: string) => k.replace(/\.([lr])(?=\/|$)/g, (_, s) => (s === 'l' ? '.r' : '.l'))

/** What opens in the middle of the front or the back; nothing if the pattern has no seam there, or one that is too short. */
function amid(pieces: readonly Finished[], { at, long }: Opening): Pick<Opened, 'above' | 'below' | 'whole' | 'on'> | undefined {
  const of = (r: RegExp) => ways(pieces, (p, e) => r.test(p.key) && (halfOf(p.key) ? e === `${MIDDLE}.${halfOf(p.key)}` : p.key.startsWith('leg') && e === MIDDLE)), one = (l: Way[]) => l.filter((w) => (halfOf(w.piece) ?? (/\.r(\/|$)/.test(w.piece) ? 'r' : 'l')) === 'r')
  const top = of(new RegExp(`^bodice\\.${at}/`)), low = of(new RegExp(`^(skirt|leg)\\.${at}(\\.[lr]$|/)`)), a = all(one(top)), b = all(one(low)); if (!(a + b)) return
  const far = long === undefined || long > a + b - LEAST ? (long === undefined || low.every((w) => !w.piece.startsWith('leg')) ? a + b : a + b - LEAST) : long; if (far < 0.08) return
  const above = Math.min(a, far), below = far - above; return { above, below, whole: far > a + b - 0.001, on: [...each(top, (l) => take(l, above)), ...each(low, (l) => take(l, below))] }
}
/** What opens down the left side, where the front meets the back. */
function beside(pieces: readonly Finished[], hung: boolean, long = SIDE.hung): Pick<Opened, 'above' | 'below' | 'whole' | 'on'> | undefined {
  const part = (key: string) => pieces.find((p) => p.key === key), left = (k: string) => /\.l(?=\/|$)/.test(k.replace(`/${MIDDLE}.l`, '').replace(`/${MIDDLE}.r`, ''))
  const low = ways(pieces, (p, e) => (e === 'outseam' && left(p.key)) || (p.key.startsWith('skirt') && e.startsWith('seam') && left(p.key) && !!p.edges.find((x) => x.edge === e)?.to.some((t) => part(t.piece) && /front/.test(p.key) !== /front/.test(t.piece)))), top = hung ? [] : ways(pieces, (p, e) => p.key.startsWith('bodice') && e === 'side.l', true)
  const by = (l: Way[], far: number) => { const s = new Map<string, Way[]>(); for (const w of l) s.set(w.piece, [...(s.get(w.piece) ?? []), w]); return [...s.values()].flatMap((x) => take(x, far)) }, below = hung ? long : SIDE.below, on = [...by(top, SIDE.above), ...by(low, below)]
  return on.length ? { above: top.length ? SIDE.above : 0, below: low.length ? below : 0, whole: false, on } : undefined
}

export interface Openings { open: Opened[]; /** what was said, and there is no place for it on this pattern */ only: Opening[]; /** a waist that nothing goes through unless it opens */ narrow?: { waist: number; over: number } }
export function openings(pieces: readonly Finished[], o: Asked): Openings {
  const open: Opened[] = [], only: Opening[] = [], tight = narrow(pieces, o), hung = HUNG.includes(o.kind)
  const add = (w: Opening, said: boolean) => { const f = w.at === 'side' ? beside(pieces, hung, w.long) : amid(pieces, w); if (!f) return only.push(w)
    // what lies on the other side of the garment is cut alike, so that one paper piece serves for both
    const like = w.at !== 'side' ? [] : f.on.flatMap((s): Stretch[] => { const key = swap(s.piece), edge = swap(s.edge); if (key === s.piece) return []; const p = pieces.find((x) => x.key === key); if (!p) return []; const l = ways([p], (_, e) => e === edge, s.piece.startsWith('bodice')); return take(l, s.piece.startsWith('bodice') ? f.above : f.below) }); open.push({ ...w, said, ...f, like }) }
  for (const w of opensOf(o.kind, o.made)) add(w, true)
  // the opening has to pass the waist, or nobody gets into it
  if (tight && !open.some((x) => x.below >= LEAST || x.whole)) add({ at: 'side', with: 'zip' }, false)
  return { open, only: only.filter((w) => opensOf(o.kind, o.made).some((x) => x.at === w.at)), ...(tight && { narrow: tight }) }
}

/** What an opening asks for on a paper piece. `zip`: wider to spare. `strip`: cloth that goes on past the middle and is folded back, for buttons. `fly`: a flap cut in one with the leg. `end`: the end of a band, where the one goes over the other. */
export interface Gap { piece: string; line: Pt[]; stop?: Pt; as: 'zip' | 'strip' | 'fly' | 'end'; /** written where it stops */ says?: string }
export function gaps(pieces: readonly Finished[], { open }: Openings, kind: Kind): Gap[] {
  const band = isBand(kind); return open.flatMap((w): Gap[] => {
    const as = (piece: string): Gap['as'] => (piece.startsWith('leg') && w.at !== 'side' ? 'fly' : w.with === 'buttons' ? 'strip' : 'zip'), says = w.with === 'zip' ? 'zip to here' : 'open to here'
    const ends = HUNG.includes(kind) ? pieces.filter((p) => band(p.key)).flatMap((p) => p.edges.filter((e) => (w.at === 'side' ? e.edge === 'side.l' : e.edge === 'opening' && p.key.includes(`.${w.at}.`))).map((e): Gap => ({ piece: p.key, line: e.line, as: 'end' }))) : []
    return [...[...w.on, ...w.like].map((s): Gap => ({ piece: s.piece, line: s.line, stop: s.stop, as: as(s.piece), ...(s.stop && { says }) })), ...ends]
  })
}
