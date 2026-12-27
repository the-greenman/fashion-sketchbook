import { dist, resample, type Pt } from './geom.ts'

/** The edge of a garment or of a pattern piece: a closed thread, held by pins at some of its points. */
export interface Edge { line: Pt[]; /** places in `line`, in order */ pins: number[] }
const STEP = 0.008

/** Put pins in a closed line, at the points nearest to where they are wanted. */
export function pinned(outline: Pt[], at: Pt[]): Edge { const line = resample(outline, STEP); return { line, pins: at.map((p) => nearest(line, p)).sort((a, b) => a - b) } }

/** Move a pin. The thread comes along on both sides, as far as the next pins, and keeps its shape as well as it can. */
export function pull(e: Edge, pin: number, to: Pt): Edge {
  const n = e.line.length, k = e.pins.length, at = e.pins[pin], from = e.pins[(pin + k - 1) % k], next = e.pins[(pin + 1) % k], before = (at - from + n) % n || n, after = (next - at + n) % n || n, dx = to[0] - e.line[at][0], dy = to[1] - e.line[at][1]
  const line = e.line.map(([x, y], i): Pt => { const d = (i - at + n) % n, t = d < after ? 1 - d / after : n - d < before ? 1 - (n - d) / before : 0, s = t * t * (3 - 2 * t); return [x + dx * s, y + dy * s] })
  return { ...e, line }
}

/**
 * Draw a stretch again. It may start and end anywhere along the edge: only what lies between is replaced, and the rest stays exactly as it was.
 * Nothing comes back if the line does not start and end within `reach` of the edge.
 */
export function redraw(e: Edge, drawn: Pt[], reach = 0.06, snap = 0.05): Edge | undefined {
  let s = calm(even(drawn), 8); const n = e.line.length; if (s.length < 4) return
  const end = (p: Pt) => { const pin = e.pins.find((i) => dist(e.line[i], p) < snap), i = pin ?? nearest(e.line, p); return { i, pin: pin !== undefined, near: dist(e.line[i], p) <= reach } }
  let a = end(s[0]), b = end(s.at(-1)!); if (!a.near || !b.near || a.i === b.i) return
  const arc = (i: number, j: number) => Array.from({ length: ((j - i + n) % n) + 1 }, (_, k) => (i + k) % n), away = (l: number[]) => l.reduce((t, i) => t + Math.min(...s.map((q) => dist(q, e.line[i]))), 0) / l.length
  if (away(arc(a.i, b.i)) > away(arc(b.i, a.i))) { [a, b] = [b, a]; s = s.toReversed() } // the stretch it runs along, whichever way it was drawn
  const p = e.line[a.i], q = e.line[b.i], da: Pt = [p[0] - s[0][0], p[1] - s[0][1]], db: Pt = [q[0] - s.at(-1)![0], q[1] - s.at(-1)![1]], fade = Math.min(10, s.length / 2)
  s = s.map(([x, y], i): Pt => { const u = Math.max(0, 1 - i / fade), v = Math.max(0, 1 - (s.length - 1 - i) / fade); return [x + da[0] * u + db[0] * v, y + da[1] * u + db[1] * v] }) // only its ends are led to the edge
  const rest = arc(b.i, a.i), inside = arc(a.i, b.i), own = new Map(rest.map((i, k) => [i, k])), line = [...rest.map((i) => e.line[i]), ...s.slice(1, -1)], m = line.length
  // no kink where it joins, unless there is a pin: a pin may hold a corner
  for (const [at, held] of [[rest.length - 1, a.pin], [0, b.pin]] as const) if (!held) for (let r = 0; r < 6; r++) for (let d = -4; d <= 4; d++) { const i = (at + d + m) % m, u = line[(i + m - 1) % m], v = line[(i + 1) % m]; line[i] = [(u[0] + line[i][0] * 2 + v[0]) / 4, (u[1] + line[i][1] * 2 + v[1]) / 4] }
  const pins = e.pins.map((i) => own.get(i) ?? rest.length - 1 + Math.round((inside.indexOf(i) / (inside.length - 1)) * (m - rest.length + 1)))
  return { line, pins: [...new Set(pins.map((i) => i % m))].sort((x, y) => x - y) }
}
const nearest = (l: Pt[], p: Pt) => l.reduce((k, q, i) => (dist(q, p) < dist(l[k], p) ? i : k), 0)
/** An open line in steps of the same length. */
function even(l: Pt[]): Pt[] { const r: Pt[] = [l[0]]; for (const p of l.slice(1)) for (let d = dist(r.at(-1)!, p); d >= STEP; d = dist(r.at(-1)!, p)) { const o = r.at(-1)!; r.push([o[0] + ((p[0] - o[0]) * STEP) / d, o[1] + ((p[1] - o[1]) * STEP) / d]) } return r }
function calm(l: Pt[], times: number): Pt[] { for (let k = 0; k < times; k++) l = l.map((p, i) => (i && i < l.length - 1 ? [(l[i - 1][0] + p[0] * 2 + l[i + 1][0]) / 4, (l[i - 1][1] + p[1] * 2 + l[i + 1][1]) / 4] : p)); return l }
