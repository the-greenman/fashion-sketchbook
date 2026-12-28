import type { Figure } from './figure.ts'
import { inside, type Pt } from './geom.ts'

/** What a piece is, from the skin outwards: the order here is the order they are worn in. */
export const KINDS = [
  { id: 'socks', name: 'Socks', many: 'Socks', a: 'Socks', this: 'these socks' }, { id: 'trousers', name: 'Trousers', many: 'Trousers', a: 'Trousers', this: 'these trousers' }, { id: 'skirt', name: 'Skirt', many: 'Skirts', a: 'A skirt', this: 'this skirt' }, { id: 'top', name: 'Top', many: 'Tops', a: 'A top', this: 'this top' },
  { id: 'dress', name: 'Dress', many: 'Dresses', a: 'A dress', this: 'this dress' }, { id: 'shoes', name: 'Shoes', many: 'Shoes', a: 'Shoes', this: 'these shoes' }, { id: 'coat', name: 'Coat', many: 'Coats', a: 'A coat', this: 'this coat' }, { id: 'hat', name: 'Hat', many: 'Hats', a: 'A hat', this: 'this hat' },
] as const
export type Kind = (typeof KINDS)[number]['id']
export const rank = (k: Kind) => KINDS.findIndex((x) => x.id === k)
export const kindName = (k: Kind) => KINDS[rank(k)].name
/** how a kind is spoken of: `a` as in "A skirt", `this` as in "this skirt" */
export const kindSaid = (k: Kind) => KINDS[rank(k)]
/** The kinds a pattern can be cut for, in the order they are offered. This is the one list: the choice on the screen, the first guess and the engine's own tests all read it. */
export const CUT: readonly Kind[] = ['top', 'skirt', 'dress', 'trousers']
/** What the top edge of a kind is called. */
export const topOf = (k?: Kind) => (k && HUNG.includes(k) ? 'waist' : 'neck')
/** These hang from their own top edge. */
export const HUNG: readonly Kind[] = ['skirt', 'trousers']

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

/**
 * Makings: what is said about a garment and not drawn, such as how it opens. Each is a thing of its own with a few choices, and each fits some kinds only.
 * This is the one list: a slip offers the makings that fit the garment in front of it, and nothing else decides which those are. The first choice is the plain one.
 */
const MAKINGS = [
  { id: 'front', name: 'The front', fits: ['top', 'dress', 'coat'], choices: [{ id: 'closed', name: 'Closed' }, { id: 'buttons', name: 'Buttons' }, { id: 'zip', name: 'Zip' }, { id: 'open', name: 'Open' }] },
  { id: 'collar', name: 'At the neck', fits: ['top', 'dress', 'coat'], choices: [{ id: 'none', name: 'Plain' }, { id: 'collar', name: 'Collar' }, { id: 'hood', name: 'Hood' }] },
  { id: 'waist', name: 'At the waist', fits: ['skirt', 'trousers'], choices: [{ id: 'band', name: 'Band' }, { id: 'elastic', name: 'Elastic' }, { id: 'tie', name: 'Tie' }] },
  { id: 'fastening', name: 'It fastens', fits: ['skirt', 'trousers'], choices: [{ id: 'none', name: 'Pulls on' }, { id: 'side', name: 'At the side' }, { id: 'back', name: 'At the back' }, { id: 'fly', name: 'At the front' }] },
  { id: 'slit', name: 'A slit', fits: ['skirt', 'dress'], choices: [{ id: 'none', name: 'None' }, { id: 'left', name: 'Left' }, { id: 'right', name: 'Right' }, { id: 'back', name: 'Back' }] },
  { id: 'hems', name: 'The hems', fits: ['trousers'], choices: [{ id: 'plain', name: 'Plain' }, { id: 'turned', name: 'Turned up' }, { id: 'cuffed', name: 'Gathered' }] },
] as const satisfies readonly { id: string; name: string; fits: readonly Kind[]; choices: readonly { id: string; name: string }[] }[]
export const makingsFor = (k: Kind) => MAKINGS.filter((m) => (m.fits as readonly Kind[]).includes(k))
