import type { Pt } from './geom.ts'
import { findRegions, slide, touched, type Raster } from './photo.ts'

/** What a hand has drawn, thin and faint lines too: a light pen is still a line. */
const drawn = (r: Raster) => touched(r).map((v) => (v > 0.05 ? 1 : 0))
const trace = (m: Float32Array, w: number, h: number, close: number) => findRegions(m, w, h, { close, threshold: 0.5, fill: true, blur: 0 })
/** The closed shapes in a drawing. A hand-drawn line often stops just short of closing: wider gaps are bridged if that encloses far more. */
export function closedShapes(r: Raster) {
  const m = drawn(r), all = (l: { area: number }[]) => l.reduce((s, x) => s + x.area, 0), tight = trace(m, r.width, r.height, 0.007), wide = trace(m, r.width, r.height, 0.02)
  return all(wide) > all(tight) * 1.6 ? wide : tight
}

export interface Open { /** where the line stops */ ends: Pt[]; /** the fewest straight joins that make it go round something; none if no join does */ joins: [Pt, Pt][] }
/** Where a drawing that encloses nothing is open, in its own pixels. */
export function openEnds(r: Raster): Open {
  const { width: w, height: h } = r, m = drawn(r), k = Math.round(h * 0.004), ends = tips(thin(slide(slide(m, w, h, k, Math.max), w, h, k, Math.min), w, h), w, h, h * 0.02)
  if (ends.length > 16) return { ends: [], joins: [] } // shortcut: a scribble, not a line with a gap
  const pairs = ends.flatMap((a, i) => ends.slice(i + 1).map((b): [Pt, Pt] => [a, b])).sort((p, q) => gap(p) - gap(q)), used = new Set<Pt>()
  let joins = pairs.filter(([a, b]) => { if (used.has(a) || used.has(b)) return false; used.add(a).add(b); return true })
  const round = (l: [Pt, Pt][]) => { const c = m.slice(); for (const [a, b] of l) rule(c, w, h, a, b); return trace(c, w, h, 0.007).reduce((s, x) => s + x.area, 0) }
  const area = round(joins); if (!area) return { ends, joins: [] }
  for (const j of joins.toReversed()) { const less = joins.filter((x) => x !== j); if (round(less) > area * 0.95) joins = less } // the longest first: it is the likeliest to be needless
  return { ends: joins.length ? joins.flat() : ends, joins }
}
const gap = ([a, b]: [Pt, Pt]) => Math.hypot(a[0] - b[0], a[1] - b[1])
function rule(m: Float32Array, w: number, h: number, a: Pt, b: Pt) {
  const n = Math.ceil(gap([a, b])) || 1
  for (let i = 0; i <= n; i++) for (let y = -1; y < 2; y++) for (let x = -1; x < 2; x++) { const u = Math.round(a[0] + ((b[0] - a[0]) * i) / n) + x, v = Math.round(a[1] + ((b[1] - a[1]) * i) / n) + y; if (u >= 0 && v >= 0 && u < w && v < h) m[v * w + u] = 1 }
}
/** The eight neighbours, clockwise from the top. */
const ring = (w: number) => [-w, -w + 1, 1, w + 1, w, w - 1, -1, -w - 1]
/** Wear a line down to one pixel wide (Zhang and Suen 1984, keeping two-wide slants as Lu and Wang 1986 do). */
function thin(m: Float32Array, w: number, h: number): Uint8Array {
  const s = Uint8Array.from(m), N = ring(w); for (let x = 0; x < w; x++) s[x] = s[(h - 1) * w + x] = 0; for (let y = 0; y < h; y++) s[y * w] = s[y * w + w - 1] = 0
  let on = [...s.keys()].filter((i) => s[i])
  for (let again = true; again; ) { again = false
    for (const odd of [true, false]) {
      const off = on.filter((i) => { const p = N.map((d) => s[i + d]), n = p.reduce((a, b) => a + b, 0); if (n < 3 || n > 6 || p.filter((v, j) => !v && p[(j + 1) % 8]).length !== 1) return false
        return odd ? !(p[0] && p[2] && p[4]) && !(p[2] && p[4] && p[6]) : !(p[0] && p[2] && p[6]) && !(p[0] && p[4] && p[6]) })
      for (const i of off) s[i] = 0
      if (off.length) { again = true; on = on.filter((i) => s[i]) }
    }
  }
  return s
}
/** The loose ends of a thinned line. Hairs shorter than `hair` that stand on a longer line are not ends. */
function tips(s: Uint8Array, w: number, h: number, hair: number): Pt[] {
  const N = ring(w), near = (i: number) => N.filter((d) => s[i + d]).map((d) => i + d), groups = (i: number) => N.filter((d, j) => s[i + d] && !s[i + N[(j + 1) % 8]]).length
  const loose = () => { const l: number[] = []; for (let i = w; i < s.length - w; i++) if (s[i] && groups(i) < 2 && near(i).length < 3) l.push(i); return l }
  for (const start of loose()) {
    const way = [start]; let at = start
    while (way.length < hair) { const next = near(at).filter((i) => !way.includes(i)); if (groups(at) > 2 || next.length > 2) { way.pop(); for (const i of way) s[i] = 0; break } if (!next.length) break; at = next[0]; way.push(at) }
  }
  return loose().map((i) => [i % w, Math.floor(i / w)])
}
