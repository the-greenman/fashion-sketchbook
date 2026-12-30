import { dist, type Pt } from './geom.ts'

/**
 * The line a cut piece is cut along, drawn through the points of its cloth. The cloth has a point every two or three centimetres, and straight lines from point to point
 * make a neck or a hem angular. A corner stays a corner, and every point stays where it is, so two edges that are sewn together still meet.
 */
const STEP = 0.004, REACH = 0.07, turnAt = (a: Pt, b: Pt, c: Pt) => { const u = [b[0] - a[0], b[1] - a[1]], v = [c[0] - b[0], c[1] - b[1]]; return Math.abs((Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]) * 180) / Math.PI) }

/** Where a line comes to the middle of a garment and turns to run along it, as at the neck of a front that opens there: the point before it. The other half goes on from there, so the line crosses the middle level, unless the neck has a point. */
function level(l: Pt[], i: number): Pt | undefined { const n = l.length, p = l[i], [a, b] = [l[(i + n - 1) % n], l[(i + 1) % n]], on = (q: Pt) => Math.abs(q[0]) < 1e-6; if (!on(p) || on(a) === on(b)) return; const q = on(a) ? b : a; return turnAt([-q[0], q[1]], p, q) < 60 ? q : undefined }

/** The corners of a closed line: a sharp turn is one, and so is a middling one that stands by itself. In a tight curve each point turns about as much as the next. Where a seam ends a small turn is enough. */
export function cornersOf(l: Pt[], ends?: boolean[]): boolean[] { const n = l.length, t = l.map((p, i) => turnAt(l[(i + n - 1) % n], p, l[(i + 1) % n])); return t.map((v, i) => v > 60 || (v > 12 && !!ends?.[i]) || (v > 25 && v > 1.8 * Math.max(t[(i + n - 1) % n], t[(i + 1) % n]))) }

/** A closed line drawn smoothly through its points. `at[i]` is where point `i` is in it. */
export function curved(l: Pt[], ends?: boolean[]): { line: Pt[]; at: number[] } {
  const n = l.length, line: Pt[] = [], at: number[] = []; if (n < 4) return { line: l, at: l.map((_, i) => i) }; const corner = cornersOf(l, ends)
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, p = l[i], q = l[j], d = dist(p, q); at.push(line.length); line.push(p); if (d < STEP * 1.5) continue
    // which way the line runs at each end: along the circle through the point and the two beside it. From a corner it leaves as a simple bend does.
    const way = (a: Pt, b: Pt, c: Pt): Pt => { const e = dist(a, b) || 1, f = dist(b, c) || 1, v: Pt = [((b[0] - a[0]) / e) * f + ((c[0] - b[0]) / f) * e, ((b[1] - a[1]) / e) * f + ((c[1] - b[1]) / f) * e], k = Math.hypot(...v) || 1; return [v[0] / k, v[1] / k] }
    const u: Pt = [(q[0] - p[0]) / d, (q[1] - p[1]) / d], over = (v: Pt): Pt => { const k = 2 * (v[0] * u[0] + v[1] * u[1]); return [k * u[0] - v[0], k * u[1] - v[1]] }
    const lj = level(l, j), li = level(l, i), flat = (): Pt => [Math.sign(u[0]) || 1, 0]
    const b = lj && lj === p ? flat() : corner[j] ? undefined : way(p, q, l[(j + 1) % n]), a = li && li === q ? flat() : corner[i] ? (b ? over(b) : u) : way(l[(i + n - 1) % n], p, q), z = b ?? over(a)
    for (let k = 1, m = Math.ceil(d / STEP); k < m; k++) { const t = k / m, t2 = t * t, t3 = t2 * t, h = [2 * t3 - 3 * t2 + 1, (t3 - 2 * t2 + t) * d, 3 * t2 - 2 * t3, (t3 - t2) * d]; line.push([h[0] * p[0] + h[1] * a[0] + h[2] * q[0] + h[3] * z[0], h[0] * p[1] + h[1] * a[1] + h[2] * q[1] + h[3] * z[1]]) }
  }
  return { line, at }
}

/** The part of a closed line, drawn smoothly, that a stretch `s` of the same line drawn straight is: the same two ends, the same way round. With `ends`, a stretch that stops a little short of where its seam ends runs on to there: an edge is counted in whole threads, and a hem cuts through them. */
export function curvedPart(raw: Pt[], { line, at }: ReturnType<typeof curved>, s: Pt[], ends?: boolean[]): Pt[] {
  const n = raw.length, m = line.length, spot = (q: Pt) => { let best = { d: Infinity, i: 0, t: 0 }; raw.forEach((a, i) => { const b = raw[(i + 1) % n], ex = b[0] - a[0], ey = b[1] - a[1], t = Math.max(0, Math.min(1, ((q[0] - a[0]) * ex + (q[1] - a[1]) * ey) / (ex * ex + ey * ey || 1))), d = Math.hypot(q[0] - a[0] - ex * t, q[1] - a[1] - ey * t); if (d < best.d - 1e-9) best = { d, i, t } }); const from = at[best.i], to = best.i + 1 < n ? at[best.i + 1] : m; return { d: best.d, v: from + (to - from) * best.t } }
  const a = spot(s[0]), mid = spot(s.length > 2 ? s[s.length >> 1] : [(s[0][0] + s[1][0]) / 2, (s[0][1] + s[1][1]) / 2]) /* of two points the second is the end, and says nothing of the way there */, b = spot(s.at(-1)!), gap = (x: number, y: number) => (((y - x) % m) + m) % m, forth = gap(a.v, mid.v) <= gap(a.v, b.v), [from0, long0] = forth ? [a.v, gap(a.v, b.v)] : [b.v, gap(b.v, a.v)]
  const corner = ends && cornersOf(raw, ends), more = (v: number, way: 1 | -1) => { if (!corner) return 0; const order = raw.map((_, i) => ({ i, g: way > 0 ? gap(v, at[i]) : gap(at[i], v) })).map((x) => (m - x.g < 0.5 ? { ...x, g: 0 } : x)).sort((x, y) => x.g - y.g)
    let far = 0, last = point(v); for (const { i, g } of order) { far += dist(last, raw[i]); last = raw[i]; if (far > REACH) return 0; if (ends![i]) return g; if (corner[i]) return 0 } return 0 }
  const back = more(from0, -1), from = (((from0 - back) % m) + m) % m, long = Math.min(m, long0 + back + more((from0 + long0) % m, 1))
  function point(v: number): Pt { const i = Math.floor(v + 1e-9), f = Math.max(0, v - i), p = line[i % m], q = line[(i + 1) % m]; return [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f] }
  const out = [point(from)]; for (let i = Math.floor(from + 1e-6) + 1; i < from + long - 1e-6; i++) out.push(line[i % m]); out.push(point(from + long)); return forth ? out : out.reverse()
}
