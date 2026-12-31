import type { Pt } from './geom.ts'
import type { Drawn, Pale } from './page.ts'
import type { Raster } from './photo.ts'
import type { Pose } from './pose.ts'
import type { Joints } from './register.ts'

/**
 * The printed figures of a paper notebook, known again. A notebook repeats its figures, so one that somebody has said the pose of stands right by itself the next time.
 * What is remembered is its pale lines, small, and where a drawing hid them. Two photos of the same figure differ in size, place and slant, and in what is drawn over it. The lines that show on both must agree.
 */
export const WIDE = 104, HIGH = 280
/** What can be seen of a printed figure: its lines, and where nobody can tell. A page is `HIGH` cells high, and the figure stands in the middle. */
export interface Traces { line: Uint8Array; hidden: Uint8Array }
/** A printed figure as the notebook keeps it. `I` is whatever holds pixels, as in `book.ts`. */
export interface Known<I> { id: string; lines: I; /** none is the straight figure */ pose?: Pose; /** where its joints are, in cells of its picture */ joints: Joints }

/** What shows of the figure under one drawing, and how to get from its cells to the page's pixels. `x` is the middle of the figure. */
export function tracesOf({ w: W, h: H, bold, parts }: Pale, all: Drawn[], one: Drawn, x: number): { it: Traces; toPage: (p: Pt) => Pt; toCells: (p: Pt) => Pt } {
  const f = H / HIGH, left = x / 2 / f - WIDE / 2, line = new Uint8Array(WIDE * HIGH), hidden = new Uint8Array(WIDE * HIGH), c = (one.box[0] + one.box[2]) / 2; let from = 0, to = W
  for (const d of all) if (d !== one) { const o = (d.box[0] + d.box[2]) / 2; if (o < c) from = Math.max(from, (d.box[2] + one.box[0]) / 4); else to = Math.min(to, (d.box[0] + one.box[2]) / 4) }
  for (let j = 0; j < HIGH; j++) for (let i = 0; i < WIDE; i++) { const a = (i + left) * f; if (a < from || a + f > to || a < 0 || a + f > W) { hidden[j * WIDE + i] = 1; continue } for (let v = Math.floor(j * f); v < (j + 1) * f && v < H; v++) for (let u = Math.floor(a); u < a + f && u < W; u++) if (bold[v * W + u]) hidden[j * WIDE + i] = 1 }
  for (const { box: [l, t, r, b], at } of parts) { if (Math.hypot(r - l, b - t) < 9 || b - t < 6 || l < 4 || r > W - 5 || b > H * 0.975) continue /* a speck, a ruled line, or the page's own edge */; for (const p of at) { const i = Math.floor((p % W) / f - left), j = Math.floor(((p / W) | 0) / f); if (i >= 0 && i < WIDE && j < HIGH && !hidden[j * WIDE + i]) line[j * WIDE + i] = 1 } }
  return { it: { line, hidden }, toPage: ([i, j]) => [(i + left) * f * 2, j * f * 2], toCells: ([a, b]) => [a / 2 / f - left, b / 2 / f] }
}
/** The traces as a small picture to keep, and back: lines are black, what was hidden is grey, and the rest is clear. */
export function pictured({ line, hidden }: Traces): Raster { const data = new Uint8ClampedArray(WIDE * HIGH * 4); for (let i = 0; i < line.length; i++) if (line[i] || hidden[i]) data.set(line[i] ? [0, 0, 0, 255] : [190, 190, 190, 255], i * 4); return { width: WIDE, height: HIGH, data } }
export function traced({ width, height, data }: Raster): Traces | undefined { if (width !== WIDE || height !== HIGH) return; const line = new Uint8Array(WIDE * HIGH), hidden = new Uint8Array(WIDE * HIGH); for (let i = 0; i < line.length; i++) if (data[i * 4 + 3] > 127) (data[i * 4] < 90 ? line : hidden)[i] = 1; return { line, hidden } }

/** x' = a x + b y + c, y' = d x + e y + f */
type Affine = [number, number, number, number, number, number]
const go = (m: Affine, [x, y]: Pt): Pt => [m[0] * x + m[1] * y + m[2], m[3] * x + m[4] * y + m[5]]
const back = (m: Affine): Affine => { const d = m[0] * m[4] - m[1] * m[3], a = m[4] / d, b = -m[1] / d, c = -m[3] / d, e = m[0] / d; return [a, b, -a * m[2] - b * m[5], c, e, -c * m[2] - e * m[5]] }
/** made ready to be compared: the cells with a line, and from every cell the way to the nearest */
interface Ready { hidden: Uint8Array; pts: Pt[]; near: Int32Array; far: Float32Array }
function ready({ line, hidden }: Traces): Ready {
  const pts: Pt[] = [], near = new Int32Array(line.length).fill(-1), far = new Float32Array(line.length).fill(99); line.forEach((v, i) => { if (v) { near[i] = pts.length; far[i] = 0; pts.push([(i % WIDE) + 0.5, ((i / WIDE) | 0) + 0.5]) } })
  const from = (i: number, k: number) => { if (near[k] < 0) return; const p = pts[near[k]], d = Math.hypot(p[0] - (i % WIDE) - 0.5, p[1] - ((i / WIDE) | 0) - 0.5); if (d < far[i]) { far[i] = d; near[i] = near[k] } }
  for (let n = 0; n < 2; n++) { for (let i = WIDE + 1; i < line.length; i++) for (const k of [i - 1, i - WIDE, i - WIDE - 1, i - WIDE + 1]) from(i, k); for (let i = line.length - WIDE - 2; i >= 0; i--) for (const k of [i + 1, i + WIDE, i + WIDE + 1, i + WIDE - 1]) from(i, k) }
  return { hidden, pts, near, far }
}
/** the cell of `b` a line of `a` comes to, if it can be told there whether there is a line */
const lands = (a: Pt, b: Ready, m: Affine) => { const [u, v] = go(m, a), x = Math.floor(u), y = Math.floor(v), i = y * WIDE + x; return x < 0 || y < 0 || x >= WIDE || y >= HIGH || b.hidden[i] ? -1 : i }
function off(a: Ready, b: Ready, m: Affine, step: number, cap: number) { let t = 0, n = 0; const w = back(m); for (const [p, q, k] of [[a, b, m], [b, a, w]] as const) for (let i = 0; i < p.pts.length; i += step) { const c = lands(p.pts[i], q, k); if (c >= 0) { n++; t += Math.min(cap, q.far[c]) } } return n < 100 / step ? cap : t / n }
/** The turn, size, slant and place that take each first spot nearest to its second. */
function best(l: [Pt, Pt][]): Affine | undefined {
  let A = 0, B = 0, C = 0, D = 0, E = 0; const F = l.length, r = [0, 0, 0, 0, 0, 0]; for (const [[x, y], [u, v]] of l) { A += x * x; B += x * y; C += x; D += y * y; E += y; r[0] += x * u; r[1] += y * u; r[2] += u; r[3] += x * v; r[4] += y * v; r[5] += v }
  const d = A * (D * F - E * E) - B * (B * F - C * E) + C * (B * E - C * D); if (Math.abs(d) < 1e-3) return; const I = [D * F - E * E, C * E - B * F, B * E - C * D, A * F - C * C, B * C - A * E, A * D - B * B].map((v) => v / d), row = (p: number, q: number, w: number) => [I[0] * p + I[1] * q + I[2] * w, I[1] * p + I[3] * q + I[4] * w, I[2] * p + I[4] * q + I[5] * w]
  return [...row(r[0], r[1], r[2]), ...row(r[3], r[4], r[5])] as Affine
}
/** no photo slants a page more than this */
const likely = (m: Affine) => m[0] > 0.8 && m[0] < 1.25 && m[4] > 0.8 && m[4] < 1.25 && Math.abs(m[1]) < 0.13 && Math.abs(m[3]) < 0.13
/** From a first guess, closer in each go: lines are drawn to the nearest line of the other, and those with none near have no say. */
function settle(a: Ready, b: Ready, m: Affine): Affine {
  for (const reach of [10, 8, 6, 5, 4, 3, 3, 2.5, 2.5, 2]) {
    const l: [Pt, Pt][] = [], w = back(m); for (const p of a.pts) { const i = lands(p, b, m); if (i >= 0 && b.far[i] <= reach) l.push([p, b.pts[b.near[i]]]) } for (const q of b.pts) { const i = lands(q, a, w); if (i >= 0 && a.far[i] <= reach) l.push([a.pts[a.near[i]], q]) }
    const k = l.length < 60 ? undefined : best(l); if (!k || !likely(k)) break; m = k
  }
  return m
}
/** The share of `a`'s lines that are on `b` too, how many could be looked for, and at how many heights of the body, out of five. */
const agree = (a: Ready, b: Ready, m: Affine) => { let n = 0, t = 0; const at = [0, 0, 0, 0, 0]; for (const p of a.pts) { const i = lands(p, b, m); if (i >= 0) { n++; if (b.far[i] <= 1.5) { t++; at[Math.min(4, Math.max(0, Math.floor((p[1] - 20) / 46)))]++ } } } return { n, share: n ? t / n : 0, heights: at.filter((c) => c >= 15).length } }

/**
 * Whether two traces are of the same printed figure: how sure, from 0 to 1, and the way from the cells of `a` to those of `b`. Nothing if they are not, or if too little shows on both to tell.
 * Their lines lie on each other all over; or, where one of the two has smudges and stray pencil beside it, nearly all lines of the cleaner one are found on the other, and more than half the other way.
 * One stretch of the body alone is never enough: many figures share a head, or their legs. To be asked once more is better than a figure that stands wrong.
 */
export function sameFigure(a: Ready, b: Ready): { sure: number; to: (p: Pt) => Pt } | undefined {
  const tries: { v: number; m: Affine }[] = []; for (const s of [0.88, 0.94, 1, 1.06, 1.12]) for (let x = -24; x <= 24; x += 4) for (let y = -28; y <= 28; y += 4) { const m: Affine = [s, 0, (WIDE / 2) * (1 - s) + x, 0, s, (HIGH / 2) * (1 - s) + y]; tries.push({ v: off(a, b, m, 5, 8), m }) }
  let m: Affine | undefined, least = 5; for (const t of tries.sort((p, q) => p.v - q.v).slice(0, 8)) { const k = settle(a, b, t.m), v = off(a, b, k, 1, 5); if (v < least) { least = v; m = k } }
  if (!m) return; const p = agree(a, b, m), q = agree(b, a, back(m)), [hi, lo] = p.share > q.share ? [p, q] : [q, p], way = m
  if (hi.heights < 2 || p.n + q.n < 180 || !(least <= 0.8 || (hi.share >= (hi.n < 400 ? 0.94 : 0.92) && lo.share >= 0.55 && hi.n >= 180))) return
  return { sure: hi.share, to: (c) => go(way, c) }
}
/** Which of the figures the notebook knows stands here, and the way from its cells to these. */
export function recall<I>(it: Traces, known: readonly Known<I>[], read: (lines: I) => Traces | undefined): { is: Known<I>; to: (p: Pt) => Pt } | undefined {
  const here = ready(it); let top = 0, found: { is: Known<I>; to: (p: Pt) => Pt } | undefined; for (const is of known) { const t = read(is.lines), s = t && sameFigure(ready(t), here); if (s && s.sure > top) { top = s.sure; found = { is, to: s.to } } } return found
}
/** Enough lines to be known by. Plain paper has none. */
export const enough = (t: Traces) => t.line.reduce((n, v) => n + v, 0) >= 130
/** How much of a figure shows. Of two photos of the same figure, the one that shows more is worth keeping. */
export const shows = (t: Traces) => t.hidden.reduce((n, v) => n + (v ? 0 : 1), 0)
/** more figures than any notebook prints */
export const MOST = 60
