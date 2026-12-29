import { curved } from './curve.ts'
import type { Pt } from './geom.ts'

/** One cut piece of a pattern, lying flat on the table among the others: metres, x to the right and y down, as a sheet is read. */
export interface Piece { name: string; lines: Pt[][]; x: number; y: number; w: number; h: number; /** its outline as it is on the figure, where it is cut for somebody else */ was?: Pt[][]; /** a flat point (x, y) of the piece, y up, lies at (off[0] + x, off[1] - y) on the sheet */ off: Pt }
export interface Layout { pieces: Piece[]; w: number; h: number }

/**
 * Lays the cut pieces of a pattern out flat, in the order they were cut, in the rows that fill a table `aspect` times as wide as it is tall best.
 * Nothing is turned or scaled: a piece is as large as the cloth it is cut from. `gap` is the room between two pieces, and under each for its name.
 */
export function layOut(panels: readonly { name: string; lines: Pt[][]; ends?: boolean[][]; /** as it is on the figure, where it was cut for somebody else: shown under it as a pale line, the middle and the top of both in the same place */ was?: Pt[][] }[], aspect = 2 / 3, gap = 0.05): Layout {
  const cut = panels.filter((p) => p.lines.length).map((p) => {
    const all = p.lines.flat(), xs = all.map((q) => q[0]), ys = all.map((q) => q[1]), x0 = Math.min(...xs), y1 = Math.max(...ys)
    const w = Math.max(...xs) - x0, h = y1 - Math.min(...ys), o = p.was?.flat(), ox = o?.map((q) => q[0]) ?? [], oy = o?.map((q) => q[1]) ?? [], left = Math.min(...ox), top = Math.max(...oy), ow = o ? Math.max(...ox) - left : 0, dx = (w - ow) / 2
    return { name: p.name, ...(p.was && { was: p.was.map((l) => l.map(([x, y]): Pt => [x - left + dx, top - y])) }), /* the room both of them take */ least: [Math.max(w, ow), Math.max(h, o ? top - Math.min(...oy) : 0)], lines: p.lines.map((l, i) => curved(l, p.ends?.[i]).line.map(([x, y]): Pt => [x - x0, y1 - y])), w, h, off: [-x0, y1] as Pt } // cloth is cut with y up, and a sheet is read with y down
  })
  if (!cut.length) return { pieces: [], w: 0, h: 0 }
  const rows = (wide: number) => { const pieces: Piece[] = []; let x = gap, y = gap, tall = 0, w = 0; for (const p of cut) { const [pw, ph] = p.least; if (x > gap && x + pw + gap > wide) { x = gap; y += tall + gap * 1.6; tall = 0 } const { least: _, ...piece } = p; pieces.push({ ...piece, x: x + (pw - p.w) / 2, y }); x += pw + gap; tall = Math.max(tall, ph); w = Math.max(w, x) } return { pieces, w, h: y + tall + gap * 1.6 } }
  let wide = Math.max(...cut.map((p) => p.least[0])) + 2 * gap, best = rows(wide)
  const size = (r: { w: number; h: number }) => Math.min(aspect / r.w, 1 / r.h) // how large it can be shown on the table: the rows that show it largest are the ones to use
  for (let k = 0; k < 40; k++) { wide *= 1.06; const r = rows(wide); if (size(r) > size(best) * 1.001) best = r }
  return { pieces: best.pieces.map((p) => ({ ...p, off: [p.off[0] + p.x, p.off[1] + p.y] as Pt, lines: p.lines.map((l) => l.map(([x, y]): Pt => [x + p.x, y + p.y])), ...(p.was && { was: p.was.map((l) => l.map(([x, y]): Pt => [x + p.x, y + p.y])) }) })), w: best.w, h: best.h }
}
