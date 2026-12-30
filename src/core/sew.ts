import Delaunator from 'delaunator'
import Constrainautor from '@kninnug/constrainautor'
import { area, dist, inside, type Pt } from './geom.ts'
import type { V3 } from './figure.ts'

/** A flat piece of cloth. Its edge is a chain of runs, counter-clockwise. Points anywhere that carry the same id are sewn together. */
export interface Run { pts: Pt[]; ids?: string[]; /** a free edge drawn in, by elastic or a cord, to this share of its cut length */ drawn?: number }
export interface Panel { /** what it is called in saved work: the same however the pattern is refined. A piece with a twin ends in `.l` or `.r`. */ key: string; name: string; side: 'front' | 'back'; /** its right side faces the other way when it is put on */ turned?: true; /** it goes round this arm, not the trunk: 1 where x is positive */ arm?: 1 | -1; runs: Run[]; /** where a flat point goes on the body */ place: (p: Pt) => V3 }
/** The sewn garment, and the flat panel every thread of it was cut from. */
export interface Sewn { pos: number[]; tri: number[]; /** flat place of each corner of each triangle */ flat: Pt[]; panel: number[]; panels: Panel[]; seams: [number, number][] }
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/** One piece of a seam line on one flat piece. It runs from rim to rim, and every point of it becomes a point of the cloth, so they lie a thread apart. `hand` is 1 if what is left of the line as it was drawn is left of it on the flat too. */
export interface FlatCut { seam: string; panel: number; line: Pt[]; hand: 1 | -1 }
/** A line that cannot be laid into the pieces. */
export class CannotCut extends Error {}

const cross = (a: Pt, b: Pt, c: Pt) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
const lerpP = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
/** The rim of a flat piece as `sew` walks it: its runs end to end, points that fall together made one. */
export function rimOf(pc: Panel): { pts: Pt[]; tags: string[][] } {
  const pts: Pt[] = [], tags: string[][] = []; for (const r of pc.runs) r.pts.forEach((p, i) => { const last = pts.length - 1; if (last >= 0 && dist(pts[last], p) < 1e-6) { if (r.ids) tags[last].push(r.ids[i]); return } pts.push(p); tags.push(r.ids ? [r.ids[i]] : []) })
  if (dist(pts[0], pts.at(-1)!) < 1e-6) { tags[0].push(...tags.pop()!); pts.pop() }
  return { pts, tags }
}
/** The place on a closed line nearest to `q`: which stretch, how far along it, how far away. */
export function nearestOn(rim: Pt[], q: Pt) {
  let best = { i: 0, t: 0, d: Infinity, at: rim[0] }
  for (let i = 0; i < rim.length; i++) { const a = rim[i], b = rim[(i + 1) % rim.length], ex = b[0] - a[0], ey = b[1] - a[1], t = Math.max(0, Math.min(1, ((q[0] - a[0]) * ex + (q[1] - a[1]) * ey) / (ex * ex + ey * ey || 1))), at: Pt = [a[0] + ex * t, a[1] + ey * t], d = dist(at, q); if (d < best.d) best = { i, t, d, at } }
  return best
}
const stem = (id: string) => id.replace(/\d+$/, '')
/** n+1 points evenly along an open line, its two ends kept as they are (the same arrays). */
export function evenKeep(l: Pt[], n: number): Pt[] { const at = [0]; for (let i = 1; i < l.length; i++) at.push(at[i - 1] + dist(l[i - 1], l[i])); const L = at.at(-1)!; return Array.from({ length: n + 1 }, (_, k) => { if (!k) return l[0]; if (k === n) return l.at(-1)!; const d = (k / n) * L; let i = 0; while (i < l.length - 2 && at[i + 1] < d) i++; return lerpP(l[i], l[i + 1], (d - at[i]) / (at[i + 1] - at[i] || 1)) }) }

/**
 * Fill flat pieces with threads and sew them at the stitches they share.
 * `cuts` are seam lines of one's own, laid into the pieces before they are filled: a piece a line crosses comes out as parts (`key/seam.a`, `key/seam.b`) that share their points along the line, so the cloth is still one.
 */
export function sew(panels: Panel[], h: number, cuts: FlatCut[] = [], { ON_RIM = 5e-4, SNAP = 2e-3, SAME = 3e-3 } = {}): Sewn {
  const rims = panels.map(rimOf)
  // --- every end of a line is a point of the rim: a stitch that is there already if one is near, or else a new one, with its twin on the piece it is sewn to
  interface Mark { t: number; at: Pt; tags: string[]; fresh: boolean }
  const marks = new Map<string, Mark[]>(), of = (p: number, i: number) => { const k = `${p}:${i}`; let l = marks.get(k); if (!l) marks.set(k, (l = [])); return l }
  // which stretches of rim carry the same two stitches: they are sewn to each other
  const sewnTo = new Map<string, { p: number; i: number; x: string; y: string }[]>()
  rims.forEach((r, p) => r.pts.forEach((_, i) => { const j = (i + 1) % r.pts.length; for (const x of r.tags[i]) for (const y of r.tags[j]) if (x !== y && stem(x) === stem(y)) { const k = [x, y].sort().join('|'); sewnTo.set(k, [...(sewnTo.get(k) ?? []), { p, i, x, y }]) } }))
  let fresh = 0
  const pin = (p: number, q: Pt): Pt => {
    const r = rims[p], n = r.pts.length, near = nearestOn(r.pts, q); if (near.d > ON_RIM) throw new CannotCut(`an end of the line is ${(near.d * 1000).toFixed(2)} mm off the rim of ${panels[p].key}`)
    const i = near.i, j = (i + 1) % n, len = dist(r.pts[i], r.pts[j]), got = of(p, i).find((m) => Math.abs(m.t - near.t) * len < SAME); if (got) { return got.at }
    // the two ends of this stretch may have been taken already by a line that came to the stretch next to it
    const pair = [...sewnTo.entries()].filter(([, l]) => l.some((s) => s.p === p && s.i === i))
    if (near.t * len < SNAP || (1 - near.t) * len < SNAP) { const start = near.t * len < SNAP, at = r.pts[start ? i : j]; of(p, i).push({ t: start ? 0 : 1, at, tags: [], fresh: false })
      for (const [, l] of pair) for (const s of l) if (s.p !== p || s.i !== i) { const me = l.find((m) => m.p === p && m.i === i)!, same = (r.tags[i].includes(s.x)) === (rims[s.p].tags[s.i].includes(s.x)), k = (rims[s.p].pts.length), t2 = same ? (start ? 0 : 1) : start ? 1 : 0; void me; of(s.p, s.i).push({ t: t2, at: rims[s.p].pts[t2 ? (s.i + 1) % k : s.i], tags: [], fresh: false }) }
      return at }
    const at = lerpP(r.pts[i], r.pts[j], near.t), m: Mark = { t: near.t, at, tags: [], fresh: true }; of(p, i).push(m)
    for (const [, l] of pair) { const me = l.find((s) => s.p === p && s.i === i)!, id = `${stem(me.x)}${9_000_000 + fresh++}`; m.tags.push(id)
      for (const s of l) if (s.p !== p || s.i !== i) { const R = rims[s.p], k = R.pts.length, same = r.tags[i].includes(s.x) === R.tags[s.i].includes(s.x), t2 = same ? near.t : 1 - near.t; of(s.p, s.i).push({ t: t2, at: lerpP(R.pts[s.i], R.pts[(s.i + 1) % k], t2), tags: [id], fresh: true }) } }
    return at
  }
  const lines = cuts.map((c) => { const l = c.line.slice(); l[0] = pin(c.panel, l[0]); l[l.length - 1] = pin(c.panel, l.at(-1)!); return { ...c, line: l } })
  for (const [k, l] of marks) { const [p, i] = k.split(':').map(Number), r = rims[p]; (r as { add?: Map<number, Mark[]> }).add ??= new Map(); (r as { add?: Map<number, Mark[]> }).add!.set(i, l.filter((m) => m.fresh).sort((a, b) => a.t - b.t)) }

  const parent: number[] = [], P: V3[] = [], find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i]))), ids = new Map<string, number>(), tri: number[] = [], flat: Pt[] = [], panel: number[] = [], seams: [number, number][] = [], out: Panel[] = []
  panels.forEach((pc, pi) => {
    const r = rims[pi], add = (r as { add?: Map<number, Mark[]> }).add, pts: Pt[] = [], tags: string[][] = []; r.pts.forEach((p, i) => { pts.push(p); tags.push(r.tags[i]); for (const m of add?.get(i) ?? []) { pts.push(m.at); tags.push(m.tags) } })
    const nb = pts.length, rim = pts.slice(), xs = rim.map((p) => p[0]), ys = rim.map((p) => p[1]); if (area(rim) < 0) throw new Error(pc.name + ' runs the wrong way')
    // --- the lines: points a thread apart, their ends on the rim
    const mine = lines.filter((c) => c.panel === pi), held: [number, number][] = rim.map((_, i) => [i, (i + 1) % nb]), walks: { seam: string; hand: 1 | -1; v: number[] }[] = []
    for (const c of mine) { const a = rim.indexOf(c.line[0]), b = rim.indexOf(c.line.at(-1)!); if (a < 0 || b < 0) throw new CannotCut('an end of the line was lost on ' + pc.key); if (a === b) throw new CannotCut(`both ends of the line come to one stitch of ${pc.key}`)
      const l = c.line, v = [a]; for (let i = 1; i + 1 < l.length; i++) { v.push(pts.length); pts.push(l[i]) } v.push(b)
      for (let i = 0; i + 1 < v.length; i++) held.push([v[i], v[i + 1]]); walks.push({ seam: c.seam, hand: c.hand, v }) }
    const fixed = pts.slice()
    for (let y = Math.min(...ys), row = 0; y < Math.max(...ys); y += h * 0.866, row++) for (let x = Math.floor(Math.min(...xs) / h) * h + (row % 2) * h * 0.5; x < Math.max(...xs); x += h) if (inside(rim, x, y) && fixed.every((p) => dist(p, [x, y]) > h * 0.6) && nearestOn(rim, [x, y]).d > 1e-3 /* a point on the outline itself, between two of its own, cannot be filled round */) pts.push([x, y])
    // c and d lie on either side of the line through a and b, by more than the last decimals of a straight edge
    const astride = (a: Pt, b: Pt, c: Pt, d: Pt) => { const p = cross(a, b, c), q = cross(a, b, d); return p * q < 0 && Math.min(Math.abs(p), Math.abs(q)) > 1e-12 }
    for (let i = 0; i < nb; i++) for (let j = i + 2; j < nb; j++) { if (!i && j === nb - 1) continue; const [a, b, c, d] = [rim[i], rim[i + 1], rim[j], rim[(j + 1) % nb]]; if (astride(a, b, c, d) && astride(c, d, a, b)) throw new Error(`${pc.name} crosses itself at ${a} (${tags[i]}) and ${c} (${tags[j]})`) }
    // Many points on one straight edge can be too much for the last decimals of what fills the piece in. Then the points are taken a thousandth of a millimetre aside, only to find out which of them are neighbours
    const filled = (aside: number) => { const d = Delaunator.from(aside ? pts.map(([x, y], i): Pt => [x + aside * Math.sin(i * 7.3), y + aside * Math.cos(i * 4.1)]) : pts); new Constrainautor(d, held); return d }
    let del: ReturnType<typeof filled>; try { del = filled(0) } catch { try { del = filled(1e-6) } catch (e) { throw new CannotCut(`the line cannot be laid on ${pc.key}: ${(e as Error).message}`) } }
    const T: [number, number, number][] = [], thin: [number, number, number][] = []
    // which triangles are cloth is told by walking inwards from the outline and never across it. Measured by where its middle lies, a sliver along a straight edge would be in or out by the last decimal
    const V = del.triangles, next = (e: number) => (e % 3 === 2 ? e - 2 : e + 1), size = (t: number) => area([pts[V[t]], pts[V[t + 1]], pts[V[t + 2]]]), cloth = new Uint8Array(V.length / 3), todo: number[] = []; let big = 0; for (let t = 3; t < V.length; t += 3) if (Math.abs(size(t)) > Math.abs(size(big))) big = t
    const ccw = size(big) > 0, edge = (a: number, b: number) => a < nb && b < nb && (a + 1) % nb === b, enter = (e: number) => { const t = Math.floor(e / 3); if (!cloth[t]) { cloth[t] = 1; todo.push(t) } }
    for (let e = 0; e < V.length; e++) { const a = V[e], b = V[next(e)]; if (ccw ? edge(a, b) : edge(b, a)) enter(e) }
    while (todo.length) { const t = todo.pop()! * 3; for (let e = t; e < t + 3; e++) { const a = V[e], b = V[next(e)]; if (!edge(a, b) && !edge(b, a) && del.halfedges[e] >= 0) enter(del.halfedges[e]) } }
    for (let t = 0; t < V.length; t += 3) if (cloth[t / 3]) (Math.abs(size(t)) < 1e-9 ? thin : T).push([V[t], V[t + 1], V[t + 2]])
    // three points on one straight edge make a triangle of nothing. Left out, it would leave a slit: the one it leaned on is parted at the point in the middle instead. They can lean on each other, so the ones that found nothing are tried again after the others
    for (let left = thin, before = -1; left.length && left.length !== before; ) { before = left.length; left = left.filter((v) => { const k = [0, 1, 2].reduce((m, i) => (dist(pts[v[(i + 1) % 3]], pts[v[(i + 2) % 3]]) > dist(pts[v[(m + 1) % 3]], pts[v[(m + 2) % 3]]) ? i : m)), mid = v[k], [a, c] = [v[(k + 1) % 3], v[(k + 2) % 3]], n = T.findIndex((q) => q.includes(a) && q.includes(c)); if (n < 0) return true
      const q = T[n]; T.splice(n, 1, q.map((x) => (x === a ? mid : x)) as typeof q, q.map((x) => (x === c ? mid : x)) as typeof q); return false }) }
    // --- which side of each line every triangle is on: flood from the line, never across it
    const ek = (a: number, b: number) => (a < b ? a * pts.length + b : b * pts.length + a), across = new Map<number, number[]>(); T.forEach((t, k) => { for (let i = 0; i < 3; i++) { const e = ek(t[i], t[(i + 1) % 3]); across.set(e, [...(across.get(e) ?? []), k]) } })
    const suffix = T.map(() => ''), seamsHere = [...new Set(walks.map((w) => w.seam))].sort()
    for (const seam of seamsHere) {
      const ws = walks.filter((w) => w.seam === seam), wall = new Set(ws.flatMap((w) => w.v.slice(1).map((b, i) => ek(w.v[i], b)))), g = T.map((_, i) => i), top = (i: number): number => (g[i] === i ? i : (g[i] = top(g[i])))
      for (const [e, l] of across) if (!wall.has(e) && l.length === 2) g[top(l[0])] = top(l[1])
      const vote = new Map<number, Set<string>>()
      for (const w of ws) for (let i = 0; i + 1 < w.v.length; i++) for (const k of across.get(ek(w.v[i], w.v[i + 1])) ?? []) { const third = T[k].find((x) => x !== w.v[i] && x !== w.v[i + 1])!, left = cross(pts[w.v[i]], pts[w.v[i + 1]], pts[third]) > 0, side = left === w.hand > 0 ? 'a' : 'b'; const s = vote.get(top(k)) ?? new Set(); s.add(side); vote.set(top(k), s) }
      T.forEach((_, k) => { const s = vote.get(top(k)); if (!s) throw new CannotCut(`part of ${pc.key} is on neither side of ${seam}`); if (s.size > 1) throw new CannotCut(`${seam} does not part ${pc.key}: its two sides meet`); suffix[k] += `/${seam}.${[...s][0]}` })
    }
    const slot = new Map<string, number>(); const parts = [...new Set(suffix)].sort(); parts.forEach((s, n) => { slot.set(s, out.length); out.push(s ? { ...pc, key: pc.key + s, name: `${pc.name}, part ${n + 1}` } : pc) })
    if (!T.length) out.push(pc)
    const base = P.length; pts.forEach((p, i) => { P.push(pc.place(p)); parent.push(base + i); for (const id of tags[i] ?? []) { const o = ids.get(id); if (o === undefined) ids.set(id, base + i); else parent[find(base + i)] = find(o) } })
    for (let i = 0; i < nb; i++) { const j = (i + 1) % nb; if (tags[i].some((x) => tags[j].some((y) => stem(x) === stem(y)))) seams.push([base + i, base + j]) }
    for (const w of walks) for (let i = 0; i + 1 < w.v.length; i++) seams.push([base + w.v[i], base + w.v[i + 1]]) // a seam of one's own is stitched like any other
    T.forEach(([a, b, c], k) => { const s = area([pts[a], pts[b], pts[c]]); if (s < 0 !== !!pc.turned) [b, c] = [c, b]; tri.push(base + a, base + b, base + c); flat.push(pts[a], pts[b], pts[c]); panel.push(slot.get(suffix[k])!) })
  })
  const to = new Map<number, number>(), sum: number[][] = []; const id = (i: number) => { const r = find(i); let k = to.get(r); if (k === undefined) { k = to.size; to.set(r, k); sum.push([0, 0, 0, 0]) } return k }
  P.forEach((p, i) => { const s = sum[id(i)]; p.forEach((v, k) => (s[k] += v)); s[3]++ })
  return { pos: sum.flatMap((s) => [s[0] / s[3], s[1] / s[3], s[2] / s[3]]), tri: tri.map(id), flat, panel, panels: out, seams: seams.map(([a, b]) => [id(a), id(b)]) }
}

/** Cut along a line drawn across the sewn garment: `f` > 0 stays. New points land on the line, so the edge is as smooth as the line is. */
export function trim(s: Sewn, f: (v: number, panel: number) => number, h: number): Sewn {
  const n = s.pos.length / 3, F = new Float64Array(n).fill(NaN); s.tri.forEach((v, i) => { if (Number.isNaN(F[v])) F[v] = f(v, s.panel[(i / 3) | 0]) })
  const pos = [...s.pos], flat = s.flat.map((p) => [...p] as Pt), onSeam = new Set(s.seams.flat()), corners = new Map<number, number[]>(); s.tri.forEach((v, i) => { const l = corners.get(v); if (l) l.push(i); else corners.set(v, [i]) })
  const along = new Map<number, number[]>(); for (const [a, b] of s.seams) { along.set(a, [...(along.get(a) ?? []), b]); along.set(b, [...(along.get(b) ?? []), a]) }
  /** a stitch may only be moved along its seam, and on every piece it is on: left where it is, the edge would jump at each seam */
  const slide = (v: number) => { for (const w of along.get(v) ?? []) { if (F[v] * F[w] >= 0) continue; const t = F[v] / (F[v] - F[w]); if (t > 0.45) continue
      const to = corners.get(v)!.map((c) => { const p = s.panel[(c / 3) | 0]; let best: Pt | undefined; for (const k of corners.get(w)!) if (s.panel[(k / 3) | 0] === p && (!best || dist(flat[k], flat[c]) < dist(best, flat[c]))) best = flat[k]; return best && dist(best, flat[c]) < h * 1.6 ? best : undefined }); if (to.some((q) => !q)) continue
      corners.get(v)!.forEach((c, i) => { flat[c] = lerpP(flat[c], to[i]!, t) }); for (let x = 0; x < 3; x++) pos[v * 3 + x] = lerp(pos[v * 3 + x], pos[w * 3 + x], t); return } }
  // points almost on the line are moved onto it, or the cut would leave slivers
  for (let v = 0; v < n; v++) if (Math.abs(F[v]) < h * 0.3) { if (!onSeam.has(v)) { let gx = 0, gy = 0, k = 0; const c0 = corners.get(v)!; const J: number[][] = [] // each triangle counts by its area: one of almost none knows nothing of where the cloth goes, and would send the point metres away
      for (const c of c0) { const t = c - (c % 3), [A, B, C] = [flat[t], flat[t + 1], flat[t + 2]], [a, b, d] = [s.tri[t], s.tri[t + 1], s.tri[t + 2]], den = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]); if (Math.abs(den) < 1e-9) continue
        const grad = (q: (i: number) => number) => { const u = q(b) - q(a), w = q(d) - q(a); return [(u * (C[1] - A[1]) - w * (B[1] - A[1])) / den, (w * (B[0] - A[0]) - u * (C[0] - A[0])) / den] }; const g = grad((i) => F[i]), much = Math.abs(den); gx += g[0] * much; gy += g[1] * much; k += much; J.push([0, 1, 2].flatMap((x) => grad((i) => s.pos[i * 3 + x])).map((q) => q * much)) }
      gx /= k; gy /= k; const l = gx * gx + gy * gy; if (l > 0.05) { let dx = (-F[v] * gx) / l, dy = (-F[v] * gy) / l; const m = Math.hypot(dx, dy); if (m > h * 0.4) { dx *= (h * 0.4) / m; dy *= (h * 0.4) / m } for (const c of c0) { flat[c][0] += dx; flat[c][1] += dy } for (let x = 0; x < 3; x++) pos[v * 3 + x] += J.reduce((q, j) => q + j[x * 2] * dx + j[x * 2 + 1] * dy, 0) / k } } else slide(v); F[v] = 0 }
  const mid = new Map<string, number>(), out = { tri: [] as number[], flat: [] as Pt[], panel: [] as number[] }, seams: [number, number][] = [], seamed = new Set(s.seams.map(([a, b]) => `${Math.min(a, b)},${Math.max(a, b)}`))
  const cut = (a: number, b: number) => { if (a > b) [a, b] = [b, a]; const k = `${a},${b}`; let i = mid.get(k); if (i === undefined) { const t = F[a] / (F[a] - F[b]); i = pos.length / 3; for (let x = 0; x < 3; x++) pos.push(lerp(pos[a * 3 + x], pos[b * 3 + x], t)); mid.set(k, i); if (seamed.has(k)) seams.push([F[a] > 0 ? a : b, i]) } return i }
  for (let t = 0; t < s.tri.length; t += 3) { const v = [0, 1, 2].map((k) => s.tri[t + k]), p = [0, 1, 2].map((k) => flat[t + k]); if (v.every((i) => F[i] <= 0)) continue
    const poly: [number, Pt][] = []; for (let k = 0; k < 3; k++) { const a = v[k], b = v[(k + 1) % 3], A = p[k], B = p[(k + 1) % 3]; if (F[a] >= 0) poly.push([a, A]); if (F[a] * F[b] < 0) { const q = F[a] / (F[a] - F[b]); poly.push([cut(a, b), [lerp(A[0], B[0], q), lerp(A[1], B[1], q)]]) } }
    for (let k = 1; k + 1 < poly.length; k++) { for (const [i, q] of [poly[0], poly[k], poly[k + 1]]) { out.tri.push(i); out.flat.push([...q] as Pt) } out.panel.push(s.panel[t / 3]) } }
  for (const [a, b] of s.seams) if (F[a] >= 0 && F[b] >= 0) seams.push([a, b])
  // keep the garment, drop the snippings
  const g = Array.from({ length: pos.length / 3 }, (_, i) => i), find = (i: number): number => (g[i] === i ? i : (g[i] = find(g[i]))); for (let t = 0; t < out.tri.length; t += 3) { g[find(out.tri[t])] = find(out.tri[t + 1]); g[find(out.tri[t + 1])] = find(out.tri[t + 2]) }
  const size = new Map<number, number>(); for (const v of out.tri) size.set(find(v), (size.get(find(v)) ?? 0) + 1); const main = [...size].sort((a, b) => b[1] - a[1])[0][0]
  const to = new Map<number, number>(), np: number[] = [], id = (v: number) => { let k = to.get(v); if (k === undefined) { k = to.size; to.set(v, k); np.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]) } return k }, r: Sewn = { pos: np, tri: [], flat: [], panel: [], panels: s.panels, seams: [] }
  for (let t = 0; t < out.tri.length; t += 3) if (find(out.tri[t]) === main) { for (let k = 0; k < 3; k++) { r.tri.push(id(out.tri[t + k])); r.flat.push(out.flat[t + k]) } r.panel.push(out.panel[t / 3]) }
  for (const [a, b] of seams) if (to.has(a) && to.has(b)) r.seams.push([to.get(a)!, to.get(b)!]); return r
}

/** Draw the scissors' path even: each cut point that is on no seam goes towards the two beside it. A sleeve is not cut, and its cuff meets itself at a seam, so it is left alone. */
export function evenCut(s: Sewn, above: number, /** pieces that are the two halves of one, by the name they share: the point where their seam ends is evened with those beside it, up and down the seam. Held still, it would make a neck pointed */ one: (key: string) => string | undefined = () => undefined) {
  const beside = new Map<number, number[]>(), once = new Map<string, [number, number]>(), sewn = new Set(s.seams.flat()), corners = new Map<number, number[]>()
  for (let t = 0; t < s.tri.length; t++) { const a = s.tri[t], b = s.tri[t % 3 === 2 ? t - 2 : t + 1], k = `${Math.min(a, b)},${Math.max(a, b)}`; if (!once.delete(k)) once.set(k, [a, b]); corners.set(a, [...(corners.get(a) ?? []), t]) }
  for (const [a, b] of once.values()) for (const [i, j] of [[a, b], [b, a]]) beside.set(i, [...(beside.get(i) ?? []), j])
  const whole = s.panels.map((p) => one(p.key)), kin = (a: number, b: number) => a === b || (!!whole[a] && whole[a] === whole[b]), joint = (v: number) => { const its = [...new Set(corners.get(v)!.map((t) => s.panel[(t / 3) | 0]))]; return its.length === 2 && kin(its[0], its[1]) }
  const spot = (v: number, p: number) => { const c = corners.get(v)!.find((t) => kin(s.panel[(t / 3) | 0], p)); return c === undefined ? undefined : s.flat[c] }
  for (let k = 0; k < 8; k++) for (const [v, near] of beside) if (near.length === 2 && (!sewn.has(v) || joint(v)) && s.pos[v * 3 + 1] > above) {
    const p = s.panel[(corners.get(v)![0] / 3) | 0]; if (s.panels[p].arm) continue; const [a, b, me] = [spot(near[0], p), spot(near[1], p), spot(v, p)!]; if (!a || !b) continue
    const dx = sewn.has(v) ? 0 : (a[0] + b[0]) / 4 - me[0] / 2, dy = (a[1] + b[1]) / 4 - me[1] / 2; for (const c of corners.get(v)!) s.flat[c] = [s.flat[c][0] + dx, s.flat[c][1] + dy]
    for (let x = sewn.has(v) ? 1 : 0; x < 3; x++) s.pos[v * 3 + x] += (s.pos[near[0] * 3 + x] + s.pos[near[1] * 3 + x]) / 4 - s.pos[v * 3 + x] / 2
  }
}

/** Each flat panel as it is after cutting, as closed lines. */
export const outlinesOf = (s: Sewn): { key: string; name: string; lines: Pt[][]; ends: boolean[][] }[] => { const sewn = new Set(s.seams.flatMap(([a, b]) => [`${a},${b}`, `${b},${a}`])); return s.panels.map((panel, p) => {
  const once = new Map<string, [Pt, Pt, boolean]>(), k = (q: Pt) => q.map((v) => Math.round(v * 1e5)).join()
  s.panel.forEach((q, t) => { if (q !== p) return; for (let i = 0; i < 3; i++) { const a = s.flat[t * 3 + i], b = s.flat[t * 3 + ((i + 1) % 3)]; if (!once.delete(`${k(b)}|${k(a)}`)) once.set(`${k(a)}|${k(b)}`, [a, b, sewn.has(`${s.tri[t * 3 + i]},${s.tri[t * 3 + ((i + 1) % 3)]}`)]) } })
  const next = new Map([...once.values()].map((e) => [k(e[0]), e])), lines: Pt[][] = [], ends: boolean[][] = []
  while (next.size) { let [at] = next.keys(); const l: Pt[] = [], on: boolean[] = []; while (next.has(at)) { const [a, b, seam] = next.get(at)!; next.delete(at); l.push(a); on.push(seam); at = k(b) } if (l.length > 3) { lines.push(l); ends.push(on.map((v, i) => v !== on.at(i - 1))) } }
  return { key: panel.key, name: panel.name, lines, ends }
}) }

/**
 * Part the cloth along a line without taking any away: a slit. `f` is nought on the line, and only the triangles `where` says are parted. Where the line leaves them the cloth is whole again.
 */
export function slit(s: Sewn, f: (v: number) => number, where: (tri: number) => boolean): Sewn {
  const pos = [...s.pos], out: Sewn = { pos, tri: [], flat: [], panel: [], panels: s.panels, seams: s.seams }, F = (v: number) => f(v) || 1e-7, mid = new Map<string, number>()
  const at = (a: number, b: number, side: number) => { const k = `${Math.min(a, b)},${Math.max(a, b)},${side}`; let i = mid.get(k); if (i === undefined) { const t = F(a) / (F(a) - F(b)); i = pos.length / 3; for (let x = 0; x < 3; x++) pos.push(lerp(pos[a * 3 + x], pos[b * 3 + x], t)); mid.set(k, i) } return i }
  for (let t = 0; t < s.tri.length; t += 3) { const v = [s.tri[t], s.tri[t + 1], s.tri[t + 2]], p = [s.flat[t], s.flat[t + 1], s.flat[t + 2]], sign = v.map((i) => Math.sign(F(i)))
    if (!where(t / 3) || (sign[0] === sign[1] && sign[1] === sign[2])) { out.tri.push(...v); out.flat.push(...p); out.panel.push(s.panel[t / 3]); continue }
    for (const side of [1, -1]) { const poly: [number, Pt][] = []; for (let k = 0; k < 3; k++) { const a = v[k], b = v[(k + 1) % 3]; if (sign[k] === side) poly.push([a, p[k]]); if (sign[k] !== sign[(k + 1) % 3]) { const q = F(a) / (F(a) - F(b)); poly.push([at(a, b, side), [lerp(p[k][0], p[(k + 1) % 3][0], q), lerp(p[k][1], p[(k + 1) % 3][1], q)]]) } }
      for (let k = 1; k + 1 < poly.length; k++) { for (const [i, q] of [poly[0], poly[k], poly[k + 1]]) { out.tri.push(i); out.flat.push([...q] as Pt) } out.panel.push(s.panel[t / 3]) } } }
  return out
}

/**
 * How long each thread is on the flat, and each pair of points across a fold. Without this the cloth would take the shape it was put on in as its own.
 * A seam between two pieces is as long as its shorter side: the longer side is gathered onto it. A free edge of a run that is `drawn` in is that much shorter than it was cut.
 */
export function threads(s: Sewn) {
  const len = new Map<number, [number, number][]>(), far = new Map<number, number[]>(), N = s.pos.length / 3, key = (a: number, b: number) => Math.min(a, b) * N + Math.max(a, b)
  const pulls = s.panels.map((p) => p.runs.filter((r) => r.drawn !== undefined && r.pts.length > 1)), pull = (p: number, a: Pt, b: Pt) => pulls[p].find((r) => nearestOn(r.pts, a).d < 1e-4 && nearestOn(r.pts, b).d < 1e-4)?.drawn ?? 1
  for (let t = 0; t < s.tri.length; t += 3) for (let k = 0; k < 3; k++) { const a = t + k, b = t + ((k + 1) % 3), q = key(s.tri[a], s.tri[b]), l = len.get(q) ?? []; l.push([dist(s.flat[a], s.flat[b]), s.panel[t / 3]]); len.set(q, l); far.set(q, [...(far.get(q) ?? []), s.tri[t + ((k + 2) % 3)]]) }
  const L = new Map([...len].map(([k, l]) => [k, l.length === 1 ? l[0][0] : l.some((x) => x[1] !== l[0][1]) ? Math.min(...l.map((x) => x[0])) : l.reduce((n, x) => n + x[0], 0) / l.length])), bend = new Map<number, number>()
  for (const [k, v] of far) if (v.length === 2) { const a = Math.floor(k / N), b = k % N, e = L.get(k)!, at = (c: number): Pt => { const p = L.get(key(a, c))!, q = L.get(key(b, c))!, x = (p * p + e * e - q * q) / (2 * e); return [x, Math.sqrt(Math.max(0, p * p - x * x))] }; const p = at(v[0]), q = at(v[1]), w = key(v[0], v[1]); if (!L.has(w)) bend.set(w, Math.hypot(p[0] - q[0], p[1] + q[1])) }
  // drawn in last, so that the folds beside the edge keep the lengths they were cut to
  for (let t = 0; t < s.tri.length; t += 3) if (pulls[s.panel[t / 3]].length) for (let k = 0; k < 3; k++) { const a = t + k, b = t + ((k + 1) % 3), q = key(s.tri[a], s.tri[b]); if (len.get(q)!.length === 1) L.set(q, L.get(q)! * pull(s.panel[t / 3], s.flat[a], s.flat[b])) }
  return (a: number, b: number) => L.get(key(a, b)) ?? bend.get(key(a, b))
}
