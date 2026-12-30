import { expect, test } from 'vitest'
import { inside, type Pt } from '../src/core/geom.ts'
import { KINDS, saidOf, makingsFor } from '../src/core/kind.ts'
import { marksOf } from '../src/core/making.ts'

const DRESS: Pt[] = [[-0.16, 1.45], [0.16, 1.45], [0.14, 1.1], [0.22, 0.6], [-0.22, 0.6], [-0.14, 1.1]], TROUSERS: Pt[] = [[-0.17, 1.02], [0.17, 1.02], [0.2, 0.1], [0.05, 0.1], [0, 0.75], [-0.05, 0.1], [-0.2, 0.1]]
const count = (m: ReturnType<typeof marksOf>) => m.lines.length + m.dots.length

test('nothing said leaves no mark, and every choice of every making that fits leaves its marks inside the cloth', () => {
  for (const k of KINDS) for (const side of ['front', 'back'] as const) { const o = k.id === 'trousers' ? TROUSERS : DRESS; expect(count(marksOf(k.id, undefined, side, o)), k.id).toBe(0)
    for (const m of makingsFor(k.id, side)) for (const c of m.choices) { const got = marksOf(k.id, { [m.id]: c.id }, side, o); for (const p of [...got.lines.flat(), ...got.dots]) expect(inside(o, p[0], p[1]), `${k.id} ${m.id} ${c.id}`).toBe(true) } }
})
test('a making is marked on its own side only', () => {
  expect(count(marksOf('dress', { front: 'buttons' }, 'front', DRESS))).toBeGreaterThan(3); expect(count(marksOf('dress', { front: 'buttons' }, 'back', DRESS))).toBe(0)
  expect(count(marksOf('dress', { back: 'zip', vent: 'vent' }, 'back', DRESS))).toBe(4); expect(count(marksOf('dress', { back: 'zip' }, 'front', DRESS))).toBe(0)
  expect(count(marksOf('trousers', { fly: 'zip' }, 'front', TROUSERS))).toBe(2); expect(count(marksOf('trousers', { seat: 'darts' }, 'back', TROUSERS))).toBe(2)
})
test('a slit is on the same side of the wearer from the front and from behind', () => {
  const x = (side: 'front' | 'back') => marksOf('dress', { slit: 'right' }, side, DRESS).lines[0][0][0]; expect(x('front')).toBeGreaterThan(0); expect(x('back')).toBeLessThan(0)
})
test('what was said for another kind is not read, and the plain choice stands where nothing was said', () => {
  expect(saidOf('skirt', { front: 'buttons', slit: 'both' })).toEqual({ waist: 'plain', fastening: 'none', pockets: 'none', pleats: 'plain', seat: 'plain', slit: 'both', vent: 'none' })
  expect(makingsFor('top', 'back').map((m) => m.id)).toEqual(['back', 'backShaping', 'collar', 'cuffs']); expect(makingsFor('socks')).toEqual([])
})
