import { dist, type Pt } from './geom.ts'
import { evenKeep, nearestOn, rimOf, type FlatCut, type Panel } from './sew.ts'

/**
 * The way back: from a place on the figure, seen from the front, to the place on the flat piece that lies there.
 * A piece knows where a flat point goes on the body and not the way back, so the sewn garment is asked: which triangle that faces the viewer
 * has the place inside it, and where on the flat was that triangle cut from.
 */
/** What the way back needs of a sewn garment: `Sewn` is one, and so is a `GarmentMesh` with its pattern. */
export interface Worn { pos: ArrayLike<number>; tri: ArrayLike<number>; /** flat place of each corner of each triangle */ flat: Pt[]; panel: ArrayLike<number>; panels: Panel[] }
export interface Hit { tri: number; panel: number; flat: Pt; z: number; /** how squarely the cloth faces the viewer there: 1 square on, 0 edge on */ facing: number; /** -1 if the flat piece is seen mirrored there */ hand: 1 | -1 }
export interface View { hits(p: Pt): Hit[]; on(p: Pt, panel: number, least?: number): Hit | undefined; seen(p: Pt): Hit | undefined }

const CELL = 0.02
/** The garment as seen from the front (`back`: from behind, x still as the drawing has it). Only cloth that faces the viewer is seen. */
export function viewOf(s: Worn, back = false): View {
  const n = s.tri.length / 3, sz = back ? -1 : 1, X = (v: number) => s.pos[v * 3], Y = (v: number) => s.pos[v * 3 + 1], Z = (v: number) => s.pos[v * 3 + 2] * sz
  const grid = new Map<number, number[]>(), key = (i: number, j: number) => (i + 500) * 4096 + j, facing = new Float32Array(n), facingOf = (t: number) => { const [a, b, c] = [s.tri[t * 3], s.tri[t * 3 + 1], s.tri[t * 3 + 2]], u = [X(b) - X(a), Y(b) - Y(a), Z(b) - Z(a)], w = [X(c) - X(a), Y(c) - Y(a), Z(c) - Z(a)], nx = u[1] * w[2] - u[2] * w[1], ny = u[2] * w[0] - u[0] * w[2], nz = u[0] * w[1] - u[1] * w[0]; return (nz * sz) / (Math.hypot(nx, ny, nz) || 1) }
  for (let t = 0; t < n; t++) { facing[t] = facingOf(t); if (facing[t] <= 1e-6) continue; const v = [0, 1, 2].map((k) => s.tri[t * 3 + k]), x0 = Math.min(...v.map(X)), x1 = Math.max(...v.map(X)), y0 = Math.min(...v.map(Y)), y1 = Math.max(...v.map(Y))
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let j = Math.floor(y0 / CELL); j <= Math.floor(y1 / CELL); j++) { const k = key(i, j), l = grid.get(k); if (l) l.push(t); else grid.set(k, [t]) } }
  const hits = ([x, y]: Pt): Hit[] => { const out: Hit[] = []
    for (const t of grid.get(key(Math.floor(x / CELL), Math.floor(y / CELL))) ?? []) { const [a, b, c] = [s.tri[t * 3], s.tri[t * 3 + 1], s.tri[t * 3 + 2]], den = (X(b) - X(a)) * (Y(c) - Y(a)) - (X(c) - X(a)) * (Y(b) - Y(a)); if (Math.abs(den) < 1e-14) continue
      const u = ((x - X(a)) * (Y(c) - Y(a)) - (X(c) - X(a)) * (y - Y(a))) / den, w = ((X(b) - X(a)) * (y - Y(a)) - (x - X(a)) * (Y(b) - Y(a))) / den; if (u < -1e-9 || w < -1e-9 || u + w > 1 + 1e-9) continue
      const A = s.flat[t * 3], B = s.flat[t * 3 + 1], C = s.flat[t * 3 + 2], fa = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1])
      out.push({ tri: t, panel: s.panel[t], flat: [A[0] + (B[0] - A[0]) * u + (C[0] - A[0]) * w, A[1] + (B[1] - A[1]) * u + (C[1] - A[1]) * w], z: Z(a) + (Z(b) - Z(a)) * u + (Z(c) - Z(a)) * w, facing: facing[t], hand: fa * den * sz > 0 ? 1 : -1 }) }
    return out }
  const best = (l: Hit[]) => l.reduce<Hit | undefined>((a, b) => (!a || b.z > a.z ? b : a), undefined)
  return { hits, on: (p, panel, least = 0) => best(hits(p).filter((h) => h.panel === panel && h.facing >= least)), seen: (p) => best(hits(p)) }
}

export interface LaidPiece { panel: number; key: string; /** metres of the drawn line it carries, and how much of that is not hidden behind another piece */ drawn: number; seen: number; /** metres on the flat, with what was added to reach the rim */ long: number; ends: { how: 'rim' | 'carried on'; /** why it had to be carried on: the cloth was cut away or turns from the viewer there, or the drawn line itself stops */ why?: 'cloth ends' | 'line stops'; /** metres added on the flat to reach the rim */ by: number; /** how far the end was from the rim before it was put on it */ off: number }[]; /** the least squarely any of it faced the viewer */ facing: number; /** gaps in it that were gone straight over on the flat */ bridged: number }
export interface Laid { cuts: FlatCut[]; pieces: LaidPiece[]; dropped: LaidPiece[] }
export class CannotLay extends Error {}

const X = (a: Pt, b: Pt, c: Pt) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
const crosses = (rim: Pt[], a: Pt, b: Pt) => { for (let i = 0; i < rim.length; i++) { const c = rim[i], d = rim[(i + 1) % rim.length]; if (X(a, b, c) * X(a, b, d) < 0 && X(c, d, a) * X(c, d, b) < 0) return true } return false }
/** Where a ray from `o` along `d` first meets a closed line. */
function ray(rim: Pt[], o: Pt, d: Pt): Pt | undefined { let best = Infinity; for (let i = 0; i < rim.length; i++) { const a = rim[i], b = rim[(i + 1) % rim.length], ex = b[0] - a[0], ey = b[1] - a[1], den = d[0] * ey - d[1] * ex; if (Math.abs(den) < 1e-14) continue; const t = ((a[0] - o[0]) * ey - (a[1] - o[1]) * ex) / den, u = ((a[0] - o[0]) * d[1] - (a[1] - o[1]) * d[0]) / den; if (t > 1e-7 && u >= -1e-9 && u <= 1 + 1e-9 && t < best) best = t } return best < Infinity ? [o[0] + d[0] * best, o[1] + d[1] * best] : undefined }

/**
 * Lay a line drawn on the figure onto the flat pieces. Each piece the line is seen to cross gets its part of the line, carried on to the rim at both ends.
 * `STEP` is how finely the drawn line is walked, `LEAST` how squarely cloth must face the viewer to be trusted, `SHORT` the least a piece must show of the line to be parted by it,
 * `REACH` how far a line that stops inside a piece is carried on to the rim, `OVER` how far a line may run over a seam into the next piece and be forgiven.
 */
export function layLine(s: Worn, line: Pt[], seam: string, { /** how long a thread is: the points of the laid line lie this far apart */ h = 0.028, back = false, STEP = 0.001, LEAST = 0.25, SHORT = 0.015, REACH = 0.02, OVER = 0.04, ON_RIM = 5e-4, JUMP = 0.012, view = viewOf(s, back) } = {}): Laid {
  // the line, a millimetre at a time
  const P: Pt[] = [line[0]]; for (let i = 1; i < line.length; i++) { const a = line[i - 1], b = line[i], n = Math.max(1, Math.ceil(dist(a, b) / STEP)); for (let k = 1; k <= n; k++) P.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]) }
  const front = P.map((p) => view.seen(p)), panels = [...new Set(front.flatMap((h) => (h ? [h.panel] : [])))]
  if (!panels.length) throw new CannotLay('That line is not on the cloth.')
  const cuts: FlatCut[] = [], pieces: LaidPiece[] = [], dropped: LaidPiece[] = []
  for (const p of panels) {
    const rim = rimOf(s.panels[p]).pts, H = P.map((q) => view.on(q, p, LEAST)), joined = (a: Hit | undefined, b: Hit | undefined) => !!a && !!b && dist(a.flat, b.flat) < JUMP && !crosses(rim, a.flat, b.flat), onRim = (q: Pt) => nearestOn(rim, q).d < ON_RIM
    // --- stretches of the line that lie on this piece without a break
    const runs: { i: number; j: number; hits: Hit[] }[] = []
    for (let i = 0; i < P.length; i++) { if (!H[i]) continue; let j = i; while (j + 1 < P.length && joined(H[j], H[j + 1])) j++
      // the true ends lie between two steps: halve the gap until they are found
      const edge = (inn: number, out: number): Hit => { if (out < 0 || out >= P.length) return H[inn]!; let a = P[inn], b = P[out], got = H[inn]!; for (let k = 0; k < 14; k++) { const c: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], h = view.on(c, p, LEAST); if (joined(h, got)) { a = c; got = h! } else b = c } return got }
      runs.push({ i, j, hits: [edge(i, i - 1), ...H.slice(i, j + 1).map((h) => h!), edge(j, j + 1)] }); i = j }
    // --- two stretches with a gap between them that is no seam are one: the cloth between was cut away (a neckline), or turns from the viewer, and the line goes straight over on the flat
    const whole: (typeof runs)[] = []; for (const r of runs) { const last = whole.at(-1)?.at(-1), a = last?.hits.at(-1)!.flat, b = r.hits[0].flat; if (last && !onRim(a!) && !onRim(b) && !crosses(rim, a!, b)) whole.at(-1)!.push(r); else whole.push([r]) }
    for (const w of whole) {
      const i0 = w[0].i, j1 = w.at(-1)!.j, hits = w.flatMap((r) => r.hits), flat = hits.map((h) => h.flat).filter((q, k, l) => !k || dist(q, l[k - 1]) > 1e-9)
      const info: LaidPiece = { panel: p, key: s.panels[p].key, drawn: w.reduce((n, r) => n + (r.j - r.i) * STEP, 0), seen: w.reduce((n, r) => n + front.slice(r.i, r.j + 1).filter((h) => h?.panel === p).length * STEP, 0), long: 0, ends: [], facing: Math.min(...hits.map((h) => h.facing)), bridged: w.length - 1 }
      if (info.seen < SHORT || flat.length < 2) { dropped.push(info); continue }
      // each end goes to the rim: it is there already at a seam, and is carried straight on where the cloth was cut away or turns from the viewer
      const onward = (l: Pt[]) => { const end = l.at(-1)!; let k = l.length - 2, far = 0; while (k > 0 && far < 0.01) { far += dist(l[k], l[k + 1]); k-- } return ray(rim, end, [end[0] - l[k][0], end[1] - l[k][1]]) }
      const stopsShort = (l: Pt[], is: boolean) => { if (!is || onRim(l.at(-1)!)) return false; const to = onward(l); return !to || dist(l.at(-1)!, to) > REACH }
      // a short piece that the drawn line stops in is the line running a little over a seam: left out, not refused
      if (info.drawn < OVER && (stopsShort(flat.toReversed(), i0 === 0) || stopsShort(flat, j1 === P.length - 1))) { dropped.push(info); continue }
      const reach = (l: Pt[], stops: boolean): Pt[] => { const end = l.at(-1)!, near = nearestOn(rim, end); if (near.d < ON_RIM) { info.ends.push({ how: 'rim', by: 0, off: near.d }); return [...l.slice(0, -1), near.at] }
        const to = onward(l); if (!to) throw new CannotLay('That line does not reach the edge of the piece.')
        if (stops && dist(end, to) > REACH) throw new CannotLay(`The line stops in the middle of the ${s.panels[p].name.toLowerCase()}. Draw it from edge to edge, or stop it at a seam.`)
        info.ends.push({ how: 'carried on', why: stops ? 'line stops' : 'cloth ends', by: dist(end, to), off: near.d }); return [...l, to] }
      const all = reach(reach(flat.toReversed(), i0 === 0).toReversed(), j1 === P.length - 1); for (let k = 1; k < all.length; k++) info.long += dist(all[k - 1], all[k])
      cuts.push({ seam, panel: p, line: evenKeep(all, Math.max(1, Math.round(info.long / h))), hand: hits.reduce((n, h) => n + h.hand, 0) >= 0 ? 1 : -1 }); pieces.push(info) }
  }
  if (!cuts.length) throw new CannotLay('That line only touches the cloth. Draw it right across a piece, from edge to edge.')
  for (let a = 0; a < cuts.length; a++) for (let b = a; b < cuts.length; b++) if (cuts[a].panel === cuts[b].panel) { const l = cuts[a].line, m = cuts[b].line; for (let i = 0; i + 1 < l.length; i++) for (let k = a === b ? i + 2 : 0; k + 1 < m.length; k++) if (X(l[i], l[i + 1], m[k]) * X(l[i], l[i + 1], m[k + 1]) < 0 && X(m[k], m[k + 1], l[i]) * X(m[k], m[k + 1], l[i + 1]) < 0) throw new CannotLay('The line crosses itself. Draw it so that it does not.') }
  return { cuts, pieces, dropped }
}
