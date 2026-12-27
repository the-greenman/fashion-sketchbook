import type { Pt } from './geom.ts'
import type { Raster } from './photo.ts'
import { fitOf, warper, type Fit, type Joints } from './register.ts'

/**
 * How the figure stands on a page, seen from the front: which way each part leans, in degrees.
 * Limbs lean from hanging straight down, the back from standing straight up, both towards the right of the page.
 * Hips and shoulders tilt, with the right of the page higher. No pose at all is the straight figure patterns are cut on.
 */
export interface Pose { hips: number; back: number; shoulders: number; arm_l: number; fore_l: number; arm_r: number; fore_r: number; thigh_l: number; calf_l: number; thigh_r: number; calf_r: number }
export const LIMBS = [['arm', 'shoulder', 'elbow'], ['fore', 'elbow', 'wrist'], ['thigh', 'hip', 'knee'], ['calf', 'knee', 'ankle']] as const

/** The poses of a fashion notebook. */
export const POSES: { id: string; name: string; pose?: Pose }[] = [
  { id: 'straight', name: 'Straight' },
  { id: 'hand', name: 'Hand on hip', pose: { hips: -5, back: -1, shoulders: 4, arm_l: 44, fore_l: -52, arm_r: -8, fore_r: -3, thigh_l: 13, calf_l: 15, thigh_r: 1, calf_r: -1 } },
  { id: 'hands', name: 'Hands on hips', pose: { hips: 0, back: 0, shoulders: 0, arm_l: 48, fore_l: -54, arm_r: -48, fore_r: 54, thigh_l: 6, calf_l: 5, thigh_r: -6, calf_r: -5 } },
  { id: 'apart', name: 'Legs apart', pose: { hips: 0, back: 0, shoulders: 0, arm_l: 16, fore_l: 7, arm_r: -16, fore_r: -7, thigh_l: 16, calf_l: 13, thigh_r: -16, calf_r: -13 } },
]
export const poseKey = (p?: Pose) => (p ? Object.values(p).join() : '')
export const samePose = (a?: Pose, b?: Pose) => poseKey(a) === poseKey(b)

/** Read a pose off joints. `down` is 1 where y grows downwards, as in a photo, and -1 on our page. */
export function poseOf(j: Joints, down: 1 | -1): Pose {
  const deg = (r: number) => Math.round((r * 180) / Math.PI), mid = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  const lean = (a: Pt, b: Pt) => deg(Math.atan2(b[0] - a[0], down * (b[1] - a[1]))), tilt = (r: Pt, l: Pt) => deg(Math.atan2(-down * (l[1] - r[1]), Math.abs(l[0] - r[0]) || 1e-6))
  const limbs = Object.fromEntries((['l', 'r'] as const).flatMap((s) => LIMBS.map(([n, a, b]) => [`${n}_${s}`, lean(j[`${a}_${s}`], j[`${b}_${s}`])])))
  return { hips: tilt(j.hip_r, j.hip_l), back: -lean(mid(j.shoulder_l, j.shoulder_r), mid(j.hip_l, j.hip_r)), shoulders: tilt(j.shoulder_r, j.shoulder_l), ...limbs } as Pose
}

/** Carries a drawing from the figure in one pose to the same figure in another. `same` is untrue when `a` was shown by hand and is of another build. The two ways undo each other exactly, so what was drawn on a spot stays on it. */
export function shift(a: Joints, b: Joints, fit: Fit, same = true): { go: (p: Pt) => Pt; back: (p: Pt) => Pt } {
  const go = warper(a, b, fit, same), near = warper(b, a, fit, same)
  return { go, back: (p) => { let q = near(p); for (let i = 0; i < 6; i++) { const [x, y] = go(q); q = [q[0] + (p[0] - x) * 0.8, q[1] + (p[1] - y) * 0.8] } return q } }
}

/** A garment drawn on a posed figure, laid on the straight one patterns are cut on. `fit` says which limbs the drawing followed, and `back` where each spot of the straight sheet was on the posed one. */
export function straighten(outline: Pt[], posed: Joints, straight: Joints, fit: Fit = fitOf(outline, posed)) { const { go, back } = shift(posed, straight, fit); return { outline: outline.map(go), back, fit } }

/** A picture bent to fit: `from` says where each new pixel was. Asked for only every `STEP` pixels, which is plenty for so smooth a bend. */
const STEP = 16
export function bend({ width: w, height: h, data }: Raster, from: (p: Pt) => Pt): Raster {
  const out = new Uint8ClampedArray(data.length), W = Math.ceil(w / STEP) + 1, H = Math.ceil(h / STEP) + 1, at = new Float32Array(W * H * 2)
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) at.set(from([i * STEP, j * STEP]), (j * W + i) * 2)
  for (let y = 0; y < h; y++) { const j = (y / STEP) | 0, t = y / STEP - j
    for (let x = 0; x < w; x++) {
      const i = (x / STEP) | 0, s = x / STEP - i, k = (j * W + i) * 2, m = k + W * 2
      const u = (at[k] * (1 - s) + at[k + 2] * s) * (1 - t) + (at[m] * (1 - s) + at[m + 2] * s) * t, v = (at[k + 1] * (1 - s) + at[k + 3] * s) * (1 - t) + (at[m + 1] * (1 - s) + at[m + 3] * s) * t
      const a = Math.floor(u), b = Math.floor(v); if (a < 0 || b < 0 || a >= w - 1 || b >= h - 1) continue
      const fx = u - a, fy = v - b, o = (b * w + a) * 4, d = (y * w + x) * 4; let sum = 0, r = 0, g = 0, l = 0
      for (let q = 0; q < 4; q++) { const n = o + (q & 1) * 4 + (q >> 1) * w * 4, c = data[n + 3] * (q & 1 ? fx : 1 - fx) * (q >> 1 ? fy : 1 - fy); sum += c; r += data[n] * c; g += data[n + 1] * c; l += data[n + 2] * c }
      if (sum) { out[d] = r / sum; out[d + 1] = g / sum; out[d + 2] = l / sum; out[d + 3] = sum }
    }
  }
  return { width: w, height: h, data: out }
}
