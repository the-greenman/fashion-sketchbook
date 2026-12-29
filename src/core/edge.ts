import { dist, resample, smooth, type Pt } from './geom.ts'
import { HUNG, type Kind } from './kind.ts'

/** The edge of a garment is a thread held by pins. Each half runs from the middle of the top round the side to the middle of the hem, as if it were the right one (x from 0 up). */
/** The thread is pulled taut: between its pins it is one smooth curve, and it only turns sharply at a pin that holds a corner. So `runs` always follow from the pins. */
export interface Half { pins: { id: string; p: Pt; corner?: boolean }[]; /** the thread between one pin and the next, without its ends */ runs: Pt[][] }
export interface Edge { right: Half; left: Half; /** While the halves are two: the pins that still move as a pair, by name. Left out, none does. Pins on the middle belong to both and are not named. */ pairs?: string[]; /** what the back has of its own, middle first; its ends are the front's pins */ back: Partial<Record<Own, Pt[]>> }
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
/** One smooth stretch from b to c, without its ends, on its way from a and to d. */
function curve(a: Pt, b: Pt, c: Pt, d: Pt): Pt[] {
  const n = Math.max(3, Math.min(48, Math.round(dist(b, c) / 0.012))), t1 = Math.sqrt(dist(a, b)) + 1e-6, t2 = t1 + Math.sqrt(dist(b, c)) + 1e-6, t3 = t2 + Math.sqrt(dist(c, d)) + 1e-6
  const mix = (p: Pt, q: Pt, tp: number, tq: number, t: number): Pt => [(p[0] * (tq - t) + q[0] * (t - tp)) / (tq - tp), (p[1] * (tq - t) + q[1] * (t - tp)) / (tq - tp)]
  return Array.from({ length: n - 1 }, (_, k) => { const t = t1 + ((k + 1) / n) * (t2 - t1), A1 = mix(a, b, 0, t1, t), A2 = mix(b, c, t1, t2, t), A3 = mix(c, d, t2, t3, t), [x, y] = mix(mix(A1, A2, 0, t2, t), mix(A2, A3, t1, t3, t), t1, t2, t); return [Math.max(0.004, x), y] as Pt })
}
/** Pull the thread taut through its pins. It runs on over the middle to the `other` half, unless the pin there holds a corner; with both sides alike it crosses level. */
export function taut(pins: Half['pins'], other = pins): Half {
  const n = pins.length, past = (b: Pt, c: Pt): Pt => [2 * b[0] - c[0], 2 * b[1] - c[1]]
  return { pins, runs: pins.slice(0, -1).map((b, i) => { const c = pins[i + 1]; return curve(b.corner ? past(b.p, c.p) : i === 0 ? mir(other[1].p) : pins[i - 1].p, b.p, c.p, c.corner ? past(c.p, b.p) : i === n - 2 ? mir(other.at(-2)!.p) : pins[i + 2].p) }) }
}
const toLine = (p: Pt, l: Pt[]) => { let best = Infinity; for (let i = 1; i < l.length; i++) { const a = l[i - 1], b = l[i], vx = b[0] - a[0], vy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / (vx * vx + vy * vy || 1))); best = Math.min(best, Math.hypot(p[0] - a[0] - vx * t, p[1] - a[1] - vy * t)) } return best }
const turns = (l: Pt[], i: number, k = 3) => { const a = l[Math.max(0, i - k)], p = l[i], b = l[Math.min(l.length - 1, i + k)], t = Math.abs(Math.atan2(b[1] - p[1], b[0] - p[0]) - Math.atan2(p[1] - a[1], p[0] - a[0])); return Math.min(t, 2 * Math.PI - t) > 0.9 }
const fresh = (pins: Half['pins']) => { let n = 1; while (pins.some((p) => p.id === 'p' + n)) n++; return 'p' + n }
/**
 * A drawn thread becomes a taut one: pins go in where the drawn line strays from the taut one, until the two agree to within `eps`.
 * `which` names the stretches to look at; the others are taut already and keep their pins.
 */
function fit(h: Half, which?: Set<number>, eps = 0.012): Half {
  let pins = h.pins, drawn = h.runs.map((r, k) => (!which || which.has(k) ? r : []))
  for (let round = 0; round < 40; round++) {
    const t = taut(pins); let at = -1, far = eps, where = -1
    drawn.forEach((r, k) => { const l = [pins[k].p, ...t.runs[k], pins[k + 1].p]; r.forEach((q, i) => { if (dist(q, pins[k].p) < 0.03 || dist(q, pins[k + 1].p) < 0.03) return; const f = toLine(q, l); if (f > far) { far = f; at = k; where = i } }) })
    if (at < 0) return t
    const r = drawn[at], whole = [pins[at].p, ...r, pins[at + 1].p]
    pins = [...pins.slice(0, at + 1), { id: fresh(pins), p: r[where], ...(turns(whole, where + 1) && { corner: true }) }, ...pins.slice(at + 1)]; drawn = [...drawn.slice(0, at), r.slice(0, where), r.slice(where + 1), ...drawn.slice(at + 1)]
  }
  return taut(pins)
}
/** An edge kept before threads were taut: pins go in to hold the shape it had. Sides that were alike stay alike. */
export function tautEdge(e: Edge): Edge {
  const as = (h: Half, t: Half) => h.runs.every((r, k) => r.length === t.runs[k].length && r.every((p, i) => dist(p, t.runs[k][i]) < 1e-6)), one = (h: Half, o: Half) => (as(h, taut(h.pins)) || as(h, taut(h.pins, o.pins)) ? h : fit(h)), right = one(e.right, e.left); if (e.left === e.right) return { ...e, right, left: right }
  const left = one(e.left, e.right); return tied({ ...e, right, left: { ...left, pins: [right.pins[0], ...left.pins.slice(1, -1), right.pins.at(-1)!] } })
}

// --- the two sides: alike, or two halves of which some pins are still a pair (I51)
const middle = (id: string) => id === 'mid' || id === 'low', beyond = (half: 'right' | 'left') => (half === 'right' ? 'left' : 'right')
const at = (h: Half, id: string) => h.pins.find((p) => p.id === id), still = (a?: Half['pins'][number], b?: Half['pins'][number]) => !!a && !!b && a.id === b.id && dist(a.p, b.p) < 1e-9 && !a.corner === !b.corner
const pairsOf = (e: Edge) => (e.left === e.right ? e.right.pins.map((p) => p.id).filter((id) => !middle(id)) : (e.pairs ?? []))
/** This pin goes its own way, whatever the other side does. */
const alone = (e: Edge, id: string) => !middle(id) && !pairsOf(e).includes(id)
/** Over the middle the thread runs on from one half to the other, so each is pulled taut with the other in view. */
const tied = (e: Edge): Edge => ({ ...e, right: taut(e.right.pins, e.left.pins), left: taut(e.left.pins, e.right.pins) })
/** An edge with these halves. Of the pins said to be a pair, those that lie alike are one; when every pin is, the two sides are alike again. A pin on the middle goes for both where either half moved it. */
export function joined(e: Edge, right: Half, left: Half, said: string[] = pairsOf(e)): Edge {
  const { pairs: _, ...rest } = e, both = (i: 0 | -1) => { const r = right.pins.at(i)!, l = left.pins.at(i)!; return still(r, e.right.pins.at(i)) ? l : r }, half = (h: Half): Half => ({ ...h, pins: [both(0), ...h.pins.slice(1, -1), both(-1)] }), R = half(right), L = half(left)
  const pairs = R.pins.map((p) => p.id).filter((id) => !middle(id) && said.includes(id) && still(at(R, id), at(L, id)))
  if (pairs.length && pairs.length === R.pins.length - 2 && R.pins.length === L.pins.length && R.pins.every((p, i) => p.id === L.pins[i].id)) { const h = taut(R.pins); return { ...rest, right: h, left: h } }
  return tied({ ...rest, right: R, left: L, ...(pairs.length && { pairs }) })
}
/** Every pin goes its own way. */
export const apart = (e: Edge): Edge => { const { pairs: _, ...rest } = e; return { ...rest, left: e.left === e.right ? { ...e.right } : e.left } }
/** the pins that go where this one goes: a strap too narrow for two shows one */
const along = (h: Half, id: string) => (id === 'in' && narrow(h) ? ['in', 'out'] : [id])
/** Let one pin go from its twin. Nothing moves yet. */
export function letGo(e: Edge, half: 'right' | 'left', id: string): Edge | undefined { if (middle(id) || !at(e[half], id)) return; const go = along(e[half], id), pairs = pairsOf(e).filter((x) => !go.includes(x)); return { ...apart(e), ...(pairs.length && { pairs }) } }
/** Bring a pin back to its twin: it goes to where the twin is, and from then on they move as a pair. Nothing comes back if it has no twin. */
export function bringBack(e: Edge, half: 'right' | 'left', id: string): Edge | undefined {
  const h = e[half], o = e[beyond(half)], go = along(h, id).filter((x) => at(o, x)); if (middle(id) || !at(h, id) || !go.includes(id)) return; if (!alone(e, id)) return e
  let n: Half = { ...h, pins: h.pins.map((p) => (go.includes(p.id) ? at(o, p.id)! : p)) }; const rise = id === 'hem' ? (at(o, id)!.p[1] - at(h, id)!.p[1]) / 2 : 0
  let m = o; if (rise) { const low = h.pins.at(-1)!.p, to: Pt = [0, low[1] + rise]; n = pull(n, 'low', to); m = pull(o, 'low', to) }
  return half === 'right' ? joined(e, n, m, [...pairsOf(e), ...go]) : joined(e, m, n, [...pairsOf(e), ...go])
}
/** New pins of one half get names that the other half does not have, or they would pass for twins. */
const named = (h: Half, was: Half, other: Half): Half => { const pins = h.pins.map((p) => ({ ...p })); for (const p of pins) if (!at(was, p.id) && at(other, p.id)) p.id = fresh([...pins, ...other.pins, ...was.pins]); return { ...h, pins } }
/** One half was changed along a stretch. If every pin there is one of a pair, the other half is changed with it. */
function withTwin(e: Edge, half: 'right' | 'left', next: Half): Edge {
  const was = e[half], o = e[beyond(half)], n = named(next, was, o), W = was.pins, N = n.pins, put = (x: Half, said?: string[]) => (half === 'right' ? joined(e, n, x, said) : joined(e, x, n, said))
  let a = 0, b = 0; while (a < Math.min(W.length, N.length) && still(W[a], N[a])) a++; while (b < Math.min(W.length, N.length) - a && still(W.at(-1 - b), N.at(-1 - b))) b++
  const from = Math.max(0, a - 1), old = W.slice(from, W.length - Math.max(0, b - 1)), i = o.pins.findIndex((p) => p.id === old[0]?.id), same = i >= 0 && old.every((p, k) => !alone(e, p.id) && o.pins[i + k]?.id === p.id)
  if (!same) return put(o); const now = N.slice(from, N.length - Math.max(0, b - 1)); return put({ ...o, pins: [...o.pins.slice(0, i), ...now, ...o.pins.slice(i + old.length)] }, [...pairsOf(e), ...now.map((p) => p.id)])
}
/** Move a pin. The thread on both sides of it comes along, as far as the next pins. */
export function pull(h: Half, id: string, to: Pt): Half {
  const i = h.pins.findIndex((p) => p.id === id); if (i < 0) return h
  const p: Pt = [i === 0 || i === h.pins.length - 1 ? 0 : Math.max(0.01, to[0]), to[1]]
  return taut(h.pins.map((q, k) => (k === i ? { ...q, p } : q)))
}
export function pullBack(e: Edge, which: Own, y: number): Edge { const r = ownRun(e, which), d: Pt = [0, y - r[0][1]]; return { ...e, back: { ...e.back, [which]: [[0, y], ...carry(r.slice(1, -1), d, O), r.at(-1)!] } } }

/** Put pins in a drawn shape where a dressmaker would: shoulders, underarm, waist, corners of the hem, and then wherever the shape needs one more. The wobble between them is gone: the thread is taut. */
export function pinned(o: Pt[], kind: Kind): Edge {
  const s = smooth(resample(o, 0.008), 3), half = (m: 1 | -1): Half => {
    const l = m > 0 ? s : s.map(mir), top = l.filter((p) => Math.abs(p[0]) < 0.02).reduce((a, b) => (b[1] > a[1] ? b : a), [0, -9] as Pt)[1], low = l.filter((p) => Math.abs(p[0]) < 0.02).reduce((a, b) => (b[1] < a[1] ? b : a), [0, 9] as Pt)[1]
    let r = l.filter((p) => p[0] > 0.004); const i0 = l.findIndex((p, i) => p[0] > 0.004 && l.at(i - 1)![0] <= 0.004); if (i0 > 0) r = [...l.slice(i0), ...l.slice(0, i0)].filter((p) => p[0] > 0.004)
    if (Math.abs(r[0][1] - top) > Math.abs(r.at(-1)![1] - top)) r = r.toReversed()
    const best = (f: (p: Pt) => number) => r.reduce((b, p, i) => (f(p) > f(r[b]) ? i : b), 0), side = (y: number, a: number, b: number) => { let k = -1; for (let i = a + 4; i < b - 4; i++) if (k < 0 || Math.abs(r[i][1] - y) < Math.abs(r[k][1] - y)) k = i; return k }
    const hem = best((p) => p[0] - p[1]), at: [string, number][] = []
    if (HUNG.includes(kind)) at.push(['in', best((p) => p[1] * 2 + p[0])]); else { const a = best((p) => p[1] * 1.6 - p[0]), b = best((p) => p[1] * 1.6 + p[0]); at.push(['in', a]); if (b > a + 1) at.push(['out', b]); const arm = side(1.5, at.at(-1)![1], hem); if (arm > 0) at.push(['arm', arm]); const w = side(1.37, at.at(-1)![1], hem); if (w > 0 && r[w][1] < 1.42 && dist(r[w], r[hem]) > 0.07) at.push(['waist', w]) }
    at.push(['hem', hem]); const cuts = [-1, ...at.map(([, i]) => i), r.length], calm = (q: Pt[]) => { for (let k = 0; k < 6; k++) q = q.map((p, i) => (i && i < q.length - 1 ? [(q[i - 1][0] + p[0] * 2 + q[i + 1][0]) / 4, (q[i - 1][1] + p[1] * 2 + q[i + 1][1]) / 4] : p)); return q }
    const steep = (q: Pt, y: number) => Math.abs(q[1] - y) > 0.7 * Math.abs(q[0]), sharp = (c: boolean) => (c ? { corner: true } : {})
    return fit({ pins: [{ id: 'mid', p: [0, top], ...sharp(steep(r[Math.min(5, r.length - 1)], top)) }, ...at.map(([id, i]) => ({ id, p: r[i], ...sharp(turns(r, i)) })), { id: 'low', p: [0, low], ...sharp(steep(r[Math.max(0, r.length - 6)], low)) }], runs: cuts.slice(1).map((c, k) => { const a = k ? r[cuts[k]] : ([0, top] as Pt), b = c < r.length ? r[c] : ([0, low] as Pt); return calm([a, ...r.slice(cuts[k] + 1, c), b]).slice(1, -1) }) })
  }
  const right = half(1), left = half(-1), f = line(right), off = Math.max(...line(left).map((p) => Math.min(...f.map((q) => dist(p, q))))); if (off < 0.05) return { right, left: right, back: {} }
  const names = ['mid', 'in', 'out', 'arm', 'waist', 'hem', 'low'], own = left.pins.map((p) => ({ ...p })); for (const p of own) if (!names.includes(p.id) && at(right, p.id)) p.id = fresh([...own, ...right.pins]) // what the drawing put on one side only is no twin of what it put on the other
  return tied({ right, left: { ...left, pins: own }, back: {} })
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
  const pins = h.pins.map((p, k) => ({ ...p, i: to[k], was: at[k] })).filter((p, k, a) => !k || k === a.length - 1 || p.was <= i || p.was >= j || p.id === 'in' || p.id === 'hem').filter((p, k, a) => !k || p.i > a[k - 1].i || k === a.length - 1), put = line.map(([x, y], k): Pt => [k === 0 || k === last ? 0 : Math.max(0.004, x), y])
  return fit({ pins: pins.map(({ i: at, was: _, ...p }) => ({ ...p, p: put[at] })), runs: pins.slice(0, -1).map((p, k) => put.slice(p.i + 1, pins[k + 1].i)) }, new Set(pins.flatMap((p, k) => (k < pins.length - 1 && p.i < i + n && pins[k + 1].i > i ? [k] : []))))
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
    const from = which === 'mid' ? 0 : -1, right = splice(e.right, R, from); if (!right) return; const r = keepNames(right); if (one) return { ...e, right: r, left: r }
    const left = splice(e.left, L, from); return left && joined(e, r, named(keepNames(left), e.left, r))
  }
  if (back || parts.length !== 1) return
  let p = parts[0]; const m = p[Math.floor(p.length / 2)][0] < 0; if (z && !a) p = p.toReversed()
  const from = a || z ? (end(p[0][1]) === 'mid' ? 0 : -1) : undefined, n = splice(m ? e.left : e.right, from === undefined ? out(p) : [[0, p[0][1]], ...out(p)], from); if (!n) return
  const k = keepNames(n); return alike ? { ...e, right: k, left: k } : withTwin(e, m ? 'left' : 'right', k)
}
/** An open line with no two points closer than a step. */
export function resampleOpen(l: Pt[], step: number): Pt[] { const r: Pt[] = [l[0]]; for (const p of l) if (dist(r.at(-1)!, p) >= step) r.push(p); if (dist(r.at(-1)!, l.at(-1)!) > 0) r.push(l.at(-1)!); return r }
/** A shape as seen from behind. */
export const flip = (l: Pt[]): Pt[] => l.map(mir).toReversed()
/** The back hangs on the pins called in and hem, so an edge always has both. */
function keepNames(h: Half): Half { if (['in', 'hem'].every((n) => h.pins.some((p) => p.id === n))) return h; const pins = h.pins.map((p) => ({ ...p })); if (!pins.some((p) => p.id === 'in')) pins[1].id = 'in'; if (!pins.some((p) => p.id === 'hem')) pins.at(-2)!.id = 'hem'; return { ...h, pins } }

/** A strap too narrow for two pins has one, and moves as a whole. */
const narrow = (h: Half) => { const at = (id: string) => h.pins.find((p) => p.id === id)?.p, a = at('in'), b = at('out'); return !!a && !!b && dist(a, b) < 0.07 }
export interface Pin { id: string; half: 'right' | 'left'; /** where it is, as seen from the side you look at */ at: Pt; /** the thread turns sharply here */ corner: boolean; /** from behind, a pin the back shares with the front is sewn down */ free: boolean; /** it was let go from its twin, or never had one */ alone: boolean }
/** The pins you can see on one side of a garment. */
export function pinsOf(e: Edge, back: boolean): Pin[] {
  return (['right', 'left'] as const).flatMap((half) => e[half].pins.flatMap(({ id, p }): Pin[] => {
    const own = id === 'mid' || id === 'low'; if ((own && half === 'left') || (id === 'out' && narrow(e[half]))) return []
    const q = back && own ? ownRun(e, id)[0] : p, m = half === 'left' ? -1 : 1; return [{ id, half, corner: !!e[half].pins.find((x) => x.id === id)!.corner, free: !back || own, alone: alone(e, id), at: [q[0] * m * (back ? -1 : 1), q[1]] }]
  }))
}
/**
 * A pin goes to where you put it, and what belongs to it goes along: its twin, unless it was let go; the other pin of a narrow strap; and the whole hem up and down. With a hem pin that is alone the middle goes half as far, so the hem slants.
 * From behind only the neck and the hem move, and only up and down.
 */
export function movePin(e: Edge, half: 'right' | 'left', id: string, to: Pt, back: boolean): Edge {
  if (back) return id === 'mid' || id === 'low' ? pullBack(e, id, to[1]) : e
  const p: Pt = [half === 'left' ? -to[0] : to[0], to[1]]
  const lone = alone(e, id), one = (h: Half) => {
    const was = h.pins.find((q) => q.id === id)!.p; let n = pull(h, id, p)
    if (id === 'in' && narrow(h)) { const o = h.pins.find((q) => q.id === 'out')!.p; n = pull(n, 'out', [o[0] + p[0] - was[0], o[1] + p[1] - was[1]]) }
    if (id === 'hem') { const low = h.pins.at(-1)!.p; n = pull(n, 'low', [0, low[1] + (p[1] - was[1]) * (lone ? 0.5 : 1)]) }
    return n
  }
  if (e.right === e.left) { const r = one(e.right); return { ...e, right: r, left: r } }
  if (!lone) return joined(e, one(e.right), one(e.left)); const n = one(e[half]), o = id === 'hem' ? pull(e[beyond(half)], 'low', n.pins.at(-1)!.p) : e[beyond(half)]; return half === 'right' ? joined(e, n, o) : joined(e, o, n)
}

/**
 * What a tap or a hold is about, when nothing is dragged: a pin, or the bare thread. The pin itself comes first, then the thread, and only a touch that is on neither goes to the nearest pin.
 * All in one measure, whichever it is. `reach` is how far a touch may be off.
 */
export function meant(pins: Pt[], thread: Pt[], at: Pt, reach: number): number | 'thread' | undefined {
  const far = pins.map((p) => dist(p, at)), k = far.reduce((b, d, i) => (b < 0 || d < far[b] ? i : b), -1)
  if (k >= 0 && far[k] < reach * 0.75) return k
  return thread.some((q) => dist(q, at) < reach) ? 'thread' : k >= 0 && far[k] < reach * 2.5 ? k : undefined
}

/** Change what a pin is about: on both halves while it is one of a pair. */
function onPin(e: Edge, half: 'right' | 'left', id: string, f: (h: Half) => Half | undefined): Edge | undefined {
  if (e.right === e.left) { const h = f(e.right); return h && { ...e, right: h, left: h } }
  const both = !alone(e, id), right = both || half === 'right' ? f(e.right) : e.right, left = both || half === 'left' ? f(e.left) : e.left; return right && left && joined(e, right, left)
}
/** Put a pin in the thread where it is touched. Between two pins that are each one of a pair it gets a twin too. Nothing comes back when the touch is off the thread, or on a pin. */
export function addPin(e: Edge, to: Pt, reach = 0.04): Edge | undefined {
  const half = to[0] < 0 && e.left !== e.right ? 'left' : 'right', p: Pt = [Math.abs(to[0]), to[1]]
  const h = e[half], { l, at } = span(h), k = l.reduce((b, q, i) => (dist(q, p) < dist(l[b], p) ? i : b), 0); if (dist(l[k], p) > reach || h.pins.some((q) => dist(q.p, l[k]) < 0.025)) return
  const after = at.findLastIndex((i) => i <= k), next = taut([...h.pins.slice(0, after + 1), { id: fresh([...h.pins, ...e[beyond(half)].pins]), p: l[k] }, ...h.pins.slice(after + 1)]); return e.right === e.left ? { ...e, right: next, left: next } : withTwin(e, half, next)
}
/** Take a pin out, and the thread closes over the gap. The two pins on the middle stay, and so do enough to hold a shape. */
export const takePin = (e: Edge, half: 'right' | 'left', id: string) => onPin(e, half, id, (h) => (id === 'mid' || id === 'low' || h.pins.length < 5 || !h.pins.some((p) => p.id === id) ? undefined : taut(keepNames({ ...h, pins: h.pins.filter((p) => p.id !== id) }).pins)))
/** A pin holds a corner, or lets the thread run smoothly through. */
export const pinCorner = (e: Edge, half: 'right' | 'left', id: string, corner: boolean) => onPin(e, half, id, (h) => (h.pins.some((p) => p.id === id) ? taut(h.pins.map((p) => (p.id === id ? { id, p: p.p, ...(corner && { corner }) } : p))) : undefined))
