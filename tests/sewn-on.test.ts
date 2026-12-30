import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { pagePose, parseBody, snapshot } from '../src/adapters/figure-gltf.ts'
import type { Order } from '../src/core/cutter.ts'
import { putShape, SHAPES } from '../src/core/detail.ts'
import { frontOf, pinned } from '../src/core/edge.ts'
import { faced, FACING } from '../src/core/facing.ts'
import { finished } from '../src/core/finished.ts'
import { area, inside, length, type Pt } from '../src/core/geom.ts'
import { isBand } from '../src/core/kind.ts'
import { LIBRARY, readLibrary } from '../src/core/library.ts'
import { booklet, steps } from '../src/core/making-up.ts'
import { seams } from '../src/core/match.ts'
import { nearest } from '../src/core/moved.ts'
import { gaps, openings } from '../src/core/openings.ts'
import { HEM, PAPERS, printed, SPARE } from '../src/core/paper.ts'
import { house } from '../src/core/pattern.ts'
import { carryPockets, placesOf, withPockets } from '../src/core/pocket.ts'
import { overShoulders } from '../src/core/turned.ts'
import { ORDERS } from './cutter-contract.ts'

/** What is sewn on to a garment or behind it: a collar that lies down, the facing of a neck, a pocket. */
const b = readFileSync('public/body.glb'), body = await parseBody(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer); pagePose(body); const fig = snapshot(body), cutter = house(fig)
const half: Pt[] = [[0, 1.5], [0.05, 1.53], [0.075, 1.6], [0.08, 1.69], [0.13, 1.679], [0.125, 1.56], [0.143, 1.42], [0.13, 1.2], [0.17, 0.98], [0, 0.97]], TOP = pinned([...half, ...half.toReversed().filter(([x]) => x > 0).map(([x, y]): Pt => [-x, y])], 'top')
const neck = (id: string, made: Record<string, string>): Order => ({ kind: 'top', front: frontOf(putShape(TOP, 'neck', SHAPES.neck.shapes.find((s) => s.id === id)!)), made }), NECKS = ['round', 'scoop', 'v', 'square', 'sweetheart', 'keyhole'], shut = (l: Pt[]) => [...l, l[0]]
const sew = (o: Order) => { const m = cutter.cut(o), l = finished(m.pattern!), s = seams(m.pattern!.edges!(true)), a = { name: 'Mine', kind: o.kind, made: o.made, sizes: cutter.sizes }, w = openings(l, a), f = faced(l, s, a), p = printed(f.pieces, f.seams, isBand(o.kind), gaps(f.pieces, w, o.kind)); return { m, l, s, a, f, p, told: steps(f.pieces, f.seams, p, a, w) } }

test.each(NECKS)('a collar lies round a %s neck in one flat piece whose ends stay apart', (id) => {
  for (const front of ['closed', 'open']) { const { l } = sew(neck(id, { collar: 'collar', front })), c = l.find((p) => p.key === 'collar')!, [o] = c.outlines
    // no part of it lies on another: its two halves are on either side of the middle, but for the back of the neck
    const ends = c.edges.filter((e) => e.edge.startsWith('end.')); expect(ends).toHaveLength(2); expect(ends.every((e) => !e.to.length)).toBe(true); const [r, q] = ends.map((e) => e.line.map((v) => v[0])); expect(Math.min(...r) * Math.max(...q) < 0 && Math.min(...r.map(Math.abs), ...q.map(Math.abs)) > 0.015).toBe(true)
    // it lies on the shoulders, so its outer edge is the longer one
    const inner = c.edges.filter((e) => e.edge.startsWith('neck')).reduce((s, e) => s + e.long, 0); expect(length(shut(o)) - inner - ends.reduce((s, e) => s + e.long, 0)).toBeGreaterThan(inner * 1.1); expect(inner).toBeCloseTo(l.flatMap((p) => p.edges).filter((e) => e.to.some((t) => t.piece === 'collar')).reduce((s, e) => s + e.long, 0), 2) }
})
test('a collar rests above the cloth it lies on, and a neck that is too low is told so', () => {
  const m = cutter.cut(neck('round', { collar: 'collar' })), i = m.pattern!.panels.findIndex((p) => p.key === 'collar'), T = [...m.front, ...m.back], own = new Set(T.filter((_, k) => m.pattern!.panel[(k / 3) | 0] === i)), all = T.filter((_, k) => m.pattern!.panel[(k / 3) | 0] !== i); all.forEach((v) => own.delete(v)); expect(own.size).toBeGreaterThan(50)
  for (const v of own) { expect(m.hold[v]).toBeLessThanOrEqual(0.0061); expect(m.positions[v * 3 + 1]).toBeGreaterThan(1.35) }
  const low = cutter.cut(neck('deep-v', { collar: 'collar' })).pattern!; expect(low.unsewn!.neck).toContain('too low for a collar'); expect(low.panels.some((p) => p.key === 'collar')).toBe(false); expect(overShoulders({ key: 'collar', name: 'Collar', edge: 'neck', deep: 0.06 }, fig, { pos: [], tri: [], flat: [], panel: [], panels: [], seams: [] }, 0)).toMatchObject({ meets: 'front', rows: 3 })
})
test.each(NECKS)('the facing of a %s neck is the part of the front and back beside it', (id) => {
  const { l, f } = sew(neck(id, {})), made = f.pieces.filter((p) => p.key.startsWith(FACING)); expect(made.map((p) => p.key)).toEqual(['facing.front', 'facing.back'])
  for (const p of made) { const whole = l.find((q) => q.key === p.key.replace(FACING, 'bodice.'))!, rim = whole.outlines.map(shut), n = p.edges.find((e) => e.edge === 'neck')!; expect(area(p.outlines[0])).toBeGreaterThan(0.004)
    for (const v of p.outlines[0]) { expect(inside(whole.outlines[0], ...v) || nearest(rim, v).d < 2e-3).toBe(true); expect(nearest([n.line], v).d).toBeLessThan(0.0505) }
    expect(f.pieces.find((q) => q.key === whole.key)!.edges.find((e) => e.edge === 'neck')!.long).toBeCloseTo(n.long, 6); expect(p.edges.filter((e) => e.edge.startsWith('shoulder'))).toHaveLength(2) }
})
test('a facing is parted where the garment opens, and there is none where something else finishes the neck', () => {
  const keys = (made: Record<string, string>, kind: 'dress' | 'skirt' = 'dress') => sew({ ...ORDERS[kind], made }).f.pieces.filter((p) => p.key.startsWith(FACING)).map((p) => p.key).sort()
  expect(keys({ back: 'zip' })).toEqual(['facing.back/middle.l', 'facing.back/middle.r', 'facing.front']); expect(sew({ ...ORDERS.dress, made: { front: 'open' } }).p.find((p) => p.key === 'facing.front')).toMatchObject({ times: 2, turned: true }); expect(keys({}, 'skirt')).toEqual([])
  const stand = sew(neck('round', { collar: 'stand' })); expect(stand.l.some((p) => p.key === 'collar')).toBe(true); expect(stand.f.pieces).toBe(stand.l)
})
test('the seams of a facing come after those on the screen, whose numbers stay, and it has no hem', () => {
  const { s, f, p, told } = sew(neck('round', { collar: 'collar' })); expect(f.seams.slice(0, s.length).map((x) => [x.n, x.turn])).toEqual(s.map((x) => [x.n, x.turn])); expect(f.seams).toHaveLength(s.length + 1); for (const q of p) if (q.key.startsWith(FACING) || q.key === 'collar') expect(q.hem, q.key).toBe(false)
  const heads = told.map((x) => x.head); expect(heads.indexOf('Finish the neck with its facing')).toBe(heads.indexOf('Put on the collar') + 1); expect(told.find((x) => /facing/.test(x.head))!.text).toContain('The collar is now between the two'); for (const o of [neck('round', { collar: 'collar' }), { ...ORDERS.dress, made: { front: 'buttons' } }]) { const { l, s, a } = sew(o); expect(booklet(l, s, a, PAPERS[0]).length).toBeGreaterThan(10) }
  const plain = sew({ ...ORDERS.dress }); expect(plain.told.flatMap((x) => x.seams).map(Number)).toEqual(expect.arrayContaining(plain.f.seams.map((x) => x.n))); expect(plain.told.at(-1)!.text).not.toContain('The neck')
})

const POCKETS: [string, Order, string][] = [['skirt', { ...ORDERS.skirt, made: { pockets: 'two' } }, 'skirt.side-front'], ['dress', { ...ORDERS.dress, made: { pockets: 'two' } }, 'skirt.side-front'], ['trousers', { ...ORDERS.trousers, front: ORDERS.trousers.front.map(([x, y]): Pt => (y === 1.1 ? [Math.sign(x) * 0.125, 1.34] : [x, y])), made: { pockets: 'two' } }, 'leg.front'], ['top', neck('round', { chest: 'one' }), 'bodice.front']]
test.each(POCKETS)('a pocket on a %s lies straight on its piece, rests on the cloth and goes with it', (_, o, on) => {
  const g = cutter.cut(o), n = g.positions.length / 3, whole = withPockets(g), many = o.made!.chest ? 1 : 2; expect(g.pattern!.unsewn).toBeUndefined(); expect(g.pockets).toHaveLength(many); expect(g.pattern!.panels.filter((p) => p.key.startsWith('pocket'))).toHaveLength(many)
  expect(new Set(placesOf(g).map((p) => p.piece.replace(/\.[lr]$/, '')))).toEqual(new Set([on])); for (const { line } of placesOf(g)) { const xs = line.map((q) => q[0]), ys = line.map((q) => q[1]), cut = g.pattern!.panels.at(-1)!.lines[0].map((q) => q[0]); expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(2 * Math.max(...cut), 4); expect(ys[0]).toBeCloseTo(Math.max(...ys), 5) }
  // the solver has the garment alone; what is drawn has both, and the garment first
  const own = whole.front.subarray(g.front.length); expect([...whole.positions.subarray(0, n * 3)]).toEqual([...g.positions]); expect(own.length).toBeGreaterThan(100); expect([...own].every((v) => v >= n)).toBe(true); expect(whole.pattern!.panel).toHaveLength((whole.front.length + whole.back.length) / 3); expect(whole.pattern!.grain).toHaveLength((whole.front.length + whole.back.length) * 2)
  // seen from the front as the cloth under it is
  const P = whole.positions, up = (v: ArrayLike<number>, i: number) => { const [a, b, c] = [v[i], v[i + 1], v[i + 2]]; return (P[b * 3] - P[a * 3]) * (P[c * 3 + 1] - P[a * 3 + 1]) - (P[b * 3 + 1] - P[a * 3 + 1]) * (P[c * 3] - P[a * 3]) }; for (let i = 0; i < own.length; i += 3) expect(up(own, i)).toBeGreaterThan(0)
  const moved = P.slice(); for (let i = 0; i < n * 3; i += 3) moved[i + 2] += 0.5; carryPockets(g, moved); expect(moved[n * 3 + 2]).toBeCloseTo(P[n * 3 + 2] + 0.5, 5); expect(moved[n * 3]).toBeCloseTo(P[n * 3], 5)
})
test('a pocket is on paper: its opening has cloth to fold, the garment shows where it goes, and its step comes while the front is still flat', () => {
  for (const [k, o] of POCKETS) { const { p, told } = sew(o), q = p.find((x) => x.key.startsWith('pocket'))!, cut = finished(cutter.cut(o).pattern!).find((x) => x.key === q.key)!.outlines[0], top = Math.max(...cut.map((v) => v[1])); expect(q.times, k).toBe(k === 'top' ? 1 : 2); expect(q.box[3] - top, k).toBeCloseTo(HEM, 3); expect(Math.min(...cut.map((v) => v[1])) - q.box[1], k).toBeCloseTo(SPARE, 3)
    expect(p.some((x) => !x.key.startsWith('pocket') && x.marks.some((m) => 'text' in m && m.text === 'pocket')), k).toBe(true); const heads = told.map((x) => x.head), at = heads.findIndex((h) => h.startsWith('Sew on the pocket')); expect(at, k).toBeGreaterThan(0); for (const h of ['Sew the sides', 'Sew the inside of each leg']) if (heads.includes(h) && k !== 'dress') expect(at, k).toBeLessThan(heads.indexOf(h)) }
  const buttoned = sew(neck('round', { chest: 'one', front: 'buttons' })); expect(buttoned.p.find((x) => x.key.startsWith('bodice.front'))!.marks.some((m) => 'text' in m && m.text === 'pocket, on one of the two')).toBe(true)
})
test('where there is no room for a pocket it is said why, and the garment is cut without it', () => { const g = cutter.cut({ ...ORDERS.top, made: { chest: 'one' } }); expect(g.pattern!.unsewn!.pocket).toContain('A neckline that is less deep'); expect(g.pockets).toBeUndefined(); expect(withPockets(g)).toBe(g) })
test('what can lie on a garment is checked when the library is read', () => {
  const raw = () => Object.fromEntries(Object.keys(LIBRARY).map((k) => [k, JSON.parse(readFileSync(`src/library/${k}.json`, 'utf8'))])) as Record<keyof typeof LIBRARY, { id: string; choices: { id: string; piece?: object; patch?: object }[] }[]>
  const a = raw(); Object.assign(a.makings.find((m) => m.id === 'pockets')!.choices[1].patch!, { wide: 2 }); expect(() => readLibrary(a)).toThrow('makings, pockets: a piece that lies on the garment'); const c = raw(); Object.assign(c.makings.find((m) => m.id === 'cuffs')!.choices[1].piece!, { lies: true }); expect(() => readLibrary(c)).toThrow('Only one at the neck lies down')
})
