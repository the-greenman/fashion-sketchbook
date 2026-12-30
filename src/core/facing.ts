import type { Finished, NamedEdge } from './finished.ts'
import { area, dist, inside, length, type Pt } from './geom.ts'
import { halfOf, wholeOf } from './half.ts'
import { HUNG, pieceOn, type Kind } from './kind.ts'
import type { Seam } from './match.ts'
import { nearest } from './moved.ts'

/**
 * The facing of a neck: a narrow piece that lies behind it and finishes its edge, since a curve cannot be folded in by itself. It is the part of the front and the back that is nearest to the neck,
 * so it fits whatever neck was drawn, and it is parted where they are. It is worn on the inside, where nobody sees it: it is on paper only, and nobody is asked about it.
 */
const WIDE = 0.05 // metres
export const FACING = 'facing.'
const next = <T>(l: readonly T[], i: number) => l[(i + 1) % l.length]

/** The neck of a piece: what of its outline has no name, from the inner end of a shoulder to that of the other, or to the middle. The outline goes round counter-clockwise and begins with it: `[ring, how many points are the neck]`. */
function neckOf(p: Finished, outline: Pt[]): [Pt[], number] | undefined {
  const r = area(outline) < 0 ? outline.toReversed() : outline, n = r.length, named = p.edges.filter((e) => !e.edge.startsWith('neck')), on = r.map((a, i) => { const b = next(r, i), q: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; return named.some((e) => nearest([e.line], q).d < 5e-4) })
  const inner = p.edges.filter((e) => e.edge.startsWith('shoulder')).map((e) => { const [a, b] = [e.line[0], e.line.at(-1)!]; return Math.abs(a[0]) < Math.abs(b[0]) ? a : b }), at = (q: Pt) => inner.some((s) => dist(s, q) < 0.006)
  for (let i = 0; i < n; i++) {
    if (on[i] || !on[(i + n - 1) % n]) continue
    let k = 1; while (k < n && !on[(i + k) % n]) k++
    const ring = [...r.slice(i), ...r.slice(0, i)], a = at(ring[0]), b = at(ring[k % n]); if (!a && !b) continue; if (a && b) return [ring, k + 1]
    // the front stands open: the neck ends where it comes to the edge that goes straight down
    const xs = ring.slice(0, k + 1).map((q) => Math.abs(q[0])), least = Math.min(...xs) + 0.001
    if (a) return [ring, xs.findIndex((x) => x < least) + 1]
    const j = xs.findLastIndex((x) => x < least); return [[...ring.slice(j), ...ring.slice(0, j)], k - j + 1]
  }
}
/** The part of a ring that is no further than this from its first points. */
function beside([ring, m]: [Pt[], number], wide: number): { ring: Pt[]; /** how many of its points are the neck, and how many follow at each end of it along the piece */ neck: number; after: number; before: number } | undefined {
  const neck = ring.slice(0, m), far = (q: Pt) => nearest([neck], q).d, n = ring.length
  /** along the edge of the piece, as long as the neck is near */
  const walk = (from: number, way: 1 | -1) => { const out: Pt[] = []; let p = ring[from]; for (let k = 1; k < n - m; k++) { const q = ring[(from + way * k + n) % n]; if (far(q) > wide) { let a = 0, b = 1; const at = (t: number): Pt => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; for (let i = 0; i < 20; i++) { const t = (a + b) / 2; if (far(at(t)) > wide) b = t; else a = t } out.push(at(a)); return out } out.push((p = q)) } }
  const after = walk(m - 1, 1), before = walk(0, -1); if (!after || !before) return
  // the line that lies that far from it, corner for corner: at each point the way in turns from that of the one side to that of the next
  const ways = neck.slice(1).flatMap((q, i) => { const p = neck[i]; return dist(p, q) > 1e-6 ? [{ p, q, a: Math.atan2(q[0] - p[0], -(q[1] - p[1])) }] : [] }), line: Pt[] = [], put = (p: Pt, a: number) => { const q: Pt = [p[0] + Math.cos(a) * wide, p[1] + Math.sin(a) * wide]; if (inside(ring, ...q) && far(q) > wide - 1e-5 && (!line.length || dist(line.at(-1)!, q) > 0.002)) line.push(q) }
  const fan = (p: Pt, a: number, b: number) => { const d = Math.atan2(Math.sin(b - a), Math.cos(b - a)), k = Math.max(1, Math.ceil(Math.abs(d) / 0.1)); for (let i = 0; i <= k; i++) put(p, a + (d * i) / k) }
  const [u, v] = [ways[0], ways.at(-1)!]; if (!u) return; fan(u.p, u.a + 2.5, u.a); ways.forEach((w, i) => { put(w.p, w.a); if (ways[i + 1]) fan(w.q, w.a, ways[i + 1].a) }); fan(v.q, v.a, v.a - 2.5)
  return { ring: [...neck, ...after, ...line.toReversed(), ...before.toReversed()], neck: m, after: after.length, before: before.length }
}

/** The pieces and the seams of a garment with the facing of its neck, for paper. Nothing is added where something else finishes the neck, or where a seam of one's own runs into it. */
export function faced(pieces: readonly Finished[], seams: readonly Seam[], o: { kind: Kind; made?: Record<string, string> }): { pieces: readonly Finished[]; seams: readonly Seam[] } {
  const none = { pieces, seams }, collar = pieces.some((p) => p.key === 'collar') ? pieceOn(o.kind, 'neck', o.made) : undefined; if (HUNG.includes(o.kind) || (collar && !collar.lies)) return none
  const made: Finished[] = [], edged = new Map<string, NamedEdge[]>()
  for (const p of pieces) {
    const side = /^bodice\.(front|back)/.exec(p.key)?.[1]; if (!side) continue; const rings = p.outlines.flatMap((l) => { const k = neckOf(p, l); return k ? [k] : [] }); if (!rings.length) continue
    if ((wholeOf(p.key) ?? p.key).includes('/')) return none
    const key = p.key.replace('bodice.', FACING), outlines: Pt[][] = [], edges: NamedEdge[] = [], own: NamedEdge[] = []
    for (const k of rings) {
      const b = beside(k, WIDE); if (!b || area(b.ring) < 1e-3) return none; outlines.push(b.ring)
      const neck = b.ring.slice(0, b.neck), long = length(neck); edges.push({ edge: 'neck', line: neck, long, to: [{ piece: p.key, edge: 'neck' }] }); own.push({ edge: 'neck', line: neck, long, to: [{ piece: key, edge: 'neck' }] })
      for (const e of p.edges) if (e.edge.startsWith('shoulder')) for (const l of [[neck.at(-1)!, ...b.ring.slice(b.neck, b.neck + b.after)], [neck[0], ...b.ring.slice(b.ring.length - b.before).toReversed()]]) { let j = 1; while (j < l.length && nearest([e.line], l[j]).d < 6e-4) j++; const line = l.slice(0, j); if (j > 1 && length(line) > 0.008 && nearest([e.line], line[0]).d < 6e-3) edges.push({ edge: e.edge, line, long: length(line), to: e.to.map((t) => ({ piece: t.piece.replace('bodice.', FACING), edge: t.edge })) }) }
    }
    made.push({ key, name: `${halfOf(p.key) ? 'Half neck' : 'Neck'} facing ${side}`, outlines, edges }); if (!p.edges.some((e) => e.edge.startsWith('neck') && e.to.length)) edged.set(p.key, own)
  }
  if (!['front', 'back'].every((s) => made.some((p) => p.key.startsWith(FACING + s)))) return none
  const nodes = (piece: string, edge: string) => ['front', 'back'].map((s) => `${piece}${s}/${edge}`), n = seams.length, at = seams.findIndex((s) => s.turn === 'neck'), shoulders: Seam = { n: n + 1, turn: 'facing', nodes: new Set(nodes(FACING, 'shoulder')), edges: [] }
  return { pieces: [...pieces.map((p) => { const e = edged.get(p.key); return e ? { ...p, edges: [...p.edges, ...e] } : p }), ...made], seams: at < 0 ? [...seams, shoulders, { n: n + 2, turn: 'facing', nodes: new Set([...nodes('bodice.', 'neck'), ...nodes(FACING, 'neck')]), edges: [] }] : [...seams.map((s, i) => (i === at ? { ...s, nodes: new Set([...s.nodes, ...nodes(FACING, 'neck')]) } : s)), shoulders] }
}
