import { inside, type Pt } from './geom.ts'
import type { Figure } from './figure.ts'

/** Where the drawn figure's joints are. `l`/`r` are the figure's own left and right. */
export const JOINTS = ['neck', 'shoulder_l', 'shoulder_r', 'elbow_l', 'elbow_r', 'wrist_l', 'wrist_r', 'hip_l', 'hip_r', 'knee_l', 'knee_r', 'ankle_l', 'ankle_r'] as const
export type Joint = (typeof JOINTS)[number]
export type Joints = Record<Joint, Pt>

const LIMBS: [Joint, Joint][] = [['shoulder_l', 'elbow_l'], ['elbow_l', 'wrist_l'], ['shoulder_r', 'elbow_r'], ['elbow_r', 'wrist_r'], ['hip_l', 'knee_l'], ['knee_l', 'ankle_l'], ['hip_r', 'knee_r'], ['knee_r', 'ankle_r']]
const BONE: Record<Joint, string> = {
  neck: 'neck_01', shoulder_l: 'upperarm_l', shoulder_r: 'upperarm_r', elbow_l: 'lowerarm_l', elbow_r: 'lowerarm_r', wrist_l: 'hand_l', wrist_r: 'hand_r',
  hip_l: 'thigh_l', hip_r: 'thigh_r', knee_l: 'calf_l', knee_r: 'calf_r', ankle_l: 'foot_l', ankle_r: 'foot_r',
}
export const jointsOf = (f: Pick<Figure, 'bones'>) => Object.fromEntries(JOINTS.map((j) => { const b = f.bones.find((x) => x.name === BONE[j])!; return [j, [b.a[0], b.a[1]]] })) as Joints

/** A sleeve follows its arm and trousers follow each leg; a skirt is one shape and follows the line between the legs. */
export interface Fit { arm_l: boolean; arm_r: boolean; legs: boolean }
/** How far outside a sleeve an arm may lie, in figures (neck to ankle): when guessing, and once somebody has said there are sleeves. */
const GUESS = 0.006, SAID = 0.03
/** Work out which from a region's outline and the joints drawn under it. `sleeves` is what somebody said about them; without it they are guessed. */
export function fitOf(outline: Pt[], j: Joints, sleeves?: boolean): Fit {
  const on = (a: Pt, b: Pt, t: number) => inside(outline, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
  const slack = (sleeves ? SAID : GUESS) * Math.abs(j.neck[1] - j.ankle_l[1]), inward = (p: Pt): Pt => [p[0] + Math.sign(j.neck[0] - p[0]) * slack, p[1]]
  const [arm_l, arm_r] = (['l', 'r'] as const).map((s) => { const a = j[`shoulder_${s}`], b = j[`elbow_${s}`]; return sleeves !== false && [0.4, 0.55, 0.7].every((t) => on(a, b, t) || on(inward(a), inward(b), t)) })
  const mid = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  const covered = on(j.hip_l, j.knee_l, 0.6) && on(j.hip_r, j.knee_r, 0.6)
  // shoes and socks lie nearest an ankle, and go where that leg goes
  const c: Pt = [0, 1].map((k) => outline.reduce((s, p) => s + p[k], 0) / outline.length) as Pt, far = (n: Joint) => Math.hypot(j[n][0] - c[0], j[n][1] - c[1]), low = outline.length > 0 && Math.min(far('ankle_l'), far('ankle_r')) < Math.min(far('knee_l'), far('knee_r'))
  return { arm_l, arm_r, legs: low || (covered && !on(mid(j.hip_l, j.hip_r), mid(j.knee_l, j.knee_r), 0.6)) }
}

/**
 * Carries points from one figure to another (photo to page, or page to photo) by the bones they lie near.
 * Each bone moves its surroundings by a turn plus separate scales along and across it.
 * `same` says both are our own figure, in two poses: then nothing gets wider or narrower.
 */
export function warper(from: Joints, to: Joints, { arm_l, arm_r, legs }: Fit, same = false) {
  const mid = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  const segs = (j: Joints): [Pt, Pt][] => {
    const s = mid(j.shoulder_l, j.shoulder_r), h = mid(j.hip_l, j.hip_r)
    return [[j.neck, s], [s, h], ...LIMBS.filter(([a]) => (/shoulder|elbow/.test(a) ? (a.endsWith('l') ? arm_l : arm_r) : legs)).map(([a, b]): [Pt, Pt] => [j[a], j[b]]),
      ...(legs ? [] : [[h, mid(j.knee_l, j.knee_r)], [mid(j.knee_l, j.knee_r), mid(j.ankle_l, j.ankle_r)]] as [Pt, Pt][])]
  }
  const wide = (j: Joints) => (Math.hypot(j.shoulder_l[0] - j.shoulder_r[0], j.shoulder_l[1] - j.shoulder_r[1]) + 1.2 * Math.hypot(j.hip_l[0] - j.hip_r[0], j.hip_l[1] - j.hip_r[1]))
  // y points down in photos and up on the page, so the across axis may need flipping: compare which side is left
  const hand = (j: Joints) => { const s = mid(j.shoulder_l, j.shoulder_r), h = mid(j.hip_l, j.hip_r); return Math.sign((h[0] - s[0]) * (j.shoulder_l[1] - s[1]) - (h[1] - s[1]) * (j.shoulder_l[0] - s[0])) }
  const A = segs(from), B = segs(to), across = same ? 1 : (wide(to) / wide(from)) * hand(from) * hand(to), size = same ? 0.47 : wide(from)
  const bones = A.map(([a, b], i) => {
    const [c, d] = B[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, m = Math.hypot(d[0] - c[0], d[1] - c[1])
    return { a, b, c, l, u: [(b[0] - a[0]) / l, (b[1] - a[1]) / l], v: [(d[0] - c[0]) / (m || 1), (d[1] - c[1]) / (m || 1)], s: m / l }
  })
  return ([x, y]: Pt): Pt => {
    let sx = 0, sy = 0, sw = 0
    for (const k of bones) {
      const px = x - k.a[0], py = y - k.a[1], al = px * k.u[0] + py * k.u[1], ac = -px * k.u[1] + py * k.u[0]
      const over = al < 0 ? -al : al > k.l ? al - k.l : 0, w = 1 / ((Math.hypot(ac, over) / size) ** 2 + 0.004) ** 2
      const A2 = al * k.s, C2 = ac * across
      sx += w * (k.c[0] + A2 * k.v[0] - C2 * k.v[1]); sy += w * (k.c[1] + A2 * k.v[1] + C2 * k.v[0]); sw += w
    }
    return [sx / sw, sy / sw]
  }
}

// --- the dots: a figure of joints that is dragged until it stands under a drawing. In a picture's own pixels, `h` high, y downwards.
export type Grip = Joint | 'all' | 'stretch'
/** Hangs a little below the ankles, to turn and stretch the whole figure by. */
export const footOf = ({ ankle_l: l, ankle_r: r }: Joints, h: number): Pt => [(l[0] + r[0]) / 2, (l[1] + r[1]) / 2 + h * 0.045]
/** What a touch takes hold of. The neck carries the whole figure. */
export function gripAt(j: Joints, h: number, [x, y]: Pt): Grip | undefined {
  const far = (p: Pt) => Math.hypot(p[0] - x, p[1] - y), near = JOINTS.reduce((a, b) => (far(j[b]) < far(j[a]) ? b : a)), reach = h * 0.03
  return far(footOf(j, h)) < reach ? 'stretch' : far(j[near]) < reach ? (near === 'neck' ? 'all' : near) : undefined
}
export function drag(j: Joints, h: number, grip: Grip, [x, y]: Pt): Joints {
  const n = j.neck, each = (f: (p: Pt, k: string) => Pt) => Object.fromEntries(Object.entries(j).map(([k, p]) => [k, f(p, k)])) as Joints
  if (grip === 'all') return each((p) => [p[0] + x - n[0], p[1] + y - n[1]])
  if (grip !== 'stretch') return { ...j, [grip]: [x, y] }
  const f = footOf(j, h), a: Pt = [f[0] - n[0], f[1] - h * 0.045 - n[1]], b: Pt = [x - n[0], y - h * 0.045 - n[1]], d = a[0] ** 2 + a[1] ** 2, c = (a[0] * b[0] + a[1] * b[1]) / d, s = (a[0] * b[1] - a[1] * b[0]) / d
  return Math.hypot(c, s) < 0.05 ? j : each((p) => { const u = p[0] - n[0], v = p[1] - n[1]; return [n[0] + c * u - s * v, n[1] + s * u + c * v] })
}
