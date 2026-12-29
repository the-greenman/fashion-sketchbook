import { joined, taut, type Edge, type Half } from './edge.ts'
import type { Pt } from './geom.ts'
import { LIBRARY, type Shape, type Where } from './library.ts'

/** A stretch of the edge that a shape can be put on. */
type Stretch = 'neck' | 'hem'

/**
 * A library of shapes for a stretch of a garment's edge: necklines, hems. A shape is a few pins, written without a size, so it fits whatever
 * garment it is put on. Once it is on, its pins are ordinary pins. The shapes themselves are in `src/library`, and which shelves fit a kind of garment is said by the kind.
 * `u` runs from the middle (0) out to the pin the stretch ends at (1). `v` is how far down, as a part of `deep`.
 */
export type { Shape } from './library.ts'
export const SHAPES: Record<Stretch, { name: string; one: string; shapes: readonly Shape[] }> = {
  neck: { name: 'Necklines', one: 'neckline', shapes: LIBRARY.necklines }, hem: { name: 'Hems', one: 'hem', shapes: LIBRARY.hems },
}
/** Put a shape on its stretch of the edge, on both sides. The pins that held that stretch give way to the shape's own. */
export function putShape(e: Edge, where: Stretch, shape: Shape): Edge {
  const neck = where === 'neck', tip = (h: Half) => h.pins.find((p) => p.id === (neck ? 'in' : 'hem'))!.p[1], high = (tip(e.right) + tip(e.left)) / 2 // the middle is one place, though the ends may not lie level
  const one = (h: Half): Half => {
    const k = h.pins.findIndex((p) => p.id === (neck ? 'in' : 'hem')), end = h.pins[k], at = (u: number, v: number): Pt => [Math.max(0.004, u * end.p[0]), end.p[1] - v * shape.deep]
    const mid = { id: neck ? 'mid' : 'low', p: [0, high - shape.mid * shape.deep] as Pt, ...(shape.sharp && { corner: true as const }) }, own = shape.pins.map(([u, v, c], i) => ({ id: (neck ? 'n' : 'h') + (i + 1), p: at(u, v), ...(c && { corner: true as const }) }))
    return taut(neck ? [mid, ...own, { ...end, corner: true }, ...h.pins.slice(k + 1)] : [...h.pins.slice(0, k), { ...end, corner: true }, ...own.toReversed(), mid])
  }
  const right = one(e.right); return e.left === e.right ? { ...e, right, left: right } : joined(e, right, one(e.left), [...(e.pairs ?? []), ...right.pins.map((p) => p.id).filter((id) => /^[nh]\d+$/.test(id))])
}

/**
 * The library of sleeves. A sleeve is not a stretch of the edge: it is cut to its style, both arms alike, whatever was drawn down the arm.
 * `length` is a share of shoulder to wrist, `width` is times the fitted sleeve at shares of its length.
 */
export const SLEEVES = LIBRARY.sleeves
/** The ways a hem can be cut (`edging.ts`). A pattern keeps a copy of the one it has, so it can be made wider, deeper or into another. */
export const EDGES = LIBRARY.edges
/** A shelf of the library, whatever it holds. */
export const shelf = (where: Where): { name: string; one: string; shapes: readonly { id: string; name: string }[] } => (where === 'sleeve' ? { name: 'Sleeves', one: 'sleeve', shapes: SLEEVES } : where === 'edge' ? { name: 'Edges', one: 'edge', shapes: EDGES } : SHAPES[where])
