import { bodyField, type BodyField, type Figure } from './figure.ts'
import type { Pt } from './geom.ts'

/** A level slice round the body: a closed ring from centre front (x=0, z>0) towards +x. The numbers are how far round each place is. */
export interface Ring { p: Pt[]; at: number[]; side: number; left: number; back: number; girth: number }

const STEP = 0.01, N = 96
/** Convex: a tape measure goes straight across a hollow. */
const hull = (P: Pt[]) => {
  P = P.toSorted((a, b) => a[0] - b[0] || a[1] - b[1])
  const half = (q: Pt[]) => { const h: Pt[] = []; for (const p of q) { while (h.length > 1 && (h.at(-1)![0] - h.at(-2)![0]) * (p[1] - h.at(-2)![1]) - (h.at(-1)![1] - h.at(-2)![1]) * (p[0] - h.at(-2)![0]) <= 0) h.pop(); h.push(p) } h.pop(); return h }
  return [...half(P), ...half(P.reverse())]
}

/** The dressmaker's dummy: torso and legs as level slices, both sides alike, arms left off. */
export class Mould {
  readonly fig: Figure
  readonly shoulder: BodyField
  private slices: Pt[][]
  constructor(fig: Figure) {
    this.fig = fig; this.shoulder = bodyField(fig, ['torso', 'arm', 'head'])
    const part = (v: number) => { let k = 0; for (let j = 1; j < 4; j++) if (fig.skinWeight[v * 4 + j] > fig.skinWeight[v * 4 + k]) k = j; return fig.bones[fig.skinIndex[v * 4 + k]].part }
    const P = fig.positions, I = fig.index, all: Pt[][] = Array.from({ length: 190 }, () => [])
    for (let t = 0; t < I.length; t += 3) {
      const v = [I[t], I[t + 1], I[t + 2]]; if (v.some((i) => !['torso', 'leg'].includes(part(i)))) continue
      for (let k = 0; k < 3; k++) {
        const a = v[k] * 3, b = v[(k + 1) % 3] * 3, y0 = Math.min(P[a + 1], P[b + 1]), y1 = Math.max(P[a + 1], P[b + 1])
        for (let s = Math.max(0, Math.ceil(y0 / STEP)); s * STEP <= y1 && s < 190; s++) { const w = (s * STEP - P[a + 1]) / (P[b + 1] - P[a + 1] || 1), x = P[a] + (P[b] - P[a]) * w, z = P[a + 2] + (P[b + 2] - P[a + 2]) * w; all[s].push([x, z], [-x, z]) }
      }
    }
    this.slices = all.map((p) => (p.length > 5 ? hull(p) : [])); for (let i = 1; i < 190; i++) if (!this.slices[i].length) this.slices[i] = this.slices[i - 1]
  }
  /** How far the skin is from the middle, by direction. */
  private radius(y: number) {
    const s = Math.max(1, Math.min(188, y / STEP)), i = Math.floor(s), f = s - i
    const one = (k: number) => {
      const h = this.slices[k], zs = h.map((p) => p[1]), c = (Math.min(...zs) + Math.max(...zs)) / 2
      return { c, r: Array.from({ length: N }, (_, j) => {
        const a = (j / N) * 2 * Math.PI, dx = Math.sin(a), dz = Math.cos(a); let best = 0
        for (let q = 0; q < h.length; q++) { const [ax, az] = h[q], [bx, bz] = h[(q + 1) % h.length], ex = bx - ax, ez = bz - az, den = dx * ez - dz * ex; if (Math.abs(den) < 1e-12) continue; const t = (ax * ez - (az - c) * ex) / den, u = (ax * dz - (az - c) * dx) / den; if (t > 0 && u >= -1e-6 && u <= 1 + 1e-6) best = Math.max(best, t) }
        return best
      }) }
    }
    const a = one(i), b = one(i + 1); return { c: a.c + (b.c - a.c) * f, r: a.r.map((v, j) => v + (b.r[j] - v) * f) }
  }
  /** `out(turn)` is how far off the skin, by share of the way round: 0 front, .25 towards +x, .5 back. */
  ring(y: number, out: (turn: number) => number = () => 0): Ring {
    const { c, r } = this.radius(y), p = r.map((v, j): Pt => { const a = (j / N) * 2 * Math.PI; return [Math.sin(a) * v, c + Math.cos(a) * v] })
    const q = p.map((v, j): Pt => { const a = p[(j + N - 1) % N], b = p[(j + 1) % N], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, d = out(j / N); return [v[0] - ((b[1] - a[1]) / l) * d, v[1] + ((b[0] - a[0]) / l) * d] })
    const at = [0]; for (let j = 0; j < N; j++) at.push(at[j] + Math.hypot(q[(j + 1) % N][0] - q[j][0], q[(j + 1) % N][1] - q[j][1]))
    let side = 0, left = 0; q.forEach((v, j) => { if (v[0] > q[side][0]) side = j; if (v[0] < q[left][0]) left = j })
    return { p: q, at, side: at[side], left: at[N] - at[left], back: at[N / 2], girth: at[N] }
  }
}
/** The place `d` metres round a ring. */
export function along(r: Ring, d: number): Pt {
  d = ((d % r.girth) + r.girth) % r.girth; let i = 0; while (i < N - 1 && r.at[i + 1] < d) i++
  const a = r.p[i], b = r.p[(i + 1) % N], t = (d - r.at[i]) / (r.at[i + 1] - r.at[i] || 1); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
}
