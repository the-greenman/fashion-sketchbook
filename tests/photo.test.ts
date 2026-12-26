import { expect, test } from 'vitest'
import { inside } from '../src/core/geom.ts'
import { findRegions, flatten, inkMap, touched, type Raster } from '../src/core/photo.ts'
import { smoothInk } from '../src/core/smooth.ts'

/** A page photographed badly: cream paper, a shadow falling off to one side, red hatching with gaps, grey guide lines. */
function photo(): Raster {
  const width = 300, height = 400, data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = (y * width + x) * 4, light = 0.55 + 0.45 * (x / width), red = x > 90 && x < 200 && y > 80 && y < 320 && (x + y) % 5 < 4, guide = x === 250
    const c = red ? [215, 50, 45] : guide ? [205, 205, 200] : [250, 244, 228]
    for (let k = 0; k < 3; k++) data[i + k] = c[k] * light
    data[i + 3] = 255
  }
  return { width, height, data }
}
test('finds the drawing through shadow, hatching and guide lines', () => {
  const flat = flatten(photo()), r = findRegions(inkMap(flat), 300, 400)
  expect(r).toHaveLength(1)
  const [x, y, X, Y] = r[0].box
  for (const [got, want] of [[x, 90], [y, 80], [X, 200], [Y, 320]]) expect(Math.abs(got - want)).toBeLessThan(6)
  const paper = (20 * 300 + 20) * 4; for (let k = 0; k < 3; k++) expect(flat.data[paper + k]).toBeGreaterThan(225)
})
const layer = (f: (x: number, y: number) => number[] | undefined): Raster => {
  const data = new Uint8ClampedArray(200 * 300 * 4); for (let y = 0; y < 300; y++) for (let x = 0; x < 200; x++) { const c = f(x, y); if (c) data.set([...c, 255], (y * 200 + x) * 4) } return { width: 200, height: 300, data }
}
test('a bare outline counts as the shape it encloses, even in white', () => {
  const ring = layer((x, y) => { const d = Math.hypot(x - 100, y - 150); return d > 60 && d < 63 ? [255, 255, 255] : undefined })
  const [r] = findRegions(touched(ring), 200, 300, { fill: true, threshold: 0.35 })
  expect(inside(r.outline, 100, 150)).toBe(true); expect(r.area).toBeGreaterThan(Math.PI * 60 * 60 * 0.95)
})
test('smoothing keeps the areas of colour and loses the strokes', () => {
  const crayon = layer((x, y) => ((x + y) % 6 < 4 && y > 40 && y < 260 ? (x > 70 && x < 130 ? [250, 210, 40] : [40, 90, 200]) : undefined))
  const s = smoothInk(crayon), at = (x: number, y: number) => [...s.data.slice((y * 200 + x) * 4, (y * 200 + x) * 4 + 4)]
  const row = [80, 85, 90, 95, 100, 105, 110].map((x) => at(x, 150).join()); expect(new Set(row).size).toBe(1)
  expect(at(100, 150)[0]).toBeGreaterThan(200); expect(at(30, 150)[2]).toBeGreaterThan(180); expect(at(30, 150)[3]).toBe(255)
})
