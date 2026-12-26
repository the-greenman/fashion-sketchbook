import type { Figure } from './figure.ts'
import { inside, type Pt } from './geom.ts'

/** What a piece is, from the skin outwards: the order here is the order they are worn in. */
export const KINDS = [
  { id: 'socks', name: 'Socks', many: 'Socks' }, { id: 'trousers', name: 'Trousers', many: 'Trousers' }, { id: 'skirt', name: 'Skirt', many: 'Skirts' }, { id: 'top', name: 'Top', many: 'Tops' },
  { id: 'dress', name: 'Dress', many: 'Dresses' }, { id: 'shoes', name: 'Shoes', many: 'Shoes' }, { id: 'coat', name: 'Coat', many: 'Coats' }, { id: 'hat', name: 'Hat', many: 'Hats' },
] as const
export type Kind = (typeof KINDS)[number]['id']
export const rank = (k: Kind) => KINDS.findIndex((x) => x.id === k)
export const kindName = (k: Kind) => KINDS[rank(k)].name
/** These sit on the skin and go where it goes, so they are never simulated. */
export const FITTED: readonly Kind[] = ['socks', 'shoes']
/** These hang from their own top edge. */
export const HUNG: readonly Kind[] = ['skirt', 'trousers']

/** Putting one on takes these off, as a wardrobe would. */
export const swaps = (k: Kind): readonly Kind[] => k === 'dress' ? ['dress', 'top', 'skirt', 'trousers'] : k === 'top' ? ['top', 'dress'] : k === 'skirt' || k === 'trousers' ? ['skirt', 'trousers', 'dress'] : [k]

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
