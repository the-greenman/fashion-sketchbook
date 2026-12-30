import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { pagePose, parseBody, snapshot } from '../src/adapters/figure-gltf.ts'
import { twins } from '../src/core/cloth.ts'
import { dist, type Pt } from '../src/core/geom.ts'
import { matches, meetsWhat, seamOf, seams, tagged, toTag } from '../src/core/match.ts'
import { house } from '../src/core/pattern.ts'
import { ORDERS } from './cutter-contract.ts'

const b = readFileSync('public/body.glb'), body = await parseBody(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer); pagePose(body)
const cutter = house(snapshot(body)), edges = (k: string) => cutter.cut(ORDERS[k]).pattern!.edges!(true), pieces = (k: string) => [...new Set(edges(k).map((e) => twins(e.piece)))]

test('every sewn edge of a piece has one number, and what it is sewn to has the same', () => {
  for (const k of Object.keys(ORDERS)) { const all = edges(k); for (const p of pieces(k)) {
    const m = matches(all, p), of = (e: { piece: string; edge: string }) => m.filter((x) => [...x.own, ...x.to].some((o) => o.piece === e.piece && o.edge === e.edge)).map((x) => x.n)
    expect(m.map((x) => x.n)).toEqual([...new Set(m.map((x) => x.n))].sort((a, b) => a - b)); expect(m.length, `${k} ${p}`).toBeGreaterThan(0); expect(m.length, `${k} ${p}`).toBeLessThan(9)
    for (const e of all.filter((x) => twins(x.piece) === p)) { const to = e.sewnToAll ?? (e.sewnTo ? [e.sewnTo] : []); expect(of(e), `${k} ${e.piece} ${e.edge}`).toHaveLength(to.length ? 1 : 0); for (const t of to) expect(of(t)).toEqual(of(e)) } } }
})
test('the numbers go in the order it is sewn, and an edge has the same one whichever piece is looked at', () => {
  const l = (k: string) => seams(edges(k)); expect(l('trousers').map((s) => s.turn)).toEqual(['outseam', 'inseam', 'middle', 'middle']); expect([...new Set(l('dress').map((s) => s.turn))]).toEqual(['dart', 'shoulder', 'side', 'seam', 'waist'])
  for (const k of Object.keys(ORDERS)) { const all = l(k); expect(all.map((s) => s.n)).toEqual(all.map((_, i) => i + 1)); for (const p of pieces(k)) for (const m of matches(edges(k), p)) for (const e of [...m.own, ...m.to]) expect(seamOf(all, e)!.n, `${k} ${e.piece} ${e.edge}`).toBe(m.n) }
})
test('left and right are one seam, a dart is sewn to itself, and the waist is one', () => {
  const m = matches(edges('dress'), 'bodice.front'), named = (n: string) => m.filter((x) => x.name.includes(n)); expect(named('side seam')).toHaveLength(1); expect(named('side seam')[0].own).toHaveLength(2)
  const darts = m.filter((x) => !x.to.length); expect(darts.map((x) => x.name).join()).toContain('dart'); for (const d of darts) expect(d.own.length).toBe(4)
  expect(named('waist').filter((x) => x.to.length)).toHaveLength(1)
})
test('what it is sewn to is said in words', () => {
  const say = (k: string, p: string) => matches(edges(k), p).map((m) => `${m.name}: ${meetsWhat(m, (q) => twins(q))}`)
  expect(say('trousers', 'leg.front')).toEqual(['outside seam: the leg.back', 'inside seam: the leg.back', 'middle seam: its twin']); expect(say('dress', 'bodice.back').at(-1)).toBe('waist: the skirt.side-back and skirt.back'); expect(say('top', 'bodice.back')).toEqual(['waist dart: itself', 'shoulder seam: the bodice.front', 'side seam: the bodice.front'])
})
test('a dart has one number, in its opening', () => {
  const e = (edge: string, x: number) => ({ e: { piece: 'a', edge }, lines: [[[x, 0], [0, 1]] as Pt[]], out: [1, 0] as Pt }), got = toTag([e('waist-dart-in.r', 0.1), e('waist-dart-out.r', -0.1), e('waist-dart-in.l', 0.5), e('waist-dart-out.l', 0.3), e('side.r', 2)])
  expect(got).toHaveLength(3); expect(got[0].lines[0][0][0]).toBeCloseTo(0); expect(got[1].lines[0][0][0]).toBeCloseTo(0.4); expect(got[2].lines[0][0][0]).toBe(2)
})
test('a number lies by its edge, and two do not lie on one another where there is room', () => {
  const e = (x: number, out: Pt) => ({ lines: [[[x, 0], [x, 1]] as Pt[]], out }), [p, q] = tagged([e(0, [1, 0]), e(0.02, [-1, 0])], 0.05); expect(dist(p.at, q.at)).toBeGreaterThan(0.1); expect(Math.abs(p.at[0])).toBeLessThan(0.09); expect(tagged([e(0, [1, 0])], 0.05)[0].at).toEqual([0, 0.5]); expect(tagged([{ lines: [], out: [1, 0] }], 1)).toEqual([])
})
