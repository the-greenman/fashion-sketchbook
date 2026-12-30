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
export interface Where { /** whether a stretch of free edge, on this piece and with its middle this high, is of the edge that is meant */ on(panel: Panel, mid: V3, way: V3): boolean; /** which of the lines found, where there may be more than one; one that is not closed counts too. Or why none will do */ which?(lines: V3[][]): number | string; /** where a point of that edge comes out on the far side of the piece */ out(p: V3, /** how far across the piece, 0 at the edge and 1 at the far side */ t?: number, /** the way the edge runs there, and how far the piece leans along it by its far side */ way?: V3, lean?: number): V3; /** in how many rows of cloth, where it has to bend on the way */ rows?: number; /** its two ends are not sewn to each other, and lean apart by this much of its depth */ apart?: number; /** how long it is cut, where that is shorter than the edge */ long?: number; /** it goes round this arm */ arm?: 1 | -1; /** one piece round the neck: its two ends meet in the middle of this side */ meets?: 'front' | 'back'; /** the garment opens in the middle of these sides, so the piece is parted there */ parted?: readonly ('front' | 'back' | 'side')[]; /** it hangs down from the edge */ down?: true }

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

/** How far round a piece may turn when it is flat, and how far its two halves then stay from each other at least, in metres: closer, and it could not be cut from one cloth with room to sew. */
const ROUND = (290 * Math.PI) / 180, FREE_OF = 0.04
/** A flat piece that turns as much, at each place along it, as its far edge is longer there than the edge it is sewn to; alike at both sides of its middle. `near` is how far along each point is, `off` how long each stretch of the far edge has to be. */
function bent(near: number[], off: number[], deep: number) {
  const n = off.length, all = near[n], WIDE = 0.03, more = (d: number) => { let s = 0, w = 0; for (let k = 0; k < n; k++) { const l = near[k + 1] - near[k], g = Math.exp(-((((near[k] + near[k + 1]) / 2 - d) / WIDE) ** 2)); s += g * (off[k] - l); w += g * l } return s / (w || 1) / deep }
  const by = off.map((_, k) => { const m = (near[k] + near[k + 1]) / 2; return Math.max(0, ((more(m) + more(all - m)) / 2) * (near[k + 1] - near[k])) }), sum = by.reduce((a, b) => a + b, 0)
  const laid = (less: number) => {
    const base: Pt[] = [[0, 0]], head = [0]; by.forEach((b, k) => { const h = head[k] - (b * less) / 2, l = near[k + 1] - near[k]; base.push([base[k][0] + Math.cos(h) * l, base[k][1] + Math.sin(h) * l]); head.push(head[k] - b * less) })
    // its middle in the middle, and level there
    let m = 0; while (m < n - 1 && near[m + 1] < all / 2) m++; const f = (all / 2 - near[m]) / (near[m + 1] - near[m] || 1), mid = lean(base[m], base[m + 1], f), h0 = head[m] + (head[m + 1] - head[m]) * f, c = Math.cos(-h0), z = Math.sin(-h0)
    return { at: base.map(([x, y]): Pt => [(x - mid[0]) * c - (y - mid[1]) * z, (x - mid[0]) * z + (y - mid[1]) * c]), way: head.map((h) => h - h0) }
  }
  const ends = ({ at }: ReturnType<typeof laid>) => at.every(([x], k) => { const d = near[k] - all / 2; return Math.abs(d) < 0.08 || x * Math.sign(d) > FREE_OF / 2 })
  let less = Math.min(1, ROUND / (sum || 1)), flat = laid(less); while (less > 0.1 && !ends(flat)) flat = laid((less *= 0.96))
  const { at, way } = flat
  return {
    lay: (k: number, along: number, up: number): Pt => { const [c, z] = [Math.cos(way[k]), Math.sin(way[k])]; return [at[k][0] + c * along - z * up, at[k][1] + z * along + c * up] },
    /** how far along, and how far across, a place on the flat piece is */
    unlay: ([x, y]: Pt): Pt => { let best = Infinity, r: Pt = [0, 0]; for (let k = 0; k < n; k++) { const h = (way[k] + way[k + 1]) / 2, l = near[k + 1] - near[k], dx = x - at[k][0], dy = y - at[k][1], up = -Math.sin(h) * dx + Math.cos(h) * dy, wide = (way[k] - way[k + 1]) * up, a = (Math.cos(h) * dx + Math.sin(h) * dy + wide / 2) / (1 + wide / (l || 1)), miss = Math.max(0, -a, a - l) + Math.max(0, -up, up - deep); if (miss < best) { best = miss; r = [near[k] + Math.max(0, Math.min(l, a)), up] } } return r },
  }
}
const lean = (a: Pt, b: Pt, f: number): Pt => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]

export function banded(s: Sewn, piece: SewnOn, where: Where): Banded {
  const { arm, meets } = where, sideOf = (b: Bit) => s.panels[b.panel].side, none = (why?: string): Banded => ({ sewn: s, edges: [], from: new Map(), ...(why && { why }) }), closed = (l: Bit[]) => l.at(-1)!.b === l[0].a, X = (v: number) => s.pos[v * 3]
  let line = ring(s, where); if (!line || typeof line === 'string') return none(line)
  if (meets && closed(line)) { const cross = line.find((b) => sideOf(b) === meets && X(b.a) * X(b.b) < 0 && Math.min(Math.abs(X(b.a)), Math.abs(X(b.b))) > 0.002); if (cross) { s = parted(s, cross); line = ring(s, where) as Bit[] } }
  const start = !closed(line) ? 0 : meets ? line.reduce((k, b, i) => (sideOf(b) === meets && (k < 0 || Math.abs(X(b.a)) < Math.abs(X(line[k].a))) ? i : k), -1) : line.findIndex((b, i) => (arm ? dist(line.at(i - 1)!.fb, b.fa) > 1e-6 : sideOf(b) !== sideOf(line.at(i - 1)!))); if (start < 0) return none()
  const shut = closed(line) && where.apart === undefined, R = where.rows ?? 1, way = [...line.slice(start), ...line.slice(0, start)], one = !!arm || !!meets
  const out: Sewn = { pos: [...s.pos], tri: [...s.tri], flat: [...s.flat], panel: [...s.panel], panels: [...s.panels], seams: [...s.seams] }, edges: EdgeOf[] = [], from = new Map<number, number>(), at = (v: number) => s.pos.slice(v * 3, v * 3 + 3) as V3
  const splits = (side: 'front' | 'back') => !one && !!where.parted?.includes(side), middle = (v: number, side: 'front' | 'back') => splits(side) && Math.abs(X(v)) < 0.002, half = (x: number) => (x > 0 ? '.r' : '.l')
  const over = new Map<string, number>()
  for (let i = 0; i < way.length; ) {
    let j = i + 1; while (j < way.length && (one || (sideOf(way[j]) === sideOf(way[i]) && !middle(way[j].a, sideOf(way[j]))))) j++
    const part = way.slice(i, j), side = one ? 'front' : sideOf(way[i]), own = [0]; for (const b of part) own.push(own.at(-1)! + dist(b.fa, b.fb)); i = j
    const far = own.map((d) => d * Math.min(1, (where.long ?? Infinity) / own.at(-1)!)), deep = where.down ? -piece.deep : piece.deep, n = part.length, all = far.at(-1)!, verts = [...part.map((b) => b.a), part.at(-1)!.b]
    // laid out as the pieces beside it are: up is up, and what is at the wearer's left on the body is on the same side of both. One that goes all the way round is seen from outside, its middle in the middle
    const q1 = X(verts[Math.round(n / 4)]), q3 = X(verts[Math.round((n * 3) / 4)]), turn = (arm ? part.at(-1)!.fb[0] > part[0].fa[0] : meets === 'back' ? q3 > q1 : meets ? q1 > q3 : X(part.at(-1)!.b) > X(part[0].a)) ? 1 : -1
    // near an end that is free it leans away from the other one
    const leans = (k: number) => (where.apart ? where.apart * Math.abs(deep) * (Math.max(0, 1 - far[k] / 0.06) - Math.max(0, 1 - (all - far[k]) / 0.06)) : 0), going = (k: number) => { const a = at(verts[Math.max(0, k - 1)]), b = at(verts[Math.min(n, k + 1)]); return a.map((v, x) => b[x] - v) as V3 }, far3 = (k: number, t = 1) => where.out(at(verts[k]), t, going(k), leans(k))
    const above_ = (k: number, r = 1) => { const v = verts[k], id = `${v} ${r}${!shut && k === n ? ' end' : ''}`; let i = over.get(id); if (i === undefined) { i = out.pos.length / 3; out.pos.push(...far3(k, r / R)); over.set(id, i); from.set(i, v) } return i }
    // where its far edge is shorter than the edge it is sewn to, it is a piece of a ring, and `round` is how far away the middle of that ring lies: beyond the far edge, or, where that is the longer one, below the other
    const gap3 = (l: V3[]) => l.reduce((s, p, k) => s + (k ? Math.hypot(...p.map((v, x) => v - l[k - 1][x])) : 0), 0), less = meets ? all * (1 - gap3(verts.map((_, k) => far3(k))) / gap3(verts.map(at))) : 0, round = Math.abs(less) > 0.004 ? (deep * all) / less : Infinity, bow = round < 0 ? -1 : 1
    const lay = (d: number, up: number): Pt => (round === Infinity ? [d, up] : [(round - up) * Math.sin(d / round), round - (round - up) * Math.cos(d / round)]), unlay = ([px, py]: Pt): Pt => (round === Infinity ? [px, py] : [Math.atan2(px, bow * (round - py)) * bow * round, round - bow * Math.hypot(px, round - py)])
    const turned = where.apart === undefined ? undefined : bent(far, verts.slice(1).map((_, k) => (gap3([k, k + 1].map((i) => where.out(at(verts[i]), 1, going(i)))) * all) / gap3(verts.map(at))), deep)
    const x = (k: number) => (far[k] - all / 2) * turn, spot = (k: number, r: number): Pt => { if (!turned) return lay(x(k) + (leans(k) * turn * r) / R, (deep * r) / R); const [px, py] = turned.lay(k, leans(k) * (r / R), deep * (r / R)); return [px * turn, py] }, low = (k: number): Pt => spot(k, 0), high = (k: number): Pt => spot(k, R)
    part.forEach((b, k) => { for (let r = 0; r < R; r++) { const a = r ? above_(k, r) : b.a, c = r ? above_(k + 1, r) : b.b, ta = above_(k, r + 1), tb = above_(k + 1, r + 1); out.tri.push(c, a, ta, c, ta, tb); out.flat.push(spot(k + 1, r), spot(k, r), spot(k, r + 1), spot(k + 1, r), spot(k, r + 1), spot(k + 1, r + 1)); out.panel.push(out.panels.length, out.panels.length) } out.seams.push([b.a, b.b]) })
    if (shut) out.seams.push([part[0].a, above_(0)])
    const key = meets ? piece.key : `${piece.key}.${arm ? (arm > 0 ? 'r' : 'l') : side}${splits(side) ? half(X(verts[n >> 1])) : ''}`, ks = Array.from({ length: n + 1 }, (_, k) => k), row = (turn > 0) === !where.down ? ks : ks.toReversed()
    const place = (p: Pt): V3 => { const [px, py] = turned ? turned.unlay([p[0] * turn, p[1]]) : unlay(p), d = turned ? px : px * turn + all / 2; let k = 0; while (k < n - 1 && far[k + 1] < d) k++; const f = Math.max(0, Math.min(1, (d - far[k]) / (far[k + 1] - far[k] || 1))), mix = (p: V3, q: V3, t: number) => p.map((v, x) => v + (q[x] - v) * t) as V3, A = mix(at(verts[k]), at(verts[k + 1]), f); return py / deep < 1e-6 ? A : where.out(A, Math.min(1, py / deep), going(k), 0) }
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
