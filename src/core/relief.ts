import { PAGE, type Figure } from './figure.ts'
import type { Raster } from './photo.ts'

const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
/** A part lies in front of what is beside it by this much, in metres, before a firm line is drawn. */
const STEP = 0.012

/**
 * The lines inside a figure's outline that make it a figure to draw on, seen from the front or from behind.
 * A firm line where one part lies in front of another: an arm across the trunk, the chin over the neck, one leg before the other.
 * Gentle shade where the skin turns away from the eye or faces the floor: the side of the nose, under the bust, the seat.
 * The picture is white and as strong as its alpha, so whoever shows it gives it its colour. The outline itself is left to `silhouette`.
 */
export function formLines({ positions: p, index }: Figure, back = false, width = 1024): Raster {
  const w = width, h = Math.round((w * PAGE.h) / PAGE.w), k = w / PAGE.w, dir = back ? -1 : 1, count = p.length / 3
  // a smooth skin: every point looks the way its faces do, on average
  const N = new Float32Array(count * 3)
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i] * 3, b = index[i + 1] * 3, c = index[i + 2] * 3, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2]
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; for (const v of [a, b, c]) { N[v] += nx; N[v + 1] += ny; N[v + 2] += nz }
  }
  for (let v = 0; v < N.length; v += 3) { const l = Math.hypot(N[v], N[v + 1], N[v + 2]) || 1; N[v] /= l; N[v + 1] /= l; N[v + 2] /= l }
  // the nearest skin at every spot of the page: how near it is, how squarely it faces the eye, and how much it faces up
  const near = new Float32Array(w * h).fill(-Infinity), facing = new Float32Array(w * h), up = new Float32Array(w * h)
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i] * 3, b = index[i + 1] * 3, c = index[i + 2] * 3
    const ax = (dir * p[a] - PAGE.x0) * k, ay = (PAGE.y0 + PAGE.h - p[a + 1]) * k, bx = (dir * p[b] - PAGE.x0) * k, by = (PAGE.y0 + PAGE.h - p[b + 1]) * k, cx = (dir * p[c] - PAGE.x0) * k, cy = (PAGE.y0 + PAGE.h - p[c + 1]) * k
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax); if (Math.abs(area) < 1e-9) continue
    const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx))), x1 = Math.min(w - 1, Math.floor(Math.max(ax, bx, cx))), y1 = Math.min(h - 1, Math.floor(Math.max(ay, by, cy)))
    for (let y = Math.max(0, Math.ceil(Math.min(ay, by, cy))); y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const s = ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / area, t = ((cx - bx) * (y - by) - (cy - by) * (x - bx)) / area, u = 1 - s - t; if (s < 0 || t < 0 || u < 0) continue // t, u and s are how much of a, b and c is here
      const d = dir * (t * p[a + 2] + u * p[b + 2] + s * p[c + 2]), n = y * w + x; if (d <= near[n]) continue
      near[n] = d; facing[n] = Math.abs(t * N[a + 2] + u * N[b + 2] + s * N[c + 2]); up[n] = t * N[a + 1] + u * N[b + 1] + s * N[c + 1]
    }
  }
  const data = new Uint8ClampedArray(w * h * 4)
  for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
    const n = y * w + x, d = near[n]; if (d === -Infinity) continue
    let step = 0; for (const o of [-2, -1, 1, 2, -2 * w, -w, w, 2 * w]) { const e = near[n + o]; if (e !== -Infinity) step = Math.max(step, d - e) } // beside the page itself there is the outline, which is not ours to draw
    const strength = Math.max(smooth(STEP, STEP * 1.8, step) * 0.8, smooth(0.45, 0.95, 1 - facing[n]) * 0.45, smooth(0.25, 0.7, -up[n]) * 0.4)
    if (strength > 0.01) { data[n * 4] = data[n * 4 + 1] = data[n * 4 + 2] = 255; data[n * 4 + 3] = strength * 255 }
  }
  return { width: w, height: h, data }
}
