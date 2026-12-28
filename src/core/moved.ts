import type { EdgeOf } from './garment.ts'
import { dist, length, type Pt } from './geom.ts'

/** One edge of one piece, moved. `pins` say how far, in metres on the flat piece (x to the right, y up), at shares of the way along the edge; between two pins the change runs smoothly from one to the other, and before the first and after the last it stays as it is there. */
export interface Move { piece: string; edge: string; pins: MovePin[] }
export interface MovePin { at: number; by: Pt }
/** How far an edge may be moved, in metres, and how many pins one may have. */
export const FURTHEST = 0.1, MOST_PINS = 8

const ease = (t: number) => { const u = Math.max(0, Math.min(1, t)); return u * u * (3 - 2 * u) }
/** How far an edge is moved, `t` of the way along it. */
export function shift(pins: MovePin[], t: number): Pt {
  if (!pins.length) return [0, 0]
  const l = pins.toSorted((a, b) => a.at - b.at), i = l.findLastIndex((p) => p.at <= t), a = l[Math.max(0, i)], b = l[Math.min(l.length - 1, i + 1)], u = b.at > a.at ? ease((t - a.at) / (b.at - a.at)) : 0
  return [a.by[0] + (b.by[0] - a.by[0]) * u, a.by[1] + (b.by[1] - a.by[1]) * u]
}
const total = (l: Pt[][]) => l.reduce((s, r) => s + length(r), 0)
/** the place `t` of the way along an edge that a dart may part in two */
function along(l: Pt[][], t: number): Pt {
  let left = t * total(l); for (const r of l) for (let i = 1; i < r.length; i++) { const d = dist(r[i - 1], r[i]); if (left <= d && d) { const u = left / d; return [r[i - 1][0] + (r[i][0] - r[i - 1][0]) * u, r[i - 1][1] + (r[i][1] - r[i - 1][1]) * u] } left -= d }
  return l.at(-1)!.at(-1)!
}
/** the place on a line nearest to `q` */
export function nearest(l: Pt[][], q: Pt): { p: Pt; d: number } {
  let best = { p: l[0][0], d: Infinity }
  for (const r of l) for (let i = 1; i < r.length; i++) { const a = r[i - 1], ex = r[i][0] - a[0], ey = r[i][1] - a[1], u = Math.max(0, Math.min(1, ((q[0] - a[0]) * ex + (q[1] - a[1]) * ey) / (ex * ex + ey * ey || 1))), p: Pt = [a[0] + ex * u, a[1] + ey * u], d = dist(p, q); if (d < best.d) best = { p, d } }
  return best
}

/** The pins an edge has on the sheet: those it was moved by, one at each end of what is left of it, and one in the middle while it has not been moved. `more` are pins put in and not dragged so far. */
export function pinsOn(e: EdgeOf, saved: MovePin[] = [], more: number[] = []): (MovePin & { end: boolean; p: Pt })[] {
  const [a, b] = e.kept, near = (t: number, l: { at: number }[]) => l.some((p) => Math.abs(p.at - t) < 0.06), all = saved.map((p) => ({ at: p.at, by: p.by }))
  for (const t of [a, b, ...(saved.length ? [] : [(a + b) / 2]), ...more]) if (!near(t, all)) all.push({ at: t, by: shift(saved, t) })
  all.sort((p, q) => p.at - q.at); return all.map((p, i) => ({ ...p, end: !i || i === all.length - 1, p: whereIs(e, p) }))
}
/** Where a pin lies: where its place was drafted, moved as far as it says, and then on the thread itself. */
function whereIs(e: EdgeOf, p: MovePin): Pt { const q = along(e.drafted, p.at); return nearest(e.line, [q[0] + p.by[0], q[1] + p.by[1]]).p }
/** How far along an edge a place on it is, counted as the pins are. */
export function alongAt(e: EdgeOf, saved: MovePin[], q: Pt): number { let best = 0, d = Infinity; for (let i = 0; i <= 200; i++) { const t = i / 200, a = along(e.drafted, t), by = shift(saved, t), x = dist([a[0] + by[0], a[1] + by[1]], q); if (x < d) { d = x; best = t } } return best }

/** to a tenth of a millimetre, and no further than an edge can go */
const held = (v: number) => Math.round(Math.max(-FURTHEST, Math.min(FURTHEST, v)) * 1e4) / 1e4 + 0
/** Pins with one of them dragged on, no further than an edge can go. */
export const dragged = (pins: MovePin[], i: number, d: Pt): MovePin[] => pins.map(({ at, by }, k) => ({ at, by: k === i ? ([held(by[0] + d[0]), held(by[1] + d[1])] as Pt) : by }))
/** An edge as it will run with other pins, and how long it will be: near enough to look at while a pin is dragged. The pieces are cut anew when it is let go. */
export function foreseen(e: EdgeOf, saved: MovePin[], pins: MovePin[]): { line: Pt[][]; long: number } {
  const line = e.line.map((r) => r.map((q): Pt => { const t = alongAt(e, saved, q), a = shift(saved, t), b = shift(pins, t); return [q[0] + b[0] - a[0], q[1] + b[1] - a[1]] })); return { line, long: (e.long * total(line)) / (total(e.line) || 1) }
}
/** how long an edge is with these pins, as it was drafted otherwise */
const longWith = (e: EdgeOf, pins: MovePin[]) => { const all = total(e.drafted); let far = 0; return total(e.drafted.map((r) => r.map((q, i): Pt => { if (i) far += dist(q, r[i - 1]); const by = shift(pins, far / all); return [q[0] + by[0], q[1] + by[1]] }))) }
/**
 * The same change for the edge this one is sewn to: as far outwards there as it goes outwards here, and as far along. The two do not run alike
 * (a dart turns the one and not the other), so the same change need not make them equally long. What is over is made up as a cutter trues a seam:
 * both ends go a little along it, no more than TRUED each. Only where that is not enough does the edge go further or less far than this one.
 */
export function forTheOther(e: EdgeOf, other: EdgeOf, pins: MovePin[]): MovePin[] {
  if (!pins.length) return []
  const way = (x: EdgeOf): Pt => { const d = dist(x.from, x.to) || 1; return [(x.to[0] - x.from[0]) / d, (x.to[1] - x.from[1]) / d] }, a = way(e), b = way(other), [first, last] = other.kept
  const same = (k: number) => pins.map(({ at, by }): MovePin => { const out = by[0] * e.out[0] + by[1] * e.out[1], on = by[0] * a[0] + by[1] * a[1]; return { at, by: [0, 1].map((i) => held(k * (out * other.out[i] + on * b[i]))) as Pt } })
  const trued = (l: MovePin[], s: number) => { if (Math.abs(s) < 1e-4) return l; const all = [...l, ...[first, last].filter((t) => l.length < MOST_PINS - 1 && !l.some((p) => Math.abs(p.at - t) < 0.06)).map((t) => ({ at: t, by: shift(l, t) }))].sort((p, q) => p.at - q.at); return all.map(({ at, by }): MovePin => ({ at, by: [0, 1].map((i) => held(by[i] + 2 * s * ((at - first) / (last - first || 1) - 0.5) * b[i])) as Pt })) }
  const want = longWith(e, pins) - total(e.drafted) + total(other.drafted), over = (l: MovePin[]) => want - longWith(other, l)
  let best = same(1), least = Math.abs(over(best))
  for (let i = 0; i <= 12; i++) for (const k of [1 + i * 0.05, 1 - i * 0.05]) {
    const l = same(k); let s = 0, now = l; for (let n = 0; n < 6 && Math.abs(over(now)) > 5e-4; n++) { s = Math.max(-TRUED, Math.min(TRUED, s + over(now) / 2)); now = trued(l, s) }
    const d = Math.abs(over(now)); if (d < 0.001) return now; if (d < least) { best = now; least = d }
  }
  return best
}
/** how far each end of an edge goes along it to make the two meet, in metres */
const TRUED = 0.01
export const samePins = (a: MovePin[], b: MovePin[]) => [...a, ...b].every(({ at }) => dist(shift(a, at), shift(b, at)) < 1e-3)

/** A length as it is said: in centimetres. */
export const cm = (m: number) => `${(m * 100).toFixed(1)} cm`
/** What comes of sewing an edge to one of another length, in words. */
export function meets(long: number, other: number): string {
  const d = long - other, much = Math.abs(d) / Math.min(long, other); if (Math.abs(d) < 0.003) return 'The two are the same length.'
  return `This edge is ${cm(Math.abs(d))} ${d > 0 ? 'longer' : 'shorter'} than the one it is sewn to. ${much < 0.08 ? `${d > 0 ? 'It' : 'The other'} is eased in, and that hardly shows.` : `${d > 0 ? 'It' : 'The other'} is gathered in.`}`
}
const SAID: Record<string, string> = { side: 'side seam', armhole: 'armhole', 'armhole-front': 'sleeve head, front', 'armhole-back': 'sleeve head, back', shoulder: 'shoulder seam', 'bust-dart-lower': 'bust dart, lower side', 'bust-dart-upper': 'bust dart, upper side', 'waist-dart-in': 'waist dart, inner side', 'waist-dart-out': 'waist dart, outer side', 'underarm-front': 'seam under the arm, front', 'underarm-back': 'seam under the arm, back', cuff: 'cuff', outseam: 'outside seam', inseam: 'inside seam', middle: 'middle seam' }
/** An edge as it is called on the screen. `beyond` names the piece a seam leads to. */
export const edgeName = (edge: string, beyond?: string) => { const k = edge.replace(/\.[lr]$/, ''); return SAID[k] ?? (k.startsWith('seam') ? `seam${beyond ? ` to the ${beyond.toLowerCase()}` : ''}` : k) }
