import type { Figure } from './figure.ts'
import { inside, type Pt } from './geom.ts'

/**
 * Makings: the standard elements of a garment that are said and not drawn, such as how it opens. Each is a thing of its own with a few choices, the plain one first.
 * Each belongs to a side: it is offered, and marked, on the front, on the back, or on both. A kind names the makings that fit it.
 */
const MAKINGS = {
  front: { id: 'front', name: 'The front', side: 'front', choices: [{ id: 'closed', name: 'Closed' }, { id: 'buttons', name: 'Buttons' }, { id: 'zip', name: 'Zip' }, { id: 'open', name: 'Open' }] },
  shaping: { id: 'shaping', name: 'Its shaping', side: 'front', choices: [{ id: 'plain', name: 'Plain' }, { id: 'darts', name: 'Darts' }, { id: 'panels', name: 'Panel lines' }] },
  back: { id: 'back', name: 'The back', side: 'back', choices: [{ id: 'closed', name: 'Closed' }, { id: 'zip', name: 'Zip' }, { id: 'buttons', name: 'Buttons' }] },
  backShaping: { id: 'backShaping', name: 'Its shaping', side: 'back', choices: [{ id: 'plain', name: 'Plain' }, { id: 'darts', name: 'Darts' }, { id: 'panels', name: 'Panel lines' }] },
  vent: { id: 'vent', name: 'At the hem', side: 'back', choices: [{ id: 'none', name: 'Plain' }, { id: 'vent', name: 'Vent' }] },
  collar: { id: 'collar', name: 'At the neck', side: 'all', choices: [{ id: 'none', name: 'Plain' }, { id: 'collar', name: 'Collar' }, { id: 'hood', name: 'Hood' }] },
  waist: { id: 'waist', name: 'At the waist', side: 'all', choices: [{ id: 'plain', name: 'Plain' }, { id: 'band', name: 'Band' }, { id: 'elastic', name: 'Elastic' }, { id: 'tie', name: 'Tie' }] },
  fastening: { id: 'fastening', name: 'It fastens', side: 'all', choices: [{ id: 'none', name: 'Pulls on' }, { id: 'side', name: 'At the side' }, { id: 'back', name: 'At the back' }] },
  fly: { id: 'fly', name: 'The fly', side: 'front', choices: [{ id: 'none', name: 'None' }, { id: 'zip', name: 'Zip' }, { id: 'buttons', name: 'Buttons' }] },
  pleats: { id: 'pleats', name: 'Below the waist', side: 'front', choices: [{ id: 'plain', name: 'Plain' }, { id: 'pleats', name: 'Pleats' }, { id: 'darts', name: 'Darts' }] },
  seat: { id: 'seat', name: 'Below the waist', side: 'back', choices: [{ id: 'plain', name: 'Plain' }, { id: 'darts', name: 'Darts' }] },
  slit: { id: 'slit', name: 'A slit', side: 'all', choices: [{ id: 'none', name: 'None' }, { id: 'left', name: 'One side' }, { id: 'right', name: 'The other' }, { id: 'both', name: 'Both sides' }] },
  hems: { id: 'hems', name: 'The hems', side: 'all', choices: [{ id: 'plain', name: 'Plain' }, { id: 'turned', name: 'Turned up' }] },
} as const
export type Side = 'front' | 'back'
type Making = (typeof MAKINGS)[keyof typeof MAKINGS]
/** What a library of shapes can be put on: a stretch of the edge, or the sleeves. See `detail.ts`. */
export type Where = 'neck' | 'hem' | 'sleeve'
/**
 * A kind of garment, as one whole. Everything that depends on what a garment is, is said here and nowhere else:
 * how it is spoken of, whether a pattern can be cut for it, what it hangs from, which makings fit it, and which libraries of shapes.
 * A new kind is one more entry. The order is the order they are worn in, from the skin outwards.
 */
interface KindOf { id: string; name: string; many: string; /** as in "A skirt" */ a: string; /** as in "this skirt" */ this: string; /** a pattern can be cut for it */ cut?: true; /** it hangs from its own top edge, the waist */ hung?: true; makings: readonly Making[]; shapes: readonly Where[] }
const M = MAKINGS
export const KINDS = [
  { id: 'socks', name: 'Socks', many: 'Socks', a: 'Socks', this: 'these socks', makings: [], shapes: [] },
  { id: 'trousers', name: 'Trousers', many: 'Trousers', a: 'Trousers', this: 'these trousers', cut: true, hung: true, makings: [M.waist, M.fly, M.pleats, M.seat, M.hems], shapes: [] },
  { id: 'skirt', name: 'Skirt', many: 'Skirts', a: 'A skirt', this: 'this skirt', cut: true, hung: true, makings: [M.waist, M.fastening, M.pleats, M.seat, M.slit, M.vent], shapes: ['hem'] },
  { id: 'top', name: 'Top', many: 'Tops', a: 'A top', this: 'this top', cut: true, makings: [M.front, M.shaping, M.back, M.backShaping, M.collar], shapes: ['neck', 'hem', 'sleeve'] },
  { id: 'dress', name: 'Dress', many: 'Dresses', a: 'A dress', this: 'this dress', cut: true, makings: [M.front, M.shaping, M.back, M.backShaping, M.collar, M.slit, M.vent], shapes: ['neck', 'hem', 'sleeve'] },
  { id: 'shoes', name: 'Shoes', many: 'Shoes', a: 'Shoes', this: 'these shoes', makings: [], shapes: [] },
  { id: 'coat', name: 'Coat', many: 'Coats', a: 'A coat', this: 'this coat', makings: [M.front, M.shaping, M.backShaping, M.collar, M.vent], shapes: ['neck', 'hem', 'sleeve'] },
  { id: 'hat', name: 'Hat', many: 'Hats', a: 'A hat', this: 'this hat', makings: [], shapes: [] },
] as const satisfies readonly KindOf[]
export type Kind = (typeof KINDS)[number]['id']
const ALL: readonly (KindOf & { id: Kind })[] = KINDS
export const rank = (k: Kind) => KINDS.findIndex((x) => x.id === k)
export const kindName = (k: Kind) => KINDS[rank(k)].name
/** a kind as a whole: how it is spoken of, its makings, its libraries of shapes */
export const kindSaid = (k: Kind) => ALL[rank(k)]
/** The kinds a pattern can be cut for, in the order they are offered. The choice on the screen, the first guess and the engine's own tests all read it. */
export const CUT: readonly Kind[] = (['top', 'skirt', 'dress', 'trousers'] as const).filter((k) => kindSaid(k).cut)
/** These hang from their own top edge. */
export const HUNG: readonly Kind[] = ALL.filter((k) => k.hung).map((k) => k.id)
/** What the top edge of a kind is called. */
export const topOf = (k?: Kind) => (k && HUNG.includes(k) ? 'waist' : 'neck')
/** The makings that fit a kind; with a side, only those offered on that side. */
export const makingsFor = (k: Kind, side?: Side) => kindSaid(k).makings.filter((m) => !side || m.side === 'all' || m.side === side)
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
  const y0 = Math.max(low + 0.03, knee[1])
  return !inside(outline, 0, y0) && inside(outline, knee[0], y0) && inside(outline, -knee[0], y0) ? 'trousers' : 'skirt'
}
