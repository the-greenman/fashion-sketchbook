import { dist, resample, smooth, type Pt } from './geom.ts'
import { HUNG, type Kind } from './kind.ts'

/** The edge of a garment is a thread held by pins. Each half runs from the middle of the top round the side to the middle of the hem, as if it were the right one (x from 0 up). */
export interface Half { pins: { id: string; p: Pt }[]; /** the thread between one pin and the next, without its ends */ runs: Pt[][] }
export interface Edge { right: Half; left: Half; /** what the back has of its own, middle first; its ends are the front's pins */ back: Partial<Record<Own, Pt[]>> }
/** The back only owns its top and its hem: it is as wide as the front, and hangs from the same shoulders. */
export type Own = 'mid' | 'low'

const line = (h: Half): Pt[] => h.pins.flatMap(({ p }, i) => [p, ...(h.runs[i] ?? [])]), mir = ([x, y]: Pt): Pt => [-x, y]
const whole = (r: Pt[], l: Pt[]): Pt[] => [...r, ...l.slice(1, -1).toReversed().map(mir)]
export const frontOf = (e: Edge) => whole(line(e.right), line(e.left))
/** Take a stretch of thread along when its ends move. */
const carry = (run: Pt[], da: Pt, db: Pt): Pt[] => run.map(([x, y], i) => { const t = (i + 1) / (run.length + 1), s = t * t * (3 - 2 * t); return [x + da[0] * (1 - s) + db[0] * s, y + da[1] * (1 - s) + db[1] * s] })
const minus = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]], O: Pt = [0, 0]
function ends(h: Half, which: Own) { const at = h.pins.findIndex((p) => p.id === (which === 'mid' ? 'in' : 'hem')); return at } // where the back lets go of the front
/** From the middle to the pin it shares with the front. */
export function ownRun(e: Edge, which: Own, h = e.right): Pt[] {
  const k = ends(h, which), l = which === 'mid' ? line({ pins: h.pins.slice(0, k + 1), runs: h.runs.slice(0, k) }) : line({ pins: h.pins.slice(k), runs: h.runs.slice(k) }).toReversed(), own = e.back[which]; if (!own) return l
  const d = minus(l.at(-1)!, own.at(-1)!); return [own[0], ...carry(own.slice(1, -1), O, d), l.at(-1)!]
}
export function backOf(e: Edge): Pt[] {
  const half = (h: Half) => { const a = ends(h, 'mid'), b = ends(h, 'low'); return [...ownRun(e, 'mid', h), ...line({ pins: h.pins.slice(a, b + 1), runs: h.runs.slice(a, b) }).slice(1, -1), ...ownRun(e, 'low', h).toReversed()] }
  return whole(half(e.right), half(e.left))
}
/** Move a pin. The thread on both sides of it comes along, as far as the next pins. */
export function pull(h: Half, id: string, to: Pt): Half {
  const i = h.pins.findIndex((p) => p.id === id); if (i < 0) return h
  const p: Pt = [i === 0 || i === h.pins.length - 1 ? 0 : Math.max(0.01, to[0]), to[1]], d = minus(p, h.pins[i].p)
  return { pins: h.pins.map((q, k) => (k === i ? { id, p } : q)), runs: h.runs.map((r, k) => (k === i - 1 ? carry(r, O, d) : k === i ? carry(r, d, O) : r)) }
}
export function pullBack(e: Edge, which: Own, y: number): Edge { const r = ownRun(e, which), d: Pt = [0, y - r[0][1]]; return { ...e, back: { ...e.back, [which]: [[0, y], ...carry(r.slice(1, -1), d, O), r.at(-1)!] } } }

/** Put pins in a drawn shape where a dressmaker would: shoulders, underarm, waist, corners of the hem. The wobble between them is smoothed out. */
export function pinned(o: Pt[], kind: Kind): Edge {
  const s = smooth(resample(o, 0.008), 3), half = (m: 1 | -1): Half => {
    const l = m > 0 ? s : s.map(mir), top = l.filter((p) => Math.abs(p[0]) < 0.02).reduce((a, b) => (b[1] > a[1] ? b : a), [0, -9] as Pt)[1], low = l.filter((p) => Math.abs(p[0]) < 0.02).reduce((a, b) => (b[1] < a[1] ? b : a), [0, 9] as Pt)[1]
    let r = l.filter((p) => p[0] > 0.004); const i0 = l.findIndex((p, i) => p[0] > 0.004 && l.at(i - 1)![0] <= 0.004); if (i0 > 0) r = [...l.slice(i0), ...l.slice(0, i0)].filter((p) => p[0] > 0.004)
    if (Math.abs(r[0][1] - top) > Math.abs(r.at(-1)![1] - top)) r = r.toReversed()
    const best = (f: (p: Pt) => number) => r.reduce((b, p, i) => (f(p) > f(r[b]) ? i : b), 0), side = (y: number, a: number, b: number) => { let k = -1; for (let i = a + 4; i < b - 4; i++) if (k < 0 || Math.abs(r[i][1] - y) < Math.abs(r[k][1] - y)) k = i; return k }
    const hem = best((p) => p[0] - p[1]), at: [string, number][] = []
    if (HUNG.includes(kind)) at.push(['in', best((p) => p[1] * 2 + p[0])]); else { const a = best((p) => p[1] * 1.6 - p[0]), b = best((p) => p[1] * 1.6 + p[0]); at.push(['in', a]); if (b > a + 1) at.push(['out', b]); const arm = side(1.5, at.at(-1)![1], hem); if (arm > 0) at.push(['arm', arm]); const w = side(1.37, at.at(-1)![1], hem); if (w > 0 && r[w][1] < 1.42 && dist(r[w], r[hem]) > 0.07) at.push(['waist', w]) }
    at.push(['hem', hem]); const cuts = [-1, ...at.map(([, i]) => i), r.length], calm = (q: Pt[]) => { for (let k = 0; k < 6; k++) q = q.map((p, i) => (i && i < q.length - 1 ? [(q[i - 1][0] + p[0] * 2 + q[i + 1][0]) / 4, (q[i - 1][1] + p[1] * 2 + q[i + 1][1]) / 4] : p)); return q }
    return { pins: [{ id: 'mid', p: [0, top] }, ...at.map(([id, i]) => ({ id, p: r[i] })), { id: 'low', p: [0, low] }], runs: cuts.slice(1).map((c, k) => { const a = k ? r[cuts[k]] : ([0, top] as Pt), b = c < r.length ? r[c] : ([0, low] as Pt); return calm([a, ...r.slice(cuts[k] + 1, c), b]).slice(1, -1) }) }
  }
  const right = half(1), left = half(-1), f = line(right), off = Math.max(...line(left).map((p) => Math.min(...f.map((q) => dist(p, q))))); return { right, left: off < 0.05 ? right : left, back: {} }
}
/** The thread of a half as one line, and where its pins are on it. */
const span = (h: Half) => { const l: Pt[] = [], at: number[] = []; h.pins.forEach(({ p }, i) => { at.push(l.length); l.push(p, ...(h.runs[i] ?? [])) }); return { l, at } }
/**
 * A stretch takes the place of the thread between where it starts and where it ends, and the rest stays exactly as it was.
 * An end by a pin goes to that pin, which may hold a corner. `from` says the stretch starts at the middle: the first pin (0) or the last (-1), which moves to it.
 */
function splice(h: Half, r: Pt[], from?: 0 | -1, snap = 0.035): Half | undefined {
  const { l, at } = span(h), where = (p: Pt) => { const k = at.find((i) => dist(l[i], p) < snap); return k ?? l.reduce((b, q, i) => (dist(q, p) < dist(l[b], p) ? i : b), 0) }
  let i = from === undefined ? where(r[0]) : from ? l.length - 1 : 0, j = where(r.at(-1)!), exact: 'a' | 'b' | '' = from === undefined ? '' : 'a'; if (i === j) return
  if (i > j) { [i, j] = [j, i]; r = r.toReversed(); if (exact) exact = 'b' }
  const n = r.length - 1, da = exact === 'a' ? O : minus(l[i], r[0]), db = exact === 'b' ? O : minus(l[j], r[n]), fade = Math.max(2, Math.min(10, n / 2))
  const s = r.map(([x, y], k): Pt => { const u = Math.max(0, 1 - k / fade), v = Math.max(0, 1 - (n - k) / fade); return [x + da[0] * u + db[0] * v, y + da[1] * u + db[1] * v] }), line = [...l.slice(0, i), ...s, ...l.slice(j + 1)]
  const to = at.map((k) => (k <= i ? k : k >= j ? k - j + i + n : i + Math.round(((k - i) / (j - i)) * n))), held = new Set(to), last = line.length - 1
  for (const [k, pin] of [[i, at.includes(i)], [i + n, at.includes(j)]] as const) if (!pin) for (let t = 0; t < 5; t++) for (let d = -3; d <= 3; d++) { const m = k + d; if (m > 0 && m < last && !held.has(m)) line[m] = [(line[m - 1][0] + line[m][0] * 2 + line[m + 1][0]) / 4, (line[m - 1][1] + line[m][1] * 2 + line[m + 1][1]) / 4] } // no kink where it joins, unless a pin holds a corner there
  const pins = h.pins.map((p, k) => ({ id: p.id, i: to[k] })).filter((p, k, a) => !k || p.i > a[k - 1].i || k === a.length - 1), fit = line.map(([x, y], k): Pt => [k === 0 || k === last ? 0 : Math.max(0.004, x), y])
  return { pins: pins.map((p) => ({ id: p.id, p: fit[p.i] })), runs: pins.slice(0, -1).map((p, k) => fit.slice(p.i + 1, pins[k + 1].i)) }
}
/**
 * Draw a stretch of the edge again. It may start and end anywhere on the thread, on one side or right across the middle.
 * Nothing comes back if the line does not start and end by the edge: then it is only a mark.
 */
export function lay(e: Edge, drawn: Pt[], back: boolean, reach = 0.07): Edge | undefined {
  let l = resampleOpen(drawn, 0.008); if (l.length < 6) return
  for (let k = 0; k < 8; k++) l = l.map((p, i) => (i && i < l.length - 1 ? [(l[i - 1][0] + p[0] * 2 + l[i + 1][0]) / 4, (l[i - 1][1] + p[1] * 2 + l[i + 1][1]) / 4] : p))
  const all = back ? backOf(e) : frontOf(e); if ([l[0], l.at(-1)!].some((p) => Math.min(...all.map((q) => dist(p, q))) > reach)) return
  // the line in parts, one for each side of the middle it runs on. A short end that only strays over the middle is not a part: the line starts or ends at the middle there.
  const parts: Pt[][] = [[l[0]]]; for (let i = 1; i < l.length; i++) if (l[i][0] * parts.at(-1)![0][0] < 0) parts.push([l[i]]); else parts.at(-1)!.push(l[i])
  const short = (p: Pt[]) => dist(p[0], p.at(-1)!) < 0.04 && p.length < 8; let a = false, z = false
  if (parts.length > 1 && short(parts[0])) { parts.shift(); a = true } if (parts.length > 1 && short(parts.at(-1)!)) { parts.pop(); z = true }
  const alike = e.right === e.left, end = (y: number): Own => (Math.abs(y - e.right.pins[0].p[1]) < Math.abs(y - e.right.pins.at(-1)!.p[1]) ? 'mid' : 'low'), out = (p: Pt[]) => p.map(([x, y]): Pt => [Math.abs(x), y]).filter((q) => q[0] > 0.004)
  if (parts.length === 2 && !a && !z) { // right across the middle: where it crosses says which, the top or the hem. Either part may go on round a corner.
    const [p, q] = parts, y = (p.at(-1)![1] + q[0][1]) / 2, which = end(y), P: Pt[] = [[0, y], ...out(p.toReversed())], Q: Pt[] = [[0, y], ...out(q)], [R, L] = q[0][0] > 0 ? [Q, P] : [P, Q]
    if (back) return { ...e, back: { ...e.back, [which]: R } }
    // sides that were alike stay alike only if the line was drawn alike: a slanted hem makes them two
    const near = (A: Pt[], B: Pt[]) => A.every((p) => B.some((q) => dist(p, q) < 0.03)), one = alike && near(R, L) && near(L, R)
    const right = splice(e.right, R, which === 'mid' ? 0 : -1), left = one ? right : splice(e.left, L, which === 'mid' ? 0 : -1); if (!right || !left) return; const r = keepNames(right); return { ...e, right: r, left: one ? r : keepNames(left) }
  }
  if (back || parts.length !== 1) return
  let p = parts[0]; const m = p[Math.floor(p.length / 2)][0] < 0; if (z && !a) p = p.toReversed()
  const from = a || z ? (end(p[0][1]) === 'mid' ? 0 : -1) : undefined, n = splice(m ? e.left : e.right, from === undefined ? out(p) : [[0, p[0][1]], ...out(p)], from); if (!n) return
  const k = keepNames(n); return alike ? { ...e, right: k, left: k } : { ...e, [m ? 'left' : 'right']: k }
}
/** An open line with no two points closer than a step. */
export function resampleOpen(l: Pt[], step: number): Pt[] { const r: Pt[] = [l[0]]; for (const p of l) if (dist(r.at(-1)!, p) >= step) r.push(p); if (dist(r.at(-1)!, l.at(-1)!) > 0) r.push(l.at(-1)!); return r }
/** A shape as seen from behind. */
export const flip = (l: Pt[]): Pt[] => l.map(mir).toReversed()
/** The back hangs on the pins called in and hem, so an edge always has both. */
function keepNames(h: Half): Half { if (['in', 'hem'].every((n) => h.pins.some((p) => p.id === n))) return h; const pins = h.pins.map((p) => ({ ...p })); if (!pins.some((p) => p.id === 'in')) pins[1].id = 'in'; if (!pins.some((p) => p.id === 'hem')) pins.at(-2)!.id = 'hem'; return { ...h, pins } }

/** A strap too narrow for two pins has one, and moves as a whole. */
const narrow = (h: Half) => { const at = (id: string) => h.pins.find((p) => p.id === id)?.p, a = at('in'), b = at('out'); return !!a && !!b && dist(a, b) < 0.07 }
export interface Pin { id: string; half: 'right' | 'left'; /** where it is, as seen from the side you look at */ at: Pt; /** from behind, a pin the back shares with the front is sewn down */ free: boolean }
/** The pins you can see on one side of a garment. */
export function pinsOf(e: Edge, back: boolean): Pin[] {
  return (['right', 'left'] as const).flatMap((half) => e[half].pins.flatMap(({ id, p }): Pin[] => {
    const own = id === 'mid' || id === 'low'; if ((own && half === 'left') || (id === 'out' && narrow(e[half]))) return []
    const q = back && own ? ownRun(e, id)[0] : p, m = half === 'left' ? -1 : 1; return [{ id, half, free: !back || own, at: [q[0] * m * (back ? -1 : 1), q[1]] }]
  }))
}
/**
 * A pin goes to where you put it, and what belongs to it goes along: both sides while they are alike, the other pin of a narrow strap, and the whole hem up and down.
 * From behind only the neck and the hem move, and only up and down.
 */
export function movePin(e: Edge, half: 'right' | 'left', id: string, to: Pt, back: boolean): Edge {
  if (back) return id === 'mid' || id === 'low' ? pullBack(e, id, to[1]) : e
  const p: Pt = [half === 'left' ? -to[0] : to[0], to[1]]
  const one = (h: Half) => {
    const was = h.pins.find((q) => q.id === id)!.p; let n = pull(h, id, p)
    if (id === 'in' && narrow(h)) { const o = h.pins.find((q) => q.id === 'out')!.p; n = pull(n, 'out', [o[0] + p[0] - was[0], o[1] + p[1] - was[1]]) }
    if (id === 'hem') { const low = h.pins.at(-1)!.p; n = pull(n, 'low', [0, low[1] + p[1] - was[1]]) }
    return n
  }
  if (e.right === e.left) { const r = one(e.right); return { ...e, right: r, left: r } }
  return id === 'mid' || id === 'low' ? { ...e, right: one(e.right), left: one(e.left) } : { ...e, [half]: one(e[half]) }
}
