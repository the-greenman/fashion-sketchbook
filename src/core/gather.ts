/**
 * How flat pieces of cloth go onto a body: each hovers before its own place, lying flat as it was cut, comes up to the body and bends round it.
 * For looking at only. Nothing of the garment is worked out from it.
 */
export interface Flat { /** where each point is while its piece still lies flat, three numbers a point */ at: Float32Array; /** which way each piece faces then */ faces: [number, number, number][] }

/** How far before the body a piece hovers, in metres. */
const BEFORE = 0.3
type V = [number, number, number]
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a: V): V => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }, cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

/**
 * Each piece as it was cut, in true size, turned as it will be worn. `grain` is where its points lie on the flat piece (two numbers a point, in metres),
 * `worn` where they are on the body (three), and `of` which piece each belongs to.
 */
export function laidBefore(grain: ArrayLike<number>, worn: ArrayLike<number>, of: ArrayLike<number>, pieces: number): Flat {
  const at = new Float32Array(worn.length), faces: V[] = [], n = of.length; let ax = 0, az = 0; for (let i = 0; i < n; i++) { ax += worn[i * 3] / n; az += worn[i * 3 + 2] / n }
  for (let k = 0; k < pieces; k++) {
    const mine: number[] = []; for (let i = 0; i < n; i++) if (of[i] === k) mine.push(i); if (!mine.length) { faces.push([0, 0, 1]); continue }
    const m = mine.length, c: V = [0, 0, 0], g = [0, 0]; for (const i of mine) { for (let q = 0; q < 3; q++) c[q] += worn[i * 3 + q] / m; g[0] += grain[i * 2] / m; g[1] += grain[i * 2 + 1] / m }
    // how the piece lies on the body, as near as one flat sheet can say it: the best fit of its two directions
    let uu = 0, uv = 0, vv = 0; const U: V = [0, 0, 0], W: V = [0, 0, 0]
    for (const i of mine) { const u = grain[i * 2] - g[0], v = grain[i * 2 + 1] - g[1]; uu += u * u; uv += u * v; vv += v * v; for (let q = 0; q < 3; q++) { const p = worn[i * 3 + q] - c[q]; U[q] += u * p; W[q] += v * p } }
    const det = uu * vv - uv * uv || 1, across = U.map((x, q) => (x * vv - W[q] * uv) / det) as V, up = W.map((x, q) => (x * uu - U[q] * uv) / det) as V
    const y = unit(up); let out = unit([c[0] - ax, 0, c[2] - az]), x = across.map((a, q) => a - dot(across, y) * y[q]) as V
    if (Math.hypot(...x) < 0.25) x = cross(y, out) // it goes nearly all the way round, as a sleeve does, and has no one direction across: it faces away from the body
    x = unit(x); const face = unit(cross(x, y)); if (Math.hypot(c[0] - ax, c[2] - az) < 0.03) out = [face[0], 0, face[2]]; if (dot(face, out) > 0.3) out = face
    faces.push(face); for (const i of mine) { const u = grain[i * 2] - g[0], v = grain[i * 2 + 1] - g[1]; for (let q = 0; q < 3; q++) at[i * 3 + q] = c[q] + out[q] * BEFORE + x[q] * u + y[q] * v }
  }
  return { at, faces }
}

const soft = (t: number) => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x) }
/** How far a piece is on its way, from 0 flat to 1 worn, when the whole is at `t`. They set off one after another, and the last arrives at the end. */
export const onItsWay = (t: number, piece: number, pieces: number) => { const long = pieces > 1 ? 0.45 : 0.9, start = 0.1 + (pieces > 1 ? ((0.9 - long) * piece) / (pieces - 1) : 0); return soft((t - start) / long) }
