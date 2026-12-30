import { toUV, type Figure, type V3 } from './figure.ts'
import type { GarmentMesh } from './garment.ts'
import { dist, even, length, type Pt } from './geom.ts'
import { parted } from './kind.ts'
import { forked, Legs, type DrawnLeg, type Forked, type HalfRing } from './leg.ts'
import { atWaist, banded, withBand } from './band.ts'
import { edged, raised } from './edging.ts'
import { edgesLeft, sewnWith } from './alter.ts'
import type { Move } from './moved.ts'
import type { Edging, Opening, SewnOn } from './library.ts'
import { along } from './mould.ts'
import { evenCut, lerp, outlinesOf, sew, threads, trim, type Panel, type Run, type Sewn } from './sew.ts'
import { blocksOf, type Blocks } from './blocks.ts'

/**
 * Trousers. The drawing says where the waist is, where the legs part, where each leg stops and how wide it is on the way down.
 * The trouser block says how cloth has to be shaped to go round the seat and between the legs: the rise, from waist to fork, is the block's.
 * Below the fork each leg is a front and a back cut as wide as it was drawn. Four pieces: two fronts and two backs, joined by an outseam and
 * an inseam on each leg and by the seam that runs down the middle of the front, between the legs and up the middle of the back.
 */
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v)), step = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
/** The fork of the cloth hangs this far under the body's. */
const UNDER = 0.012
/** A leg of cloth is cut and placed round a leg whose steps and hollows are evened out over this many centimetres each way. */
const EVEN = 3
/** The curve over the hip runs on into the leg, and has met the drawn side of it this far below the fork. */
const HIP = 0.25
/** The dummy from the waist down, as it is and as the solver has it: its legs are thicker there, and cloth cut closer than that would be stretched over them. */
export interface Lower { skin: Legs; solid: Legs }
const dummies = new WeakMap<Figure, Lower>()
export const lowerOf = (fig: Figure) => { let l = dummies.get(fig); if (!l) dummies.set(fig, (l = { skin: new Legs(fig), solid: new Legs(fig, true) })); return l }

type Piece = { side: Pt[]; centre: Pt[]; start: Pt; max: Pt }
/** x of an open line at a height; the line runs downwards */
const xAt = (l: Pt[], y: number) => { if (y >= l[0][1]) return l[0][0]; for (let i = 0; i + 1 < l.length; i++) if (y >= l[i + 1][1]) return lerp(l[i][0], l[i + 1][0], (l[i][1] - y) / (l[i][1] - l[i + 1][1] || 1)); return l.at(-1)![0] }

/**
 * The side seam over the hip: the closest curve that goes round everything it has to clear and never turns inwards on the way. `need` runs downwards, a point a centimetre.
 * The solver's body is made of blocks, so what it measures jumps from one centimetre to the next. A seam that followed it would be cut in steps, and hang in crinkles.
 */
export function hipCurve(need: Pt[]): Pt[] {
  const last = need.length - 1
  // the mean of the points round it. Past an end the line goes on as its own mirror image, so the end stays where it is and the curve runs into it without a kink
  const calm = (l: Pt[], n: number) => l.map(([, y], i): Pt => { if (!i || i === last) return need[i]; let t = 0; for (let k = i - n; k <= i + n; k++) t += k < 0 ? 2 * l[0][0] - l[Math.min(last, -k)][0] : k > last ? 2 * l[last][0] - l[Math.max(0, 2 * last - k)][0] : l[k][0]; return [t / (2 * n + 1), y] })
  const l = calm(need, 2), round: Pt[] = [] // outwards is x getting smaller
  for (const p of l) { while (round.length > 1) { const a = round.at(-2)!, b = round.at(-1)!; if ((b[0] - a[0]) * (a[1] - p[1]) >= (p[0] - a[0]) * (a[1] - b[1])) round.pop(); else break } round.push(p) }
  return calm(l.map(([, y]): Pt => [xAt(round, y), y]), 3)
}

/** The four pieces, each placed round its side of the body. `ease` is how far off the skin this layer lies. */
export function trouserPanels(d: Forked, { skin, solid }: Lower, h: number, ease: number, block: Blocks['trousers']): Panel[] {
  const { waistY } = block, forkY = d.fork, F = block.front as unknown as Piece, B = block.back as unknown as Piece
  const stitches = (l: Pt[]) => Math.max(2, Math.round(length(l) / h)), nSide = Math.round((stitches(F.side) + stitches(B.side)) / 2), nC = { front: stitches(F.centre), back: stitches(B.centre) }
  // --- the block's rise stands for the body's: when the drawn fork is lower, the rise is cut that much longer
  const drop = Math.max(0, skin.crotch - UNDER - forkY), rise = (p: Pt): Pt => [p[0], p[1] + drop * clamp(p[1] / 0.1)], grown = (l: Pt[]) => l.map(rise)
  return ([1, -1] as const).flatMap((s) => {
    const leg = d.legs[s > 0 ? 0 : 1], long = Math.max(0.02, forkY - leg.end), K = Math.max(1, Math.round(long / h)), W0 = { front: F.centre.at(-1)![0] - F.side.at(-1)![0], back: B.centre.at(-1)![0] - B.side.at(-1)![0] }, G0 = W0.front + W0.back
    /** how far off the solver's leg, by share of the way round: as far as it was drawn, where that is further */
    const off = (y: number) => { const a = skin.ring(y), b = solid.ring(Math.max(y, skin.ankle), undefined, EVEN), l = Math.max(0, a.outer + leg.out(y) - b.outer), r = Math.max(0, Math.max(0, b.inner) - Math.max(0, a.inner - leg.inn(y))); return (turn: number) => { const c = Math.sin(turn * 2 * Math.PI); return ease + lerp((l + r) / 2, c > 0 ? l : r, c * c) } }
    // rings a centimetre apart, from above the waist down to the hem
    const top = waistY + 0.06, rings: HalfRing[] = Array.from({ length: Math.ceil((top - leg.end) / 0.01) + 2 }, (_, i) => { const y = top - i * 0.01; return solid.ring(Math.max(y, skin.ankle), y > forkY ? () => ease + 0.004 : off(y), EVEN) })
    const ringAt = (y: number) => { const u = clamp((top - y) / 0.01, 0, rings.length - 1.001), i = Math.floor(u); return { a: rings[i], b: rings[i + 1], f: u - i } }
    /** the girth of the leg `q` metres below the fork: the block's at the fork, the drawing's a little further down */
    const girth = (q: number) => { const { a, b, f } = ringAt(forkY - q); return lerp(G0, lerp(a.girth, b.girth, f), step(0, 0.06, q)) }
    const qs = Array.from({ length: K + 1 }, (_, k) => (long * k) / K)
    const shape = (side: 'front' | 'back') => {
      const P = side === 'front' ? F : B, share = W0[side] / G0, mid = (P.side.at(-1)![0] + P.centre.at(-1)![0]) / 2, wide = (q: number) => girth(q) * share
      const centre = grown(P.centre), fold: [Pt, Pt] = [rise(P.start), rise(P.max)], inner = (y: number) => (y >= fold[0][1] ? xAt(centre, y) : lerp(fold[1][0], fold[0][0], clamp(y / fold[0][1])))
      // --- the block narrows evenly from seat to waist. The solver's body does not: where it is wider than the block the side seam is let out, or the cloth would be stretched over it and pull the legs up
      const block = grown(P.side), top0 = block[0][1], n = Math.max(4, Math.round(top0 / 0.01)), down = Math.min(HIP, long), m = Math.max(1, Math.round(down / 0.01)), band = clamp((d.waist - forkY) / (waistY - forkY)) * top0
      const need = Array.from({ length: n + m + 1 }, (_, i): Pt => { const y = i <= n ? top0 * (1 - i / n) : (-down * (i - n)) / m; if (y <= 0) return [mid - wide(-y) / 2, y]
        const r = ringAt(lerp(forkY, waistY, y / top0)), reach = side === 'front' ? lerp(r.a.cf, r.b.cf, r.f) : lerp(r.a.cb, r.b.cb, r.f), x = xAt(block, y); return [reach > 0 ? Math.min(x, inner(y) - reach) : x, y] })
      // what is above the drawn waist is cut off, so it does not have to clear anything
      const first = Math.max(0, need.findLastIndex((p) => p[1] >= band)), curve = hipCurve(need.slice(first)), lean = (curve[0][0] - curve[3][0]) / (curve[0][1] - curve[3][1]), line = [...need.slice(0, first).map(([, y]): Pt => [curve[0][0] + (y - curve[0][1]) * lean, y]), ...curve]
      /** the side of the leg, `q` below the fork */
      const outer = (q: number) => (q < down ? xAt(line, -q) : mid - wide(q) / 2)
      return { mid, wide, centre, inner, outer, sideLine: [...line.slice(0, n), [outer(0), 0] as Pt] }
    }
    const shapes = { front: shape('front'), back: shape('back') }, round = (q: number) => (['front', 'back'] as const).reduce((t, k) => t + shapes[k].mid + shapes[k].wide(q) / 2 - shapes[k].outer(q), 0)
    return (['front', 'back'] as const).map((side): Panel => {
      const { mid, wide, centre, inner, outer, sideLine } = shapes[side], waistIn = centre[0], waistOut = sideLine[0]
      // --- runs, counter-clockwise with the outseam at x = 0: down the outseam, along the hem, up the inseam, round the fork and up the middle, along the waist
      const o = (i: number) => `o${s}.${i}`, runs: Run[] = [
        { pts: even(sideLine, nSide), ids: Array.from({ length: nSide + 1 }, (_, i) => o(i)) },
        { pts: qs.map((q): Pt => [outer(q), -q]), ids: qs.map((_, k) => o(nSide + k)) },
        { pts: even([[outer(long), -long], [mid + wide(long) / 2, -long]], Math.max(2, Math.round(wide(long) / h))) },
        { pts: qs.map((q): Pt => [mid + wide(q) / 2, -q]).toReversed(), ids: qs.map((_, k) => `i${s}.${k}`).toReversed() },
        { pts: even(centre, nC[side]).toReversed(), ids: Array.from({ length: nC[side] + 1 }, (_, i) => `c${side[0]}.${i}`).toReversed() },
        { pts: even([waistIn, waistOut], Math.max(2, Math.round(dist(waistIn, waistOut) / h))) }]
      // --- where a flat point goes: round the ring at its height, so many metres from the outseam. Above the fork the ring is half the trunk, and the seam down the middle lands on the middle of the body
      const place = ([x0, y]: Pt): V3 => {
        const x = s > 0 ? -x0 : x0, turn = side === 'front' ? -1 : 1
        let Y: number, from: number, scale: (r: HalfRing) => number
        if (y > 0) { const wy = lerp(waistOut[1], waistIn[1], clamp((x - waistOut[0]) / (waistIn[0] - waistOut[0]), -0.2, 1.6)), xs = xAt(sideLine, y), xc = inner(y)
          Y = lerp(forkY, waistY, y / wy); from = x - xs; scale = (r) => { const reach = side === 'front' ? r.cf : r.cb; return reach > 0 ? reach / Math.max(0.02, xc - xs) : r.girth / G0 } }
        else { const q = -y; Y = forkY - q; from = x - outer(q); scale = (r) => r.girth / round(q) }
        const { a, b, f } = ringAt(Y), at = (r: HalfRing) => along(r, r.side + turn * from * scale(r)), p = at(a), q = at(b)
        return [s * Math.max(0.003, lerp(p[0], q[0], f)), Y, lerp(p[1], q[1], f)]
      }
      const turned = s > 0 ? runs.toReversed().map((r) => ({ pts: r.pts.map(([x, y]): Pt => [-x, y]).toReversed(), ids: r.ids?.toReversed() })) : runs
      return { key: `leg.${side}.${s > 0 ? 'r' : 'l'}`, name: `${side === 'front' ? 'Front' : 'Back'} leg`, side, ...(side === 'back' ? { turned: true as const } : {}), runs: turned, place }
    })
  })
}

/** Cut and sewn, standing round the body and ready to hang. Legs that touch are parted; nothing if the drawing is too short for any. */
export function trousers(outline: Pt[], fig: Figure, { layer = 0, spacing = 0.028, edging = undefined as Edging | undefined, moves = [] as Move[], /** its waistband */ belt = undefined as SewnOn | undefined, /** where they open: the band is parted there */ opens = [] as Opening['at'][] } = {}): GarmentMesh | undefined {
  const lower = lowerOf(fig), read = forked(parted(outline, lower.skin.crotch), lower.skin); if (!read) return
  const d = { ...read, legs: read.legs.map((l) => ({ ...l, end: l.end + raised(edging) })) }
  const block = blocksOf(fig).trousers, { waistY } = block, ease = 0.008 + layer * 0.007, band = clamp(d.waist, d.fork + 0.06, waistY) - (belt?.deep ?? 0)
  const drafted = trouserPanels(d, lower, spacing, ease, block), { made, panels, unmoved } = sewnWith(drafted, moves, (p) => sew(p, spacing)); let s = made
  // a waist drawn below the natural one is cut there
  if (band < waistY - 0.02) { const P = s.pos; s = trim(s, (v) => band - P[v * 3 + 1], spacing); evenCut(s, d.fork) }
  if (!s.tri.length || s.pos.some((v) => !Number.isFinite(v))) return
  if (edging) s = edged(s, edging, d.fork)
  const on = belt ? banded(s, belt, atWaist(belt, band - 0.05, opens)) : { sewn: s, edges: [] }, g = toMesh(on.sewn, fig, d, band), left = g.pattern!; left.edges = (all) => { const l = edgesLeft(drafted, panels, left.panels, all); return withBand(l, on.edges, all) }; if (unmoved) left.unmoved = unmoved; return g
}

/** Ready for the solver and the stage. The waistband rests on the hips; each leg of cloth stays near its own leg, as a sleeve stays near its arm. */
function toMesh(s: Sewn, fig: Figure, d: Forked, band: number): GarmentMesh {
  const n = s.pos.length / 3, side = [[], []] as number[][], grain = [[], []] as number[][], panel = [[], []] as number[][], once = new Map<number, number>(), P = fig.positions, V = P.length / 3
  for (let t = 0; t < s.tri.length; t += 3) { const w = s.panels[s.panel[t / 3]].side === 'front' ? 0 : 1; side[w].push(s.tri[t], s.tri[t + 1], s.tri[t + 2]); grain[w].push(...s.flat[t], ...s.flat[t + 1], ...s.flat[t + 2]); panel[w].push(s.panel[t / 3]); for (let k = 0; k < 3; k++) { const a = s.tri[t + k], b = s.tri[t + ((k + 1) % 3)], q = Math.min(a, b) * n + Math.max(a, b); once.set(q, (once.get(q) ?? 0) + 1) } }
  const skinIndex = new Uint16Array(n * 4), skinWeight = new Float32Array(n * 4), hold = new Float32Array(n).fill(Infinity), uvs = new Float32Array(n * 2)
  const main = (v: number) => { let k = 0; for (let j = 1; j < 4; j++) if (fig.skinWeight[v * 4 + j] > fig.skinWeight[v * 4 + k]) k = j; return fig.bones[fig.skinIndex[v * 4 + k]] }
  const trunk: number[] = [], limb: number[][] = [[], []]; for (let v = 0; v < V; v += 2) { const b = main(v); if (b.part === 'torso') trunk.push(v); else if (/^(thigh|calf)/.test(b.name)) limb[P[v * 3] > 0 ? 0 : 1].push(v) } // not the foot: a hem that followed it would be flicked up at every step
  const nearest = (i: number, among: number[]) => { let best = 0, bd = Infinity; for (const v of among) { const q = (P[v * 3] - s.pos[i * 3]) ** 2 + (P[v * 3 + 1] - s.pos[i * 3 + 1]) ** 2 + (P[v * 3 + 2] - s.pos[i * 3 + 2]) ** 2; if (q < bd) { bd = q; best = v } } for (let k = 0; k < 4; k++) { skinIndex[i * 4 + k] = fig.skinIndex[best * 4 + k]; skinWeight[i * 4 + k] = fig.skinWeight[best * 4 + k] } return Math.sqrt(bd) }
  for (let i = 0; i < n; i++) { const x = s.pos[i * 3], y = s.pos[i * 3 + 1]; uvs.set(toUV(d.ink(x, y)), i * 2)
    if (y > band - 0.03) { nearest(i, trunk); hold[i] = 0.012 } else if (y < d.fork - 0.03) hold[i] = clamp(nearest(i, limb[x > 0 ? 0 : 1]) + 0.006, 0.015, 0.3) } // as far as its own leg and no further: looser, and an ankle swings through the hem
  return { positions: new Float32Array(s.pos), uvs, front: new Uint32Array(side[0]), back: new Uint32Array(side[1]), hold, skinIndex, skinWeight, lines: [], sleeves: false, fitted: false, stride: 1,
    pattern: { grain: new Float32Array(grain.flat()), panel: new Uint8Array(panel.flat()), seams: s.seams, rest: threads(s), panels: outlinesOf(s) } }
}
export type { DrawnLeg, Forked }
