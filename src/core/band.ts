import type { EdgeOf } from './garment.ts'
import { dist, length, type Pt } from './geom.ts'
import type { BodyField, V3 } from './figure.ts'
import type { SewnOn } from './library.ts'
import type { Panel, Sewn } from './sew.ts'

/**
 * A piece of cloth sewn to a free edge of a garment that is already sewn and cut: a waistband, a cuff, a collar. It is cut as long as that edge is on the flat pieces,
 * whatever they are and however they were changed, so it always fits; or shorter, and the edge is gathered onto it. Where the garment goes from its front to its back
 * a waistband has a seam too. Round a sleeve or a neck it is one piece. It is a straight strip; one that has to lean in, as a collar does towards the neck, is cut on a curve.
 */
interface Bit { a: number; b: number; fa: Pt; fb: Pt; panel: number; /** its triangle */ t: number }
/** The garment with the piece on it, and the edges by which it is sewn. `edges` are for those who are handed the pattern: nobody moves them. */
export interface Banded { sewn: Sewn; edges: EdgeOf[]; /** each new point of the cloth, and the point of the edge it goes on from */ from: Map<number, number>; /** why nothing was sewn on, where there is more to say than that there is no such edge */ why?: string }

/** Which free edge, and how the piece goes on from it. */
export interface Where { /** whether a stretch of free edge, on this piece and with its middle this high, is of the edge that is meant */ on(panel: Panel, mid: V3, way: V3): boolean; /** which of the lines found, where there may be more than one; one that is not closed counts too. Or why none will do */ which?(lines: V3[][]): number | string; /** where a point of that edge comes out on the far side of the piece */ out(p: V3): V3; /** how long it is cut, where that is shorter than the edge */ long?: number; /** it goes round this arm */ arm?: 1 | -1; /** one piece round the neck: its two ends meet in the middle of this side */ meets?: 'front' | 'back'; /** the garment opens in the middle of these sides, so the piece is parted there */ parted?: readonly ('front' | 'back' | 'side')[]; /** it hangs down from the edge */ down?: true }

/** The free edge there, all the way round; nothing if it is open somewhere, or not there. */
function ring(s: Sewn, { on, which }: Where): Bit[] | string | undefined {
  const N = s.pos.length / 3, once = new Map<number, number>(), from = new Map<number, Bit>(), at = (v: number) => s.pos.slice(v * 3, v * 3 + 3) as V3
  s.tri.forEach((a, t) => { const b = s.tri[t % 3 === 2 ? t - 2 : t + 1], k = Math.min(a, b) * N + Math.max(a, b); if (once.has(k)) once.set(k, -1); else once.set(k, t) })
  for (const t of once.values()) if (t >= 0) { const u = t % 3 === 2 ? t - 2 : t + 1, a = s.tri[t], b = s.tri[u], p = at(a), q = at(b); if (on(s.panels[s.panel[(t / 3) | 0]], p.map((v, i) => (v + q[i]) / 2) as V3, p.map((v, i) => q[i] - v) as V3)) from.set(a, { a, b, fa: s.flat[t], fb: s.flat[u], panel: s.panel[(t / 3) | 0], t }) }
  const lines: Bit[][] = [], ends = new Set([...from.values()].map((b) => b.b))
  while (from.size) { const l: Bit[] = []; for (let b = [...from.values()].find((b) => !ends.has(b.a)) ?? from.values().next().value; b; b = from.get(b.b)) { l.push(b); from.delete(b.a) } lines.push(l) }
  if (which) { const k = which(lines.map((l) => [...l.map((b) => at(b.a)), at(l.at(-1)!.b)])); return typeof k === 'string' ? k : lines[k] }
  return lines.length === 1 && lines[0].at(-1)!.b === lines[0][0].a ? lines[0] : undefined
}
/** The same cloth with a point of its own where a free edge crosses the middle of the body, so that a piece can be closed exactly there. */
function parted(s: Sewn, b: Bit): Sewn {
  const [xa, xb] = [s.pos[b.a * 3], s.pos[b.b * 3]], f = xa / (xa - xb), v = s.pos.length / 3, u = b.t % 3 === 2 ? b.t - 2 : b.t + 1, o = b.t - (b.t % 3), mid: Pt = [b.fa[0] + (b.fb[0] - b.fa[0]) * f, b.fa[1] + (b.fb[1] - b.fa[1]) * f], tri = [...s.tri], flat = [...s.flat]
  const other = [0, 1, 2].map((k) => ({ v: s.tri[o + k], p: s.flat[o + k] })); tri[u] = v; flat[u] = mid; other[b.t - o] = { v, p: mid }
  return { ...s, pos: [...s.pos, ...[0, 1, 2].map((x) => s.pos[b.a * 3 + x] * (1 - f) + s.pos[b.b * 3 + x] * f)], tri: [...tri, ...other.map((q) => q.v)], flat: [...flat, ...other.map((q) => q.p)], panel: [...s.panel, b.panel] }
}

export function banded(s: Sewn, piece: SewnOn, where: Where): Banded {
  const { arm, meets } = where, sideOf = (b: Bit) => s.panels[b.panel].side, none = (why?: string): Banded => ({ sewn: s, edges: [], from: new Map(), ...(why && { why }) }), closed = (l: Bit[]) => l.at(-1)!.b === l[0].a, X = (v: number) => s.pos[v * 3]
  let line = ring(s, where); if (!line || typeof line === 'string') return none(line)
  if (meets && closed(line)) { const cross = line.find((b) => sideOf(b) === meets && X(b.a) * X(b.b) < 0 && Math.min(Math.abs(X(b.a)), Math.abs(X(b.b))) > 0.002); if (cross) { s = parted(s, cross); line = ring(s, where) as Bit[] } }
  const start = !closed(line) ? 0 : meets ? line.reduce((k, b, i) => (sideOf(b) === meets && (k < 0 || Math.abs(X(b.a)) < Math.abs(X(line[k].a))) ? i : k), -1) : line.findIndex((b, i) => (arm ? dist(line.at(i - 1)!.fb, b.fa) > 1e-6 : sideOf(b) !== sideOf(line.at(i - 1)!))); if (start < 0) return none()
  const shut = closed(line), way = [...line.slice(start), ...line.slice(0, start)], one = !!arm || !!meets
  const out: Sewn = { pos: [...s.pos], tri: [...s.tri], flat: [...s.flat], panel: [...s.panel], panels: [...s.panels], seams: [...s.seams] }, edges: EdgeOf[] = [], from = new Map<number, number>(), at = (v: number) => s.pos.slice(v * 3, v * 3 + 3) as V3
  const splits = (side: 'front' | 'back') => !one && !!where.parted?.includes(side), middle = (v: number, side: 'front' | 'back') => splits(side) && Math.abs(X(v)) < 0.002, half = (x: number) => (x > 0 ? '.r' : '.l')
  const over = new Map<number, number>(), above_ = (v: number) => { let k = over.get(v); if (k === undefined) { k = out.pos.length / 3; out.pos.push(...where.out(at(v))); over.set(v, k); from.set(k, v) } return k }
  for (let i = 0; i < way.length; ) {
    let j = i + 1; while (j < way.length && (one || (sideOf(way[j]) === sideOf(way[i]) && !middle(way[j].a, sideOf(way[j]))))) j++
    const part = way.slice(i, j), side = one ? 'front' : sideOf(way[i]), own = [0]; for (const b of part) own.push(own.at(-1)! + dist(b.fa, b.fb)); i = j
    const far = own.map((d) => d * Math.min(1, (where.long ?? Infinity) / own.at(-1)!)), deep = where.down ? -piece.deep : piece.deep, n = part.length, all = far.at(-1)!, verts = [...part.map((b) => b.a), part.at(-1)!.b]
    // laid out as the pieces beside it are: up is up, and what is at the wearer's left on the body is on the same side of both. One that goes all the way round is seen from outside, its middle in the middle
    const q1 = X(verts[Math.round(n / 4)]), q3 = X(verts[Math.round((n * 3) / 4)]), turn = (arm ? part.at(-1)!.fb[0] > part[0].fa[0] : meets === 'back' ? q3 > q1 : meets ? q1 > q3 : X(part.at(-1)!.b) > X(part[0].a)) ? 1 : -1
    // where its far edge is shorter than the edge it is sewn to, it is a piece of a ring, and `round` is how far away the middle of that ring lies
    const gap3 = (l: V3[]) => l.reduce((s, p, k) => s + (k ? Math.hypot(...p.map((v, x) => v - l[k - 1][x])) : 0), 0), less = meets ? all * (1 - gap3(verts.map((v) => where.out(at(v)))) / gap3(verts.map(at))) : 0, round = less > 0.004 ? (deep * all) / less : Infinity
    const lay = (d: number, up: number): Pt => (round === Infinity ? [d, up] : [(round - up) * Math.sin(d / round), round - (round - up) * Math.cos(d / round)]), unlay = ([px, py]: Pt): Pt => (round === Infinity ? [px, py] : [Math.atan2(px, round - py) * round, round - Math.hypot(px, round - py)])
    const x = (k: number) => (far[k] - all / 2) * turn, low = (k: number): Pt => lay(x(k), 0), high = (k: number): Pt => lay(x(k), deep)
    part.forEach((b, k) => { const ta = above_(b.a), tb = above_(b.b); out.tri.push(b.b, b.a, ta, b.b, ta, tb); out.flat.push(low(k + 1), low(k), high(k), low(k + 1), high(k), high(k + 1)); out.panel.push(out.panels.length, out.panels.length); out.seams.push([b.a, b.b]) })
    if (shut) out.seams.push([part[0].a, above_(part[0].a)])
    const key = meets ? piece.key : `${piece.key}.${arm ? (arm > 0 ? 'r' : 'l') : side}${splits(side) ? half(X(verts[n >> 1])) : ''}`, ks = Array.from({ length: n + 1 }, (_, k) => k), row = (turn > 0) === !where.down ? ks : ks.toReversed()
    const place = (p: Pt): V3 => { const [px, py] = unlay(p), d = px * turn + all / 2; let k = 0; while (k < n - 1 && far[k + 1] < d) k++; const f = Math.max(0, Math.min(1, (d - far[k]) / (far[k + 1] - far[k] || 1))), mix = (p: V3, q: V3, t: number) => p.map((v, x) => v + (q[x] - v) * t) as V3, A = mix(at(verts[k]), at(verts[k + 1]), f); return mix(A, where.out(A), py / deep) }
    const panel: Panel = { key, name: one ? piece.name : splits(side) ? `Half ${piece.name.toLowerCase()} ${side}` : `${piece.name} ${side}`, side, ...(arm && { arm }), ...(side === 'back' && { turned: true as const }), runs: [{ pts: row.map(low) }, { pts: [low(row.at(-1)!), high(row.at(-1)!)] }, { pts: row.toReversed().map(high) }, { pts: [high(row[0]), low(row[0])] }], place }; out.panels.push(panel)
    // --- by what it is sewn on: one edge for every piece under it, and its two ends
    const edge = (of: string, name: string, l: Pt[], away: Pt, to?: { piece: string; edge: string; long: number }): EdgeOf => ({ piece: of, edge: name, long: length(l), from: l[0], to: l.at(-1)!, line: [l], drafted: [l], kept: [0, 1], out: away, ...(to && { sewnTo: to }) }), whole = (b: Bit) => s.panels[b.panel].key.split('/')[0]
    const runs: [number, number][] = []; for (let a = 0; a < n; ) { let z = a + 1; while (z < n && whole(part[z]) === whole(part[a])) z++; runs.push([a, z]); a = z }
    for (const [a, z] of runs) { const under = whole(part[a]), twice = (meets && runs.filter(([k]) => whole(part[k]) === under).length > 1) || (splits(side) && !/\.[lr]$/.test(under)) ? (X(verts[(a + z) >> 1]) > 0 ? '.r' : '.l') : '', name = arm ? 'sleeve' : `${piece.edge}${under.replace(/^[^.]*/, '')}${twice}`, its = [...part.slice(a, z).map((b) => b.fa), part[z - 1].fb], long = far[z] - far[a], full = own[z] - own[a]
      edges.push(edge(key, name, ks.slice(a, z + 1).map(low), [0, where.down ? 1 : -1], { piece: under, edge: piece.edge + twice, long: full }), edge(under, piece.edge + twice, its, [0, where.down ? -1 : 1], { piece: key, edge: name, long })) }
    for (const k of [0, n]) { if (middle(verts[k], side)) { edges.push(edge(key, 'opening', [low(k), high(k)], [x(k) > 0 ? 1 : -1, 0])); continue } const other = side === 'front' ? 'back' : 'front', s = x(k) > 0 ? 1 : -1, end = (r: boolean) => `${one ? 'end' : 'side'}.${r ? 'r' : 'l'}`; edges.push(edge(key, end(s > 0), [low(k), high(k)], [s, 0], !shut ? undefined : one ? { piece: key, edge: end(s < 0), long: piece.deep } : { piece: `${piece.key}.${other}${splits(other) ? half(X(verts[k])) : ''}`, edge: end(s > 0), long: piece.deep })) }
  }
  return { sewn: out, edges, from }
}
/** The edges of a pattern once pieces were sewn on: an edge that has one is no longer free. The edges of those pieces are told only to those who are handed `all`. */
export const withBand = (edges: EdgeOf[], more: EdgeOf[], all = false) => { const on = (e: EdgeOf) => more.find((m) => m.piece === e.piece && m.edge.replace(/^(waist)\.[lr]$/, '$1') === e.edge); return all ? [...edges.filter((e) => !on(e)), ...more] : edges.map((e) => { const m = on(e); return m ? { ...e, sewnTo: m.sewnTo } : e }) }
/** Round the top of what hangs from the waist: straight up. */
export const atWaist = (piece: SewnOn, above: number, parted: Where['parted'] = []): Where => ({ parted, on: (p, [, y]) => !p.arm && y > above, out: ([x, y, z]) => [x, y + piece.deep, z] })
/** How low and how wide a neck may be for a stand collar: from its highest place to its lowest, and out from the middle, in metres. Lower than that it lies on the chest and does not stand. */
const LOW = 0.13, WIDE = 0.105
/** Round the neck: up from its edge and in towards the throat, and never closer than the skin. The ends meet in front where the garment opens there, or else behind. */
export function atNeck(piece: SewnOn, body: BodyField, front: string, off: number): Where {
  const Z = 0.02, IN = 0.42, clear = 0.008 + off, under = ([x, y, z]: V3) => z < body.front(x, y) + clear && z > body.back(x, y) - clear
  return {
    meets: front === 'closed' ? 'back' : 'front',
    on: (p, [x, y], [dx, dy]) => !p.arm && y > 1.4 && !(front === 'open' && Math.abs(x) < 0.02 && Math.abs(dy) > Math.abs(dx)),
    which: (lines) => {
      const k = lines.findIndex((l) => l.some((p) => p[0] > 0.03) && l.some((p) => p[0] < -0.03) && l.some((p) => p[2] < 0) && l.some((p) => p[2] > Z)); if (k < 0) return 'There is no neck here for a collar to go round.'
      const ys = lines[k].map((p) => p[1]); if (Math.max(...lines[k].map((p) => Math.abs(p[0]))) > WIDE) return 'This neck is too wide for a stand collar. The round neckline takes one.'
      return Math.max(...ys) - Math.min(...ys) > LOW ? 'This neck is too low for a stand collar. The round neckline takes one.' : k
    },
    out: ([x, y, z]) => { const l = Math.hypot(x, z - Z) || 1, ux = x / l, uz = (z - Z) / l, r = l - piece.deep * IN, up = y + piece.deep * Math.sqrt(1 - IN * IN), at = (r: number): V3 => [ux * r, up, Z + uz * r]; let k = r; while (k < l + 0.03 && under(at(k))) k += 0.001; return at(k) },
  }
}
