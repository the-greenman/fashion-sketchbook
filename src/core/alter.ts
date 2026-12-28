import type { V3 } from './figure.ts'
import { dist, even, length, type Pt } from './geom.ts'
import type { Panel, Run } from './sew.ts'

/**
 * Pieces changed by hand. An edge is moved on the flat piece, between drafting and sewing. The stitches keep their names, so what was sewn
 * together stays sewn together, and an edge that has become longer than its partner is eased onto it.
 */
/** One edge of one piece, moved. `pins` say how far, in metres on the flat piece (x to the right, y up), at shares of the way along the edge; between two pins the change runs smoothly from one to the other, and before the first and after the last it stays as it is there. */
export interface Move { piece: string; edge: string; pins: { at: number; by: Pt }[] }
/** An edge of a piece: the runs it is made of, in the order they are walked. A dart may lie between two of them. `turned` if its stitches count down on the way. */
export interface PieceEdge { name: string; runs: number[]; turned: boolean }
/** Two edges that are sewn together, and how long each is where they are. */
export interface Join { a: { piece: string; edge: string }; b: { piece: string; edge: string }; long: [number, number] }
/** A change that leaves no piece that can be cut. */
export class CannotMove extends Error {}

const stem = (id: string) => id.replace(/\.?\d+$/, ''), num = (id: string) => Number(id.match(/\d+$/)![0]), ease = (t: number) => { const u = Math.max(0, Math.min(1, t)); return u * u * (3 - 2 * u) }

/** The edges of a piece by name. An edge sewn to another of the same piece (a dart, the seam under an arm) is there twice: `un1` and `un1#2`. An edge sewn to nothing is `free`, `free#2`. */
export function edgesOf(p: Panel): PieceEdge[] {
  const out: (PieceEdge & { stem: string; ids: Set<string> })[] = [], count = new Map<string, number>()
  p.runs.forEach((r, i) => {
    const s = r.ids ? stem(r.ids[0]) : 'free', ids = r.ids ?? [], same = r.ids && out.find((e) => e.stem === s && ids.filter((x) => e.ids.has(x)).length < 2) // two runs of one edge share at most the stitch where they meet
    if (same) { same.runs.push(i); ids.forEach((x) => same.ids.add(x)); return }
    const n = (count.get(s) ?? 0) + 1; count.set(s, n); out.push({ name: n > 1 ? `${s}#${n}` : s, stem: s, ids: new Set(ids), runs: [i], turned: ids.length > 1 && num(ids[1]) < num(ids[0]) })
  })
  return out.map(({ name, runs, turned }) => ({ name, runs, turned }))
}

/** Which edges are sewn together, and how long each is. Known from the flat pieces alone, before anything is sewn. */
export function joins(panels: Panel[]): Join[] {
  const seen = new Map<string, { piece: string; edge: string; long: number }[]>()
  for (const p of panels) for (const e of edgesOf(p)) for (const i of e.runs) { const { pts, ids } = p.runs[i]; if (ids) for (let k = 1; k < ids.length; k++) { const key = [ids[k - 1], ids[k]].sort().join('|'); seen.set(key, [...(seen.get(key) ?? []), { piece: p.key, edge: e.name, long: dist(pts[k - 1], pts[k]) }]) } }
  const of = new Map<string, Join>()
  for (const [a, b] of [...seen.values()].filter((l) => l.length === 2)) { const k = [a.piece, a.edge, b.piece, b.edge].join('|'), j = of.get(k) ?? { a: { piece: a.piece, edge: a.edge }, b: { piece: b.piece, edge: b.edge }, long: [0, 0] }; j.long[0] += a.long; j.long[1] += b.long; of.set(k, j) }
  return [...of.values()]
}

/** How far an edge is moved, `t` of the way along it. */
function shift(pins: Move['pins'], t: number): Pt {
  const l = pins.toSorted((a, b) => a.at - b.at), i = l.findLastIndex((p) => p.at <= t), a = l[Math.max(0, i)], b = l[Math.min(l.length - 1, i + 1)], u = b.at > a.at ? ease((t - a.at) / (b.at - a.at)) : 0
  return [a.by[0] + (b.by[0] - a.by[0]) * u, a.by[1] + (b.by[1] - a.by[1]) * u]
}

/** The pieces with these edges moved. Pieces that are not touched are the same objects as before. */
export function alter(panels: Panel[], moves: Move[]): Panel[] {
  for (const m of moves) if (!panels.some((p) => p.key === m.piece)) throw new CannotMove(`There is no piece ${m.piece}.`)
  return panels.map((p) => {
    const mine = moves.filter((m) => m.piece === p.key); if (!mine.length) return p
    const by: Pt[][] = p.runs.map((r) => r.pts.map((): Pt => [0, 0])), held = new Set<number>()
    for (const m of mine) {
      const e = edgesOf(p).find((x) => x.name === m.edge); if (!e) throw new CannotMove(`${p.name} has no edge ${m.edge}.`); if (!m.pins.length) continue
      const L = e.runs.reduce((s, i) => s + length(p.runs[i].pts), 0); let far = 0
      for (const i of e.runs) { held.add(i); p.runs[i].pts.forEach((q, k, l) => { if (k) far += dist(l[k - 1], q); const d = shift(m.pins, e.turned ? 1 - far / L : far / L); by[i][k] = [by[i][k][0] + d[0], by[i][k][1] + d[1]] }) }
    }
    // the edges beside it come along at their corner, less and less towards their other end. A corner of two moved edges goes with both.
    const n = p.runs.length, corner = p.runs.map((r, i): Pt => { const j = (i + 1) % n, a = held.has(i) ? by[i].at(-1)! : undefined, b = held.has(j) ? by[j][0] : undefined; return a && b ? [a[0] + b[0], a[1] + b[1]] : (a ?? b ?? [0, 0]) }) // where run i ends and the next begins
    p.runs.forEach((r, i) => { const from = corner[(i + n - 1) % n], to = corner[i], L = length(r.pts) || 1, own = by[i].slice(), a0 = own[0], b0 = own.at(-1)!; let far = 0; const A: Pt = [from[0] - a0[0], from[1] - a0[1]], B: Pt = [to[0] - b0[0], to[1] - b0[1]]
      by[i] = r.pts.map((q, k, l) => { if (k) far += dist(l[k - 1], q); const t = far / L; return [own[k][0] + A[0] * (1 - t) + B[0] * t, own[k][1] + A[1] * (1 - t) + B[1] * t] }) })
    // the stitches are spread evenly along the new line, so that what it is longer or shorter than its partner is eased in along the whole seam and not in one place
    const runs = p.runs.map((r, i): Run => { if (!by[i].some(([x, y]) => x || y)) return r; const line = r.pts.map((q, k): Pt => [q[0] + by[i][k][0], q[1] + by[i][k][1]]), pts = even(line, line.length - 1); by[i] = pts.map((q, k): Pt => [q[0] - r.pts[k][0], q[1] - r.pts[k][1]]); return { ...r, pts } })
    // a point of the changed piece goes on the body where the same point of the old one went: cloth that was added starts pushed together, and spreads when it hangs
    const rim = runs.flatMap((r, i) => r.pts.map((at, k) => ({ at, by: by[i][k] }))), place = (q: Pt): V3 => { let x = 0, y = 0, s = 0; for (const r of rim) { const w = 1 / (dist(r.at, q) ** 4 + 1e-14); x += r.by[0] * w; y += r.by[1] * w; s += w } return p.place([q[0] - x / s, q[1] - y / s]) }
    return { ...p, runs, place }
  })
}
