import type { EdgeOf } from './garment.ts'
import { dist, length, type Pt } from './geom.ts'
import type { V3 } from './figure.ts'
import type { SewnOn } from './library.ts'
import type { Panel, Sewn } from './sew.ts'

/**
 * A straight piece of cloth sewn to a free edge of a garment that is already sewn and cut: a waistband. It is cut as long as that edge is on the flat pieces,
 * whatever they are and however they were changed, so it always fits. Where the garment goes from its front to its back the band has a seam too.
 */
interface Bit { a: number; b: number; fa: Pt; fb: Pt; panel: number }
/** The garment with the piece on it, and the edges by which it is sewn. `edges` are for those who are handed the pattern: nobody moves them. */
export interface Banded { sewn: Sewn; edges: EdgeOf[] }

/** The free edge that goes all the way round above this height; nothing if it is open somewhere, or not there. */
function ring(s: Sewn, above: number): Bit[] | undefined {
  const N = s.pos.length / 3, once = new Map<number, number>(), from = new Map<number, Bit>()
  s.tri.forEach((a, t) => { const b = s.tri[t % 3 === 2 ? t - 2 : t + 1], k = Math.min(a, b) * N + Math.max(a, b); if (once.has(k)) once.set(k, -1); else once.set(k, t) })
  for (const t of once.values()) if (t >= 0) { const u = t % 3 === 2 ? t - 2 : t + 1, a = s.tri[t], b = s.tri[u]; if ((s.pos[a * 3 + 1] + s.pos[b * 3 + 1]) / 2 > above) from.set(a, { a, b, fa: s.flat[t], fb: s.flat[u], panel: s.panel[(t / 3) | 0] }) }
  const first = from.values().next().value, out: Bit[] = []; if (!first) return
  for (let b: Bit | undefined = first; b; b = from.get(b.b)) { out.push(b); from.delete(b.a); if (b.b === first.a) return from.size ? undefined : out }
}

export function banded(s: Sewn, piece: SewnOn, above: number): Banded {
  let line = ring(s, above); if (!line) return { sewn: s, edges: [] }
  const sideOf = (b: Bit) => s.panels[b.panel].side, start = line.findIndex((b, i) => sideOf(b) !== sideOf(line!.at(i - 1)!)); if (start < 0) return { sewn: s, edges: [] }
  line = [...line.slice(start), ...line.slice(0, start)]
  const out: Sewn = { pos: [...s.pos], tri: [...s.tri], flat: [...s.flat], panel: [...s.panel], panels: [...s.panels], seams: [...s.seams] }, edges: EdgeOf[] = [], at = (v: number) => s.pos.slice(v * 3, v * 3 + 3) as V3
  const over = new Map<number, number>(), above_ = (v: number) => { let k = over.get(v); if (k === undefined) { k = out.pos.length / 3; const [x, y, z] = at(v); out.pos.push(x, y + piece.deep, z); over.set(v, k) } return k }
  for (let i = 0; i < line.length; ) {
    let j = i + 1; while (j < line.length && sideOf(line[j]) === sideOf(line[i])) j++
    const part = line.slice(i, j), side = sideOf(line[i]), far = [0]; for (const b of part) far.push(far.at(-1)! + dist(b.fa, b.fb)); i = j
    // laid out as the pieces beside it are: up is up, and what is at the wearer's left on the body is on the same side of both
    const all = far.at(-1)!, turn = s.pos[part.at(-1)!.b * 3] > s.pos[part[0].a * 3] ? 1 : -1, x = (k: number) => (far[k] - all / 2) * turn, low = (k: number): Pt => [x(k), 0], high = (k: number): Pt => [x(k), piece.deep], verts = [...part.map((b) => b.a), part.at(-1)!.b], n = part.length
    part.forEach((b, k) => { const ta = above_(b.a), tb = above_(b.b); out.tri.push(b.b, b.a, ta, b.b, ta, tb); out.flat.push(low(k + 1), low(k), high(k), low(k + 1), high(k), high(k + 1)); out.panel.push(out.panels.length, out.panels.length); out.seams.push([b.a, b.b]) })
    out.seams.push([part[0].a, above_(part[0].a)])
    const key = `${piece.key}.${side}`, ks = Array.from({ length: n + 1 }, (_, k) => k), row = turn > 0 ? ks : ks.toReversed()
    const place = ([px, py]: Pt): V3 => { const d = px * turn + all / 2; let k = 0; while (k < n - 1 && far[k + 1] < d) k++; const f = Math.max(0, Math.min(1, (d - far[k]) / (far[k + 1] - far[k] || 1))), A = at(verts[k]), B = at(verts[k + 1]); return [A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f + py, A[2] + (B[2] - A[2]) * f] }
    const panel: Panel = { key, name: `${piece.name} ${side}`, side, ...(side === 'back' && { turned: true as const }), runs: [{ pts: row.map(low) }, { pts: [low(row.at(-1)!), high(row.at(-1)!)] }, { pts: row.toReversed().map(high) }, { pts: [high(row[0]), low(row[0])] }], place }; out.panels.push(panel)
    // --- by what it is sewn on: one edge for every piece under it, and its two ends
    const edge = (of: string, name: string, l: Pt[], away: Pt, to: { piece: string; edge: string; long: number }): EdgeOf => ({ piece: of, edge: name, long: length(l), from: l[0], to: l.at(-1)!, line: [l], drafted: [l], kept: [0, 1], out: away, sewnTo: to }), whole = (b: Bit) => s.panels[b.panel].key.split('/')[0]
    for (let a = 0; a < n; ) { let z = a + 1; while (z < n && whole(part[z]) === whole(part[a])) z++; const under = whole(part[a]), name = `${piece.edge}${under.replace(/^[^.]*/, '')}`, mine = ks.slice(a, z + 1).map(low), its = [...part.slice(a, z).map((b) => b.fa), part[z - 1].fb], long = far[z] - far[a]
      edges.push(edge(key, name, mine, [0, -1], { piece: under, edge: piece.edge, long }), edge(under, piece.edge, its, [0, 1], { piece: key, edge: name, long })); a = z }
    for (const k of [0, n]) { const s = x(k) > 0 ? 1 : -1, name = `side.${s > 0 ? 'r' : 'l'}`; edges.push(edge(key, name, [low(k), high(k)], [s, 0], { piece: `${piece.key}.${side === 'front' ? 'back' : 'front'}`, edge: name, long: piece.deep })) }
  }
  return { sewn: out, edges }
}
/** The edges of a pattern with those of the piece that was sewn on: an edge it is sewn to is no longer free. */
export const withBand = (edges: EdgeOf[], more: EdgeOf[]) => [...edges.filter((e) => !more.some((m) => m.piece === e.piece && m.edge === e.edge)), ...more]
