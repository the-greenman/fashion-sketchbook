import type { EdgeOf } from '../core/garment.ts'
import { dist, inside as within, length, type Pt } from '../core/geom.ts'
import { alongAt, cm, dragged, edgeName, foreseen, forTheOther, meets, MOST_PINS, nearest, pinsOn, samePins, type Move, type MovePin } from '../core/moved.ts'
import type { Piece } from '../core/pieces.ts'
import type { Window } from '../core/window.ts'

type Named = { piece: string; edge: string }
const same = (a?: Named, b?: Named) => !!a && !!b && a.piece === b.piece && a.edge === b.edge
/** An edge where it lies on the sheet of pieces, in metres, y down. */
export interface Laid { e: EdgeOf; name: string; lines: Pt[][]; /** its length, and a place beside it to say it, `out` pointing away from the cloth */ label: { at: Pt; out: Pt; text: string } }
export interface Chosen extends Laid { heads: { at: Pt; along: number; picked: boolean; end: boolean }[]; /** it is not as it was drafted */ moved: boolean; says: string }
/** What there is to work on: the pieces as they lie, their edges, those moved so far, and whether both sides of the body move at once. */
export interface Bench { laid: { pieces: (Piece & { key: string })[] }; edges: EdgeOf[]; moves: Move[]; pair: boolean }

/** The edges of the cut pieces under Pins (I69): which one is chosen, its pins, and what a touch on the sheet does to them. No markup, and no change to the notebook but by `put`. */
export class CutEdges {
  /** the edge that was tapped, by the names a command takes */
  on = $state.raw<Named>()
  /** pins put in and not dragged so far, and the pin that was tapped: how far along the edge each is */
  private more = $state.raw<number[]>([]); private tapped = $state<number>(); private drag = $state.raw<{ pin: number; by: Pt }>()
  private taken?: { from: Pt; reach: number; pin?: number; /** on the pin itself, and not only near it */ on?: boolean; strayed?: true }
  constructor(private bench: () => Bench | undefined, /** change an edge; without pins it goes back to where it was drafted */ private put: (e: Named, pins?: MovePin[]) => boolean, private say: (text: string) => void, /** a tap that is on no edge */ private elsewhere: (at: Pt) => void) {}
  letGo() { this.on = undefined; this.more = []; this.tapped = undefined; this.taken = undefined; this.drag = undefined }
  /** Choose an edge; the same again lets go of it. */
  choose(e: Named) { const was = this.on; this.letGo(); if (!same(was, e)) this.on = { piece: e.piece, edge: e.edge } }

  private readonly at = $derived.by(() => { const b = this.bench(); return b && { ...b, all: b.edges.map((e) => this.lay(b, e)), saved: (e: Named) => b.moves.find((m) => same(m, e))?.pins ?? [] } })
  private parts(b: Bench, piece: string) { return b.laid.pieces.filter((p) => p.key === piece || p.key.startsWith(piece + '/')) } // the scissors may have cut it in two
  private name(b: Bench, e: Named & { sewnTo?: Named }) { const of = (k?: string) => (k ? this.parts(b, k)[0]?.name.replace(/, part \d+$/, '') : undefined); return `${of(e.piece) ?? 'Piece'}: ${edgeName(e.edge, of(e.sewnTo?.piece))}` }
  /** where a flat place of a piece lies on the sheet: on the part of it that it touches */
  private spot(b: Bench, piece: string, q: Pt): Pt { let best: Pt = [0, 0], d = Infinity; for (const p of this.parts(b, piece)) { const at: Pt = [p.off[0] + q[0], p.off[1] - q[1]], far = nearest(p.lines, at).d; if (far < d) { d = far; best = at } } return best }
  /** what is left of an edge, on the sheet: broken where a dart or the scissors part it */
  private run(b: Bench, e: EdgeOf, line: Pt[][]): Pt[][] {
    const all = line.reduce((s, r) => s + length(r), 0), out: Pt[][] = []; let far = 0
    for (const r of line) { let now: Pt[] = []; const end = () => { if (now.length > 1) out.push(now); now = [] }
      r.forEach((q, i) => { const step = i ? dist(q, r[i - 1]) : 0; far += step; const t = far / all; if (t < e.kept[0] - 0.01 || t > e.kept[1] + 0.01) return end(); const p = this.spot(b, e.piece, q); if (now.length && Math.abs(dist(p, now.at(-1)!) - step) > 0.004) end(); now.push(p) }); end() }
    return out
  }
  /** Any edge of these pieces where it lies on the sheet, also one that has no pins. */
  lies(b: Pick<Bench, 'laid'>, e: EdgeOf): Laid { return this.lay({ edges: [], moves: [], pair: false, ...b }, e) }
  private lay(b: Bench, e: EdgeOf, line = e.line, long = e.long): Laid { const lines = this.run(b, e, line), l = lines.toSorted((x, y) => length(y) - length(x))[0] ?? [[0, 0]]; return { e, name: this.name(b, e), lines, label: { at: l[l.length >> 1], out: [e.out[0], -e.out[1]], text: cm(long) } } }

  /** every edge but the chosen one and the one it is sewn to */
  readonly quiet = $derived.by((): Laid[] => (this.at?.all ?? []).filter((x) => !same(x.e, this.on) && x !== this.mate))
  /** The chosen edge, as it runs under the pin that is being dragged. */
  readonly chosen = $derived.by((): Chosen | undefined => {
    const b = this.at, e = b?.edges.find((x) => same(x, this.on)); if (!b || !e) return
    const saved = b.saved(e), pins = pinsOn(e, saved, this.more), drag = this.drag, next = drag && dragged(pins, drag.pin, drag.by), seen = next ? foreseen(e, saved, next) : e
    const heads = pins.map((p, i) => ({ along: p.at, end: p.end, picked: this.tapped === p.at, at: this.spot(b, e.piece, next && i === drag!.pin ? [p.p[0] + next[i].by[0] - p.by[0], p.p[1] + next[i].by[1] - p.by[1]] : p.p) }))
    return { ...this.lay(b, e, seen.line, seen.long), heads, moved: saved.length > 0, says: e.sewnTo ? meets(seen.long, e.sewnTo.long) : 'It is sewn to nothing.' }
  })
  /** the edge the chosen one is sewn to */
  readonly mate = $derived.by((): Laid | undefined => { const b = this.at, to = b?.edges.find((x) => same(x, this.on))?.sewnTo; return to && b.all.find((x) => same(x.e, to)) })
  /** The lengths of the chosen edge and of the one it is sewn to, each beside its edge: in what is seen of the sheet, and clear of the pins, the two edges and each other as far as there is room. An edge that is not to be seen says nothing. `dot` is one pixel, in metres. */
  labels(dot: number, seen: Window): { of: Laid; at: Pt; text: string }[] {
    const c = this.chosen, two = [c, this.mate].filter((x) => !!x), W = 26 * dot, H = 10 * dot, put: { of: Laid; at: Pt; text: string }[] = [], inside = (q: Pt, x = 0, y = 0) => q[0] >= seen.x + x && q[0] <= seen.x + seen.w - x && q[1] >= seen.y + y && q[1] <= seen.y + seen.h - y
    const full = [...(c?.heads.map((p) => ({ at: p.at, r: 9 * dot, much: 6 })) ?? []), ...two.flatMap((x) => x.lines.flatMap((l) => l.slice(1).flatMap((b, i) => [0, 0.25, 0.5, 0.75, 1].map((u) => ({ at: [l[i][0] + (b[0] - l[i][0]) * u, l[i][1] + (b[1] - l[i][1]) * u] as Pt, r: 3 * dot, much: 1 })))))]
    for (const of of two) {
      const { label } = of, run = of.lines.flatMap((l) => l.slice(1).flatMap((b, i) => [0.25, 0.5, 0.75, 1].map((u): Pt => [l[i][0] + (b[0] - l[i][0]) * u, l[i][1] + (b[1] - l[i][1]) * u]))).filter((q) => inside(q)), from = inside(label.at) ? label.at : run[run.length >> 1]; if (!from) continue
      let best: Pt = from, least = Infinity; const way = Math.atan2(label.out[1], label.out[0])
      for (const far of [30, 42, 56, 72, 90]) for (const turn of [0, 1, -1, 2, -2, 3, -3, 4]) {
        const a = way + (turn * Math.PI) / 4, q: Pt = [from[0] + Math.cos(a) * far * dot, from[1] + Math.sin(a) * far * dot]; if (!inside(q, W, H)) continue
        const on = put.some((o) => Math.abs(o.at[0] - q[0]) < 2 * W && Math.abs(o.at[1] - q[1]) < 2 * H) ? 200 : 0
        const cost = on + full.reduce((n, p) => n + (Math.abs(p.at[0] - q[0]) < W + p.r && Math.abs(p.at[1] - q[1]) < H + p.r ? p.much * 10 : 0), 0) + far / 30 + Math.abs(turn) / 4; if (cost < least) { least = cost; best = q }
      }
      put.push({ of, at: best, text: label.text })
    }
    return put
  }
  /** the pin its slip is about */
  get pin() { return this.chosen?.heads.find((p) => p.picked) }
  get pair() { return !!this.at?.pair }
  /** the edge it is sewn to has been moved as this one has */
  get level() { const b = this.at, e = this.chosen?.e, m = this.mate?.e; return !b || !e || !m || samePins(forTheOther(e, m, b.saved(e)), b.saved(m)) }

  // --- a touch: a pin is dragged, a tap chooses
  down(from: Pt, reach: number) { const near = this.chosen?.heads.map((p, pin) => ({ pin, d: dist(p.at, from) })).sort((a, b) => a.d - b.d)[0]; this.taken = { from, reach, ...(near && near.d < reach * 1.5 && { pin: near.pin, on: near.d < reach * 0.75 }) } }
  move(at: Pt) { const h = this.taken; if (!h) return; const d = dist(at, h.from); if (h.pin === undefined) { if (d > h.reach) h.strayed = true } else if (this.drag || d > h.reach / 4) this.drag = { pin: h.pin, by: [at[0] - h.from[0], h.from[1] - at[1]] } }
  /** `lost` if the touch was taken away, as when the tablet takes it for a palm: then nothing is done */
  up(lost = false) {
    const h = this.taken, drag = this.drag, c = this.chosen; this.taken = undefined; this.drag = undefined; if (!h || lost) return
    if (h.strayed) return this.say('Take a blue pin to move it, or tap an edge to choose it.')
    // a tap beside a pin and on the thread is for the thread
    if (h.pin !== undefined && c && (drag || h.on || !c.lines.length || nearest(c.lines, h.from).d > h.reach)) { const { along, picked } = c.heads[h.pin]; if (!drag) this.tapped = picked ? undefined : along; else if (this.put(c.e, dragged(this.pins(c.e), drag.pin, drag.by))) { this.more = []; this.tapped = along } return }
    const hit = this.under(h.from)
    // on the cloth the piece is meant, unless the edge is touched closely: many a piece is hardly wider than a finger reaches
    const cloth = this.at?.laid.pieces.some((p) => p.lines.some((o) => within(o, h.from[0], h.from[1]))), reach = cloth && !same(hit?.x.e, c?.e) ? h.reach * 0.4 : h.reach
    if (!hit || hit.d > reach) { this.letGo(); return this.elsewhere(h.from) }
    if (!same(hit.x.e, c?.e)) return this.choose(hit.x.e)
    if (this.full) return this.say('Eight pins are enough for one edge.')
    this.addPin(h.from)
  }
  /** no more pins go in this edge */
  get full() { return (this.chosen?.heads.length ?? 0) >= MOST_PINS }
  /** a pin is on its way, or the touch has left where it began */
  get going() { return !!this.drag || !!this.taken?.strayed }
  /** Put a pin in the chosen edge, there. */
  addPin(from: Pt) {
    const c = this.chosen; if (!c || this.full) return; const b = this.at!, part = this.parts(b, c.e.piece).map((p) => ({ p, d: nearest(p.lines, from).d })).sort((x, y) => x.d - y.d)[0].p, t = alongAt(c.e, b.saved(c.e), [from[0] - part.off[0], part.off[1] - from[1]])
    this.more = [...this.more, t]; this.tapped = this.chosen!.heads.map((p) => p.along).sort((x, y) => Math.abs(x - t) - Math.abs(y - t))[0]
  }
  /** the edge nearest to a touch, the chosen one before another just as near */
  private under(from: Pt) { const c = this.chosen; return [...(c ? [c] : []), ...(this.at?.all ?? []).filter((x) => !same(x.e, c?.e))].map((x) => ({ x, d: x.lines.length ? nearest(x.lines, from).d : Infinity })).sort((a, b) => a.d - b.d)[0] }
  /** A touch that was held: what it is on is chosen, if it was not, and named. */
  ask(from: Pt, reach: number): { of: 'cut pin' | 'cut edge'; at: Pt } | undefined {
    const pin = this.chosen?.heads.map((p) => ({ p, d: dist(p.at, from) })).sort((a, b) => a.d - b.d)[0]; if (pin && pin.d < reach * 0.75) { this.tapped = pin.p.along; return { of: 'cut pin', at: pin.p.at } }
    const hit = this.under(from); if (!hit || hit.d > reach) return; if (same(hit.x.e, this.chosen?.e)) this.tapped = undefined; else this.choose(hit.x.e); return { of: 'cut edge', at: from }
  }
  private pins(e: EdgeOf): MovePin[] { return pinsOn(e, this.at!.saved(e), this.more).map(({ at, by }) => ({ at, by })) }
  /** Take the tapped pin out: the edge runs smoothly past where it was. */
  takePin() { const e = this.chosen?.e, p = this.pin; if (!e || !p || p.end) return; if (this.at!.saved(e).some((q) => q.at === p.along)) { if (!this.put(e, this.pins(e).filter((q) => q.at !== p.along))) return } else this.more = this.more.filter((t) => t !== p.along); this.tapped = undefined }
  asDrafted() { const e = this.chosen?.e; if (e && this.put(e)) { this.more = []; this.tapped = undefined } }
  /** Move the edge it is sewn to as this one was moved. */
  otherToo() { const e = this.chosen?.e, m = this.mate?.e; if (e && m) this.put(m, forTheOther(e, m, this.at!.saved(e))) }
}
