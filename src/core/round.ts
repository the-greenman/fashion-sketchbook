import type { GarmentMesh } from './garment.ts'

/**
 * Where each thread of a sewn garment is on the way round: round the body, round an arm, round a leg. A picture that goes all round is laid along the cloth by this,
 * and not onto it from the front, where it would be drawn out at the sides.
 */
export interface Round {
  /** which tube a thread is on: 0 the body, then the arms, then the legs below the fork */ tube: Uint8Array
  /** the share of the way round of each corner of a thread, 0 at the middle of the front and on towards the left arm of the figure. The three are near each other: they may run below 0 or over 1. */ at(thread: number): [number, number, number]
  /** how high each corner of a thread is, in metres above the floor. On an arm it is measured along the sleeve from its cuff, so a ring there is square to the arm. */ high(thread: number): [number, number, number]
  /** how far it is round a tube at a height, in metres of cloth */ girth(tube: number, y: number): number
}
const STEP = 0.01, BINS = 72, TURN = Math.PI * 2, tubeOf = (key: string) => { const s = /\.(r|l)(?=\/|$)/.exec(key)?.[1]; return key.startsWith('sleeve') ? (s === 'l' ? 2 : 1) : key.startsWith('leg') ? (s === 'l' ? 4 : 3) : 0 }
interface Level { x: number; z: number; /** the share of the way round at the start of each of the bins, and 1 at the end */ share: number[]; long: number }

export function roundOf(m: Pick<GarmentMesh, 'positions' | 'front' | 'back' | 'pattern'>): Round | undefined {
  const g = m.pattern; if (!g) return; const P = m.positions, tri = [...m.front, ...m.back], n = tri.length / 3, of = g.panels.map((p) => tubeOf(p.key)), tube = new Uint8Array(n), legs = new Uint8Array(P.length / 3)
  for (let t = 0; t < n; t++) { tube[t] = of[g.panel[t]]; for (let k = 0; k < 3; k++) if (tube[t] > 2) legs[tri[t * 3 + k]] |= tube[t] - 2 }
  let fork = Infinity; legs.forEach((on, v) => { if (on === 3) fork = Math.min(fork, P[v * 3 + 1]) }) // where the two legs meet, both are one way round
  for (let t = 0; t < n; t++) if (tube[t] > 2 && (P[tri[t * 3] * 3 + 1] + P[tri[t * 3 + 1] * 3 + 1] + P[tri[t * 3 + 2] * 3 + 1]) / 3 > fork) tube[t] = 0
  // where each corner is: across, up, and to the front. A sleeve is stood upright on its cuff.
  const Q = new Float64Array(n * 9); for (let t = 0; t < n * 3; t++) for (let i = 0; i < 3; i++) Q[t * 3 + i] = P[tri[t] * 3 + i]
  for (const arm of [1, 2]) { const l = [...Array(n * 3).keys()].filter((c) => tube[Math.floor(c / 3)] === arm); if (!l.length) continue
    const up = l.map((c) => g.grain[c * 2 + 1]), low = up.reduce((a, b) => Math.min(a, b)), top = up.reduce((a, b) => Math.max(a, b)), mid = (on: number[]) => [0, 1].map((i) => on.reduce((s, c) => s + P[tri[c] * 3 + i], 0) / on.length), cuff = mid(l.filter((c) => g.grain[c * 2 + 1] < low + (top - low) * 0.1)), head = mid(l.filter((c) => g.grain[c * 2 + 1] > low + (top - low) * 0.6)), d = Math.hypot(head[0] - cuff[0], head[1] - cuff[1]) || 1, ax = (head[0] - cuff[0]) / d, ay = (head[1] - cuff[1]) / d
    l.forEach((c, i) => { const x = P[tri[c] * 3] - cuff[0], y = P[tri[c] * 3 + 1] - cuff[1]; Q[c * 3] = x * ay - y * ax; Q[c * 3 + 1] = cuff[1] + up[i] - low }) }
  // each tube cut across at every height: the pieces of thread there, as [middle x, z, length]
  const cuts = Array.from({ length: 5 }, () => new Map<number, number[][]>())
  for (let t = 0; t < n; t++) {
    const c = [0, 1, 2].map((k) => (t * 3 + k) * 3), ys = c.map((i) => Q[i + 1]), lo = Math.ceil(Math.min(...ys) / STEP), hi = Math.floor(Math.max(...ys) / STEP)
    for (let h = lo; h <= hi; h++) { const y = h * STEP + 1e-7, ends: number[][] = []; for (let k = 0; k < 3; k++) { const a = c[k], b = c[(k + 1) % 3], p = Q[a + 1], q = Q[b + 1]; if (p > y !== q > y) { const u = (y - p) / (q - p); ends.push([Q[a] + (Q[b] - Q[a]) * u, Q[a + 2] + (Q[b + 2] - Q[a + 2]) * u]) } }
      if (ends.length === 2) { const [a, b] = ends, at = cuts[tube[t]], l = at.get(h) ?? []; l.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.hypot(a[0] - b[0], a[1] - b[1])]); at.set(h, l) } }
  }
  // Only a height where the cloth goes nearly all the way round says how long the way is. Above a slanted hem, under a neck or an armhole, the nearest such height does.
  const levels = cuts.map((at) => { const out = new Map<number, Level>(); let best: [number, Level] | undefined
    for (const [h, l] of at) { const all = l.reduce((s, q) => s + q[2], 0); if (all < 0.02) continue; const x = l.reduce((s, q) => s + q[0] * q[2], 0) / all, z = l.reduce((s, q) => s + q[1] * q[2], 0) / all, bins = new Array<number>(BINS).fill(0), r = l.reduce((s, q) => s + Math.hypot(q[0] - x, q[1] - z) * q[2], 0) / all
      for (const q of l) bins[Math.floor(((Math.atan2(q[0] - x, q[1] - z) / TURN + 1) % 1) * BINS) % BINS] += q[2]
      const full = bins.filter((b, i) => b || bins[(i + 1) % BINS] || bins[(i + BINS - 1) % BINS]).length / BINS, level = (): Level => { const s = bins.map((b, i) => (bins[(i + BINS - 1) % BINS] + b + bins[(i + 1) % BINS]) / 3 || (r * TURN) / BINS), long = s.reduce((a, b) => a + b, 0), share = [0]; for (const b of s) share.push(share.at(-1)! + b / long); return { x, z, share, long } }
      if (full >= 0.85) out.set(h, level()); if (!best || full > best[0]) best = [full, level()] }
    if (!out.size && best) out.set(0, best[1]); return [...out].sort((a, b) => a[0] - b[0]) })
  const level = (k: number, y: number): [Level, Level, number] | undefined => { const l = levels[k]; if (!l.length) return; const h = y / STEP, i = l.findIndex(([q]) => q >= h); if (i === 0) return [l[0][1], l[0][1], 0]; if (i < 0) return [l.at(-1)![1], l.at(-1)![1], 0]; return [l[i - 1][1], l[i][1], (h - l[i - 1][0]) / (l[i][0] - l[i - 1][0])] }
  const near = (s: number, to: number) => s - Math.round(s - to), one = (l: Level, x: number, z: number) => { const a = ((Math.atan2(x - l.x, z - l.z) / TURN + 1) % 1) * BINS, i = Math.min(BINS - 1, Math.floor(a)); return l.share[i] + (l.share[i + 1] - l.share[i]) * (a - i) }
  const share = (k: number, v: number) => { const l = level(k, Q[v * 3 + 1]); if (!l) return 0; const [a, b, t] = l, s = one(a, Q[v * 3], Q[v * 3 + 2]); return s + (near(one(b, Q[v * 3], Q[v * 3 + 2]), s) - s) * t }
  const S = new Float64Array(n * 3), H = new Float64Array(n * 3); for (let t = 0; t < n; t++) { const a = share(tube[t], t * 3); for (let k = 0; k < 3; k++) { S[t * 3 + k] = k ? near(share(tube[t], t * 3 + k), a) : a; H[t * 3 + k] = Q[(t * 3 + k) * 3 + 1] } }
  // On one flat piece the way round runs on without a jump, and evenly: what each thread says by itself is off by a little, which would put a kink in a picture at every thread.
  const at = (c: number) => `${Math.round(g.grain[c * 2] * 2e4)},${Math.round(g.grain[c * 2 + 1] * 2e4)}`
  g.panels.forEach((_, p) => { for (const k of new Set(tube)) { const own = [...Array(n).keys()].filter((t) => g.panel[t] === p && tube[t] === k), by = new Map<string, number[]>(); if (own.length < 12) continue
    for (const t of own) for (let i = 0; i < 3; i++) { const q = at(t * 3 + i); by.set(q, [...(by.get(q) ?? []), t * 3 + i]) }
    const seen = new Set<number>(); let whole = true; for (const first of own) { if (seen.has(first)) continue; if (seen.size) whole = false; seen.add(first); const todo = [first]; for (let t; (t = todo.pop()) !== undefined; ) for (let i = 0; i < 3; i++) for (const c of by.get(at(t * 3 + i))!) { const u = Math.floor(c / 3); if (seen.has(u)) continue; seen.add(u); const d = Math.round(S[t * 3 + i] - S[c]); for (let e = 0; e < 3; e++) S[u * 3 + e] += d; todo.push(u) } }
    if (!whole) continue; const l = own.flatMap((t) => [t * 3, t * 3 + 1, t * 3 + 2]), long = levels[k].reduce((m, [, q]) => Math.max(m, q.long), 0); evened(l, g.grain, S, 0.02 / (long || 1)); evened(l, g.grain, H, 0.02) } })
  const three = (l: Float64Array, t: number): [number, number, number] => [l[t * 3], l[t * 3 + 1], l[t * 3 + 2]]
  return { tube, girth: (k, y) => { const l = level(k, y); return l ? l[0].long + (l[1].long - l[0].long) * l[2] : 0 }, at: (t) => three(S, t), high: (t) => three(H, t) }
}
/** Puts what the corners say on one smooth sheet over the flat piece, of the third degree, unless more than a few of them are further off it than `most`. */
function evened(l: number[], grain: ArrayLike<number>, says: Float64Array, most: number) {
  const xs = l.map((c) => grain[c * 2]), ys = l.map((c) => grain[c * 2 + 1]), lo = (v: number[]) => v.reduce((a, b) => Math.min(a, b)), hi = (v: number[]) => v.reduce((a, b) => Math.max(a, b)), x0 = (lo(xs) + hi(xs)) / 2, y0 = (lo(ys) + hi(ys)) / 2, r = Math.max(hi(xs) - lo(xs), hi(ys) - lo(ys)) / 2 || 1
  const terms = l.map((_, i) => { const x = (xs[i] - x0) / r, y = (ys[i] - y0) / r; return [1, x, y, x * x, x * y, y * y, x * x * x, x * x * y, x * y * y, y * y * y] }), N = 10, A = Array.from({ length: N }, () => new Array<number>(N + 1).fill(0))
  terms.forEach((t, i) => { for (let a = 0; a < N; a++) { for (let b = 0; b < N; b++) A[a][b] += t[a] * t[b]; A[a][N] += t[a] * says[l[i]] } }); for (let a = 0; a < N; a++) A[a][a] += 1e-7 * l.length
  for (let a = 0; a < N; a++) { let p = a; for (let b = a + 1; b < N; b++) if (Math.abs(A[b][a]) > Math.abs(A[p][a])) p = b; [A[a], A[p]] = [A[p], A[a]]; if (Math.abs(A[a][a]) < 1e-12) return; for (let b = 0; b < N; b++) if (b !== a) { const f = A[b][a] / A[a][a]; for (let c = a; c <= N; c++) A[b][c] -= f * A[a][c] } }
  const out = terms.map((t) => t.reduce((s, q, a) => s + (q * A[a][N]) / A[a][a], 0)); const off = out.map((v, i) => Math.abs(v - says[l[i]])).sort((a, b) => a - b); if (off[Math.floor(off.length * 0.95)] <= most && off.at(-1)! <= most * 3) out.forEach((v, i) => { says[l[i]] = v })
}
/** How many pictures of a width go round, in whole ones: a last one is never cut off. */
export const manyRound = (girth: number, wide: number) => Math.max(1, Math.round(girth / wide))
