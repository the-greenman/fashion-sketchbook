import type { Figure } from './figure.ts'
import { inside, type Pt } from './geom.ts'
import { LIBRARY, type Block, type SewnOn } from './library.ts'

export type { Side, Where } from './library.ts'
import type { Side } from './library.ts'

/**
 * The kinds of garment there are, and every question about a kind. What a kind is, is said in the library (`src/library/kinds.json`) and nowhere else:
 * how it is spoken of, the blocks it is cut from, which makings fit it, and which shelves of shapes. A new kind is one more entry there.
 */
export type Kind = string
export const KINDS = LIBRARY.kinds
export const rank = (k: Kind) => KINDS.findIndex((x) => x.id === k)
export const kindName = (k: Kind) => KINDS[rank(k)].name
/** a kind as a whole: how it is spoken of, its makings, its libraries of shapes */
export const kindSaid = (k: Kind) => KINDS[rank(k)]
/** The kinds a pattern can be cut for, in the order they are offered. The choice on the screen, the first guess and the engine's own tests all read it. */
export const CUT: readonly Kind[] = KINDS.filter((k) => k.offered).sort((a, b) => a.offered! - b.offered!).map((k) => k.id)
/** Whether a kind's pattern is cut from a block. */
export const cutFrom = (k: Kind, block: Block) => kindSaid(k).blocks.includes(block)
/** These hang from their own top edge. */
export const HUNG: readonly Kind[] = KINDS.filter((k) => k.hung).map((k) => k.id)
/** What the top edge of a kind is called. */
export const topOf = (k?: Kind) => (k && HUNG.includes(k) ? 'waist' : 'neck')
/** The makings that fit a kind; with a side, only those offered on that side. */
export const makingsFor = (k: Kind, side?: Side) => kindSaid(k).makings.filter((m) => !side || m.side === 'all' || m.side === side)
/** The piece that is sewn to an edge of a garment for what was said about it, if one is. */
export const pieceOn = (k: Kind, edge: SewnOn['edge'], said?: Record<string, string>) => { const now = saidOf(k, said); for (const m of kindSaid(k).makings) { const p = m.choices.find((c) => c.id === now[m.id])?.piece; if (p?.edge === edge) return p } }
/** What is said about a garment for each making that fits it: the plain choice where nothing was said. What was said for another kind is not read. */
export const saidOf = (k: Kind, said: Record<string, string> = {}): Record<string, string> => Object.fromEntries(kindSaid(k).makings.map((m) => [m.id, m.choices.some((c) => c.id === said[m.id]) ? said[m.id] : m.choices[0].id]))

/** A first guess, from where on the body it was drawn. Coats and socks have to be told apart by hand. */
export function guessKind(outline: Pt[], fig: Figure): Kind {
  const y = outline.map((p) => p[1]), top = Math.max(...y), low = Math.min(...y), at = (n: string) => fig.bones.find((x) => x.name === n)!.a
  const hip = at('thigh_l'), knee = at('calf_l')
  if (top > at('neck_01')[1] + 0.1 && low > at('spine_03')[1]) return 'hat'
  if (top < knee[1] + 0.05) return 'shoes'
  if (low > hip[1] - 0.12) return 'top'
  if (top > at('spine_03')[1]) return 'dress'
  return legs(outline, low) ? 'trousers' : 'skirt'
}
/** Whether the bottom of a drawing parts into two legs: the gap in its middle is tall for how wide it is. One that is wide and shallow is a hem that curves. */
function legs(outline: Pt[], low: number) {
  /** where the outline meets a straight line, `k` 0 for one going up at x, 1 for a level one at y */
  const meets = (k: 0 | 1, at: number) => outline.flatMap((a, i) => { const b = outline[(i + 1) % outline.length]; return (a[k] - at) * (b[k] - at) > 0 || a[k] === b[k] ? [] : [a[1 - k] + ((b[1 - k] - a[1 - k]) * (at - a[k])) / (b[k] - a[k])] })
  const top = Math.min(...meets(0, 0)), tall = top - low; if (!(tall > 0.05 && tall < 9)) return false
  const y = low + tall / 2, x = meets(1, y), right = Math.min(...x.filter((v) => v > 0)), left = Math.max(...x.filter((v) => v <= 0)); return right - left < tall * 1.5 && inside(outline, right + 0.01, y) && inside(outline, left - 0.01, y)
}
/** What a drawing that goes on past the waist can be: one garment, or two. `low` is the lower half, on the straight figure. */
export function guessTwo(low: Pt[], fig: Figure): { one: Kind; top: Kind; low: Kind; names: string } {
  const g = guessKind(low, fig), k = HUNG.includes(g) ? g : 'skirt'
  return { one: 'dress', top: 'top', low: k, names: `${kindName('top')} and ${kindName(k).toLowerCase()}` }
}
