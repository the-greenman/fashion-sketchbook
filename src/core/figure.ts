import type { Blocks } from './blocks.ts'
import type { Pt } from './geom.ts'

export type V3 = [number, number, number]
export type Part = 'arm' | 'leg' | 'torso' | 'head'
export interface Bone { name: string; part: Part; a: V3; b: V3 }

/** The body as the core sees it: a skinned mesh frozen in the pose it has on the page. Metres, y up, z towards the reader. */
export interface Figure {
  positions: Float32Array
  index: ArrayLike<number>
  skinIndex: ArrayLike<number>
  skinWeight: ArrayLike<number>
  bones: Bone[]
  /** the basic patterns drafted for this body, if it is not the figure's own (`blocks.ts`) */
  blocks?: Blocks
}

/** The figure as someone sees it who has walked `angle` radians round it, and the way back for whatever they made there. */
export function turned(fig: Figure, angle: number): Figure {
  const to = (p: V3) => spin(p, -angle), positions = new Float32Array(fig.positions.length)
  for (let i = 0; i < positions.length; i += 3) positions.set(to([fig.positions[i], fig.positions[i + 1], fig.positions[i + 2]]), i)
  return { ...fig, positions, bones: fig.bones.map((b) => ({ ...b, a: to(b.a), b: to(b.b) })) }
}
export const spin = ([x, y, z]: V3, a: number): V3 => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)]

export const CELL = 0.008
/** Page rectangle in metres. Everything drawn lives in these coordinates. */
export const PAGE = { x0: -0.75, y0: -0.12, w: 1.5, h: 2.25 }
const W = Math.ceil(PAGE.w / CELL), H = Math.ceil(PAGE.h / CELL)

/** Front/back depth of the body behind every page cell, plus distance to its silhouette. */
export interface BodyField {
  front(x: number, y: number): number   // NaN off the body
  back(x: number, y: number): number
  mid(x: number, y: number): number     // extended past the silhouette from the nearest body cell
  /** metres inside (+) or outside (-) the silhouette */
  depthIn(x: number, y: number): number
}

export function bodyField(fig: Figure, parts: Part[], { skirt = false } = {}): BodyField {
  const zf = new Float32Array(W * H).fill(-1e9), zb = new Float32Array(W * H).fill(1e9)
  const use = new Set(parts), P = fig.positions, I = fig.index
  const partOf = (v: number) => {
    let k = v * 4
    for (let j = 1; j < 4; j++) if (fig.skinWeight[v * 4 + j] > fig.skinWeight[k]) k = v * 4 + j
    return fig.bones[fig.skinIndex[k]].part
  }
  for (let t = 0; t < I.length; t += 3) {
    if (!use.has(partOf(I[t]))) continue
    const q = [I[t], I[t + 1], I[t + 2]].map((v) => [(P[v * 3] - PAGE.x0) / CELL, (P[v * 3 + 1] - PAGE.y0) / CELL, P[v * 3 + 2]])
    const [a, b, c] = q, den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
    if (Math.abs(den) < 1e-9) continue
    const lo = (k: number) => Math.max(0, Math.floor(Math.min(a[k], b[k], c[k]))), hi = (k: number, m: number) => Math.min(m - 1, Math.ceil(Math.max(a[k], b[k], c[k])))
    for (let y = lo(1); y <= hi(1, H); y++) for (let x = lo(0); x <= hi(0, W); x++) {
      const u = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / den, v = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / den, w = 1 - u - v
      if (u < -0.02 || v < -0.02 || w < -0.02) continue
      const z = u * a[2] + v * b[2] + w * c[2], i = y * W + x
      if (z > zf[i]) zf[i] = z
      if (z < zb[i]) zb[i] = z
    }
  }
  if (skirt) { // a skirt goes round both legs: treat the gap between them as body
    const crotch = fig.bones.find((b) => b.name === 'thigh_l')!.a[1]
    for (let y = 0; y < (crotch - PAGE.y0) / CELL; y++) {
      const row = zf.subarray(y * W, y * W + W), l = row.findIndex((z) => z > -1e8), r = row.findLastIndex((z) => z > -1e8)
      for (let x = l + 1; x < r; x++) if (row[x] < -1e8) { const i = y * W + x; zf[i] = zf[i - 1]; zb[i] = zb[i - 1] }
    }
  }
  const on = zf.map((z) => (z > -1e8 ? 1 : 0)) as unknown as Uint8Array
  const out = nearest(on, 1), inn = nearest(on, 0)
  const cell = (x: number, y: number) =>
    Math.min(H - 1, Math.max(0, Math.round((y - PAGE.y0) / CELL))) * W + Math.min(W - 1, Math.max(0, Math.round((x - PAGE.x0) / CELL)))
  const far = (i: number, j: number) => (j < 0 ? 9 : Math.hypot((i % W) - (j % W), Math.floor(i / W) - Math.floor(j / W)) * CELL)
  return {
    front: (x, y) => { const i = cell(x, y); return on[i] ? zf[i] : NaN },
    back: (x, y) => { const i = cell(x, y); return on[i] ? zb[i] : NaN },
    mid: (x, y) => { const j = out[cell(x, y)]; return j < 0 ? 0 : (zf[j] + zb[j]) / 2 },
    depthIn: (x, y) => { const i = cell(x, y); return on[i] ? far(i, inn[i]) : -far(i, out[i]) },
  }
}

/** For every cell, the index of the nearest cell whose mask equals `want` (two-pass vector propagation). */
function nearest(mask: ArrayLike<number>, want: number) {
  const n = new Int32Array(W * H).fill(-1)
  for (let i = 0; i < n.length; i++) if (mask[i] === want) n[i] = i
  const d2 = (i: number, j: number) => (j < 0 ? Infinity : ((i % W) - (j % W)) ** 2 + (Math.floor(i / W) - Math.floor(j / W)) ** 2)
  const pull = (i: number, x: number, y: number) => { if (x >= 0 && x < W && y >= 0 && y < H) { const j = n[y * W + x]; if (d2(i, j) < d2(i, n[i])) n[i] = j } }
  for (let r = 0; r < 2; r++) {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; pull(i, x - 1, y); pull(i, x, y - 1); pull(i, x - 1, y - 1); pull(i, x + 1, y - 1) }
    for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { const i = y * W + x; pull(i, x + 1, y); pull(i, x, y + 1); pull(i, x + 1, y + 1); pull(i, x - 1, y + 1) }
  }
  return n
}

/** Nearest bone to a page point, and the point's position along it (0..1). */
export function nearestBone(bones: Bone[], x: number, y: number): { bone: Bone; t: number; d: number } {
  let best = { bone: bones[0], t: 0, d: Infinity }
  for (const bone of bones) {
    const dx = bone.b[0] - bone.a[0], dy = bone.b[1] - bone.a[1]
    const t = Math.max(0, Math.min(1, ((x - bone.a[0]) * dx + (y - bone.a[1]) * dy) / (dx * dx + dy * dy || 1)))
    const d = Math.hypot(x - bone.a[0] - dx * t, y - bone.a[1] - dy * t)
    if (d < best.d) best = { bone, t, d }
  }
  return best
}

export const toUV = ([x, y]: Pt): Pt => [(x - PAGE.x0) / PAGE.w, (y - PAGE.y0) / PAGE.h]
export const fromUV = ([u, v]: Pt): Pt => [PAGE.x0 + u * PAGE.w, PAGE.y0 + v * PAGE.h]
