import { readFileSync } from 'node:fs'
import { beforeAll, expect, test } from 'vitest'
import { pagePose, parseBody, snapshot } from '../src/adapters/figure-gltf.ts'
import { alter, CannotMove, edgesIn, edgesLeft, sewnWith } from '../src/core/alter.ts'
import { SLEEVES } from '../src/core/detail.ts'
import type { GarmentMesh } from '../src/core/garment.ts'
import { dist, type Pt } from '../src/core/geom.ts'
import type { Move } from '../src/core/moved.ts'
import { Mould } from '../src/core/mould.ts'
import { tailor } from '../src/core/pattern.ts'
import type { Panel } from '../src/core/sew.ts'
import { ORDERS } from './cutter-contract.ts'

let mould: Mould
beforeAll(async () => { const b = readFileSync('public/body.glb'), body = await parseBody(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer); pagePose(body); mould = new Mould(snapshot(body)) })

const line = (a: Pt, b: Pt, n: number): Pt[] => Array.from({ length: n + 1 }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]), ids = (s: string, n: number) => Array.from({ length: n + 1 }, (_, i) => `${s}.${i}`)
/** two squares of 20 cm, sewn by the right side of the one and the left side of the other */
const square = (key: string, right?: string, left?: string): Panel => ({ key, name: key, side: 'front', place: ([x, y]) => [x, y, 0], runs: [{ pts: line([0, 0], [0.2, 0], 4) }, { pts: line([0.2, 0], [0.2, 0.2], 4), ids: right && ids(right, 4) || undefined }, { pts: line([0.2, 0.2], [0, 0.2], 4) }, { pts: line([0, 0.2], [0, 0], 4), ids: left && ids(left, 4).toReversed() || undefined }] })
const two = () => [square('a', 's'), square('b', undefined, 's')], whole = (piece: string, edge: string, by: Pt): Move => ({ piece, edge, pins: [{ at: 0, by }] })

const joins = (p: Panel[]) => edgesLeft(p, p, p.map((q) => ({ key: q.key, lines: [q.runs.flatMap((r) => r.pts)] })))
test('the edges of a piece have names, and what is sewn together is known with its lengths', () => {
  const [a, b] = two(); const e = edgesIn([a, b]); expect(e.get(a)!.filter((e) => !e.fixed).map((e) => e.name)).toEqual(['s']); expect(e.get(b)!.find((e) => e.name === 's')!.turned).toBe(true)
  const j = joins([a, b]); expect(j).toHaveLength(2); expect(j[0]).toMatchObject({ piece: 'a', edge: 's', sewnTo: { piece: 'b', edge: 's' } }); expect(j[0].long).toBeCloseTo(0.2); expect(j[0].sewnTo!.long).toBeCloseTo(0.2)
})
test('an edge that is moved takes its corners along, keeps its stitches, and leaves the other pieces and the drafted one alone', () => {
  const was = two(), [a, b] = alter(was, [whole('a', 's', [0.03, 0])]); expect(b).toBe(was[1]); expect(was[0].runs[1].pts[0]).toEqual([0.2, 0])
  expect(a.runs[1].ids).toEqual(was[0].runs[1].ids); for (const p of a.runs[1].pts) expect(p[0]).toBeCloseTo(0.23)
  expect(a.runs[0].pts[0]).toEqual([0, 0]); expect(a.runs[0].pts.at(-1)![0]).toBeCloseTo(0.23); expect(a.runs[2].pts[0][0]).toBeCloseTo(0.23); expect(a.runs[3].pts).toEqual(was[0].runs[3].pts)
  for (const p of a.runs[1].pts) expect(a.place(p)[0]).toBeCloseTo(0.2, 3) // each stitch still starts where its partner is
})
test('an edge pulled out in the middle keeps its ends, is longer, and its stitches lie evenly', () => {
  const [a, b] = alter(two(), [{ piece: 'a', edge: 's', pins: [{ at: 0, by: [0, 0] }, { at: 0.25, by: [0.04, 0] }, { at: 1, by: [0, 0] }] }]), p = a.runs[1].pts, gaps = p.slice(1).map((q, i) => dist(q, p[i]))
  expect(p[0]).toEqual([0.2, 0]); expect(p.at(-1)![1]).toBeCloseTo(0.2); expect(Math.max(...p.map((q) => q[0]))).toBeGreaterThan(0.225); expect(Math.max(...gaps) / Math.min(...gaps)).toBeLessThan(1.15)
  const [j] = joins([a, b]); expect(j.long - j.sewnTo!.long).toBeGreaterThan(0.005)
})
test('the same share of the way means the same place on both edges of a seam, whichever way they are walked', () => {
  const pins = [{ at: 0, by: [0, 0] as Pt }, { at: 1, by: [0.02, 0] as Pt }], [a, b] = alter(two(), [{ piece: 'a', edge: 's', pins }, { piece: 'b', edge: 's', pins }]); expect(a.runs[1].pts.at(-1)![0]).toBeCloseTo(0.22); expect(b.runs[3].pts[0][0]).toBeCloseTo(0.02)
})
test('what is not there cannot be moved, and that is said', () => {
  expect(() => alter(two(), [whole('c', 's', [0, 0])])).toThrow(CannotMove); expect(() => alter(two(), [whole('a', 'x', [0, 0])])).toThrow('a has no edge x that'); expect(() => alter(two(), [whole('a', 'free', [0, 0])])).toThrow(CannotMove)
})

/** How many open edges the sewn cloth has. */
const rims = (g: GarmentMesh) => {
  const once = new Map<string, number>(), T = [...g.front, ...g.back], near = new Map<number, number[]>(); T.forEach((v, c) => { const w = T[c % 3 === 2 ? c - 2 : c + 1], k = v < w ? `${v},${w}` : `${w},${v}`; once.set(k, (once.get(k) ?? 0) + 1) })
  for (const [k, n] of once) if (n === 1) { const [a, b] = k.split(',').map(Number); near.set(a, [...(near.get(a) ?? []), b]); near.set(b, [...(near.get(b) ?? []), a]) }
  let n = 0; const left = new Set(near.keys()); while (left.size) { n++; const todo = [left.values().next().value!]; while (todo.length) { const v = todo.pop()!; if (left.delete(v)) todo.push(...near.get(v)!) } } return n
}
test.each(SLEEVES.map((s) => [s.id, s] as const))('a sleeve cut %s, put on a top drawn with straps, is sewn in all round: neck, hem and two cuffs are open and nothing else', (_, sleeve) => { expect(rims(tailor('top', ORDERS.top.front, mould, { sleeve }))).toBe(4) })
const pair = (edge: string, by: number, middle = false): Move[] => ([1, -1] as const).map((s) => ({ piece: 'bodice.front', edge: edge + (s > 0 ? '.r' : '.l'), pins: middle ? [{ at: 0, by: [0, 0] }, { at: 0.45, by: [by * s, 0] }, { at: 1, by: [0, 0] }] : [{ at: 0, by: [by * s, 0] }] }))
test.each([['side', 0.03, false], ['side', -0.03, false], ['side', 0.03, true], ['armhole', 0.03, true], ['armhole', -0.03, true]] as const)('a top with sleeves whose front edge %s is moved by %d m is still sewn whole', (edge, by, middle) => {
  const make = (moves: Move[]) => tailor('top', ORDERS.top.front, mould, { sleeve: SLEEVES.find((s) => s.id === 'short'), moves })
  const was = make([]), g = make(pair(edge, by, middle)); expect(g.positions.every(Number.isFinite)).toBe(true); expect(g.pattern!.panels.map((p) => p.key)).toEqual(was.pattern!.panels.map((p) => p.key)); expect(rims(g)).toBe(4); expect(g.pattern!.panels[0].lines).not.toEqual(was.pattern!.panels[0].lines)
})

const of = (g: GarmentMesh) => g.pattern!.edges!(), named = (g: GarmentMesh, piece: string) => of(g).filter((e) => e.piece === piece).map((e) => e.edge).sort(), short = SLEEVES.find((s) => s.id === 'short')
test('the edges of real pieces are called by what they are, alike on both sides, and only those still there are told', () => {
  const top = tailor('top', ORDERS.top.front, mould, { sleeve: short }), dress = tailor('dress', ORDERS.dress.front, mould), legs = tailor('trousers', ORDERS.trousers.front, mould)
  expect(named(top, 'bodice.front')).toEqual(['armhole', 'bust-dart-lower', 'bust-dart-upper', 'shoulder', 'side', 'waist-dart-in', 'waist-dart-out'].flatMap((e) => [e + '.l', e + '.r']))
  expect(named(top, 'sleeve.r')).toEqual(['armhole-back', 'armhole-front', 'cuff', 'underarm-back', 'underarm-front']); expect(named(top, 'sleeve.l')).toEqual(named(top, 'sleeve.r'))
  expect(named(dress, 'skirt.front')).toEqual(['seam.side-front.l', 'seam.side-front.r']); expect(named(dress, 'skirt.side-back.l')).toEqual(['seam.back', 'seam.side-front.l']); expect(named(legs, 'leg.back.l')).toEqual(['inseam', 'middle', 'outseam'])
  for (const g of [top, dress, legs]) for (const e of of(g)) {
    expect(e.sewnTo || e.edge === 'cuff', `${e.piece}/${e.edge}`).toBeTruthy()
    const flip = (k: string) => k.replace(/\.([lr])$/, (_, s) => (s === 'l' ? '.r' : '.l')), o = of(g).find((x) => x.piece === flip(e.piece) && x.edge === flip(e.edge))!; expect(o, `${e.piece}/${e.edge}`).toBeDefined(); expect(o.long).toBeCloseTo(e.long, 1); expect(o.from[0]).toBeCloseTo(-e.from[0], 1); expect(o.from[1]).toBeCloseTo(e.from[1], 1) // mirrored, and walked the same way
  }
})
test.each([['skirt', 'skirt.front', 'seam.side-front', 2], ['dress', 'skirt.side-front', 'seam.side-back', 4], ['trousers', 'leg.front', 'outseam', 3], ['trousers', 'leg.back', 'inseam', 3], ['trousers', 'leg.front', 'middle', 3]] as const)('a %s with %s/%s moved on both sides is still sewn whole', (kind, piece, edge, open) => {
  const make = (moves: Move[]) => tailor(kind, ORDERS[kind].front, mould, { moves }), was = make([]); expect(rims(was)).toBe(open)
  for (const by of [0.02, -0.02]) { const moves = ([1, -1] as const).map((s): Move => { const l = s > 0 ? '.r' : '.l', own = piece !== 'skirt.front'; return { piece: piece + (own ? l : ''), edge: edge + (edge.startsWith('seam') ? l : ''), pins: [{ at: 0, by: [0, 0] }, { at: 0.5, by: [by * s, 0] }] } }), g = make(moves); expect(g.pattern!.unmoved).toBeUndefined(); expect(g.positions.every(Number.isFinite)).toBe(true); expect(rims(g)).toBe(open); expect(g.pattern!.panels).not.toEqual(was.pattern!.panels) }
})
test('a moved edge whose piece is gone, or that would tear a piece, is left out and the others are kept', () => {
  const good: Move = { piece: 'bodice.front', edge: 'side.r', pins: [{ at: 0, by: [0.02, 0] }] }, g = tailor('top', ORDERS.top.front, mould, { moves: [{ piece: 'sleeve.r', edge: 'cuff', pins: [{ at: 0, by: [0, -0.02] }] }, good] })
  expect(g.pattern!.unmoved).toEqual({ 'sleeve.r/cuff': 'There is no piece sleeve.r.' }); expect(g.pattern!.panels).toEqual(tailor('top', ORDERS.top.front, mould, { moves: [good] }).pattern!.panels)
  const torn = sewnWith(two(), [{ piece: 'a', edge: 's', pins: [{ at: 0, by: [-0.37, 0] }, { at: 1, by: [0, 0] }] }], (p) => p); expect(torn.unmoved!['a/s']).toBe('a would run across itself.'); expect(() => sewnWith(two(), [], () => { throw new Error('no') })).toThrow('no')
})
test('what is cut off is not counted, and an edge with nothing left is not told', () => {
  const p = two(), box = (x: number, h: number): Pt[] => [[0, 0], [x, 0], [x, h], [0, h]], told = (h: number) => edgesLeft(p, p, p.map((q) => ({ key: q.key, lines: [box(0.2, h)] }))); expect(told(0.1)).toMatchObject([{ piece: 'a', edge: 's', sewnTo: { piece: 'b', edge: 's' } }, { piece: 'b' }]); expect(told(0.1)[0].long).toBeCloseTo(0.1); expect(told(0.01)).toEqual([])
})
test('an edge of two stretches that touch is moved once where they meet, as far as its pin says', () => {
  const top = (moves: Move[]) => of(tailor('top', ORDERS.top.front, mould, { moves })).find((e) => e.piece === 'bodice.back' && e.edge === 'side.r')!, was = top([]), now = top([{ piece: 'bodice.back', edge: 'side.r', pins: [{ at: 0, by: [0, 0] }, { at: 0.5, by: [0.03, 0] }, { at: 1, by: [0, 0] }] }]), out = (e: typeof was) => Math.max(...e.line.flat().map((p) => p[0]))
  expect(was.line).toHaveLength(2); expect(out(now) - out(was)).toBeGreaterThan(0.02); expect(out(now) - out(was)).toBeLessThan(0.031)
})
