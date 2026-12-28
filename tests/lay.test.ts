import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { pagePose, parseBody, snapshot } from '../src/adapters/figure-gltf.ts'
import type { Seam } from '../src/core/book.ts'
import { twins } from '../src/core/cloth.ts'
import type { Pt } from '../src/core/geom.ts'
import { CannotLay, layLine, viewOf } from '../src/core/lay.ts'
import { Mould } from '../src/core/mould.ts'
import { house, tailor } from '../src/core/pattern.ts'
import { sew, threads, type Panel, type Sewn } from '../src/core/sew.ts'

const glb = readFileSync('public/body.glb'), body = await parseBody(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length) as ArrayBuffer); pagePose(body)
const fig = snapshot(body), mould = new Mould(fig)
const both = (h: Pt[]): Pt[] => [...h, ...h.toReversed().filter(([x]) => x > 0).map(([x, y]): Pt => [-x, y])]
const DRESS = both([[0, 1.504], [0.048, 1.548], [0.08, 1.69], [0.12, 1.679], [0.12, 1.548], [0.136, 1.45], [0.104, 1.37], [0.176, 0.981], [0.272, 0.567], [0, 0.501]])
const seam = (id: string, line: Pt[], side: Seam['side'] = 'front'): Seam => ({ id, side, line }), keys = (s: Seam[]) => tailor('dress', DRESS, mould, { seams: s }).pattern!
const LEVEL: Pt[] = [[-0.33, 0.85], [0.33, 0.85]], SLANT: Pt[] = [[-0.3, 0.66], [0.24, 1.08]]

/** One square piece, flat on the page, facing the reader. */
const SQUARE: Panel = { key: 'sq', name: 'Square', side: 'front', runs: [{ pts: ([[0, 0], [0.2, 0], [0.2, 0.2], [0, 0.2]] as Pt[]).flatMap(([x, y], i, l): Pt[] => { const [u, v] = l[(i + 1) % 4]; return Array.from({ length: 10 }, (_, k): Pt => [x + ((u - x) * k) / 10, y + ((v - y) * k) / 10]) }) }], place: (p) => [p[0], p[1], 0] }

test('a line drawn on a sewn piece is found on the flat, carried to its rim, and cuts it into two parts that share the line', () => {
  const plain = sew([SQUARE], 0.02), view = viewOf(plain); expect(view.seen([0.1, 0.1])!.flat[0]).toBeCloseTo(0.1); expect(view.seen([0.5, 0.5])).toBeUndefined(); expect(viewOf(plain, true).seen([0.1, 0.1])).toBeUndefined() // from behind it faces away
  const laid = layLine(plain, [[0.01, 0.1], [0.19, 0.1]], 's', { h: 0.02 }); expect(laid.cuts.length).toBe(1); expect(laid.cuts[0].line[0][0]).toBeCloseTo(0); expect(laid.cuts[0].line.at(-1)![0]).toBeCloseTo(0.2)
  const cut = sew([SQUARE], 0.02, laid.cuts); expect(cut.panels.map((p) => [p.key, p.name])).toEqual([['sq/s.a', 'Square, part 1'], ['sq/s.b', 'Square, part 2']]); expect(cut.pos.length).toBeGreaterThan(plain.pos.length - 30)
  for (let t = 0; t < cut.panel.length; t++) { const y = (cut.flat[t * 3][1] + cut.flat[t * 3 + 1][1] + cut.flat[t * 3 + 2][1]) / 3; expect(y > 0.1).toBe(cut.panels[cut.panel[t]].key.endsWith(cut.panels[cut.panel.find((_, k) => cut.flat[k * 3][1] > 0.15)!].key.slice(-1))) } // each triangle is wholly on one side
  expect(() => layLine(plain, [[0.01, 0.1], [0.1, 0.1]], 's', { h: 0.02 })).toThrow(CannotLay); expect(() => layLine(plain, [[0.5, 0.5], [0.6, 0.5]], 's')).toThrow('not on the cloth')
})
test('I48: a seam of your own cuts the pieces it crosses on the side it was drawn, and leaves the rest and the edge as they were', () => {
  const plain = keys([]), level = keys([seam('s1', LEVEL)]), parts = level.panels.filter((p) => p.key.includes('/s1.')), whole = level.panels.filter((p) => !p.key.includes('/'))
  expect(level.unlaid).toBeUndefined(); expect(parts.length).toBeGreaterThan(3); expect(parts.every((p) => p.key.startsWith('skirt') && !p.key.includes('back'))).toBe(true); expect(whole.some((p) => p.key.includes('back'))).toBe(true)
  expect(new Set(parts.map((p) => p.key.replace(/\/s1\.[ab]$/, ''))).size * 2).toBe(parts.length) // every piece crossed is two parts
  expect(parts.some((p) => /\.l\/s1\.a$/.test(p.key) && twins(p.key) === p.key.replace('.l/', '/'))).toBe(true) // a left part and its right twin are still twins
  expect(level.seams.length).toBeGreaterThan(plain.seams.length + 10)
  const behind = keys([seam('s1', LEVEL, 'back')]); expect(behind.unlaid).toBeUndefined(); expect(behind.panels.filter((p) => p.key.includes('/s1.')).every((p) => p.key.includes('back'))).toBe(true)
  const two = keys([seam('s1', LEVEL), seam('s2', [[-0.33, 0.7], [0.33, 0.7]])]); expect(two.unlaid).toBeUndefined(); expect(two.panels.filter((p) => p.key.includes('/s1.') && p.key.includes('/s2.')).map((p) => p.name).some((n) => n.endsWith('part 3'))).toBe(true)
  expect(keys([seam('s1', LEVEL), seam('s2', SLANT)]).unlaid!.s2).toContain('cannot cross')
})
test('a seam that cannot be laid is left out, and why is said', () => {
  const p = keys([seam('ok', LEVEL), seam('short', [[-0.33, 0.8], [0.02, 0.8]]), seam('off', [[0.3, 0.3], [0.4, 0.35]])])
  expect(Object.keys(p.unlaid!).sort()).toEqual(['off', 'short']); expect(p.unlaid!.short).toContain('stops in the middle'); expect(p.unlaid!.off).toContain('not on the cloth'); expect(p.panels.some((x) => x.key.includes('/ok.'))).toBe(true)
  expect(house(fig).cut({ kind: 'trousers', front: both([[0, 1.1], [0.16, 1.1], [0.19, 0.2], [0.06, 0.2], [0.02, 0.78], [0, 0.78]]), seams: [seam('s', LEVEL)] }).pattern!.unlaid!.s).toContain('Trousers')
})

test('a seam is as long as its shorter side, and an edge drawn in is shorter than it was cut', () => {
  // two squares of cloth sewn along one edge; the second was cut twice as long there. The first square's free edge is drawn in to half.
  const place = (): [number, number, number] => [0, 0, 0], sq = (w: number, drawn?: number): Panel => ({ key: 'p' + w, name: 'P', side: 'front', place, runs: [{ pts: [[0, 0], [w, 0]] }, { pts: [[w, 0], [w, 1]] }, { pts: [[w, 1], [0, 1]], ...(drawn && { drawn }) }, { pts: [[0, 1], [0, 0]] }] })
  const s: Sewn = { pos: Array(18).fill(0), panels: [sq(1, 0.5), sq(2)], seams: [], panel: [0, 0, 1, 1], tri: [0, 1, 2, 0, 2, 3, 1, 0, 4, 1, 4, 5],
    flat: [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1], [2, 0], [0, 0], [0, 1], [2, 0], [0, 1], [2, 1]] }, rest = threads(s)
  expect(rest(0, 1)).toBeCloseTo(1); expect(rest(4, 5)).toBeCloseTo(2) // sewn: 1 on one piece, 2 on the other. Free: as cut
  expect(rest(2, 3)).toBeCloseTo(0.5); expect(rest(1, 2)).toBeCloseTo(1); expect(rest(0, 2)).toBeCloseTo(Math.SQRT2) // only the free edge of the run is drawn in
})
