import { readFileSync } from 'node:fs'
import { beforeAll, expect, test } from 'vitest'
import { pagePose, parseBody, snapshot } from '../src/adapters/figure-gltf.ts'
import { alter, CannotMove, edgesOf, joins, type Move } from '../src/core/alter.ts'
import { SLEEVES } from '../src/core/detail.ts'
import type { GarmentMesh } from '../src/core/garment.ts'
import { dist, type Pt } from '../src/core/geom.ts'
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

test('the edges of a piece have names, and what is sewn together is known with its lengths', () => {
  const [a, b] = two(); expect(edgesOf(a).map((e) => e.name)).toEqual(['free', 's', 'free#2', 'free#3']); expect(edgesOf(b).find((e) => e.name === 's')!.turned).toBe(true)
  const j = joins([a, b]); expect(j).toHaveLength(1); expect(j[0]).toMatchObject({ a: { piece: 'a', edge: 's' }, b: { piece: 'b', edge: 's' } }); expect(j[0].long[0]).toBeCloseTo(0.2); expect(j[0].long[1]).toBeCloseTo(0.2)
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
  const [long, short] = joins([a, b])[0].long; expect(long - short).toBeGreaterThan(0.005)
})
test('the same share of the way means the same place on both edges of a seam, whichever way they are walked', () => {
  const pins = [{ at: 0, by: [0, 0] as Pt }, { at: 1, by: [0.02, 0] as Pt }], [a, b] = alter(two(), [{ piece: 'a', edge: 's', pins }, { piece: 'b', edge: 's', pins }]); expect(a.runs[1].pts.at(-1)![0]).toBeCloseTo(0.22); expect(b.runs[3].pts[0][0]).toBeCloseTo(0.02)
})
test('what is not there cannot be moved, and that is said', () => {
  expect(() => alter(two(), [whole('c', 's', [0, 0])])).toThrow(CannotMove); expect(() => alter(two(), [whole('a', 'x', [0, 0])])).toThrow('a has no edge x')
})

/** How many open edges the sewn cloth has. */
const rims = (g: GarmentMesh) => {
  const once = new Map<string, number>(), T = [...g.front, ...g.back], near = new Map<number, number[]>(); T.forEach((v, c) => { const w = T[c % 3 === 2 ? c - 2 : c + 1], k = v < w ? `${v},${w}` : `${w},${v}`; once.set(k, (once.get(k) ?? 0) + 1) })
  for (const [k, n] of once) if (n === 1) { const [a, b] = k.split(',').map(Number); near.set(a, [...(near.get(a) ?? []), b]); near.set(b, [...(near.get(b) ?? []), a]) }
  let n = 0; const left = new Set(near.keys()); while (left.size) { n++; const todo = [left.values().next().value!]; while (todo.length) { const v = todo.pop()!; if (left.delete(v)) todo.push(...near.get(v)!) } } return n
}
test.each(SLEEVES.map((s) => [s.id, s] as const))('a sleeve cut %s, put on a top drawn with straps, is sewn in all round: neck, hem and two cuffs are open and nothing else', (_, sleeve) => { expect(rims(tailor('top', ORDERS.top.front, mould, { sleeve }))).toBe(4) })
const pair = (edge: string, by: number, middle = false): Move[] => ([1, -1] as const).map((s) => ({ piece: 'bodice.front', edge: edge + s, pins: middle ? [{ at: 0, by: [0, 0] }, { at: 0.45, by: [by * s, 0] }, { at: 1, by: [0, 0] }] : [{ at: 0, by: [by * s, 0] }] }))
test.each([['side', 0.03, false], ['side', -0.03, false], ['side', 0.03, true], ['af', 0.03, true], ['af', -0.03, true]] as const)('a top with sleeves whose front edge %s is moved by %d m is still sewn whole', (edge, by, middle) => {
  const make = (moves: Move[]) => tailor('top', ORDERS.top.front, mould, { sleeve: SLEEVES.find((s) => s.id === 'short'), moves })
  const was = make([]), g = make(pair(edge, by, middle)); expect(g.positions.every(Number.isFinite)).toBe(true); expect(g.pattern!.panels.map((p) => p.key)).toEqual(was.pattern!.panels.map((p) => p.key)); expect(rims(g)).toBe(4); expect(g.pattern!.panels[0].lines).not.toEqual(was.pattern!.panels[0].lines)
})
