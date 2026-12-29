import { dist, inside, length, resample, smooth, type Pt } from './geom.ts'
import type { Figure, V3 } from './figure.ts'
import type { SewnOn, SleeveStyle } from './library.ts'
import type { Where } from './band.ts'
import type { Mould } from './mould.ts'
import { lerp, type Panel, type Run } from './sew.ts'
import { blocksOf } from './blocks.ts'

/**
 * Sleeves. The drawing says how far down the arm the cloth goes and how wide it is on the way. The block's sleeve head says how it
 * meets the armhole. A sleeve is one flat piece: the head, sewn stitch for stitch into the armhole, and below it a tube that one
 * seam under the arm closes.
 */
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v)), step = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
/** The point `d` metres along an open line. */
const walk = (l: Pt[], d: number): Pt => { for (let i = 0; i + 1 < l.length; i++) { const e = dist(l[i], l[i + 1]); if (d <= e || i === l.length - 2) { const t = clamp(d / (e || 1)); return [lerp(l[i][0], l[i + 1][0], t), lerp(l[i][1], l[i + 1][1], t)] } d -= e } return l[0] }

/** One arm of the figure as it hangs on the page. `s` is its side: 1 where x is positive. */
export interface Arm {
  s: 1 | -1
  /** upper arm, forearm and hand */
  bones: number[]
  /** metres down the arm from the shoulder joint: 0, then to the elbow, the wrist and the fingertips */
  at: number[]
  /** The middle of the arm `d` metres down it, and which way it runs there. Above the shoulder the upper arm's line is carried on. */
  down(d: number): { p: V3; t: V3 }
  /** how thick the arm is there, from its middle to its skin */
  radius(d: number): number
}
const GRAIN = 0.01, ABOVE = 0.2
export function armOf(fig: Figure, s: 1 | -1): Arm {
  const bones = ['upperarm', 'lowerarm', 'hand'].map((n) => fig.bones.findIndex((b) => b.name.replace(/_[lr]$/, '') === n && b.a[0] * s > 0)), J: V3[] = [...bones.map((i) => fig.bones[i].a), fig.bones[bones[2]].b]
  const at = [0], way: V3[] = []; for (let i = 0; i < 3; i++) { at.push(at[i] + Math.hypot(...add(J[i + 1], J[i], -1))); way.push(unit(add(J[i + 1], J[i], -1))) }
  const sharp = (d: number): V3 => { const i = d < at[1] ? 0 : d < at[2] ? 1 : 2; return add(J[i], way[i], d - at[i]) }
  // elbow and wrist are rounded, so that a tube round the line does not crease there
  let line = Array.from({ length: Math.round((ABOVE + at[3]) / GRAIN) + 1 }, (_, k) => sharp(k * GRAIN - ABOVE)); for (let k = 0; k < 6; k++) line = line.map((p, i): V3 => (i && i < line.length - 1 ? [0, 1, 2].map((x) => p[x] / 2 + (line[i - 1][x] + line[i + 1][x]) / 4) as V3 : p))
  const down = (d: number) => { const u = clamp((d + ABOVE) / GRAIN, 0, line.length - 1.001), i = Math.floor(u), a = line[i], b = line[i + 1]; return { p: add(a, add(b, a, -1), u - i), t: unit(add(b, a, -1)) } }
  // thickness: how far the skin each bone moves lies from the line, a slice at a time
  const slices: number[][] = Array.from({ length: Math.ceil(at[3] / 0.02) + 1 }, () => []), P = fig.positions
  for (let v = 0; v < P.length / 3; v++) { let k = 0; for (let j = 1; j < 4; j++) if (fig.skinWeight[v * 4 + j] > fig.skinWeight[v * 4 + k]) k = j; if (!bones.includes(fig.skinIndex[v * 4 + k])) continue
    let near = 9, d = 0; for (let i = 0; i < 3; i++) { const q = add([P[v * 3], P[v * 3 + 1], P[v * 3 + 2]], J[i], -1), t = clamp(q[0] * way[i][0] + q[1] * way[i][1] + q[2] * way[i][2], 0, at[i + 1] - at[i]), far = Math.hypot(...add(q, way[i], -t)); if (far < near) { near = far; d = at[i] + t } }
    slices[Math.round(d / 0.02)].push(near) }
  let r = slices.map((l) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : NaN)); r = r.map((v, i) => (Number.isNaN(v) ? r.findLast((w, j) => j < i && !Number.isNaN(w)) ?? r.find((w) => !Number.isNaN(w)) ?? 0.03 : v)); for (let k = 0; k < 2; k++) r = r.map((v, i) => (v * 2 + (r[i - 1] ?? v) + (r[i + 1] ?? v)) / 4)
  return { s, bones, at, down, radius: (d) => { const u = clamp(d / 0.02, 0, r.length - 1.001), i = Math.floor(u); return lerp(r[i], r[i + 1], u - i) } }
}

/** A sleeve as it was drawn: where down the arm it stops, and how wide it is on the way. */
export interface Sleeve {
  arm: Arm
  /** metres down the arm where the cloth ends */
  end: number
  /** half its drawn width, `d` metres down the arm */
  half(d: number): number
  /** a head cut wider and taller than its armhole, and gathered onto it: times as wide, times as tall */
  head?: { wide: number; tall: number }
  /** its end drawn in to the arm, by elastic or a band */
  drawnIn?: boolean
  /** The spot of the drawing that colours a spot of the sleeve. */
  ink(x: number, y: number): Pt
}
/**
 * A sleeve covers the middle of the arm from `FROM` metres below the shoulder joint to at least `LEAST`. A hand seldom draws it right over the arm, so it may miss the middle by `GUESS`,
 * or by `SAID` once somebody has said there are sleeves. Cloth more than `WIDEST` from the arm is not its sleeve but something that hangs in front of it.
 */
const FROM = 0.06, LEAST = 0.14, GUESS = 0.012, SAID = 0.05, WIDEST = 0.16
/** The sleeves of a drawing seen from the front, none, one or two, and the same drawing without them: what is left is the body of the garment. */
export function sleevesOf(outline: Pt[], m: Mould, said = false): { sleeves: Sleeve[]; body: Pt[]; /** above this height the body keeps the line of shoulder and sleeve head */ shelf: number } {
  const o = smooth(resample(outline, 0.006), 10), trunk = (y: number) => m.ring(Math.max(0.03, y)).p.reduce((s, p) => Math.max(s, p[0]), 0)
  let body = o, shelf = 0
  const sleeves = ([1, -1] as const).flatMap((s): Sleeve[] => {
    const arm = armOf(m.fig, s), flat = (d: number) => { const { p, t } = arm.down(d), l = Math.hypot(t[0], t[1]) || 1, n: Pt = [-t[1] / l, t[0] / l]; return { p: [p[0], p[1]] as Pt, t: [t[0] / l, t[1] / l] as Pt, n: n[0] * s < 0 ? ([-n[0], -n[1]] as Pt) : n } }
    const off = (f: ReturnType<typeof flat>, q: number): Pt => [f.p[0] + f.n[0] * q, f.p[1] + f.n[1] * q]
    /** how far down the arm a spot of the page is, and how far out from its middle */
    const where = (x: number, y: number) => { let best = 0, far = 9; for (let k = 0; k * GRAIN <= arm.at[3]; k++) { const p = flat(k * GRAIN).p, l = Math.hypot(p[0] - x, p[1] - y); if (l < far) { far = l; best = k * GRAIN } } const f = flat(best), d = best + (x - f.p[0]) * f.t[0] + (y - f.p[1]) * f.t[1], g = flat(d); return { d, q: (x - g.p[0]) * g.n[0] + (y - g.p[1]) * g.n[1] } }
    shelf = arm.down(0).p[1] - 0.14
    /** half way between body and arm */
    const gap = (y: number) => { let a = 0, b = arm.at[3]; for (let k = 0; k < 20; k++) { const d = (a + b) / 2; if (arm.down(d).p[1] > y) a = d; else b = d } const f = flat(a), side = trunk(y); return (side + Math.max(side + 0.02, s * f.p[0] - arm.radius(a) / Math.abs(f.n[0]))) / 2 }
    /** on the arm's side of that; above the armpit, beyond the shoulder joint */
    const armward = ([x, y]: Pt) => x * s > (y < shelf ? gap(y) : s * arm.down(0).p[0])
    /**
     * The drawn sleeve on a line across the arm: from `inn` metres inwards of the arm's middle to `out` metres outwards. A hand seldom draws it right over the arm.
     * `edge` is where the sleeve's own cloth starts, counted outwards: its inner line if it has one. Where sleeve and body were drawn as one it starts half way to the body, and is as wide inwards as outwards.
     */
    const across = (d: number): { out: number; inn: number; edge: number } | undefined => { const f = flat(d), { p, t } = f, q: number[] = []; for (let i = 0; i < o.length; i++) { const a = o[i], b = o[(i + 1) % o.length], ua = (a[0] - p[0]) * t[0] + (a[1] - p[1]) * t[1], ub = (b[0] - p[0]) * t[0] + (b[1] - p[1]) * t[1]; if (ua * ub > 0 || ua === ub) continue
      q.push(where(lerp(a[0], b[0], ua / (ua - ub)), lerp(a[1], b[1], ua / (ua - ub))).q) }
      q.sort((a, b) => a - b); let best: [number, number] | undefined, far = said ? SAID : GUESS; for (let i = 0; i + 1 < q.length; i += 2) { const by = q[i] > 0 ? q[i] : q[i + 1] < 0 ? -q[i + 1] : 0; if (by <= far && armward(off(f, clamp(0, q[i] + 0.004, q[i + 1] - 0.004)))) { far = by; best = [q[i], q[i + 1]] } }
      if (!best || best[1] > WIDEST) return; const [a, b] = best, e = off(f, a); if (a > 0 || e[0] * s > trunk(e[1])) return { out: b, inn: -a, edge: a }
      let g = 0; for (let k = 0; k < 4; k++) g = (gap(p[1] + f.n[1] * g) - s * p[0]) / (s * f.n[0]); return { out: b, inn: b, edge: g } }
    let d = FROM; while (d <= arm.at[3] && across(d)) d += 0.004; if (d < LEAST + 0.004) return []
    let a = d - 0.004, b = Math.min(d, arm.at[3]); if (!across(b)) for (let k = 0; k < 12; k++) { const c = (a + b) / 2; if (across(c)) a = c; else b = c } const end = a
    // the width, a centimetre at a time. Near either end a line across the arm meets the neck or the cuff, not the sides of the sleeve: there it is as wide as next to it.
    const first = Math.ceil(FROM / GRAIN), last = Math.max(first + 1, Math.floor((end - 0.015) / GRAIN)), raw = Array.from({ length: last + 1 }, (_, k) => across(clamp(k, first, Math.floor(end / GRAIN)) * GRAIN)!); let W = raw; for (let k = 0; k < 3; k++) W = W.map((v, i) => ({ out: (v.out * 2 + (W[i - 1] ?? v).out + (W[i + 1] ?? v).out) / 4, inn: (v.inn * 2 + (W[i - 1] ?? v).inn + (W[i + 1] ?? v).inn) / 4, edge: v.edge }))
    const wide = (d: number) => { const u = clamp(d / GRAIN, 0, last), i = Math.min(last - 1, Math.floor(u)); return { out: lerp(W[i].out, W[i + 1].out, u - i), inn: lerp(W[i].inn, W[i + 1].inn, u - i), edge: lerp(W[i].edge, W[i + 1].edge, u - i) } }
    const ink = (x: number, y: number): Pt => { const d = clamp(where(x, y).d, 0, end - 0.012), f = flat(d), w = wide(d); return off(f, clamp((x - f.p[0]) * f.n[0] + (y - f.p[1]) * f.n[1], 0.008 - w.inn, w.out - 0.008)) }
    // --- take the hanging part of the sleeve off the drawing: below the armpit, outwards of where its own cloth starts, down to a little past the cuff
    const foot = end + 0.05, own = (p: Pt) => { if (p[1] >= shelf) return false; const { d, q } = where(...p); return d < foot && q > wide(d).edge - 0.006 }
    if (body.some(own) && !body.every(own)) { const n = body.length, i0 = body.findIndex((p) => !own(p)), kept: Pt[] = []; let entered = 0, head = 0; const inner = (d: number) => off(flat(d), wide(d).edge - 0.006); while (head < foot && inner(head)[1] >= shelf) head += 0.002
      const brink = (a: Pt, b: Pt): Pt => { for (let k = 0; k < 24; k++) { const c: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (own(c) === own(a)) a = c; else b = c } return a }
      // round the edge of that region: in along the shelf, down the inner line, out past the cuff
      const along = (p: Pt) => { if (shelf - p[1] < 1e-4) return head - Math.abs(p[0] - inner(head)[0]); const { d, q } = where(...p); return d > foot - 1e-3 ? foot + q - wide(foot).edge : d }
      const spot = (u: number): Pt => (u < head ? [inner(head)[0] + s * (head - u), shelf] : u > foot ? off(flat(foot), wide(foot).edge + u - foot) : inner(u))
      for (let k = 0; k < n; k++) { const a = body[(i0 + k) % n], b = body[(i0 + k + 1) % n]; if (!own(a)) kept.push(a); if (own(a) === own(b)) continue
        if (own(b)) entered = along(brink(b, a)); else { const left = along(brink(a, b)), steps = Math.max(1, Math.ceil(Math.abs(left - entered) / 0.008)); for (let j = 0; j <= steps; j++) kept.push(spot(lerp(entered, left, j / steps))) } }
      body = kept }
    return [{ arm, end, half: (d) => { const w = wide(d); return (w.out + w.inn) / 2 }, ink }]
  })
  return { sleeves, body: sleeves.length ? body : outline, shelf }
}

/** A sleeve said instead of drawn: how far down the arm it goes, as a share of shoulder to wrist, and how wide it is on the way, as times the fitted sleeve at shares of its length. */
export type SleeveCut = Omit<SleeveStyle, 'id' | 'name'>
/** Both sleeves cut to a style. A drawn sleeve keeps its place on the drawing, for its colour; where none was drawn there is one all the same. */
export function styled(found: ReturnType<typeof sleevesOf>, m: Mould, st: SleeveCut): ReturnType<typeof sleevesOf> {
  const times = (t: number) => { const w = st.width, i = Math.max(0, w.findLastIndex((p) => p[0] <= t)), a = w[i], b = w[Math.min(w.length - 1, i + 1)]; return b[0] > a[0] ? lerp(a[1], b[1], clamp((t - a[0]) / (b[0] - a[0]))) : a[1] }
  return { ...found, sleeves: ([1, -1] as const).map((s): Sleeve => { const drawn = found.sleeves.find((a) => a.arm.s === s), arm = drawn?.arm ?? armOf(m.fig, s), end = Math.max(LEAST + 0.01, clamp(st.length, 0, 1) * arm.at[2]); return { arm, end, half: (d) => Math.min(WIDEST, (arm.radius(Math.min(d, end)) + 0.018) * times(clamp(d / end))), ink: drawn?.ink ?? ((x, y) => [x, y]), head: st.head, drawnIn: st.drawnIn } }) }
}

/** One side of an armhole, stitch by stitch from under the arm up to the shoulder: what each stitch is called, where it is on the body, and how far along the flat edge. */
export interface Stitches { ids: string[]; at: V3[]; far: number[] }

/** The flat sleeve for one arm. `off` is how far out this layer lies. */
export function sleevePanel(sl: Sleeve, front: Stitches, back: Stitches, m: Mould, h: number, off: number): Panel {
  const { arm } = sl, block = blocksOf(m.fig).bodice, s = arm.s, wide = sl.head?.wide ?? 1, tall = sl.head?.tall ?? 1, cap = (block.sleeve.cap as Pt[]).map(([x, y]): Pt => [x * wide, y * tall]), B = block.sleeve.at, W = B.bicepsRight[0] - B.bicepsLeft[0], ease = 0.008 + off
  const frame = (d: number) => { const { p, t } = arm.down(d), k = s * t[0], o = unit([s - t[0] * k, -t[1] * k, -t[2] * k]), f = cross(t, o); return { p, o, f: f[2] < 0 ? add([0, 0, 0], f, -1) : f } }
  // the seam under the arm starts where the armhole is lowest
  const under = (front.at[0][1] + back.at[0][1]) / 2; let pit = 0; for (; pit < 0.3; pit += 0.002) { const { p, o } = frame(pit); if (p[1] - (o[1] * W) / (2 * Math.PI) <= under) break }
  // drawn tight, it is the block's own sleeve, which narrows to the wrist; a hand needs more. Cloth drawn wider than that does not stand round the arm: it lies over the top of it and hangs from there, so it is cut as wide as that takes.
  const long = Math.max(0.02, sl.end - pit), tight = (y: number) => Math.max(lerp(W / 2, B.wristRight[0], clamp(y / B.wristRight[1])), Math.PI * (arm.radius(pit - y) + 0.004)) + Math.PI * off
  const half = (y: number) => { const t = tight(y); return lerp((W / 2) * wide, t + 2 * Math.max(0, sl.half(pit - y) - t / Math.PI), step(0, Math.min(0.06, long), -y)) }
  // --- the head, cut where the shoulder seam meets it, each part with as many stitches as its side of the armhole
  const L = length(cap), split = (L * front.far.at(-1)!) / (front.far.at(-1)! + back.far.at(-1)!), headF = front.far.map((v) => walk(cap, (split * v) / front.far.at(-1)!)), headB = back.far.map((v) => walk(cap, L - ((L - split) * v) / back.far.at(-1)!))
  const K = Math.max(1, Math.round(long / h)), ys = Array.from({ length: K + 1 }, (_, k) => (-long * k) / K), seam = ys.map((_, k) => `un${s}.${k}`), cuff = Math.max(2, Math.round((2 * half(-long)) / h))
  // front of the underarm, over the top, back of the underarm, down, along the cuff, up again
  const runs: Run[] = [{ pts: headF, ids: front.ids }, { pts: headB.toReversed(), ids: back.ids.toReversed() }, { pts: ys.map((y): Pt => [-half(y), y]), ids: seam },
    { pts: Array.from({ length: cuff + 1 }, (_, k): Pt => [half(-long) * ((2 * k) / cuff - 1), -long]), ...(sl.drawnIn && { drawn: Math.min(1, (tight(-long) + 0.012) / half(-long)) }) }, { pts: ys.map((y): Pt => [half(y), y]).toReversed(), ids: seam.toReversed() }]
  // --- round the arm: a tube about its middle, the top of the head outermost
  const tube = ([x, y]: Pt): V3 => { const { p, o, f } = frame(pit - (y > 0 ? y / tall : y)), r = (y < 0 ? half(y) : (W / 2) * wide) / Math.PI, a = x / r; return add(add(p, o, r * Math.cos(a)), f, r * Math.sin(a)) }
  // the head goes where its armhole is, and the cloth near it gives way
  const pins = [...headF, ...headB].map((c, i) => ({ c, by: add(i < headF.length ? front.at[i] : back.at[i - headF.length], tube(c), -1) }))
  const place = (q: Pt): V3 => { const c: Pt = [s > 0 ? -q[0] : q[0], q[1]], by: V3 = [0, 0, 0]; let near = 9, sum = 0; for (const p of pins) { const l = dist(p.c, c), k = 1 / (l * l + 1e-9); near = Math.min(near, l); sum += k; for (let x = 0; x < 3; x++) by[x] += p.by[x] * k } let at = add(tube(c), by, (1 - step(0, 0.12, near)) / sum)
    // a tube is rounder than an arm: what would start under the skin moves straight out from the middle of the arm until it is over it. Under the arm that way leads into the body, and there it stays.
    const out = unit(add(at, frame(pit - c[1]).p, -1)), under = (p: V3) => p[2] < m.shoulder.front(p[0], p[1]) && p[2] > m.shoulder.back(p[0], p[1]); if (under(at)) for (let k = 1; k <= 25; k++) { const q = add(at, out, k * 0.002); if (!under(q)) { at = add(q, out, ease); break } }
    return at }
  // drafted with its front to the right, which is the arm where x is negative; the other arm's is its mirror image
  return { key: `sleeve.${s > 0 ? 'r' : 'l'}`, name: 'Sleeve', side: 'front', arm: s, place, runs: s > 0 ? runs.toReversed().map((r) => ({ pts: r.pts.map(([x, y]): Pt => [-x, y]).toReversed(), ids: r.ids?.toReversed() })) : runs }
}

/** A sleeve that ends in a cuff is that much shorter, so that the cuff ends where the sleeve did. The cuff holds it in, and no elastic. */
export const cuffed = (a: Sleeve, cuff: SewnOn): Sleeve => { const { drawnIn: _, ...rest } = a; return { ...rest, end: Math.max(LEAST, a.end - cuff.deep) } }
/** Where a cuff goes on a sleeve: round the arm, on down it, with room for a hand to move. A wider sleeve is gathered onto it. */
export function atWrist(a: Sleeve, cuff: SewnOn, off: number): Where {
  const thick = Math.max(a.arm.radius(a.end), a.arm.radius(a.end + cuff.deep)) + 0.012 + off, foot = a.arm.down(a.end + cuff.deep), { p: q, t } = foot
  return { arm: a.arm.s, down: true, long: 2 * Math.PI * thick, on: (p) => p.arm === a.arm.s, out: (p) => { const d = add(p, q, -1), k = d[0] * t[0] + d[1] * t[1] + d[2] * t[2]; return add(q, unit(add(d, t, -k)), thick) } }
}
