import type { Fabric } from './sim.ts'

/** What cloth is: how it falls and how its surface looks. It has no colour and no print. */
export interface Cloth { id: string; name: string; fabric: Fabric; surface: 'smooth' | 'twill' | 'knit' | 'wool'; shine?: true; /** share of light it lets through */ sheer?: number }
/** What is printed on it: one repeat. It has no cloth and no ground colour. */
export interface Print { id: string; name: string; motif: 'none' | 'stripe' | 'check' | 'dot' | 'tulip' }
/** What a garment is made of. Three choices that know nothing of each other, and how much of the sketch is seen over them, 0..1. */
export interface Made {
  cloth: string
  /** `drawing` keeps all the drawing's colours, as clean areas */
  colour: string
  print: string
  sketch: number
  /** somebody chose the colour, so it no longer follows the drawing */
  chosen?: true
}
/** What one piece of a garment has of its own. What it leaves out it has from its garment. */
export type PieceMade = Partial<Pick<Made, 'cloth' | 'colour' | 'print'>>
/** A piece and its twin are spoken of as one, unless one of them is named: `skirt.side-front` is both, `skirt.side-front.l` the one. */
export const twins = (key: string) => key.replace(/\.[lr](?=\/|$)/, '')
/** What a piece is made of: its garment's cloth, dye and print, but for what was chosen for it and its twin, or for it alone. */
export const madeOf = (made: Made, pieces: Record<string, PieceMade> | undefined, key: string): Made => ({ ...made, ...pieces?.[twins(key)], ...pieces?.[key] })
const cloth = (id: string, name: string, surface: Cloth['surface'], weight: number, stretch: number, stiffness: number, life: number, more: Partial<Cloth> = {}): Cloth => ({ id, name, surface, fabric: { weight, stretch, stiffness, life }, ...more })
export const CLOTHS: Cloth[] = [
  cloth('cotton', 'Cotton', 'smooth', 0.15, 0.15, 0.2, 0.6),
  cloth('chiffon', 'Chiffon', 'smooth', 0.05, 0.2, 0.02, 0.95, { sheer: 0.2 }),
  cloth('denim', 'Denim', 'twill', 0.4, 0.03, 0.65, 0.3),
  cloth('jersey', 'Jersey', 'knit', 0.2, 0.7, 0.05, 0.5),
  cloth('wool', 'Wool', 'wool', 0.35, 0.1, 0.5, 0.35),
  cloth('satin', 'Satin', 'smooth', 0.12, 0.05, 0.05, 0.8, { shine: true }),
]
export const PRINTS: Print[] = [{ id: 'none', name: 'No print', motif: 'none' }, { id: 'stripe', name: 'Stripes', motif: 'stripe' }, { id: 'check', name: 'Check', motif: 'check' }, { id: 'dot', name: 'Dots', motif: 'dot' }, { id: 'tulip', name: 'Tulips', motif: 'tulip' }]
const find = <T extends { id: string }>(l: T[], id: string) => { const x = l.find((i) => i.id === id); if (!x) throw new Error(`No such cloth or print: ${id}`); return x }
export const clothOf = (m: Made) => find(CLOTHS, m.cloth), printOf = (m: Made) => find(PRINTS, m.print)
export const PLAIN: Made = { cloth: 'cotton', colour: '#ffffff', print: 'none', sketch: 0 }
