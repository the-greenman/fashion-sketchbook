import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { figureIn, pagePose, parseBody, snapshot } from '../src/adapters/figure-gltf.ts'
import { PAGE } from '../src/core/figure.ts'
import { inside } from '../src/core/geom.ts'
import { silhouette } from '../src/core/photo.ts'
import { POSES } from '../src/core/pose.ts'
import { formLines } from '../src/core/relief.ts'

const glb = readFileSync('public/body.glb'), body = await parseBody(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length) as ArrayBuffer); pagePose(body); const fig = snapshot(body)
const W = 512, at = (x: number, y: number) => Math.round((PAGE.y0 + PAGE.h - y) * (W / PAGE.w)) * W + Math.round((x - PAGE.x0) * (W / PAGE.w))
/** how much is drawn in a box of the page, in metres: [firm lines, anything at all] */
const drawn = (r: { data: Uint8ClampedArray }, x0: number, x1: number, y0: number, y1: number) => { let firm = 0, any = 0; for (let y = y0; y < y1; y += 0.003) for (let x = x0; x < x1; x += 0.003) { const a = r.data[at(x, y) * 4 + 3]; if (a > 150) firm++; if (a > 20) any++ } return [firm, any] }

test('form lines lie inside the outline, and the bare page has none', () => {
  const r = formLines(fig, false, W), o = silhouette(fig); let out = 0, on = 0
  for (let n = 0; n < W * r.height; n++) if (r.data[n * 4 + 3] > 20) { on++; if (!inside(o, PAGE.x0 + ((n % W) + 0.5) / (W / PAGE.w), PAGE.y0 + PAGE.h - (Math.floor(n / W) + 0.5) / (W / PAGE.w))) out++ }
  expect(on).toBeGreaterThan(2000); expect(out / on).toBeLessThan(0.02); expect(drawn(r, 0.5, 0.7, 1.9, 2.1)).toEqual([0, 0])
})
test('an arm across the trunk gets a firm line that the straight figure does not have', () => {
  const hands = formLines(figureIn(body, POSES.find((p) => p.id === 'hands')!.pose!), false, W), straight = formLines(fig, false, W)
  expect(drawn(hands, -0.2, 0.2, 1.1, 1.45)[0]).toBeGreaterThan(drawn(straight, -0.2, 0.2, 1.1, 1.45)[0] + 60)
})
test('front and back are two drawings: eyes and mouth are firm lines on the front only', () => {
  const front = formLines(fig, false, W), behind = formLines(fig, true, W), face = [-0.05, 0.05, 1.82, 1.98] as const
  expect(drawn(front, ...face)[0]).toBeGreaterThan(drawn(behind, ...face)[0] + 20)
})
test.runIf(process.env.OUT)('a look at it', async () => {
  const { writeFileSync } = await import('node:fs'); const t0 = performance.now()
  for (const p of POSES) for (const back of [false, true]) { const r = formLines(p.pose ? figureIn(body, p.pose) : fig, back, 1024); writeFileSync(`${process.env.OUT}/${p.id}-${back ? 'back' : 'front'}.rgba`, r.data); writeFileSync(`${process.env.OUT}/${p.id}-outline.json`, JSON.stringify(silhouette(p.pose ? figureIn(body, p.pose) : fig))) }
  writeFileSync(`${process.env.OUT}/ms.txt`, String((performance.now() - t0) / 8))
})
