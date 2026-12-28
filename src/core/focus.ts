import * as B from './book.ts'
import { madeOf, twins } from './cloth.ts'
import type { World } from './command.ts'
import { pinsOf } from './edge.ts'
import { mm, notes } from './reading.ts'
import { name, there, type Stop } from './trail.ts'

/** What a person is at: the sheet in front of them, and what is chosen on it. Of the moment: never saved, and no change to the notebook. */
export interface Focus { at: Stop; pin?: { half: string; id: string }; piece?: string; seam?: string; /** an edge of a cut piece */ edge?: { piece: string; edge: string }; /** a print put on once */ placed?: string }

/**
 * A focus as an assistant is told it: the sheet by name, and each chosen thing under the names a command takes, with what is there now.
 * What is no longer in the notebook is left out, not guessed at.
 */
export function told(b: B.Book<unknown>, f: Focus, w: World) {
  const { at } = f; if (!there(b, at)) return { sheet: 'nothing that is still in the notebook', chosen: null }
  const g = at.garment ? b.garments.find((x) => x.id === at.garment) : undefined, onCloth = at.place === 'pattern' || at.place === 'pieces', side = at.side ?? 'front'
  const e = at.place === 'pattern' ? g?.cut?.edge : at.place === 'trace' ? g?.tries.find((t) => t.id === at.attempt)?.edge : undefined
  const pin = f.pin && e && pinsOf(e, side === 'back').find((p) => p.id === f.pin!.id && p.half === f.pin!.half), seam = f.seam ? g?.cut?.seams?.find((s) => s.id === f.seam) : undefined
  const placed = f.placed && at.place === 'pattern' ? g?.placed?.find((p) => p.id === f.placed) : undefined
  // a piece is chosen with its twin, under the key they share
  const cut = f.piece && g?.cut && onCloth ? w.pieces(g).filter((p) => p.key === f.piece || twins(p.key) === f.piece) : []
  const cutEdge = f.edge && g?.cut && at.place === 'pieces' ? w.edges(g).edges.find((e) => e.piece === f.edge!.piece && e.edge === f.edge!.edge) : undefined
  const all = [...(at.place === 'sketch' || at.place === 'pick' ? notes(b, 'sketch', at.sheet!) : []), ...(g ? notes(b, 'garment', g.id) : at.outfit ? notes(b, 'outfit', at.outfit) : [])]
  return {
    sheet: name(b, at), place: at.place, ...(at.outfit && { outfit: at.outfit }), ...(at.sheet && { sketch: at.sheet }),
    ...(g && { garment: g.id, side }), ...(e && { on: at.place === 'pattern' ? 'pattern' : 'tracing' }), ...(at.place === 'trace' && { try: at.attempt }), ...(at.tool && { tool: at.tool }),
    chosen: pin ? { pin: pin.id, half: pin.half, side, x: mm(pin.at[0]), y: mm(pin.at[1]) }
      : cut.length ? { piece: f.piece, names: cut.map((p) => p.name), made: madeOf(g!.made, g!.pieces, cut[0].key) }
      : cutEdge ? { piece: cutEdge.piece, edge: cutEdge.edge, long: mm(cutEdge.long), ...(cutEdge.sewnTo && { sewnTo: `${cutEdge.sewnTo.piece}/${cutEdge.sewnTo.edge}`, thatIsLong: mm(cutEdge.sewnTo.long) }) }
      : placed ? { placed: placed.id, print: placed.print, side: placed.side, x: mm(placed.at[0]), y: mm(placed.at[1]), wide: mm(placed.wide), row: placed.row ?? 1 }
      : seam ? { seam: seam.id, side: seam.side, from: seam.line[0].map(mm), to: seam.line.at(-1)!.map(mm) } : null,
    ...(all.length && { notes: all }),
  }
}
