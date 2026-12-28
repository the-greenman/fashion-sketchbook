import Delaunator from 'delaunator'
import Constrainautor from '@kninnug/constrainautor'
import { area, dist, inside, type Pt } from './geom.ts'
import type { Edging } from './library.ts'
import type { Sewn } from './sew.ts'

/**
 * A hem cut into teeth, scallops or waves. The hem is sewn a little higher, and what the repeat says is put on below it as cloth: more triangles of the same pieces,
 * so it hangs, is dyed and shows on the flat pieces like the rest. The number of repeats is whole, so they meet all the way round.
 */
/** Between two teeth this much cloth is left under the hem they are put on, or they would hang by a point. */
const BAND = 0.006
/** How much higher the hem is cut, so that the tips end where it was drawn. */
export const raised = (e?: Edging) => (e ? e.deep + BAND : 0)

/** `below`: free edges above this height are armholes and necklines, and stay as they are. */
export function edged(s: Sewn, e: Edging, below: number): Sewn {
  interface Bit { a: number; b: number; fa: Pt; fb: Pt; panel: number; /** away from the cloth, on the flat and in the room */ nf: Pt; n: number[] }
  const N = s.pos.length / 3, once = new Map<number, number>(), at = (v: number) => s.pos.slice(v * 3, v * 3 + 3)
  s.tri.forEach((a, t) => { const b = s.tri[t % 3 === 2 ? t - 2 : t + 1], k = Math.min(a, b) * N + Math.max(a, b); if (once.has(k)) once.set(k, -1); else once.set(k, t) })
  const from = new Map<number, Bit>(), into = new Set<number>()
  for (const t of once.values()) if (t >= 0) {
    const o = t - (t % 3), [i, j, k] = [t, o + ((t + 1) % 3), o + ((t + 2) % 3)], [a, b, c] = [s.tri[i], s.tri[j], s.tri[k]], panel = s.panel[o / 3], A = at(a), B = at(b), C = at(c); if (s.panels[panel].arm || (A[1] + B[1]) / 2 > below) continue
    const u = B.map((v, x) => v - A[x]), w = C.map((v, x) => A[x] - v), l2 = u.reduce((q, v) => q + v * v, 0) || 1, f = u.reduce((q, v, x) => q + v * w[x], 0) / l2, n = w.map((v, x) => v - u[x] * f), l = Math.hypot(...n) || 1
    if (n[1] / l > -0.45) continue // the side of a slit or of an open front does not look down
    const fa = s.flat[i], fb = s.flat[j], fc = s.flat[k], L = dist(fa, fb) || 1, side = Math.sign((fb[0] - fa[0]) * (fc[1] - fa[1]) - (fb[1] - fa[1]) * (fc[0] - fa[0])) || 1
    from.set(a, { a, b, fa, fb, panel, n: n.map((v) => v / l), nf: [((fb[1] - fa[1]) / L) * side, (-(fb[0] - fa[0]) / L) * side] }); into.add(b)
  }
  const out: Sewn = { ...s, pos: [...s.pos], tri: [...s.tri], flat: [...s.flat], panel: [...s.panel], seams: [...s.seams] }
  const breaks = (p: Bit, q: Bit) => p.panel !== q.panel || dist(p.fb, q.fa) > 1e-6
  // --- the hem, one unbroken stretch at a time: all the way round, or from one side of an opening to the other
  while (from.size) {
    const start = [...from.keys()].find((v) => !into.has(v)) ?? [...from.values()].find((b) => { const next = from.get(b.b); return next && breaks(b, next) })?.b ?? from.keys().next().value!
    const line: Bit[] = []; for (let v: number | undefined = start; v !== undefined && from.has(v); ) { const b: Bit = from.get(v)!; from.delete(v); line.push(b); v = b.b }
    const whole = line.at(-1)!.b === line[0].a, far = [0]; for (const b of line) far.push(far.at(-1)! + dist(b.fa, b.fb)); const long = far.at(-1)!; if (long < e.wide * 0.6) continue
    const times = Math.max(1, Math.round(long / e.wide)), wide = long / times
    /** how far down the repeat goes, so far along the hem */
    const deep = (d: number) => { const x = Math.max(0, Math.min(100, ((d / wide) % 1) * 100)), i = Math.max(1, e.line.findIndex((p) => p[0] >= x)), [x0, y0] = e.line[i - 1], [x1, y1] = e.line[i]; return BAND + (e.deep * (y0 + ((y1 - y0) * (x - x0)) / (x1 - x0 || 1))) / 100 }
    const tips: [number, number][] = Array.from({ length: times }, (_, k) => e.line.slice(k ? 1 : 0).map(([x, y]): [number, number] => [(k + x / 100) * wide, BAND + (e.deep * y) / 100])).flat()
    for (let i = 1; i < tips.length; i++) if (tips[i][0] - tips[i - 1][0] < 5e-4) tips[i][0] = tips[i - 1][0] + 5e-4 // straight down is a hair aslant
    const lean = (k: number) => { const p = line[k - 1] ?? (whole ? line.at(-1)! : line[0]), q = line[k] ?? (whole ? line[0] : line.at(-1)!), n = p.n.map((v, x) => v + q.n[x]), l = Math.hypot(...n) || 1; return n.map((v) => v / l) }, leans = far.map((_, k) => lean(k))
    /** a point so far along the hem and so far below it, in the room */
    const put = (k: number, d: number, down: number) => { const f = (d - far[k]) / (far[k + 1] - far[k] || 1), A = at(line[k].a), B = at(line[k].b); out.pos.push(...A.map((v, x) => v + (B[x] - v) * f + (leans[k][x] + (leans[k + 1][x] - leans[k][x]) * f) * down)); return out.pos.length / 3 - 1 }
    const first = put(0, 0, deep(0)); let left = first
    // --- one flat piece at a time: what hangs under it is filled as any piece is, with its rim kept
    for (let i = 0; i < line.length; ) {
      let j = i + 1; while (j < line.length && !breaks(line[j - 1], line[j])) j++
      const d0 = far[i], d1 = far[j], end = j === line.length, low = tips.filter(([d]) => d > d0 + 1.5e-3 && d < d1 - 1.5e-3), right = end && whole ? first : put(j - 1, d1, end ? tips.at(-1)![1] : deep(d1))
      const spot = (d: number) => { let k = i; while (k < j - 1 && far[k + 1] < d) k++; return k }, norm = (k: number): Pt => { const p = line[Math.max(i, k - 1)].nf, q = line[Math.min(j - 1, k)].nf, l = Math.hypot(p[0] + q[0], p[1] + q[1]) || 1; return [(p[0] + q[0]) / l, (p[1] + q[1]) / l] }
      const flat = (d: number, down: number): Pt => { const k = spot(d), f = (d - far[k]) / (far[k + 1] - far[k] || 1), b = line[k], p = norm(k), q = norm(k + 1); return [b.fa[0] + (b.fb[0] - b.fa[0]) * f + (p[0] + (q[0] - p[0]) * f) * down, b.fa[1] + (b.fb[1] - b.fa[1]) * f + (p[1] + (q[1] - p[1]) * f) * down] }
      const yl = out.pos, under = (v: number, d: number) => { const k = spot(d), f = (d - far[k]) / (far[k + 1] - far[k] || 1), A = at(line[k].a), B = at(line[k].b); return Math.hypot(...A.map((q, x) => q + (B[x] - q) * f - yl[v * 3 + x])) }
      // the rim there is, and back along the new edge: laid out straight, so that a curved hem cannot fold over itself
      const rim = [...Array.from({ length: j - i + 1 }, (_, k) => ({ d: far[i + k], down: 0, v: i + k < line.length ? line[i + k].a : line.at(-1)!.b })), { d: d1, down: under(right, d1), v: right }, ...low.toReversed().map(([d, down]) => ({ d, down, v: put(spot(d), d, down) })), { d: d0, down: under(left, d0), v: left }]
      const P = rim.map((p): Pt => [p.d, -p.down]), F = rim.map((p, k) => (k <= j - i ? (k < j - i ? line[i + k].fa : line[j - 1].fb) : flat(p.d, p.down))), del = Delaunator.from(P); new Constrainautor(del, P.map((_, k) => [k, (k + 1) % P.length] as [number, number]))
      const turn = Math.sign(area([line[i].fb, line[i].fa, flat((far[i] + far[i + 1]) / 2, 0.01)])) || 1
      for (let t = 0; t < del.triangles.length; t += 3) { let [a, b, c] = del.triangles.slice(t, t + 3); if (Math.abs(area([P[a], P[b], P[c]])) < 1e-9 || !inside(P, (P[a][0] + P[b][0] + P[c][0]) / 3, (P[a][1] + P[b][1] + P[c][1]) / 3)) continue
        if (Math.sign(area([F[a], F[b], F[c]])) !== turn) [b, c] = [c, b]; out.tri.push(rim[a].v, rim[b].v, rim[c].v); out.flat.push(F[a], F[b], F[c]); out.panel.push(line[i].panel) }
      if (i || whole) out.seams.push([line[i].a, left]) // the seam between two pieces runs on to the new edge
      left = right; i = j
    }
  }
  return out
}
