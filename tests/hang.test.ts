import { readFileSync } from 'node:fs'
import { beforeAll, expect, test } from 'vitest'
import { pagePose, parseBody, snapshot } from '../src/adapters/figure-gltf.ts'
import { mcp } from '../src/adapters/mcp.ts'
import { createJoltSim, joltSimNow } from '../src/adapters/sim-jolt.ts'
import { Walker } from '../src/adapters/walker.ts'
import * as B from '../src/core/book.ts'
import { CLOTHS, PLAIN } from '../src/core/cloth.ts'
import { Workroom } from '../src/core/cutter.ts'
import { deskOf } from '../src/core/desk.ts'
import { pinned } from '../src/core/edge.ts'
import type { Figure } from '../src/core/figure.ts'
import { hang, measure, noticed, places, type Fitting } from '../src/core/hang.ts'
import { house } from '../src/core/pattern.ts'
import { Session } from '../src/core/session.ts'
import { ORDERS } from './cutter-contract.ts'

;(globalThis as { self?: unknown }).self ??= globalThis
let fig: Figure, M: Float32Array
const cotton = CLOTHS.find((c) => c.id === 'cotton')!.fabric, fit = (kind: string) => { const sim = joltSimNow(fig, M)!; try { return hang(sim, house(fig).cut(ORDERS[kind]), cotton, undefined, M, fig) } finally { sim.dispose() } }
beforeAll(async () => { const b = readFileSync('public/body.glb'), body = await parseBody(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer); pagePose(body); fig = snapshot(body); const w = new Walker(body); w.update(0); M = w.matrices().slice(); (await createJoltSim(fig, M)).dispose() })
const level = (f: Pick<Fitting, 'levels'>, at: string, half?: string) => f.levels.find((l) => l.at === at && l.half === half)!

test('the tape finds the waist, the hips and the chest of the figure', () => {
  const p = places(fig), y = Object.fromEntries(p.list); expect(y.chest).toBeGreaterThan(y.waist); expect(y.waist).toBeGreaterThan(y.hips); expect(y.hips).toBeGreaterThan(y.knees)
  expect(Math.abs(y.waist - 1.37)).toBeLessThan(0.03)
})
test('a skirt goes round the hips with room to spare, is not pulled, and falls in folds at the knees', () => {
  const f = fit('skirt'), hips = level(f, 'hips'); expect(hips.cut).toBeGreaterThan(hips.body); expect(hips.hung / hips.cut).toBeCloseTo(1, 1); expect(level(f, 'chest')).toBeUndefined()
  for (const p of f.pieces) { expect(p.across.by, p.key).toBeLessThan(0.08); expect(p.down.by, p.key).toBeLessThan(0.08) } expect(noticed(f).join(' ')).toMatch(/knees it falls in folds/); expect(noticed(f).join(' ')).not.toMatch(/too little|slid/)
  expect(Math.abs(f.slipped!)).toBeLessThan(0.025)
})
test('a top settles without being pulled, and whether it would stay up is not said', () => {
  const f = fit('top'); for (const p of f.pieces) { expect(p.across.by, p.key).toBeLessThan(0.1); expect(p.down.by, p.key).toBeLessThan(0.1) } expect(f.slipped).toBeUndefined(); expect(level(f, 'chest').cut).toBeGreaterThan(level(f, 'chest').body)
})
test('the bodice is drafted for the length of this figure, from the shoulder over the bust to the waist', () => {
  const { measurements: m, hpsY, waistY } = JSON.parse(readFileSync('src/library/blocks/bodice.json', 'utf8')); expect(m.hpsToWaistFront / 1000).toBeGreaterThan(hpsY - waistY + 0.05); expect(m.hpsToWaistFront).toBeGreaterThan(m.hpsToWaistBack) // it goes over the bust: a tape on the skin says 43
})
test('each leg of a pair of trousers has a tape of its own, the two alike, and its hem on every side', () => {
  const f = fit('trousers'), r = level(f, 'knees', 'right'), l = level(f, 'knees', 'left'); expect(r.cut).toBeCloseTo(l.cut, 2); expect(r.body).toBeCloseTo(l.body, 2); expect(r.cut).toBeGreaterThan(r.body); expect(r.open).toBeUndefined()
  const h = Object.values(f.hem); expect(Math.max(...h) - Math.min(...h)).toBeLessThan(0.03)
})
test('cloth that was cut too small is told as too little and as pulled, where it is, and cloth that is not is not', () => {
  const g = house(fig).cut(ORDERS.skirt), as = (k: number) => { const G = g.pattern!.grain.map((v, i) => (i % 2 ? v : v * k)); return { ...measure({ ...g, pattern: { ...g.pattern!, grain: G } }, g.positions, fig), still: true } }
  const small = noticed(as(0.7)).join('\n'); expect(small).toMatch(/hips the cloth was cut .* too little/); expect(small).toMatch(/pulled \d+% longer than it was cut, across/); expect(noticed(as(1)).join('\n')).not.toMatch(/too little/)
})
test('a garment that slid, a crooked hem, a gathered seam and one that was still moving are each said', () => {
  const f: Fitting = { levels: [], pieces: [], seams: [{ a: 'sleeve', b: 'bodice.front', long: [0.5, 0.3] }, { a: 'x', b: 'y', long: [0.3, 0.302] }], slipped: 0.06, hem: { front: 0.5, back: 0.6, left: 0.5, right: 0.5 }, hemCut: 0.6, still: false }, n = noticed(f)
  expect(n).toHaveLength(4); expect(n[0]).toContain('sleeve has 20 cm more edge than bodice.front'); expect(n[1]).toContain('slid down 6 cm'); expect(n[2]).toContain('not level'); expect(n[3]).toContain('moving')
})
test('an assistant tries a garment on by its id, and is told in words when it cannot', () => {
  const a = B.addSheet(B.emptyBook<unknown>(), 'ink', 'lines'), d = B.addGarment(a.book, a.id, 'skirt', pinned(ORDERS.skirt.front, 'skirt'), PLAIN, 'f', 'b'), room = new Workroom(house(fig)), s = new Session(d.book, room.world)
  const desk = deskOf(s, { tryOn: (g) => { const sim = joltSimNow(fig, M)!; try { return hang(sim, room.made(g.cut!), cotton, undefined, M, fig) } finally { sim.dispose() } } }), door = mcp(desk)
  const call = (garment: string) => JSON.parse(door.handle(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'try_on', arguments: { garment } } }))!).result
  expect(call(d.id)).toMatchObject({ isError: true }); expect(call(d.id).content[0].text).toContain('no pattern'); expect(call('zz').content[0].text).toContain('no garment'); s.run({ do: 'cut_pattern', garment: d.id }); const was = s.book
  const told = JSON.parse(call(d.id).content[0].text); expect(told.name).toBe('Skirt 1'); expect(told.noticed.length).toBeGreaterThan(0); expect(told.round.map((l: { at: string }) => l.at)).toContain('hips'); expect(s.book).toBe(was) // nothing changed
  expect(desk.says).toContain('try_on'); expect(deskOf(s).tools().map((t) => t.name)).not.toContain('try_on') // no figure, no fitting
})
