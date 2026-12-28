import type { Cut, Garment } from './book.ts'
import type { World } from './command.ts'
import { backOf, frontOf } from './edge.ts'
import type { GarmentMesh } from './garment.ts'
import type { Pt } from './geom.ts'
import type { Kind } from './kind.ts'
import { layOut } from './pieces.ts'

/**
 * The seam between the notebook and the pattern engine. Everything outside the engine asks a `Cutter`, and knows nothing of blocks, gores or sleeves.
 * Another engine (a richer one, or one on a server) fills this interface and passes `tests/cutter-contract.ts`; nothing else changes.
 */
/** What is asked for: a shape seen from the front, and from behind where the back differs. Body metres. Never a colour or a cloth. */
export interface Order { kind: Kind; front: Pt[]; back?: Pt[]; /** left out: cloth drawn down an arm is a sleeve */ sleeves?: boolean; /** how many garments are worn under it */ layer?: number }
export interface Cutter {
  /** Why this shape cannot be cut, in words for a person. Nothing if it can be tried. */
  refuses(order: Order): string | undefined
  /** Cut the pieces and sew them round the body. Throws when no pattern fits. The pieces are in `pattern.panels`, each with a key that refining the shape does not change. */
  cut(order: Order): GarmentMesh
}
/** A cut pattern as an order. */
export const orderOf = (c: Pick<Cut, 'kind' | 'edge' | 'sleeves'>, layer = 0): Order => ({ kind: c.kind, front: frontOf(c.edge), back: Object.keys(c.edge.back).length ? backOf(c.edge) : undefined, sleeves: c.sleeves, layer })

/** A cutter with a memory: a pattern whose edge has not changed is not cut again. It also answers what a command asks of the world. */
export class Workroom {
  private done = new WeakMap<object, Map<string, GarmentMesh>>()
  constructor(readonly cutter: Cutter) {}
  /** The sewn garment of a pattern, as worn over `layer` others. Throws when no pattern fits. */
  made(c: Pick<Cut, 'kind' | 'edge' | 'sleeves'>, layer = 0): GarmentMesh {
    let of = this.done.get(c.edge); if (!of) this.done.set(c.edge, (of = new Map()))
    const k = `${c.kind},${c.sleeves},${layer}`; let m = of.get(k); if (!m) of.set(k, (m = this.cutter.cut(orderOf(c, layer)))); return m
  }
  /** The pieces a pattern is cut into, laid flat. Nothing if no pattern fits. */
  laid(c: Pick<Cut, 'kind' | 'edge' | 'sleeves'>) { try { const panels = (this.made(c).pattern?.panels ?? []).filter((p) => p.lines.length), l = layOut(panels); return { ...l, pieces: l.pieces.map((p, i) => ({ ...p, key: panels[i].key })) } } catch { return undefined } }
  readonly world: World = {
    pieces: (g: Garment<unknown>) => (g.cut && this.laid(g.cut)?.pieces.map((p) => ({ key: p.key, name: p.name, wide: p.w, tall: p.h }))) || [],
    fits: (g: Garment<unknown>) => { if (!g.cut) return false; try { this.made(g.cut); return true } catch { return false } },
  }
}
