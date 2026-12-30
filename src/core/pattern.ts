import { dist, even, inside, length, resample, smooth, type Pt } from './geom.ts'
import { fromUV, toUV, type Figure, type V3 } from './figure.ts'
import type { EdgeOf, GarmentMesh } from './garment.ts'
import { atNeck, atWaist, banded, withBand, type Where } from './band.ts'
import { edged, raised } from './edging.ts'
import type { Edging, SewnOn } from './library.ts'
import { trimsOf } from './making.ts'
import { CUT, cutFrom, KINDS, opensOf, parted, patchOn, pieceOn, rank, saidOf, type Kind } from './kind.ts'
import { shaped, type Shaped } from './carry.ts'
import { NotYet, type Cutter, type Order } from './cutter.ts'
import type { Measured } from './measures.ts'
import { bodiceTape, measured, trouserTape } from './tape.ts'
import { pocketed } from './pocket.ts'
import { overShoulders } from './turned.ts'
import { along, type Mould, type Ring } from './mould.ts'
import { slit, CannotCut, evenCut, lerp, outlinesOf, sew, threads, trim, type FlatCut, type Panel, type Run, type Sewn } from './sew.ts'
import { CannotLay, layLine } from './lay.ts'
import type { Seam } from './book.ts'
import { atWrist, cuffed, sleevePanel, sleevesOf, styled, type Sleeve, type SleeveCut, type Stitches } from './sleeve.ts'
import { lowerOf, trousers } from './trousers.ts'
import { forked } from './leg.ts'
import { edgesLeft, sewnWith } from './alter.ts'
import { halfOf, wholeOf } from './half.ts'
import { halves, middleCuts, middleEdges, unpicked } from './middle.ts'
import type { Move } from './moved.ts'
import { blocksOf, type Blocks, type Drafter } from './blocks.ts'

/**
 * From a drawing to a garment cut from a pattern. The drawing says where the neck, straps and hem are and how full it is;
 * a real bodice block says how cloth has to be shaped to fit this body. Panels are cut flat and sewn, so every thread is
 * as long as it was on the table, and the wobble of a pencil line never gets into the cloth. Cloth drawn down an arm becomes a
 * sleeve set into the block's armhole: see `sleeve.ts`.
 */
/** Why a garment is sewn along its drawn edge and not from a pattern; nothing if it can have one. */
export function noPattern(p: { kind: Kind; outlines: Pt[][]; angle?: number; edges?: unknown[]; /** seen in the pose it was drawn in */ bare?: boolean }, fig: Figure): string | undefined {
  if (!CUT.includes(p.kind)) return `There are patterns for ${CUT.map((k) => KINDS[rank(k)].many.toLowerCase()).join(', ').replace(/, ([^,]*)$/, ' and $1')} so far.`
  if (p.angle) return 'Only a drawing seen from the front can become a pattern so far.'
  if (p.outlines.length > 1) return 'Only a garment drawn in one piece can become a pattern so far.'
  if (p.edges?.length) return 'Its seams were changed by hand, so it keeps them.'
  if (cutFrom(p.kind, 'trousers')) { const { crotch } = lowerOf(fig).skin, o = p.outlines[0]; if (!forked(parted(o, crotch), lowerOf(fig).skin)) return Math.max(...o.map((q) => q[1])) < crotch + 0.05 ? 'These trousers begin below the hips, and would fall down. Draw them up to the waist.' : 'These trousers are too short to have legs. Draw them longer.' }
}
interface Look { fullness: number; ease: number; spacing: number }
export const FULL = 1.4
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v)), step = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }


/** The drawing, read as a dressmaker would: how full, where it ends, what shape the neck is. `waistY` is where the skirt hangs from. `sleeved` are the sides, x positive first, that have a sleeve, and the height above which its line is kept. */
function read(outline: Pt[], m: Mould, waistY: number, armpits = waistY, sleeved: { on: boolean[]; shelf: number } = { on: [false, false], shelf: 0 }, spacing = 0.028) {
  const o = smooth(resample(outline, 0.006), 10), rows = Array.from({ length: 200 }, (_, i) => i / 100), half = (y: number) => m.ring(Math.max(0.03, y)).p.reduce((s, p) => Math.max(s, p[0]), 0)
  const bottom = Math.min(...o.map((p) => p[1])), edge = (y: number, s: 1 | -1) => { let e = 0; for (let i = 0; i < o.length; i++) { const a = o[i], b = o[(i + 1) % o.length]; if ((a[1] - y) * (b[1] - y) <= 0 && a[1] !== b[1]) e = Math.max(e, s * lerp(a[0], b[0], (y - a[1]) / (b[1] - a[1]))) } return e }
  // how far the skirt stands off the body on each side, as one easy curve
  const off = ([1, -1] as const).map((s) => { let d = rows.map((y) => (y > waistY ? 0 : y < bottom ? NaN : Math.max(0, edge(y, s) - half(y)))); for (let i = d.length - 1; i >= 0; i--) d[i] = Number.isNaN(d[i]) ? d[i + 1] : Math.max(d[i], y0(d, i)); for (let k = 0; k < 60; k++) d = d.map((v, i) => (v * 2 + (d[i - 1] ?? v) + (d[i + 1] ?? v)) / 4); return d.map((v, i) => (rows[i] > waistY ? 0 : v)) })
  function y0(d: number[], i: number) { return rows[i] < waistY - 0.25 ? (d[i + 1] ?? 0) : 0 }
  const at = (l: number[], y: number) => { const t = clamp(y * 100, 0, 198.9), i = Math.floor(t); return lerp(l[i], l[i + 1], t - i) }
  // the hem, as height over x: the lowest line of the drawing, corners kept, wobble gone
  const xs = Array.from({ length: 121 }, (_, i) => (i - 60) / 100), low = (x: number) => { let y = 9; for (let i = 0; i < o.length; i++) { const a = o[i], b = o[(i + 1) % o.length]; if ((a[0] - x) * (b[0] - x) <= 0 && a[0] !== b[0]) y = Math.min(y, lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0]))) } return y }
  let hem = xs.map((x) => { const y = low(x); return y > waistY - 0.1 ? NaN : y }); if (hem.every(Number.isNaN)) hem = xs.map(() => bottom)
  // a hem ends at its corner, where the side seam starts. A seam can only run beside the figure, so a line that crosses in front of it is hem however steep it is: a slanted hem stays slanted
  const wide = rows.map(half), beside = (s: 1 | -1) => { const c = o.filter((p) => s * p[0] > at(wide, p[1]) - 0.03); return c.length ? c : o }, corner = (s: 1 | -1) => beside(s).reduce((a, b) => (s * b[0] - b[1] > s * a[0] - a[1] ? b : a))[0], col = (x: number) => Math.round((x + 0.6) * 100), first = Math.max(hem.findIndex((v) => !Number.isNaN(v)), col(corner(-1)) + 1), end = Math.min(hem.findLastIndex((v) => !Number.isNaN(v)), col(corner(1)) - 1); hem = hem.map((_, i) => hem[clamp(i, first, end)])
  // an opening: up the middle the drawing has no cloth from the hem to above the waist. The hem goes straight across it, and the front is cut open along the drawn gap
  const ga = hem.findIndex(Number.isNaN), gb = hem.findLastIndex(Number.isNaN), open = ga > 0 && gb < hem.length - 1 ? opening(xs[ga], xs[gb]) : undefined; if (open) for (let i = ga; i <= gb; i++) hem[i] = lerp(hem[ga - 1], hem[gb + 1], (i - ga + 1) / (gb - ga + 2))
  for (let k = 0; k < 3; k++) hem = hem.map((v, i) => (v * 2 + (hem[i - 1] ?? v) + (hem[i + 1] ?? v)) / 4)
  // behind an opening the back is not cut away with the fronts: its hem runs straight between their lowest points
  let hemBack = hem; if (open) { const lowest = (a: number, b: number) => { let k = a; for (let i = a; i <= b; i++) if (hem[i] < hem[k]) k = i; return k }, l = lowest(first, ga - 1), r = lowest(gb + 1, end); hemBack = hem.map((v, i) => (i > l && i < r ? lerp(hem[l], hem[r], (i - l) / (r - l)) : v)) }
  /** How far inside the cloth a point of the front is, beside an opening between the columns `xa` and `xb`: less than nought in the gap. A gap is cut at least a stitch and a half wide, or the two fronts could stay joined across it, and one that stops just short of the neck runs through to it. */
  function opening(xa: number, xb: number) {
    const x0 = xa - 0.03 - spacing * 2, x1 = xb + 0.03 + spacing * 2, mid: Pt[] = []; let topY = -9 // wide enough that the cloth beside the gap is asked too
    for (let y = bottom; y < 1.8; y += 0.01) { const c: number[] = []; for (let i = 0; i < o.length; i++) { const a = o[i], b = o[(i + 1) % o.length]; if ((a[1] - y) * (b[1] - y) <= 0 && a[1] !== b[1]) { const x = lerp(a[0], b[0], (y - a[1]) / (b[1] - a[1])); if (x > x0 && x < x1) c.push(x) } } c.sort((a, b) => a - b); for (let i = 0; i + 1 < c.length; i++) { const x = (c[i] + c[i + 1]) / 2; if (!inside(o, x, y)) { mid.push([x, y]); topY = y; break } } if (topY > 0 && y > topY + 0.02) break }
    if (!mid.length) return undefined
    for (let k = 0; k < 6; k++) for (let i = 1; i + 1 < mid.length; i++) mid[i][0] = (mid[i - 1][0] + mid[i][0] * 2 + mid[i + 1][0]) / 4 // the wobble of the pencil is not in the cut
    const [tx] = mid.at(-1)!; let neckY = 9; for (let i = 0; i < o.length; i++) { const a = o[i], b = o[(i + 1) % o.length]; if ((a[0] - tx) * (b[0] - tx) <= 0 && a[0] !== b[0]) { const y = lerp(a[1], b[1], (tx - a[0]) / (b[0] - a[0])); if (y > topY + 0.011) neckY = Math.min(neckY, y) } }
    const through = neckY - topY < 0.08; if (through) for (let y = topY + 0.01; y < neckY + 0.03; y += 0.01) mid.push([tx, y])
    const edge = (x: number, y: number) => { let d = 9; for (let i = 0; i < o.length; i++) { const a = o[i], b = o[(i + 1) % o.length], ex = b[0] - a[0], ey = b[1] - a[1], t = clamp(((x - a[0]) * ex + (y - a[1]) * ey) / (ex * ex + ey * ey || 1)); d = Math.min(d, Math.hypot(x - a[0] - ex * t, y - a[1] - ey * t)) } return inside(o, x, y) ? d : -d }
    const gapTop = topY; if (through) topY = neckY + 0.03; const shut = o.filter(([x, y]) => !(x > x0 && x < x1 && y < gapTop + 0.01 && y > hem[ga - 1] + 0.005 && y > hem[gb + 1] + 0.005))
    return { shut, in: (x: number, y: number) => (x < x0 || x > x1 || y > topY + spacing ? 9 : Math.min(y > topY - 0.02 && y > neckY - 0.1 ? 9 : edge(x, y), mid.reduce((d, m) => Math.min(d, Math.hypot(x - m[0], y - m[1])), 9) - spacing * 0.75)) }
  }
  // the top: inside the drawn line is cloth. Under the arm the drawing says nothing, so there the block's own armhole stands. Near the shoulder the line goes over to the back, and the neck is higher there; the hem below it is as it was drawn.
  const over = (x: number) => { for (let y = 1.79; y > 1.5; y -= 0.004) if (m.shoulder.depthIn(x, y) > 0) return y; return 0 }
  const envelope = (x: number) => { let y = -9; for (let i = 0; i < o.length; i++) { const a = o[i], b = o[(i + 1) % o.length]; if ((a[0] - x) * (b[0] - x) <= 0 && a[0] !== b[0]) y = Math.max(y, lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0]))) } return y }
  let straps = 0; const peak = Math.max(...o.filter((p) => Math.abs(p[0]) < 0.04).map((p) => p[1])), neck = (x: number) => { let y = 9; for (let q = 0; q <= Math.abs(x); q += 0.01) y = Math.min(y, envelope(Math.sign(x) * q)); return y }, near = (x: number, y: number, by: number) => { const a = Math.abs(x); return a > 0.04 && a < 0.16 && y > over(a) - by - (neck(x) < y - 0.1 ? 0.02 : 0) && (peak > 1.73 || neck(x) < y - 0.05) }
  const strapped = [1, -1].map((s) => o.some(([x, y]) => x * s > 0 && near(x, y, 0.055))) // a strap may be drawn as a point that only just reaches the shoulder
  // where there is a sleeve the drawing cuts the neck and nothing else: outwards from its highest point the cloth goes over the shoulder to the sleeve head
  const neckAt = [1, -1].map((s) => o.reduce((a, b) => (b[0] * s > 0.02 && b[0] * s < 0.17 && b[1] > a[1] ? b : a), [0, -9] as Pt)[0])
  const whole = open?.shut ?? o, upper = smooth(whole, 20).map(([x, y], i): Pt => { if (sleeved.on[x > 0 ? 0 : 1] && Math.abs(x) > Math.abs(neckAt[x > 0 ? 0 : 1]) - 0.004 && y > sleeved.shelf + 0.06) { straps++; return [x, y + 0.3] } if (strapped[x > 0 ? 0 : 1] && (near(x, y, 0.052) || near(whole[i][0], whole[i][1], 0.102))) { straps++; return [x, y + 0.3] } return [x, y] })
  const pit = ([1, -1] as const).map((s) => { let y = armpits + 0.08; while (y < 1.6 && edge(y, s) > half(y) - 0.048) y += 0.005; return Math.max(1.5, y) })
  const sd = (p: Pt) => { let d = 9; for (let i = 0; i < upper.length; i++) { const a = upper[i], b = upper[(i + 1) % upper.length], ex = b[0] - a[0], ey = b[1] - a[1], t = clamp(((p[0] - a[0]) * ex + (p[1] - a[1]) * ey) / (ex * ex + ey * ey || 1)); d = Math.min(d, Math.hypot(p[0] - a[0] - ex * t, p[1] - a[1] - ey * t)) } return inside(upper, ...p) ? d : -d }
  const top = (x: number, y: number, back: boolean) => { const s = x > 0 ? 0 : 1; return Math.max(Math.min(pit[s] - y, Math.abs(x) - Math.max(0.048, Math.min(edge(y, s ? -1 : 1), half(y)) - 0.032)), sd([x, back && straps ? Math.max(y - 0.1 * clamp(1 - Math.abs(x) / 0.096), Math.min(y, low(x) + 0.03)) : y]), /* no cloth is cut from under a sleeve */ sleeved.on[s] ? Math.abs(x) - Math.abs(neckAt[s]) : -9) }
  return { open: open?.in, hemBack: (x: number) => at100(hemBack, x), off: (turn: number, y: number) => { const c = Math.sin(turn * 2 * Math.PI), l = at(off[0], y), r = at(off[1], y); return lerp((l + r) / 2, c > 0 ? l : r, c * c) }, hem: (x: number) => at100(hem, x), top, /** The spot of the drawing that colours this one. Cloth is cut fuller than it was drawn, so the drawing is spread over its whole width, `wide`. */ ink: (x: number, y: number, wide: number): Pt => { const Y = Math.max(bottom + 0.03, y), h = edge(Y, x < 0 ? -1 : 1) - 0.02, k = Math.min(1, h / wide); return [h > 0 ? x * k : x, Y] }, straps, outline: o, bottom }
  function at100(l: number[], x: number) { const t = clamp((x + 0.6) * 100, 0, 119.9), i = Math.floor(t); return lerp(l[i], l[i + 1], t - i) }
}
type Drawing = ReturnType<typeof read>

type Named<T> = Record<keyof T, Pt>
/** The bodice block for this body, front and back, each cut on the fold. `waist` counts the stitches from the middle front round to the middle back, between darts and sides. The armholes on the sides in `arms` are sewn, not left open; `armhole` says to what. */
function bodice(m: Mould, h: number, off: number, arms: number[] = []): { panels: Panel[]; waist: number[]; /** how long each of those stretches of the waist is */ wide: number[]; armhole: (s: 1 | -1) => { front: Stitches; back: Stitches } } {
  const block = blocksOf(m.fig).bodice, { waistY, hpsY } = block, f = block.front.runs as Pt[][], b = structuredClone(block.back.runs) as Pt[][], fp = block.front.at as unknown as Named<typeof block.front.at>, bp = block.back.at as unknown as Named<typeof block.back.at>; b[1][0][0] = 0
  // front: waist1 dart dart waist2 sideLow bust bust sideHigh arm arm shoulder neck fold | back: fold waist1 dart dart waist2 side arm arm shoulder neck
  const n = (l: Pt[], k = h) => Math.max(1, Math.round(length(l) / k)), c = { w1: n(f[0]), wd: n(f[1]), w2: n(f[3]), low: n(f[4]), bust: n(f[5]), high: n(f[7]), sh: n(f[10]), bw1: n(b[1]), bd: n(b[2]), bw2: n(b[4]), arm1: n(f[8], h * 0.6), arm2: n(f[9], h * 0.6), neck: n(f[11], h * 0.6), b1: n(b[6], h * 0.6), b2: n(b[7], h * 0.6), bn: n(b[9], h * 0.6) }
  const half = c.w1 + c.w2 + c.bw2 + c.bw1, all = half * 2, mir = (l: Pt[]) => l.map(([x, y]): Pt => [-x, y]), bs = even(b[5], 200), k = Math.round((200 * length(f[4])) / (length(f[4]) + length(f[7])))
  const run = (l: Pt[], n: number, id?: (i: number) => string): Run => ({ pts: even(l, n), ids: id && Array.from({ length: n + 1 }, (_, i) => id(i)) })
  const w = (s: number, i: number) => 'waist' + (((s * i) % all) + all) % all, hole = (s: number, n: string, from = 0) => (arms.includes(s) ? (i: number) => `${n}${s}.${from + i}` : undefined)
  const FR = (s: 1 | -1): Run[] => [run(f[0], c.w1, (i) => w(s, i)), run(f[1], c.wd, (i) => `dw${s}.${i}`), run(f[2], c.wd, (i) => `dw${s}.${c.wd - i}`), run(f[3], c.w2, (i) => w(s, c.w1 + i)), run(f[4], c.low, (i) => `side${s}.${i}`), run(f[5], c.bust, (i) => `db${s}.${i}`), run(f[6], c.bust, (i) => `db${s}.${c.bust - i}`), run(f[7], c.high, (i) => `side${s}.${c.low + i}`), run(f[8], c.arm1, hole(s, 'af')), run(f[9], c.arm2, hole(s, 'af', c.arm1)), run(f[10], c.sh, (i) => `sh${s}.${i}`), run(f[11], c.neck)]
  const BR = (s: 1 | -1): Run[] => [run(b[1], c.bw1, (i) => w(s, half - i)), run(b[2], c.bd, (i) => `dv${s}.${i}`), run(b[3], c.bd, (i) => `dv${s}.${c.bd - i}`), run(b[4], c.bw2, (i) => w(s, half - c.bw1 - i)), run(bs.slice(0, k + 1), c.low, (i) => `side${s}.${i}`), run(bs.slice(k), c.high, (i) => `side${s}.${c.low + i}`), run(b[6], c.b1, hole(s, 'ab')), run(b[7], c.b2, hole(s, 'ab', c.b1)), run(b[8], c.sh, (i) => `sh${s}.${i}`), run(b[9], c.bn)]
  const whole = (r: (s: 1 | -1) => Run[]): Run[] => [...r(1), ...r(-1).toReversed().map((x) => ({ pts: mir(x.pts).toReversed(), ids: x.ids?.toReversed() }))]
  // --- where a flat point goes on the body: shut the darts, then go round by share of the width and down by share of the length
  const T = (fp.bustDartTip), top = (fp.bustDartTop), bot = (fp.bustDartBottom), open = dist(top, bot), wt = (fp.waistDartTip), wl = (fp.waistDartLeft), wr = (fp.waistDartRight), arm = (fp.armhole), sideHem = (fp.sideHem)
  const bt = (bp.dartTip), bl = (bp.dartBottomLeft), br = (bp.dartBottomRight), barm = (bp.armhole), bw = (bp.waistSide), cf = (fp.cfHem), cb = (bp.cbWaist)
  const shutW = (x: number, y: number, t: Pt, l: Pt, r: Pt) => { const w = clamp((t[1] - y) / (t[1] - l[1])) * (r[0] - l[0]); return x > (l[0] + r[0]) / 2 ? x - w : x }
  const put = (front: boolean) => ([x0, y0]: Pt): V3 => {
    const s = Math.sign(x0) || 1; let x = Math.abs(x0), y = y0
    if (front) { const mid = lerp(T[1], (top[1] + bot[1]) / 2, clamp((x - T[0]) / (top[0] - T[0]))); const yy = y; if (y < mid) y += open * clamp((x - T[0]) / (bot[0] - T[0])); x = shutW(x, yy, wt, wl, wr) } else x = shutW(x, y, bt, bl, br)
    const A = front ? arm : barm, hemY = front ? sideHem[1] + open : bw[1], hemX = front ? shutW(sideHem[0], sideHem[1], wt, wl, wr) : shutW(bw[0], bw[1], bt, bl, br), W = lerp(A[0], hemX, clamp((y - A[1]) / (hemY - A[1]))), t = clamp(x / W, 0, 1.05), base = lerp(front ? cf[1] : cb[1], hemY, t)
    const Y = lerp(hpsY + 0.012, waistY, y / base), armY = lerp(hpsY, waistY, A[1] / hemY), ring = m.ring(Math.min(Y, armY + 0.02), () => 0.022 + off), q = along(ring, front ? t * ring.side : lerp(ring.back, ring.side, t))
    const k = step(armY - 0.05, armY + 0.05, Y); if (!k) return [q[0] * s, Y, q[1]]
    let z = NaN, yy = Y; for (; yy > 1.4 && Number.isNaN(z); yy -= 0.006) z = front ? m.shoulder.front(x, yy) : m.shoulder.back(x, yy); const flat: V3 = [x, Y, (Number.isNaN(z) ? 0 : z) + (front ? 0.018 + off : -0.018 - off)]
    return [lerp(q[0], flat[0], k) * s, Y, lerp(q[1], flat[2], k)]
  }
  const stitches = (s: 1 | -1, front: boolean): Stitches => { const pts = front ? [...even(f[8], c.arm1), ...even(f[9], c.arm2).slice(1)] : [...even(b[6], c.b1), ...even(b[7], c.b2).slice(1)], far = [0]; for (let i = 1; i < pts.length; i++) far.push(far[i - 1] + dist(pts[i - 1], pts[i])); return { ids: pts.map((_, i) => `${front ? 'af' : 'ab'}${s}.${i}`), far, at: pts.map(([x, y]) => put(front)([x * s, y])) } }
  return { waist: [c.w1, c.w2, c.bw2, c.bw1], wide: [f[0], f[3], b[4], b[1]].map(length), armhole: (s) => ({ front: stitches(s, true), back: stitches(s, false) }), panels: [{ key: 'bodice.front', name: 'Front', side: 'front', runs: whole(FR), place: put(true) }, { key: 'bodice.back', name: 'Back', side: 'back', turned: true, runs: whole(BR), place: put(false) }] }
}

/** How far down a skirt goes from its waist, which fits, to the width that was drawn: the curve of a hip. It opens at once and runs out slowly: the other way round it pulls under the waist, and ends in a corner that would be sewn as a bump. */
const HIP = 0.1
/** Gores: narrow panels from the waist down, each as wide at every height as its share of the shape that was drawn. At the top each is as wide as what it is sewn to: `upon` goes with `waist`. */
function skirt(m: Mould, d: Drawing, waist: number[], upon: number[], waistY: number, look: Look): Panel[] {
  const [w1, w2, bw2, bw1] = waist, F = w1 + w2, H = F + bw2 + bw1, counts = [2 * w1, w2, bw2, 2 * bw1, bw2, w2], tops = [2 * upon[0], upon[1], upon[2], 2 * upon[3], upon[2], upon[1]], names = ['Skirt front', 'Side front', 'Side back', 'Skirt back', 'Side back', 'Side front'], sides = ['front', 'front', 'back', 'back', 'back', 'front'] as const, keys = ['skirt.front', 'skirt.side-front.r', 'skirt.side-back.r', 'skirt.back', 'skirt.side-back.l', 'skirt.side-front.l']
  const low = Math.max(0.015, d.bottom - 0.03), N = Math.ceil((waistY - low) / look.spacing), Y = Array.from({ length: N + 1 }, (_, i) => lerp(waistY, low, i / N))
  const rings = Y.map((y) => m.ring(y, (t) => look.ease + 0.012 + d.off(t, y))), wide = Y.map((y) => m.ring(y, (t) => look.ease + d.off(t, y) * look.fullness).girth) // cloth is cut fuller than it is shown: it falls in folds
  /** from a stitch at the waist to how far round the ring that is */
  const round = (r: Ring, u: number): number => { const v = Math.abs(u), [side, back] = u < 0 ? [r.left, r.girth - r.back] : [r.side, r.back], d = v <= F ? (side * v) / F : v <= H ? side + ((back - side) * (v - F)) / (H - F) : 0; return v > H ? r.girth + round(r, u - 2 * H) : u < 0 ? -d : d }
  /** How far it is down the cloth from one ring to the next. Cloth goes out over the seat with the body, and hangs straight down from there: it does not follow the body in again. */
  const fall = (p: Pt, q: Pt, dy: number) => (Math.hypot(...q) > Math.hypot(...p) ? Math.hypot(q[0] - p[0], q[1] - p[1], dy) : Math.abs(dy))
  let from = -w1
  return counts.map((c, g): Panel => {
    const a = from, b = from + c, mid = (a + b) / 2; from = b
    let w = wide.map((v, i) => ((round(rings[i], b) - round(rings[i], a)) / rings[i].girth) * v); const at = (i: number, t: number) => along(rings[i], round(rings[i], mid + t * c)), s = [0]; for (let i = 1; i <= N; i++) { const p = at(i - 1, 0), q = at(i, 0); s.push(s[i - 1] + fall(p, q, Y[i] - Y[i - 1])) }
    for (let k = 0; k < 40; k++) w = w.map((v, i) => (i && i < N ? (v * 2 + w[i - 1] + w[i + 1]) / 4 : v)); const by = tops[g] - w[0]; w = w.map((v, i) => v + by * Math.max(0, 1 - s[i] / HIP) ** 2)
    const raw = s.map((_, i) => { const a = Math.max(0, i - 3), b = Math.min(N, i + 3); return (w[b] - w[a]) / (s[b] - s[a]) }); let ln = raw; for (let k = 0; k < 20; k++) ln = ln.map((v, i) => (v * 2 + (ln[i - 1] ?? v) + (ln[i + 1] ?? v)) / 4)
    const lean = ln.map((v) => Math.min(1.2, v)); w[0] /= 1 + lean[0] ** 2 / 24 // the edge is an arc, and it is the arc that is sewn
    /** A side is as long as the seam is on the garment as it stands, which is one line for both its pieces: this much higher or lower than the arc puts it lies the side `t` in each row. */
    const evened = (t: number) => { const up = [0]; for (let i = 1; i <= N; i++) { const p = at(i - 1, t), q = at(i, t), x = (w[i] - w[i - 1]) / 2, down = (k: number) => s[k] - (w[k] * lean[k]) / 8; up.push(up[i - 1] + down(i) - down(i - 1) - Math.sqrt(Math.max(0, fall(p, q, Y[i] - Y[i - 1]) ** 2 - x * x))) } return up }
    const left = evened(-0.5), right = evened(0.5)
    const seam = [`g${g}`, `g${(g + 1) % 6}`]
    const lift = (i: number, t: number) => ((w[i] * lean[i]) / 2 + 2 * (left[i] + right[i])) * t * t + (right[i] - left[i]) * t // a level hem on a flared panel is an arc
    const flat = (i: number, t: number): Pt => [w[i] * t, -s[i] + lift(i, t)]
    const line = (t: number) => s.map((_, i) => flat(i, t)), ids = (n: string) => s.map((_, i) => `${n}.${i}`), hem = Array.from({ length: 13 }, (_, k) => flat(N, k / 12 - 0.5))
    const place = ([x, y]: Pt): V3 => { let i = 0, t = 0; for (let k = 0; k < 4; k++) { const ww = lerp(w[Math.floor(i)], w[Math.min(N, Math.floor(i) + 1)], i % 1); t = clamp(x / ww, -0.5, 0.5); const ss = -y + lift(Math.round(i), t); let j = 0; while (j < N - 1 && s[j + 1] < ss) j++; i = clamp(j + (ss - s[j]) / (s[j + 1] - s[j]), 0, N) } const j = Math.min(N - 1, Math.floor(i)), f = i - j, p = at(j, t), q = at(j + 1, t); return [lerp(p[0], q[0], f), lerp(Y[j], Y[j + 1], f), lerp(p[1], q[1], f)] }
    return { key: keys[g], name: names[g], side: sides[g], place, runs: [{ pts: line(-0.5), ids: ids(seam[0]) }, { pts: even(hem, Math.max(2, Math.round(length(hem) / look.spacing))) }, { pts: line(0.5).toReversed(), ids: ids(seam[1]).toReversed() },
      { pts: Array.from({ length: c + 1 }, (_, k) => flat(0, 0.5 - k / c)), ids: Array.from({ length: c + 1 }, (_, k) => 'waist' + ((((b - k) % (2 * H)) + 2 * H) % (2 * H))) }] }
  })
}

/** Cut and sewn, standing round the body and ready to hang. `layer` counts garments from the skin out. `sleeves` is what somebody said about them: without it, cloth drawn down an arm is a sleeve. */
/** The house cutter: this engine, for one figure. The only thing of the engine that the rest of the sketchbook may hold. */
export function house(fig: Figure, /** who drafts for other measurements, once there is somebody */ drafter: () => Drafter | undefined = () => undefined): Cutter {
  const { mould: m, own, at } = measured(fig), bodies = new Map<string, Shaped>()
  const bodyFor = (b: Measured) => {
    const k = JSON.stringify(b); let s = bodies.get(k); if (s) return s
    const d = drafter(); if (!d) throw new NotYet('Nobody is here yet to draft for other measurements.')
    s = shaped(fig, b); const { mould, ratios } = s; let bodice: Blocks['bodice'], trousers: Blocks['trousers']
    // each is drafted when it is first asked for: a skirt never needs a trouser block
    s.fig.blocks = { get bodice() { return (bodice ??= d.bodice(bodiceTape(mould, ratios, at.waist))) }, get trousers() { const l = lowerOf(mould.fig); return (trousers ??= d.trousers(trouserTape(mould, l.skin, l.solid, at.waist))) } }
    if (bodies.size > 5) bodies.delete(bodies.keys().next().value!); bodies.set(k, s); return s
  }
  const cut = (o: Order, m: Mould) => { const g = tailor(o.kind, o.front, m, { spacing: o.thread, layer: o.layer, behind: o.back, sleeves: o.sleeves, sleeve: o.sleeve, made: o.made, seams: o.seams, edging: o.edging, moves: o.moves }), trims = trimsOf(g, o.kind, o.made, o.front, o.back?.map(([x, y]): Pt => [-x, y])); const patch = patchOn(o.kind, o.made), on = patch ? pocketed(g, patch, Math.min(blocksOf(m.fig).bodice.waistY, topOf(g))) : g; return trims ? { ...on, trims } : on }
  return { waist: at.waist, get crotch() { return lowerOf(fig).skin.crotch }, sizes: own, refuses: (o) => noPattern({ kind: o.kind, outlines: [o.front] }, fig), cut: ({ body, ...o }) => {
    if (!body) return cut(o, m)
    const s = bodyFor(body), legs = cutFrom(o.kind, 'trousers'), over = (l: Pt[]) => l.map((p) => s.carry(p, legs)), fine = (l: Pt[]) => over(l.flatMap((a, i) => { const b = l[(i + 1) % l.length], n = Math.ceil(dist(a, b) / 0.02); return Array.from({ length: n || 1 }, (_, j): Pt => [a[0] + ((b[0] - a[0]) * j) / (n || 1), a[1] + ((b[1] - a[1]) * j) / (n || 1)]) }))
    const g = cut({ ...o, front: fine(o.front), back: o.back && fine(o.back), seams: o.seams?.map((q) => ({ ...q, line: over(q.line) })) }, s.mould)
    // what is drawn on the cloth stays where it was on the garment
    const uvs = g.uvs.slice(); for (let i = 0; i < uvs.length; i += 2) uvs.set(toUV(s.back(fromUV([uvs[i], uvs[i + 1]]), legs)), i); return { ...g, uvs, lies: (y) => s.carry([0, y])[1] }
  } }
}

export function tailor(kind: Kind, outline: Pt[], m: Mould, { fullness = FULL, layer = 0, spacing = 0.028, behind = undefined as Pt[] | undefined, sleeves = undefined as boolean | undefined, sleeve = undefined as SleeveCut | undefined, made = undefined as Record<string, string> | undefined, seams = [] as Seam[], edging = undefined as Edging | undefined, /** edges of pieces moved by hand */ moves = [] as Move[] } = {}): GarmentMesh {
  if (cutFrom(kind, 'trousers')) { const g = trousers(outline, m.fig, { layer, spacing, edging, moves, belt: pieceOn(kind, 'waist', made), opens: opensOf(kind, made).map((o) => o.at) }); if (!g) throw new Error('No pattern fits this drawing.'); if (seams.length) g.pattern!.unlaid = Object.fromEntries(seams.map((s) => [s.id, 'Trousers cannot be cut with the scissors.'])); return g }
  const { waistY } = blocksOf(m.fig).bodice, up = raised(edging), off = layer * 0.007, look = { fullness, ease: 0.008 + off, spacing }
  const found = !cutFrom(kind, 'bodice') || sleeves === false ? undefined : sleevesOf(outline, m, sleeves), worn = found && sleeve ? styled(found, m, sleeve) : found, cuff = pieceOn(kind, 'cuff', made), arms = (worn?.sleeves ?? []).map((a) => (cuff ? cuffed(a, cuff) : a)), sleeved = { on: [1, -1].map((s) => arms.some((a) => a.arm.s === s)), shelf: worn?.shelf ?? 0 }; if (arms.length) outline = worn!.body
  const top = bodice(m, spacing * 0.9, off, arms.map((a) => a.arm.s)), upper = cutFrom(kind, 'bodice') ? top.panels : [], n = upper.length
  const collar = n ? pieceOn(kind, 'neck', made) : undefined, belt = n ? undefined : pieceOn(kind, 'waist', made) // what hangs from the waist is cut shorter by its band, so that the top is where it was drawn
  const from = n ? waistY : clamp(bandOf(outline), 0.75, waistY + 0.08) - (belt?.deep ?? 0), d = read(outline, m, from, waistY, sleeved, spacing), e = behind ? read(arms.length ? sleevesOf(behind, m, sleeves).body : behind, m, from, waistY, sleeved, spacing) : d, full = !n || d.bottom < waistY - 0.06 // shortcut: a top that ends at the waist is cut straight across
  /** what hangs by itself is as wide at its top as the body is there, with the ease of a top */
  const snug = () => { const round = m.ring(from, () => look.ease).girth / (2 * top.wide.reduce((a, b) => a + b, 0)); return top.wide.map((v) => v * round) }
  const drafted = [...upper, ...(full ? skirt(m, { ...d, bottom: Math.min(d.bottom, e.bottom) }, top.waist, n ? top.wide : snug(), from, look) : []), ...arms.map((a) => { const hole = top.armhole(a.arm.s); return sleevePanel(a, hole.front, hole.back, m, spacing, off) })]
  // --- makings the cloth is cut for: a front that is open, a slit up a side seam, a vent up the middle of the back
  const said = saidOf(kind, made), slits = said.slit === 'both' ? [1, -1] : said.slit === 'right' ? [1] : said.slit === 'left' ? [-1] : []
  const low = Math.min(d.bottom, e.bottom), slitTop = Math.min(low + 0.3, lerp(low, from, 0.6))
  /** A slit and a vent take no cloth away: the cloth is parted along a line, after everything else is cut. */
  const part = (s: Sewn) => { if (!slits.length && said.vent !== 'vent') return s; let P = s.pos; const lies = (s: Sewn) => { const n = s.pos.length / 3, arm = new Uint8Array(n), back = new Uint8Array(n).fill(1); s.tri.forEach((v, t) => { const p = s.panels[s.panel[(t / 3) | 0]]; if (p.arm) arm[v] = 1; if (p.side !== 'back') back[v] = 0 }); return { arm, back } }
    const mean = (s: Sewn, t: number, x: number) => (s.pos[s.tri[t * 3] * 3 + x] + s.pos[s.tri[t * 3 + 1] * 3 + x] + s.pos[s.tri[t * 3 + 2] * 3 + x]) / 3, all = (s: Sewn, t: number, ok: (v: number) => boolean) => [0, 1, 2].every((k) => ok(s.tri[t * 3 + k]))
    if (s.panels.some((p) => p.side === 'back' && p.key.startsWith('skirt') && halfOf(p.key))) { if (said.vent === 'vent') s = unpicked(s, 'skirt.back', low + 0.18); P = s.pos } else if (said.vent === 'vent') { const { back } = lies(s); s = slit(s, (v) => P[v * 3], (t) => mean(s, t, 1) < low + 0.18 && all(s, t, (v) => !!back[v] && Math.abs(P[v * 3]) < 0.06)); P = s.pos }
    for (const q of slits) { const { arm } = lies(s), n = P.length / 3, B = 0.03, band = (y: number) => Math.floor((y - low) / B + 50), out: number[] = [], fore: number[] = []
      // where the side of the garment is, a band of height at a time: the point furthest out, and how far forward it lies
      for (let v = 0; v < n; v++) if (!arm[v]) { const k = band(P[v * 3 + 1]); if (out[k] === undefined || P[v * 3] * q > out[k]) { out[k] = P[v * 3] * q; fore[k] = P[v * 3 + 2] } }
      const side = (y: number, of: number[]) => { const u = (y - low) / B + 50 - 0.5, k = Math.floor(u), a = of[k] ?? of[k + 1] ?? 0, b = of[k + 1] ?? a; return lerp(a, b, u - k) }
      s = slit(s, (v) => P[v * 3 + 2] - side(P[v * 3 + 1], fore), (t) => mean(s, t, 1) < slitTop && all(s, t, (v) => !arm[v] && P[v * 3] * q > side(P[v * 3 + 1], out) * 0.6)); P = s.pos }
    return s }
  const finish = (s: Sewn) => { s = halves(s); const P = s.pos
  s = trim(s, (v, p) => { const x = P[v * 3], y = P[v * 3 + 1]; if (s.panels[p].arm) return 0.1; const f = s.panels[p].key.startsWith('bodice') && y > waistY + (full ? 0.03 : -1) ? Math.min(behind ? (s.panels[p].side === 'back' ? e : d).top(x, y, false) : d.top(x, y, s.panels[p].side === 'back'), full ? 9 : y - d.bottom - up) : y < from - 0.1 ? y - lerp((behind ? e.hem : d.hemBack)(x), d.hem(x), step(-0.12, 0.12, P[v * 3 + 2])) - up : 0.1; return d.open && s.panels[p].side === 'front' ? Math.min(f, d.open(x, y)) : f }, spacing)
  s = part(s); evenCut(s, waistY + 0.03, wholeOf); // a front that is open is opened after that: evened together with the neck, the corner between them would be lost
  if (said.front === 'open') s = opened(s, 0.012, spacing)
  if (!s.tri.length || s.pos.some((v) => !Number.isFinite(v))) throw new Error('No pattern fits this drawing.'); return s }
  const X = (a: Pt, b: Pt, c: Pt) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), crossing = (l: Pt[], k: Pt[]) => l.some((a, i) => i > 0 && k.some((c, j) => j > 0 && X(l[i - 1], a, k[j - 1]) * X(l[i - 1], a, c) <= 0 && X(k[j - 1], c, l[i - 1]) * X(k[j - 1], c, a) <= 0))
  /** where it opens in the middle its pieces are parted there. A garment that cannot be parted so is cut whole, and says why. */
  const opens = opensOf(kind, made).map((o) => o.at), keys = drafted.map((p) => p.key).filter((k) => opens.some((at) => k === `bodice.${at}` || k === `skirt.${at}`)); let whole = ''
  const sewnUp = (p: Panel[], own: FlatCut[] = []) => { whole = ''; if (keys.length) try { const mid = middleCuts(p, keys, spacing); if (!mid.some((a) => own.some((b) => a.panel === b.panel && crossing(a.line, b.line)))) return finish(sew(p, spacing, [...own, ...mid])); whole = 'It cannot be parted down the middle, because a seam of your own runs across there.' } catch { whole = 'It cannot be parted down the middle.' } return finish(sew(p, spacing, own)) }
  /** the edge goes on last: seams of one's own are laid on the garment without it */
  const hemmed = (s: Sewn) => (edging ? edged(s, edging, waistY + 0.1) : s)
  const { made: plain, panels, unmoved } = sewnWith(drafted, moves, (p) => (seams.length ? finish(sew(p, spacing)) : sewnUp(p))), mesh = (s: Sewn) => { 
    const on = { sewn: hemmed(s), edges: [] as EdgeOf[] }, unsewn: Record<string, string> = whole ? { middle: whole } : {}, put = (piece: SewnOn, where: Where) => { const next = banded(on.sewn, piece, where); on.sewn = next.sewn; on.edges.push(...next.edges); if (next.why) unsewn[piece.edge] = next.why; return next.from }
    if (belt) put(belt, atWaist(belt, from - 0.05, whole ? [] : opens)); if (cuff) { for (const a of arms) put(cuff, atWrist(a, cuff, off)); if (!arms.length) unsewn.cuff = 'There are no sleeves here to put a cuff on.' }
    const inks = collar && put(collar, collar.lies ? overShoulders(collar, m.fig, on.sewn, off) : atNeck(collar, m.shoulder, said.front, off)), g = toMesh(on.sewn, m.fig, from, d, !n, arms), left = g.pattern!; if (Object.keys(unsewn).length) left.unsewn = unsewn
    for (const [v, u] of inks ?? []) { g.uvs.copyWithin(v * 2, u * 2, u * 2 + 2); if (collar?.lies) g.hold[v] = Math.min(g.hold[v], 0.006) } // nothing is drawn above the neck: the collar has the colour of the edge it is sewn to
     left.edges = (all) => { const l = edgesLeft(drafted, panels, left.panels, all); return withBand(all ? [...l, ...middleEdges(left.panels)] : l, on.edges, all) }; if (unmoved) left.unmoved = unmoved; return g }
  if (!seams.length) return mesh(plain)
  // seams of one's own: each line is laid on the garment as it stands, seen from the side it was drawn on, and the pieces are sewn again with the lines in them. A line that cannot be laid is left out, and why is kept.
  const unlaid: Record<string, string> = {}, why = (e: unknown) => { if (e instanceof CannotLay) return e.message; if (e instanceof CannotCut) return 'That line cannot be cut here. Draw it a little to one side.'; throw e }
  let cuts: FlatCut[] = [], s = plain
  for (const seam of seams) { const back = seam.side === 'back'; try { const mine = layLine(plain, back ? seam.line.map(([x, y]): Pt => [-x, y]) : seam.line, seam.id, { h: spacing, back }).cuts; if (mine.some((a) => cuts.some((b) => a.panel === b.panel && crossing(a.line, b.line)))) { unlaid[seam.id] = 'That line crosses another seam of your own. Two of them cannot cross.'; continue }
      const more = [...cuts, ...mine], next = finish(sew(panels, spacing, more)); cuts = more; s = next } catch (e) { unlaid[seam.id] = why(e) } }
  if (keys.length) s = sewnUp(panels, cuts)
  const g = mesh(s); if (Object.keys(unlaid).length) g.pattern!.unlaid = unlaid; return g
}
/** how high the highest cloth of a garment is */
const topOf = (g: GarmentMesh) => { let y = -Infinity; for (let i = 1; i < g.positions.length; i += 3) y = Math.max(y, g.positions[i]); return y }
/** The front parted down its middle, `gap` to either side: straight on the flat pieces, whose middle is their fold. */
function opened(s: Sewn, gap: number, h: number): Sewn {
  const mid = (s: Sewn, t: number) => /^(bodice|skirt)\.front(\/|$)/.test(s.panels[s.panel[(t / 3) | 0]].key), X = new Map<number, number>(), F = new Map<number, number>(); s.tri.forEach((v, t) => { if (mid(s, t) && !X.has(v)) X.set(v, s.flat[t][0]) })
  // first apart, and then each side back to its line: a thread that ran from one side to the other would not be seen to cross the two. Beside the fold and not on it, where points of the cloth lie
  const FOLD = gap / 3; s = slit(s, (v) => (X.get(v) ?? 1) - FOLD, (t) => mid(s, t * 3)); s.tri.forEach((v, t) => { if (!mid(s, t) || F.has(v)) return; const o = t - (t % 3), right = s.flat[o][0] + s.flat[o + 1][0] + s.flat[o + 2][0] > FOLD * 3; F.set(v, (right ? s.flat[t][0] : -s.flat[t][0]) - gap) })
  const r = trim(s, (v) => F.get(v) ?? 0.1, h), n = r.pos.length / 3, once = new Map<number, [number, number]>(), rim = new Set<number>(); r.tri.forEach((a, t) => { const b = r.tri[t % 3 === 2 ? t - 2 : t + 1], k = Math.min(a, b) * n + Math.max(a, b); if (!once.delete(k)) once.set(k, [a, b]) }); for (const e of once.values()) e.forEach((v) => rim.add(v))
  // the scissors went from thread to thread: what lies beside the line is laid on it
  const moved = new Set<number>(); r.tri.forEach((v, t) => { const [x, y] = r.flat[t], by = Math.sign(x) * gap - x; if (!mid(r, t) || !rim.has(v) || Math.abs(by) > h * 0.4) return; r.flat[t] = [x + by, y]; if (!moved.has(v)) { moved.add(v); r.pos[v * 3] += by } })
  const flat = (t: number) => mid(r, t * 3) && [0, 1, 2].every((k) => Math.abs(r.flat[t * 3 + k][0] - Math.sign(r.flat[t * 3][0]) * gap) < 1e-6), keep = <T>(l: T[]) => l.filter((_, t) => !flat((t / 3) | 0)) // a scrap that lies in the line has no width left
  return { ...r, tri: keep(r.tri), flat: keep(r.flat), panel: r.panel.filter((_, t) => !flat(t)) }
}
/** The height a skirt hangs from: its drawn top edge, near the middle. */
function bandOf(outline: Pt[]) { const y = resample(outline, 0.01).filter((p) => Math.abs(p[0]) < 0.096).map((p) => p[1]), mid = (Math.max(...y) + Math.min(...y)) / 2, up = y.filter((v) => v > mid).sort((a, b) => a - b); return up[up.length >> 1] }

/** Ready for the solver and the stage, in the shape both already know. A sleeve rests on its arm as the bodice rests on the trunk. */
export function toMesh(s: Sewn, fig: Figure, from: number, d: Drawing, band: boolean, arms: Sleeve[] = []): GarmentMesh {
  const n = s.pos.length / 3, side = [[], []] as number[][], grain = [[], []] as number[][], panel = [[], []] as number[][], once = new Map<number, number>(), P = fig.positions, V = P.length / 3; for (let t = 0; t < s.tri.length; t += 3) { const w = s.panels[s.panel[t / 3]].side === 'front' ? 0 : 1; side[w].push(s.tri[t], s.tri[t + 1], s.tri[t + 2]); grain[w].push(...s.flat[t], ...s.flat[t + 1], ...s.flat[t + 2]); panel[w].push(s.panel[t / 3]); for (let k = 0; k < 3; k++) { const a = s.tri[t + k], b = s.tri[t + ((k + 1) % 3)], q = Math.min(a, b) * n + Math.max(a, b); once.set(q, (once.get(q) ?? 0) + 1) } }
  const rim = new Uint8Array(n); for (const [k, c] of once) if (c === 1) rim[Math.floor(k / n)] = rim[k % n] = 1
  const skinIndex = new Uint16Array(n * 4), skinWeight = new Float32Array(n * 4), hold = new Float32Array(n).fill(Infinity), uvs = new Float32Array(n * 2), main = (v: number) => { let k = 0; for (let j = 1; j < 4; j++) if (fig.skinWeight[v * 4 + j] > fig.skinWeight[v * 4 + k]) k = j; return fig.bones[fig.skinIndex[v * 4 + k]] }, body: number[] = []
  for (let v = 0; v < V; v += 3) { const b = main(v); if (b.part === 'torso' || b.name.startsWith('clavicle')) body.push(v) }
  // a point is on a sleeve if no piece of the trunk has it; the armhole seam belongs to the bodice
  const trunk = new Uint8Array(n), limb = new Int8Array(n); s.tri.forEach((v, t) => { const a = s.panels[s.panel[(t / 3) | 0]].arm; if (a) limb[v] = a; else trunk[v] = 1 }); const sleeve = (i: number) => (trunk[i] ? undefined : arms.find((a) => a.arm.s === limb[i]))
  const skin = arms.map((a) => { const l: number[] = []; for (let v = 0; v < V; v += 2) if (a.arm.bones.includes(fig.bones.indexOf(main(v)))) l.push(v); return l })
  const nearest = (i: number, among: number[]) => { let best = 0, bd = Infinity; for (const v of among) { const d = (P[v * 3] - s.pos[i * 3]) ** 2 + (P[v * 3 + 1] - s.pos[i * 3 + 1]) ** 2 + (P[v * 3 + 2] - s.pos[i * 3 + 2]) ** 2; if (d < bd) { bd = d; best = v } } for (let k = 0; k < 4; k++) { skinIndex[i * 4 + k] = fig.skinIndex[best * 4 + k]; skinWeight[i * 4 + k] = fig.skinWeight[best * 4 + k] } return Math.sqrt(bd) }
  const row = (i: number) => (Math.round(s.pos[i * 3 + 1] / 0.04) + 5) * 2 + (s.pos[i * 3] > 0 ? 1 : 0), wide = new Float32Array(200); for (let i = 0; i < n; i++) if (!sleeve(i)) wide[row(i)] = Math.max(wide[row(i)], Math.abs(s.pos[i * 3])) // how far out the cloth goes, by height and side
  const reach = (i: number) => { const r = row(i), t = s.pos[i * 3 + 1] / 0.04 + 5 - (r >> 1), q = r + (t < 0 ? -2 : 2); return lerp(wide[r], wide[q] || wide[r], Math.abs(t)) }
  for (let i = 0; i < n; i++) { const a = sleeve(i), y = s.pos[i * 3 + 1]
    // a loose sleeve has room to drop until its top lies on the arm
    if (a) { uvs.set(toUV(a.ink(s.pos[i * 3], y)), i * 2); hold[i] = clamp(nearest(i, skin[arms.indexOf(a)]) * 1.3 + 0.015, 0.02, 0.12); continue }
    uvs.set(toUV(d.ink(s.pos[i * 3], y, reach(i))), i * 2); if (y < from - 0.03) continue
    nearest(i, body); hold[i] = band ? 0.012 : rim[i] ? 0.015 : 0.03 }
  return { positions: new Float32Array(s.pos), uvs, front: new Uint32Array(side[0]), back: new Uint32Array(side[1]), hold, skinIndex, skinWeight, lines: [], sleeves: arms.length > 0, fitted: false, stride: stepOf(arms.length ? s.pos.filter((_, i) => !sleeve((i / 3) | 0)) : s.pos),
    pattern: { grain: new Float32Array(grain.flat()), panel: new Uint8Array(panel.flat()), seams: s.seams, rest: threads(s), panels: outlinesOf(s) } }
}
/** How wide the skirt is at the knee, or at its hem if that is higher, sets how long a step it leaves room for. Legs swing less the nearer the hip. */
function stepOf(pos: number[]) {
  const HIP = 0.95, KNEE = 0.58; let low = 9, l = 9, r = -9; for (let i = 1; i < pos.length; i += 3) low = Math.min(low, pos[i]); if (low > HIP - 0.1) return 1
  const y = Math.max(low + 0.08, KNEE); for (let i = 0; i < pos.length; i += 3) if (Math.abs(pos[i + 1] - y) < 0.08) { l = Math.min(l, pos[i]); r = Math.max(r, pos[i]) }
  return clamp(((r - l - 0.16) / 0.75) * Math.sqrt((HIP - KNEE) / (HIP - y)), 0.25, 0.75)
}
