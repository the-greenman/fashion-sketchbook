import { taut, type Edge, type Half } from './edge.ts'
import type { Pt } from './geom.ts'
import type { Where } from './kind.ts'
import type { SleeveCut } from './sleeve.ts'

/**
 * A library of shapes for a stretch of a garment's edge: necklines, hems. A shape is a few pins, written without a size, so it fits whatever
 * garment it is put on. Once it is on, its pins are ordinary pins. Which libraries fit a kind of garment is said by the kind (`kind.ts`).
 * `u` runs from the middle (0) out to the pin the stretch ends at (1). `v` is how far down, as a part of `deep`.
 */
export interface Shape { id: string; name: string; /** metres from the end pin down to the middle, when `mid` is 1 */ deep: number; /** where the middle is, in `v`; and whether the thread turns a corner there */ mid: number; sharp?: true; /** the pins between the middle and the end, from the middle outwards */ pins: readonly (readonly [u: number, v: number, corner?: 1])[] }
export const SHAPES: Record<Exclude<Where, 'sleeve'>, { name: string; one: string; shapes: readonly Shape[] }> = {
  neck: { name: 'Necklines', one: 'neckline', shapes: [
    { id: 'round', name: 'Round', deep: 0.07, mid: 1, pins: [[0.7, 0.7]] }, { id: 'scoop', name: 'Scoop', deep: 0.15, mid: 1, pins: [[0.75, 0.75]] }, { id: 'boat', name: 'Boat', deep: 0.03, mid: 1, pins: [[0.5, 0.8]] },
    { id: 'v', name: 'V', deep: 0.16, mid: 1, sharp: true, pins: [] }, { id: 'deep-v', name: 'Deep V', deep: 0.28, mid: 1, sharp: true, pins: [] }, { id: 'square', name: 'Square', deep: 0.13, mid: 1, pins: [[0.8, 1, 1]] },
    { id: 'sweetheart', name: 'Sweetheart', deep: 0.14, mid: 1, sharp: true, pins: [[0.45, 1.25], [0.85, 0.85, 1]] }, { id: 'keyhole', name: 'Keyhole', deep: 0.07, mid: 2.6, pins: [[0.1, 2.2], [0.12, 1, 1]] },
  ] },
  hem: { name: 'Hems', one: 'hem', shapes: [
    { id: 'level', name: 'Level', deep: 0.1, mid: 0, pins: [] }, { id: 'curved', name: 'Curved', deep: 0.07, mid: 1, pins: [[0.6, 0.7]] }, { id: 'shirt', name: 'Shirt tail', deep: 0.09, mid: 1, pins: [[0.55, 1], [0.9, 0.25]] },
    { id: 'point', name: 'Point', deep: 0.16, mid: 1, sharp: true, pins: [] }, { id: 'arch', name: 'Arch', deep: 0.1, mid: -1, pins: [[0.6, -0.7]] },
  ] },
}
/** Put a shape on its stretch of the edge, on both sides. The pins that held that stretch give way to the shape's own. */
export function putShape(e: Edge, where: Exclude<Where, 'sleeve'>, shape: Shape): Edge {
  const one = (h: Half): Half => {
    const neck = where === 'neck', k = h.pins.findIndex((p) => p.id === (neck ? 'in' : 'hem')), end = h.pins[k], at = (u: number, v: number): Pt => [Math.max(0.004, u * end.p[0]), end.p[1] - v * shape.deep]
    const mid = { id: neck ? 'mid' : 'low', p: [0, end.p[1] - shape.mid * shape.deep] as Pt, ...(shape.sharp && { corner: true as const }) }, own = shape.pins.map(([u, v, c], i) => ({ id: (neck ? 'n' : 'h') + (i + 1), p: at(u, v), ...(c && { corner: true as const }) }))
    return taut(neck ? [mid, ...own, { ...end, corner: true }, ...h.pins.slice(k + 1)] : [...h.pins.slice(0, k), { ...end, corner: true }, ...own.toReversed(), mid])
  }
  const right = one(e.right); return { ...e, right, left: e.left === e.right ? right : one(e.left) }
}

/**
 * The library of sleeves. A sleeve is not a stretch of the edge: it is cut to its style, both arms alike, whatever was drawn down the arm.
 * `length` is a share of shoulder to wrist, `width` is times the fitted sleeve at shares of its length.
 */
export const SLEEVES: readonly (SleeveCut & { id: string; name: string })[] = [
  { id: 'short', name: 'Short', length: 0.3, width: [[0, 1.15], [1, 1.15]] }, { id: 'elbow', name: 'Elbow', length: 0.5, width: [[0, 1.1], [1, 1.1]] }, { id: 'three-quarter', name: 'Three quarter', length: 0.75, width: [[0, 1.1], [1, 1.1]] }, { id: 'full', name: 'Full', length: 1, width: [[0, 1.1], [1, 1.1]] },
  { id: 'flutter', name: 'Flutter', length: 0.3, width: [[0, 1.2], [1, 2]] }, { id: 'flared', name: 'Flared', length: 1, width: [[0, 1.1], [0.2, 1.1], [1, 2.2]] }, { id: 'bell', name: 'Bell', length: 1, width: [[0, 1.1], [0.55, 1.1], [1, 2.8]] },
  { id: 'puff', name: 'Puff', length: 0.3, width: [[0, 1.6], [1, 1.8]], head: { wide: 1.4, tall: 1.25 }, drawnIn: true }, { id: 'bishop', name: 'Bishop', length: 1, width: [[0, 1.1], [0.3, 1.2], [1, 2]], drawnIn: true },
]
/** A shelf of the library, whatever it holds. */
export const shelf = (where: Where): { name: string; one: string; shapes: readonly { id: string; name: string }[] } => (where === 'sleeve' ? { name: 'Sleeves', one: 'sleeve', shapes: SLEEVES } : SHAPES[where])
