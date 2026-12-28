import { readFileSync } from 'node:fs'
import { beforeAll, expect, test } from 'vitest'
import { pagePose, parseBody, snapshot, type Body } from '../src/adapters/figure-gltf.ts'
import * as B from '../src/core/book.ts'
import { PLAIN } from '../src/core/cloth.ts'
import { apply, type Command } from '../src/core/command.ts'
import { EDGES } from '../src/core/detail.ts'
import { raised } from '../src/core/edging.ts'
import { pinned } from '../src/core/edge.ts'
import type { Figure } from '../src/core/figure.ts'
import type { GarmentMesh } from '../src/core/garment.ts'
import { area } from '../src/core/geom.ts'
import { house } from '../src/core/pattern.ts'
import { garment } from '../src/core/reading.ts'
import { ORDERS } from './cutter-contract.ts'

;(globalThis as { self?: unknown }).self ??= globalThis
let body: Body, fig: Figure
beforeAll(async () => { const b = readFileSync('public/body.glb'); body = await parseBody(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer); pagePose(body); fig = snapshot(body) })
const cut = (kind: string, edge?: string, more = {}) => house(fig).cut({ ...ORDERS[kind], ...more, edging: EDGES.find((e) => e.id === edge) })
const low = (g: GarmentMesh) => Math.min(...g.positions.filter((_, i) => i % 3 === 1)), cloth = (g: GarmentMesh) => { const G = g.pattern!.grain; let s = 0; for (let i = 0; i < G.length; i += 6) s += Math.abs(area([[G[i], G[i + 1]], [G[i + 2], G[i + 3]], [G[i + 4], G[i + 5]]])); return s }
/** loops of free edge, and edges that more than two triangles share */
const rims = (g: GarmentMesh) => { const n = new Map<string, number>(), next = new Map<number, number>(), T = [g.front, g.back]; for (const l of T) for (let t = 0; t < l.length; t++) { const a = l[t], b = l[t % 3 === 2 ? t - 2 : t + 1], k = `${Math.min(a, b)},${Math.max(a, b)}`; n.set(k, (n.get(k) ?? 0) + 1) }
  for (const l of T) for (let t = 0; t < l.length; t++) { const a = l[t], b = l[t % 3 === 2 ? t - 2 : t + 1]; if (n.get(`${Math.min(a, b)},${Math.max(a, b)}`) === 1) next.set(a, b) } let loops = 0; while (next.size) { let v = next.keys().next().value!; loops++; while (next.has(v)) { const w = next.get(v)!; next.delete(v); v = w } } return { loops, bad: [...n.values()].filter((v) => v > 2).length } }

test.each(Object.keys(ORDERS).flatMap((k) => EDGES.map((e) => [k, e.id] as const)))('%s, %s: the hem is cut, its tips reach where it was drawn, and the cloth stays whole', async (kind, edge) => {
  const plain = cut(kind), g = cut(kind, edge), a = rims(plain), b = rims(g)
  expect(b).toEqual(a); expect(g.positions.every(Number.isFinite)).toBe(true)
  expect(Math.abs(low(g) - low(plain))).toBeLessThan(0.015)
  expect(cloth(g)).toBeLessThan(cloth(plain) * 1.03); expect(cloth(g)).toBeGreaterThan(cloth(plain) * 0.8)
  for (const p of g.pattern!.panels) expect(p.lines.length, p.key).toBe(plain.pattern!.panels.find((q) => q.key === p.key)!.lines.length)
})

const WORLD = { fits: () => true, pieces: () => [], edges: () => ({ edges: [], unmoved: {} }) } as unknown as Parameters<typeof apply>[2]
const started = (kind = 'skirt') => { const s = B.addSheet(B.emptyBook<string>(), 'i', 'l'), g = B.addGarment(s.book, s.id, kind as 'skirt', pinned(ORDERS[kind].front, kind as 'skirt'), PLAIN, 'f', 'b'); return { id: g.id, book: B.cutPattern(g.book, g.id, g.book.garments[0].tries[0].id) } }
const run = (b: B.Book<string>, c: object, by?: 'assistant', w = WORLD) => { const next = apply(b, { do: 'edge_hem', garment: b.garments[0].id, ...c } as unknown as Command, w, by); return by ? B.signed(next, b) : next }, hem = (b: B.Book<string>) => b.garments[0].cut!.edging
const why = (f: () => unknown) => { try { f() } catch (e) { return (e as Error).message } return 'nothing refused' }

test('the hem is sewn as much higher as it is cut deep, with a little cloth left between the teeth', () => { expect(raised()).toBe(0); for (const e of EDGES) { expect(raised(e)).toBeGreaterThan(e.deep); expect(raised(e)).toBeLessThan(e.deep + 0.01) } })
test('a hem is cut from the library, made wider, and made plain again; the same again changes nothing', () => {
  const { book } = started(), a = run(book, { edge: 'sawtooth' }), saw = EDGES.find((e) => e.id === 'sawtooth')!
  expect(hem(a)).toEqual({ name: saw.name, wide: saw.wide, deep: saw.deep, line: saw.line }); expect(run(a, { edge: 'sawtooth' })).toBe(a)
  expect(hem(run(a, { wide: 0.08 }))).toMatchObject({ name: saw.name, wide: 0.08, deep: saw.deep }); const off = run(a, { edge: 'plain' }); expect('edging' in off.garments[0].cut!).toBe(false); expect(run(off, { edge: 'plain' })).toBe(off)
  expect(garment(a, a.garments[0].id, WORLD)).toMatchObject({ pattern: { hem: { name: saw.name } } })
})
test('an assistant makes one of its own: it is signed, and stays when the pattern is cut again and after it is kept', async () => {
  const { book } = started(), a = run(book, { name: 'Waves', wide: 0.06, deep: 0.03, line: '[[0,0],[30,100],[100,0]]' }, 'assistant'); expect(hem(a)).toMatchObject({ name: 'Waves', by: 'assistant', line: [[0, 0], [30, 100], [100, 0]] }); expect(a.garments[0].cut!.by).toBeUndefined()
  expect(hem(run(a, { wide: 0.1 }))!.by).toBeUndefined() // you changed it, so it is yours
  const again = B.cutPattern(a, a.garments[0].id, a.garments[0].tries[0].id); expect(hem(again)).toEqual(hem(a))
  const down = JSON.parse(JSON.stringify(await B.saved(a, async (x) => x))), back = (await B.opened<string>(down, async (x) => x))!; expect(hem(back)).toEqual(hem(a))
  down.garments[0].cut.edging.line = [[0, 0]]; expect(hem((await B.opened<string>(down, async (x) => x))!)).toBeUndefined() // one that cannot be read is plain
})
test('a hem is cut into a shape or turned up, never both, whichever comes first', () => {
  const { book, id } = started('trousers'), turn = (b: B.Book<string>, choice = 'turned') => apply(b, { do: 'make', garment: id, making: 'hems', choice } as Command, WORLD)
  expect(why(() => turn(run(book, { edge: 'sawtooth' })))).toContain('plain first'); expect(why(() => run(turn(book), { edge: 'sawtooth' }))).toContain('plain first')
  expect(hem(run(turn(turn(book), 'plain'), { edge: 'sawtooth' }))!.name).toBe('Sawtooth'); expect(turn(run(run(book, { edge: 'sawtooth' }), { edge: 'plain' })).garments[0].makings).toEqual({ hems: 'turned' })
})
test('what cannot be cut is refused in words', () => {
  const { book } = started(), s = B.addSheet(B.emptyBook<string>(), 'i', 'l'), bare = B.addGarment(s.book, s.id, 'skirt', pinned(ORDERS.skirt.front, 'skirt'), PLAIN, 'f', 'b').book
  expect(why(() => run(book, { edge: 'zigzag' }))).toContain('sawtooth'); expect(why(() => run(book, { wide: 0.1 }))).toContain('plain'); expect(why(() => run(book, { line: 'teeth' }))).toContain('JSON'); expect(why(() => run(book, { line: '[[0,0],[60,100],[50,50],[100,0]]' }))).not.toBe('nothing refused')
  expect(why(() => run(book, { edge: 'sawtooth', deep: 3 }))).not.toBe('nothing refused'); expect(why(() => run(bare, { edge: 'sawtooth' }))).not.toBe('nothing refused'); expect(why(() => run(book, { edge: 'sawtooth' }, undefined, { ...WORLD, fits: () => false }))).toContain('deep')
})
