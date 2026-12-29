import { readFileSync } from 'node:fs'
import { afterEach, expect, test, vi } from 'vitest'
import { pagePose, parseBody, snapshot } from '../src/adapters/figure-gltf.ts'
import { LIBRARY, readLibrary } from '../src/core/library.ts'
import { ORDERS } from './cutter-contract.ts'

const shelf = (n: string) => JSON.parse(readFileSync(`src/library/${n}.json`, 'utf8'))
const raw = () => Object.fromEntries(Object.keys(LIBRARY).map((k) => [k, shelf(k)])) as Record<keyof typeof LIBRARY, Record<string, unknown>[]>
/** the library with one entry changed */
const but = (n: keyof typeof LIBRARY, id: string, more: object) => { const r = raw(); r[n] = r[n].map((x) => (x.id === id ? { ...x, ...more } : x)); return () => readLibrary(r) }
afterEach(() => { vi.doUnmock('../src/library/kinds.json'); vi.resetModules() })

test('every shelf of the library is read whole, and in the order it is written', () => {
  for (const [k, l] of Object.entries(raw())) expect(LIBRARY[k as keyof typeof LIBRARY].map((x) => x.id), k).toEqual(l.map((x) => x.id))
})
test('an entry that is wrong is refused in words that name it', () => {
  expect(but('kinds', 'skirt', { makings: ['waist', 'ruffle'] })).toThrow('kinds, skirt: there is no making called ruffle.')
  expect(but('kinds', 'coat', { offered: 5 })).toThrow('kinds, coat: it is offered to be cut')
  expect(but('kinds', 'top', { offered: 2 })).toThrow('two of them are offered at the same place')
  expect(but('kinds', 'skirt', { measures: ['height'] })).toThrow('what is cut has measurements, of bust')
  expect(but('kinds', 'skirt', { blocks: ['kimono'] })).toThrow('the blocks are bodice, skirt, trousers')
  expect(but('kinds', 'skirt', { bocks: [] })).toThrow('nothing is called bocks')
  expect(but('hems', 'curved', { pins: [[0.6]] })).toThrow('hems, curved: each pin')
  expect(but('sleeves', 'bell', { width: [[0.5, 1], [0.2, 1]] })).toThrow('sleeves, bell: its width')
  expect(but('cloths', 'denim', { fabric: { weight: 0.4, stretch: 3, stiffness: 0, life: 0 } })).toThrow('cloths, denim: its fabric')
  expect(but('prints', 'dot', { marks: [{ shape: 'star' }] })).toThrow('prints, dot: mark 1: its shape')
  expect(but('poses', 'hand', { pose: { hips: 1 } })).toThrow('poses, hand: a pose says')
  expect(but('makings', 'slit', { id: 'vent' })).toThrow('makings, vent: there are two of them')
  expect(() => readLibrary({ ...raw(), cloths: undefined })).toThrow('The library has no cloths.')
})
test('a new kind of garment is an entry and no code: it is offered, dressed with its makings, and cut', async () => {
  const kinds = [...shelf('kinds'), { id: 'tunic', name: 'Tunic', many: 'Tunics', a: 'A tunic', this: 'this tunic', offered: 5, blocks: ['bodice', 'skirt'], measures: ['bust'], makings: ['front', 'slit'], shapes: ['neck'] }]
  vi.resetModules(); vi.doMock('../src/library/kinds.json', () => ({ default: kinds }))
  const { CUT, makingsFor } = await import('../src/core/kind.ts'), { house } = await import('../src/core/pattern.ts'), { forms } = await import('../src/core/command.ts')
  expect(CUT.at(-1)).toBe('tunic'); expect(makingsFor('tunic').map((m) => m.id)).toEqual(['front', 'slit'])
  expect(forms().find((f) => f.name === 'call_it')!.inputSchema.properties.kind.enum).toContain('tunic') // an assistant is offered it too
  const b = readFileSync('public/body.glb'), body = await parseBody(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer); pagePose(body)
  const cutter = house(snapshot(body)), order = { ...ORDERS.dress, kind: 'tunic' }; expect(cutter.refuses(order)).toBeUndefined()
  expect(cutter.cut(order).pattern!.panels.map((p) => p.key)).toEqual(cutter.cut(ORDERS.dress).pattern!.panels.map((p) => p.key))
})
