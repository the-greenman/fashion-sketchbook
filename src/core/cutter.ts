import type { Cut, Garment, Seam } from './book.ts'
import type { Move } from './moved.ts'
import type { World } from './command.ts'
import { backOf, frontOf } from './edge.ts'
import { fromUV } from './figure.ts'
import type { GarmentMesh } from './garment.ts'
import type { Pt } from './geom.ts'
import type { Measured, Sizes } from './measures.ts'
import { SLEEVES } from './detail.ts'
import type { Kind } from './kind.ts'
import type { SleeveCut } from './sleeve.ts'
import type { Edging } from './library.ts'
import { curved } from './curve.ts'
import { layOut } from './pieces.ts'

/**
 * The seam between the notebook and the pattern engine. Everything outside the engine asks a `Cutter`, and knows nothing of blocks, gores or sleeves.
 * Another engine (a richer one, or one on a server) fills this interface and passes `tests/cutter-contract.ts`; nothing else changes.
 */
/** What is asked for: a shape seen from the front, and from behind where the back differs. Body metres. Never a colour or a cloth. */
export interface Order { kind: Kind; front: Pt[]; back?: Pt[]; /** left out: cloth drawn down an arm is a sleeve */ sleeves?: boolean; /** sleeves cut to a style instead of as drawn */ sleeve?: SleeveCut; /** what is said about the garment's standard elements (`kind.ts`): the engine cuts those it can, and leaves the others to be marked */ made?: Record<string, string>; /** how many garments are worn under it */ layer?: number; /** seams of one's own to cut into the pieces. One that cannot be laid is left out, and `pattern.unlaid` says why. */ seams?: Seam[]; /** how the hem is cut; left out, it is plain */ edging?: Edging; /** edges of pieces moved by hand. One that cannot be moved is left out, and `pattern.unmoved` says why. Which there are, `pattern.edges` says. */ moves?: Move[]; /** cut for these measurements in place of the figure's. The drawing stays the one on the figure: the cutter carries it over. Throws if it cannot cut for anybody else. */ body?: Measured; /** how far apart the points of the cloth are, in metres. Left out, as far as cloth can be worked out while somebody watches. */ thread?: number }
export interface Cutter {
  /** How high the waist is that it cuts to, in metres from the floor: where a top ends and a skirt begins. */
  readonly waist: number
  /** the height of its crotch, where legs part */
  readonly crotch: number
  /** The measurements of the body it cuts to when none are given. */
  readonly sizes: Sizes
  /** Why this shape cannot be cut, in words for a person. Nothing if it can be tried. */
  refuses(order: Order): string | undefined
  /** Cut the pieces and sew them round the body. Throws when no pattern fits. The pieces are in `pattern.panels`, each with a key that refining the shape does not change. */
  cut(order: Order): GarmentMesh
}
/** A cut pattern as an order. */
export const orderOf = (c: Pattern, layer = 0): Order => ({ kind: c.kind, front: frontOf(c.edge), back: Object.keys(c.edge.back).length ? backOf(c.edge) : undefined, sleeves: c.sleeves, sleeve: SLEEVES.find((s) => s.id === c.sleeve), made: c.makings, layer, seams: c.seams, edging: c.edging, moves: c.moves })
type Pattern = Pick<Cut, 'kind' | 'edge' | 'sleeves' | 'sleeve' | 'makings' | 'seams' | 'edging' | 'moves' | 'measures'>

/** Thrown when a pattern is asked for other measurements and whoever drafts for them has not come yet. */
export class NotYet extends Error {}
/** A cutter with a memory: a pattern whose edge has not changed is not cut again. It also answers what a command asks of the world. */
export class Workroom {
  private done = new WeakMap<object, Map<string, GarmentMesh>>()
  constructor(readonly cutter: Cutter, /** how the notebook's pixels are made and looked at, where there are any */ private paper: { blank(): unknown; drawnOn(ink: unknown): boolean } = { blank: () => ({}), drawnOn: () => false }) {}
  /** The sewn garment of a pattern, as worn over `layer` others. Throws when no pattern fits. */
  made(c: Pattern, layer = 0): GarmentMesh {
    let of = this.done.get(c.edge); if (!of) this.done.set(c.edge, (of = new Map()))
    /* everything a pattern says but its edge, which is the first key: a new field is in it without being named */ const k = JSON.stringify({ ...c, edge: 0, from: 0, of: 0, /* the figure wears what is cut for the figure */ measures: 0, layer }); let m = of.get(k); if (!m) of.set(k, (m = this.cutter.cut(orderOf(c, layer)))); return m
  }
  private others = new WeakMap<object, Map<string, GarmentMesh | string>>()
  /** The garment its pieces are of: cut for its own measurements, where it has any. If it cannot be, it is the figure's, and `unsized` says why. */
  sized(c: Pattern): GarmentMesh { const m = this.other(c); return m && typeof m === 'object' ? m : this.made(c) }
  unsized(c: Pattern): string | undefined { const m = this.other(c); return typeof m === 'string' ? m : undefined }
  private other(c: Pattern) {
    if (!c.measures) return; let of = this.others.get(c.edge); if (!of) this.others.set(c.edge, (of = new Map())); const k = JSON.stringify({ ...c, edge: 0, from: 0, of: 0 }); let m = of.get(k); if (m) return m
    try { m = this.cutter.cut({ ...orderOf(c), body: c.measures }) } catch (e) { if (e instanceof NotYet) return; m = 'No pattern fits this drawing for these measurements. The pieces are the figure’s.' }
    if (of.size > 7) of.delete(of.keys().next().value!) /* a finger slides through many */; of.set(k, m); return m
  }
  /** The pieces a pattern is cut into, laid flat. Nothing if no pattern fits. `own`: those of what the figure wears. */
  laid(c: Pattern, own = false) { try { const panels = ((own ? this.made(c) : this.sized(c)).pattern?.panels ?? []).filter((p) => p.lines.length), worn = !own && this.sized(c) !== this.made(c) ? this.made(c).pattern!.panels : undefined, l = layOut(worn ? panels.map((p) => ({ ...p, was: worn.find((q) => q.key === p.key)?.lines.map((o, i) => curved(o, worn.find((q) => q.key === p.key)!.ends?.[i]).line) })) : panels); return { ...l, pieces: l.pieces.map((p, i) => ({ ...p, key: panels[i].key })) } } catch { return undefined } }
  readonly world: World = {
    sizes: () => this.cutter.sizes, unsized: (g: Garment<unknown>) => g.cut && this.unsized(g.cut),
    pieces: (g: Garment<unknown>) => (g.cut && this.laid(g.cut)?.pieces.map((p) => ({ key: p.key, name: p.name, wide: p.w, tall: p.h }))) || [],
    fits: (g: Garment<unknown>) => { if (!g.cut) return false; try { this.made(g.cut); return true } catch { return false } },
    reach: (g: Garment<unknown>) => { try { const u = g.cut && this.made(g.cut).uvs; if (!u?.length) return; let [x0, y0, x1, y1] = [9, 9, -9, -9]; for (let i = 0; i < u.length; i += 2) { x0 = Math.min(x0, u[i]); x1 = Math.max(x1, u[i]); y0 = Math.min(y0, u[i + 1]); y1 = Math.max(y1, u[i + 1]) } return [fromUV([x0, y0]), fromUV([x1, y1])] } catch { return undefined } },
    edges: (g: Garment<unknown>) => { try { const worn = g.cut && this.made(g.cut).pattern, p = g.cut && this.sized(g.cut).pattern; return { edges: p?.edges?.() ?? [], unmoved: { ...p?.unmoved, ...worn?.unmoved }, unsewn: p?.unsewn } } catch { return { edges: [], unmoved: {} } } },
    blank: () => this.paper.blank(), drawnOn: (ink: unknown) => this.paper.drawnOn(ink),
    lays: (g: Garment<unknown>, seam: Seam) => { if (!g.cut) return 'It has no pattern.'; try { return this.cutter.cut(orderOf({ ...g.cut, seams: [...(g.cut.seams ?? []), seam] })).pattern?.unlaid?.[seam.id] } catch { return 'No pattern fits this drawing.' } },
  }
}
