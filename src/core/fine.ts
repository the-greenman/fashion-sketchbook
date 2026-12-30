import type { GarmentMesh } from './garment.ts'
import type { Fabric } from './sim.ts'

/**
 * What a solver of finer cloth needs of a sewn garment, and how fine cloth lies on coarse. The same reckoning as `show/simulate.py`, which films it.
 * Everything is told in colours: in one colour no two threads share a point, so a graphics card may do them all at once.
 */
export interface Threads {
  /** pairs of points, the length of each on the flat piece, and how much it gives */
  ends: Uint32Array; rest: Float32Array; gives: Float32Array; /** where each colour starts, and the end */ colours: number[]
  /** two triangles that share an edge: that edge's points, then the two others; the weights that tell how far it is from flat; and how easily it folds */
  folds: Uint32Array; bend: Float32Array; eases: Float32Array; foldColours: number[]
  /** kg of each point, and the cloth it stands for, in square metres */
  mass: Float32Array; span: Float32Array
  /** whether a point is on the rim */
  rim: Uint8Array
  life: number
}

/** Sort things that touch points into colours. */
function coloured(items: Uint32Array, per: number, points: number) {
  const used = new Array<bigint>(points).fill(0n), n = items.length / per, of = new Uint32Array(n); let most = 0
  for (let k = 0; k < n; k++) { let m = 0n; for (let j = 0; j < per; j++) m |= used[items[k * per + j]]; let c = 0; while ((m >> BigInt(c)) & 1n) c++; for (let j = 0; j < per; j++) used[items[k * per + j]] |= 1n << BigInt(c); of[k] = c; most = Math.max(most, c + 1) }
  const starts = new Array<number>(most + 1).fill(0); for (const c of of) starts[c + 1]++; for (let c = 0; c < most; c++) starts[c + 1] += starts[c]
  const at = starts.slice(), order = new Uint32Array(n); for (let k = 0; k < n; k++) order[at[of[k]]++] = k
  return { order, starts }
}

/** `fabrics`: one for each panel of its pattern. */
export function threadsOf(g: GarmentMesh, fabrics: Fabric[]): Threads {
  const pat = g.pattern; if (!pat) throw new Error('Only a garment with a pattern has threads.')
  const T = [...g.front, ...g.back], n = g.positions.length / 3, nt = T.length / 3, G = pat.grain, mass = new Float32Array(n), span = new Float32Array(n), area = new Float64Array(nt), rim = new Uint8Array(n), of = (t: number) => fabrics[pat.panel[t]]
  const p = (t: number, k: number) => [G[(t * 3 + k) * 2], G[(t * 3 + k) * 2 + 1]] as const, half = new Map<number, [number, number][]>(); let life = 0, all = 0
  for (let t = 0; t < nt; t++) { const [a, b, c] = [p(t, 0), p(t, 1), p(t, 2)]; area[t] = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2; life += of(t).life * area[t]; all += area[t]
    for (let k = 0; k < 3; k++) { const i = T[t * 3 + k], j = T[t * 3 + ((k + 1) % 3)], key = Math.min(i, j) * n + Math.max(i, j); mass[i] += (area[t] * of(t).weight) / 3; span[i] += area[t] / 3; const l = half.get(key); if (l) l.push([t, k]); else half.set(key, [[t, k]]) } }
  for (let i = 0; i < n; i++) { mass[i] = Math.max(mass[i], 1e-6); span[i] = Math.max(span[i], 1e-7) }
  const ends: number[] = [], rest: number[] = [], gives: number[] = [], folds: number[] = [], bend: number[] = [], eases: number[] = []
  const cot = (c: readonly number[], x: readonly number[], y: readonly number[]) => { const u = [x[0] - c[0], x[1] - c[1]], v = [y[0] - c[0], y[1] - c[1]]; return (u[0] * v[0] + u[1] * v[1]) / Math.max(1e-9, Math.abs(u[0] * v[1] - u[1] * v[0])) }
  for (const [key, ts] of half) { const i = Math.floor(key / n), j = key % n; let l = 0, s = 0
    for (const [t, k] of ts) { const a = p(t, k), b = p(t, (k + 1) % 3); l += Math.hypot(b[0] - a[0], b[1] - a[1]) / ts.length; s += of(t).stretch / ts.length }
    ends.push(i, j); rest.push(l); gives.push(1 / (3000 * (1 - s) ** 2 + 60)); if (ts.length === 1) rim[i] = rim[j] = 1; if (ts.length !== 2) continue
    const [[t, k], [u, m]] = ts, o = T[t * 3 + ((k + 2) % 3)], q = T[u * 3 + ((m + 2) % 3)]; if (o === q) continue
    const at = (t: number, k: number) => { const A = p(t, k), B = p(t, (k + 1) % 3), O = p(t, (k + 2) % 3), a = cot(A, B, O), b = cot(B, A, O); return T[t * 3 + k] === i ? [a, b] : [b, a] }
    const [ai, aj] = at(t, k), [bi, bj] = at(u, m), w = [aj + bj, ai + bi, -(ai + aj), -(bi + bj)].map((v) => Math.max(-12, Math.min(12, v))); w[1] -= w[0] + w[1] + w[2] + w[3]
    const stiff = (of(t).stiffness + of(u).stiffness) / 2, seam = pat.panel[t] !== pat.panel[u] ? 3 : 1; folds.push(i, j, o, q); bend.push(...w); eases.push((area[t] + area[u]) / (3 * 10 ** (-5.6 + 2.2 * stiff) * seam)) }
  const E = Uint32Array.from(ends), F = Uint32Array.from(folds), e = coloured(E, 2, n), f = coloured(F, 4, n), pick = (v: ArrayLike<number>, order: Uint32Array, per: number) => Float32Array.from({ length: order.length * per }, (_, i) => v[order[Math.floor(i / per)] * per + (i % per)])
  return { ends: Uint32Array.from(pick(E, e.order, 2)), rest: pick(rest, e.order, 1), gives: pick(gives, e.order, 1), colours: e.starts, folds: Uint32Array.from(pick(F, f.order, 4)), bend: pick(bend, f.order, 4), eases: pick(eases, f.order, 1), foldColours: f.starts, mass, span, rim, life: life / (all || 1) }
}

/** How many times as long as it was cut the threads are, in cloth as it hangs: the middle one, and one in a hundred. */
export function strained(t: Threads, at: ArrayLike<number>, size = 1) {
  const l = Array.from(t.rest, (r, i) => { const [a, b] = [t.ends[i * 2] * 3, t.ends[i * 2 + 1] * 3]; return (Math.hypot(at[a] - at[b], at[a + 1] - at[b + 1], at[a + 2] - at[b + 2]) * size) / Math.max(r, 1e-6) }).sort((a, b) => a - b); return { middle: l[l.length >> 1], most: l[Math.floor(l.length * 0.99)] }
}

/** How tightly each point is held to the body, in metres it may stray: a waistband firmly, a neckline a little, and 99 for cloth that is free. */
export function holdsOf(g: GarmentMesh, hangs: boolean, rim: Uint8Array): Float32Array {
  const n = g.hold.length, P = g.positions, out = new Float32Array(n).fill(99); let top = -9; for (let i = 0; i < n; i++) top = Math.max(top, P[i * 3 + 1])
  const near: number[] = []
  for (let i = 0; i < n; i++) { const y = P[i * 3 + 1], h = g.hold[i]; if (hangs) { if (y > top - 0.03) out[i] = Math.min(h, 0.008) } else if (rim[i] && Number.isFinite(h) && y >= top - 0.16) { out[i] = h * 1.5 + 0.004; near.push(i) } }
  if (near.length) for (let i = 0; i < n; i++) { if (out[i] < 50) continue; let d = 9, best = 0; for (const j of near) { const e = Math.hypot(P[i * 3] - P[j * 3], P[i * 3 + 1] - P[j * 3 + 1], P[i * 3 + 2] - P[j * 3 + 2]); if (e < d) { d = e; best = j } } if (d < 0.035) out[i] = out[best] + d * 0.6 }
  return out
}

/** Where each point of the fine garment lies on the coarse one: three of its points, and how much of each. They are cut to the same pieces, so it is looked up on the table, where both lie flat. */
export interface Laid { v: Uint32Array; w: Float32Array }
export function laidOn(coarse: GarmentMesh, fine: GarmentMesh): Laid {
  const C = coarse.pattern!, F = fine.pattern!, CT = [...coarse.front, ...coarse.back], FT = [...fine.front, ...fine.back], n = fine.positions.length / 3, v = new Uint32Array(n * 3), w = new Float32Array(n * 3), done = new Uint8Array(n), CELL = 0.05
  const same = F.panels.map((p) => C.panels.findIndex((q) => q.key === p.key)), cells = new Map<string, number[]>(), key = (p: number, x: number, y: number) => `${p},${x},${y}`, c = (x: number) => Math.floor(x / CELL)
  for (let t = 0; t < CT.length / 3; t++) { const g = [...C.grain.subarray(t * 6, t * 6 + 6)], xs = [g[0], g[2], g[4]], ys = [g[1], g[3], g[5]]; for (let x = c(Math.min(...xs)); x <= c(Math.max(...xs)); x++) for (let y = c(Math.min(...ys)); y <= c(Math.max(...ys)); y++) { const k = key(C.panel[t], x, y), l = cells.get(k); if (l) l.push(t); else cells.set(k, [t]) } }
  for (let t = 0; t < FT.length / 3; t++) for (let k = 0; k < 3; k++) { const i = FT[t * 3 + k]; if (done[i]) continue; const x = F.grain[(t * 3 + k) * 2], y = F.grain[(t * 3 + k) * 2 + 1], panel = same[F.panel[t]]; if (panel < 0) throw new Error(`No piece ${F.panels[F.panel[t]].key} in the other garment`)
    let best = -1, off = 1e9, W = [0, 0, 0]
    for (let r = 0; r < 4 && off > 1e-4; r++) for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) { if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue; for (const s of cells.get(key(panel, c(x) + dx, c(y) + dy)) ?? []) { const [ax, ay, bx, by, cx, cy] = C.grain.subarray(s * 6, s * 6 + 6), D = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax); if (Math.abs(D) < 1e-10) continue
      const b = ((x - ax) * (cy - ay) - (y - ay) * (cx - ax)) / D, d = ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / D, a = 1 - b - d, out = Math.max(0, -a, -b, -d); if (out < off) { off = out; best = s; W = [a, b, d] } } }
    if (best < 0) throw new Error('A point of the fine cloth lies on none of the coarse'); const sum = W.map((q) => Math.max(-0.5, Math.min(1.5, q))), all = sum[0] + sum[1] + sum[2]; for (let q = 0; q < 3; q++) { v[i * 3 + q] = CT[best * 3 + q]; w[i * 3 + q] = sum[q] / all } done[i] = 1 }
  return { v, w }
}
/** The fine cloth carried by the coarse. */
export function carriedBy(l: Laid, coarse: ArrayLike<number>, out: Float32Array) { for (let i = 0; i < out.length; i += 3) { const [a, b, c] = [l.v[i] * 3, l.v[i + 1] * 3, l.v[i + 2] * 3], [p, q, r] = [l.w[i], l.w[i + 1], l.w[i + 2]]; for (let k = 0; k < 3; k++) out[i + k] = coarse[a + k] * p + coarse[b + k] * q + coarse[c + k] * r } return out }

/** Cloth that was solved beforehand for one round of a walk, as she sees it herself: from where she is, and the way she faces. Kept to a tenth of a millimetre. */
export class Round {
  constructor(readonly frames: Int16Array[], readonly seconds: number) {}
  static readonly STEP = 1e-4
  /** The cloth `t` seconds into the round, mixed into `out` by `share`. */
  at(t: number, out: Float32Array, share = 1) { const n = this.frames.length, f = ((((t / this.seconds) % 1) + 1) % 1) * n, i = Math.floor(f) % n, u = f - Math.floor(f), A = this.frames[i], B = this.frames[(i + 1) % n], a = (1 - u) * Round.STEP * share, b = u * Round.STEP * share, k = 1 - share; for (let j = 0; j < out.length; j++) out[j] = out[j] * k + A[j] * a + B[j] * b; return out }
}
/** Close it: over its last moments the round goes over into what came just before its first. `before` are those moments, the last one right before the first frame. */
export function closed(frames: Int16Array[], before: Int16Array[], seconds: number): Round {
  const n = before.length; before.forEach((b, j) => { const f = frames[frames.length - n + j], u = (j + 1) / n, s = u * u * (3 - 2 * u); for (let i = 0; i < f.length; i++) f[i] = Math.round(f[i] * (1 - s) + b[i] * s) }); return new Round(frames, seconds)
}
