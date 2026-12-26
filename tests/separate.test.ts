import { expect, test } from 'vitest'
import { inside } from '../src/core/geom.ts'
import type { Raster } from '../src/core/photo.ts'
import { partInk, partOutlines, separate } from '../src/core/separate.ts'

const W = 100, H = 200
/** A figure in blocks: `top` colour down to `waist`, `low` colour below, two legs from 140. */
const drawing = (waist: number, top: number[], low: number[]): { look: Raster; shape: Uint8Array } => {
  const data = new Uint8ClampedArray(W * H * 4).fill(255), shape = new Uint8Array(W * H)
  for (let y = 10; y < 190; y++) for (let x = 20; x < 80; x++) if (y < 140 || x < 40 || x >= 60) { shape[y * W + x] = 1; data.set([...(y < waist ? top : low), 255], (y * W + x) * 4) }
  return { look: { width: W, height: H, data }, shape }
}
const RED = [220, 40, 40], BLUE = [40, 60, 200]
const lowest = (own: Int8Array, part: number) => Math.floor(own.findLastIndex((v) => v === part) / W)

test('parts meet where the colour changes, wherever the marks are', () => {
  const { look, shape } = drawing(120, RED, BLUE), own = separate(look, shape, [{ part: 3, line: [[50, 20], [50, 24]] }, { part: 2, line: [[50, 130], [50, 132]] }])
  expect(lowest(own, 3)).toBe(119); expect(own[0]).toBe(-1)
})
test('with one colour they meet halfway, and a longer mark moves the line', () => {
  const { look, shape } = drawing(0, RED, RED), at = (end: number) => lowest(separate(look, shape, [{ part: 3, line: [[50, 20], [50, end]] }, { part: 2, line: [[50, 130], [50, 132]] }]), 3)
  expect(at(24)).toBeGreaterThan(70); expect(at(24)).toBeLessThan(90); expect(at(100)).toBeGreaterThan(at(24) + 25)
})
test('a pair of boots is one part with two outlines, and a skirt reaches in under a top', () => {
  const { look, shape } = drawing(0, RED, RED), own = separate(look, shape, [{ part: 3, line: [[50, 20], [50, 60]] }, { part: 2, line: [[50, 80], [50, 135]] }, { part: 5, line: [[30, 145], [30, 180]] }, { part: 5, line: [[70, 145], [70, 180]] }])
  expect(partOutlines(own, W, H, 5)).toHaveLength(2)
  const line = lowest(own, 3), covers = (o: [number, number][]) => inside(o, 50, line - 5)
  expect([covers(partOutlines(own, W, H, 2)[0]), covers(partOutlines(own, W, H, 2, [3], 10)[0])]).toEqual([false, true])
})
test("a part's ink never carries its neighbour's colour", () => {
  const { look, shape } = drawing(100, RED, BLUE), own = separate(look, shape, [{ part: 3, line: [[50, 20], [50, 60]] }, { part: 2, line: [[50, 120], [50, 130]] }])
  const ink = partInk(look, own, W, 2, 12), i = (92 * W + 50) * 4
  expect([ink.data[i + 2] > ink.data[i], ink.data[(60 * W + 50) * 4 + 3]]).toEqual([true, 0])
})
