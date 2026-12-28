import { expect, test } from 'vitest'
import * as B from '../src/core/book.ts'
import { PLAIN } from '../src/core/cloth.ts'
import { apply, moves, type World } from '../src/core/command.ts'
import { pinned } from '../src/core/edge.ts'
import type { Pt } from '../src/core/geom.ts'
import { garment, outline } from '../src/core/reading.ts'

const both = (h: Pt[]): Pt[] => [...h, ...h.toReversed().filter((p) => p[0]).map(([x, y]): Pt => [-x, y])]
const SKIRT = pinned(both([[0, 1.36], [0.115, 1.366], [0.165, 1.1], [0.275, 0.62], [0, 0.6]]), 'skirt'), TOP = pinned(both([[0, 1.5], [0.05, 1.53], [0.075, 1.6], [0.08, 1.69], [0.13, 1.679], [0.125, 1.56], [0.143, 1.47], [0.112, 1.36], [0, 1.352]]), 'top')
const WORLD: World = { pieces: () => [{ key: 'skirt.front', name: 'Skirt front', wide: 0.31234, tall: 0.7 }, { key: 'skirt.side-front.l', name: 'Side front' }, { key: 'skirt.side-front.r', name: 'Side front' }], fits: () => true, edges: () => ({ edges: [], unmoved: {} }), lays: () => undefined, blank: () => "blank", drawnOn: (ink) => ink === "drawn" }
function outfit() {
  const a = B.addSheet(B.emptyBook<object>(), {}, {}), s = B.addGarment(a.book, a.id, 'skirt', SKIRT, PLAIN, {}, {}), t = B.addGarment(s.book, a.id, 'top', TOP, PLAIN, {}, {})
  return { book: [s.id, t.id].reduce((b, g) => apply(b, { do: 'cut_pattern', garment: g }, WORLD), t.book), sheet: a.id, outfit: a.outfit, skirt: s.id, top: t.id }
}

test('the outline is plain data that names every outfit and garment by the id a command takes', () => {
  const o = outfit(), r = outline(o.book); expect(JSON.parse(JSON.stringify(r))).toEqual(r)
  expect(r.outfits).toEqual([{ id: o.outfit, name: 'Outfit 1', sketches: [o.sheet], garments: [o.skirt, o.top], worn: [o.top, o.skirt], notes: [] }]); expect(r.garments.map((g) => [g.id, g.name, g.kind, g.pattern, g.outfit, g.wornIn])).toEqual([[o.skirt, 'Skirt 1', 'skirt', true, o.outfit, [o.outfit]], [o.top, 'Top 1', 'top', true, o.outfit, [o.outfit]]])
  expect(r.choices.cloths).toContain('satin'); expect(apply(o.book, { do: 'wear', garment: r.outfits[0].worn[0], on: false }, WORLD)).not.toBe(o.book)
})
test('a garment read in full gives pins a command can move, and what each piece is made of', () => {
  const o = outfit(), b = apply(o.book, { do: 'dress_piece', garment: o.skirt, piece: 'skirt.side-front', colour: '#ff0000' }, WORLD), r = garment(b, o.skirt, WORLD)!; expect(JSON.parse(JSON.stringify(r))).toEqual(r); expect(garment(b, 'nothing', WORLD)).toBeUndefined()
  expect(r.pattern!.pieces.map((p) => [p.key, p.both, p.made.colour, p.own])).toEqual([['skirt.front', 'skirt.front', '#ffffff', null], ['skirt.side-front.l', 'skirt.side-front', '#ff0000', { colour: '#ff0000' }], ['skirt.side-front.r', 'skirt.side-front', '#ff0000', { colour: '#ff0000' }]]); expect(r.pattern!.pieces[0]).toMatchObject({ wide: 0.312, tall: 0.7 })
  expect(r.pattern!.sleeves).toBe('drawn'); expect(r.pattern!.tracingChangedSince).toBe(false); expect(r.tracings).toHaveLength(1); expect(r.tracings[0].newest).toBe(true)
  const p = r.pattern!.pins.front.find((q) => q.half === 'right' && q.y < 1)!, moved = garment(apply(b, { do: 'move_pin', garment: o.skirt, on: 'pattern', side: 'front', half: 'right', pin: p.pin, x: p.x, y: p.y - 0.1 }, WORLD), o.skirt, WORLD)!
  expect(moved.pattern!.pins.front.find((q) => q.pin === p.pin && q.half === 'right')!.y).toBeCloseTo(p.y - 0.1, 3); expect(moved.pattern!.pins.alike).toBe(true); expect(garment(o.book, o.top, WORLD)!.pattern!.pins.back.every((q) => ['mid', 'low'].includes(q.pin))).toBe(true)
})
test('a dye or a print moves no cloth; a cloth, a cut, an order and taking off do', () => {
  const o = outfit(), did = (c: Parameters<typeof apply>[1]) => moves(o.book, apply(o.book, c, WORLD))
  expect(did({ do: 'dress', garment: o.top, colour: '#000000', print: 'dot' })).toBe(false); expect(did({ do: 'dress_piece', garment: o.skirt, piece: 'skirt.front', colour: '#ff0000' })).toBe(false); expect(did({ do: 'dress_piece', garment: o.skirt, piece: 'skirt.front', cloth: 'satin' })).toBe(true); expect(did({ do: 'rename', garment: o.top, name: 'Shirt' })).toBe(false)
  expect(did({ do: 'dress', garment: o.top, cloth: 'denim' })).toBe(true); expect(did({ do: 'wear', garment: o.top, on: false })).toBe(true); expect(did({ do: 'layer', garment: o.skirt, to: 0 })).toBe(true); expect(did({ do: 'sleeves', garment: o.top, sleeves: 'no' })).toBe(true)
})
