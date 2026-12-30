import type { GarmentMesh, Pattern } from './garment.ts'
import type { Pt } from './geom.ts'
import type { Patch } from './library.ts'

/**
 * A pocket that is sewn on to a garment: a small piece of cloth that lies on it and has nothing to do with how it is cut. Every point of it rests on a spot of the cloth below, and goes where that goes.
 * So the solver need not know of it: a garment says where its pockets rest, and `withPockets` makes one mesh of both for whoever draws it.
 */
export interface Rest { t: number; v: [number, number, number]; w: [number, number, number] }
/** `at` is the flat place of each point of the pocket, `tri` its threads, `rim` how it goes round, from the upper corner on the left down and round to the other: there it is sewn on. */
export interface Pocket { /** its piece, among the panels of the pattern */ panel: number; rests: Rest[]; at: Pt[]; tri: number[]; rim: number[] }

const LIFT = 0.003, ROUND = 0.02, ACROSS = 8, CLEAR = 0.01 // metres above the cloth, of the lower corners; threads; and how much cloth has to be seen beside it
/** how far down from its opening each row of points lies, and how wide it is there: its lower corners are round */
const rowsOf = ({ wide, deep }: Patch) => [...Array.from({ length: 7 }, (_, k) => ((deep - ROUND) * k) / 6), ...[0.35, 0.65, 0.87, 1].map((k) => deep - ROUND + ROUND * k)].map((d) => ({ d, half: wide / 2 - ROUND + Math.sqrt(Math.max(0, ROUND ** 2 - Math.max(0, d - deep + ROUND) ** 2)) }))

/** The cloth in front where a pocket can lie, looked up by place. */
function cloth(g: GarmentMesh, p: Pattern, near: number, low: number, high: number) {
  const P = g.positions, l: number[] = []; for (let t = 0; t < g.front.length; t += 3) { const v = [0, 1, 2].map((k) => g.front[t + k]), xs = v.map((a) => P[a * 3]), ys = v.map((a) => P[a * 3 + 1]); if (/^(bodice|skirt|leg)/.test(p.panels[p.panel[t / 3]].key) && Math.max(...ys) > low && Math.min(...ys) < high && Math.max(...xs) > near - 0.2 && Math.min(...xs) < near + 0.2) l.push(t) }
  return (x: number, y: number): (Rest & { p: [number, number, number] }) | undefined => { let best: (Rest & { p: [number, number, number] }) | undefined
    for (const t of l) { const [a, b, c] = [g.front[t], g.front[t + 1], g.front[t + 2]], ax = P[a * 3], ay = P[a * 3 + 1], bx = P[b * 3], by = P[b * 3 + 1], cx = P[c * 3], cy = P[c * 3 + 1], den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy); if (Math.abs(den) < 1e-12) continue
      const u = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / den, v = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / den, w = 1 - u - v; if (u < -1e-6 || v < -1e-6 || w < -1e-6) continue
      const z = u * P[a * 3 + 2] + v * P[b * 3 + 2] + w * P[c * 3 + 2]; if (!best || z > best.p[2]) best = { t: t / 3, v: [a, b, c], w: [u, v, w], p: [x, y, z] } }
    return best }
}
const STEP = 0.004, gone = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

/** How far it may be moved to where there is room, the nearest first: down, and in or out. */
const NEAR = Array.from({ length: 9 }, (_, d) => d / 100).flatMap((down) => Array.from({ length: 8 }, (_, o) => ({ down, out: (o - 2) / 100 }))).sort((a, b) => a.down + Math.abs(a.out) - b.down - Math.abs(b.out))
/** Where each point of a pocket rests, row by row; nothing if it does not fit there. */
type Lay = (g: GarmentMesh, patch: Patch, s: 1 | -1, top: number) => Rest[] | undefined
/** Laid straight on the flat piece that is there, along its threads, as somebody does who sews it on. It has to lie on that one piece, and clear of its darts. */
const onPiece: Lay = (g, patch, s, top) => {
  const p = g.pattern!, G = p.grain, c = cloth(g, p, patch.out * s, top - 0.02, top + 0.02)(patch.out * s, top); if (!c) return
  const of = p.panel[c.t], at = (t: number, k: number): Pt => [G[(t * 3 + k) * 2], G[(t * 3 + k) * 2 + 1]], mid = [0, 1].map((x) => c.w.reduce((n, w, k) => n + w * at(c.t, k)[x], 0)), l = Array.from({ length: g.front.length / 3 }, (_, t) => t).filter((t) => p.panel[t] === of && [0, 1, 2].some((k) => Math.hypot(at(t, k)[0] - mid[0], at(t, k)[1] - mid[1]) < 0.3))
  const find = (x: number, y: number): Rest | undefined => { for (const t of l) { const [a, b, c] = [0, 1, 2].map((k) => at(t, k)), den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]); if (Math.abs(den) < 1e-12) continue; const u = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / den, v = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / den; if (u > -1e-6 && v > -1e-6 && u + v < 1 + 1e-6) return { t, v: [g.front[t * 3], g.front[t * 3 + 1], g.front[t * 3 + 2]], w: [u, v, 1 - u - v] } } }
  const w = patch.wide / 2 + CLEAR; for (const x of [-w, 0, w]) for (const y of [CLEAR, 0, -patch.deep / 3, (-patch.deep * 2) / 3, -patch.deep, -patch.deep - CLEAR]) if (!find(mid[0] + x, mid[1] + y)) return
  const out = rowsOf(patch).flatMap(({ d, half }) => Array.from({ length: ACROSS + 1 }, (_, k) => find(mid[0] + (half * (k - ACROSS / 2) * 2) / ACROSS, mid[1] - d))); return out.every((q) => !!q) ? out : undefined
}
/** Over the seams that are there: measured along the cloth, so that on the round of a hip it is as wide as it is cut. */
const onCloth: Lay = (g, patch, s, top) => {
  const x = patch.out * s, on = cloth(g, g.pattern!, x, top - patch.deep - 0.1, top + 0.05), rests: Rest[] = []; let y = top, from = on(x, y), far = 0; if (!from) return
  /** along the cloth from a place, sideways, until it is as far as each of these */
  const walk = (start: NonNullable<typeof from>, by: number[], way: 1 | -1): (typeof start | undefined)[] => { const out: (typeof start | undefined)[] = []; let a = start, l = 0, k = 0; while (k < by.length) { if (by[k] < 1e-9) { out.push(start); k++; continue } const b = on(a.p[0] + way * STEP, a.p[1]); if (!b) return [...out, undefined]; const d = gone(a.p, b.p); if (d > 0.03) return [...out, undefined]; while (k < by.length && l + d >= by[k]) out.push(on(a.p[0] + (way * STEP * (by[k++] - l)) / d, a.p[1])); l += d; a = b } return out }
  for (const { d, half } of rowsOf(patch)) {
    while (far < d - 1e-9) { const b = on(x, y - Math.min(STEP, d - far)); if (!b) return; far += gone(from.p, b.p); y = b.p[1]; from = b }
    const by = Array.from({ length: ACROSS / 2 + 1 }, (_, k) => (half * k * 2) / ACROSS), [l, r] = ([-1, 1] as const).map((w) => walk(from!, [...by, half + CLEAR], w)); if ([...l, ...r].some((q) => !q) || l.at(-1)!.p[0] * s < 0.004 || r.at(-1)!.p[0] * s < 0.004) return
    rests.push(...[...l.slice(1, -1).toReversed(), ...r.slice(0, -1)].map((q) => ({ t: q!.t, v: q!.v, w: q!.w })))
  }
  return on(x, y - CLEAR) && on(x, top + CLEAR) ? rests : undefined
}

/** The same garment with its pockets on it, as near as there is room to where they are wanted, or why there is none. */
export function pocketed(g: GarmentMesh, patch: Patch, waist: number): GarmentMesh {
  const p = g.pattern; if (!p) return g; const chest = patch.down < 0, rows = rowsOf(patch), sides = patch.both ? ([1, -1] as const) : ([-1] as const)
  for (const lay of chest ? [onPiece] /* on the round of a bust it would come out crooked */ : [onPiece, onCloth]) for (const n of NEAR) {
    const to = { ...patch, out: patch.out + n.out }, rests = sides.map((s) => lay(g, to, s, waist - patch.down - n.down)); if (rests.some((r) => !r)) continue
    const W = ACROSS + 1, H = rows.length, at = rows.flatMap(({ d, half }) => Array.from({ length: W }, (_, k): Pt => [(half * (k - ACROSS / 2) * 2) / ACROSS, -d])), tri: number[] = []; for (let r = 0; r + 1 < H; r++) for (let c = 0; c + 1 < W; c++) { const a = r * W + c; tri.push(a, a + W, a + 1, a + 1, a + W, a + W + 1) }
    const rim = [...Array.from({ length: H }, (_, r) => r * W), ...Array.from({ length: W - 2 }, (_, c) => (H - 1) * W + c + 1), ...Array.from({ length: H }, (_, r) => (H - 1 - r) * W + W - 1)], ends = rim.map((_, k) => k === 0 || k === rim.length - 1)
    const pockets = rests.map((r, i): Pocket => ({ panel: p.panels.length + i, rests: r!, at, tri, rim })), panels = [...p.panels, ...sides.map((s) => ({ key: patch.both ? `${patch.key}.${s > 0 ? 'r' : 'l'}` : patch.key, name: patch.name, lines: [rim.map((k) => at[k])], ends: [ends] }))], made = { ...g, pockets, pattern: { ...p, panels } }
    return { ...made, pattern: { ...made.pattern, marked: placesOf(made) } }
  }
  return { ...g, pattern: { ...p, unsewn: { ...p.unsewn, pocket: chest ? 'There is no room for a pocket between the neck, the arm and the darts. A neckline that is less deep makes some.' : 'There is no room for a pocket there. It needs a little cloth all round it.' } } }
}

/** Where the points of the pockets are, for where the cloth is, and which way they face. `P` and `N` hold those of the cloth, and get theirs after them. */
export function carryPockets(g: GarmentMesh, P: Float32Array, N?: Float32Array) {
  let i = g.positions.length / 3; for (const k of g.pockets ?? []) for (const { v, w } of k.rests) { for (let x = 0; x < 3; x++) { let p = 0, n = 0; for (let j = 0; j < 3; j++) { p += w[j] * P[v[j] * 3 + x]; if (N) n += w[j] * N[v[j] * 3 + x] } P[i * 3 + x] = p + n * LIFT; if (N) N[i * 3 + x] = n } i++ }
}
/** A garment and its pockets as one mesh, for whoever draws it. The solver has the garment alone. */
export function withPockets(g: GarmentMesh): GarmentMesh {
  if (!g.pockets?.length || !g.pattern) return g
  const n = g.positions.length / 3, all = g.pockets.flatMap((k) => k.rests), m = n + all.length, grow = <T extends Float32Array | Uint16Array>(l: T, by: number): T => { const o = new (l.constructor as new (n: number) => T)(m * by); o.set(l); return o }
  const positions = grow(g.positions, 3), uvs = grow(g.uvs, 2), hold = grow(g.hold, 1), skinIndex = grow(g.skinIndex, 4), skinWeight = grow(g.skinWeight, 4), front: number[] = [], grain: number[] = [], panel: number[] = [], seams = [...g.pattern.seams]; let at = n
  for (const k of g.pockets) { k.rests.forEach(({ v, w }, i) => { const one = v[w.indexOf(Math.max(...w))]; for (let x = 0; x < 2; x++) uvs[(at + i) * 2 + x] = w.reduce((s, q, j) => s + q * g.uvs[v[j] * 2 + x], 0); hold[at + i] = g.hold[one]; for (let x = 0; x < 4; x++) { skinIndex[(at + i) * 4 + x] = g.skinIndex[one * 4 + x]; skinWeight[(at + i) * 4 + x] = g.skinWeight[one * 4 + x] } })
    for (const c of k.tri) { front.push(at + c); grain.push(...k.at[c]) } for (let t = 0; t < k.tri.length; t += 3) panel.push(k.panel); k.rim.forEach((c, i) => seams.push([at + c, at + k.rim[(i + 1) % k.rim.length]])); at += k.rests.length }
  carryPockets(g, positions); const cut = g.front.length, join = <T extends Uint32Array | Float32Array | Uint8Array>(a: T, more: number[], where: number): T => { const o = new (a.constructor as new (n: number) => T)(a.length + more.length); o.set(a.subarray(0, where)); o.set(more, where); o.set(a.subarray(where), where + more.length); return o }
  return { ...g, positions, uvs, hold, skinIndex, skinWeight, front: join(g.front, front, cut), pattern: { ...g.pattern, seams, grain: join(g.pattern.grain, grain, cut * 2), panel: join(g.pattern.panel, panel, cut / 3) } }
}

/** Where a pocket goes on each flat piece under it: the way round it, in one stretch for each piece it lies on. */
export function placesOf(g: GarmentMesh): { piece: string; line: Pt[]; only: boolean }[] {
  const p = g.pattern, G = p?.grain; if (!p || !G) return []
  return (g.pockets ?? []).flatMap((k) => { const out: { piece: string; line: Pt[]; only: boolean }[] = []; let last = -1, was: Pt | undefined
    for (const c of [...k.rim, ...Array.from({ length: ACROSS }, (_, i) => ACROSS - 1 - i)]) { const { t, w } = k.rests[c], q: Pt = [0, 1].map((x) => w.reduce((s, v, j) => s + v * G[(t * 3 + j) * 2 + x], 0)) as Pt, of = p.panel[t]; if (of !== last || (was && Math.hypot(q[0] - was[0], q[1] - was[1]) > 0.04)) out.push({ piece: p.panels[of].key, line: [], only: g.pockets!.length === 1 }); out.at(-1)!.line.push(q); last = of; was = q }
    return out.filter((s) => s.line.length > 1) })
}
