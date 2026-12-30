import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { pagePose, parseBody, snapshot } from '../src/adapters/figure-gltf.ts'
import { createJoltSim, joltSimNow } from '../src/adapters/sim-jolt.ts'
import { Walker } from '../src/adapters/walker.ts'
import * as B from '../src/core/book.ts'
import { CLOTHS, madeOf, PLAIN } from '../src/core/cloth.ts'
import type { Order } from '../src/core/cutter.ts'
import { finished } from '../src/core/finished.ts'
import { area, type Pt } from '../src/core/geom.ts'
import { hang } from '../src/core/hang.ts'
import { isBand } from '../src/core/kind.ts'
import { LIBRARY, readLibrary } from '../src/core/library.ts'
import { steps } from '../src/core/making-up.ts'
import { seams } from '../src/core/match.ts'
import { halfOf, liesRight } from '../src/core/half.ts'
import { middleEdges, unpicked } from '../src/core/middle.ts'
import { gaps, openings } from '../src/core/openings.ts'
import { FACE, OVER, printed } from '../src/core/paper.ts'
import { house } from '../src/core/pattern.ts'
import { ORDERS } from './cutter-contract.ts'

;(globalThis as { self?: unknown }).self ??= globalThis
const b = readFileSync('public/body.glb'), body = await parseBody(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer); pagePose(body)
const fig = snapshot(body), cutter = house(fig), high: Order = { ...ORDERS.trousers, front: ORDERS.trousers.front.map(([x, y]): Pt => (y === 1.1 ? [Math.sign(x) * 0.125, 1.34] : [x, y])) }
const O: Record<string, Order> = {
  zipBack: { ...ORDERS.dress, made: { back: 'zip' } }, zipFront: { ...ORDERS.dress, made: { front: 'zip' } }, buttons: { ...ORDERS.dress, made: { front: 'buttons' } }, buttonsBack: { ...ORDERS.dress, made: { back: 'buttons' } },
  top: { ...ORDERS.top, made: { front: 'zip' } }, sleeves: { ...ORDERS.top, sleeve: { length: 0.8, width: [[0, 1.1], [1, 1.5]] }, made: { front: 'buttons', cuffs: 'cuff' } }, back: { ...ORDERS.skirt, made: { fastening: 'back', waist: 'band' } }, vent: { ...ORDERS.skirt, made: { fastening: 'back', vent: 'vent' } }, side: { ...ORDERS.skirt, made: { fastening: 'side', waist: 'band' } }, fly: { ...high, made: { fly: 'zip', waist: 'band' } }, own: { ...ORDERS.dress, made: { back: 'zip' }, seams: [{ id: 'q', side: 'back', line: [[0.1, 1.7], [0.1, 0.5]] }] } as Order,
}
const all = Object.fromEntries(Object.entries(O).map(([k, o]) => { const m = cutter.cut(o), l = finished(m.pattern!), s = seams(m.pattern!.edges!(true)), a = { name: 'Mine', kind: o.kind, made: o.made, sizes: cutter.sizes }, w = openings(l, a), p = printed(l, s, isBand(o.kind), gaps(l, w, o.kind)); return [k, { o, m, l, s, a, w, p, told: steps(l, s, p, a, w) }] }))
const size = (l: { outlines: Pt[][] }) => l.outlines.reduce((s, o) => s + Math.abs(area(o)), 0)

test('a garment that opens in the middle has two halves there, alike, sewn to each other, and as much cloth as before', () => {
  for (const [k, name] of [['zipBack', 'bodice.back'], ['zipBack', 'skirt.back'], ['zipFront', 'bodice.front'], ['buttons', 'skirt.front'], ['back', 'skirt.back'], ['vent', 'skirt.back']]) {
    const [r, l] = ['r', 'l'].map((s) => all[k].l.find((p) => p.key === `${name}/middle.${s}`)!), whole = finished(cutter.cut({ ...O[k], made: { ...(O[k].made?.waist && { waist: O[k].made!.waist }) } }).pattern!).find((p) => p.key === name)!
    expect(size(r) / size(l), `${k} ${name}`).toBeCloseTo(1, 1); expect((size(r) + size(l)) / size(whole), `${k} ${name}`).toBeGreaterThan(0.97); expect((size(r) + size(l)) / size(whole), `${k} ${name}`).toBeLessThan(1.03)
    const e = r.edges.filter((x) => x.edge === 'middle.r'); expect(e).toHaveLength(1); expect(e[0].to).toEqual([{ piece: l.key, edge: 'middle.l' }]); expect(e[0].line.every((q) => Math.abs(q[0]) < 1e-6)).toBe(true); expect(r.edges.some((x) => x.edge.startsWith('cut.'))).toBe(false)
  }
})
test('the wearer’s right half is on the wearer’s right, and it is known on which side of the middle it lies flat', () => {
  for (const { m } of Object.values(all)) m.pattern!.panels.forEach((p, i) => { const h = halfOf(p.key); if (!h) return; const T = [...m.front, ...m.back]; let x = 0, flat = 0; m.pattern!.panel.forEach((of, t) => { if (of === i) for (let k = 0; k < 3; k++) { x += m.positions[T[t * 3 + k] * 3]; flat += m.pattern!.grain[(t * 3 + k) * 2] } }); expect(x > 0, p.key).toBe(h === 'r'); expect(flat > 0, p.key).toBe(liesRight(p.key)) })
})
test('a neck that is round stays round where a front opens: it crosses the middle level', () => {
  const l = all.top.l.find((p) => p.key === 'bodice.front/middle.r')!.outlines[0], top = Math.max(...l.filter((q) => Math.abs(q[0]) < 1e-6).map((q) => q[1])), near = l.filter((q) => q[0] > 1e-6 && q[0] < 0.006 && Math.abs(q[1] - top) < 0.02); expect(near.length).toBeGreaterThan(0); for (const q of near) expect(q[1] - top).toBeLessThan(0.25 * q[0])
})
test('it opens as far as it was said to, or until the waist lets you in, and only once', () => {
  const at = (k: string) => all[k].w.open.map((w) => [w.at, w.with, w.said, +(w.above + w.below).toFixed(2), w.whole])
  expect(at('zipBack')).toEqual([['back', 'zip', true, 0.45, false]]); expect(at('zipFront')[0][4]).toBe(true); expect(at('back')).toEqual([['back', 'zip', true, 0.18, false]]); expect(at('side')).toEqual([['side', 'zip', true, 0.18, false]]); expect(at('fly')).toEqual([['front', 'zip', true, 0.17, false]]); expect(at('own')).toEqual(at('zipBack'))
  const plain = finished(cutter.cut(ORDERS.dress).pattern!), w = openings(plain, { name: '', kind: 'dress', sizes: cutter.sizes }); expect(w.open.map((x) => [x.at, x.said])).toEqual([['side', false]])
  // trousers that hardly go above the fork have no room for a fly
  const low = finished(cutter.cut({ ...ORDERS.trousers, made: { fly: 'zip' } }).pattern!), v = openings(low, { name: '', kind: 'trousers', made: { fly: 'zip' }, sizes: cutter.sizes }); expect(v.only.map((x) => x.at)).toEqual(['front'])
})
test('the paper has room for a zip, a strip to fold back for buttons, and is cut once for two', () => {
  for (const [k, { p }] of Object.entries(all)) for (const q of p) { expect(q.cut.flat().every((v) => v.every(Number.isFinite))).toBe(true); if (halfOf(q.key) && k !== 'own') expect(q.times, `${k} ${q.key}`).toBe(2) }
  const at = (k: string, key: string) => { const q = all[k].p.find((x) => x.key === key)!, out = liesRight(key) ? -1 : 1; return Math.max(...q.cut[0].map((v) => v[0] * out)) }
  expect(at('zipBack', 'bodice.back/middle.r')).toBeCloseTo(0.02, 3); expect(at('back', 'skirt.back/middle.r')).toBeCloseTo(0.02, 3); expect(at('buttons', 'bodice.front/middle.r')).toBeCloseTo(OVER + FACE + 0.01, 3); expect(at('buttonsBack', 'skirt.back/middle.r')).toBeCloseTo(OVER + FACE + 0.01, 3)
  const words = (k: string) => all[k].p.flatMap((q) => q.marks.flatMap((m) => ('text' in m ? [m.text] : []))); for (const k of ['zipBack', 'back', 'side', 'fly']) expect(words(k)).toContain('zip to here'); expect(words('buttonsBack')).toContain('open to here'); expect(words('zipFront')).not.toContain('zip to here')
})
test('how the opening is sewn is told in its turn, and nothing that is cut is called only drawn', () => {
  for (const [k, { told, s }] of Object.entries(all)) { const n = told.filter((x) => !/^(Before|When|What is only|Join the pieces)/.test(x.head)).flatMap((x) => x.seams).map(Number); expect(new Set(n), k).toEqual(new Set(s.map((x) => x.n))); expect(told.some((x) => /only drawn|over your head/.test(x.head)), k).toBe(false); for (const x of told) expect(x.text).not.toMatch(/undefined|NaN/) }
  const heads = (k: string) => all[k].told.map((x) => x.head); expect(heads('zipBack').indexOf('Put in the zip')).toBeGreaterThan(heads('zipBack').indexOf('Sew the skirt to the top')); expect(heads('back').indexOf('Put in the zip')).toBeLessThan(heads('back').indexOf('Put on the waistband')); expect(heads('fly')).toContain('Make the fly'); expect(heads('buttons')).toContain('Make the strips for the buttons'); expect(heads('zipBack').some((h) => h.startsWith('Before'))).toBe(false)
})
test('a band is parted where the garment opens', () => { const keys = (k: string) => all[k].l.filter((p) => p.key.startsWith('waistband')).map((p) => p.key).sort(); expect(keys('back')).toEqual(['waistband.back.l', 'waistband.back.r', 'waistband.front']); expect(keys('fly')).toEqual(['waistband.back', 'waistband.front.l', 'waistband.front.r']); expect(keys('side')).toEqual(['waistband.back', 'waistband.front']) })
test('a seam of one’s own that runs across the middle is kept, and it is said why nothing opens there', () => {
  const m = cutter.cut({ ...ORDERS.dress, made: { back: 'zip' }, seams: [{ id: 'q', side: 'back', line: [[-0.3, 1], [0.3, 1]] }] } as Order); expect(m.pattern!.unlaid).toBeUndefined(); expect(m.pattern!.unsewn?.middle).toContain('a seam of your own runs across'); expect(m.pattern!.panels.some((p) => halfOf(p.key))).toBe(false)
})
test('it hangs as it did in one piece', async () => {
  const w = new Walker(body); w.update(0); const M = w.matrices().slice(); (await createJoltSim(fig, M)).dispose(); const cotton = CLOTHS.find((c) => c.id === 'cotton')!.fabric, fit = (o: Order) => { const sim = joltSimNow(fig, M)!; try { return hang(sim, cutter.cut(o), cotton, undefined, M, fig) } finally { sim.dispose() } }
  for (const k of ['zipBack', 'zipFront', 'back', 'vent']) { const a = fit(O[k]), { back: _, front: __, fastening: ___, ...rest } = O[k].made!, c = fit({ ...O[k], made: rest }), most = (f: typeof a) => Math.max(...f.pieces.flatMap((p) => [p.across.by, p.down.by])); expect(most(a), k).toBeLessThan(most(c) + 0.03); for (const s of ['front', 'back', 'left', 'right'] as const) expect(Math.abs(a.hem[s] - c.hem[s]), `${k} ${s}`).toBeLessThan(0.02) }
})
test('a half is of the cloth its whole piece was given, until it is given one itself', () => {
  const pieces = { 'skirt.back': { colour: '#111111' }, 'skirt.front/middle.l': { colour: '#222222' } }, of = (k: string) => madeOf(PLAIN, pieces, k).colour; expect(of('skirt.back/middle.l')).toBe('#111111'); expect(of('skirt.front/middle.l')).toBe('#222222'); expect(of('skirt.front/middle.r')).toBe(PLAIN.colour)
  const book = { garments: [{ id: 'g', pieces }] } as unknown as B.Book<string>; expect(B.dressPiece(book, 'g', 'skirt.back/middle').garments[0].pieces).toEqual({ 'skirt.front/middle.l': { colour: '#222222' } })
})
test('where something opens is checked when the library is read', () => {
  const raw = Object.fromEntries(Object.keys(LIBRARY).map((k) => [k, JSON.parse(readFileSync(`src/library/${k}.json`, 'utf8'))])) as Record<keyof typeof LIBRARY, { id: string; choices: { opens?: object }[] }[]>; raw.makings.find((m) => m.id === 'fly')!.choices[1].opens = { at: 'hem', with: 'zip' }; expect(() => readLibrary(raw)).toThrow('makings, fly: where it opens is front, back, side, with zip or buttons')
})
test('a vent is that seam left open from below, and above it the halves still share their points', () => {
  const panel = (key: string) => ({ key, name: key, side: 'back' as const, runs: [], place: (p: Pt) => [p[0], p[1], 0] as [number, number, number] }), s = { pos: [0, 0, 0, 0, 1, 0, 0, 2, 0, 1, 1, 0, -1, 1, 0], tri: [0, 3, 1, 1, 3, 2, 0, 1, 4, 1, 2, 4], flat: Array.from({ length: 12 }, (): Pt => [0, 0]), panel: [0, 0, 1, 1], panels: [panel('skirt.back/middle.r'), panel('skirt.back/middle.l')], seams: [[0, 1], [1, 2]] as [number, number][] }
  const u = unpicked(s, 'skirt.back', 0.5); expect(u.pos).toHaveLength(18); expect(u.seams).toEqual([[1, 2]]); expect(u.tri.slice(0, 6)).toEqual(s.tri.slice(0, 6)); expect(u.tri[6]).toBe(5); expect(u.tri[7]).toBe(1)
  expect(middleEdges([{ key: 'skirt.back/middle.r', lines: [[[0, 0], [0, 1], [-1, 0]]] }, { key: 'skirt.back/middle.l', lines: [[[0, 0], [0, 1], [1, 0]]] }]).map((e) => [e.edge, e.long, e.sewnTo!.edge])).toEqual([['middle.r', 1, 'middle.l'], ['middle.l', 1, 'middle.r']])
})
