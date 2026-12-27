import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { figureIn, pagePose, parseBody, snapshot } from '../src/adapters/figure-gltf.ts'
import { inside, length, type Pt } from '../src/core/geom.ts'
import { silhouette } from '../src/core/photo.ts'
import { POSES } from '../src/core/pose.ts'
import { formLines } from '../src/core/relief.ts'

const glb = readFileSync('public/body.glb'), body = await parseBody(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length) as ArrayBuffer); pagePose(body); const fig = snapshot(body)
/** how much line there is in a box of the page, in metres */
const drawn = (lines: Pt[][], x0: number, x1: number, y0: number, y1: number) => lines.reduce((s, l) => s + length(l) * (l.filter(([x, y]) => x > x0 && x < x1 && y > y0 && y < y1).length / l.length), 0)
const TRUNK = [-0.2, 0.2, 1.0, 1.5] as const, HEAD = [-0.07, 0.07, 1.83, 2.0] as const, BUST = [-0.15, 0.15, 1.44, 1.6] as const

test('form lines are lines inside the outline, and the face is left bare', () => {
  const lines = formLines(fig), o = silhouette(fig), pts = lines.flat()
  expect(lines.length).toBeGreaterThan(4); expect(lines.length).toBeLessThan(80); for (const l of lines) expect(length(l)).toBeGreaterThanOrEqual(0.02)
  expect(pts.filter(([x, y]) => !inside(o, x, y)).length / pts.length).toBeLessThan(0.03); expect(drawn(lines, ...HEAD)).toBe(0)
})
test('arms across the trunk are drawn, which the straight figure does not have', () => {
  expect(drawn(formLines(figureIn(body, POSES.find((p) => p.id === 'hands')!.pose!)), ...TRUNK)).toBeGreaterThan(drawn(formLines(fig), ...TRUNK) + 0.15)
})
test('front and back are two drawings: the line under the bust is on the front only', () => {
  expect(drawn(formLines(fig), ...BUST)).toBeGreaterThan(drawn(formLines(fig, true), ...BUST) + 0.05)
})
test.runIf(process.env.OUT)('a look at it', async () => {
  const { writeFileSync } = await import('node:fs'); const t0 = performance.now(), all: Record<string, unknown> = {}
  for (const p of POSES) { const f = p.pose ? figureIn(body, p.pose) : fig; all[p.id] = { outline: silhouette(f), front: formLines(f), back: formLines(f, true) } }
  writeFileSync(`${process.env.OUT}/lines.json`, JSON.stringify(all)); writeFileSync(`${process.env.OUT}/ms.txt`, String((performance.now() - t0) / 8))
})
