import type { EdgeOf } from './garment.ts'
import type { Pt } from './geom.ts'
import { halfOf, MIDDLE } from './half.ts'
import { CannotCut, evenKeep, rimOf, type FlatCut, type Panel, type Sewn } from './sew.ts'

/**
 * A seam down the middle of the front or the back, where a garment opens with a zip or with buttons. A piece is folded there on its flat, so the seam is a straight line at 0.
 * It is laid as a seam of one's own is, and its two halves are called right and left, as the wearer has them: `bodice.back/middle.r`. On the figure it is closed.
 */
const HALF = new RegExp(`/${MIDDLE}\\.[ab](?=/|$)`)

/** The line down the middle of each of the pieces, from rim to rim. */
export function middleCuts(panels: readonly Panel[], keys: readonly string[], h: number): FlatCut[] {
  return panels.flatMap((p, panel) => {
    if (!keys.includes(p.key)) return []
    const rim = rimOf(p).pts, ys = rim.flatMap((a, i) => { const b = rim[(i + 1) % rim.length]; return Math.abs(a[0]) < 1e-9 ? [a[1]] : a[0] * b[0] < 0 && Math.abs(b[0]) >= 1e-9 ? [a[1] + ((b[1] - a[1]) * a[0]) / (a[0] - b[0])] : [] }), low = Math.min(...ys), high = Math.max(...ys)
    if (!(high - low > h)) throw new CannotCut(`${p.key} has no middle`)
    // going up, what has x below 0 is left of the line. `a` is to be the wearer's right, whichever way the piece is turned
    const right = p.place([-0.02, high - 0.02])[0] > 0; return [{ seam: MIDDLE, panel, line: evenKeep([[0, low], [0, high]], Math.max(2, Math.round((high - low) / h))), hand: right ? 1 : -1 }]
  })
}
/** The two halves by the names they have in saved work. */
export const halves = (s: Sewn): Sewn => ({ ...s, panels: s.panels.map((p) => { const m = HALF.exec(p.key); return m ? { ...p, key: p.key.replace(HALF, m[0].endsWith('a') ? `/${MIDDLE}.r` : `/${MIDDLE}.l`), ...(p.key.endsWith(m[0]) && p.key.split('/').length === 2 && { name: `Half ${p.name.replace(/, part \d+$/, '').toLowerCase()}` }) } : p }) })

/** The seam as an edge of each half, as much of it as is there once the garment is cut to its drawing. */
export function middleEdges(cut: readonly { key: string; lines: Pt[][] }[]): EdgeOf[] {
  const at = new Map<string, { piece: string; half: string; ys: number[]; side: number }>()
  for (const c of cut) { const m = new RegExp(`/${MIDDLE}\\.([lr])(?=/|$)`).exec(c.key); if (!m) continue; const piece = c.key.split('/')[0], k = `${piece} ${m[1]}`, e = at.get(k) ?? { piece, half: m[1], ys: [], side: 0 }; at.set(k, e); for (const [x, y] of c.lines.flat()) { if (Math.abs(x) < 1e-5) e.ys.push(y); e.side += x } }
  const all = [...at.values()].filter((e) => e.ys.length > 1).map((e) => ({ ...e, top: Math.max(...e.ys), low: Math.min(...e.ys) }))
  return all.flatMap((e): EdgeOf[] => { const o = all.find((x) => x.piece === e.piece && x.half !== e.half), line: Pt[] = [[0, e.top], [0, e.low]], long = e.top - e.low; if (!o || long < 0.02) return []
    return [{ piece: e.piece, edge: `${MIDDLE}.${e.half}`, long, from: line[0], to: line[1], line: [line], drafted: [line], kept: [0, 1], out: [e.side > 0 ? -1 : 1, 0], sewnTo: { piece: e.piece, edge: `${MIDDLE}.${o.half}`, long: o.top - o.low } }] })
}
/** The seam down the middle of these pieces left open below a height, as a vent is: each half has points of its own there. */
export function unpicked(s: Sewn, piece: string, below: number): Sewn {
  const of = (t: number) => { const k = s.panels[s.panel[(t / 3) | 0]].key; return k.split('/')[0] === piece ? halfOf(k) : undefined }, right = new Set<number>(); s.tri.forEach((v, t) => { if (of(t) === 'r') right.add(v) })
  const pos = [...s.pos], own = new Map<number, number>(), tri = s.tri.map((v, t) => { if (of(t) !== 'l' || !right.has(v) || s.pos[v * 3 + 1] >= below) return v; let k = own.get(v); if (k === undefined) { k = pos.length / 3; pos.push(...s.pos.slice(v * 3, v * 3 + 3)); own.set(v, k) } return k })
  return { ...s, pos, tri, seams: s.seams.filter(([a, b]) => !own.has(a) && !own.has(b)) }
}
