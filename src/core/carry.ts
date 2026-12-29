import type { Figure, V3 } from './figure.ts'
import type { Pt } from './geom.ts'
import { ratios, type Measured, type Ratios } from './measures.ts'
import { Mould } from './mould.ts'
import { measured } from './tape.ts'

/** A body shaped to measurements, and how a drawing made on the figure is laid on it: by the same landmarks, neck, waist, fork, knee and floor. The waist of both is at the same height, and it is the floor that moves. */
export interface Shaped { fig: Figure; mould: Mould; ratios: Ratios; carry(p: Pt, legs?: boolean): Pt; /** the way back: where on the drawing a place on this body is */ back(p: Pt, legs?: boolean): Pt }

const clamp = (v: number) => Math.max(0, Math.min(1, v))
type Knots = [number, number][]
const between = (k: Knots, y: number) => { let i = 1; while (i < k.length - 1 && y > k[i][0]) i++; return [k[i - 1], k[i]] }
/** straight from one to the next, and on beyond the ends */
const line = (k: Knots) => (y: number) => { const [a, b] = between(k, y); return a[1] + ((b[1] - a[1]) * (y - a[0])) / (b[0] - a[0]) }
/** soft from one to the next, and level beyond the ends */
const curve = (k: Knots) => (y: number) => { const [a, b] = between(k, y), t = clamp((y - a[0]) / (b[0] - a[0])); return a[1] + (b[1] - a[1]) * t * t * (3 - 2 * t) }

export function shaped(fig: Figure, m: Measured): Shaped {
  const { mould, at, own } = measured(fig), k = ratios(m, own), bone = (n: string) => fig.bones.find((b) => b.name === n)!, { crotch, waist, bust, neck } = at
  /** heights: from the waist down by the legs, and up by the back */
  const Y = line([[0, waist - waist * k.floor], [at.knee, waist - (waist - at.knee) * k.floor], [crotch, waist - (waist - crotch) * k.rise], [waist, waist], [neck, waist + (neck - waist) * k.back], [neck + 0.3, waist + (neck - waist) * k.back + 0.3]])
  /** girths, and widths, which at the shoulders are their own */
  const S = curve([[at.knee, k.knee], [crotch - 0.03, k.thigh], [at.hip, k.hip], [waist, k.waist], [bust, k.bust], [neck - 0.07, (k.bust + k.neck) / 2], [neck, k.neck]]), X = (y: number) => { const s = S(y), n = clamp((y - neck + 0.04) / 0.04); return (s + (k.shoulders - s) * clamp((y - bust) / 0.1)) * (1 - n) + k.neck * n }
  const middle = Array.from({ length: 190 }, (_, i) => { const z = mould.ring(Math.max(0.03, Math.min(1.7, i / 100))).p.map((q) => q[1]); return (Math.min(...z) + Math.max(...z)) / 2 }), mid = (y: number) => middle[Math.max(0, Math.min(189, Math.round(y * 100)))]
  const [hip, knee, foot] = ['thigh_l', 'calf_l', 'foot_l'].map((n) => bone(n).a), axis = (y: number): [number, number] => { const [p, q] = y > knee[1] ? [hip, knee] : [knee, foot], t = clamp((p[1] - y) / (p[1] - q[1])); return [Math.abs(p[0] + (q[0] - p[0]) * t), p[2] + (q[2] - p[2]) * t] }
  const base = S(crotch), trunk = ([x, y, z]: V3): V3 => {
    if (y >= crotch) return [x * X(y), Y(y), mid(y) + (z - mid(y)) * S(y)]
    const [ax, az] = axis(y), s = S(y), c = mid(crotch); return [(x < 0 ? -1 : 1) * Math.max(0.001, ax * base + (Math.abs(x) - ax) * s), Y(y), c + (az - c) * base + (z - az) * s]
  }
  const arms = { l: bone('upperarm_l').a, r: bone('upperarm_r').a }, on = { l: trunk(arms.l), r: trunk(arms.r) }
  const limb = (p: V3, s: 'l' | 'r', i: number): V3 => { const { a, b } = fig.bones[i], e = b.map((v, q) => v - a[q]), t = e.reduce((r, v, q) => r + (p[q] - a[q]) * v, 0) / (e.reduce((r, v) => r + v * v, 0) || /* a fingertip has no length */ 1); return p.map((v, q) => { const c = a[q] + e[q] * t; return on[s][q] + (c - arms[s][q]) * k.arm + (v - c) * k.upperArm }) as V3 }
  const arm = fig.bones.map((b) => (b.part === 'arm' && !b.name.startsWith('clavicle') ? (b.name.endsWith('_l') ? 'l' : 'r') : undefined)), P = fig.positions, positions = new Float32Array(P.length)
  for (let v = 0; v < P.length; v += 3) {
    const p: V3 = [P[v], P[v + 1], P[v + 2]], to = [0, 0, 0]; let sum = 0, body: V3 | undefined
    for (let j = 0; j < 4; j++) { const w = fig.skinWeight[(v / 3) * 4 + j], b = fig.skinIndex[(v / 3) * 4 + j]; if (!w) continue; const q = arm[b] ? limb(p, arm[b]!, b) : (body ??= trunk(p)); sum += w; for (let i = 0; i < 3; i++) to[i] += q[i] * w }
    positions.set(to.map((c) => c / sum), v)
  }
  const move = (p: V3, i: number) => (arm[i] ? limb(p, arm[i]!, i) : trunk(p)), big: Figure = { ...fig, positions, bones: fig.bones.map((b, i) => ({ ...b, a: move(b.a, i), b: move(b.b, i) })) }
  const other = new Mould(big), wide = (m: Mould) => { const got = new Map<number, number>(); return (y: number) => { const n = Math.round(y * 200); let w = got.get(n); if (w === undefined) got.set(n, (w = Math.max(...m.ring(Math.max(0.03, n / 200)).p.map((q) => q[0])))); return w } }, half = wide(mould), half2 = wide(other)
  /** On the body a place keeps its share of the width. Beside it, it keeps its distance: a full skirt is as full on everybody. */
  const carry = ([x, y]: Pt, legs = false): Pt => {
    const s = Math.sign(x) || 1, a = Math.abs(x), h = half(y)
    if (legs && y < crotch) { const z = axis(y)[1]; return a > h ? [s * (Math.abs(trunk([h, y, z])[0]) + a - h), Y(y)] : [a < 0.006 ? x : trunk([x, y, z])[0], Y(y)] }
    if (y > bust + 0.03) return [trunk([x, y, 0])[0], Y(y)]
    const h2 = half2(Y(y)); return [s * (a <= h ? (a * h2) / h : h2 + a - h), Y(y)]
  }
  const unY = line([0, at.knee, crotch, waist, neck, neck + 0.3].map((y): [number, number] => [Y(y), y]))
  const back = ([x, v]: Pt, legs = false): Pt => {
    const s = Math.sign(x) || 1, a = Math.abs(x), y = unY(v), h = half(y)
    if (legs && y < crotch) { const [ax] = axis(y), h2 = Math.abs(trunk([h, y, 0])[0]); return a > h2 ? [s * (h + a - h2), y] : [a < 0.006 ? x : s * Math.max(0, ax + (a - ax * base) / S(y)), y] }
    if (y > bust + 0.03) return [x / X(y), y]
    const h2 = half2(v); return [s * (a <= h2 ? (a * h) / h2 : h + a - h2), y]
  }
  return { fig: big, mould: other, ratios: k, carry, back }
}
