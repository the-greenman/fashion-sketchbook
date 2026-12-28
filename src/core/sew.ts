import Delaunator from 'delaunator'
import Constrainautor from '@kninnug/constrainautor'
import { area, dist, inside, type Pt } from './geom.ts'
import type { V3 } from './figure.ts'

/** A flat piece of cloth. Its edge is a chain of runs, counter-clockwise. Points anywhere that carry the same id are sewn together. */
export interface Run { pts: Pt[]; ids?: string[] }
export interface Panel { /** what it is called in saved work: the same however the pattern is refined. A piece with a twin ends in `.l` or `.r`. */ key: string; name: string; side: 'front' | 'back'; /** its right side faces the other way when it is put on */ turned?: true; /** it goes round this arm, not the trunk: 1 where x is positive */ arm?: 1 | -1; runs: Run[]; /** where a flat point goes on the body */ place: (p: Pt) => V3 }
/** The sewn garment, and the flat panel every thread of it was cut from. */
export interface Sewn { pos: number[]; tri: number[]; /** flat place of each corner of each triangle */ flat: Pt[]; panel: number[]; panels: Panel[]; seams: [number, number][] }
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t

export function sew(panels: Panel[], h: number): Sewn {
  const parent: number[] = [], P: V3[] = [], find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i]))), ids = new Map<string, number>(), tri: number[] = [], flat: Pt[] = [], panel: number[] = [], seams: [number, number][] = []
  panels.forEach((pc, pi) => {
    const pts: Pt[] = [], tags: string[][] = []; for (const r of pc.runs) r.pts.forEach((p, i) => { const last = pts.length - 1; if (last >= 0 && dist(pts[last], p) < 1e-6) { if (r.ids) tags[last].push(r.ids[i]); return } pts.push(p); tags.push(r.ids ? [r.ids[i]] : []) })
    if (dist(pts[0], pts.at(-1)!) < 1e-6) { tags[0].push(...tags.pop()!); pts.pop() }
    const nb = pts.length, rim = pts.slice(), xs = rim.map((p) => p[0]), ys = rim.map((p) => p[1]); if (area(rim) < 0) throw new Error(pc.name + ' runs the wrong way')
    for (let y = Math.min(...ys), row = 0; y < Math.max(...ys); y += h * 0.866, row++) for (let x = Math.floor(Math.min(...xs) / h) * h + (row % 2) * h * 0.5; x < Math.max(...xs); x += h) if (inside(rim, x, y) && rim.every((p) => dist(p, [x, y]) > h * 0.6)) pts.push([x, y])
    const X = (a: Pt, b: Pt, c: Pt) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); for (let i = 0; i < nb; i++) for (let j = i + 2; j < nb; j++) { if (!i && j === nb - 1) continue; const [a, b, c, d] = [rim[i], rim[i + 1], rim[j], rim[(j + 1) % nb]]; if (X(a, b, c) * X(a, b, d) < 0 && X(c, d, a) * X(c, d, b) < 0) throw new Error(`${pc.name} crosses itself at ${a} (${tags[i]}) and ${c} (${tags[j]})`) }
    const del = Delaunator.from(pts); new Constrainautor(del, rim.map((_, i) => [i, (i + 1) % nb]) as [number, number][])
    const base = P.length; pts.forEach((p, i) => { P.push(pc.place(p)); parent.push(base + i); for (const id of tags[i] ?? []) { const o = ids.get(id); if (o === undefined) ids.set(id, base + i); else parent[find(base + i)] = find(o) } })
    for (let i = 0; i < nb; i++) { const j = (i + 1) % nb; if (tags[i].some((x) => tags[j].some((y) => x.replace(/\d+$/, '') === y.replace(/\d+$/, '')))) seams.push([base + i, base + j]) }
    for (let t = 0; t < del.triangles.length; t += 3) { let [a, b, c] = del.triangles.slice(t, t + 3); if (!inside(rim, (pts[a][0] + pts[b][0] + pts[c][0]) / 3, (pts[a][1] + pts[b][1] + pts[c][1]) / 3)) continue; const s = area([pts[a], pts[b], pts[c]]); if (Math.abs(s) < 1e-9) continue; if (s < 0 !== !!pc.turned) [b, c] = [c, b]; tri.push(base + a, base + b, base + c); flat.push(pts[a], pts[b], pts[c]); panel.push(pi) }
  })
  const to = new Map<number, number>(), sum: number[][] = []; const id = (i: number) => { const r = find(i); let k = to.get(r); if (k === undefined) { k = to.size; to.set(r, k); sum.push([0, 0, 0, 0]) } return k }
  P.forEach((p, i) => { const s = sum[id(i)]; p.forEach((v, k) => (s[k] += v)); s[3]++ })
  return { pos: sum.flatMap((s) => [s[0] / s[3], s[1] / s[3], s[2] / s[3]]), tri: tri.map(id), flat, panel, panels, seams: seams.map(([a, b]) => [id(a), id(b)]) }
}

/** Cut along a line drawn across the sewn garment: `f` > 0 stays. New points land on the line, so the edge is as smooth as the line is. */
export function trim(s: Sewn, f: (v: number, panel: number) => number, h: number): Sewn {
  const n = s.pos.length / 3, F = new Float64Array(n).fill(NaN); s.tri.forEach((v, i) => { if (Number.isNaN(F[v])) F[v] = f(v, s.panel[(i / 3) | 0]) })
  const pos = [...s.pos], flat = s.flat.map((p) => [...p] as Pt), onSeam = new Set(s.seams.flat()), corners = new Map<number, number[]>(); s.tri.forEach((v, i) => { const l = corners.get(v); if (l) l.push(i); else corners.set(v, [i]) })
  // points almost on the line are moved onto it, or the cut would leave slivers
  for (let v = 0; v < n; v++) if (Math.abs(F[v]) < h * 0.3) { if (!onSeam.has(v)) { let gx = 0, gy = 0, k = 0; const c0 = corners.get(v)!; const J: number[][] = []
      for (const c of c0) { const t = c - (c % 3), [A, B, C] = [flat[t], flat[t + 1], flat[t + 2]], [a, b, d] = [s.tri[t], s.tri[t + 1], s.tri[t + 2]], den = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]); if (Math.abs(den) < 1e-9) continue
        const grad = (q: (i: number) => number) => { const u = q(b) - q(a), w = q(d) - q(a); return [(u * (C[1] - A[1]) - w * (B[1] - A[1])) / den, (w * (B[0] - A[0]) - u * (C[0] - A[0])) / den] }; const g = grad((i) => F[i]); gx += g[0]; gy += g[1]; k++; J.push([0, 1, 2].flatMap((x) => grad((i) => s.pos[i * 3 + x]))) }
      gx /= k; gy /= k; const l = gx * gx + gy * gy; if (l > 0.05) { let dx = (-F[v] * gx) / l, dy = (-F[v] * gy) / l; const m = Math.hypot(dx, dy); if (m > h * 0.4) { dx *= (h * 0.4) / m; dy *= (h * 0.4) / m } for (const c of c0) { flat[c][0] += dx; flat[c][1] += dy } for (let x = 0; x < 3; x++) pos[v * 3 + x] += J.reduce((q, j) => q + j[x * 2] * dx + j[x * 2 + 1] * dy, 0) / J.length } } F[v] = 0 }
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
export function evenCut(s: Sewn, above: number) {
  const beside = new Map<number, number[]>(), once = new Map<string, [number, number]>(), sewn = new Set(s.seams.flat()), corners = new Map<number, number[]>()
  for (let t = 0; t < s.tri.length; t++) { const a = s.tri[t], b = s.tri[t % 3 === 2 ? t - 2 : t + 1], k = `${Math.min(a, b)},${Math.max(a, b)}`; if (!once.delete(k)) once.set(k, [a, b]); corners.set(a, [...(corners.get(a) ?? []), t]) }
  for (const [a, b] of once.values()) for (const [i, j] of [[a, b], [b, a]]) beside.set(i, [...(beside.get(i) ?? []), j])
  const spot = (v: number, p: number) => { const c = corners.get(v)!.find((t) => s.panel[(t / 3) | 0] === p); return c === undefined ? undefined : s.flat[c] }
  for (let k = 0; k < 8; k++) for (const [v, near] of beside) if (near.length === 2 && !sewn.has(v) && s.pos[v * 3 + 1] > above) {
    const p = s.panel[(corners.get(v)![0] / 3) | 0]; if (s.panels[p].arm) continue; const [a, b, me] = [spot(near[0], p), spot(near[1], p), spot(v, p)!]; if (!a || !b) continue
    const dx = (a[0] + b[0]) / 4 - me[0] / 2, dy = (a[1] + b[1]) / 4 - me[1] / 2; for (const c of corners.get(v)!) s.flat[c] = [s.flat[c][0] + dx, s.flat[c][1] + dy]
    for (let x = 0; x < 3; x++) s.pos[v * 3 + x] += (s.pos[near[0] * 3 + x] + s.pos[near[1] * 3 + x]) / 4 - s.pos[v * 3 + x] / 2
  }
}

/** Each flat panel as it is after cutting, as closed lines. */
export const outlinesOf = (s: Sewn): { key: string; name: string; lines: Pt[][] }[] => s.panels.map((panel, p) => {
  const once = new Map<string, [Pt, Pt]>(), k = (q: Pt) => q.map((v) => Math.round(v * 1e5)).join()
  s.panel.forEach((q, t) => { if (q !== p) return; for (let i = 0; i < 3; i++) { const a = s.flat[t * 3 + i], b = s.flat[t * 3 + ((i + 1) % 3)]; if (!once.delete(`${k(b)}|${k(a)}`)) once.set(`${k(a)}|${k(b)}`, [a, b]) } })
  const next = new Map([...once.values()].map(([a, b]) => [k(a), [a, b]])), lines: Pt[][] = []
  while (next.size) { let [at] = next.keys(); const l: Pt[] = []; while (next.has(at)) { const [a, b] = next.get(at)!; next.delete(at); l.push(a); at = k(b) } if (l.length > 3) lines.push(l) }
  return { key: panel.key, name: panel.name, lines }
})

/** How long each thread is on the flat, and each pair of points across a fold. Without this the cloth would take the shape it was put on in as its own. */
export function threads(s: Sewn) {
  const len = new Map<number, [number, number]>(), far = new Map<number, number[]>(), N = s.pos.length / 3, key = (a: number, b: number) => Math.min(a, b) * N + Math.max(a, b)
  for (let t = 0; t < s.tri.length; t += 3) for (let k = 0; k < 3; k++) { const a = t + k, b = t + ((k + 1) % 3), q = key(s.tri[a], s.tri[b]), l = len.get(q) ?? [0, 0]; l[0] += dist(s.flat[a], s.flat[b]); l[1]++; len.set(q, l); far.set(q, [...(far.get(q) ?? []), s.tri[t + ((k + 2) % 3)]]) }
  const L = new Map([...len].map(([k, [d, n]]) => [k, d / n])), bend = new Map<number, number>()
  for (const [k, v] of far) if (v.length === 2) { const a = Math.floor(k / N), b = k % N, e = L.get(k)!, at = (c: number): Pt => { const p = L.get(key(a, c))!, q = L.get(key(b, c))!, x = (p * p + e * e - q * q) / (2 * e); return [x, Math.sqrt(Math.max(0, p * p - x * x))] }; const p = at(v[0]), q = at(v[1]), w = key(v[0], v[1]); if (!L.has(w)) bend.set(w, Math.hypot(p[0] - q[0], p[1] + q[1])) }
  return (a: number, b: number) => L.get(key(a, b)) ?? bend.get(key(a, b))
}
