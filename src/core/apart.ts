import { area, type Pt } from './geom.ts'
import { highlighted } from './pick.ts'
import { enclosed, findRegions, slide } from './photo.ts'

/** A drawing as the picker sees it, w by h points: all marks, the pen lines, and the colours (four numbers a point). */
export interface Drawing { ink: Float32Array; lines: Uint8Array; data: ArrayLike<number>; w: number; h: number }
/** Where the body is behind the drawing, in the same points: the height of the waist, the middle, and how many points a metre is. With `neck`, where the neck sits on the shoulders. */
export interface Behind { waist: number; mid: number; metre: number; neck?: Pt }
/** What a tap could mean. `one`: all that is drawn there as one garment. `two`: only the part above or below the waist, with the other part beside it. */
export interface Tapped { one: Pt[]; two?: { mine: Pt[]; other: Pt[]; below: boolean; /** the height it is parted at, and how far that goes across */ at: number; from: number; to: number }; /** the drawing itself says it is two: a line there, or another colour */ sure: boolean }

/** Gaps that are closed when an outline does not meet, in metres: the smallest that does it. */
const GAPS = [0.003, 0.012, 0.025, 0.04]
/** A closed part smaller than this share of its garment is something on it, as a pocket. */
const PART = 0.12

/** The marks without those on the head and beside the neck, unless it was tapped up there. */
function bared({ ink, w, h }: Drawing, tap: Pt, [x, y]: Pt, m: number) {
  const chin = Math.min(h, Math.round(y - 0.06 * m)), side = 0.1 * m, up = Math.round(y - 0.01 * m), off = (px: number, py: number) => py < chin || (py < up && Math.abs(px - x) > side)
  return off(tap[0], tap[1]) ? ink : ink.map((v, i) => (off(i % w, (i / w) | 0) ? 0 : v))
}

/**
 * What somebody means who taps a drawing. It always comes to something if anything is drawn round the tap: a gap in the outline is closed,
 * and a drawing that goes on past the waist is given both ways, as one garment and as two, for a choice only a person can make.
 * What is drawn on the head, or beside the neck, is hair or a hat, and does not come along with what is worn below it.
 * `at` moves where the two part.
 */
export function tapped(all: Drawing, tap: Pt, body: Behind, at?: number): Tapped | undefined {
  const d = body.neck ? { ...all, ink: bared(all, tap, body.neck, body.metre) } : all, { ink, lines, w, h } = d, n = w * h, m = body.metre, glow = new Uint8Array(n), tx = Math.round(tap[0]), ty = Math.round(tap[1])
  for (let y = Math.max(0, ty - 2); y <= Math.min(h - 1, ty + 2); y++) for (let x = Math.max(0, tx - 2); x <= Math.min(w - 1, tx + 2); x++) glow[y * w + x] = 1
  const round = (mask: Float32Array) => findRegions(mask, w, h, { threshold: 0.5, close: 0.006, fill: true, blur: 0 })[0]?.outline
  const spread = (from: number, ok: (i: number) => boolean) => { const got = new Float32Array(n), todo = ok(from) ? [from] : []; if (todo.length) got[from] = 1; while (todo.length) { const i = todo.pop()!, x = i % w; for (const k of [x ? i - 1 : i, x < w - 1 ? i + 1 : i, i - w, i + w]) if (k >= 0 && k < n && !got[k] && ok(k)) { got[k] = 1; todo.push(k) } } return got }
  const drawn = whole(), closed = highlighted(ink, lines, glow, w, h, true), one = drawn && round(drawn); if (!drawn || !one) return closed && { one: closed, sure: true }
  /** the closed part under the tap, if it is a garment and not something on one */
  const part = (of: Pt[]) => (closed && Math.abs(area(closed)) > PART * Math.abs(area(of)) ? closed : of)
  const cut = waist(drawn); if (!cut) return { one: part(one), sure: true }
  const y = Math.round(at ?? cut.y), run = across(drawn, y); if (!run) return { one: part(one), sure: true }
  const wall = (i: number) => i >= y * w + run[0] && i <= y * w + run[1], mid = Math.round((run[0] + run[1]) / 2)
  let low = spread((y + 1) * w + mid, (i) => !!drawn[i] && !wall(i)); if (low[(y - 1) * w + mid]) low = drawn.map((v, i) => (v && i > y * w ? 1 : 0)) // the two hang together round the side, as by a sleeve that touches the skirt: straight across, then
  const top = drawn.map((v, i) => (v && !low[i] ? 1 : 0)), [a, b] = [round(top), round(low)]; if (!a || !b) return { one: part(one), sure: true }
  const below = !!low[ty * w + tx], mine = below ? b : a, ys = closed?.map((p) => p[1]), own = !!ys && at === undefined && (below ? Math.min(...ys) > y - 0.05 * m : Math.max(...ys) < y + 0.05 * m)
  return { one, two: { mine: own ? part(mine) : mine, other: below ? a : b, below, at: y, from: run[0], to: run[1] }, sure: at === undefined ? cut.sure : true }

  /** all that is drawn round the tap, filled, its gaps closed no more than it takes */
  function whole() {
    const solid = ink.map((v) => (v > 0.05 ? 1 : 0))
    for (const gap of GAPS) { const r = Math.max(1, Math.round((gap * m) / 2)), f = slide(solid, w, h, r, Math.max); enclosed(f, w, h); const s = slide(f, w, h, r, Math.min); if (s[ty * w + tx]) return spread(ty * w + tx, (i) => !!s[i]) }
  }
  /** where the drawing goes across the middle of the body at this height */
  function across(a: Float32Array, y: number): [number, number] | undefined {
    let x = Math.round(body.mid); if (!a[y * w + x]) return; let z = x; while (x > 0 && a[y * w + x - 1]) x--; while (z < w - 1 && a[y * w + z + 1]) z++; return [x, z]
  }
  /** Where two garments would meet: at a line or a change of colour near the waist, or else where it is narrowest. Nothing, if the drawing does not go on past the waist. */
  function waist(a: Float32Array) {
    const up = Math.round(body.waist - 0.1 * m), down = Math.round(body.waist + 0.17 * m); if (up < 0 || down >= h || !across(a, up) || !across(a, down)) return
    const thick = slide(Float32Array.from(lines), w, h, Math.round(0.008 * m), Math.max), near = Math.round(0.012 * m), far = Math.round(0.05 * m)
    const shade = (y0: number, y1: number, [x0, x1]: [number, number]) => { const c = [0, 0, 0]; let k = 0; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x += 2) { const i = y * w + x; if (lines[i]) continue; const s = d.data[i * 4 + 3] / 255; for (let q = 0; q < 3; q++) c[q] += d.data[i * 4 + q] * s + 255 * (1 - s); k++ } return c.map((v) => v / (k || 1)) }
    let best: { y: number; score: number; sure: boolean } | undefined, widest = 0; const rows: { y: number; run: [number, number] }[] = []
    for (let y = Math.round(body.waist - 0.09 * m); y <= body.waist + 0.09 * m; y++) { const run = across(a, y); if (run) { rows.push({ y, run }); widest = Math.max(widest, run[1] - run[0]) } }
    for (const { y, run } of rows) {
      const [x0, x1] = run, edge = Math.min(Math.round(0.015 * m), (x1 - x0) >> 2); let on = 0; for (let x = x0 + edge; x <= x1 - edge; x++) on += thick[y * w + x]
      const line = on / (x1 - x0 - 2 * edge + 1), p = shade(y - far, y - near, run), q = shade(y + near, y + far, run), other = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) / 441
      const sure = line > 0.7 || other > 0.16, score = (line > 0.7 ? line : 0) + (other > 0.16 ? other * 2 : 0) - ((x1 - x0) / widest) * 0.6 - (Math.abs(y - body.waist) / m) * 2
      if (!best || score > best.score) best = { y, score, sure }
    }
    return best
  }
}

/**
 * Whether a line runs down the middle of what hangs from the waist, to its hem: that is how most people draw trousers whose legs touch.
 * `legs`: it begins where legs part, so that is what it is. `maybe`: it comes down from the waist, and could be a seam of a skirt. Other lines that reach the hem are pleats, and then it is one of them.
 */
export function middleLine(d: Pick<Drawing, 'lines' | 'w' | 'h'>, outline: Pt[], body: Behind, crotch: number): 'legs' | 'maybe' | undefined {
  const m = body.metre, across = (y: number) => outline.flatMap((a, i) => { const b = outline[(i + 1) % outline.length]; return a[1] > y === b[1] > y ? [] : [a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1])] })
  const foot = Math.max(...outline.flatMap((a, i) => { const b = outline[(i + 1) % outline.length]; return a[0] > body.mid === b[0] > body.mid ? [] : [a[1] + ((b[1] - a[1]) * (body.mid - a[0])) / (b[0] - a[0])] })), hem = foot - 0.03 * m; if (!(hem - crotch > 0.08 * m)) return
  const from = crotch + Math.min(0.25 * m, 0.4 * (hem - crotch)) // nobody begins the line just where the legs of the body do
  const on = (y: number, x0: number, x1: number) => { for (let x = Math.max(0, Math.round(x0)); x <= Math.min(d.w - 1, Math.round(x1)); x++) if (d.lines[Math.round(y) * d.w + x]) return true; return false }
  /** the share of the rows between two heights where this is so */
  const share = (a: number, b: number, ok: (y: number) => boolean) => { let n = 0, k = 0; for (let y = Math.round(a); y <= b; y++) { n++; if (ok(y)) k++ } return n ? k / n : 0 }
  const middle = (y: number) => on(y, body.mid - 0.035 * m, body.mid + 0.035 * m); if (share(from, hem, middle) < 0.85) return
  const beside = (s: 1 | -1) => share((from + hem) / 2, hem, (y) => { const x = across(y), end = s > 0 ? Math.max(...x) : Math.min(...x), a = body.mid + s * 0.055 * m, b = end - s * 0.035 * m; return s * (b - a) > 0 && on(y, Math.min(a, b), Math.max(a, b)) })
  if (beside(1) > 0.6 && beside(-1) > 0.6) return
  return share(body.waist + 0.04 * m, crotch - 0.08 * m, middle) > 0.6 ? 'maybe' : 'legs'
}
