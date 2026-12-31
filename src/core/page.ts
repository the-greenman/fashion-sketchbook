import { clearPaper, enclosed, flatten, inkMap, slide, type Raster } from './photo.ts'
import type { Pt } from './geom.ts'

/** The four corners of a page in a photo: top left, top right, bottom right, bottom left. In the photo's own pixels. */
export type Corners = [Pt, Pt, Pt, Pt]
/** a straight line, as `along` = a + b * the other way */
type Line = { a: number; b: number }

const SMALL = 320
/** How bright the dullest of the three colours is, small. Paper is bright in all three; wood, skin and crayon are not. */
function dull({ width: w, height: h, data }: Raster) {
  const k = Math.max(1, Math.max(w, h) / SMALL), sw = Math.floor(w / k), sh = Math.floor(h / k), m = new Float32Array(sw * sh)
  for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
    let r = 0, g = 0, b = 0, n = 0; const X = Math.min(w, Math.floor((x + 1) * k)), Y = Math.min(h, Math.floor((y + 1) * k)), step = Math.max(1, Math.floor(k / 3))
    for (let j = Math.floor(y * k); j < Y; j += step) for (let i = Math.floor(x * k); i < X; i += step) { const p = (j * w + i) * 4; r += data[p]; g += data[p + 1]; b += data[p + 2]; n++ }
    m[y * sw + x] = Math.min(r, g, b) / Math.max(1, n)
  }
  return { m, w: sw, h: sh, k }
}
/** The brightness that parts the picture into two kinds best. */
function parting(m: Float32Array) {
  const n = new Float64Array(256); for (const v of m) n[Math.min(255, v | 0)]++
  let all = 0; n.forEach((c, i) => (all += c * i)); let below = 0, sum = 0, best = 0, at = 128
  for (let i = 0; i < 256; i++) { below += n[i]; sum += n[i] * i; const above = m.length - below; if (!below || !above) continue; const d = sum / below - (all - sum) / above, v = below * above * d * d; if (v > best) { best = v; at = i } }
  return at
}
/** The largest connected part of a mask, and nothing else. */
function largest(m: Float32Array, w: number) {
  const seen = new Int32Array(m.length); let n = 0, best = 0, most = 0
  for (let s = 0; s < m.length; s++) if (m[s] > 0.5 && !seen[s]) {
    const todo = [s]; seen[s] = ++n; let c = 0
    while (todo.length) { const i = todo.pop()!, x = i % w; c++; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < m.length && m[j] > 0.5 && !seen[j]) { seen[j] = n; todo.push(j) } }
    if (c > most) { most = c; best = n }
  }
  for (let i = 0; i < m.length; i++) m[i] = most && seen[i] === best ? 1 : 0
  return most
}
/** The line most points agree on, however far off the rest lie. */
function agreed(p: Pt[], near: number, slant = 0.35): Line | undefined {
  let best: Line | undefined, most = 0; const step = Math.max(1, Math.floor(p.length / 60))
  for (let i = 0; i < p.length; i += step) for (let j = i + step; j < p.length; j += step) {
    const d = p[j][0] - p[i][0]; if (Math.abs(d) < 12) continue; const b = (p[j][1] - p[i][1]) / d; if (Math.abs(b) > slant) continue; const a = p[i][1] - b * p[i][0]
    let n = 0; for (const [x, y] of p) if (Math.abs(a + b * x - y) < near) n++
    if (n > most) { most = n; best = { a, b } }
  }
  if (!best) return; const q = p.filter(([x, y]) => Math.abs(best!.a + best!.b * x - y) < near), mx = q.reduce((s, v) => s + v[0], 0) / q.length, my = q.reduce((s, v) => s + v[1], 0) / q.length
  const xx = q.reduce((s, v) => s + (v[0] - mx) ** 2, 0), b = xx ? q.reduce((s, v) => s + (v[0] - mx) * (v[1] - my), 0) / xx : 0; return { a: my - b * mx, b }
}
/** Where an upright line and a level one meet. */
const meet = (up: Line, level: Line): Pt => { const y = (level.a + level.b * up.a) / (1 - level.b * up.b); return [up.a + up.b * y, y] }

/**
 * The fold of a book, seen as a line of shadow from top to bottom, or as the step from one page's light to the next. There is paper on both sides of it, all the way: that tells it from the edge of a drawing.
 * Looked for in the outer part of the paper on each side: what lies past it is the next page.
 */
function fold(m: Float32Array, w: number, h: number, left: Line, right: Line, top: number, foot: number, paper: number, side: -1 | 1): Line | undefined {
  const rows: number[] = []; for (let y = Math.ceil(top + (foot - top) * 0.04); y < top + (foot - top) * 0.96; y += 2) rows.push(y)
  const at = (x: number, y: number) => { const i = Math.min(w - 2, Math.max(0, x)), k = Math.floor(i), t = i - k; return m[y * w + k] * (1 - t) + m[y * w + k + 1] * t }
  const seen = (l: Line) => { let n = 0, all = 0; for (const y of rows) { const x = l.a + l.b * y; if (x < 5 || x > w - 6) continue; all++; const c = at(x, y), p = at(x - 4, y), q = at(x + 4, y); if (Math.min(p, q) > paper && c > paper * 0.7 && Math.max(p, q) - c > 3.5 && Math.min(p, q) - c > -1.5) n++ } return all < rows.length * 0.6 ? 0 : n / all }
  const mid = (top + foot) / 2, x0 = left.a + left.b * mid, x1 = right.a + right.b * mid, wide = x1 - x0; let best: Line | undefined, most = 0
  for (let s = 0.012; s < 0.36; s += 0.5 / wide) for (let b = -0.16; b <= 0.16; b += 0.0025) { const x = side < 0 ? x0 + wide * s : x1 - wide * s, l = { a: x - b * mid, b }, v = seen(l); if (v > most) { most = v; best = l } }
  return most > 0.62 ? best : undefined
}

/** Find the notebook's page in a photo. The whole picture, if it is nothing but paper. */
export function findPage(img: Raster): Corners {
  const { m, w, h, k } = dull(img), whole: Corners = [[0, 0], [img.width, 0], [img.width, img.height], [0, img.height]], cut = parting(m)
  let p: Float32Array = m.map((v) => (v > cut ? 1 : 0)); p = slide(slide(p, w, h, 2, Math.min), w, h, 2, Math.max)
  if (largest(p, w) < 0.2 * w * h) return whole; enclosed(p, w, h)
  const L: Pt[] = [], R: Pt[] = [], T: Pt[] = [], B: Pt[] = []
  for (let y = 0; y < h; y++) { let a = -1, b = -1; for (let x = 0; x < w; x++) if (p[y * w + x]) { if (a < 0) a = x; b = x } if (a >= 0) { L.push([y, a]); R.push([y, b + 1]) } }
  for (let x = 0; x < w; x++) { let a = -1, b = -1; for (let y = 0; y < h; y++) if (p[y * w + x]) { if (a < 0) a = y; b = y } if (a >= 0) { T.push([x, a]); B.push([x, b + 1]) } }
  /** a side that runs out of the picture ends at the picture's edge */
  const side = (q: Pt[], end: number): { line: Line; out: boolean } => { const own = q.filter(([, v]) => Math.abs(v - end) > 2); const line = own.length > q.length * 0.4 ? agreed(own, 2) : undefined; return line ? { line, out: false } : { line: { a: end, b: 0 }, out: true } }
  const t = side(T, 0), b = side(B, h); let l = side(L, 0), r = side(R, w)
  const top = Math.max(0, t.line.a + t.line.b * (w / 2)), foot = Math.min(h, b.line.a + b.line.b * (w / 2))
  const fl = fold(m, w, h, l.line, r.line, top, foot, cut, -1), fr = fold(m, w, h, l.line, r.line, top, foot, cut, 1); if (fl) l = { line: fl, out: false }; if (fr) r = { line: fr, out: false }
  /** a side that is not in the picture runs as the one across from it does */
  if (b.out && !t.out) b.line = { a: h - t.line.b * (t.line.b > 0 ? w : 0), b: t.line.b }; if (t.out && !b.out) t.line = { a: -b.line.b * (b.line.b < 0 ? w : 0), b: b.line.b }
  if (l.out && !r.out) l.line = { a: -r.line.b * (r.line.b < 0 ? h : 0), b: r.line.b }; if (r.out && !l.out) r.line = { a: w - l.line.b * (l.line.b > 0 ? h : 0), b: l.line.b }
  return [meet(l.line, t.line), meet(r.line, t.line), meet(r.line, b.line), meet(l.line, b.line)].map(([x, y]): Pt => [x * k, y * k]) as Corners
}

/** Where a spot of the flat page (0 to 1 both ways) lies in the photo: the slant goes out as well as the turn. */
export function onto([a, b, c, d]: Corners): (p: Pt) => Pt {
  const dx1 = b[0] - c[0], dx2 = d[0] - c[0], sx = a[0] - b[0] + c[0] - d[0], dy1 = b[1] - c[1], dy2 = d[1] - c[1], sy = a[1] - b[1] + c[1] - d[1], n = dx1 * dy2 - dx2 * dy1 || 1
  const g = (sx * dy2 - dx2 * sy) / n, i = (dx1 * sy - sx * dy1) / n
  return ([u, v]) => { const z = g * u + i * v + 1; return [((b[0] - a[0] + g * b[0]) * u + (d[0] - a[0] + i * d[0]) * v + a[0]) / z, ((b[1] - a[1] + g * b[1]) * u + (d[1] - a[1] + i * d[1]) * v + a[1]) / z] }
}
/** The page laid flat, `high` pixels high. What lies outside the photo is white. */
export function layFlat(img: Raster, c: Corners, high: number): Raster {
  const far = (p: Pt, q: Pt) => Math.hypot(p[0] - q[0], p[1] - q[1]), wide = Math.max(1, Math.round((high * (far(c[0], c[1]) + far(c[3], c[2]))) / (far(c[0], c[3]) + far(c[1], c[2])))), at = onto(c), out = new Uint8ClampedArray(wide * high * 4).fill(255), { width: w, height: h, data } = img
  for (let y = 0; y < high; y++) for (let x = 0; x < wide; x++) {
    const [u, v] = at([(x + 0.5) / wide, (y + 0.5) / high]), X = u - 0.5, Y = v - 0.5, i = Math.floor(X), j = Math.floor(Y); if (i < 0 || j < 0 || i >= w - 1 || j >= h - 1) continue
    const f = X - i, g = Y - j, s = (j * w + i) * 4, r = w * 4, d = (y * wide + x) * 4
    for (let q = 0; q < 3; q++) out[d + q] = (data[s + q] * (1 - f) + data[s + 4 + q] * f) * (1 - g) + (data[s + r + q] * (1 - f) + data[s + r + 4 + q] * f) * g
  }
  return { width: wide, height: high, data: out }
}

/** A flat page in even light, and how far each spot is from clean paper. In two goes: the shadow by the fold can be told from crayon only once the drawings themselves are known. */
export function evened(page: Raster): { page: Raster; ink: Float32Array } {
  const { width: w, height: h } = page, drawn = slide(inkMap(flatten(page, 0.25)).map((v) => (v > 0.36 ? 1 : 0)), w, h, 3, Math.max), even = flatten(page, 0.06, drawn)
  return { page: even, ink: inkMap(even) }
}

/** One figure drawn on a page: the marks that belong to it, and the part of the page they lie in. In the flat page's pixels. */
export interface Drawn { /** 1 where the page is this figure's, as large as the page */ part: Uint8Array; box: [number, number, number, number] }
const MARK = 0.2
/**
 * The drawings on a flat page whose light is evened out, from left to right. `ink` says how far each spot is from clean paper.
 * Fingers and what is left of the table touch the page's edge without reaching far in, and are nobody's. A printed figure that nothing is drawn on has only faint lines, and is no drawing.
 */
export function figuresOn(ink: Float32Array, w: number, h: number): Drawn[] {
  const f = Math.max(1, h / 300), sw = Math.floor(w / f), sh = Math.floor(h / f), m = new Float32Array(sw * sh)
  for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) { let t = 0, n = 0; for (let j = Math.floor(y * f); j < (y + 1) * f && j < h; j++) for (let i = Math.floor(x * f); i < (x + 1) * f && i < w; i++) { t += ink[j * w + i]; n++ } m[y * sw + x] = t / n }
  // pieces: marks that lie together
  const strong = slide(m.map((v) => (v > MARK ? 1 : 0)), sw, sh, 1, Math.max), seen = new Int32Array(sw * sh), keep = new Float32Array(sw * sh)
  for (let s = 0, n = 0; s < strong.length; s++) if (strong[s] && !seen[s]) {
    const all = [s]; seen[s] = ++n; let inner = 0, x0 = sw, x1 = 0, y0 = sh, y1 = 0
    for (let q = 0; q < all.length; q++) { const i = all[q], x = i % sw, y = (i / sw) | 0; if (x > sw * 0.08 && x < sw * 0.92) inner++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); for (const j of [x ? i - 1 : -1, x < sw - 1 ? i + 1 : -1, i - sw, i + sw]) if (j >= 0 && j < strong.length && strong[j] && !seen[j]) { seen[j] = n; all.push(j) } }
    const edge = x0 < 4 || y0 < 3 || x1 > sw - 5 || y1 > sh - 4, line = y1 - y0 < sh * 0.03 && x1 - x0 > (y1 - y0) * 2, speck = all.length < sw * sh * 0.0012
    if (speck || line || (edge && (y1 - y0 < sh * 0.4 || inner < all.length * 0.5))) continue
    for (const i of all) keep[i] = 1
  }
  const parts: Uint8Array[] = [], tall = (part: Uint8Array) => { let a = sh, b = -1, n = 0; for (let i = 0; i < keep.length; i++) if (keep[i] && part[i]) { const y = (i / sw) | 0; a = Math.min(a, y); b = Math.max(b, y); n++ } return n > sw * sh * 0.004 ? (b - a) / sh : 0 }
  const part = (p: Uint8Array) => { const cut = seam(keep, m, p, sw, sh); if (cut) { const [a, b] = [0, 1].map((side) => p.map((v, i) => (v && (i % sw >= cut[(i / sw) | 0] ? 1 : 0) === side ? 1 : 0))); if (tall(a) > 0.25 && tall(b) > 0.25) { part(a); part(b); return } } if (tall(p) > 0) parts.push(p) }
  part(new Uint8Array(sw * sh).fill(1))
  return parts.map((p) => {
    const own = slide(keep.map((v, i) => (v && p[i] ? 1 : 0)), sw, sh, 2, Math.max), full = new Uint8Array(w * h); let x0 = w, x1 = 0, y0 = h, y1 = 0
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = Math.min(sh - 1, (y / f) | 0) * sw + Math.min(sw - 1, (x / f) | 0); if (own[i] && p[i]) { full[y * w + x] = 1; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) } }
    return { part: full, box: [x0, y0, x1, y1] }
  })
}
/** The way down the page between two drawings that crosses least, so that a wide skirt keeps its hem. Nothing if every way goes through a drawing. */
function seam(keep: Float32Array, faint: Float32Array, p: Uint8Array, w: number, h: number): Int32Array | undefined {
  let a = w, b = 0; for (let i = 0; i < p.length; i++) if (p[i] && keep[i]) { a = Math.min(a, i % w); b = Math.max(b, i % w) } if (b - a < w * 0.45) return
  const lo = a + (b - a) * 0.2, hi = b - (b - a) * 0.2, cost = new Float32Array(w * h).fill(1e9), from = new Int8Array(w * h)
  for (let y = 0; y < h; y++) for (let x = Math.ceil(lo); x <= hi; x++) {
    const i = y * w + x; let best = y ? 1e9 : 0
    if (y) for (let d = -2; d <= 2; d++) if (x + d >= lo && x + d <= hi) { const c = cost[i - w + d] + Math.abs(d) * 0.15; if (c < best) { best = c; from[i] = d } }
    cost[i] = best + (keep[i] || !p[i] ? 20 : 0) + faint[i] * 4
  }
  let x = -1; for (let q = Math.ceil(lo); q <= hi; q++) if (x < 0 || cost[(h - 1) * w + q] < cost[(h - 1) * w + x]) x = q
  if (x < 0) return; const way = new Int32Array(h); let through = 0; for (let y = h - 1; y >= 0; y--) { way[y] = x; if (keep[y * w + x]) through++; x += from[y * w + x] } return through > h * 0.015 ? undefined : way
}

/** How much darker each spot is than the paper beside it, along the short stroke through it that shows most. The grain of paper goes every way, and a line goes on. */
function strokes(ink: Float32Array, w: number, W: number, H: number, bold: Float32Array) {
  const m = new Float32Array(W * H), out = new Float32Array(W * H), REACH = 7, SIDE = 3, ways = Array.from({ length: 12 }, (_, k) => { const a = (k * Math.PI) / 12, c = Math.cos(a), s = Math.sin(a), at = (off: number) => Array.from({ length: REACH * 2 + 1 }, (_, i) => Math.round((i - REACH) * s + off * c) * W + Math.round((i - REACH) * c - off * s)); return [at(0), at(SIDE), at(-SIDE)] })
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * 2 * w + x * 2; m[y * W + x] = Math.min(0.3, (ink[i] + ink[i + 1] + ink[i + w] + ink[i + w + 1]) / 4) }
  const e = REACH + SIDE + 1; for (let y = e; y < H - e; y++) for (let x = e; x < W - e; x++) { const i = y * W + x; if (bold[i]) continue; let top = 0; for (const [on, l, r] of ways) { let a = 0, b = 0, c = 0; for (let k = 0; k < on.length; k++) { a += m[i + on[k]]; b += m[i + l[k]]; c += m[i + r[k]] } const v = (a - Math.max(b, c)) / on.length; if (v > top) top = v } out[i] = top }
  return out
}
/** The pale thin lines of a page at half its size, in pieces that hang together, and where something is drawn boldly over them. */
export interface Pale { w: number; h: number; bold: Float32Array; parts: { /** left, top, right, bottom */ box: [number, number, number, number]; at: number[] }[] }
export function paleLines(ink: Float32Array, w: number, h: number): Pale {
  const W = w >> 1, H = h >> 1, m = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * 2 * w + x * 2; m[y * W + x] = Math.max(ink[i], ink[i + 1], ink[i + w], ink[i + w + 1]) }
  const bold = slide(m.map((v) => (v > 0.33 ? 1 : 0)), W, H, 2, Math.max), run = strokes(ink, w, W, H, bold), thin = (i: number) => run[i] > 0.03, seen = new Uint8Array(W * H), parts: Pale['parts'] = []
  for (let s = 0; s < seen.length; s++) if (!seen[s] && thin(s)) {
    const at = [s]; seen[s] = 1; let a = H, b = 0, l = W, r = 0
    for (let q = 0; q < at.length; q++) { const i = at[q], x = i % W, y = (i / W) | 0; a = Math.min(a, y); b = Math.max(b, y); l = Math.min(l, x); r = Math.max(r, x); for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) { const j = i + v * W + u; if (x + u >= 0 && x + u < W && j >= 0 && j < seen.length && !seen[j] && thin(j)) { seen[j] = 1; at.push(j) } } }
    parts.push({ box: [l, a, r, b], at })
  }
  return { w: W, h: H, bold, parts }
}
/** Where a drawn figure stands on the page: the top of its head, the floor under its feet, and its middle. Read off the pale printed lines it was drawn on; without any, off the drawing itself. In the page's pixels. */
export function stature({ w: W, h: H, parts }: Pale, w: number, h: number, all: Drawn[], one: Drawn): { top: number; foot: number; x: number } {
  const [x0, y0, x1, y1] = one.box, c = (x0 + x1) / 2, mids = all.filter((d) => d !== one).map((d) => { const o = (d.box[0] + d.box[2]) / 2; return o < c ? { from: (d.box[2] + x0) / 2 } : { to: (d.box[0] + x1) / 2 } })
  const from = Math.max(w * 0.02, c - h * 0.2, ...mids.map((q) => q.from ?? 0)) / 2, to = Math.min(w * 0.98, c + h * 0.2, ...mids.map((q) => q.to ?? w)) / 2; let top = H, foot = 0, long = 0; const dots: Pt[] = []
  for (const { box: [l, a, r, b], at } of parts) {
    if (b - a < H * 0.022 || l < from || r > to || a < H * 0.015 || b > H * 0.97) continue /* a speck, a ruled line, the page's own edge, or the neighbour's */
    top = Math.min(top, a); foot = Math.max(foot, b); long += b - a; for (const i of at) dots.push([i % W, (i / W) | 0])
  }
  const own = { top: y0, foot: y1 }, tall = (y1 - y0) / h
  if (long < H * 0.12 || (Math.max(foot * 2, y1) - Math.min(top * 2, y0)) / h < 0.55) { /* on plain paper: a whole figure is as tall as it is drawn, and a garment alone hangs where it would on a figure of a usual size */ return tall > 0.6 ? { ...own, x: c } : { top: y0 - h * 0.12, foot: y0 - h * 0.12 + h * 0.8, x: c } }
  const t = Math.min(top * 2, y0 + h * 0.03), f = Math.max(foot * 2, Math.min(y1, h * 0.93)), head = dots.filter((p) => p[1] * 2 < t + (f - t) * 0.12), xs = head.map((p) => p[0]); return { top: t, foot: f, x: head.length && Math.max(...xs) - Math.min(...xs) > H * 0.035 /* the whole face, and not one cheek beside the hair */ ? Math.min(...xs) + Math.max(...xs) : c }
}

/** One drawing lifted off its page just as it is drawn: `at` says where on the page each new pixel was. Paper is clear, and so are the pale lines it was drawn on. */
export function liftDrawing(page: Raster, ink: Float32Array, one: Drawn, at: (p: Pt) => Pt, width: number, height: number): Raster {
  const { width: w, height: h, data: from } = page, near = slide(ink, w, h, 3, Math.max), data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const [u, v] = at([x, y]), i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= w - 1 || j >= h - 1) continue; const o = j * w + i; if (!one.part[o]) continue
    const seen = Math.min(1, Math.max(0, (near[o] - 0.12) / 0.14)); if (!seen) continue; const fx = u - i, fy = v - j, s = o * 4, r = w * 4, d = (y * width + x) * 4
    for (let c = 0; c < 3; c++) data[d + c] = (from[s + c] * (1 - fx) + from[s + 4 + c] * fx) * (1 - fy) + (from[s + r + c] * (1 - fx) + from[s + r + 4 + c] * fx) * fy
    data[d + 3] = 255 * seen
  }
  const faint = data.filter((_, i) => i % 4 === 3); clearPaper(data); for (let i = 0; i < faint.length; i++) data[i * 4 + 3] = (data[i * 4 + 3] * faint[i]) / 255
  return { width, height, data }
}
