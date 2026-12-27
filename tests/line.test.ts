import { expect, test } from 'vitest'
import type { Pt } from '../src/core/geom.ts'
import { closedShapes, openEnds } from '../src/core/line.ts'

const W = 400, H = 600
/** Lines drawn on an empty layer, `wide` pixels across, as strong as `alpha`. */
function draw(lines: Pt[][], wide = 3, alpha = 1) {
  const data = new Uint8ClampedArray(W * H * 4)
  for (const l of lines) for (let i = 0; i + 1 < l.length; i++) for (let t = 0; t <= 1; t += 0.002) for (let y = 0; y < wide; y++) for (let x = 0; x < wide; x++) data[(Math.round(l[i][1] + (l[i + 1][1] - l[i][1]) * t + y) * W + Math.round(l[i][0] + (l[i + 1][0] - l[i][0]) * t + x)) * 4 + 3] = alpha * 255
  return { width: W, height: H, data }
}
const skirt: Pt[] = [[150, 100], [100, 500], [300, 500], [250, 100]], near = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 8
test('a thin, faint line that goes round is a shape', () => { for (const [wide, alpha] of [[3, 1], [1, 1], [1, 0.1]]) expect(closedShapes(draw([[...skirt, skirt[0]]], wide, alpha)), `${wide} ${alpha}`).toHaveLength(1) })
test('an open line shows its two ends and the join between them', () => {
  const page = draw([skirt]); expect(closedShapes(page)).toHaveLength(0)
  const { ends, joins } = openEnds(page); expect(ends).toHaveLength(2); expect(joins).toHaveLength(1); for (const p of [skirt[0], skirt[3]]) expect(ends.some((e) => near(e, p)), `${ends}`).toBe(true)
  expect(closedShapes(draw([skirt, joins[0]]))).toHaveLength(1)
})
test('four strokes that miss each other are joined at every corner', () => {
  const { joins } = openEnds(draw([[[150, 100], [100, 480]], [[80, 500], [280, 500]], [[300, 480], [250, 120]], [[230, 100], [170, 100]]])); expect(joins).toHaveLength(4)
  for (const [a, b] of joins) expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeLessThan(40)
})
test('corners that overshoot are left alone, only the gap is named', () => { const { joins } = openEnds(draw([[[150, 70], [150, 530]], [[120, 500], [330, 500]], [[300, 530], [300, 200]], [[120, 100], [260, 100]]])); expect(joins, JSON.stringify(joins)).toHaveLength(1); expect(joins[0].some((p) => near(p, [300, 200])) && joins[0].some((p) => near(p, [260, 100]))).toBe(true) })
test('a line that no join can make go round only shows where it stops', () => { for (const wide of [1, 2, 3, 6]) { const { ends, joins } = openEnds(draw([[[100, 100], [300, 300]]], wide)); expect(ends, `${wide}: ${ends}`).toHaveLength(2); expect(Math.hypot(ends[0][0] - ends[1][0], ends[0][1] - ends[1][1])).toBeGreaterThan(250); expect(joins).toHaveLength(0) } })
