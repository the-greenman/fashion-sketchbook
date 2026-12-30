export type Pt = [number, number]

export const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1])

/** Signed area; positive when counter-clockwise with y up. */
export const area = (p: Pt[]) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1] }, 0) / 2

export function inside(p: Pt[], x: number, y: number) {
  let c = false
  for (let i = 0, j = p.length - 1; i < p.length; j = i++)
    if (p[i][1] > y !== p[j][1] > y && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c
  return c
}

/** Closed polyline, evenly respaced at about `step`. */
export function resample(p: Pt[], step: number): Pt[] {
  const at = [0]
  for (let i = 0; i < p.length; i++) at.push(at[i] + dist(p[i], p[(i + 1) % p.length]))
  const total = at[p.length], n = Math.max(8, Math.round(total / step)), out: Pt[] = []
  for (let k = 0, i = 0; k < n; k++) {
    const d = (k / n) * total
    while (at[i + 1] < d) i++
    const a = p[i], b = p[(i + 1) % p.length], t = (d - at[i]) / (at[i + 1] - at[i] || 1)
    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
  }
  return out
}

/** How long an open line is. */
export const length = (l: Pt[]) => l.slice(1).reduce((s, p, i) => s + dist(p, l[i]), 0)

/** n+1 points evenly along an open line */
export function even(l: Pt[], n: number): Pt[] { const at = [0]; for (let i = 1; i < l.length; i++) at.push(at[i - 1] + dist(l[i - 1], l[i])); const L = at.at(-1)!; return Array.from({ length: n + 1 }, (_, k) => { const d = (k / n) * L; let i = 0; while (i < l.length - 2 && at[i + 1] < d) i++; const t = (d - at[i]) / (at[i + 1] - at[i] || 1); return [l[i][0] + (l[i + 1][0] - l[i][0]) * t, l[i][1] + (l[i + 1][1] - l[i][1]) * t] as Pt }) }

/** Gaussian-ish smoothing of a closed polyline: `rounds` passes of a 1-2-1 kernel. */
export function smooth(p: Pt[], rounds: number): Pt[] {
  for (; rounds > 0; rounds--) p = p.map((b, i) => {
    const a = p[(i + p.length - 1) % p.length], c = p[(i + 1) % p.length]
    return [(a[0] + 2 * b[0] + c[0]) / 4, (a[1] + 2 * b[1] + c[1]) / 4]
  })
  return p
}

/** Outward unit normals of a counter-clockwise closed polyline. */
export const normals = (p: Pt[]): Pt[] => p.map((_, i) => {
  const a = p[(i + p.length - 1) % p.length], b = p[(i + 1) % p.length], l = dist(a, b) || 1
  return [(b[1] - a[1]) / l, (a[0] - b[0]) / l]
})

/** Cut off the smaller loop wherever a closed polyline crosses itself (thin spikes do this when resampled). */
export function untangle(p: Pt[]): Pt[] {
  for (let guard = 0; guard < 200; guard++) {
    const n = p.length
    let hit: [number, number, Pt] | undefined
    for (let i = 0; i < n && !hit; i++) for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue
      const a = p[i], b = p[i + 1], c = p[j], d = p[(j + 1) % n]
      const rx = b[0] - a[0], ry = b[1] - a[1], sx = d[0] - c[0], sy = d[1] - c[1], den = rx * sy - ry * sx
      if (Math.abs(den) < 1e-14) continue
      const t = ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / den, u = ((c[0] - a[0]) * ry - (c[1] - a[1]) * rx) / den
      if (t >= 0 && t <= 1 && u >= 0 && u <= 1) { hit = [i, j, [a[0] + rx * t, a[1] + ry * t]]; break }
    }
    if (!hit) return p
    const [i, j, x] = hit, inner = [x, ...p.slice(i + 1, j + 1)], outer = [...p.slice(0, i + 1), x, ...p.slice(j + 1)]
    p = Math.abs(area(inner)) > Math.abs(area(outer)) ? inner : outer
  }
  return p
}
/** The same line with a point every centimetre at least: a straight edge is two points, and what was cut out of its middle lies between them. */
export const dense = (l: Pt[], step = 0.01): Pt[] => l.flatMap((q, i): Pt[] => { if (!i) return [q]; const p = l[i - 1], n = Math.ceil(dist(p, q) / step); return Array.from({ length: Math.max(1, n) }, (_, k): Pt => { const t = (k + 1) / Math.max(1, n); return t === 1 ? q : [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t] }) })
