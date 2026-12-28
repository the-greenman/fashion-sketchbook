import type { Figure } from './figure.ts'
import { area, inside, type Pt } from './geom.ts'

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
/** These sit on the skin and go where it goes, so they are never simulated. */
export const FITTED: readonly Kind[] = ['socks', 'shoes']
/** What the top edge of a kind is called. */
export const topOf = (k: Kind) => (HUNG.includes(k) ? 'waist' : 'neck')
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

/**
 * What the parts of a cut garment are. A corner or a strip taken off leaves the garment what it was, and is an
 * offcut of it, not a new skirt; a boot or a hat drawn in one line with it is still a boot or a hat.
 */
export function cutKinds(whole: { kind: Kind; outlines: Pt[][] }, parts: Pt[][], fig: Figure): { kind: Kind; offcut: boolean; rest: boolean }[] {
  const all = whole.outlines.reduce((s, o) => s + Math.abs(area(o)), 0)
  const of = parts.map((o) => {
    const x = o.map((p) => p[0]), l = Math.min(...x), r = Math.max(...x), guess = guessKind(o, fig), small = Math.abs(area(o)) < all * 0.25
    const bodice = guess === 'top' && l < -0.05 && r > 0.05, boot = guess === 'shoes' && r - l < 0.3 && Math.min(...o.map((p) => p[1])) < 0.1
    return { guess, small, bodice, extra: boot || guess === 'hat' }
  })
  const one = of.filter((p) => !p.small).length === 1 && !of.some((p) => p.small && p.bodice)
  return of.map((p) => { const offcut = p.small && !p.bodice && !p.extra, rest = one && !p.small; return { kind: offcut || rest ? whole.kind : p.guess, offcut, rest } })
}
