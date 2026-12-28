import { expect, test } from 'vitest'
import * as B from '../src/core/book.ts'
import { PLAIN } from '../src/core/cloth.ts'
import { apply, COMMANDS, forms, moves, Refused, type Command, type World } from '../src/core/command.ts'
import { POSES } from '../src/core/pose.ts'
import { pinned, pinsOf } from '../src/core/edge.ts'
import type { Pt } from '../src/core/geom.ts'

const both = (h: Pt[]): Pt[] => [...h, ...h.toReversed().filter((p) => p[0]).map(([x, y]): Pt => [-x, y])]
const SKIRT = pinned(both([[0, 1.36], [0.115, 1.366], [0.165, 1.1], [0.275, 0.62], [0, 0.6]]), 'skirt'), TOP = pinned(both([[0, 1.5], [0.05, 1.53], [0.075, 1.6], [0.08, 1.69], [0.13, 1.679], [0.125, 1.56], [0.143, 1.47], [0.112, 1.36], [0, 1.352]]), 'top')
const WORLD: World = { pieces: () => [{ key: 'bodice.front', name: 'Front' }, { key: 'sleeve.l', name: 'Sleeve' }, { key: 'sleeve.r', name: 'Sleeve' }], fits: () => true, edges: () => ({ edges: [], unmoved: {} }), lays: () => undefined, blank: () => "blank", drawnOn: (ink) => ink === "drawn" }
function outfit() {
  const a = B.addSheet(B.emptyBook<string>(), 'sketch', 'lines'), s = B.addGarment(a.book, a.id, 'skirt', SKIRT, PLAIN, 'f', 'b'), t = B.addGarment(s.book, a.id, 'top', TOP, PLAIN, 'f', 'b')
  return { book: t.book, sheet: a.id, outfit: a.outfit, skirt: s.id, top: t.id }
}
const why = (b: B.Book<string>, c: Command, w = WORLD) => { try { apply(b, c, w) } catch (e) { expect(e).toBeInstanceOf(Refused); return (e as Error).message } return 'done' }

test('a command is plain data, and doing it gives a new book and leaves the old one as it was', () => {
  const o = outfit(), top = (b: B.Book<string>) => b.garments.find((g) => g.id === o.top)!, c: Command = JSON.parse(JSON.stringify({ do: 'cut_pattern', garment: o.top }))
  const cut = apply(o.book, c, WORLD); expect(top(cut).cut!.from).toBe(top(cut).tries[0].id); expect(top(o.book).cut).toBeUndefined()
  const red = apply(cut, { do: 'dress', garment: o.top, colour: '#D8352F', cloth: 'satin' }, WORLD); expect(top(red).made).toMatchObject({ colour: '#d8352f', cloth: 'satin', print: 'none' })
  const own = apply(red, { do: 'dress_piece', garment: o.top, piece: 'sleeve', print: 'dot' }, WORLD); expect(top(own).pieces).toEqual({ sleeve: { print: 'dot' } }); expect(top(apply(own, { do: 'piece_as_garment', garment: o.top, piece: 'sleeve' }, WORLD)).pieces).toBeUndefined()
  expect(B.worn(apply(own, { do: 'wear', garment: o.top, on: false }, WORLD), o.outfit)).toEqual([]); expect(B.worn(own, o.outfit)).toHaveLength(1); expect(top(apply(own, { do: 'sleeves', garment: o.top, sleeves: 'no' }, WORLD)).cut!.sleeves).toBe(false); expect(top(apply(own, { do: 'rename', garment: o.top, name: '  Blouse ' }, WORLD)).name).toBe('Blouse')
})
test('a command that changes nothing gives the same book back', () => {
  const o = outfit(), cut = apply(o.book, { do: 'cut_pattern', garment: o.top }, WORLD), red = apply(cut, { do: 'dress', garment: o.top, colour: '#ff0000' }, WORLD)
  expect(apply(red, { do: 'dress', garment: o.top, colour: '#FF0000' }, WORLD)).toBe(red); expect(apply(red, { do: 'wear', garment: o.top, on: true }, WORLD)).toBe(red); expect(apply(red, { do: 'rename', garment: o.top, name: 'Top 1' }, WORLD)).toBe(red)
  expect(apply(red, { do: 'cut_pattern', garment: o.top }, WORLD)).not.toBe(red) // cutting again keeps the pattern before, so it is a change
})
test('any outfit may wear a garment that is cut, and each keeps its own order', () => {
  const o = outfit(), cut = [o.skirt, o.top].reduce((b, g) => apply(b, { do: 'cut_pattern', garment: g }, WORLD), o.book), two = apply(cut, { do: 'new_outfit', name: ' Evening ' }, WORLD), id = two.outfits[1].id, names = (b: B.Book<string>, of: string) => B.worn(b, of).toReversed().map((g) => g.name)
  expect(two.outfits[1]).toMatchObject({ name: 'Evening', sheets: [], wears: [] }); expect(apply(cut, { do: 'new_outfit' }, WORLD).outfits[1].name).toBe('Outfit 2')
  let b = apply(two, { do: 'wear', garment: o.top, on: true, outfit: id }, WORLD); b = apply(b, { do: 'wear', garment: o.skirt, on: true, outfit: id }, WORLD); expect(names(b, id)).toEqual(['Top 1', 'Skirt 1'])
  b = apply(b, { do: 'layer', garment: o.skirt, to: 0, outfit: id }, WORLD); expect(names(b, id)).toEqual(['Skirt 1', 'Top 1']); expect(names(b, o.outfit)).toEqual(['Top 1', 'Skirt 1']) // only that outfit changed
  expect(why(b, { do: 'wear', garment: o.top, on: true, outfit: 'zz' })).toMatch(/no outfit zz/); expect(why(apply(b, { do: 'wear', garment: o.top, on: false }, WORLD), { do: 'layer', garment: o.top, to: 0 })).toBe('Outfit 1 does not wear Top 1.')
  expect(apply(b, { do: 'name_outfit', outfit: id, name: 'Night' }, WORLD).outfits[1].name).toBe('Night'); expect(why(b, { do: 'name_outfit', outfit: id, name: '  ' })).toMatch(/at least one letter/); expect(apply(b, { do: 'name_outfit', outfit: id, name: 'Evening' }, WORLD)).toBe(b)
})
test('what is worn is put in order by the garment, counted from the outermost', () => {
  const o = outfit(), cut = [o.skirt, o.top].reduce((b, g) => apply(b, { do: 'cut_pattern', garment: g }, WORLD), o.book), names = (b: B.Book<string>) => B.worn(b, o.outfit).toReversed().map((g) => g.name)
  expect(names(cut)).toEqual(['Top 1', 'Skirt 1']); expect(names(apply(cut, { do: 'layer', garment: o.skirt, to: 0 }, WORLD))).toEqual(['Skirt 1', 'Top 1']); expect(why(cut, { do: 'layer', garment: o.skirt, to: 2 })).toContain('0 to 1')
})
test('a pin moves on the newest tracing or on the pattern, and each leaves the other as it was', () => {
  const o = outfit(), cut = apply(o.book, { do: 'cut_pattern', garment: o.skirt }, WORLD), g = (b: B.Book<string>) => b.garments.find((x) => x.id === o.skirt)!, pin = pinsOf(SKIRT, false).find((p) => p.half === 'right' && p.at[1] < 1)!
  const move = { do: 'move_pin', garment: o.skirt, side: 'front', half: 'right', pin: pin.id, x: pin.at[0] + 0.05, y: pin.at[1] - 0.1 }, on = apply(cut, { ...move, on: 'pattern' }, WORLD), at = (e: typeof SKIRT) => pinsOf(e, false).find((p) => p.id === pin.id && p.half === 'right')!.at
  expect(at(g(on).cut!.edge)[1]).toBeCloseTo(pin.at[1] - 0.1, 3); expect(g(on).tries[0].edge).toBe(SKIRT); expect(at(g(apply(cut, { ...move, on: 'tracing' }, WORLD)).tries[0].edge)[1]).toBeCloseTo(pin.at[1] - 0.1, 3)
  expect(why(cut, { ...move, on: 'pattern', pin: 'nowhere' })).toContain('no pin'); expect(why(cut, { ...move, on: 'pattern', y: 3 })).toContain('off the page'); expect(why(cut, { ...move, on: 'pattern' }, { ...WORLD, fits: () => false })).toBe('No pattern fits that shape. Try a simpler edge.')
})
test('what cannot be done is refused in words, and nothing is changed', () => {
  const o = outfit()
  expect(why(o.book, { do: 'burn', garment: o.top })).toContain('There is no command burn'); expect(why(o.book, { do: 'wear', garment: 'x', on: true })).toContain('no garment x'); expect(why(o.book, { do: 'wear', garment: o.top, on: true })).toContain('has no pattern')
  expect(why(o.book, { do: 'wear', garment: o.top })).toContain('needs on'); expect(why(o.book, { do: 'wear', garment: o.top, on: 'yes' })).toContain('true or false'); expect(why(o.book, { do: 'wear', garment: o.top, on: true, loudly: true })).toContain('takes no loudly')
  expect(why(o.book, { do: 'dress', garment: o.top })).toContain('at least one'); expect(why(o.book, { do: 'dress', garment: o.top, colour: 'red' })).toContain('#rrggbb'); expect(why(o.book, { do: 'dress', garment: o.top, cloth: 'leather' })).toContain('one of cotton')
  const cut = apply(o.book, { do: 'cut_pattern', garment: o.skirt }, WORLD); expect(why(cut, { do: 'dress_piece', garment: o.skirt, piece: 'collar', colour: '#000000' })).toContain('It has bodice.front, sleeve'); expect(why(cut, { do: 'sleeves', garment: o.skirt, sleeves: 'yes' })).toContain('no sleeves')
  expect(why(o.book, { do: 'cut_pattern', garment: o.top }, { ...WORLD, fits: () => false })).toContain('No pattern fits'); expect(why(o.book, { do: 'cut_pattern', garment: o.top, try: 'zz' })).toContain('no tracing zz'); expect(why(o.book, { do: 'constructor', garment: o.top })).toContain('no command')
})
test('every command is a form an assistant can fill in', () => {
  const f = forms(); expect(f.map((x) => x.name)).toEqual(Object.keys(COMMANDS)); expect(JSON.parse(JSON.stringify(f))).toEqual(f)
  for (const x of f) { expect(x.name).toMatch(/^[a-z_]+$/); expect(x.description.length).toBeGreaterThan(20); if (!/_(outfit|note|print)$/.test(x.name) && !['throw_away', 'take_out', 'pose_sheet', 'new_sketch'].includes(x.name)) expect(x.inputSchema.required).toContain('garment'); for (const p of Object.values(x.inputSchema.properties)) expect(p.description.length).toBeGreaterThan(5) }
  expect(f.find((x) => x.name === 'dress')!.inputSchema.properties.cloth.enum).toContain('satin'); expect(f.find((x) => x.name === 'dress')!.inputSchema.required).toEqual(['garment'])
})

test('I47: throwing away and taking out are commands, refused in words when they cannot be done', () => {
  const o = outfit(), away = apply(o.book, { do: 'throw_away', what: 'garment', id: o.top }, WORLD)
  expect(away.garments.some((g) => g.id === o.top)).toBe(false); expect(away.basket![0].id).toBe(o.top); expect(apply(away, { do: 'take_out', id: o.top }, WORLD)).toEqual(o.book)
  expect(why(o.book, { do: 'throw_away', what: 'try', id: o.book.garments[0].tries[0].id })).toContain('only tracing'); expect(why(o.book, { do: 'throw_away', what: 'outfit', id: 'x' })).toContain('no outfit x'); expect(why(o.book, { do: 'take_out', id: o.top })).toContain('basket has no')
  const both = apply(apply(o.book, { do: 'throw_away', what: 'sketch', id: o.sheet }, WORLD), { do: 'throw_away', what: 'outfit', id: o.outfit }, WORLD); expect(why(both, { do: 'take_out', id: o.sheet })).toContain('Take that out first')
})

test('I48: cutting a seam and taking it out are commands, and a line that cannot be laid is refused with the reason', () => {
  const o = outfit(), cut = B.cutPattern(o.book, o.top, o.book.garments.find((g) => g.id === o.top)!.tries[0].id), did = apply(cut, { do: 'cut_seam', garment: o.top, side: 'front', line: '-0.2,1.4 0.2,1.4' }, WORLD), seam = did.garments.find((g) => g.id === o.top)!.cut!.seams![0]
  expect(seam.line).toEqual([[-0.2, 1.4], [0.2, 1.4]]); expect(apply(did, { do: 'take_out_seam', garment: o.top, seam: seam.id }, WORLD)).toEqual(cut)
  expect(why(cut, { do: 'cut_seam', garment: o.top, side: 'front', line: '-0.2,1.4 0.2,1.4' }, { ...WORLD, lays: () => 'The line stops in the middle.' })).toBe('The line stops in the middle.')
  expect(why(cut, { do: 'cut_seam', garment: o.top, side: 'front', line: 'here to there' })).toContain('x,y'); expect(why(o.book, { do: 'cut_seam', garment: o.top, side: 'front', line: '0,1 0.1,1' })).not.toBe('done'); expect(why(did, { do: 'take_out_seam', garment: o.top, seam: 'x' })).toContain('no seam')
})

test('B14: what the screen does to an edge, a sheet and a kind are commands too', () => {
  const o = outfit(), top = (b: B.Book<string>) => b.garments.find((g) => g.id === o.top)!, t0 = top(o.book).tries[0], cut = B.cutPattern(o.book, o.top, t0.id)
  // sides alike, on a tracing and on the pattern
  const apart = apply(o.book, { do: 'sides_alike', garment: o.top, on: 'tracing', alike: false }, WORLD); expect(top(apart).tries[0].edge.left).not.toBe(top(apart).tries[0].edge.right); expect(apply(apart, { do: 'sides_alike', garment: o.top, on: 'tracing', alike: false }, WORLD)).toBe(apart)
  const again = apply(apart, { do: 'sides_alike', garment: o.top, on: 'tracing', try: t0.id, alike: true }, WORLD); expect(top(again).tries[0].edge.left).toBe(top(again).tries[0].edge.right)
  expect(why(cut, { do: 'sides_alike', garment: o.top, on: 'pattern', alike: false }, { ...WORLD, fits: () => false })).toContain('No pattern fits')
  // an edge drawn again, and refused in words when it does not start and end on the thread
  const s0 = o.book.garments.find((g) => g.id === o.skirt)!.tries[0].edge, redrawn = apply(o.book, { do: 'redraw_edge', garment: o.skirt, on: 'tracing', side: 'front', line: '-0.12,0.61 -0.06,0.54 0,0.5 0.06,0.54 0.12,0.61' }, WORLD)
  expect(redrawn.garments.find((g) => g.id === o.skirt)!.tries[0].edge).not.toBe(s0); expect(why(o.book, { do: 'redraw_edge', garment: o.top, on: 'tracing', side: 'front', line: '0.5,0.2 0.6,0.2' })).toContain('thread')
  // a new try, the pattern before, the kind
  const tried = apply(o.book, { do: 'new_try', garment: o.top }, WORLD); expect(top(tried).tries.map((t) => [t.n, t.ink.front])).toEqual([[1, 'f'], [2, 'blank']]); expect(top(tried).tries[1].edge).toBe(t0.edge)
  expect(why(cut, { do: 'pattern_before', garment: o.top })).toContain('no pattern before'); const twice = apply(B.cutPattern(cut, o.top, t0.id), { do: 'sleeves', garment: o.top, sleeves: 'no' }, WORLD); expect(top(apply(twice, { do: 'pattern_before', garment: o.top }, WORLD)).cut).toBe(top(twice).was)
  const skirt = apply(cut, { do: 'call_it', garment: o.top, kind: 'skirt' }, WORLD); expect([top(skirt).kind, top(skirt).cut!.kind, top(skirt).name]).toEqual(['skirt', 'skirt', 'Skirt 2']); expect(apply(skirt, { do: 'call_it', garment: o.top, kind: 'skirt' }, WORLD)).toBe(skirt)
  expect(top(apply(apply(cut, { do: 'rename', garment: o.top, name: 'Blouse' }, WORLD), { do: 'call_it', garment: o.top, kind: 'dress' }, WORLD)).name).toBe('Blouse'); expect(why(cut, { do: 'call_it', garment: o.top, kind: 'hat' })).not.toBe('done')
  // a sheet: a new one for an outfit or for a new outfit, and a pose only while it is blank
  const more = apply(o.book, { do: 'new_sketch', outfit: o.outfit }, WORLD); expect(more.outfits[0].sheets.length).toBe(2); expect(more.sheets[1].ink).toBe('blank'); expect(apply(o.book, { do: 'new_sketch' }, WORLD).outfits.length).toBe(2)
  const posed = apply(more, { do: 'pose_sheet', sheet: more.sheets[1].id, pose: POSES.find((p) => p.pose)!.id }, WORLD); expect(posed.sheets[1].pose).toEqual(POSES.find((p) => p.pose)!.pose); expect(apply(posed, { do: 'pose_sheet', sheet: more.sheets[1].id, pose: POSES.find((p) => p.pose)!.id }, WORLD)).toBe(posed)
  expect(why(o.book, { do: 'pose_sheet', sheet: o.sheet, pose: POSES.find((p) => p.pose)!.id })).toContain('drawn on already')
})
test('a piece of another cloth moves cloth, and a dye does not', () => {
  const o = outfit(), cut = B.cutPattern(o.book, o.top, o.book.garments.find((g) => g.id === o.top)!.tries[0].id)
  expect(moves(cut, apply(cut, { do: 'dress_piece', garment: o.top, piece: 'sleeve', cloth: 'satin' }, WORLD))).toBe(true); expect(moves(cut, apply(cut, { do: 'dress_piece', garment: o.top, piece: 'sleeve', colour: '#ff0000' }, WORLD))).toBe(false)
})

test('pins go in, turn a corner and come out through commands, from the front only', () => {
  const o = outfit(), on = { garment: o.skirt, on: 'tracing', side: 'front' }, pins = (b: B.Book<string>) => b.garments.find((g) => g.id === o.skirt)!.tries.at(-1)!.edge.right.pins, n = pins(o.book).length
  const b1 = apply(o.book, { do: 'add_pin', ...on, x: 0.2, y: 0.95 }, WORLD); expect(pins(b1).length).toBe(n + 1)
  const id = pins(b1).find((p) => !pins(o.book).some((q) => q.id === p.id))!.id
  expect(pins(apply(b1, { do: 'pin_corner', ...on, half: 'right', pin: id, corner: true }, WORLD)).find((p) => p.id === id)!.corner).toBe(true)
  expect(pins(apply(b1, { do: 'take_pin', ...on, half: 'right', pin: id }, WORLD)).length).toBe(n)
  expect(why(b1, { do: 'take_pin', ...on, half: 'right', pin: 'mid' })).toContain('stays'); expect(why(o.book, { do: 'add_pin', ...on, side: 'back', x: 0.2, y: 0.95 })).toContain('front'); expect(why(o.book, { do: 'add_pin', ...on, x: 0.6, y: 0.95 })).toContain('on the thread')
})

test('a shape from the library goes on the garments it fits, and on no others', () => {
  const o = outfit(), neck = (b: B.Book<string>) => b.garments.find((g) => g.id === o.top)!.tries.at(-1)!.edge.right.pins[0]
  const v = apply(o.book, { do: 'put_shape', garment: o.top, on: 'tracing', where: 'neck', shape: 'deep-v' }, WORLD); expect(neck(v).corner).toBe(true); expect(neck(v).p[1]).toBeLessThan(neck(o.book).p[1] - 0.1)
  expect(why(o.book, { do: 'put_shape', garment: o.skirt, on: 'tracing', where: 'neck', shape: 'v' })).toBe('A skirt has no neckline to shape.'); expect(why(o.book, { do: 'put_shape', garment: o.top, on: 'tracing', where: 'neck', shape: 'ruff' })).toContain('no neckline called ruff')
  expect(apply(o.book, { do: 'put_shape', garment: o.skirt, on: 'tracing', where: 'hem', shape: 'point' }, WORLD)).not.toBe(o.book)
})

test('a sleeve from the library is chosen on the pattern, for kinds that have sleeves', () => {
  const o = outfit(), cut = apply(o.book, { do: 'cut_pattern', garment: o.top }, WORLD), top = (b: B.Book<string>) => b.garments.find((g) => g.id === o.top)!.cut!
  const bell = apply(cut, { do: 'put_shape', garment: o.top, on: 'pattern', where: 'sleeve', shape: 'bell' }, WORLD); expect(top(bell)).toMatchObject({ sleeve: 'bell', sleeves: true }); expect(moves(cut, bell)).toBe(true)
  expect(top(apply(bell, { do: 'put_shape', garment: o.top, on: 'pattern', where: 'sleeve', shape: 'drawn' }, WORLD)).sleeve).toBeUndefined()
  expect(why(o.book, { do: 'put_shape', garment: o.top, on: 'tracing', where: 'sleeve', shape: 'bell' })).toContain('on the pattern'); expect(why(cut, { do: 'put_shape', garment: o.top, on: 'pattern', where: 'sleeve', shape: 'bell' }, { ...WORLD, fits: () => false })).toContain('No pattern fits that sleeve')
})

test('a garment keeps what is said about its standard elements, and only those its kind has', () => {
  const o = outfit(), top = (b: B.Book<string>) => b.garments.find((g) => g.id === o.top)!, buttons = apply(o.book, { do: 'make', garment: o.top, making: 'front', choice: 'buttons' }, WORLD)
  expect(top(buttons).makings).toEqual({ front: 'buttons' }); expect(moves(o.book, buttons)).toBe(false); expect(top(apply(buttons, { do: 'make', garment: o.top, making: 'front', choice: 'closed' }, WORLD)).makings).toBeUndefined()
  expect(why(o.book, { do: 'make', garment: o.top, making: 'fly', choice: 'zip' })).toContain('A top has no fly'); expect(why(o.book, { do: 'make', garment: o.top, making: 'front', choice: 'velcro' })).toContain('closed, buttons, zip, open')
})
