import { expect, test } from 'vitest'
import * as B from '../src/core/book.ts'
import { PLAIN } from '../src/core/cloth.ts'
import { pinned } from '../src/core/edge.ts'
import type { Pt } from '../src/core/geom.ts'
import { memoryStore } from '../src/core/store.ts'

const both = (h: Pt[]): Pt[] => [...h, ...h.toReversed().filter((p) => p[0]).map(([x, y]): Pt => [-x, y])]
const SKIRT = pinned(both([[0, 1.36], [0.115, 1.366], [0.165, 1.1], [0.275, 0.62], [0, 0.6]]), 'skirt'), TOP = pinned(both([[0, 1.5], [0.05, 1.53], [0.075, 1.6], [0.08, 1.69], [0.13, 1.679], [0.125, 1.56], [0.143, 1.47], [0.112, 1.36], [0, 1.352]]), 'top')
const POSE = { hips: -5, back: -1, shoulders: 4, arm_l: 44, fore_l: -52, arm_r: -8, fore_r: -3, thigh_l: 13, calf_l: 15, thigh_r: 1, calf_r: -1 }, FIT = { arm_l: true, arm_r: false, legs: false }
/** Pixels here are just words. */
function outfit() {
  const a = B.addSheet(B.emptyBook<string>(), 'sketch', 'lines'), s = B.addGarment(a.book, a.id, 'skirt', SKIRT, PLAIN, 'skirt front', 'blank'), t = B.addGarment(s.book, a.id, 'top', TOP, { ...PLAIN, colour: '#e07020' }, 'top front', 'blank')
  return { book: t.book, sheet: a.id, skirt: s.id, top: t.id, first: t.first }
}

test('a garment gets its name, its first try and its usual place: a top over a skirt', () => {
  const { book, sheet } = outfit(); expect(book.garments.map((g) => g.name)).toEqual(['Skirt 1', 'Top 1']); expect(B.worn(book, sheet)).toEqual([]) // nothing is worn until it is cut
  const cut = book.garments.reduce((b, g) => B.cutPattern(b, g.id, g.tries[0].id), book); expect(B.worn(cut, sheet).map((g) => g.name)).toEqual(['Skirt 1', 'Top 1'])
  const under = B.relayer(cut, sheet, 0, 1); expect(B.worn(under, sheet).map((g) => g.name)).toEqual(['Top 1', 'Skirt 1']); expect(B.relayer(under, sheet, 0, 5)).toBe(under); expect(B.worn(cut, sheet).map((g) => g.name)).toEqual(['Skirt 1', 'Top 1'])
})
test('a new try brings the edge and leaves the pencil, and no try changes another', () => {
  const o = outfit(), again = B.addTry(o.book, o.top, o.first, 'new front', 'new back'), g = again.book.garments.find((x) => x.id === o.top)!
  expect(g.tries.map((t) => t.n)).toEqual([1, 2]); expect(g.tries[1].edge).toBe(g.tries[0].edge); expect(g.tries[1].ink.front).toBe('new front')
  const changed = B.editTry(again.book, o.top, again.id, { edge: SKIRT }).garments.find((x) => x.id === o.top)!; expect(changed.tries[0].edge).toBe(TOP); expect(o.book.garments.find((x) => x.id === o.top)!.tries).toHaveLength(1)
})
test('cutting again keeps what it is made of and the pattern before, and a pattern knows whether its try has changed since', () => {
  const o = outfit(), top = (b: B.Book<string>) => b.garments.find((x) => x.id === o.top)!
  let b = B.cutPattern(o.book, o.top, o.first); expect(B.fresh(top(b), top(b).tries[0])).toBe(true); expect(top(b).was).toBeUndefined()
  b = B.edit(b, o.top, { made: { ...top(b).made, cloth: 'denim' } }); b = B.edit(b, o.top, { cut: { ...top(b).cut!, edge: SKIRT } }); expect(top(b).tries[0].edge).toBe(TOP) // refining a pattern leaves the tracing as it was
  const again = B.addTry(b, o.top, o.first, 'f', 'b'); b = B.editTry(again.book, o.top, again.id, { edge: SKIRT }); expect(B.fresh(top(b), top(b).tries[0])).toBe(true)
  b = B.cutPattern(b, o.top, again.id); expect(top(b).made.cloth).toBe('denim'); expect(top(b).made.colour).toBe('#e07020'); expect(top(b).was!.from).toBe(o.first); expect(top(B.swapCut(b, o.top)).cut!.from).toBe(o.first)
})
test('a book survives being written down: sides that were alike are alike, a fresh pattern is fresh, and pixels are named once', async () => {
  const o = outfit(), store = memoryStore(), pixels = new Map<string, string>()
  let b = B.cutPattern(o.book, o.top, o.first); b = B.editTry(b, o.skirt, b.garments[0].tries[0].id, { edge: { ...SKIRT, left: { ...SKIRT.left } } }) // the skirt's sides let go of each other
  const down = await B.saved(b, async (ink) => { const id = 'id of ' + ink; pixels.set(id, ink); return id }); await store.save(down)
  expect(down.version).toBe(B.VERSION); expect(JSON.parse(JSON.stringify(down))).toEqual(down); expect([...B.inkIds(down)].sort()).toEqual([...pixels.keys()].sort())
  const back = (await B.opened(await store.load(), async (id) => pixels.get(id)!))!, [skirt, top] = back.garments
  expect(top.tries[0].edge.left).toBe(top.tries[0].edge.right); expect(skirt.tries[0].edge.left).not.toBe(skirt.tries[0].edge.right); expect(B.fresh(top, top.tries[0])).toBe(true); expect(back.sheets[0].ink).toBe('sketch')
  expect(await B.saved(back, async (ink) => 'id of ' + ink)).toEqual(down)
})
test('what cannot be read is refused in plain words, and a notebook from before the sheets opens as nothing', async () => {
  const ink = async (id: string) => id
  await expect(B.opened('nonsense', ink)).rejects.toThrow('not a notebook'); await expect(B.opened({ version: 9, sheets: [], garments: [] }, ink)).rejects.toThrow('newer sketchbook'); await expect(B.opened({ version: 5 }, ink)).rejects.toThrow('damaged')
  expect(await B.opened({ version: 4, pieces: [], pages: [] }, ink)).toBeUndefined()
  const o = outfit(), down = await B.saved(o.book, ink), lost = { ...down, sheets: [] }, bent = { ...down, garments: [{ ...down.garments[0], tries: [{ ...down.garments[0].tries[0], edge: { right: { pins: [], runs: [] }, left: null, back: {} } }] }, down.garments[1]] }
  expect((await B.opened(lost, ink))!.garments).toEqual([]); expect((await B.opened(bent, ink))!.garments.map((g) => g.name)).toEqual(['Top 1'])
})
/** Every key a written book has, as paths. If this list changes, the shape of saved work changed: raise VERSION in book.ts and teach `opened` the shape before (rule B7). */
test('B7: the shape of saved work is the one this version stands for', async () => {
  const o = outfit(), c = B.cutPattern(o.book, o.top, o.first), b = B.edit(c, o.top, { cut: { ...c.garments.find((g) => g.id === o.top)!.cut!, sleeves: false } }), posed = B.dressPiece(B.edit(B.poseSheet(b, o.sheet, POSE), o.top, { fit: FIT }), o.top, 'sleeve', { cloth: 'satin', colour: '#ff0000', print: 'dot' }), down = await B.saved(posed, async (ink) => ink), keys = new Set<string>()
  const walk = (v: unknown, at: string) => { if (Array.isArray(v)) v.forEach((x) => walk(x, at + '[]')); else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { keys.add(`${at}.${k}`); walk(x, `${at}.${k}`) } }
  walk(JSON.parse(JSON.stringify(down)), 'book'); const edge = (at: string) => ['', '.back', '.left', '.right', '.right.pins', '.right.pins[].id', '.right.pins[].p', '.right.runs'].map((k) => at + k)
  expect(B.VERSION).toBe(8); expect([...keys].sort()).toEqual([
    'book.version', 'book.sheets', ...['id', 'name', 'ink', 'lines', 'pose', ...Object.keys(POSE).map((k) => 'pose.' + k)].map((k) => 'book.sheets[].' + k),
    'book.garments', ...['id', 'name', 'kind', 'sheet', 'worn', 'layer', 'made', 'made.cloth', 'made.colour', 'made.print', 'made.sketch', 'pieces', 'pieces.sleeve', 'pieces.sleeve.cloth', 'pieces.sleeve.colour', 'pieces.sleeve.print', 'tries', 'tries[].id', 'tries[].n', 'tries[].ink', 'tries[].ink.front', 'tries[].ink.back', 'cut', 'cut.kind', 'cut.from', 'cut.fresh', 'cut.sleeves', 'fit', 'fit.arm_l', 'fit.arm_r', 'fit.legs'].map((k) => 'book.garments[].' + k),
    ...edge('book.garments[].tries[].edge'), ...edge('book.garments[].cut.edge'),
  ].sort())
})
test('a notebook from the version before opens as it is, and what was said about sleeves comes along when it is cut again', async () => {
  const o = outfit(), down = await B.saved(B.cutPattern(o.book, o.top, o.first), async (ink) => ink), back = await B.opened({ ...JSON.parse(JSON.stringify(down)), version: 5 }, async (id) => id)
  expect(back!.garments.find((g) => g.id === o.top)!.cut!.sleeves).toBeUndefined()
  const said = B.edit(back!, o.top, { cut: { ...back!.garments.find((g) => g.id === o.top)!.cut!, sleeves: true } }); expect(B.cutPattern(said, o.top, o.first).garments.find((g) => g.id === o.top)!.cut!.sleeves).toBe(true)
})
test('a sheet keeps its pose and a garment the limbs its drawing followed, and a sheet without a pose stands straight', async () => {
  const pose = POSE, fit = FIT
  const a = B.addSheet(B.emptyBook<string>(), 'sketch', 'lines', pose), s = B.addSheet(a.book, 'sketch 2', 'lines 2'), g = B.addGarment(s.book, a.id, 'top', TOP, PLAIN, 'front', 'back', fit)
  const down = JSON.parse(JSON.stringify(await B.saved(g.book, async (x) => x))), back = (await B.opened(down, async (x) => x))!, old = (await B.opened({ ...down, version: 6, sheets: down.sheets.map(({ pose: _, ...s }: B.Sheet<string>) => s) }, async (x) => x))!; expect(old.sheets.map((x) => x.pose)).toEqual([undefined, undefined])
  expect(back.sheets.map((x) => x.pose)).toEqual([pose, undefined]); expect(back.garments[0].fit).toEqual(fit); expect('fit' in B.addGarment(s.book, s.id, 'top', TOP, PLAIN, 'f', 'b').book.garments[0]).toBe(false)
  expect(B.poseSheet(g.book, s.id, pose).sheets[1].pose).toEqual(pose); expect(B.poseSheet(g.book, a.id).sheets[0].pose).toBeUndefined(); expect(g.book.sheets[0].pose).toEqual(pose)
})

test('a piece takes something of its own, keeps it when written down, and gives it up again', async () => {
  const o = outfit(), a = B.dressPiece(o.book, o.top, 'sleeve', { colour: '#ff0000' }), b = B.dressPiece(a, o.top, 'sleeve', { print: 'dot' }), of = (x: typeof a) => x.garments.find((g) => g.id === o.top)!.pieces
  expect(of(o.book)).toBeUndefined(); expect(of(b)).toEqual({ sleeve: { colour: '#ff0000', print: 'dot' } }); expect(of(a)).toEqual({ sleeve: { colour: '#ff0000' } })
  const back = (await B.opened(JSON.parse(JSON.stringify(await B.saved(b, async (x) => x))), async (x) => x))!; expect(of(back as typeof a)).toEqual(of(b))
  expect(of(B.dressPiece(b, o.top, 'sleeve'))).toBeUndefined(); expect('pieces' in JSON.parse(JSON.stringify(await B.saved(B.dressPiece(b, o.top, 'sleeve'), async (x) => x))).garments[0]).toBe(false)
  const old = (await B.opened({ ...JSON.parse(JSON.stringify(await B.saved(o.book, async (x) => x))), version: 7 }, async (x) => x))!; expect(old.garments.every((g) => !g.pieces)).toBe(true)
})
