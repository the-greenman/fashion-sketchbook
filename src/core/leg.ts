import type { Figure } from './figure.ts'
import { resample, smooth, type Pt } from './geom.ts'
import type { Ring } from './mould.ts'
import { LEG_GAP } from './sim.ts'

/**
 * The dummy from the waist down, one side of it: half the trunk as far as the legs part, and one leg below that.
 * Both sides are alike, so there is one, in a frame where outwards is x positive; the other leg is its mirror image.
 * A trouser leg goes round these rings as a skirt goes round the whole dummy's.
 */
const STEP = 0.01, N = 96, TOP = 150, DIRS = 48, SIN = Array.from({ length: DIRS }, (_, d) => Math.sin((d / DIRS) * 2 * Math.PI)), COS = Array.from({ length: DIRS }, (_, d) => Math.cos((d / DIRS) * 2 * Math.PI))
const hull = (P: Pt[]) => {
  P = P.toSorted((a, b) => a[0] - b[0] || a[1] - b[1])
  const half = (q: Pt[]) => { const h: Pt[] = []; for (const p of q) { while (h.length > 1 && (h.at(-1)![0] - h.at(-2)![0]) * (p[1] - h.at(-2)![1]) - (h.at(-1)![1] - h.at(-2)![1]) * (p[0] - h.at(-2)![0]) <= 0) h.pop(); h.push(p) } h.pop(); return h }
  return [...half(P), ...half(P.reverse())]
}
/** A ring round one side, and how far round it the seams are: `side` is the outside of the leg, where the outseam runs. */
export interface HalfRing extends Ring { /** metres from the outseam forwards to the middle of the body, where the front seam runs; 0 below where the legs part */ cf: number; /** and backwards to the back seam */ cb: number; /** the skin's own reach, without ease */ inner: number; outer: number }

export class Legs {
  /** the height at which the legs part */
  readonly crotch: number
  /** below this the foot begins: a trouser leg goes on down as it was at the ankle, and rests on the foot */
  readonly ankle: number
  private slices: Pt[][]
  /**
   * `pad` is how much thicker than the figure's the legs are to be. With it this is the body as the solver has it: one convex shape for each bone, the legs' padded (see LEG_PADDING).
   * Such a shape bridges every hollow of the skin it was made from, up and down as well as round, and cloth has to start outside it.
   */
  constructor(fig: Figure, pad = 1) {
    const part = (v: number) => { let k = 0; for (let j = 1; j < 4; j++) if (fig.skinWeight[v * 4 + j] > fig.skinWeight[v * 4 + k]) k = j; return fig.bones[fig.skinIndex[v * 4 + k]].part }
    const P = fig.positions, I = fig.index, all: Pt[][] = Array.from({ length: TOP }, () => []); let crotch = 9
    for (let t = 0; t < I.length; t += 3) {
      const v = [I[t], I[t + 1], I[t + 2]]; if (v.some((i) => !['torso', 'leg'].includes(part(i)))) continue
      for (let k = 0; k < 3; k++) {
        const a = v[k] * 3, b = v[(k + 1) % 3] * 3, y0 = Math.min(P[a + 1], P[b + 1]), y1 = Math.max(P[a + 1], P[b + 1])
        if (P[a] * P[b] < 0) crotch = Math.min(crotch, P[a + 1] + ((P[b + 1] - P[a + 1]) * P[a]) / (P[a] - P[b]))
        if (pad === 1) for (let s = Math.max(0, Math.ceil(y0 / STEP)); s * STEP <= y1 && s < TOP; s++) { const w = (s * STEP - P[a + 1]) / (P[b + 1] - P[a + 1] || 1); all[s].push([Math.abs(P[a] + (P[b] - P[a]) * w), P[a + 2] + (P[b + 2] - P[a + 2]) * w]) }
      }
    }
    this.crotch = crotch; this.ankle = 2 * (fig.bones.find((b) => b.name.startsWith('foot'))?.a[1] ?? 0.07)
    if (pad !== 1) fig.bones.forEach((bone, bi) => {
      if (!['torso', 'leg'].includes(bone.part) || /Root/.test(bone.name)) return
      // the furthest point of this bone's skin in each direction, a centimetre of height at a time
      const far = new Float64Array(TOP * DIRS).fill(-Infinity), at = new Float32Array(TOP * DIRS * 2), { a, b } = bone, e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l2 = e[0] * e[0] + e[1] * e[1] + e[2] * e[2] || 1; let n = 0
      for (let v = 0; v < P.length / 3; v++) for (let j = 0; j < 4; j++) if (fig.skinIndex[v * 4 + j] === bi && fig.skinWeight[v * 4 + j] > 0.35) {
        const q = [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]]; if (bone.part === 'leg') { const t = ((q[0] - a[0]) * e[0] + (q[1] - a[1]) * e[1] + (q[2] - a[2]) * e[2]) / l2; for (let x = 0; x < 3; x++) { const c = a[x] + e[x] * t; q[x] = c + (q[x] - c) * pad }; const sd = Math.sign(a[0] + b[0]) || 1; q[0] = sd * Math.max(sd * q[0], Math.min(LEG_GAP, sd * P[v * 3])) }
        const k = Math.round(q[1] / STEP), x = Math.abs(q[0]); n++; if (k < 0 || k >= TOP) break
        for (let d = 0; d < DIRS; d++) { const w = x * SIN[d] + q[2] * COS[d]; if (w > far[k * DIRS + d]) { far[k * DIRS + d] = w; at[(k * DIRS + d) * 2] = x; at[(k * DIRS + d) * 2 + 1] = q[2] } }
        break
      }
      if (n < 8) return
      // between two heights a convex shape reaches at least as far as a straight line from one to the other
      for (let d = 0; d < DIRS; d++) { const top: number[] = []; for (let k = 0; k < TOP; k++) { const w = far[k * DIRS + d]; if (w === -Infinity) continue
          while (top.length > 1) { const i = top.at(-2)!, j = top.at(-1)!; if ((far[j * DIRS + d] - far[i * DIRS + d]) * (k - i) <= (w - far[i * DIRS + d]) * (j - i)) top.pop(); else break } top.push(k) }
        for (let i = 0; i + 1 < top.length; i++) for (let k = top[i]; k <= top[i + 1]; k++) { const f = (k - top[i]) / (top[i + 1] - top[i]), p = (top[i] * DIRS + d) * 2, q = (top[i + 1] * DIRS + d) * 2; all[k].push([at[p] + (at[q] - at[p]) * f, at[p + 1] + (at[q + 1] - at[p + 1]) * f]) } }
    })
    // above the fork the middle of the body closes the half
    for (let s = Math.ceil(crotch / STEP); s < TOP; s++) { if (all[s].length < 6) continue; const h = hull(all[s]), least = Math.min(...h.map((p) => p[0])), z = h.filter((p) => p[0] < least + 0.03).map((p) => p[1]); all[s].push([0, Math.min(...z)], [0, Math.max(...z)]) }
    this.slices = all.map((p) => (p.length > 5 ? hull(p) : [])); for (let i = 1; i < TOP; i++) if (!this.slices[i].length) this.slices[i] = this.slices[i - 1]; for (let i = TOP - 2; i >= 0; i--) if (!this.slices[i].length) this.slices[i] = this.slices[i + 1]
  }
  private rays: ({ cx: number; cz: number; r: number[] } | undefined)[] = []
  /** How far the skin is from the middle of one slice, by direction. */
  private one(k: number) {
    return (this.rays[k] ??= (() => { const h = this.slices[k], xs = h.map((p) => p[0]), zs = h.map((p) => p[1]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2
      return { cx, cz, r: Array.from({ length: N }, (_, j) => {
        const a = (j / N) * 2 * Math.PI, dx = Math.sin(a), dz = Math.cos(a); let best = 0
        for (let q = 0; q < h.length; q++) { const [ax, az] = h[q], [bx, bz] = h[(q + 1) % h.length], ex = bx - ax, ez = bz - az, den = dx * ez - dz * ex; if (Math.abs(den) < 1e-12) continue; const t = ((ax - cx) * ez - (az - cz) * ex) / den, u = ((ax - cx) * dz - (az - cz) * dx) / den; if (t > 0 && u >= -1e-6 && u <= 1 + 1e-6) best = Math.max(best, t) }
        return best
      }) } })())
  }
  /** `even` slices each way are taken together: the widest of them, then the mean of that. A leg of cloth cannot follow every step in the body it goes round. */
  private radius(y: number, even = 0) {
    const s = Math.max(1, Math.min(TOP - 2, y / STEP)), i = Math.floor(s), f = s - i, fork = Math.ceil(this.crotch / STEP) - 1
    const wide = (k: number) => { const a = this.one(k); if (!even || k > fork) return a; const r = a.r.slice(); for (let d = -even; d <= even; d++) { const o = this.one(Math.max(1, Math.min(fork, k + d))); for (let j = 0; j < N; j++) r[j] = Math.max(r[j], o.r[j] + Math.hypot(o.cx - a.cx, o.cz - a.cz) * 0) } return { cx: a.cx, cz: a.cz, r } }
    const calm = (k: number) => { if (!even || k > fork) return this.one(k); let cx = 0, cz = 0, n = 0; const r = new Array<number>(N).fill(0); for (let d = -even; d <= even; d++) { const o = wide(Math.max(1, Math.min(fork, k + d))); cx += o.cx; cz += o.cz; n++; for (let j = 0; j < N; j++) r[j] += o.r[j] } return { cx: cx / n, cz: cz / n, r: r.map((v) => v / n) } }
    const a = calm(i), b = calm(i + 1); return { cx: a.cx + (b.cx - a.cx) * f, cz: a.cz + (b.cz - a.cz) * f, r: a.r.map((v, j) => v + (b.r[j] - v) * f) }
  }
  /** `out(turn)` is how far off the skin, by share of the way round: 0 front, .25 outwards, .5 back, .75 towards the other leg. Cloth never crosses the middle of the body. `even` smooths the leg up and down, by so many centimetres each way. */
  ring(y: number, out: (turn: number) => number = () => 0, even = 0): HalfRing {
    const { cx, cz, r } = this.radius(y, even), p = r.map((v, j): Pt => { const a = (j / N) * 2 * Math.PI; return [cx + Math.sin(a) * v, cz + Math.cos(a) * v] })
    const q = p.map((v, j): Pt => { const a = p[(j + N - 1) % N], b = p[(j + 1) % N], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, d = out(j / N); return [Math.max(0, v[0] - ((b[1] - a[1]) / l) * d), v[1] + ((b[0] - a[0]) / l) * d] })
    const at = [0]; for (let j = 0; j < N; j++) at.push(at[j] + Math.hypot(q[(j + 1) % N][0] - q[j][0], q[(j + 1) % N][1] - q[j][1]))
    // the outseam runs straight outwards of the middle of the ring, and not at its widest point: on a wide flat ring that would wander
    const side = N / 4, left = (3 * N) / 4
    // the corners of the half: where the ring first meets the middle of the body, going forwards from the outseam, and going backwards
    let f = side, b = side; if (y >= this.crotch) { while (f !== (side + 1) % N && q[f][0] > 1e-4) f = (f + N - 1) % N; while (b !== (side + N - 1) % N && q[b][0] > 1e-4) b = (b + 1) % N }
    const xs = p.map((v) => v[0]), mod = (v: number) => ((v % at[N]) + at[N]) % at[N]
    return { p: q, at, side: at[side], left: at[N] - at[left], back: at[N / 2], girth: at[N], cf: f === side ? 0 : mod(at[side] - at[f]), cb: b === side ? 0 : mod(at[b] - at[side]), inner: Math.min(...xs), outer: Math.max(...xs) }
  }
}

/** One trouser leg as it was drawn: where it stops, and how far the cloth stands off the leg on the way down. */
export interface DrawnLeg {
  /** 1 where x is positive */
  s: 1 | -1
  /** the height of its hem */
  end: number
  /** metres of air beside the leg at a height: on its outside, and on the side of the other leg */
  out(y: number): number
  inn(y: number): number
}
export interface Forked {
  /** the height of the waistband */
  waist: number
  /** where the legs part: as drawn, but never higher than the body's own */
  fork: number
  legs: DrawnLeg[]
  /** metres of air beside the hips, above the fork */
  hip(y: number, s: 1 | -1): number
  /** The spot of the drawing that colours a spot of the cloth. */
  ink(x: number, y: number): Pt
}
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v)), lerp = (a: number, b: number, t: number) => a + (b - a) * t
/** A gap between the legs has to be this tall to count, and a leg this wide. */
const GAP = 0.04, LEG = 0.03

/**
 * A drawing read as trousers: a waist, and two legs with a gap between them. Nothing if there is no gap: that is a skirt.
 * The gap is looked for on the middle line of the body, from the lowest point of the drawing upwards.
 */
export function forked(outline: Pt[], legs: Legs): Forked | undefined {
  const o = smooth(resample(outline, 0.006), 10), ys = o.map((p) => p[1]), low = Math.min(...ys), high = Math.max(...ys)
  /** where a level line meets the drawing, on one side */
  const across = (y: number, s: 1 | -1) => { const q: number[] = []; for (let i = 0; i < o.length; i++) { const a = o[i], b = o[(i + 1) % o.length]; if ((a[1] - y) * (b[1] - y) > 0 || a[1] === b[1]) continue; const x = s * lerp(a[0], b[0], (y - a[1]) / (b[1] - a[1])); if (x > 0) q.push(x) } return q.sort((a, b) => a - b) }
  /** the lowest the drawing goes at x */
  const under = (x: number) => { let y = 9; for (let i = 0; i < o.length; i++) { const a = o[i], b = o[(i + 1) % o.length]; if ((a[0] - x) * (b[0] - x) <= 0 && a[0] !== b[0]) y = Math.min(y, lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0]))) } return y }
  // the gap: the middle line is bare from below the hems up to here
  const gap = under(0); if (gap > 8 || gap < low + GAP || gap > high - 0.03) return
  // the waistband: the drawn top edge, near the middle
  const top = o.filter((p) => Math.abs(p[0]) < 0.096 && p[1] > gap).map((p) => p[1]).sort((a, b) => a - b), waist = top.length ? top[Math.max(0, top.length - 1 - (top.length >> 2))] : high
  const fork = clamp(gap, legs.crotch - 0.052, legs.crotch - 0.012); if (waist < fork + 0.05) return
  const rows = Array.from({ length: 150 }, (_, i) => i / 100), at = (l: number[], y: number) => { const t = clamp(y * 100, 0, 148.9), i = Math.floor(t); return lerp(l[i], l[i + 1], t - i) }
  const blur = (d: number[], n: number) => { for (let k = 0; k < n; k++) d = d.map((v, i) => (v * 2 + (d[i - 1] ?? v) + (d[i + 1] ?? v)) / 4); return d }
  /** fill what could not be read from the nearest row that could */
  const fill = (d: number[]) => { const known = d.map((v, i) => (Number.isNaN(v) ? -1 : i)).filter((i) => i >= 0); if (!known.length) return d.map(() => 0); return d.map((v, i) => (Number.isNaN(v) ? d[known.reduce((a, b) => (Math.abs(b - i) < Math.abs(a - i) ? b : a))] : v)) }
  const sides = ([1, -1] as const).map((s) => {
    const mine = o.filter((p) => p[0] * s > 0.01 && p[1] < gap); if (!mine.length) return
    const bottom = Math.min(...mine.map((p) => p[1])), q = across(Math.min(gap - 0.005, bottom + 0.04), s); if (q.length < 2 || q.at(-1)! - q[0] < LEG) return
    // the hem is level: the middle height of the drawn bottom edge, away from its corners
    const [l, r] = [q[0], q.at(-1)!], hem = Array.from({ length: 9 }, (_, k) => under(s * lerp(l, r, (k + 1.5) / 11))).filter((y) => y < gap).sort((a, b) => a - b), end = hem.length ? hem[hem.length >> 1] : bottom
    // near the hem a level line meets the hem and not the sides of the leg: there it is as wide as just above
    const read = rows.map((y) => { if (y > gap - 0.01 || y < end + 0.012) return [NaN, NaN]; const c = across(y, s), ring = legs.ring(y); return c.length < 2 ? [NaN, NaN] : [Math.max(0, c.at(-1)! - ring.outer), Math.max(0, ring.inner - Math.max(0, c[0]))] })
    const out = blur(fill(read.map((v) => v[0])), 4), inn = blur(fill(read.map((v) => v[1])), 4)
    const hip = blur(fill(rows.map((y) => { if (y < gap + 0.01 || y > waist) return NaN; const c = across(y, s); return c.length ? Math.max(0, c.at(-1)! - legs.ring(y).outer) : NaN })), 4)
    return { leg: { s, end, out: (y: number) => at(out, y), inn: (y: number) => at(inn, y) } satisfies DrawnLeg, hip: (y: number) => at(hip, y), edge: (y: number) => { const c = across(y, s); return c.length ? [y < gap ? c[0] : 0, c.at(-1)!] : undefined } }
  })
  if (!sides[0] || !sides[1]) return; const both = sides as NonNullable<(typeof sides)[number]>[]
  return { waist, fork, legs: both.map((x) => x.leg), hip: (y, s) => both[s > 0 ? 0 : 1].hip(y),
    ink: (x, y) => { const k = x > 0 ? 0 : 1, s = k ? -1 : 1, Y = clamp(y, both[k].leg.end + 0.012, waist - 0.012), e = both[k].edge(Y); return e ? [s * clamp(s * x, e[0] + 0.008, Math.max(e[0] + 0.008, e[1] - 0.008)), Y] : [x, Y] } }
}
