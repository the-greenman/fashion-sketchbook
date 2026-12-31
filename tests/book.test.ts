import { expect, test } from 'vitest'
import * as B from '../src/core/book.ts'
import { PLAIN } from '../src/core/cloth.ts'
import { JOINTS, type Joints } from '../src/core/register.ts'
import { addNote } from '../src/core/note.ts'
import { letGo, pinned, pinsOf } from '../src/core/edge.ts'
import type { Pt } from '../src/core/geom.ts'
import { memoryStore } from '../src/core/store.ts'

const both = (h: Pt[]): Pt[] => [...h, ...h.toReversed().filter((p) => p[0]).map(([x, y]): Pt => [-x, y])]
const SKIRT = pinned(both([[0, 1.36], [0.115, 1.366], [0.165, 1.1], [0.275, 0.62], [0, 0.6]]), 'skirt'), TOP = pinned(both([[0, 1.5], [0.05, 1.53], [0.075, 1.6], [0.08, 1.69], [0.13, 1.679], [0.125, 1.56], [0.143, 1.47], [0.112, 1.36], [0, 1.352]]), 'top')
const POSE = { hips: -5, back: -1, shoulders: 4, arm_l: 44, fore_l: -52, arm_r: -8, fore_r: -3, thigh_l: 13, calf_l: 15, thigh_r: 1, calf_r: -1 }, FIT = { arm_l: true, arm_r: false, legs: false }
/** Pixels here are just words. */
function outfit() {
  const a = B.addSheet(B.emptyBook<string>(), 'sketch', 'lines'), s = B.addGarment(a.book, a.id, 'skirt', SKIRT, PLAIN, 'skirt front', 'blank'), t = B.addGarment(s.book, a.id, 'top', TOP, { ...PLAIN, colour: '#e07020' }, 'top front', 'blank')
  return { book: t.book, sheet: a.id, outfit: a.outfit, skirt: s.id, top: t.id, first: t.first }
}

test('a garment gets its name and its first try, and its own outfit puts it on when it is cut: a top over a skirt', () => {
  const { book, outfit: of } = outfit(); expect(book.garments.map((g) => g.name)).toEqual(['Skirt 1', 'Top 1']); expect(B.worn(book, of)).toEqual([]) // nothing is worn until it is cut
  const cut = book.garments.toReversed().reduce((b, g) => B.cutPattern(b, g.id, g.tries[0].id), book); expect(B.worn(cut, of).map((g) => g.name)).toEqual(['Skirt 1', 'Top 1']) // the top was cut first, and still goes over
  const under = B.relayer(cut, of, 0, 1); expect(B.worn(under, of).map((g) => g.name)).toEqual(['Top 1', 'Skirt 1']); expect(B.relayer(under, of, 0, 5)).toBe(under); expect(B.worn(cut, of).map((g) => g.name)).toEqual(['Skirt 1', 'Top 1'])
  expect(B.worn(B.cutPattern(under, cut.garments[0].id, cut.garments[0].tries[0].id), of).map((g) => g.name)).toEqual(['Top 1', 'Skirt 1']) // cutting again leaves the order you set
})
test('an outfit wears garments, and a garment is one thing in every outfit that wears it', () => {
  const o = outfit(), cut = B.cutPattern(B.cutPattern(o.book, o.skirt, o.book.garments[0].tries[0].id), o.top, o.first), two = B.addOutfit(cut), other = B.wear(two.book, two.id, o.top, true)
  expect(other.outfits.map((x) => x.name)).toEqual(['Outfit 1', 'Outfit 2']); expect(B.worn(other, two.id).map((g) => g.name)).toEqual(['Top 1']); expect(B.wornIn(other, o.top).map((x) => x.name)).toEqual(['Outfit 1', 'Outfit 2']); expect(B.own(other, two.id)).toEqual([]); expect(B.own(other, o.outfit)).toHaveLength(2)
  const dyed = B.edit(other, o.top, { made: { ...PLAIN, colour: '#00ff00' } }); expect(B.worn(dyed, two.id)[0]).toBe(B.worn(dyed, o.outfit)[1]) // the very same garment
  const off = B.wear(dyed, o.outfit, o.top, false); expect(B.worn(off, o.outfit).map((g) => g.name)).toEqual(['Skirt 1']); expect(B.worn(off, two.id).map((g) => g.name)).toEqual(['Top 1']); expect(B.wear(off, o.outfit, o.top, false)).toBe(off)
  expect(B.worn(B.wear(B.wear(off, two.id, o.skirt, true), two.id, o.skirt, true), two.id).map((g) => g.name)).toEqual(['Skirt 1', 'Top 1']); expect(B.worn(B.wear(two.book, two.id, 'nothing', true), two.id)).toEqual([])
  expect(B.worn(B.wear(o.book, o.outfit, o.top, true), o.outfit)).toEqual([]) // with no pattern there is nothing to wear
  const more = B.addSheet(cut, 'second sketch', 'lines', undefined, o.outfit); expect(more.outfit).toBe(o.outfit); expect(more.book.outfits).toHaveLength(1); expect(more.book.outfits[0].sheets).toEqual([o.sheet, more.id]); expect(B.outfitOf(more.book, more.id)!.name).toBe('Outfit 1'); expect(B.nameOutfit(more.book, o.outfit, 'Summer').outfits[0].name).toBe('Summer')
})
test('a notebook from before outfits opens as one outfit a sketch, wearing what was worn in the order it was worn', async () => {
  const o = outfit(), cut = B.cutPattern(B.cutPattern(o.book, o.skirt, o.book.garments[0].tries[0].id), o.top, o.first), down = JSON.parse(JSON.stringify(await B.saved(cut, async (x) => x)))
  const v8 = { version: 8, sheets: [{ ...down.sheets[0], name: 'Summer' }, { id: 'bare', ink: 'i', lines: 'l', name: 'Winter' }], garments: [{ ...down.garments[0], worn: true, layer: 5 }, { ...down.garments[1], worn: true, layer: 2 }] }
  const back = (await B.opened(v8, async (x) => x))!; expect(back.outfits.map((x) => [x.name, x.sheets])).toEqual([['Summer', [o.sheet]], ['Winter', ['bare']]]); expect(B.worn(back, back.outfits[0].id).map((g) => g.name)).toEqual(['Top 1', 'Skirt 1']); expect(B.worn(back, back.outfits[1].id)).toEqual([])
  expect(Object.keys(back.garments[0])).not.toContain('worn'); expect(Object.keys(back.garments[0])).not.toContain('layer'); expect(Object.keys(back.sheets[0])).not.toContain('name')
  const off = (await B.opened({ ...v8, garments: [{ ...v8.garments[0], worn: false }, v8.garments[1]] }, async (x) => x))!; expect(B.worn(off, off.outfits[0].id).map((g) => g.name)).toEqual(['Top 1'])
  const torn = (await B.opened({ ...down, outfits: [{ ...down.outfits[0], sheets: [], wears: [o.top, 'gone'] }] }, async (x) => x))!; expect(torn.outfits.map((x) => [x.sheets, x.wears])).toEqual([[[], [o.top]], [[o.sheet], []]]) // a sketch no outfit lists gets one, and a garment that is gone is not worn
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
  await expect(B.opened('nonsense', ink)).rejects.toThrow('not a notebook'); await expect(B.opened({ version: B.VERSION + 1, sheets: [], garments: [] }, ink)).rejects.toThrow('newer sketchbook'); await expect(B.opened({ version: 5 }, ink)).rejects.toThrow('damaged')
  expect(await B.opened({ version: 4, pieces: [], pages: [] }, ink)).toBeUndefined()
  const o = outfit(), down = await B.saved(o.book, ink), lost = { ...down, sheets: [] }, bent = { ...down, garments: [{ ...down.garments[0], tries: [{ ...down.garments[0].tries[0], edge: { right: { pins: [], runs: [] }, left: null, back: {} } }] }, down.garments[1]] }
  expect((await B.opened(lost, ink))!.garments).toEqual([]); expect((await B.opened(bent, ink))!.garments.map((g) => g.name)).toEqual(['Top 1'])
})
/** Every key a written book has, as paths. If this list changes, the shape of saved work changed: raise VERSION in book.ts and teach `opened` the shape before (rule B7). */
test('I51: a pin let go is still alone when the book is opened again, and in a book from before every pin of two halves was', async () => {
  const o = outfit(), t = o.book.garments.find((g) => g.id === o.top)!.tries[0], free = letGo(t.edge, 'left', 'in')!, b = B.edit(o.book, o.top, { tries: [{ ...t, edge: free }] }), down = JSON.parse(JSON.stringify(await B.saved(b, async (x) => x))), of = (k?: B.Book<string>) => k!.garments.find((g) => g.id === o.top)!.tries[0].edge
  expect(down.garments.find((g: { id: string }) => g.id === o.top).tries[0].edge.pairs).toEqual(free.pairs); expect(of(await B.opened<string>(down, async (x) => x))).toEqual(free)
  delete down.garments.find((g: { id: string }) => g.id === o.top).tries[0].edge.pairs; expect(pinsOf(of(await B.opened<string>({ ...down, version: 23 }, async (x) => x)), false).filter((p) => !p.alone).map((p) => p.id)).toEqual(['mid', 'low'])
})
test('B7: the shape of saved work is the one this version stands for', async () => {
  const o = outfit(), c = B.cutPattern(o.book, o.top, o.first), b = B.edit(c, o.top, { cut: { ...c.garments.find((g) => g.id === o.top)!.cut!, sleeves: false, edging: { name: 'Teeth', wide: 0.05, deep: 0.04, line: [[0, 0], [50, 100], [100, 0]] }, makings: { front: 'open' }, measures: { bust: 0.9 }, moves: [{ piece: 'bodice.front', edge: 'side.r', pins: [{ at: 0, by: [0.01, 0] }] }] } }), posed = B.addSeam(B.dressPiece(B.edit(B.poseSheet(b, o.sheet, POSE), o.top, { fit: FIT }), o.top, 'sleeve', { cloth: 'satin', colour: '#ff0000', print: 'dot' }), o.top, 'front', [[-0.2, 1.4], [0.2, 1.4]]).book, asked = addNote(B.paintPieces(posed, o.top, { sleeve: 'paint-1' }), 'q', { what: 'garment', id: o.top, pin: { half: 'left', id: 'hem', side: 'front' } }, 'Too long?', { kind: 'question' }), painted = B.addPrint(addNote(addNote(asked, 'a', { what: 'garment', id: o.top }, 'No', { to: 'q' }), 'p', { what: 'garment', id: o.top, piece: 'sleeve' }, 'Silk'), { id: 'mine', name: 'Mine', times: 2, marks: [{ shape: 'dot', r: 3, at: [[1, 2]], fill: 'dark', line: 'light', width: 1 }, { shape: 'box', w: 1, h: 2, at: [[0, 0]], fill: 'dark' }, { shape: 'path', d: 'M0 0 L9 9', line: 'dark', width: 1 }] }), down = await B.saved(B.setPlaced({ ...B.knowFigure(B.addPaper(painted, 'photo-1', [painted.sheets[0].id, 'gone']), { lines: 'figure-1', pose: POSE, joints: Object.fromEntries(JOINTS.map((j) => [j, [1, 2]])) as Joints }), hands: [{ on: o.top, what: 'garment', topic: 'hem', by: 'assistant', when: 1, times: 2 }] }, o.top, [{ id: 'pl', print: 'mine', side: 'round', at: [0, 1], wide: 0.1, turn: 5, row: 2 }]), async (ink) => ink), keys = new Set<string>()
  const walk = (v: unknown, at: string) => { if (Array.isArray(v)) v.forEach((x) => walk(x, at + '[]')); else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { keys.add(`${at}.${k}`); walk(x, `${at}.${k}`) } }
  walk(JSON.parse(JSON.stringify(down)), 'book'); const edge = (at: string) => ['', '.back', '.left', '.right', '.right.pins', '.right.pins[].id', '.right.pins[].p', '.right.pins[].corner', '.right.runs'].map((k) => at + k)
  expect(B.VERSION).toBe(27); expect(B.inkIds(down).has('paint-1')).toBe(true); expect((await B.opened<string>(JSON.parse(JSON.stringify(down)), async (id) => 'opened ' + id))!.garments.find((g) => g.id === o.top)!.paint).toEqual({ sleeve: 'opened paint-1' }); expect([...keys].sort()).toEqual([
    'book.version', 'book.outfits', ...['id', 'name', 'sheets', 'wears'].map((k) => 'book.outfits[].' + k), 'book.sheets', ...['id', 'ink', 'lines', 'pose', ...Object.keys(POSE).map((k) => 'pose.' + k)].map((k) => 'book.sheets[].' + k),
    'book.garments', ...['id', 'name', 'kind', 'sheet', 'made', 'made.cloth', 'made.colour', 'made.print', 'made.sketch', 'pieces', 'pieces.sleeve', 'pieces.sleeve.cloth', 'pieces.sleeve.colour', 'pieces.sleeve.print', 'tries', 'tries[].id', 'tries[].n', 'tries[].ink', 'tries[].ink.front', 'tries[].ink.back', 'cut', 'cut.kind', 'cut.from', 'cut.fresh', 'cut.sleeves', 'cut.edging', 'cut.edging.name', 'cut.edging.wide', 'cut.edging.deep', 'cut.edging.line', 'cut.makings', 'cut.makings.front', 'cut.measures', 'cut.measures.bust', 'cut.moves', 'cut.moves[].piece', 'cut.moves[].edge', 'cut.moves[].pins', 'cut.moves[].pins[].at', 'cut.moves[].pins[].by', 'cut.seams', 'cut.seams[].id', 'cut.seams[].side', 'cut.seams[].line', 'paint', 'paint.sleeve', 'placed', ...['id', 'print', 'side', 'at', 'wide', 'turn', 'row'].map((k) => 'placed[].' + k), 'fit', 'fit.arm_l', 'fit.arm_r', 'fit.legs'].map((k) => 'book.garments[].' + k),
    ...edge('book.garments[].tries[].edge'), ...edge('book.garments[].cut.edge'),
    'book.hands', ...['on', 'what', 'topic', 'by', 'when', 'times'].map((k) => 'book.hands[].' + k),
    'book.notes', ...['id', 'about', 'about.what', 'about.id', 'about.piece', 'about.pin', 'about.pin.half', 'about.pin.id', 'about.pin.side', 'text', 'when', 'kind', 'to'].map((k) => 'book.notes[].' + k),
    'book.figures', ...['id', 'lines', 'pose', ...Object.keys(POSE).map((k) => 'pose.' + k), 'joints', ...JOINTS.map((j) => 'joints.' + j)].map((k) => 'book.figures[].' + k),
    'book.papers', 'book.papers[].id', 'book.papers[].photo', 'book.papers[].sheets',
    'book.prints', ...['id', 'name', 'times', 'marks', ...['shape', 'at', 'r', 'w', 'h', 'd', 'fill', 'line', 'width'].map((k) => 'marks[].' + k)].map((k) => 'book.prints[].' + k),
  ].sort())
})
test('the page of paper is kept beside the sheets that came from it, stays shut, and goes when none of them is left', async () => {
  const a = B.addSheet(B.emptyBook<string>(), 'i1', 'l1'), b = B.addSheet(a.book, 'i2', 'l2'), k = B.addPaper(b.book, 'photo', [a.id, b.id]); expect(B.paperOf(k, b.id)!.photo).toBe('photo'); expect(B.paperOf(k, 'zz')).toBeUndefined(); expect(B.takeBack(k, b.book, k).papers).toBeUndefined()
  const down = await B.saved(k, async (x) => x); expect(B.inkIds(down).has('photo')).toBe(true); const back = (await B.opened<string>(JSON.parse(JSON.stringify(down)), async (id) => id, async (id) => 'shut ' + id))!; expect(back.papers).toEqual([{ ...k.papers![0], photo: 'shut photo' }])
  const one = await B.saved({ ...k, sheets: k.sheets.slice(1) }, async (x) => x); expect(one.papers![0].sheets).toEqual([b.id]); expect((await B.saved({ ...k, sheets: [] }, async (x) => x)).papers).toBeUndefined()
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

test('one change is taken back out of a later book, and what changed elsewhere since stays', () => {
  const o = outfit(), top = (b: B.Book<string>) => b.garments.find((g) => g.id === o.top)!, skirt = (b: B.Book<string>) => b.garments.find((g) => g.id === o.skirt)!
  const dyed = B.edit(o.book, o.top, { made: { ...PLAIN, colour: '#00ff00' } }), drawn = B.inkSheet(dyed, o.sheet, 'more ink'), shaped = B.editTry(drawn, o.top, o.first, { edge: SKIRT }), named = B.edit(shaped, o.skirt, { name: 'Wrap' })
  expect(B.takeBack(dyed, o.book, dyed)).toBe(o.book) // nothing since: the book before, itself
  const undyed = B.takeBack(named, o.book, dyed); expect(top(undyed).made.colour).toBe('#e07020'); expect(top(undyed).tries[0].edge).toBe(SKIRT); expect(undyed.sheets[0].ink).toBe('more ink'); expect(skirt(undyed).name).toBe('Wrap'); expect(top(named).made.colour).toBe('#00ff00')
  const unshaped = B.takeBack(named, drawn, shaped); expect(top(unshaped).tries[0].edge).toBe(TOP); expect(top(unshaped).made.colour).toBe('#00ff00'); expect(B.takeBack(named, dyed, drawn).sheets[0].ink).toBe('sketch')
  const again = B.addTry(named, o.top, o.first, 'f2', 'b2'), inked = B.editTry(again.book, o.top, again.id, { ink: { front: 'pencil', back: 'b2' } }), first = B.editTry(inked, o.top, o.first, { ink: { front: 'more', back: 'blank' } })
  const back = B.takeBack(first, again.book, inked); expect(top(back).tries.map((t) => t.ink.front)).toEqual(['more', 'f2']) // one try taken back leaves the other
  expect(top(B.takeBack(first, named, again.book)).tries.map((t) => t.id)).toEqual([o.first]) // what a change added goes
  const cut = B.cutPattern(first, o.top, o.first), worn = B.takeBack(B.edit(cut, o.top, { name: 'Blouse' }), first, cut); expect(top(worn).cut).toBeUndefined(); expect(B.worn(worn, o.outfit)).toEqual([]); expect(top(worn).name).toBe('Blouse')
  const piece = B.dressPiece(cut, o.top, 'sleeve', { colour: '#ff0000' }); expect('pieces' in top(B.takeBack(B.edit(piece, o.top, { name: 'B' }), cut, piece))).toBe(false)
})

test('I47: what is thrown away lies in the basket, and comes out where it was', () => {
  const o = outfit(), names = (b: B.Book<string>) => b.garments.map((g) => g.name)
  let b = B.cutPattern(B.cutPattern(o.book, o.top, o.first), o.skirt, o.book.garments[0].tries[0].id); const full = b
  // a garment comes off the outfit that wears it, and goes back on at its place
  b = B.throwAway(b, 'garment', o.skirt); expect(names(b)).toEqual(['Top 1']); expect(B.worn(b, o.outfit).map((g) => g.name)).toEqual(['Top 1']); expect(b.basket!.map((t) => t.name)).toEqual(['Skirt 1'])
  expect(B.takeOut(b, o.skirt)).toEqual(full); expect(B.throwAway(b, 'garment', 'nothing')).toBe(b); expect(B.takeOut(b, 'nothing')).toBe(b)
  // a try, but not a garment's only one
  expect(B.throwAway(full, 'try', o.first)).toBe(full); const two = B.addTry(full, o.top, o.first, 'f2', 'b2'), less = B.throwAway(two.book, 'try', two.id)
  expect(less.garments.find((g) => g.id === o.top)!.tries.map((t) => t.n)).toEqual([1]); expect(less.basket![0].name).toBe('Top 1, try 2'); expect(B.takeOut(less, two.id)).toEqual(two.book)
  expect(B.held(B.throwAway(less, 'garment', o.top), two.id)).toContain('Top 1') // its garment went after it: that comes out first
  // a sketch leaves its outfit; what was cut from it stays in the wardrobe
  const bare = B.throwAway(full, 'sketch', o.sheet); expect(bare.outfits[0].sheets).toEqual([]); expect(bare.sheets).toBe(full.sheets); expect(B.own(bare, o.outfit)).toEqual([]); expect(B.worn(bare, o.outfit).length).toBe(2); expect(B.takeOut(bare, o.sheet)).toEqual(full)
  // an outfit takes its sketches and leaves its garments
  const none = B.throwAway(full, 'outfit', o.outfit); expect(none.outfits).toEqual([]); expect(names(none)).toEqual(['Skirt 1', 'Top 1']); expect(B.takeOut(none, o.outfit)).toEqual(full)
  expect(B.held(B.throwAway(bare, 'outfit', o.outfit), o.sheet)).toContain('Outfit 1')
  // taking a throw back is taking it out
  expect(B.takeBack(B.edit(b, o.top, { name: 'Blouse' }), full, b).garments.map((g) => g.name).sort()).toEqual(['Blouse', 'Skirt 1']); expect(B.takeBack(b, full, b).basket).toBeUndefined()
})
test('the basket is written down with the notebook, and its sketches are not given a new outfit', async () => {
  const o = outfit(), two = B.addTry(B.cutPattern(o.book, o.top, o.first), o.top, o.first, 'f2', 'b2'), extra = B.addSheet(two.book, 'sketch 2', 'lines 2', undefined, o.outfit)
  const b = B.throwAway(B.throwAway(B.throwAway(extra.book, 'try', two.id), 'garment', o.skirt), 'sketch', extra.id), pixels = new Set<string>()
  const down = JSON.parse(JSON.stringify(await B.saved(b, async (ink) => { pixels.add(ink); return ink }))), back = (await B.opened(down, async (id) => id))!
  expect([...B.inkIds(down)].sort()).toEqual([...pixels].sort()); expect(back.outfits.length).toBe(1); expect(back.basket!.map((t) => t.what)).toEqual(['sketch', 'garment', 'try'])
  expect(B.takeOut(B.takeOut(B.takeOut(back, extra.id), o.skirt), two.id)).toEqual((await B.opened(JSON.parse(JSON.stringify(await B.saved(extra.book, async (x) => x))), async (id) => id))!)
  const gone = (await B.opened({ ...down, basket: [{ id: 'x', name: 'n', at: 0, what: 'garment' }, 7, ...down.basket] }, async (id) => id))!; expect(gone.basket!.length).toBe(3) // what cannot be read is left out
})

test('I48: a seam of your own is kept with the pattern, through saving and cutting again, and taken out by its id', async () => {
  const o = outfit(), cut = B.cutPattern(o.book, o.top, o.first), a = B.addSeam(cut, o.top, 'back', [[-0.2, 1.4], [0.2, 1.4]]), top = (b: B.Book<string>) => b.garments.find((g) => g.id === o.top)!
  expect(top(a.book).cut!.seams).toEqual([{ id: a.id, side: 'back', line: [[-0.2, 1.4], [0.2, 1.4]] }]); expect(top(a.book).cut!.edge).toBe(top(cut).cut!.edge); expect(B.addSeam(o.book, o.top, 'front', []).book).toBe(o.book) // no pattern, no seam
  const back = (await B.opened(JSON.parse(JSON.stringify(await B.saved(a.book, async (x) => x))), async (x) => x))!; expect(top(back).cut!.seams).toEqual(top(a.book).cut!.seams)
  expect(top(B.cutPattern(a.book, o.top, o.first)).cut!.seams).toEqual(top(a.book).cut!.seams); expect(B.takeSeam(a.book, o.top, 'none')).toBe(a.book); expect('seams' in top(B.takeSeam(a.book, o.top, a.id)).cut!).toBe(false)
})

test('a pattern comes back cut for its makings, an older one takes them from its garment, and a swap takes them along', async () => {
  const o = outfit(), shut = B.cutPattern(o.book, o.top, o.first), open = B.cutPattern(B.edit(shut, o.top, { makings: { front: 'open' } }), o.top, o.first), top = (b: B.Book<string>) => b.garments.find((g) => g.id === o.top)!
  const down = JSON.parse(JSON.stringify(await B.saved(open, async (x) => x))), read = async (x: unknown) => top((await B.opened<string>(x, async (id) => id))!)
  const now = await read(down); expect(now.cut!.makings).toEqual({ front: 'open' }); expect(now.was!.makings).toBeUndefined()
  const old = structuredClone(down); old.version = 19; for (const g of old.garments) delete g.cut?.makings; expect((await read(old)).cut!.makings).toEqual({ front: 'open' })
  const back = B.swapCut(open, o.top); expect(top(back).makings).toBeUndefined(); expect(top(B.swapCut(back, o.top)).makings).toEqual({ front: 'open' })
})
