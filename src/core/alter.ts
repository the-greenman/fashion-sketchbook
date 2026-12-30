import type { V3 } from './figure.ts'
import { dense, dist, even, length, type Pt } from './geom.ts'
import type { EdgeOf } from './garment.ts'
import { nearest, shift, type Move } from './moved.ts'
import type { Panel, Run } from './sew.ts'

/**
 * Pieces changed by hand. An edge is moved on the flat piece, between drafting and sewing. The stitches keep their names, so what was sewn
 * together stays sewn together, and an edge that has become longer than its partner is eased onto it.
 */
/** What an edge is, by the stem of its stitches. In saved work, so a name is never changed: another engine calls its edges the same. */
const CALLED: Record<string, string> = { side: 'side', af: 'armhole', ab: 'armhole', sh: 'shoulder', db: 'bust-dart', dw: 'waist-dart', dv: 'waist-dart', un: 'underarm', o: 'outseam', i: 'inseam', cf: 'middle', cb: 'middle', waist: 'waist' }
/** An edge of a piece: the runs it is made of, in the order they are walked. A dart may lie between two of them. `turned` if its stitches count down on the way. */
export interface PieceEdge { name: string; runs: number[]; turned: boolean; /** it is not moved here: a hem and a neck are cut across the sewn garment by its drawing, and darts lie in between a waist */ fixed?: true }
/** A change that leaves no piece that can be cut. */
export class CannotMove extends Error {}

const stem = (id: string) => id.replace(/\.?\d+$/, ''), num = (id: string) => Number(id.match(/\d+$/)![0])

/** The edges of a piece by the stem of their stitches. An edge sewn to another of the same piece (a dart, the seam under an arm) is there twice: `un1` and `un1#2`. An edge sewn to nothing is `free`, `free#2`. */
function edgesOf(p: Panel): PieceEdge[] {
  const out: (PieceEdge & { stem: string; ids: Set<string> })[] = [], count = new Map<string, number>()
  p.runs.forEach((r, i) => {
    const s = r.ids ? stem(r.ids[0]) : 'free', ids = r.ids ?? [], same = r.ids && out.find((e) => e.stem === s && ids.filter((x) => e.ids.has(x)).length < 2) // two runs of one edge share at most the stitch where they meet
    if (same) { same.runs.push(i); ids.forEach((x) => same.ids.add(x)); return }
    const n = (count.get(s) ?? 0) + 1; count.set(s, n); out.push({ name: n > 1 ? `${s}#${n}` : s, stem: s, ids: new Set(ids), runs: [i], turned: ids.length > 1 && num(ids[1]) < num(ids[0]) })
  })
  return out.map(({ name, runs, turned }) => ({ name, runs, turned }))
}

/**
 * Every edge of every piece under the name it has in saved work: what it is, and `.r` or `.l` for the side of the body where the piece itself does not say it.
 * What is `side.r` here is `side.l` on the other side, for every edge, so one half is mirrored by changing the letter. A seam of a skirt is called by the piece beyond it: `seam.side-front.r`.
 */
export function edgesIn(panels: Panel[]): Map<Panel, PieceEdge[]> {
  const raw = new Map(panels.map((p) => [p, edgesOf(p)])), base = (e: PieceEdge) => e.name.replace(/#\d+$/, ''), kind = (e: PieceEdge) => base(e).replace(/-?1$/, '')
  return new Map(panels.map((p) => {
    const all = raw.get(p)!, own = /\.[lr]$/.test(p.key), mid = (e: PieceEdge): Pt => { const l = e.runs.flatMap((i) => p.runs[i].pts); return [l.reduce((s, q) => s + q[0], 0) / l.length, l.reduce((s, q) => s + q[1], 0) / l.length] }, front = all.find((e) => kind(e) === 'af'), half = (e: PieceEdge) => (p.place(mid(e))[0] > 0 ? '.r' : '.l')
    const named = all.map((e): PieceEdge => {
      const b = base(e), k = kind(e), c = mid(e), twin = all.find((x) => x !== e && base(x) === b), at = own ? '' : /-1$/.test(b) ? '.l' : '.r', near = (x: PieceEdge) => dist(mid(x), mid(front!))
      if (b === 'free') { if (!p.arm) return { ...e, fixed: true }; const [i] = e.runs, l = p.runs[i].pts, f = front && mid(front); return { ...e, name: 'cuff', turned: !!f && dist(l[0], f) > dist(l.at(-1)!, f) } }
      if (/^g\d+$/.test(b)) { const next = panels.find((q) => q !== p && raw.get(q)!.some((x) => base(x) === b)); return { ...e, name: `seam${next ? next.key.replace(/^[^.]*/, '') : half(e)}` } }
      if (!CALLED[k]) return e
      const part = !twin ? (p.arm && CALLED[k] === 'armhole' ? (k === 'af' ? '-front' : '-back') : '') : k === 'db' ? (c[1] < mid(twin)[1] ? '-lower' : '-upper') : k === 'un' && front ? (near(e) < near(twin) ? '-front' : '-back') : Math.abs(c[0]) < Math.abs(mid(twin)[0]) ? '-in' : '-out'
      return { ...e, name: k === 'waist' ? e.name : CALLED[k] + part + at, ...(k === 'waist' && { fixed: true as const }) }
    })
    return [p, named.map((e) => (named.some((x) => x !== e && x.name === e.name) ? { ...e, name: e.name + half(e) } : e))] // two pieces that meet on both sides
  }))
}

/** The pieces with these edges moved. Pieces that are not touched are the same objects as before. */
export function alter(panels: Panel[], moves: Move[]): Panel[] {
  if (!moves.length) return panels; const edges = edgesIn(panels)
  for (const m of moves) if (!panels.some((p) => p.key === m.piece)) throw new CannotMove(`There is no piece ${m.piece}.`)
  return panels.map((p) => {
    const mine = moves.filter((m) => m.piece === p.key); if (!mine.length) return p
    const by: Pt[][] = p.runs.map((r) => r.pts.map((): Pt => [0, 0])), held = new Map<number, Move>()
    for (const m of mine) {
      const e = edges.get(p)!.find((x) => x.name === m.edge && !x.fixed); if (!e) throw new CannotMove(`${p.name} has no edge ${m.edge} that can be moved.`); if (!m.pins.length) continue
      const L = e.runs.reduce((s, i) => s + length(p.runs[i].pts), 0); let far = 0
      for (const i of e.runs) { held.set(i, m); p.runs[i].pts.forEach((q, k, l) => { if (k) far += dist(l[k - 1], q); const d = shift(m.pins, e.turned ? 1 - far / L : far / L); by[i][k] = [by[i][k][0] + d[0], by[i][k][1] + d[1]] }) }
    }
    // the edges beside it come along at their corner, less and less towards their other end. A corner of two moved edges goes with both; where two stretches of one edge meet, it has moved once.
    const n = p.runs.length, corner = p.runs.map((r, i): Pt => { const j = (i + 1) % n, a = held.has(i) ? by[i].at(-1)! : undefined, b = held.has(j) ? by[j][0] : undefined; return a && b && held.get(i) !== held.get(j) ? [a[0] + b[0], a[1] + b[1]] : (a ?? b ?? [0, 0]) }) // where run i ends and the next begins
    p.runs.forEach((r, i) => { const from = corner[(i + n - 1) % n], to = corner[i], L = length(r.pts) || 1, own = by[i].slice(), a0 = own[0], b0 = own.at(-1)!; let far = 0; const A: Pt = [from[0] - a0[0], from[1] - a0[1]], B: Pt = [to[0] - b0[0], to[1] - b0[1]]
      by[i] = r.pts.map((q, k, l) => { if (k) far += dist(l[k - 1], q); const t = far / L; return [own[k][0] + A[0] * (1 - t) + B[0] * t, own[k][1] + A[1] * (1 - t) + B[1] * t] }) })
    // the stitches are spread evenly along the new line, so that what it is longer or shorter than its partner is eased in along the whole seam and not in one place
    const runs = p.runs.map((r, i): Run => { if (!by[i].some(([x, y]) => x || y)) return r; const line = r.pts.map((q, k): Pt => [q[0] + by[i][k][0], q[1] + by[i][k][1]]), pts = even(line, line.length - 1); by[i] = pts.map((q, k): Pt => [q[0] - r.pts[k][0], q[1] - r.pts[k][1]]); return { ...r, pts } })
    // a point of the changed piece goes on the body where the same point of the old one went: cloth that was added starts pushed together, and spreads when it hangs
    const rim = runs.flatMap((r, i) => r.pts.map((at, k) => ({ at, by: by[i][k] }))), place = (q: Pt): V3 => { let x = 0, y = 0, s = 0; for (const r of rim) { const w = 1 / (dist(r.at, q) ** 4 + 1e-14); x += r.by[0] * w; y += r.by[1] * w; s += w } return p.place([q[0] - x / s, q[1] - y / s]) }
    if (crosses(runs) && !crosses(p.runs)) throw new CannotMove(`${p.name} would run across itself.`)
    return { ...p, runs, place }
  })
}
/** Whether the outline of a piece runs across itself. */
function crosses(runs: Run[]) {
  const l = runs.flatMap((r) => r.pts.slice(1)), n = l.length, X = (a: Pt, b: Pt, c: Pt) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) { if (!i && j === n - 1) continue; const a = l[i], b = l[i + 1], c = l[j], d = l[(j + 1) % n]; if (X(a, b, c) * X(a, b, d) < -1e-12 && X(c, d, a) * X(c, d, b) < -1e-12) return true }
  return false
}
/**
 * Sew the pieces with their moved edges. A move that cannot be made (its piece is gone since, or nothing can be sewn with it) is left out,
 * and why is kept under `piece/edge`: a pattern that was changed by hand can always be opened, whatever becomes of its drawing.
 */
export function sewnWith<T>(drafted: Panel[], moves: Move[], make: (p: Panel[]) => T): { made: T; panels: Panel[]; unmoved?: Record<string, string> } {
  try { const panels = alter(drafted, moves); return { made: make(panels), panels } } catch (e) { if (!moves.length) throw e }
  let panels = drafted, made = make(drafted), good: Move[] = []; const unmoved: Record<string, string> = {}
  for (const m of moves) try { const next = [...good, m], p = alter(drafted, next); made = make(p); panels = p; good = next } catch (e) { unmoved[`${m.piece}/${m.edge}`] = e instanceof CannotMove ? e.message : 'No pattern can be sewn with that edge there.' }
  return { made, panels, unmoved }
}
/** The edges that can be moved and are still there once the garment is cut to its drawing, each with what it is sewn to and how much of it is left. A piece cut in two by a seam of one's own still has its edges: they lie on its parts. */
export function edgesLeft(drafted: Panel[], panels: Panel[], cut: { key: string; lines: Pt[][] }[], /** also the waist, which is sewn but not moved */ whole = false): EdgeOf[] {
  const out: (EdgeOf & { ids: Set<string> })[] = [], first = edgesIn(drafted)
  for (const [p, l] of edgesIn(panels)) {
    const lines = cut.filter((c) => c.key === p.key || c.key.startsWith(p.key + '/')).flatMap((c) => c.lines.map((o) => [...o, o[0]])), before = drafted.find((q) => q.key === p.key)!
    const walk = (of: Panel, e: PieceEdge) => { const r = e.runs.map((i) => of.runs[i].pts); return e.turned ? r.toReversed().map((x) => x.toReversed()) : r }
    for (const e of l) { if (e.fixed && !(whole && /^waist(#|$)/.test(e.name))) continue; const line = walk(p, e), all = line.reduce((s, r) => s + length(r), 0), ids = new Set(e.runs.flatMap((i) => p.runs[i].ids ?? [])); let long = 0, far = 0, kept: [number, number] | undefined
      for (const r of line.map((r) => dense(r))) r.forEach((q, k) => { if (!k) return; const d = dist(q, r[k - 1]), a = far / all; far += d; if (lines.length && nearest(lines, [(q[0] + r[k - 1][0]) / 2, (q[1] + r[k - 1][1]) / 2]).d < 0.003) { long += d; kept = [kept?.[0] ?? a, Math.min(1, far / all)] } })
      if (long < 0.02 || !kept) continue; const from = line[0][0], to = line.at(-1)!.at(-1)!, d = dist(from, to) || 1, s = (e.turned ? -1 : 1) / d /* a piece is walked with its cloth on the left */
      out.push({ piece: p.key, edge: e.name, long, from, to, line, drafted: walk(before, first.get(before)!.find((x) => x.name === e.name)!), kept, out: [(to[1] - from[1]) * s, (from[0] - to[0]) * s], ids }) }
  }
  return out.map(({ ids, ...e }) => { const to = out.filter((x) => (x.piece !== e.piece || x.edge !== e.edge) && [...x.ids].filter((i) => ids.has(i)).length > 1 && !(/^waist(#|$)/.test(e.edge) && x.piece.split('.')[0] === e.piece.split('.')[0]) /* round a waist a front meets its back at the corners, and is sewn to the skirt */).map((o) => ({ piece: o.piece, edge: o.edge, long: o.long })); return { ...e, ...(to.length && { sewnTo: to[0] }), ...(to.length > 1 && { sewnToAll: to }) } })
}
