import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { draft } from '../src/adapters/draft-freesewing.ts'
import { pagePose, parseBody, snapshot } from '../src/adapters/figure-gltf.ts'
import type { Order } from '../src/core/cutter.ts'
import { finished, type Finished } from '../src/core/finished.ts'
import type { Pt } from '../src/core/geom.ts'
import type { Measured } from '../src/core/measures.ts'
import { house } from '../src/core/pattern.ts'
import { ORDERS } from './cutter-contract.ts'

const b = readFileSync('public/body.glb'), body = await parseBody(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer); pagePose(body)
const cutter = house(snapshot(body), () => draft), BODIES: Record<string, Measured | undefined> = { 'the figure': undefined, small: { bust: 0.8, waist: 0.64, hip: 0.89, floor: 1.0 }, large: { bust: 1.04, waist: 0.88, hip: 1.12, floor: 1.06 } }
const cut = (o: Order, m?: Measured) => finished(cutter.cut({ ...o, body: m }).pattern!), waist = (l: Finished[], r: RegExp) => l.filter((p) => r.test(p.key)).flatMap((p) => p.edges.filter((e) => /^waist(#|$)/.test(e.edge))).reduce((s, e) => s + e.long, 0)
const wide = (o: Order, by: number): Order => ({ ...o, front: o.front.map(([x, y]): Pt => [y < 1.3 ? x * by : x, y]) })

test.each(Object.entries(BODIES))('the skirt of a dress is as wide at the waist as its top, in front and behind, for %s', (_, m) => {
  for (const o of [ORDERS.dress, wide(ORDERS.dress, 1.4), { ...ORDERS.dress, layer: 2 }, { ...ORDERS.dress, made: { front: 'open' } }]) { const l = cut(o, m)
    expect(Math.abs(waist(l, /^skirt\.(front|side-front)/) - waist(l, /^bodice\.front/))).toBeLessThan(0.005); expect(Math.abs(waist(l, /^skirt\.(back|side-back)/) - waist(l, /^bodice\.back/))).toBeLessThan(0.002) }
})
test.each(Object.entries(BODIES))('a skirt by itself goes round the waist of %s with a little ease, however full it is', (_, m) => {
  for (const o of [ORDERS.skirt, wide(ORDERS.skirt, 1.4)]) { const more = waist(cut(o, m), /^skirt/) - (m?.waist ?? cutter.sizes.waist); expect(more).toBeGreaterThan(0.02); expect(more).toBeLessThan(0.065) }
})
test('two edges that are sewn together are equally long, all the way down a skirt', () => {
  for (const o of [ORDERS.dress, ORDERS.skirt, wide(ORDERS.skirt, 1.4)]) { const l = cut(o), seams = l.flatMap((p) => p.edges.filter((e) => e.edge.startsWith('seam')).map((e) => ({ e, to: l.find((q) => q.key === e.to[0].piece)!.edges.find((x) => x.edge === e.to[0].edge)! }))); expect(seams).toHaveLength(12); for (const { e, to } of seams) expect(Math.abs(e.long - to.long), e.edge).toBeLessThan(0.004) }
})
test('no point of the cloth starts out away from the body, also where a front is cut open beside a seam', () => {
  for (const low of [1.15, 0.97, 0.8]) for (const out of [0.15, 0.17, 0.22]) for (const front of ['closed', 'open']) { const half: Pt[] = [[0, 1.5], [0.05, 1.53], [0.075, 1.6], [0.08, 1.69], [0.13, 1.679], [0.125, 1.56], [0.143, 1.42], [0.13, 1.2], [out, low + 0.01], [0, low]]
    const P = cutter.cut({ kind: 'top', front: [...half, ...half.slice(1, -1).reverse().map(([x, y]): Pt => [-x, y])], made: { front } }).positions; expect(Math.max(...P.map(Math.abs)), `${low} ${out} ${front}`).toBeLessThan(1.75) }
})
