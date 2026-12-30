import { contours } from 'd3-contour'
import { PAGE, type Figure } from './figure.ts'
import { area, resample, type Pt } from './geom.ts'

/** The subset of ImageData the core needs, so it also runs in Node. */
export interface Raster { width: number; height: number; data: Uint8ClampedArray }
/** One connected area of colour on a page. Outline in raster pixels, y down. */
export interface Region { outline: Pt[]; area: number; box: [number, number, number, number] }

/** Divide out paper colour and shadow. Paper is estimated as the large-scale upper envelope of each channel: `reach` is how far, in widths, it looks past a drawing for it. Spots known to be `drawn` say nothing about the paper, which is then filled in under them from around. */
export function flatten(img: Raster, reach = 0.15, drawn?: Float32Array): Raster {
  const { width: w, height: h, data } = img, f = 6, sw = Math.ceil(w / f), sh = Math.ceil(h / f)
  const out = new Uint8ClampedArray(data.length)
  for (let c = 0; c < 3; c++) {
    let s: Float32Array = new Float32Array(sw * sh)
    for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
      let t = 0, n = 0
      for (let j = y * f; j < Math.min(h, y * f + f); j += 2) for (let i = x * f; i < Math.min(w, x * f + f); i += 2) if (!drawn?.[j * w + i]) { t += data[(j * w + i) * 4 + c]; n++ }
      s[y * sw + x] = n ? t / n : -1
    }
    if (drawn) under(s, sw, sh)
    const r = Math.round(sw * reach)
    s = box(box(slide(slide(s, sw, sh, r, Math.max), sw, sh, r, Math.min), sw, sh, r >> 1), sw, sh, r >> 1)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const fx = Math.min(sw - 1.001, Math.max(0, x / f - 0.5)), fy = Math.min(sh - 1.001, Math.max(0, y / f - 0.5)), i = Math.floor(fy) * sw + Math.floor(fx), u = fx % 1, v = fy % 1
      const bg = (s[i] * (1 - u) + s[i + 1] * u) * (1 - v) + (s[i + sw] * (1 - u) + s[i + sw + 1] * u) * v
      out[(y * w + x) * 4 + c] = (data[(y * w + x) * 4 + c] / Math.max(1, bg)) * 250
    }
  }
  for (let i = 3; i < out.length; i += 4) out[i] = 255
  return { width: w, height: h, data: out }
}

/** Fill what is not known (-1) from what lies around it: each spot as the known ones nearest to it, on a coarser and coarser picture. */
function under(s: Float32Array, w: number, h: number) {
  if (w < 2 || h < 2 || !s.some((v) => v < 0)) return; const W = Math.ceil(w / 2), H = Math.ceil(h / 2), c = new Float32Array(W * H)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let t = 0, n = 0; for (const j of [y * 2, y * 2 + 1]) for (const i of [x * 2, x * 2 + 1]) if (i < w && j < h && s[j * w + i] >= 0) { t += s[j * w + i]; n++ } c[y * W + x] = n ? t / n : -1 }
  under(c, W, H); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (s[y * w + x] < 0) s[y * w + x] = c[(y >> 1) * W + (x >> 1)]
}

/** How far each pixel is from clean paper, 0..1: colour counts for more than grey, so pencil guides drop out. */
export function inkMap({ width: w, height: h, data }: Raster): Float32Array {
  const m = new Float32Array(w * h)
  for (let i = 0; i < m.length; i++) {
    const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2], a = data[i * 4 + 3] / 255
    m[i] = a * Math.min(1, Math.hypot((250 - (0.3 * r + 0.59 * g + 0.11 * b)) * 0.55, (Math.max(r, g, b) - Math.min(r, g, b)) * 0.9) / 100)
  }
  return m
}

/** For a layer drawn here there is no paper to tell apart: whatever has been touched counts, even with a white pencil. */
export const touched = ({ data }: Raster) => Float32Array.from({ length: data.length / 4 }, (_, i) => data[i * 4 + 3] / 255)

/**
 * Trace the closed shapes in an ink map: blur, close the gaps between strokes, follow the edge. Largest first.
 * With `fill`, a bare outline counts as the whole shape it encloses. Photos leave it off: a page border would swallow everything.
 */
export function findRegions(ink: Float32Array, w: number, h: number, { threshold = 0.18, close = 0.007, minArea = 0.004, fill = false, blur = 1 } = {}): Region[] {
  const r = Math.round(h * close)
  let m: Float32Array = box(ink, w, h, blur).map((v) => (v > threshold ? 1 : 0))
  m = slide(slide(m, w, h, r, Math.max), w, h, r, Math.min)          // close
  if (fill) enclosed(m, w, h)
  m = slide(slide(m, w, h, r >> 1, Math.min), w, h, r >> 1, Math.max) // open
  const g = contours().size([w, h]).thresholds([0.5])(Array.from(box(m, w, h, 1)))[0]
  return g.coordinates.map((poly) => {
    const o = poly[0].slice(0, -1) as Pt[], x = o.map((p) => p[0]), y = o.map((p) => p[1])
    const min = (a: number[]) => a.reduce((s, v) => Math.min(s, v)), max = (a: number[]) => a.reduce((s, v) => Math.max(s, v))
    return { outline: o, area: Math.abs(area(o)), box: [min(x), min(y), max(x), max(y)] as Region['box'] }
  }).filter((q) => q.area > minArea * w * h).sort((a, b) => b.area - a.area)
}

/** Fill in whatever the page's edge cannot reach. */
export function enclosed(m: Float32Array, w: number, h: number) {
  const out = new Uint8Array(m.length), todo: number[] = []
  const reach = (i: number) => { if (!out[i] && m[i] < 0.5) { out[i] = 1; todo.push(i) } }
  for (let x = 0; x < w; x++) { reach(x); reach((h - 1) * w + x) }
  for (let y = 0; y < h; y++) { reach(y * w); reach(y * w + w - 1) }
  while (todo.length) { const i = todo.pop()!, x = i % w; if (x) reach(i - 1); if (x < w - 1) reach(i + 1); if (i >= w) reach(i - w); if (i < m.length - w) reach(i + w) }
  for (let i = 0; i < m.length; i++) m[i] = out[i] ? 0 : 1
}

/** Separable sliding max/min over a (2r+1) square. */
export function slide(s: Float32Array, w: number, h: number, r: number, op: (a: number, b: number) => number) {
  if (r < 1) return s
  const pass = (src: Float32Array, n: number, m: number, step: number, jump: number) => {
    const out = new Float32Array(src.length), q = new Int32Array(n)
    for (let k = 0; k < m; k++) { // monotonic queue
      let a = 0, b = 0
      for (let i = 0; i < n + r; i++) {
        if (i < n) { const v = src[k * jump + i * step]; while (b > a && op(v, src[k * jump + q[b - 1] * step]) === v) b--; q[b++] = i }
        if (i >= r) { while (q[a] < i - 2 * r) a++; out[k * jump + (i - r) * step] = src[k * jump + q[a] * step] }
      }
    }
    return out
  }
  return pass(pass(s, w, h, 1, w), h, w, w, 1)
}

/** Separable box blur, edges clamped. */
function box(s: Float32Array, w: number, h: number, r: number) {
  if (r < 1) return s
  const pass = (src: Float32Array, n: number, m: number, step: number, jump: number) => {
    const out = new Float32Array(src.length)
    for (let k = 0; k < m; k++) {
      const at = (i: number) => src[k * jump + Math.min(n - 1, Math.max(0, i)) * step]
      let t = 0
      for (let i = -r; i <= r; i++) t += at(i)
      for (let i = 0; i < n; i++) { out[k * jump + i * step] = t / (2 * r + 1); t += at(i + r + 1) - at(i - r) }
    }
    return out
  }
  return pass(pass(s, w, h, 1, w), h, w, w, 1)
}

/**
 * Cut one region out of a flattened page and lay it on ours.
 * `toPhoto` maps a page pixel to a photo pixel. Colour bleeds a little past the edge so cloth never samples bare paper.
 */
export function liftInk(photo: Raster, region: Region, toPhoto: (p: Pt) => Pt, width: number, height: number, bleed = 14): Raster {
  const mask = new Uint8Array(photo.width * photo.height), o = region.outline
  for (let y = Math.max(0, Math.floor(region.box[1])); y <= Math.min(photo.height - 1, region.box[3]); y++) { // scanline fill
    const xs: number[] = []
    for (let i = 0, j = o.length - 1; i < o.length; j = i++) if (o[i][1] > y !== o[j][1] > y) xs.push(o[i][0] + ((y - o[i][1]) / (o[j][1] - o[i][1])) * (o[j][0] - o[i][0]))
    xs.sort((a, b) => a - b)
    for (let k = 0; k + 1 < xs.length; k += 2) mask.fill(1, y * photo.width + Math.ceil(xs[k]), y * photo.width + Math.floor(xs[k + 1]) + 1)
  }
  const data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const [u, v] = toPhoto([x, y]), i = Math.floor(u), j = Math.floor(v)
    if (i < 0 || j < 0 || i >= photo.width - 1 || j >= photo.height - 1 || !mask[j * photo.width + i]) continue
    const fx = u - i, fy = v - j, s = (j * photo.width + i) * 4, r = photo.width * 4, d = (y * width + x) * 4
    for (let c = 0; c < 3; c++) data[d + c] = (photo.data[s + c] * (1 - fx) + photo.data[s + 4 + c] * fx) * (1 - fy) + (photo.data[s + r + c] * (1 - fx) + photo.data[s + r + 4 + c] * fx) * fy
    data[d + 3] = 255
  }
  bleedEdges({ width, height, data }, bleed)
  clearPaper(data)
  return { width, height, data }
}

/** White paper becomes clear, so the material shows between the crayon strokes. */
export function clearPaper(d: Uint8ClampedArray) {
  for (let i = 0; i < d.length; i += 4) if (d[i + 3]) {
    const a = Math.min(1, (250 - Math.min(d[i], d[i + 1], d[i + 2])) / 235)
    for (let c = 0; c < 3; c++) d[i + c] = a > 0.02 ? 250 - (250 - d[i + c]) / a : 250
    d[i + 3] = a * 255
  }
}

/** Grow opaque pixels outwards by averaging opaque neighbours. */
export function bleedEdges({ width: w, height: h, data }: Raster, rounds: number) {
  let edge: number[] = []
  const near = [-1, 1, -w, w]
  for (let i = w; i < w * (h - 1); i++) if (!data[i * 4 + 3] && near.some((d) => data[(i + d) * 4 + 3])) edge.push(i)
  for (; rounds > 0 && edge.length; rounds--) {
    const next = new Set<number>(), paint: [number, number, number, number][] = []
    for (const i of edge) {
      let r = 0, g = 0, b = 0, n = 0
      for (const d of near) { const k = (i + d) * 4; if (data[k + 3]) { r += data[k]; g += data[k + 1]; b += data[k + 2]; n++ } else if (i + d > w && i + d < w * (h - 1)) next.add(i + d) }
      if (n) paint.push([i, r / n, g / n, b / n])
    }
    for (const [i, r, g, b] of paint) { data[i * 4] = r; data[i * 4 + 1] = g; data[i * 4 + 2] = b; data[i * 4 + 3] = 255 }
    edge = [...next].filter((i) => !data[i * 4 + 3])
  }
}

/** The edge of a figure as seen from the front, in page metres. */
export function silhouette({ positions: p, index }: Figure): Pt[] {
  const w = 512, h = Math.round((w * PAGE.h) / PAGE.w), m = new Float32Array(w * h), k = w / PAGE.w, X = (i: number) => (p[i * 3] - PAGE.x0) * k, Y = (i: number) => (PAGE.y0 + PAGE.h - p[i * 3 + 1]) * k
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i], index[i + 1], index[i + 2]].map((v): Pt => [X(v), Y(v)]), side = (q: Pt, r: Pt, x: number, y: number) => (r[0] - q[0]) * (y - q[1]) - (r[1] - q[1]) * (x - q[0])
    for (let y = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))); y <= Math.min(h - 1, Math.max(a[1], b[1], c[1])); y++) for (let x = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))); x <= Math.min(w - 1, Math.max(a[0], b[0], c[0])); x++) {
      const s = side(a, b, x, y), t = side(b, c, x, y), u = side(c, a, x, y); if ((s >= 0 && t >= 0 && u >= 0) || (s <= 0 && t <= 0 && u <= 0)) m[y * w + x] = 1
    }
  }
  const o = findRegions(m, w, h, { threshold: 0.5, close: 0 }).sort((a, b) => b.area - a.area)[0]?.outline ?? []
  return resample(o.map(([x, y]): Pt => [PAGE.x0 + x / k, PAGE.y0 + PAGE.h - y / k]), 0.008)
}
