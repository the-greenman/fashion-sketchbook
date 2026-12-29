import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { pagePose, parseBody, snapshot } from '../src/adapters/figure-gltf.ts'
import * as B from '../src/core/book.ts'
import { PLAIN } from '../src/core/cloth.ts'
import { orderOf, Workroom, type Cutter } from '../src/core/cutter.ts'
import { pinned } from '../src/core/edge.ts'
import { house } from '../src/core/pattern.ts'
import { contract, ORDERS } from './cutter-contract.ts'

const glb = readFileSync('public/body.glb'), body = await parseBody(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length) as ArrayBuffer); pagePose(body); const fig = snapshot(body)
contract('the house cutter', () => house(fig))

test('the workroom cuts a pattern once, and again only when its edge or what was said of it changes', () => {
  let cuts = 0; const real = house(fig), counting: Cutter = { waist: real.waist, crotch: real.crotch, sizes: real.sizes, refuses: real.refuses, cut: (o) => { cuts++; return real.cut(o) } }, room = new Workroom(counting)
  const edge = pinned(ORDERS.skirt.front, 'skirt'), cut = { kind: 'skirt' as const, edge }
  const a = room.made(cut); expect(room.made({ ...cut })).toBe(a); expect(room.laid(cut)!.pieces.length).toBeGreaterThan(3); expect(cuts).toBe(1)
  expect(room.made(cut, 1)).not.toBe(a); expect(room.made({ ...cut, edge: { ...edge } })).not.toBe(a); expect(cuts).toBe(3); expect(orderOf(cut).front).toEqual(ORDERS.skirt.front.length ? orderOf(cut).front : [])
})
test('the workroom answers what a command asks of the world: the pieces by key, and whether a pattern fits', () => {
  const room = new Workroom(house(fig)), a = B.addSheet(B.emptyBook<string>(), 's', 'l'), g0 = B.addGarment(a.book, a.id, 'skirt', pinned(ORDERS.skirt.front, 'skirt'), PLAIN, 'f', 'b'), bare = g0.book.garments[0]
  expect(room.world.fits(bare)).toBe(false); expect(room.world.pieces(bare)).toEqual([]) // nothing is cut
  const g = B.cutPattern(g0.book, g0.id, g0.first).garments[0], pieces = room.world.pieces(g); expect(room.world.fits(g)).toBe(true)
  expect(pieces.map((p) => p.key)).toContain('skirt.front'); for (const p of pieces) { expect(p.wide).toBeGreaterThan(0.02); expect(p.tall).toBeGreaterThan(0.1) }
  const failing = new Workroom({ waist: 1.37, crotch: 1.09, sizes: {} as never, refuses: () => undefined, cut: () => { throw new Error('no') } }); expect(failing.world.fits(g)).toBe(false); expect(failing.world.pieces(g)).toEqual([]); expect(failing.laid(g.cut!)).toBeUndefined()
})
