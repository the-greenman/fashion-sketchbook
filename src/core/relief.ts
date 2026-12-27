import { PAGE, type Figure } from './figure.ts'
import { length, type Pt } from './geom.ts'

/** A line is drawn where the skin turns in by at least this much across it (1 is a square corner), and it must turn in by this much somewhere to be kept. */
const FOLD = 0.2, SURE = 0.4
/** Shorter lines than this are specks, in metres. */
const SHORT = 0.02

/**
 * The lines inside a figure's outline that make it a figure to draw on, seen from the front or from behind, as a pen would draw them:
 * a line where one part lies in front of another (an arm across the trunk, the chin over the neck, one leg before the other),
 * a line along a fold where the skin turns in (under the bust, between the legs, between the fingers),
 * and the edge of any gap the page shows through, which the outline does not go round. No shading, and no face.
 * Page metres as the eye sees them: from behind, the figure's left is on the left. The outline itself is left to `silhouette`.
 */
export function formLines({ positions: p, index, skinIndex, skinWeight, bones }: Figure, back = false, width = 1024): Pt[][] {
  const w = width, h = Math.round((w * PAGE.h) / PAGE.w), k = w / PAGE.w, dir = back ? -1 : 1, count = p.length / 3
  // a smooth skin: every point looks the way its faces do, on average
  const N = new Float32Array(count * 3)
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i] * 3, b = index[i + 1] * 3, c = index[i + 2] * 3, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2]
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; for (const v of [a, b, c]) { N[v] += nx; N[v + 1] += ny; N[v + 2] += nz }
  }
  for (let v = 0; v < N.length; v += 3) { const l = Math.hypot(N[v], N[v + 1], N[v + 2]) || 1; N[v] /= l; N[v + 1] /= l; N[v + 2] /= l }
  const head = (v: number) => { let m = 0; for (let j = 1; j < 4; j++) if (skinWeight[v * 4 + j] > skinWeight[v * 4 + m]) m = j; return bones[skinIndex[v * 4 + m]].part === 'head' }
  // the nearest skin at every spot of the page: how near it is, which way it looks (as the eye sees it, y down the page), and whether it is the head
  const near = new Float32Array(w * h).fill(-Infinity), nx = new Float32Array(w * h), ny = new Float32Array(w * h), nz = new Float32Array(w * h), face = new Uint8Array(w * h)
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i] * 3, b = index[i + 1] * 3, c = index[i + 2] * 3
    const ax = (dir * p[a] - PAGE.x0) * k, ay = (PAGE.y0 + PAGE.h - p[a + 1]) * k, bx = (dir * p[b] - PAGE.x0) * k, by = (PAGE.y0 + PAGE.h - p[b + 1]) * k, cx = (dir * p[c] - PAGE.x0) * k, cy = (PAGE.y0 + PAGE.h - p[c + 1]) * k
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax); if (Math.abs(area) < 1e-9) continue
    const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx))), x1 = Math.min(w - 1, Math.floor(Math.max(ax, bx, cx))), y1 = Math.min(h - 1, Math.floor(Math.max(ay, by, cy))), f = head(a / 3) && head(b / 3) && head(c / 3) ? 1 : 0
    for (let y = Math.max(0, Math.ceil(Math.min(ay, by, cy))); y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const s = ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / area, t = ((cx - bx) * (y - by) - (cy - by) * (x - bx)) / area, u = 1 - s - t; if (s < 0 || t < 0 || u < 0) continue // t, u and s are how much of a, b and c is here
      const d = dir * (t * p[a + 2] + u * p[b + 2] + s * p[c + 2]), n = y * w + x; if (d <= near[n]) continue
      near[n] = d; face[n] = f; nx[n] = dir * (t * N[a] + u * N[b] + s * N[c]); ny[n] = -(t * N[a + 1] + u * N[b + 1] + s * N[c + 1]); nz[n] = dir * (t * N[a + 2] + u * N[b + 2] + s * N[c + 2])
    }
  }
  // How sharply the skin turns in across every spot: the sharpest of four ways. A part lying in front of another turns in too, where its rounded edge meets what is behind it.
  // The face is left bare: eyes and lips are not for a figure to draw clothes on.
  const R = 3, px = 1 / k, fold = new Float32Array(w * h), WAYS = [[1, 0], [0, 1], [1, 1], [1, -1]]
  for (let y = R; y < h - R; y++) for (let x = R; x < w - R; x++) {
    const n = y * w + x; if (near[n] === -Infinity || face[n]) continue
    for (const [ex, ey] of WAYS) {
      const a = n - R * (ey * w + ex), b = n + R * (ey * w + ex); if (near[a] === -Infinity || near[b] === -Infinity) continue
      const lx = 2 * R * ex * px, ly = 2 * R * ey * px, lz = near[b] - near[a], c = -((nx[b] - nx[a]) * lx + (ny[b] - ny[a]) * ly + (nz[b] - nz[a]) * lz) / Math.hypot(lx, ly, lz)
      if (c > fold[n]) fold[n] = c
    }
  }
  // The page showing through the figure, between an arm and the trunk or between the legs, has an edge too, and the outline goes round the outside only.
  const open = new Uint8Array(w * h), todo: number[] = []; for (let x = 0; x < w; x++) todo.push(x, (h - 1) * w + x); for (let y = 0; y < h; y++) todo.push(y * w, y * w + w - 1)
  while (todo.length) { const n = todo.pop()!; if (open[n] || near[n] !== -Infinity) continue; open[n] = 1; const x = n % w; if (x > 0) todo.push(n - 1); if (x < w - 1) todo.push(n + 1); if (n >= w) todo.push(n - w); if (n < w * (h - 1)) todo.push(n + w) }
  for (let n = w; n < w * (h - 1); n++) if (near[n] !== -Infinity && [n - 1, n + 1, n - w, n + w].some((m) => near[m] === -Infinity && !open[m])) fold[n] = 1
  // down to lines one spot wide, then followed end to end as a pen would go
  const on = new Uint8Array(w * h); for (let n = 0; n < on.length; n++) on[n] = fold[n] > FOLD ? 1 : 0
  thin(on, w, h)
  const around = [-w - 1, -w, -w + 1, -1, 1, w - 1, w, w + 1], ties = (n: number) => around.reduce((s, o) => s + on[n + o], 0), lines: Pt[][] = []
  const follow = (from: number) => {
    const l = [from]; on[from] = 0
    for (let n = from; ;) { const o = around.find((o) => on[n + o]); if (o === undefined) { if (l.length > 8 && around.some((o) => n + o === from)) l.push(from); break } n += o; on[n] = 0; l.push(n) } // a ring comes back to where it began
    return l
  }
  const keep = (l: number[]) => {
    if (!l.some((n) => fold[n] > SURE)) return
    let line = l.map((n): Pt => [PAGE.x0 + ((n % w) + 0.5) / k, PAGE.y0 + PAGE.h - (Math.floor(n / w) + 0.5) / k])
    for (let round = 0; round < 6; round++) line = line.map((b, i) => { const a = line[i - 1], c = line[i + 1]; return a && c ? [(a[0] + 2 * b[0] + c[0]) / 4, (a[1] + 2 * b[1] + c[1]) / 4] : b }) // the steps of the grid, taken out; the ends stay
    if (length(line) >= SHORT) lines.push(line)
  }
  for (const ends of [true, false]) for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const n = y * w + x; if (on[n] && (!ends || ties(n) === 1)) keep(follow(n)) }
  return lines
}

/** Wears a patch down to its middle line, one spot wide (Zhang and Suen). */
function thin(m: Uint8Array, w: number, h: number) {
  const ring = [-w, -w + 1, 1, w + 1, w, w - 1, -1, -w - 1]; let live: number[] = []; for (let n = w + 1; n < w * (h - 1) - 1; n++) if (m[n]) live.push(n)
  for (let changed = true; changed;) {
    changed = false
    for (const pass of [0, 1]) {
      const off: number[] = []
      for (const n of live) {
        const q = ring.map((o) => m[n + o]), count = q.reduce((s, v) => s + v, 0); if (count < 2 || count > 6) continue
        let turns = 0; for (let i = 0; i < 8; i++) if (!q[i] && q[(i + 1) % 8]) turns++
        if (turns === 1 && (pass ? !(q[0] && q[2] && q[6]) && !(q[0] && q[4] && q[6]) : !(q[0] && q[2] && q[4]) && !(q[2] && q[4] && q[6]))) off.push(n)
      }
      for (const n of off) m[n] = 0; if (off.length) { changed = true; live = live.filter((n) => m[n]) }
    }
  }
}
