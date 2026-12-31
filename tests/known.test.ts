import { expect, test } from 'vitest'
import * as B from '../src/core/book.ts'
import type { Pt } from '../src/core/geom.ts'
import { enough, HIGH, MOST, pictured, recall, shows, traced, WIDE, type Known, type Traces } from '../src/core/known.ts'
import { JOINTS, type Joints } from '../src/core/register.ts'

/** made-up printed figures, as lines through points: a head they share, a body, arms and legs of their own */
const ring = (cx: number, cy: number, a: number, b: number): Pt[] => Array.from({ length: 25 }, (_, i) => [cx + a * Math.cos((i * Math.PI) / 12), cy + b * Math.sin((i * Math.PI) / 12)])
const HEAD = [ring(52, 35, 9, 13), [[47, 48], [46, 56], [34, 62]], [[57, 48], [58, 56], [70, 62]]] as Pt[][]
const HIPPY: Pt[][] = [...HEAD, [[34, 62], [22, 90], [38, 112]], [[70, 62], [74, 95], [73, 130]], [[38, 70], [43, 95], [36, 120], [40, 170], [41, 215], [38, 250]], [[66, 70], [61, 95], [68, 120], [66, 170], [72, 215], [80, 250]], [[52, 130], [50, 170], [48, 250]], [[52, 130], [58, 170], [70, 250]]]
const STRAIGHT: Pt[][] = [...HEAD, [[34, 62], [30, 95], [29, 135]], [[70, 62], [74, 95], [75, 135]], [[38, 70], [42, 95], [37, 122], [44, 170], [45, 215], [47, 255]], [[66, 70], [62, 95], [67, 122], [60, 170], [59, 215], [57, 255]], [[52, 130], [51, 190], [52, 255]]]
/** a photo of one: moved, sized and slanted a little, with part of it hidden under a drawing, and perhaps smudges */
function seen(lines: Pt[][], { by = [1, 0, 0, 0, 1, 0], over = [0, 0, 0, 0], smudges = 0 }: { by?: number[]; over?: number[]; smudges?: number } = {}): Traces {
  const line = new Uint8Array(WIDE * HIGH), hidden = new Uint8Array(WIDE * HIGH), [a, b, c, d, e, f] = by, dot = (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y); if (i >= 0 && j >= 0 && i < WIDE && j < HIGH && !hidden[j * WIDE + i]) line[j * WIDE + i] = 1 }
  for (let y = over[1]; y < over[3]; y++) for (let x = over[0]; x < over[2]; x++) hidden[y * WIDE + x] = 1
  for (const l of lines) for (let i = 1; i < l.length; i++) for (let t = 0; t <= 1; t += 0.01) { const x = l[i - 1][0] * (1 - t) + l[i][0] * t, y = l[i - 1][1] * (1 - t) + l[i][1] * t; dot(a * x + b * y + c, d * x + e * y + f) }
  for (let i = 0; i < smudges; i++) dot((i * 37.7) % WIDE, 60 + ((i * 53.3) % 190)); return { line, hidden }
}
const joints = Object.fromEntries(JOINTS.map((j, i) => [j, [40 + i, 60 + i * 10]])) as Joints, kept = (id: string, t: Traces): Known<Traces> => ({ id, lines: t, joints }), POSE = { hips: 5, back: 0, shoulders: -3, arm_l: 1, fore_l: 2, arm_r: -30, fore_r: 40, thigh_l: 0, calf_l: 0, thigh_r: 0, calf_r: 0 }

test('a printed figure is known again under another drawing, on a photo at another size and slant, and its joints are carried there', () => {
  const by = [1.07, 0.03, -6, -0.02, 1.05, -4], is = recall(seen(HIPPY, { by, over: [34, 80, 74, 175] }), [kept('straight', seen(STRAIGHT)), kept('hippy', seen(HIPPY, { over: [30, 70, 72, 150] }))], (t) => t)!
  expect(is.is.id).toBe('hippy'); for (const [x, y] of Object.values(joints)) { const [u, v] = is.to([x, y]); expect(Math.hypot(u - (by[0] * x + by[1] * y + by[2]), v - (by[3] * x + by[4] * y + by[5]))).toBeLessThan(3) }
})
test('smudges beside it do not matter', () => { expect(recall(seen(HIPPY, { by: [1, 0, 3, 0, 1, -5], smudges: 350 }), [kept('hippy', seen(HIPPY))], (t) => t)?.is.id).toBe('hippy') })
test('another figure is not taken for it, nor one of which only the head shows, as many share one', () => {
  expect(recall(seen(STRAIGHT), [kept('hippy', seen(HIPPY))], (t) => t)).toBeUndefined(); expect(recall(seen(HIPPY, { over: [0, 66, WIDE, HIGH] }), [kept('hippy', seen(HIPPY))], (t) => t)).toBeUndefined(); expect(recall(seen([]), [kept('hippy', seen(HIPPY))], (t) => t)).toBeUndefined()
})
test('plain paper has no figure to remember', () => { expect(enough(seen([]))).toBe(false); expect(enough(seen(HIPPY))).toBe(true) })
test('its picture gives the same traces back, and any other picture none', () => {
  const t = seen(HIPPY, { over: [30, 70, 72, 150] }); expect(traced(pictured(t))).toEqual(t); expect(shows(t)).toBe(WIDE * HIGH - 42 * 80); expect(traced({ width: 2, height: 2, data: new Uint8ClampedArray(16) })).toBeUndefined()
})
test('the notebook keeps its figures: told anew, taken back, written down and opened again', async () => {
  const start = B.addSheet(B.emptyBook<string>(), 'i', 'l').book, one = B.knowFigure(start, { lines: 'lines 1', pose: POSE, joints }), id = one.figures![0].id, two = B.knowFigure(one, { lines: 'lines 2', joints })
  const anew = B.knowFigure(two, { lines: 'lines 3', joints }, id); expect(anew.figures!.map((f) => f.lines)).toEqual(['lines 2', 'lines 3']); expect(anew.figures![1]).toEqual({ id, lines: 'lines 3', joints })
  expect(B.takeBack(two, start, one).figures!.map((f) => f.lines)).toEqual(['lines 2']); expect(B.takeBack(one, start, one).figures).toBeUndefined()
  const down = JSON.parse(JSON.stringify(await B.saved(two, async (x) => 'id ' + x))); expect([...B.inkIds(down)]).toEqual(expect.arrayContaining(['id lines 1', 'id lines 2'])); expect(B.inksOf(two)).toContain('lines 1'); expect((await B.opened<string>(down, async (x) => x.slice(3)))!.figures).toEqual(two.figures)
  expect((await B.opened<string>({ ...down, figures: [{ id: 'x', lines: 'y', joints: {} }, 7] }, async (x) => x))!.figures).toBeUndefined()
  let many = start; for (let i = 0; i < MOST + 5; i++) many = B.knowFigure(many, { lines: `${i}`, joints }); expect([many.figures!.length, many.figures![0].lines]).toEqual([MOST, '5'])
})
