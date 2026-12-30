import { twins } from './cloth.ts'
import { FACING } from './facing.ts'
import type { Finished, NamedEdge } from './finished.ts'
import { area, dist, inside, length, type Pt } from './geom.ts'
import { seamOf, tagged, toTag, type Seam } from './match.ts'
import { cm, nearest } from './moved.ts'
import type { Gap } from './openings.ts'

/**
 * The pieces of a pattern as they are printed at life size, to be cut out of cloth: with cloth to spare, where to sew, which edge meets which, and how many to cut;
 * and how they lie on pages. Pieces are in metres with y up, pages in millimetres from the lower left corner of the paper. Nothing of it is kept, and nothing here knows of a file format.
 */
/** cloth to spare, in metres: at a seam and at a neck, and at a hem, which is folded twice */
export const SPARE = 0.01, HEM = 0.02
/** The same where a garment opens: beside a zip, on the flap of a fly, at the end of a band. */
const ROOM = { zip: 0.02, fly: 0.04, end: 0.03 }
/** Where buttons go, the one side lies over the other by this much, and then as much again as `FACE` is folded back behind it. */
export const OVER = 0.015, FACE = 0.035
const BUTTONS = 0.09 // metres from one to the next, or a little less
export type Stroke = 'cut' | 'sew' | 'thin' | 'pale'
export type Mark = { line: Pt[]; as: Stroke } | { text: string; at: Pt; size: number; bold?: boolean; grey?: boolean }
export interface Paper { id: string; name: string; wide: number; tall: number }
export const PAPERS: readonly Paper[] = [{ id: 'a4', name: 'A4', wide: 210, tall: 297 }, { id: 'letter', name: 'Letter', wide: 215.9, tall: 279.4 }]
/** the white edge of a page, which a printer cannot reach */
export const MARGIN = 10
/** `inside` is cut off at the frame, `over` is not */
export interface Page { inside: Mark[]; over: Mark[] }
export interface Printed { key: string; name: string; /** how many are cut out of cloth, and whether half of them are turned over */ times: number; turned: boolean; cut: Pt[][]; marks: Mark[]; box: [number, number, number, number]; /** what its free edges are */ hem: boolean; raw: boolean; rim: boolean }

/** About how wide words are in the letters every printer has, in the same measure as `size`. */
export const wordsWide = (t: string, size: number) => size * [...t].reduce((s, c) => s + (/[ijl.,:;|!'()tfrI ]/.test(c) ? 0.3 : /[mwMW%]/.test(c) ? 0.87 : /[A-Z]/.test(c) ? 0.69 : 0.555), 0)
export function wrapped(t: string, size: number, wide: number): string[] {
  const out: string[] = []; for (const w of t.split(' ')) { const l = out.at(-1); if (l !== undefined && wordsWide(`${l} ${w}`, size) <= wide) out[out.length - 1] = `${l} ${w}`; else out.push(w) } return out
}

const shut = (l: Pt[]) => [...l, l[0]], off = (l: Pt[], q: Pt) => nearest([l], q).d, mid = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
/** the place half way along, and the way it runs there */
function middle(l: Pt[]): { p: Pt; way: Pt } { let left = length(l) / 2; for (let i = 1; i < l.length; i++) { const a = l[i - 1], b = l[i], d = dist(a, b); if (d && left <= d) { const t = left / d; return { p: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], way: [(b[0] - a[0]) / d, (b[1] - a[1]) / d] } } left -= d } return { p: l[0], way: [1, 0] } }

/** Whether a short stretch lies on a line and runs the way it does there: at a corner the next edge begins as near. */
const along = (l: Pt[], a: Pt, b: Pt) => { const q = mid(a, b), d = dist(a, b) || 1; if (off(l, q) > 0.003) return false; return l.some((v, i) => i > 0 && off([l[i - 1], v], q) < 0.003 && Math.abs((v[0] - l[i - 1][0]) * (b[1] - a[1]) - (v[1] - l[i - 1][1]) * (b[0] - a[0])) < 0.5 * d * (dist(l[i - 1], v) || 1)) }

/** Moved outwards in a tight inward curve a line crosses itself. Each small loop is taken out where it closes. */
function untangled(ring: Pt[], most = 0.15): Pt[] {
  for (let i = 0; i < ring.length; i++) {
    const n = ring.length, a = ring[i], b = ring[(i + 1) % n], u: Pt = [b[0] - a[0], b[1] - a[1]]; let far = 0
    for (let k = 2; k < n - 1; k++) {
      const c = ring[(i + k) % n], d = ring[(i + k + 1) % n], v: Pt = [d[0] - c[0], d[1] - c[1]], turn = u[0] * v[1] - u[1] * v[0]; far += dist(ring[(i + k - 1) % n], c); if (far > most) break
      if (Math.abs(turn) < 1e-12) continue
      const t = ((c[0] - a[0]) * v[1] - (c[1] - a[1]) * v[0]) / turn, s = ((c[0] - a[0]) * u[1] - (c[1] - a[1]) * u[0]) / turn; if (t < 0 || t > 1 || s < 0 || s > 1) continue
      const gone = new Set(Array.from({ length: k }, (_, j) => (i + j + 1) % n)), at: Pt = [a[0] + u[0] * t, a[1] + u[1] * t]; ring = ring.flatMap((p, j) => (gone.has(j) ? [] : j === i ? [p, at] : [p])); i = -1; break
    }
  }
  return ring
}
/** A ring that runs counter-clockwise with `room[i]` added outside the side from point i to the next. */
export function grown(l: Pt[], more: number[]): Pt[] {
  const keep = l.flatMap((p, i) => (dist(p, l[(i + 1) % l.length]) > 1e-6 ? [i] : [])), ring = keep.map((i) => l[i]), room = keep.map((i) => more[i]), n = ring.length, way = ring.map((p, i): Pt => { const q = ring[(i + 1) % n], d = dist(p, q); return [(q[0] - p[0]) / d, (q[1] - p[1]) / d] })
  return untangled(ring.flatMap((p, i): Pt[] => {
    const u = way[(i + n - 1) % n], v = way[i], a = room[(i + n - 1) % n], b = room[i], p1: Pt = [p[0] + u[1] * a, p[1] - u[0] * a], p2: Pt = [p[0] + v[1] * b, p[1] - v[0] * b], turn = u[0] * v[1] - u[1] * v[0]
    if (Math.abs(turn) > 0.05) { const t = ((p2[0] - p1[0]) * v[1] - (p2[1] - p1[1]) * v[0]) / turn, q: Pt = [p1[0] + u[0] * t, p1[1] + u[1] * t]; if (dist(p, q) <= 2.5 * Math.max(a, b, 1e-9)) return [q] } // where the two moved sides cross
    return dist(p1, p2) < 1e-4 ? [p1] : [p1, p2]
  }))
}

/** How much longer an edge is than all it is sewn to, where that is more than hardly shows: the length it is drawn in to. By `piece edge`. */
export function drawnIn(pieces: readonly Finished[]): Map<string, { to: number; gather: boolean }> {
  const id = (piece: string, edge: string) => `${piece} ${edge}`, long = new Map<string, number>(), next = new Map<string, Set<string>>(), out = new Map<string, { to: number; gather: boolean }>(), sideOf = new Map<string, 0 | 1>()
  for (const p of pieces) for (const e of p.edges) { if (!e.to.length || /-dart-|^cut\./.test(e.edge) || p.key.startsWith(FACING)) continue; const k = id(p.key, e.edge); long.set(k, (long.get(k) ?? 0) + e.long); const s = next.get(k) ?? new Set(); e.to.forEach((t) => s.add(id(t.piece, t.edge))); next.set(k, s) }
  for (const k of long.keys()) {
    if (sideOf.has(k)) continue
    const all = [k]; sideOf.set(k, 0); for (const a of all) for (const b of next.get(a) ?? []) if (long.has(b) && !sideOf.has(b)) { sideOf.set(b, sideOf.get(a) ? 0 : 1); all.push(b) }
    const sum = [0, 1].map((s) => all.reduce((n, a) => n + (sideOf.get(a) === s ? long.get(a)! : 0), 0)), more = sum[0] > sum[1] ? 0 : 1, much = sum[more] / sum[1 - more] - 1
    if (sum[1 - more] > 0 && much > 0.02) for (const a of all) if (sideOf.get(a) === more) out.set(a, { to: long.get(a)! / (1 + much), gather: much >= 0.08 })
  }
  return out
}

/** the letter of a seam of one's own, which has no number on the screen either */
export function letters(pieces: readonly Finished[]): Map<string, string> { const out = new Map<string, string>(); for (const p of pieces) for (const e of p.edges) if (e.edge.startsWith('cut.')) { const k = pairOf(p.key, e.edge.slice(4)); if (!out.has(k)) out.set(k, String.fromCharCode(65 + (out.size % 26))) } return out }
const pairOf = (a: string, b: string) => [twins(a), twins(b)].sort().join(' + ')

/** The parts of a piece that lie apart, each with the holes in it. */
const apart = (rings: Pt[][]) => { const own = rings.filter((r) => !rings.some((o) => o !== r && inside(o, r[0][0], r[0][1]))); return own.map((w) => [w, ...rings.filter((r) => !own.includes(r) && inside(w, r[0][0], r[0][1]))]) }

/** A ring with a point where each of these lies on it. */
const pointed = (r: Pt[], at: Pt[]): Pt[] => at.reduce((l, q) => { if (l.some((p) => dist(p, q) < 1e-3)) return l; const i = l.findIndex((p, i) => { const n = l[(i + 1) % l.length]; return Math.abs(dist(p, q) + dist(q, n) - dist(p, n)) < 1e-4 }); return i < 0 ? l : l.toSpliced(i + 1, 0, q) }, r)
/** Whether a side of a ring lies on a stretch that stays open. */
const isOn = (line: Pt[], a: Pt, b: Pt) => [a, b, mid(a, b)].every((q) => off(line, q) < 6e-4)
/**
 * A piece that buttons, whose edge lies at 0, with the strip that goes on past it. Folded back, the strip has to lie on the piece under it, so its upper and lower edge are those of the piece turned over:
 * once at the middle, for the side it lies on, and once more at the fold. `room` is what is to spare there; undefined where that is as beside any other edge.
 */
function stripped(r: Pt[], line: Pt[], stop: Pt | undefined, free: (a: Pt, b: Pt) => boolean): { ring: Pt[]; room: (number | 'hem' | undefined)[]; out: 1 | -1 } | undefined {
  const n = r.length, on = r.map((p, i) => isOn(line, p, r[(i + 1) % n])), a = on.findIndex((v, i) => v && !on[(i + n - 1) % n]); if (a < 0) return
  let k = 1; while (k < n && on[(a + k) % n]) k++; const l = Array.from({ length: n }, (_, i) => r[(a + i) % n]), out = l.reduce((s, p) => s + p[0], 0) > 0 ? -1 : 1, down = l[0][1] > l[k][1]
  const end = (i: number, way: 1 | -1) => { const p = l[i], shut = !!stop && dist(p, stop) < 2e-3, on = (j: number) => l[(((i + way * j) % n) + n) % n]
    const high = (d: number) => { if (shut) return p[1]; for (let j = 1; j < n - k; j++) { const u = on(j - 1), v = on(j), x = Math.abs(u[0]), y = Math.abs(v[0]); if (y >= d) return u[1] + ((v[1] - u[1]) * (d - x)) / (y - x || 1) } return p[1] }
    const steps = [...new Set([...Array.from({ length: 10 }, (_, j) => ((j + 1) * (OVER + FACE)) / 10), OVER, 2 * OVER])].sort((x, y) => x - y), low = way < 0 ? !down : down, is = !shut && low && free(p, on(1))
    return { pts: steps.map((o): Pt => [out * o, high(o <= OVER ? o : Math.abs(2 * OVER - o))]), room: is ? ('hem' as const) : SPARE } }
  const p = end(0, -1), q = end(k, 1), ring = [l[0], ...p.pts, ...q.pts.toReversed(), ...l.slice(k)]
  return { ring, out, room: ring.map((_, i) => (i < p.pts.length ? p.room : i === p.pts.length ? SPARE : i <= p.pts.length + q.pts.length ? q.room : undefined)) }
}

/** `open` is where the garment opens. `layers` says which pieces are cut twice, one for the inside: a band, a collar. */
export function printed(pieces: readonly Finished[], seams: readonly Seam[], layers: (key: string) => boolean = () => false, open: readonly Gap[] = []): Printed[] {
  const draws = drawnIn(pieces), own = letters(pieces)
  const every = (points: boolean) => pieces.flatMap((p) => { const l = apart(p.outlines); return l.map((rings, i) => one(p, rings, l.length > 1 ? `, ${i + 1} of ${l.length}` : '', points)) })
  let all = every(false); if (all.some((p) => p.raw)) all = every(true) // where one piece has a hem of points, so has the whole garment
  const out: Printed[] = []
  // a left piece that is its right one turned over is cut from the same paper
  for (const p of all) {
    const twin = out.find((q) => twins(q.key) === twins(p.key) && q.times === 1 && q.cut.length === p.cut.length && q.cut.every((l, i) => { const m = l.map(([x, y]): Pt => [q.box[0] + q.box[2] - x + p.box[0] - q.box[0], y + p.box[1] - q.box[1]]), o = shut(p.cut[i]); return m.every((v) => off(o, v) < 0.004) }))
    if (twin) { if (!twin.marks.some((m) => 'text' in m && m.text === 'pocket')) twin.marks.push(...p.marks.flatMap((m, i): Mark[] => (pocketAt(p.marks, i) ? [over(m, p, twin)] : []))); twin.times = 2; twin.turned = true; twin.name = twin.name.replace(/, \d of \d$/, '') } else out.push(p)
  }
  for (const p of out) {
    const alike = out.filter((q) => q !== p && twins(q.key) === twins(p.key)); if (alike.length && /\.[lr](\/|$)/.test(p.key)) p.name += /\.r(\/|$)/.test(p.key) ? ', right in the drawing' : ', left in the drawing'
  }
  return out.map((p) => { const q = layers(p.key) ? { ...p, times: p.times * 2, turned: true } : p; return q })

  function one(p: Finished, rings: Pt[][], part: string, points = false): Printed & { sewn: Pt[][] } {
    const patch = /^pocket(\.|$)/.test(p.key), lined = layers(p.key) || p.key.startsWith(FACING) || patch /* it is turned or folded in all round, and has no hem */, here = p.edges.filter((e) => Math.min(...rings.map((r) => off(shut(r), middle(e.line).p))) < 0.004), joined = here.filter((e) => e.to.length), dart = (e: NamedEdge) => e.edge.includes('-dart-'), legs = joined.filter(dart).map((e) => e.line)
    const marks: Mark[] = legs.map((line) => ({ line, as: 'sew' })), cut: Pt[][] = [], sewn: Pt[][] = []; let hem = false, raw = false, rim = false
    rings.forEach((r, n) => {
      if (area(r) < 0 !== n > 0) r = r.toReversed() // the first goes round counter-clockwise and a hole in it the other way: what is to spare is on the right of both
      const on = r.map((q) => legs.some((l) => off(l, q) < 0.001)), k = r.length; r = r.filter((_, i) => !(on[i] && on[(i + k - 1) % k] && on[(i + 1) % k])) // the cloth of a dart is folded away and not cut out
      const its = open.filter((g) => g.piece === p.key), strips = new Map<Pt, number | 'hem' | undefined>(); r = pointed(r, its.flatMap((g) => (g.stop ? [g.stop] : [])))
      for (const g of its) if (g.as === 'strip') { const s = stripped(r, g.line, g.stop, (a, b) => !joined.some((e) => along(e.line, a, b))); if (!s) continue; r = s.ring; s.room.forEach((v, i) => v !== undefined && strips.set(r[i], v)); const [u, v] = [g.line[0], g.line.at(-1)!].sort((a, b) => b[1] - a[1]), tall = u[1] - v[1] - 0.03 - (g.stop ? 0 : 0.02), many = Math.max(1, Math.ceil(tall / BUTTONS)), fold = s.out * OVER
        marks.push({ line: g.line, as: 'thin' }, { line: [[fold, u[1]], [fold, v[1]]], as: 'thin' }, { text: 'fold', at: [fold + (s.out > 0 ? 0.002 : -0.002 - wordsWide('fold', 0.0035)), u[1] - (u[1] - v[1]) * 0.55], size: 0.0035 })
        for (let i = 0; i <= many; i++) { const y = u[1] - 0.015 - (tall * i) / many; marks.push({ line: [[-0.004, y], [0.004, y]], as: 'sew' }, { line: [[0, y - 0.004], [0, y + 0.004]], as: 'sew' }) } }
      const m = r.length, side = r.map((q, i) => ({ way: [r[(i + 1) % m][0] - q[0], r[(i + 1) % m][1] - q[1]] as Pt, long: dist(q, r[(i + 1) % m]), mouth: [q, r[(i + 1) % m]].every((v) => legs.some((l) => off(l, v) < 0.003)) || legs.some((l) => along(l, q, r[(i + 1) % m])), free: !joined.some((e) => along(e.line, q, r[(i + 1) % m])) }))
      side.forEach((s, i) => { if (s.mouth) s.free = [1, m - 1].every((way) => { for (let k = 1; k < m; k++) { const b = side[(i + way * k) % m]; if (!b.mouth) return b.free } return true }) }) // over the opening of a dart it goes on as beside it
      side.forEach((s, i) => { if (strips.has(r[i])) s.free = false })
      const room = side.map((_, i) => { const own = strips.get(r[i]), g = its.find((g) => { const a = r[i], b = r[(i + 1) % m]; return g.as !== 'strip' && along(g.line, a, b) && !(g.stop && dist(nearest([g.line], mid(a, b)).p, g.stop) < 1e-4) }); if (own === 'hem') { if (points) raw = true; else hem = true; return points ? 0 : HEM } return own ?? (g && g.as !== 'strip' ? ROOM[g.as] : SPARE) }), from = side.findIndex((s, i) => s.free && !side[(i + m - 1) % m].free), start = Math.max(0, from)
      for (let i = 0; i < m; ) { // each stretch of free edge by itself
        const at = (start + i) % m; if (!side[at].free) { i++; continue }
        const run: number[] = []; while (i < m && side[(start + i) % m].free) run.push((start + i++) % m)
        let turns = 0, net = 0; run.forEach((a, j) => { if (!j) return; const u = side[run[j - 1]].way, v = side[a].way, t = Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]); turns += Math.abs(t); net += t })
        const toothed = points || turns - Math.abs(net) > 3; for (const a of run) { const down = patch ? side[a].way[0] < -0.9 * side[a].long && r[a][1] > -0.001 /* the opening is folded twice */ : !lined && side[a].way[0] > 0.5 * side[a].long; if (side[a].long < 1e-6) continue; if (toothed && (down || !points)) { room[a] = 0; raw = true } else if (down) { room[a] = HEM; hem = true } else rim = true }
      }
      cut.push(grown(r, room)); sewn.push(r); marks.push({ line: shut(r), as: 'sew' })
    })
    const cloth = ([x, y]: Pt) => inside(rings[0], x, y) && !rings.slice(1).some((r) => inside(r, x, y)), outward = (l: Pt[]): Pt => { const { p: q, way } = middle(l), a: Pt = [way[1], -way[0]]; return cloth([q[0] + a[0] * 0.002, q[1] + a[1] * 0.002]) ? [-a[0], -a[1]] : a }
    for (const g of open) if (g.piece === p.key && g.stop && g.says) { const [x, y] = g.stop, [ox, oy] = outward(g.line), w = wordsWide(g.says, 0.0035); marks.push({ line: [[x - ox * 0.008, y - oy * 0.008], [x + ox * 0.008, y + oy * 0.008]], as: 'cut' }, { text: g.says, at: [x - ox * 0.01 - (ox > 0 ? w : 0), y - 0.0055], size: 0.0035, bold: true }) }
    // notches: in the middle of an edge that is sewn to one other edge as a whole. Two at the back of an armhole, so that a sleeve is not put in the wrong way round
    const names = [...new Set(joined.filter((e) => !dart(e) && !e.edge.startsWith('cut.')).map((e) => e.edge))]
    for (const name of names) {
      const l = joined.filter((e) => e.edge === name), t = l[0].to[0], other = pieces.find((x) => x.key === t.piece)?.edges.filter((e) => e.edge === t.edge) ?? []; if (open.some((g) => g.piece === p.key && l.some((e) => off(e.line, middle(g.line).p) < 1e-3)) || l.some((e) => e.to.length !== 1) || other.some((e) => e.to.length !== 1)) continue
      let left = l.reduce((s, e) => s + e.long, 0) / 2; const e = l.find((x) => left <= x.long || ((left -= x.long), false)); if (!e || left < 0.01 || e.long - left < 0.01) continue
      const twice = /armhole/.test(name) && /back/.test(`${p.key} ${name} ${t.piece}`) ? [-0.003, 0.003] : [0], out = outward(e.line)
      for (const d of twice) { let far = left + d, i = 1; while (i < e.line.length - 1 && far > dist(e.line[i - 1], e.line[i])) far -= dist(e.line[i - 1], e.line[i++]); const a = e.line[i - 1], b = e.line[i], u = dist(a, b) || 1, q: Pt = [a[0] + ((b[0] - a[0]) * far) / u, a[1] + ((b[1] - a[1]) * far) / u], w: Pt = [(b[1] - a[1]) / u, (a[0] - b[0]) / u], s = w[0] * out[0] + w[1] * out[1] < 0 ? -1 : 1; marks.push({ line: [q, [q[0] + w[0] * s * SPARE, q[1] + w[1] * s * SPARE]], as: 'cut' }) }
    }
    // the numbers, a little inside the edge they are of, and what is to be drawn in there
    const tag = joined.filter((e) => e.long > 0.04 || !joined.some((o) => o.edge === e.edge && o.long > e.long)).map((e) => { const out = dart(e) ? ([0, 0] as Pt) : outward(e.line), n = e.edge.startsWith('cut.') ? own.get(pairOf(p.key, e.edge.slice(4))) : seamOf(seams, { piece: p.key.split('/')[0], edge: e.edge })?.n, d = draws.get(`${p.key} ${e.edge}`), largest = !joined.some((o) => o.edge === e.edge && o.long > e.long); return { e: { piece: p.key, edge: e.edge }, out, lines: [e.line.map(([x, y]): Pt => [x - out[0] * 0.007, y - out[1] * 0.007])], says: `${n ?? ''}`, more: d && largest ? `${d.gather ? 'gather' : 'ease'} to ${cm(d.to)}` : '' } })
    for (const t of tagged(toTag(tag), 0.004)) { marks.push({ text: t.says, at: [t.at[0] - wordsWide(t.says, 0.005) / 2, t.at[1] - 0.0018], size: 0.005, bold: true }); if (t.more) marks.push({ text: t.more, at: [t.at[0] - wordsWide(t.more, 0.003) / 2, t.at[1] - 0.006], size: 0.003 }) }
    for (const m of p.marked ?? []) { const l = m.line; if (!l.some((q) => inside(rings[0], ...q))) continue; marks.push({ line: l, as: 'thin' }); if (length(l) > 0.15) { const says = 'pocket', xs = l.map((q) => q[0]), ys = l.map((q) => q[1]); marks.push({ text: says, at: [(Math.min(...xs) + Math.max(...xs) - wordsWide(says, 0.0035)) / 2, Math.min(...ys) + 0.012], size: 0.0035 }) } }
    const pts = cut.flat(), xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1])
    return { key: p.key, name: p.name + part, times: 1, turned: false, cut, marks: [...cut.map((l): Mark => ({ line: shut(l), as: 'cut' })), ...marks], box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], hem, raw, rim, sewn }
  }
}
/** Whether a mark says where a pocket goes: its name, or the line before that. */
const pocketAt = (l: readonly Mark[], i: number) => [l[i], l[i + 1]].some((m, k) => m && 'text' in m && m.text === 'pocket' && (!k || 'line' in l[i]))
/** A mark of a piece as it lies on its twin, which is its picture turned over. That one has none, so it says which of the two it is for. */
const over = (m: Mark, p: Printed, q: Printed): Mark => { const x = (v: number) => q.box[0] + p.box[2] - v, y = q.box[1] - p.box[1]; if ('line' in m) return { ...m, line: m.line.map(([u, v]): Pt => [x(u), v + y]) }; const text = 'pocket, on one of the two'; return { ...m, text, at: [x(m.at[0] + wordsWide(m.text, m.size) / 2) - wordsWide(text, m.size) / 2, m.at[1] + y] } }
/** how many to cut, in words */
export const howMany = (p: Pick<Printed, 'times' | 'turned'>) => `Cut ${p.times}${p.turned ? `, ${p.times === 2 ? 'one' : p.times / 2} turned over` : ''}`
/** a line with fewer points, near enough to keep words clear of it */
const coarse = (l: Pt[]) => { let last = l[0]; return l.filter((q, i) => { if (i && i < l.length - 1 && dist(last, q) < 0.006) return false; last = q; return true }) }
/** What is written on a piece, and an arrow that lies along the threads of the cloth. It stands where there is room: inside the piece, on one page, clear of the numbers. `at` is where the piece lies on its sheet. */
function words(p: Printed, garment: string, at: Pt, W: number, H: number): Mark[] {
  const [x0, y0, x1, y1] = p.box, says = [p.name, howMany(p), garment], rough = p.cut.map((l) => coarse(l)), tags = p.marks.flatMap((m) => ('text' in m ? [0, 0.5, 1].map((t): Pt => [m.at[0] + wordsWide(m.text, m.size) * t, m.at[1]]) : [])), sews = p.marks.flatMap((m) => ('line' in m && m.as === 'sew' ? [coarse(m.line)] : [])), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2
  let best: { x: number; y: number; size: number; least: number } | undefined
  for (const size of [0.0045, 0.0036, 0.0028]) {
    const w = Math.max(...says.map((t, i) => wordsWide(t, size) * (i ? 1 : 1.06))) + 0.012, h = size * 4.4, step = Math.max(0.005, Math.min(x1 - x0, y1 - y0) / 40)
    for (let y = y1 - h / 2; y > y0 + h / 2; y -= step) for (let x = x0; x < x1 - w; x += step) {
      const u = x * 1000 + at[0], v = -(y * 1000 + at[1]), mm = 1000; if (Math.floor((u - 7) / W) !== Math.floor((u + w * mm + 7) / W) || Math.floor((v - (h / 2) * mm - 7) / H) !== Math.floor((v + (h / 2) * mm + 7) / H)) continue
      const least = dist([x + w / 2, y], [cx, cy]); if (best && least >= best.least) continue
      if (tags.some(([a, b]) => a > x - 0.008 && a < x + w + 0.004 && b > y - h / 2 - 0.006 && b < y + h / 2 + 0.008)) continue
      const round = [0, 0.25, 0.5, 0.75, 1].flatMap((t): Pt[] => [[x + w * t, y - h / 2], [x + w * t, y], [x + w * t, y + h / 2]]); if (!round.every((q) => inside(rough[0], ...q) && !rough.slice(1).some((l) => inside(l, ...q)) && sews.every((l) => off(l, q) > 0.002))) continue
      best = { x, y, size, least }
    }
    if (best) break
  }
  const { x, y, size } = best ?? { x: cx - 0.02, y: cy, size: 0.0028 }, ax = x + 0.004; let tall = Math.min(0.05, (y1 - y0) * 0.28); while (tall > 0.01 && ![-1, -0.5, 0.5, 1].every((t) => inside(rough[0], ax, y + t * (tall + 0.004)))) tall -= 0.005
  return [...says.map((text, i): Mark => ({ text, at: [x + 0.011, y + size * (1.1 - 1.4 * i)], size, ...(!i && { bold: true }) })), { line: [[ax, y - tall], [ax, y + tall]], as: 'thin' }, ...[1, -1].map((s): Mark => ({ line: [[ax - 0.002, y + s * (tall - 0.004)], [ax, y + s * tall], [ax + 0.002, y + s * (tall - 0.004)]], as: 'thin' }))]
}

/** A sheet of pages taped together, with what lies on it. `at` is where the point (0, 0) of a piece lies, in millimetres from the upper left corner of the sheet, down counted as less. */
export interface Taped { on: { p: Printed; at: Pt }[]; across: number; down: number; /** the number of each page of it, row by row from the top; 0 where nothing lies */ pages: number[] }
const CLEAR = 6 // millimetres between two pieces, and round a sheet

/** The pieces over pages: a large one has its own, and a small one lies in what is left beside it if that saves paper. */
export function spread(pieces: readonly Printed[], paper: Paper): Taped[] {
  const W = paper.wide - 2 * MARGIN, H = paper.tall - 2 * MARGIN, size = (p: Printed): Pt => [(p.box[2] - p.box[0]) * 1000, (p.box[3] - p.box[1]) * 1000]
  /** the pages a piece lies on, with its upper left corner there */
  const under = (p: Printed, x: number, y: number) => {
    const out = new Set<string>(), put = ([a, b]: Pt): Pt => [x + (a - p.box[0]) * 1000, y + (p.box[3] - b) * 1000], cell = ([a, b]: Pt) => out.add(`${Math.floor(b / H)} ${Math.floor(a / W)}`), lines = p.cut.map((l) => shut(l).map(put))
    for (const l of lines) for (let i = 1; i < l.length; i++) { const n = Math.ceil(dist(l[i - 1], l[i]) / 4); for (let k = 0; k <= n; k++) cell([l[i - 1][0] + ((l[i][0] - l[i - 1][0]) * k) / (n || 1), l[i - 1][1] + ((l[i][1] - l[i - 1][1]) * k) / (n || 1)]) }
    const [w, h] = size(p); for (let r = Math.floor(y / H); r <= (y + h) / H; r++) for (let c = Math.floor(x / W); c <= (x + w) / W; c++) if (inside(lines[0], (c + 0.5) * W, (r + 0.5) * H)) out.add(`${r} ${c}`) // a page in the middle of a piece holds the others together
    return out
  }
  interface Open { on: { p: Printed; x: number; y: number }[]; used: Set<string>; cols: number; rows: number }
  const open: Open[] = []
  for (const p of pieces.toSorted((a, b) => size(b)[0] * size(b)[1] - size(a)[0] * size(a)[1])) {
    const [w, h] = size(p), cols = Math.ceil((w + 2) / W), rows = Math.ceil((h + 2) / H), ax = (cols * W - w) / 2, ay = (rows * H - h) / 2, steps = [0, 0.4, -0.4, 0.8, -0.8, 1, -1]; let sx = ax, sy = ay, alone = under(p, ax, ay)
    for (const i of steps) for (const j of steps) { const x = ax + i * (ax - 1), y = ay + j * (ay - 1), used = under(p, x, y); if (used.size < alone.size) { alone = used; sx = x; sy = y } } // moved about a little it may need a page less
    let best: { o: Open; x: number; y: number; used: Set<string>; more: number } | undefined
    for (const o of open) for (let y = CLEAR; y + h + CLEAR <= o.rows * H; y += 15) for (let x = CLEAR; x + w + CLEAR <= o.cols * W; x += 15) {
      if (o.on.some((q) => { const [a, b] = size(q.p); return x < q.x + a + CLEAR && q.x < x + w + CLEAR && y < q.y + b + CLEAR && q.y < y + h + CLEAR })) continue
      const used = under(p, x, y), more = [...used].filter((c) => !o.used.has(c)).length; if (more < (best?.more ?? alone.size)) best = { o, x, y, used, more }
    }
    if (best) { best.o.on.push({ p, x: best.x, y: best.y }); best.used.forEach((c) => best.o.used.add(c)) } else open.push({ on: [{ p, x: sx, y: sy }], used: alone, cols, rows })
  }
  let n = 0; return open.map((o) => ({ on: o.on.map(({ p, x, y }) => ({ p, at: [x - p.box[0] * 1000, -y - p.box[3] * 1000] })), across: o.cols, down: o.rows, pages: Array.from({ length: o.cols * o.rows }, (_, i) => (o.used.has(`${Math.floor(i / o.cols)} ${i % o.cols}`) ? ++n : 0)) }))
}

const put = (m: Mark, k: number, x: number, y: number): Mark => ('line' in m ? { ...m, line: m.line.map(([a, b]): Pt => [x + a * k, y + b * k]) } : { ...m, at: [x + m.at[0] * k, y + m.at[1] * k], size: m.size * k })
const frame = (x: number, y: number, w: number, h: number): Pt[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]]

/** The pages of the pieces themselves. Where two pages meet, each has half of a diamond and the number of the other. */
export function pagesOf(sheets: readonly Taped[], paper: Paper, garment: string): Page[] {
  const W = paper.wide - 2 * MARGIN, H = paper.tall - 2 * MARGIN, all = sheets.reduce((n, s) => n + s.pages.filter(Boolean).length, 0), says = new Map(sheets.flatMap((s) => s.on.map(({ p, at }) => [p, words(p, garment, at, W, H)] as const)))
  /** a number that would lie over the edge of a page is moved to the side of it where most of it is */
  const clear = (m: Mark, [ax, ay]: Pt): Mark => { if (!('text' in m)) return m; const w = wordsWide(m.text, m.size) * 1000, h = m.size * 1000, u = m.at[0] * 1000 + ax, v = m.at[1] * 1000 + ay, shift = (a: number, len: number, step: number) => { const b = Math.round((a + len / 2) / step) * step; return a - 1.5 < b && a + len + 1.5 > b ? (a + len / 2 < b ? b - len - 1.5 : b + 1.5) - a : 0 }; return { ...m, at: [m.at[0] + shift(u, w, W) / 1000, m.at[1] + shift(v, h, H) / 1000] } }
  return sheets.flatMap((s) => s.pages.flatMap((n, i): Page[] => {
    if (!n) return []; const c = i % s.across, r = Math.floor(i / s.across), x0 = MARGIN - c * W, y0 = MARGIN + H + r * H, by = (dc: number, dr: number) => (c + dc < 0 || c + dc >= s.across || r + dr < 0 || r + dr >= s.down ? 0 : s.pages[(r + dr) * s.across + c + dc])
    const inside_ = s.on.flatMap(({ p, at }) => [...p.marks.map((m) => clear(m, at)), ...says.get(p)!].map((m) => put(m, 1000, x0 + at[0], y0 + at[1]))), meet: Mark[] = [], cx = MARGIN + W / 2, cy = MARGIN + H / 2, L = MARGIN, R = MARGIN + W, B = MARGIN, T = MARGIN + H, d = 5
    for (const [k, line, at] of [[by(1, 0), [[R, cy + d], [R - d, cy], [R, cy - d]], [R - d - 1, cy - 1]], [by(-1, 0), [[L, cy + d], [L + d, cy], [L, cy - d]], [L + d + 1, cy - 1]], [by(0, -1), [[cx - d, T], [cx, T - d], [cx + d, T]], [cx, T - d - 4]], [by(0, 1), [[cx - d, B], [cx, B + d], [cx + d, B]], [cx, B + d + 1.5]]] as [number, Pt[], Pt][]) if (k) { const w = wordsWide(`${k}`, 3.2); meet.push({ line, as: 'thin' }, { text: `${k}`, at: [at[0] === cx ? cx - w / 2 : at[0] > cx ? at[0] - w : at[0], at[1]], size: 3.2, grey: true }) }
    return [{ inside: [...inside_, ...meet], over: [{ line: frame(L, B, W, H), as: 'pale' }, { text: `Page ${n} of ${all}`, at: [L, 4], size: 3.6, bold: true }, { text: `${garment}: ${s.on.filter(({ p, at }) => onPage(p, at, c, r, W, H)).map(({ p }) => p.name).join(', ')}. Print at 100 %.`, at: [L + 28, 4], size: 3, grey: true }] }]
  }))
}
const onPage = (p: Printed, at: Pt, c: number, r: number, W: number, H: number) => { const x0 = at[0] + p.box[0] * 1000, x1 = at[0] + p.box[2] * 1000, y1 = -at[1] - p.box[1] * 1000, y0 = -at[1] - p.box[3] * 1000; return x1 > c * W && x0 < (c + 1) * W && y1 > r * H && y0 < (r + 1) * H }

/** Text one under the other, on as many pages as it takes. */
export interface Words { head?: string; text?: string; /** written before the text, in the margin of it */ mark?: string; /** one line of a list */ close?: boolean; /** something drawn, and how much room it takes */ draw?: { tall: number; marks(x: number, top: number): Mark[] } }
export function written(l: readonly Words[], paper: Paper): Page[] {
  const x = 20, wide = paper.wide - 40, out: Page[] = []; let y = 0; const page = () => { out.push({ inside: [], over: [] }); y = paper.tall - 20 }, room = (t: number) => { if (!out.length || y - t < 18) page() }, add = (...m: Mark[]) => out.at(-1)!.over.push(...m)
  for (const w of l) {
    if (w.head) { room(44); y -= 9; for (const t of wrapped(w.head, 6, wide)) { add({ text: t, at: [x, y], size: 6, bold: true }); y -= 7.5 } y += 4 }
    if (w.text) { const from = w.mark ? 12 : 0, lines = wrapped(w.text, 4, wide - from); room(Math.min(lines.length, 3) * 5.6); lines.forEach((t, i) => { room(5.6); y -= 5.6; if (!i && w.mark) add({ text: w.mark, at: [x, y], size: 4, bold: true }); add({ text: t, at: [x + from, y], size: 4 }) }); y -= w.close ? 0 : 1.6 }
    if (w.draw) { room(w.draw.tall + 6); y -= 3; add(...w.draw.marks(x, y)); y -= w.draw.tall + 3 }
  }
  return out
}

/** Small pictures of how the pages lie together, side by side in rows. */
export function maps(sheets: readonly Taped[], paper: Paper): Words[] {
  const W = paper.wide - 2 * MARGIN, H = paper.tall - 2 * MARGIN, k = Math.min(0.09, (paper.wide - 40) / Math.max(...sheets.map((s) => s.across * W))), rows: Taped[][] = []; let x = Infinity
  for (const s of sheets) { const w = s.across * W * k + 10; if (x + w - 10 > paper.wide - 40) { rows.push([]); x = 0 } rows.at(-1)!.push(s); x += w }
  return rows.map((row) => ({ draw: { tall: Math.max(...row.map((s) => s.down)) * H * k, marks: (x0: number, top: number) => { let x = x0; return row.flatMap((s) => { const at = x; x += s.across * W * k + 10
    return [...s.pages.flatMap((n, i): Mark[] => { if (!n) return []; const a = at + (i % s.across) * W * k, b = top - (Math.floor(i / s.across) + 1) * H * k; return [{ line: frame(a, b, W * k, H * k), as: 'pale' }, { text: `${n}`, at: [a + 1.5, b + H * k - 5], size: 4, bold: true }] }), ...s.on.flatMap(({ p, at: [px, py] }) => p.cut.map((l): Mark => put({ line: shut(l).map(([u, v]): Pt => [u * 1000 + px, v * 1000 + py]), as: 'thin' }, k, at, top)))] }) } } }))
}
