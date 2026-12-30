import type { GarmentMesh, Spot, Trims } from './garment.ts'
import { dense, inside, type Pt } from './geom.ts'
import { HUNG, kindSaid, patchOn, pieceOn, saidOf, type Kind, type Side } from './kind.ts'

/** Quiet marks on a sheet for what was said about a garment: lines and dots, in the metres of the body, on the side shown. */
export interface Marks { lines: Pt[][]; dots: Pt[] }

/** Where a line straight up at `x` is inside the outline: its lowest and highest point. */
const up = (o: Pt[], x: number): [number, number] | undefined => { const ys: number[] = []; for (let i = 0; i < o.length; i++) { const a = o[i], b = o[(i + 1) % o.length]; if (a[0] === b[0] || (a[0] - x) * (b[0] - x) > 0) continue; ys.push(a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0])) } return ys.length > 1 ? [Math.min(...ys), Math.max(...ys)] : undefined }
/** The same across at height `y`: leftmost and rightmost. */
const across = (o: Pt[], y: number) => up(o.map(([px, py]): Pt => [py, px]), y)
const dots = (x: number, from: number, to: number, gap = 0.09): Pt[] => { const n = Math.max(1, Math.round((from - to) / gap)); return Array.from({ length: n + 1 }, (_, k): Pt => [x, from - ((from - to) * k) / n]) }

/** the waist of the figure everything is drawn on */
const WAIST = 1.366
/**
 * The marks of a garment's makings on one side of it. `outline` is that side as it lies on the sheet: a back is seen from behind, so the wearer's sides have changed places.
 * Only what fits the kind and the side is marked, and a mark never leaves the cloth.
 */
export function marksOf(kind: Kind, said: Record<string, string> | undefined, side: Side, outline: Pt[], /** how high the waist of the figure is */ waist = WAIST): Marks {
  const made = saidOf(kind, said), m: Marks = { lines: [], dots: [] }, mid = up(outline, 0), hung = HUNG.includes(kind); if (outline.length < 3) return m
  const xs = outline.map((p) => p[0]), ys = outline.map((p) => p[1]), low = Math.min(...ys), high = Math.max(...ys), wide = Math.max(...xs.map(Math.abs))
  const line = (...l: Pt[]) => { const kept = l.filter((p) => inside(outline, p[0], p[1])); if (kept.length > 1) m.lines.push(kept) }, dot = (l: Pt[]) => m.dots.push(...l.filter((p) => inside(outline, p[0], p[1])))
  const down = (x: number, from: number, to: number) => line(...Array.from({ length: 9 }, (_, k): Pt => [x, from - ((from - to) * k) / 8]))
  /** a seam down the middle that opens: a zip is a double line, buttons a row of dots beside a single one, open two lines apart */
  const opens = (how: string, to: number) => { if (!mid) return; const top = mid[1] - 0.004; if (how === 'zip') { down(-0.006, top, to); down(0.006, top, to) } else if (how === 'buttons') { down(0.014, top, to); dot(dots(0, top - 0.03, to + 0.03)) } else if (how === 'open') { down(-0.02, top, to); down(0.02, top, to) } }
  const shaped = (how: string) => { const at = Math.min(0.09, wide * 0.55); for (const s of [1, -1]) { const v = up(outline, s * at); if (!v) continue; if (how === 'panels') down(s * at, v[1] - 0.004, v[0] + 0.004); else if (how === 'darts') hung ? down(s * at, v[1] - 0.004, v[1] - 0.1) : (down(s * at, Math.min(v[1], 1.26), Math.max(v[0], Math.min(v[1], 1.26) - 0.14)), side === 'front' && line([s * wide * 0.9, 1.3], [s * (at + 0.03), 1.29])) } }
  if (side === 'front') { opens(made.front ?? 'closed', low); shaped(made.shaping ?? made.pleats ?? 'plain')
    if (made.pleats === 'pleats') for (const s of [1, -1]) for (const x of [0.06, 0.085]) { const v = up(outline, s * x); if (v) down(s * x, v[1] - 0.004, v[1] - 0.07) }
    if (mid && made.fly && made.fly !== 'none') { const t = mid[1] - 0.004; down(0, t, t - 0.17); line([0.035, t], [0.035, t - 0.12], [0.028, t - 0.15], [0, t - 0.17]); if (made.fly === 'buttons') dot(dots(0.018, t - 0.04, t - 0.13, 0.045)) } }
  else { if (mid) opens(made.back ?? 'closed', Math.max(low, mid[1] - (kindSaid(kind).backOpens ?? Infinity))); shaped(made.backShaping ?? made.seat ?? 'plain')
    if (mid && made.fastening === 'back') { down(-0.006, mid[1] - 0.004, mid[1] - 0.18); down(0.006, mid[1] - 0.004, mid[1] - 0.18) }
    if (mid && made.vent === 'vent') { down(0, mid[0] + 0.16, mid[0] + 0.004); line([0, mid[0] + 0.16], [0.03, mid[0] + 0.13]) } }
  // --- on both sides
  const deep = pieceOn(kind, 'waist', said)?.deep ?? 0.035, patch = patchOn(kind, said)
  if (patch && side === 'front') { const top = (hung ? Math.min(high, waist) : waist) - patch.down, w = patch.wide / 2, low = top - patch.deep; for (const s of patch.both ? [1, -1] : [-1]) { const x = patch.out * s; const round: Pt[] = [[x - w, top], [x - w, low + 0.02], [x - w + 0.02, low], [x + w - 0.02, low], [x + w, low + 0.02], [x + w, top], [x - w, top]]; let run: Pt[] = []
    for (const p of [...dense(round, 0.005), undefined]) if (p && inside(outline, p[0], p[1])) run.push(p); else { line(...run); run = [] } /* where the drawing is narrower than the cloth, only what is on it */ } }
  if (hung && made.waist && made.waist !== 'plain') { const w = across(outline, high - deep); if (w) { line(...Array.from({ length: 9 }, (_, k): Pt => [w[0] + 0.004 + ((w[1] - w[0] - 0.008) * k) / 8, high - deep])); if (made.waist === 'elastic') dot(Array.from({ length: 7 }, (_, k): Pt => [w[0] + ((w[1] - w[0]) * (k + 1)) / 8, high - 0.018])); if (made.waist === 'tie' && side === 'front') line([-0.05, high - 0.07], [0, high - 0.02], [0.05, high - 0.07]) } }
  // the wearer's right is where x is positive from the front, and where it is negative from behind
  const flank = (s: number, to: number, from: number) => { const lineUp = Array.from({ length: 9 }, (_, k): Pt => { const y = from + ((to - from) * k) / 8, w = across(outline, y); return [w ? (s > 0 ? w[1] - 0.012 : w[0] + 0.012) : 0, y] }); line(...lineUp) }
  const turn = side === 'front' ? 1 : -1
  if (made.slit && made.slit !== 'none') for (const s of made.slit === 'both' ? [1, -1] : [made.slit === 'right' ? 1 : -1]) flank(s * turn, low + 0.28, low + 0.012)
  if (made.fastening === 'side') flank(-turn, high - 0.2, high - 0.012)
  if (made.hems === 'turned') for (const s of [1, -1]) { const v = up(outline, s * wide * 0.5); if (v) line([s * wide * 0.5 - 0.05, v[0] + 0.035], [s * wide * 0.5, v[0] + 0.035], [s * wide * 0.5 + 0.05, v[0] + 0.035]) }
  return m
}

/** These are cut into the cloth, so nothing is sewn on for them. */
const CUT_FOR: Record<string, string[]> = { front: ['open'], slit: ['left', 'right', 'both'], vent: ['vent'] }
/**
 * What is sewn on to a cut garment for the makings the cloth is not cut for: a button at every dot, a line of stitching along every line.
 * Each lands on the outermost cloth under its mark, seen from the side it is on. `back` is the outline seen from behind; left out, the back is as the front.
 */
export function trimsOf(g: GarmentMesh, kind: Kind, said: Record<string, string> | undefined, front: Pt[], back?: Pt[]): Trims | undefined {
  const sewn = Object.fromEntries(Object.entries(said ?? {}).filter(([k, v]) => !CUT_FOR[k]?.includes(v) && !kindSaid(kind).makings.some((m) => m.id === k && m.choices.some((c) => c.id === v && (c.piece || c.patch))))), t: Trims = { buttons: [], lines: [] }, P = g.positions; if (!Object.keys(sewn).length) return
  for (const side of ['front', 'back'] as const) { const m = marksOf(kind, sewn, side, side === 'front' ? front : (back ?? front.map(([x, y]): Pt => [-x, y]))), T = g[side], turn = side === 'front' ? 1 : -1; if (!m.lines.length && !m.dots.length) continue
    const spot = ([mx, y]: Pt): Spot | undefined => { const x = mx * turn; let best: Spot | undefined, far = -Infinity
      for (let i = 0; i < T.length; i += 3) { const a = T[i], b = T[i + 1], c = T[i + 2], ax = P[a * 3], ay = P[a * 3 + 1], bx = P[b * 3], by = P[b * 3 + 1], cx = P[c * 3], cy = P[c * 3 + 1], den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy); if (Math.abs(den) < 1e-12) continue
        const u = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / den, v = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / den, w = 1 - u - v; if (u < -1e-6 || v < -1e-6 || w < -1e-6) continue
        const z = (u * P[a * 3 + 2] + v * P[b * 3 + 2] + w * P[c * 3 + 2]) * turn; if (z > far) { far = z; best = { v: [a, b, c], w: [u, v, w], side } } }
      return best }
    t.buttons.push(...m.dots.map(spot).filter((s) => !!s)); for (const l of m.lines) { const on = l.map(spot).filter((s) => !!s); if (on.length > 1) t.lines.push(on) } }
  return t.buttons.length || t.lines.length ? t : undefined
}
