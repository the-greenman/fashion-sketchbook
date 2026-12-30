import { blocksOf } from './blocks.ts'
import type { Figure } from './figure.ts'
import type { Legs } from './leg.ts'
import type { Ratios, Sizes } from './measures.ts'
import { along, Mould } from './mould.ts'

/** The tape measure: what a dressmaker writes down before drafting, read off a body. Whoever drafts gets numbers and no body. */
const mm = (v: number) => Math.round(v * 1000)

/** Where a body is measured, by height. */
export interface Marks { waist: number; bust: number; hip: number; crotch: number; knee: number; neck: number }
const known = new WeakMap<Figure, { mould: Mould; at: Marks; own: Sizes }>()
/** The five measurements anybody can change, as the figure has them, and where they were taken. */
export function measured(fig: Figure) {
  let r = known.get(fig); if (r) return r
  const mould = new Mould(fig), g = (y: number) => mould.ring(y).girth, { bodice, trousers } = blocksOf(fig), waist = bodice.waistY, crotch = trousers.crotchY
  let hip = crotch; for (let y = crotch; y < waist; y += 0.01) if (g(y) > g(hip)) hip = y
  let bust = 1.48; for (let y = 1.48; y < 1.62; y += 0.01) if (mould.ring(y).p[6][1] > mould.ring(bust).p[6][1]) bust = y
  known.set(fig, (r = { mould, at: { waist, bust, hip, crotch, knee: fig.bones.find((b) => b.name === 'calf_l')!.a[1], neck: bodice.hpsY }, own: { bust: g(bust), waist: g(waist), hip: g(hip), arm: bodice.measurements.shoulderToWrist / 1000, floor: waist } })); return r
}

export interface Tape { waistY: number; measurements: Record<string, number> }
/** For a bodice and its sleeve. `k` is how a shaped body differs from the figure: what lies on the shoulders and arms is not found by looking. Without `waistAt` the waist is where the body is narrowest. */
export function bodiceTape(m: Mould, k?: Ratios, waistAt?: number): Tape & { hpsY: number } {
  const g = (y: number) => m.ring(y).girth
  // --- what a dressmaker would write down
  let waistY = waistAt ?? 1.3; if (waistAt === undefined) for (let y = 1.3; y <= 1.46; y += 0.01) if (g(y) < g(waistY)) waistY = y
  // where to look: higher up on a longer back, and never so high as to meet the head
  const up = (y: number) => 1.37 + (y - 1.37) * (k?.back ?? 1)
  let bustY = up(1.48); for (let y = up(1.48); y < up(1.62); y += 0.01) if (m.ring(y).p[6][1] > m.ring(bustY).p[6][1]) bustY = y
  const top = (x: number) => { for (let y = up(1.79); y > 1.5; y -= 0.004) if (m.shoulder.depthIn(x, y) > 0) return y; return 0 }
  const hpsX = 0.056 * (k?.neck ?? 1), hpsY = top(hpsX), tipX = 0.138 * (k?.shoulders ?? 1), tipY = top(tipX)
  // the front, from the neck end of the shoulder to the waist: a tape held taut over the skin, from the very top of the shoulder, straight across every hollow
  const taut = (from: number, to: number) => { const h: number[][] = []; for (let i = 0; i <= 200; i++) { const y = from + ((to - from) * i) / 200, z = i ? m.shoulder.front(hpsX, y) : (m.shoulder.front(hpsX, from) + m.shoulder.back(hpsX, from)) / 2; if (Number.isNaN(z)) continue; while (h.length > 1 && (h.at(-1)![0] - h.at(-2)![0]) * (z - h.at(-2)![1]) - (h.at(-1)![1] - h.at(-2)![1]) * (y - h.at(-2)![0]) <= 0) h.pop(); h.push([y, z]) } return h }
  const line = taut(hpsY, waistY), down = (to: number) => line.reduce((l, p, i) => (i && p[0] >= to - 1e-9 ? l + Math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1]) : l), 0), len = down(waistY), toBust = down(line.reduce((a, p) => (Math.abs(p[0] - bustY) < Math.abs(a - bustY) ? p[0] : a), 9))
  const chest = g(bustY), waist = g(waistY)
  return { waistY: +waistY.toFixed(3), hpsY: +hpsY.toFixed(3), measurements: { chest: mm(chest), waist: mm(waist), waistBack: mm(waist * 0.49), underbust: mm(g(bustY - 0.08)), highBust: mm(chest * 0.94), bustSpan: mm(0.132 * (k?.bust ?? 1)), neck: mm(hpsX * 2 * 2.75), hpsToBust: mm(toBust), hpsToWaistFront: mm(len), hpsToWaistBack: mm(hpsY - waistY + 0.02), shoulderToShoulder: mm(tipX * 2 + 0.016), shoulderSlope: Math.round((Math.atan2(hpsY - tipY, tipX - hpsX) * 180) / Math.PI), biceps: mm(0.208 * (k?.upperArm ?? 1)), shoulderToWrist: mm(0.56 * (k?.arm ?? 1)), waistToArmpit: mm((hpsY - waistY) * 0.47), wrist: mm(0.128 * (k?.upperArm ?? 1)) } }
}

/** For trousers, round the seat and between the legs. */
export function trouserTape(m: Mould, legs: Legs, solid: Legs, waistY: number): Tape & { seatY: number; crotchY: number } {
  const { fig } = m, crotch = legs.crotch, knee = fig.bones.find((b) => b.name === 'calf_l')!.a[1]
  // the seat is the widest place low on the trunk: higher up, on somebody with a large waist, it would be the belly
  const low = crotch + (waistY - crotch) * 0.55; let seatY = crotch; for (let y = crotch; y < low; y += 0.01) if (m.ring(y).girth > m.ring(seatY).girth) seatY = y
  const waist = m.ring(waistY)
  // the seat is measured on the body the solver has: its legs are thicker than the figure's and its shapes bridge every hollow, and cloth cut for the figure would be stretched over them
  const EASE = 0.008; for (let y = crotch + 0.01; y < low; y += 0.01) { const a = solid.ring(y, () => EASE), b = solid.ring(seatY, () => EASE); if (a.cf + a.cb > b.cf + b.cb) seatY = y }
  const hips = solid.ring(seatY, () => EASE)
  // the cross seam: down the middle of the front, between the legs, up the middle of the back, where the cloth will lie on that body, and a little under it
  const UNDER = 0.012, corner = (y: number, back: boolean) => { const r = solid.ring(y, () => EASE); return r.cf > 0 ? along(r, r.side + (back ? r.cb : -r.cf))[1] : NaN }
  const run = (z: (y: number) => number) => { let l = 0, py = waistY, pz = z(waistY); for (let y = waistY - 0.01; y > crotch; y -= 0.01) { const q = z(y); if (Number.isNaN(q)) break; l += Math.hypot(y - py, q - pz); py = y; pz = q } return { l: l + (py - crotch) + UNDER, z: pz } }
  const f = run((y) => corner(y, false)), b = run((y) => corner(y, true)), under = f.z - b.z
  return { waistY: +waistY.toFixed(3), seatY: +seatY.toFixed(3), crotchY: +crotch.toFixed(4), measurements: { waist: mm(waist.girth), waistBack: mm(waist.girth - 2 * waist.side), seat: mm(2 * (hips.cf + hips.cb)), seatBack: mm(2 * hips.cb), crossSeam: mm(f.l + b.l + under), crossSeamFront: mm(f.l + under * 0.45),
    knee: mm(legs.ring(knee).girth), waistToFloor: mm(waistY), waistToKnee: mm(waistY - knee), waistToHips: mm((waistY - seatY) * 0.45), waistToSeat: mm(waistY - seatY), waistToUpperLeg: mm(waistY - crotch) } }
}
