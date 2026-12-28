import type { Figure } from './figure.ts'
import type { GarmentMesh } from './garment.ts'
import { dist, type Pt } from './geom.ts'
import type { BoneMatrices, ClothSim, Fabric } from './sim.ts'

/**
 * A fitting, in numbers: how a garment hangs on the figure, measured as a dressmaker would with a tape. Metres throughout.
 * It is hung by itself on the bare figure, standing still, so the same garment is always told the same.
 */
export interface Level { at: string; y: number; /** which leg, where there is one for each */ half?: 'left' | 'right'; /** the tape round the body */ body: number; /** the cloth there, as it was cut */ cut: number; /** and as it hangs */ hung: number; /** the tape round the cloth: it goes straight across its folds */ round: number; /** the cloth does not go all the way round here: an opening, a slit */ open?: true }
export interface SeamFit { a: string; b: string; /** the two edges as cut */ long: [number, number] }
export interface PieceFit { key: string; name: string; /** how much longer the cloth is than it was cut, where the piece is pulled most, and how high on the figure that is: 0.05 is a twentieth */ across: Pull; down: Pull }
export interface Pull { by: number; y: number }
export interface Fitting { levels: Level[]; seams: SeamFit[]; pieces: PieceFit[]; /** how far the top came down from where it was cut to lie. Not known of what hangs from the shoulders, which is kept from falling off */ slipped?: number; /** how high the lowest cloth hangs, on each side of the figure */ hem: { front: number; back: number; left: number; right: number }; /** where the hem was cut to end */ hemCut: number; /** false: it was still moving when it was measured */ still: boolean }

/** how far a bodice may settle from where it was put */
const ROOM = 0.08
const STEPS = 180, tape = (P: Pt[]) => { // straight across a hollow
  const q = P.toSorted((a, b) => a[0] - b[0] || a[1] - b[1]), half = (l: Pt[]) => { const h: Pt[] = []; for (const p of l) { while (h.length > 1 && (h.at(-1)![0] - h.at(-2)![0]) * (p[1] - h.at(-2)![1]) - (h.at(-1)![1] - h.at(-2)![1]) * (p[0] - h.at(-2)![0]) <= 0) h.pop(); h.push(p) } return h.slice(0, -1) }
  const h = [...half(q), ...half(q.toReversed())]; return h.reduce((s, p, i) => s + dist(p, h[(i + 1) % h.length]), 0)
}
/** The body in level slices: torso and legs, arms left off. */
function slicer(fig: Figure) {
  const P = fig.positions, I = fig.index, part = (v: number) => { let k = v * 4; for (let j = 1; j < 4; j++) if (fig.skinWeight[v * 4 + j] > fig.skinWeight[k]) k = v * 4 + j; return fig.bones[fig.skinIndex[k]].part }
  const own = Array.from({ length: I.length / 3 }, (_, t) => t * 3).filter((t) => [0, 1, 2].every((k) => ['torso', 'leg'].includes(part(I[t + k]))))
  return (y: number, side = 0): Pt[] => own.flatMap((t) => [0, 1, 2].flatMap((k): Pt[] => { const a = I[t + k] * 3, b = I[t + ((k + 1) % 3)] * 3, d = P[b + 1] - P[a + 1], w = (y - P[a + 1]) / d; if (!(w >= 0 && w <= 1)) return []; const x = P[a] + (P[b] - P[a]) * w; return side && x * side < 0 ? [] : [[x, P[a + 2] + (P[b + 2] - P[a + 2]) * w]] }))
}
/** Where a tape is laid: the fullest and the narrowest of this very figure. */
export function places(fig: Figure) {
  const at = slicer(fig), bone = (n: string) => fig.bones.find((b) => b.name === n)!, fork = bone('thigh_l').a[1], knee = bone('calf_l').a[1], under = bone('upperarm_l').a[1] - 0.15 /* below any armhole */
  const best = (from: number, to: number, sign: number) => { let y = from, v = -Infinity; for (let h = from; h <= to; h += 0.01) { const g = sign * tape(at(h)); if (g > v) { v = g; y = h } } return y }
  const waist = best(fork + 0.08, under - 0.05, -1); return { at, list: [['chest', best(waist + 0.08, under, 1)], ['waist', waist], ['hips', best(fork - 0.08, waist - 0.05, 1)], ['thighs', (fork + knee) / 2 + 0.05], ['knees', knee], ['calves', knee - 0.15]] as [string, number][] }
}

/** Measure a garment that has hung. `now` is where its points came to lie. */
export function measure(g: GarmentMesh, now: Float32Array, fig: Figure): Omit<Fitting, 'still'> {
  const pat = g.pattern!, T = [...g.front, ...g.back], G = pat.grain, arm = pat.panels.map((p) => p.key.startsWith('sleeve')), leg = pat.panels.map((p) => (!p.key.startsWith('leg') ? 0 : p.key.endsWith('.r') ? 1 : -1)), flat = (c: number): Pt => [G[c * 2], G[c * 2 + 1]], key = (a: number, b: number) => (a < b ? `${a},${b}` : `${b},${a}`)
  const edges = new Map<string, { t: number; a: number; b: number }[]>(); for (let c = 0; c < T.length; c++) { const d = c % 3 === 2 ? c - 2 : c + 1, k = key(T[c], T[d]); edges.set(k, [...(edges.get(k) ?? []), { t: Math.floor(c / 3), a: c, b: d }]) }
  const Y = (v: number) => now[v * 3 + 1], body = places(fig)
  const level = (at: string, y: number, side = 0): Level | undefined => {
    let cut = 0, hung = 0, open = false as boolean; const ring: Pt[] = []
    for (let t = 0; t < T.length; t += 3) {
      if (arm[pat.panel[t / 3]]) continue; const v = [T[t], T[t + 1], T[t + 2]]; if (side && leg[pat.panel[t / 3]] !== side) continue
      const hit = [0, 1, 2].flatMap((k) => { const l = (k + 1) % 3, a = v[k], b = v[l]; if (Y(a) > y === Y(b) > y) return []; const w = (y - Y(a)) / (Y(b) - Y(a)), f = flat(t + k), h = flat(t + l); if (edges.get(key(a, b))!.length === 1) open = true; return [{ p: [now[a * 3] + (now[b * 3] - now[a * 3]) * w, now[a * 3 + 2] + (now[b * 3 + 2] - now[a * 3 + 2]) * w] as Pt, f: [f[0] + (h[0] - f[0]) * w, f[1] + (h[1] - f[1]) * w] as Pt }] })
      if (hit.length === 2) { hung += dist(hit[0].p, hit[1].p); cut += dist(hit[0].f, hit[1].f); ring.push(hit[0].p, hit[1].p) }
    }
    return ring.length < 12 ? undefined : { at, y, ...(side && { half: side > 0 ? ('right' as const) : ('left' as const) }), body: tape(body.at(y, side)), cut, hung, round: tape(ring), ...(open && { open: true as const }) }
  }
  // below where the two legs are joined, each has a tape of its own
  const joined = [...edges.values()].flatMap((e) => (e.length === 2 && leg[pat.panel[e[0].t]] * leg[pat.panel[e[1].t]] < 0 ? [Y(T[e[0].a]), Y(T[e[0].b])] : [])), fork = joined.length ? Math.min(...joined) : -1
  const levels = body.list.flatMap(([n, y]) => (y < fork ? [level(n, y, 1), level(n, y, -1)] : [level(n, y)])).filter((l) => l !== undefined)
  // --- seams: edges that two pieces share, end to end
  const shared = [...edges.values()].filter((e) => e.length === 2 && pat.panel[e[0].t] !== pat.panel[e[1].t]).map(([e, f]) => (pat.panel[e.t] < pat.panel[f.t] ? [e, f] : [f, e])), of = new Map<string, typeof shared>()
  for (const s of shared) { const k = `${pat.panel[s[0].t]} ${pat.panel[s[1].t]}`; of.set(k, [...(of.get(k) ?? []), s]) }
  const seams = [...of.values()].flatMap((all): SeamFit[] => { const left = new Set(all), out: SeamFit[] = [], [p, q] = all[0].map((e) => pat.panels[pat.panel[e.t]].key)
    while (left.size) { const todo = [left.values().next().value!], long: [number, number] = [0, 0]; left.delete(todo[0]); while (todo.length) { const s = todo.pop()!; s.forEach((e, i) => (long[i] += dist(flat(e.a), flat(e.b)))); const ends = [T[s[0].a], T[s[0].b]]; for (const o of left) if (ends.includes(T[o[0].a]) || ends.includes(T[o[0].b])) { left.delete(o); todo.push(o) } } out.push({ a: p, b: q, long }) } return out })
  // --- how far each piece is pulled
  const pull = pat.panels.map((): [number, number, number, number][] => [])
  for (let t = 0; t < T.length; t += 3) { const [a, b, c] = [flat(t), flat(t + 1), flat(t + 2)], [u, v] = [[b[0] - a[0], b[1] - a[1]], [c[0] - a[0], c[1] - a[1]]], den = u[0] * v[1] - u[1] * v[0]; if (Math.abs(den) < 1e-6) continue
    const e = (i: number, k: number) => now[T[t + i] * 3 + k] - now[T[t] * 3 + k], along = (p: number, q: number) => Math.hypot(e(1, 0) * p + e(2, 0) * q, e(1, 1) * p + e(2, 1) * q, e(1, 2) * p + e(2, 2) * q) - 1; pull[pat.panel[t / 3]].push([along(v[1] / den, -u[1] / den), along(-v[0] / den, u[0] / den), Math.abs(den), (Y(T[t]) + Y(T[t + 1]) + Y(T[t + 2])) / 3]) }
  /** the most pulled band of a piece, 6 cm high: the mean of a band is a fact about the fit, and one triangle is not. A sliver of cloth is not told. */
  const most = (l: [number, number, number, number][], k: 0 | 1): Pull => { const band = new Map<number, [number, number]>(); let all = 0; for (const x of l) { const b = Math.floor(x[3] / 0.06), s = band.get(b) ?? [0, 0]; band.set(b, [s[0] + x[k] * x[2], s[1] + x[2]]); all += x[2] } const r = [...band.entries()].filter(([, s]) => s[1] > all / 40).map(([b, s]) => ({ by: s[0] / s[1], y: (b + 0.5) * 0.06 })); return r.reduce((a, b) => (b.by > a.by ? b : a), { by: 0, y: 0 }) }
  const pieces = pat.panels.flatMap((p, i) => (pull[i].length ? [{ key: p.key, name: p.name, across: most(pull[i], 0), down: most(pull[i], 1) }] : []))
  // --- where it came to lie. Sleeves are left out: they end where the arms do
  const mine = new Set<number>(); T.forEach((v, c) => { if (!arm[pat.panel[Math.floor(c / 3)]]) mine.add(v) }); const was = (v: number) => g.positions[v * 3 + 1], top = Math.max(...[...mine].map(was)), high = [...mine].filter((v) => was(v) > top - 0.05).map((v) => was(v) - Y(v)).sort((a, b) => a - b)
  const legOf = new Map<number, number>(); if (joined.length) T.forEach((v, c) => legOf.set(v, leg[pat.panel[Math.floor(c / 3)]])); const mid = (s: number) => { const l = [...legOf].filter(([v, h]) => h === s && Y(v) < fork); return l.reduce((n, [v]) => n + now[v * 3], 0) / (l.length || 1) }, middle = new Map([1, -1].map((s) => [s, mid(s)]))
  const low = (to: (x: number, z: number) => boolean) => Math.min(...[...mine].filter((v) => (!joined.length || Y(v) < fork) && to(now[v * 3] - (middle.get(legOf.get(v) ?? 0) ?? 0), now[v * 3 + 2])).map(Y)) // round each leg, where there are two
  return { levels, seams, pieces, ...(!pat.panels.some((p) => p.key.startsWith('bodice')) && { slipped: high[high.length >> 1] }), hem: { front: low((x, z) => z > Math.abs(x)), back: low((x, z) => -z > Math.abs(x)), left: low((x, z) => -x > Math.abs(z)), right: low((x, z) => x > Math.abs(z)) }, hemCut: Math.min(...[...mine].map(was)) }
}

/** Hang a garment in a solver of its own and measure it. */
export function hang(sim: ClothSim, g: GarmentMesh, fabric: Fabric, pieces: Fabric[] | undefined, bones: BoneMatrices, fig: Figure): Fitting {
  sim.setAir(0)
  // On the walking figure a bodice is held near where it was put, so that it stays on. Held so, it cannot settle, and its pull would tell where it was put and not how it fits. Here it may settle, and only not fall off: the solver's arms stop no cloth without sleeves, so a strap would slide through a shoulder. A skirt and trousers keep the hold of their waist.
  const top = new Set<number>(); [...g.front, ...g.back].forEach((v, c) => { if (/^(bodice|sleeve)/.test(g.pattern!.panels[g.pattern!.panel[Math.floor(c / 3)]].key)) top.add(v) })
  const id = sim.addGarment({ ...g, hold: g.hold.map((h, i) => (top.has(i) ? ROOM : h)) }, fabric, pieces); let still = false, was = sim.positions(id).slice()
  for (let k = 1; k <= STEPS && !still; k++) { sim.step(1 / 60, bones); if (k % 30) continue; const p = sim.positions(id); let far = 0; for (let i = 0; i < p.length; i += 3) far += Math.hypot(p[i] - was[i], p[i + 1] - was[i + 1], p[i + 2] - was[i + 2]); still = (far * 3) / p.length < 0.002; was = p.slice() }
  return { ...measure(g, was, fig), still }
}

const cm = (v: number) => `${Math.round(v * 1000) / 10} cm`, pc = (v: number) => `${Math.round(v * 100)}%`
/** What stands out in a fitting, in words, each with its numbers. Nothing here is a fault by itself: a gathered seam or a garment that hugs may be what was wanted. */
export function noticed(f: Fitting): string[] {
  const out: string[] = [], { front, back, left, right } = f.hem, all = [front, back, left, right].filter(Number.isFinite), at = (l: Level) => `At the ${l.at}${l.half ? `, ${l.half} leg` : ''}`
  for (const l of f.levels) {
    if (l.open) continue
    if (l.cut < l.body) out.push(`${at(l)} the cloth was cut ${cm(l.cut)} round and the body is ${cm(l.body)}: ${cm(l.body - l.cut)} too little.`)
    else if (l.hung > l.cut * 1.03) out.push(`${at(l)} the cloth is stretched from ${cm(l.cut)} to ${cm(l.hung)}.`)
    if (l.hung > l.round * 1.12) out.push(`${at(l)} it falls in folds: ${cm(l.hung)} of cloth in a round of ${cm(l.round)}.`)
  }
  for (const p of f.pieces) for (const [way, q] of [['across', p.across], ['up and down', p.down]] as const) if (q.by > 0.1) out.push(`${p.name} (${p.key}) is pulled ${pc(q.by)} longer than it was cut, ${way}, at a height of ${cm(q.y)}.`)
  for (const s of f.seams) { const [a, b] = s.long, more = Math.abs(a - b); if (more > 0.005 && more > Math.min(a, b) * 0.03) out.push(`${a > b ? s.a : s.b} has ${cm(more)} more edge than ${a > b ? s.b : s.a}, where they are sewn (${cm(Math.min(a, b))}): it is eased or gathered in.`) }
  if (f.slipped !== undefined && f.slipped > 0.025) out.push(`It slid down ${cm(f.slipped)} from where it was cut to sit: nothing holds it there.`)
  if (all.length && Math.max(...all) - Math.min(...all) > 0.02) out.push(`The hem is not level: it hangs at ${cm(front)} in front, ${cm(back)} behind, ${cm(left)} and ${cm(right)} at the sides.`)
  if (!f.still) out.push('It was still moving a little when it was measured, so the folds and the hem may be out by a centimetre or two.')
  return out
}
