import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { pagePose, parseBody, snapshot } from '../src/adapters/figure-gltf.ts'
import { area, type Pt } from '../src/core/geom.ts'
import { Mould } from '../src/core/mould.ts'
import { tailor } from '../src/core/pattern.ts'
import { layOut } from '../src/core/pieces.ts'
import { madeOf, PLAIN } from '../src/core/cloth.ts'

const glb = readFileSync('public/body.glb'), body = await parseBody(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length) as ArrayBuffer); pagePose(body); const mould = new Mould(snapshot(body))
const both = (half: Pt[]): Pt[] => [...half, ...half.slice(1, -1).reverse().map(([x, y]): Pt => [-x, y])]
const DRESS = both([[0, 1.504], [0.048, 1.548], [0.08, 1.69], [0.12, 1.679], [0.12, 1.548], [0.136, 1.45], [0.104, 1.264], [0.176, 0.981], [0.272, 0.567], [0, 0.501]])

test('every cut piece of a dress lies flat on the table, whole, as large as it was cut, and none on another', () => {
  const panels = tailor('dress', DRESS, mould).pattern!.panels.filter((p) => p.lines.length), { pieces, w, h } = layOut(panels)
  expect(pieces.map((p) => p.name)).toEqual(panels.map((p) => p.name)); expect(pieces.length).toBeGreaterThan(5); expect(pieces.some((p) => /front/i.test(p.name)) && pieces.some((p) => /back/i.test(p.name))).toBe(true)
  pieces.forEach((p, i) => {
    expect(Math.abs(area(p.lines[0])) / Math.abs(area(panels[i].lines[0]))).toBeCloseTo(1, 2) // drawn smoothly through the same points
    for (const [x, y] of p.lines.flat()) { expect(x).toBeGreaterThanOrEqual(p.x - 2e-3); expect(x).toBeLessThanOrEqual(p.x + p.w + 2e-3); expect(y).toBeGreaterThanOrEqual(p.y - 2e-3); expect(y).toBeLessThanOrEqual(p.y + p.h + 2e-3) }
    expect(p.x).toBeGreaterThan(0); expect(p.y).toBeGreaterThan(0); expect(p.x + p.w).toBeLessThan(w); expect(p.y + p.h).toBeLessThan(h)
    for (const q of pieces.slice(i + 1)) expect(p.x + p.w <= q.x || q.x + q.w <= p.x || p.y + p.h <= q.y || q.y + q.h <= p.y).toBe(true)
  })
  expect(w / h).toBeGreaterThan(0.4); expect(w / h).toBeLessThan(1.1)
})
test('every piece has a name of its own that a change to the edge does not change, and .r is the one where x is positive', () => {
  const a = tailor('dress', DRESS, mould), wider = tailor('dress', DRESS.map(([x, y]): Pt => [x * (y < 1 ? 1.3 : 1), y]), mould), keys = a.pattern!.panels.map((p) => p.key)
  expect(new Set(keys).size).toBe(keys.length); expect(wider.pattern!.panels.map((p) => p.key)).toEqual(keys); expect(keys).toContain('bodice.front'); expect(keys).toContain('skirt.side-front.l')
  const x = keys.map(() => [0, 0]), tri = [...a.front, ...a.back]; a.pattern!.panel.forEach((p, t) => { for (let i = 0; i < 3; i++) { x[p][0] += a.positions[tri[t * 3 + i] * 3]; x[p][1]++ } })
  keys.forEach((k, p) => { if (k.endsWith('.r')) expect(x[p][0] / x[p][1]).toBeGreaterThan(0.01); if (k.endsWith('.l')) expect(x[p][0] / x[p][1]).toBeLessThan(-0.01) })
})
test('a piece is made as its garment, but for what was chosen for it and its twin, or for it alone', () => {
  const made = { ...PLAIN, colour: '#00ff00' }, pieces = { 'skirt.side-front': { colour: '#ff0000' }, 'skirt.side-front.l': { print: 'dot' }, 'bodice.front': {} }
  expect(madeOf(made, undefined, 'skirt.back')).toEqual(made); expect(madeOf(made, pieces, 'bodice.front')).toEqual(made)
  expect(madeOf(made, pieces, 'skirt.side-front.r')).toEqual({ ...made, colour: '#ff0000' }); expect(madeOf(made, pieces, 'skirt.side-front.l')).toEqual({ ...made, colour: '#ff0000', print: 'dot' })
  expect(madeOf({ ...made, cloth: 'satin' }, pieces, 'skirt.side-front.r').cloth).toBe('satin')
})
test('nothing cut, nothing laid out', () => { expect(layOut([{ name: 'Gone', lines: [] }])).toEqual({ pieces: [], w: 0, h: 0 }) })
