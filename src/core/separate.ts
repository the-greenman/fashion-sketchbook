import type { Pt } from './geom.ts'
import { bleedEdges, clearPaper, findRegions, slide, type Raster } from './photo.ts'

/** A scribble on a drawing that says "this is one part". Marks with the same `part` belong together. */
export interface Mark { part: number; line: Pt[] }

/**
 * Share a drawing out between the marks on it. Every spot goes to the mark it is easiest to reach from, and crossing
 * from one colour to another costs more than any walk within a colour, so parts meet where the drawing changes.
 * Where two parts have the same colour they meet halfway, and a longer scribble moves the line.
 * `look` is the drawing as clean areas of colour; `shape` is 1 inside the piece. Returns a part per pixel, -1 outside.
 */
export function separate(look: Raster, shape: ArrayLike<number>, marks: Mark[]): Int8Array {
  const { width: w, height: h, data } = look, own = new Int8Array(w * h).fill(-1), cost = new Int32Array(w * h).fill(2 ** 30)
  const queue: number[][] = [], reach = (i: number, c: number, part: number) => { if (shape[i] && c < cost[i]) { cost[i] = c; own[i] = part; (queue[c] ??= []).push(i) } }
  for (const { part, line } of marks) for (let k = 0; k < line.length; k++) {
    const [ax, ay] = line[Math.max(0, k - 1)], [bx, by] = line[k], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay)))
    for (let s = 0; s <= n; s++) { const x = Math.round(ax + ((bx - ax) * s) / n), y = Math.round(ay + ((by - ay) * s) / n)
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (x + dx >= 0 && x + dx < w && y + dy >= 0 && y + dy < h) reach((y + dy) * w + x + dx, 0, part) }
  }
  const apart = (i: number, j: number) => Math.hypot(data[i * 4] - data[j * 4], data[i * 4 + 1] - data[j * 4 + 1], data[i * 4 + 2] - data[j * 4 + 2])
  for (let c = 0; c < queue.length; c++) for (const i of queue[c] ?? []) { // costs are small whole numbers, so a list per cost is the whole priority queue
    if (cost[i] !== c) continue
    const x = i % w
    for (const [dx, dy, far] of [[1, 0, 5], [-1, 0, 5], [0, 1, 5], [0, -1, 5], [1, 1, 7], [1, -1, 7], [-1, 1, 7], [-1, -1, 7]]) {
      const j = i + dy * w + dx; if (x + dx < 0 || x + dx >= w || j < 0 || j >= own.length || !shape[j]) continue
      reach(j, c + far + Math.round(apart(i, j) * 6), own[i])
    }
  }
  return own
}

/** The closed lines round one part, in pixels, largest first. Boots come back as two. Crumbs are swept up. */
export function partOutlines(own: Int8Array, w: number, h: number, part: number, under: number[] = [], tuck = 0): Pt[][] {
  let m: Float32Array = Float32Array.from(own, (v) => (v === part ? 1 : 0))
  if (tuck && under.length) { const wide = slide(m, w, h, tuck, Math.max); m = m.map((v, i) => (v || (wide[i] && under.includes(own[i])) ? 1 : 0)) } // reach in under whatever is worn over it, so no skin shows between them
  const found = findRegions(m, w, h, { close: 0.004, threshold: 0.5, minArea: 0.0008 })
  return found.filter((r) => r.area > found[0].area * 0.12).map((r) => r.outline)
}

/** One part's share of the ink. Past its own edge it carries on in its own colours, never its neighbour's. `own` may be smaller than the ink. */
export function partInk(ink: Raster, own: Int8Array, w: number, part: number, spill: number): Raster {
  const { width: W, height: H, data } = ink, k = W / w, mine = (i: number) => own[Math.floor(Math.floor(i / W) / k) * w + Math.floor((i % W) / k)] === part
  const out = new Uint8ClampedArray(data.length), keep = new Uint8Array(W * H)
  for (let i = 0; i < keep.length; i++) if (mine(i)) { keep[i] = 1; const a = data[i * 4 + 3] / 255; for (let c = 0; c < 3; c++) out[i * 4 + c] = data[i * 4 + c] * a + 255 * (1 - a); out[i * 4 + 3] = 255 }
  bleedEdges({ width: W, height: H, data: out }, spill); clearPaper(out)
  for (let i = 0; i < keep.length; i++) if (keep[i]) out.set(data.subarray(i * 4, i * 4 + 4), i * 4)
  return { width: W, height: H, data: out }
}
