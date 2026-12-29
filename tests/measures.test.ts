import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { draft } from '../src/adapters/draft-freesewing.ts'
import { pagePose, parseBody, snapshot } from '../src/adapters/figure-gltf.ts'
import * as B from '../src/core/book.ts'
import { shaped } from '../src/core/carry.ts'
import { OWN } from '../src/core/blocks.ts'
import { PLAIN } from '../src/core/cloth.ts'
import { apply, moves, type Command } from '../src/core/command.ts'
import { Workroom, type Cutter, type Order } from '../src/core/cutter.ts'
import { pinned } from '../src/core/edge.ts'
import { garment as read } from '../src/core/reading.ts'
import { MEASURES, readMeasured, sizesOf, type Measure, type Measured } from '../src/core/measures.ts'
import { house } from '../src/core/pattern.ts'
import { Mould } from '../src/core/mould.ts'
import { Legs } from '../src/core/leg.ts'
import { LEG_PADDING } from '../src/core/sim.ts'
import { bodiceTape, measured, trouserTape } from '../src/core/tape.ts'
import { ORDERS } from './cutter-contract.ts'
const file = readFileSync('public/body.glb'), body = await parseBody(file.buffer.slice(file.byteOffset, file.byteOffset + file.length) as ArrayBuffer); pagePose(body)
const fig = snapshot(body), cutter = house(fig, () => draft)
const pieces = (o: Order, body?: Measured, by: Cutter = cutter) => Object.fromEntries(by.cut({ ...o, body }).pattern!.panels.filter((p) => p.lines.length).map((p) => { const l = p.lines[0], xs = l.map((q) => q[0]), ys = l.map((q) => q[1]); return [p.key, { wide: Math.max(...xs) - Math.min(...xs), tall: Math.max(...ys) - Math.min(...ys) }] }))
const { own } = measured(fig)

test('the blocks in the library are what this drafts for the figure', () => {
  expect(draft.bodice(bodiceTape(new Mould(fig)))).toEqual(OWN.bodice)
  expect(draft.trousers(trouserTape(new Mould(fig), new Legs(fig), new Legs(fig, LEG_PADDING), OWN.bodice.waistY))).toEqual(OWN.trousers)
})
test('the figure is the fashion drawing it is, and what is offered reaches from her to a real body', () => {
  expect(own.bust).toBeCloseTo(0.735, 2); expect(own.waist).toBeCloseTo(0.533, 2); expect(own.hip).toBeCloseTo(0.78, 1); expect(own.floor).toBeCloseTo(1.37, 2)
  for (const [k, m] of Object.entries(MEASURES)) { expect(own[k as Measure], k).toBeGreaterThanOrEqual(m.least); expect(own[k as Measure], k).toBeLessThanOrEqual(m.most) }
})
test.each(Object.entries(ORDERS))('a %s cut for the figure\'s own measurements is the one she wears', (_, o) => {
  const a = pieces(o), b = pieces(o, { ...own }); expect(Object.keys(b)).toEqual(Object.keys(a))
  for (const k of Object.keys(a)) { expect(Math.abs(a[k].wide - b[k].wide), k).toBeLessThan(0.004); expect(Math.abs(a[k].tall - b[k].tall), k).toBeLessThan(0.004) }
})
test('a shaped body has the measurements that were asked for', () => {
  const want = { bust: 0.9, waist: 0.74, hip: 1.0, floor: 1.04 }, s = shaped(fig, want), g = (y: number) => s.mould.ring(y).girth, most = (a: number, b: number) => { let r = 0; for (let y = a; y < b; y += 0.01) r = Math.max(r, g(y)); return r }
  expect(g(1.37)).toBeCloseTo(want.waist, 1); expect(Math.abs(g(1.37) - want.waist)).toBeLessThan(0.015); expect(Math.abs(most(1.0, 1.3) - want.hip)).toBeLessThan(0.05); expect(Math.min(...Array.from(s.fig.positions).filter((_, i) => i % 3 === 1))).toBeCloseTo(1.37 - want.floor, 1)
})
test('a place on the drawing that is carried over is found again', () => {
  const s = shaped(fig, { bust: 1.0, waist: 0.8, hip: 1.1, floor: 1.0 })
  for (const legs of [false, true]) for (const x of [-0.35, -0.12, -0.05, 0.09, 0.2]) for (const y of [0.1, 0.4, 0.8, 1.15, 1.36, 1.5, 1.65]) { const [u, v] = s.back(s.carry([x, y], legs), legs); expect(Math.abs(u - x), `${x} ${y} ${legs}`).toBeLessThan(0.006); expect(v).toBeCloseTo(y, 5) }
})
const ends = (Object.keys(MEASURES) as Measure[]).flatMap((k) => [{ [k]: MEASURES[k].least }, { [k]: MEASURES[k].most }]), all = (w: 'least' | 'most') => Object.fromEntries(Object.entries(MEASURES).map(([k, m]) => [k, m[w]]))
test.each(Object.entries(ORDERS))('a %s is cut for every measurement as far as it goes, with every piece it has', (_, o) => {
  const keys = Object.keys(pieces(o)), bad: string[] = []
  for (const b of [...ends, all('least'), all('most'), { bust: 1.3, waist: 0.5 }, { bust: 1.0, waist: 0.98 }, { waist: 1.2, hip: 0.75 }] as Measured[]) { try { const p = pieces(o, b); if (Object.keys(p).join() !== keys.join()) bad.push(`${JSON.stringify(b)} other pieces: ${Object.keys(p)}`); else for (const [k, v] of Object.entries(p)) if (!(v.wide > 0.02 && v.tall > 0.02 && v.wide < 2.5 && v.tall < 1.7)) bad.push(`${JSON.stringify(b)} ${k} ${v.wide.toFixed(2)}x${v.tall.toFixed(2)}`) } catch (e) { bad.push(`${JSON.stringify(b)} ${e}`) } }
  expect(bad).toEqual([])
}, 60000)
test('a larger measurement makes the pieces it is about larger, and leaves the length alone', () => {
  const a = pieces(ORDERS.skirt), sum = (p: typeof a) => Object.values(p).reduce((t, v) => t + v.wide, 0), b = pieces(ORDERS.skirt, { hip: 1.0 }), c = pieces(ORDERS.skirt, { floor: 1.05 })
  expect(sum(b)).toBeGreaterThan(sum(a) + 0.12); expect(b['skirt.front'].tall).toBeCloseTo(a['skirt.front'].tall, 1); expect(c['skirt.front'].tall).toBeLessThan(a['skirt.front'].tall * 0.85)
})
test('nobody to draft: said so, and the figure\'s own can still be cut', () => { const alone = house(fig); expect(() => alone.cut({ ...ORDERS.top, body: { bust: 0.9 } })).toThrow('draft'); expect(alone.cut(ORDERS.top).pattern).toBeDefined() })
test('hips and bust go along with a waist that outgrows them, and with nothing else', () => { const a = sizesOf({ waist: 1.2 }, own); expect(a.hip).toBeGreaterThan(1.05); expect(a.bust).toBeGreaterThan(1.25); expect(sizesOf({ waist: 0.65 }, own)).toEqual({ ...own, waist: 0.65 }); expect(sizesOf(undefined, own)).toEqual(own) })
test('what is saved or asked for is brought within reach, and what is not a measurement is left out', () => {
  expect(readMeasured({ bust: 0.8812, waist: 9, height: 1.7, hip: 'wide', arm: NaN })).toEqual({ bust: 0.88, waist: 1.2 }); expect(readMeasured({})).toBeUndefined(); expect(readMeasured(null)).toBeUndefined()
})

/** a notebook with one garment, its pattern cut */
const book = (kind: 'skirt' | 'top') => { const edge = pinned(ORDERS[kind].front, kind); return { outfits: [{ id: 'o', name: 'Outfit', sheets: ['s'], wears: ['g'] }], sheets: [{ id: 's', ink: 0 }], garments: [{ id: 'g', name: 'It', kind, sheet: 's', made: PLAIN, tries: [{ id: 't', n: 1, edge, ink: { front: 0, back: 0 } }], cut: { kind, edge, from: 't', of: edge } }] } as unknown as B.Book<unknown> }
const room = new Workroom(cutter), ask = (b: B.Book<unknown>, x: object) => apply(b, { do: 'measure', garment: 'g', ...x } as Command, room.world), cutOf = (b: B.Book<unknown>) => b.garments[0].cut!

test('a measurement is changed and taken back, and the figure goes on wearing what is cut for the figure', () => {
  const b = book('skirt'), was = room.made(cutOf(b)), c = ask(b, { measurement: 'hip', metres: 1.0 }); expect(cutOf(c).measures).toEqual({ hip: 1 }); expect(moves(b, c)).toBe(false)
  expect(room.made(cutOf(c))).toBe(was); expect(room.sized(cutOf(c))).not.toBe(was); expect(room.sized(cutOf(b))).toBe(was); expect(room.laid(cutOf(c))!.w).toBeGreaterThan(room.laid(cutOf(c), true)!.w)
  const d = ask(c, { measurement: 'waist', metres: 0.7 }); expect(cutOf(d).measures).toEqual({ hip: 1, waist: 0.7 }); expect(ask(d, { measurement: 'waist', metres: 0.7 })).toBe(d); expect(cutOf(ask(d, { measurement: 'waist' })).measures).toEqual({ hip: 1 })
  expect(cutOf(ask(c, { measurement: 'hip', metres: own.hip })).measures).toBeUndefined(); expect('measures' in cutOf(ask(d, {}))).toBe(false); expect(ask(b, {})).toBe(b)
})
test('what cannot be is refused in words', () => {
  const b = book('skirt'); expect(() => ask(b, { measurement: 'bust', metres: 0.9 })).toThrow('A skirt is cut by: waist, hip, floor.'); expect(() => ask(b, { measurement: 'hip', metres: 3 })).toThrow('Hips goes from'); expect(() => ask(b, { metres: 1 })).toThrow('which measurement')
})
test('an assistant reads what the pieces are cut for', () => {
  const b = book('top'), cutFor = (x: B.Book<unknown>) => read(x, 'g', room.world)!.pattern!.piecesCutFor; expect(cutFor(b)).toBe('the figure')
  expect(cutFor(ask(b, { measurement: 'bust', metres: 0.9 }))).toMatchObject({ bust: 0.9, waist: 0.533, changed: ['bust'] })
})
test('until whoever drafts has come, the pieces are the figure\'s, and nothing is said to be wrong or remembered', () => {
  let here = false; const late = new Workroom(house(fig, () => (here ? draft : undefined))), c = cutOf(ask(book('top'), { measurement: 'bust', metres: 0.9 })); expect(late.sized(c)).toBe(late.made(c)); expect(late.unsized(c)).toBeUndefined()
  here = true; expect(late.sized(c)).not.toBe(late.made(c))
})
test('a drawing no pattern fits for a body says so, and shows the figure\'s pieces', () => { const bad = new Workroom({ ...cutter, cut: (o) => { if (o.body) throw new Error('no'); return cutter.cut(o) } }), c = cutOf(ask(book('skirt'), { measurement: 'hip', metres: 1 })); expect(bad.sized(c)).toBe(bad.made(c)); expect(bad.unsized(c)).toContain('No pattern fits') })
