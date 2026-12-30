import type { Where } from './band.ts'
import type { Figure, V3 } from './figure.ts'
import type { SewnOn } from './library.ts'
import type { Sewn } from './sew.ts'

/**
 * A collar that lies down: from the neck it goes over the shoulders and the chest, on top of the cloth that is there. Where its cloth comes out is found by walking over the body from the edge, square to it,
 * and staying above the garment. So its far edge is as long as those shoulders ask, and flat the collar is a piece of a ring, open at the middle of the front.
 */
const ROWS = 3, STEP = 0.01, OVER = 0.008 // metres: how far above the cloth under it
/** How low a neck may be, from its highest place to its lowest, for a collar that lies down; and how high its top is at least, or it is no neck but the edge of something without shoulders. */
const LOW = 0.24, HIGH = 1.6, DEEPEST = 1.32

type Tri = [V3, V3, V3]
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }, go = (a: V3, d: V3, by: number): V3 => [a[0] + d[0] * by, a[1] + d[1] * by, a[2] + d[2] * by]

/** The nearest place on a triangle. */
function on([a, b, c]: Tri, p: V3): V3 {
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap); if (d1 <= 0 && d2 <= 0) return a
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp); if (d3 >= 0 && d4 <= d3) return b
  const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) return go(a, ab, d1 / (d1 - d3))
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp); if (d6 >= 0 && d5 <= d6) return c
  const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) return go(a, ac, d2 / (d2 - d6))
  const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return go(b, sub(c, b), (d4 - d3) / (d4 - d3 + (d5 - d6)))
  const s = 1 / (va + vb + vc); return go(go(a, ab, vb * s), ac, vc * s)
}
/** How far along `d` from `p` a triangle is met. */
function meets([a, b, c]: Tri, p: V3, d: V3): number | undefined { const e = sub(b, a), f = sub(c, a), h = cross(d, f), k = dot(e, h); if (Math.abs(k) < 1e-12) return; const s = sub(p, a), u = dot(s, h) / k, q = cross(s, e), v = dot(d, q) / k; return u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6 ? undefined : dot(f, q) / k }

/** The skin of the shoulders and the chest, with which way is out at each place of it. */
function shoulders(fig: Figure): { tri: Tri; n: Tri }[] {
  const P = fig.positions, at = (v: number): V3 => [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]], sum = new Map<string, V3>(), key = (p: V3) => p.map((x) => Math.round(x * 1e5)).join(), l: Tri[] = []
  for (let t = 0; t < fig.index.length; t += 3) { const q = [0, 1, 2].map((k) => at(fig.index[t + k])) as Tri; if (!q.every((p) => p[1] > 1.1 && p[1] < 1.78 && Math.abs(p[0]) < 0.3)) continue; const n = cross(sub(q[1], q[0]), sub(q[2], q[0])); if (Math.hypot(...n) < 1e-12) continue; l.push(q); for (const p of q) { const k = key(p); sum.set(k, go(sum.get(k) ?? [0, 0, 0], n, 1)) } }
  return l.map((tri) => ({ tri, n: tri.map((p) => unit(sum.get(key(p))!)) as Tri }))
}
const kept = new WeakMap<Float32Array, ReturnType<typeof shoulders>>()

export function overShoulders(piece: SewnOn, fig: Figure, s: Sewn, off: number): Where {
  let skin = kept.get(fig.positions); if (!skin) kept.set(fig.positions, (skin = shoulders(fig)))
  const at = (v: number) => s.pos.slice(v * 3, v * 3 + 3) as V3, cloth: Tri[] = []; for (let t = 0; t < s.tri.length; t += 3) if (!s.panels[s.panel[t / 3]].arm || s.pos[s.tri[t] * 3 + 1] > 1.5) cloth.push([at(s.tri[t]), at(s.tri[t + 1]), at(s.tri[t + 2])])
  const near = (p: V3) => { let best = Infinity, q = p, n: V3 = [0, 0, 1]; for (const { tri, n: N } of skin) { const a = tri[0]; if (Math.abs(a[0] - p[0]) > 0.12 || Math.abs(a[1] - p[1]) > 0.12 || Math.abs(a[2] - p[2]) > 0.12) continue; const c = on(tri, p), d = sub(p, c), l = dot(d, d); if (l < best) { best = l; q = c; const w = tri.map((v) => 1 / (Math.hypot(...sub(v, c)) + 1e-4)); n = unit(go(go(go([0, 0, 0], N[0], w[0]), N[1], w[1]), N[2], w[2])) } } return { q, n } }
  return {
    meets: 'front', apart: 0.45, rows: ROWS,
    on: (p, [x, y], [dx, dy]) => !p.arm && y > DEEPEST && !(Math.abs(x) < 0.02 && Math.abs(dy) > Math.abs(dx) * 3),
    which: (lines) => {
      const k = lines.findIndex((l) => { const ys = l.map((p) => p[1]); return l.some((p) => p[0] > 0.03) && l.some((p) => p[0] < -0.03) && l.some((p) => p[2] < 0) && l.some((p) => p[2] > 0.02) && Math.max(...ys) > HIGH }); if (k < 0) return 'There is no neck here for a collar to go round.'
      const ys = lines[k].map((p) => p[1]); return Math.max(...ys) - Math.min(...ys) > LOW ? 'This neck is too low for a collar. One that is less deep takes one.' : k
    },
    out: (p, t = 1, way = [1, 0, 0], lean = 0) => {
      const far = piece.deep * t, first = near(p), side = unit(way), away = unit(cross(first.n, side)); let q = p, d: V3 = p[0] * away[0] * 4 - away[1] < 0 ? go([0, 0, 0], away, -1) : away // away from the neck is down, or out over the shoulder
      d = unit(go(go([0, 0, 0], d, piece.deep), side, lean)); let n = first.n; const n0 = Math.max(1, Math.ceil((far * Math.hypot(1, lean / piece.deep)) / STEP)), step = (far * Math.hypot(1, lean / piece.deep)) / n0
      for (let k = 0; k < n0; k++) { const w = near(go(q, d, step)); n = w.n; q = w.q; d = unit(go(d, n, -dot(d, n))) }
      let up = 0.008 + off; for (const c of cloth) { const h = Math.abs(c[0][0] - q[0]) < 0.1 && Math.abs(c[0][1] - q[1]) < 0.1 ? meets(c, q, n) : undefined; if (h !== undefined && h > -0.01 && h < 0.06) up = Math.max(up, h) } return go(q, n, up + OVER)
    },
  }
}
