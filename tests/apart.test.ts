import { expect, test } from 'vitest'
import { middleLine, tapped, type Behind } from '../src/core/apart.ts'
import type { Pt } from '../src/core/geom.ts'

const W = 256, H = 384, BODY: Behind = { waist: 140, mid: 128, metre: 170 }, RED = [220, 40, 40], GREEN = [30, 140, 70], CROTCH = 215
/** Somebody's drawing: shapes coloured in, pen lines over them, and gaps rubbed out. */
function paper() {
  const ink = new Float32Array(W * H), lines = new Uint8Array(W * H), data = new Uint8ClampedArray(W * H * 4)
  const dot = (x: number, y: number, c: number[], pen: boolean) => { const i = Math.round(y) * W + Math.round(x); ink[i] = 1; if (pen) lines[i] = 1; data.set([...c, 255], i * 4) }
  const d = {
    fill: (c: number[], y0: number, y1: number, half: (y: number) => number) => { for (let y = y0; y <= y1; y++) for (let x = 128 - half(y); x <= 128 + half(y); x++) dot(x, y, c, false); return d },
    pen: (...ps: Pt[]) => { for (let k = 1; k < ps.length; k++) for (let s = 0; s <= 300; s++) { const x = ps[k - 1][0] + ((ps[k][0] - ps[k - 1][0]) * s) / 300, y = ps[k - 1][1] + ((ps[k][1] - ps[k - 1][1]) * s) / 300; for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) dot(x + a, y + b, [20, 20, 50], true) } return d },
    rub: (x0: number, y0: number, x1: number, y1: number) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = y * W + x; ink[i] = lines[i] = 0; data.fill(0, i * 4, i * 4 + 4) } return d },
    middle: (o: Pt[]) => middleLine({ lines, w: W, h: H }, o, BODY, CROTCH),
    tap: (x: number, y: number, at?: number, neck?: Pt) => tapped({ ink, lines, data, w: W, h: H }, [x, y], { ...BODY, neck }, at),
  }
  return d
}
const ys = (o: Pt[]) => [Math.min(...o.map((p) => p[1])), Math.max(...o.map((p) => p[1]))], half = (y: number) => (y < 140 ? 26 - (y - 80) / 10 : 20 + (y - 140) / 4)
const DRESS: Pt[] = [[102, 80], [108, 140], [68, 300], [188, 300], [148, 140], [154, 80], [102, 80]]

test('a dress in one line is a dress, and can still be a top and a skirt that part at the waist', () => {
  const t = paper().pen(...DRESS).tap(128, 200)!; expect(t.sure).toBe(false); expect(ys(t.one)[0]).toBeLessThan(84); expect(ys(t.one)[1]).toBeGreaterThan(296)
  expect(t.two!.below).toBe(true); expect(Math.abs(t.two!.at - 140)).toBeLessThan(6); expect(Math.abs(ys(t.two!.mine)[0] - t.two!.at)).toBeLessThan(4); expect(Math.abs(ys(t.two!.other)[1] - t.two!.at)).toBeLessThan(4)
})
test('two colours and no line between them are two garments', () => {
  const d = paper().fill(RED, 80, 148, half).fill(GREEN, 149, 300, half), top = d.tap(128, 110)!, skirt = d.tap(128, 220)!
  expect(top.sure && skirt.sure).toBe(true); expect(Math.abs(top.two!.at - 148)).toBeLessThan(5); expect([top.two!.below, skirt.two!.below]).toEqual([false, true])
})
test('a line that nearly goes across is where they part', () => { const t = paper().pen(...DRESS).pen([116, 150], [143, 150]).tap(128, 110)!; expect(t.sure).toBe(true); expect(Math.abs(t.two!.at - 150)).toBeLessThan(5) })
test('a line right across a dress gives the part that was tapped, and the whole dress as well', () => {
  const t = paper().pen(...DRESS).pen([107, 142], [149, 142]).tap(128, 110)!; expect(t.sure).toBe(true); expect(ys(t.two!.mine)[1]).toBeLessThan(147); expect(ys(t.one)[1]).toBeGreaterThan(296)
})
test('an outline that does not quite meet is closed', () => {
  const d = paper().pen(...DRESS).rub(120, 296, 125, 304), t = d.tap(128, 220)!; expect(ys(t.one)[0]).toBeLessThan(84); expect(ys(t.one)[1]).toBeGreaterThan(290)
})
test('a pocket is not a garment', () => {
  const t = paper().pen([108, 146], [68, 300], [188, 300], [148, 146], [108, 146]).pen([120, 200], [120, 216], [136, 216], [136, 200], [120, 200]).tap(128, 208)!; expect(t.two).toBeUndefined(); expect(ys(t.one)[1]).toBeGreaterThan(296)
})
test('a garment on one side of the waist is not asked about, and bare paper is nothing', () => {
  const d = paper().pen([102, 80], [108, 150], [148, 150], [154, 80], [102, 80]); expect(d.tap(128, 110)!.two).toBeUndefined(); expect(d.tap(20, 20)).toBeUndefined()
})
test('sleeves stay with the top, however long', () => {
  const t = paper().pen(...DRESS).fill(RED, 84, 200, () => 0).pen([102, 82], [60, 190], [74, 194], [104, 110]).tap(128, 110)!, reach = t.two!.mine.filter((p) => p[0] < 80); expect(ys(reach)[1]).toBeGreaterThan(180)
})
test('where they part can be moved', () => { const t = paper().pen(...DRESS).tap(128, 200, 170)!; expect(t.two!.at).toBe(170); expect(Math.abs(ys(t.two!.mine)[0] - 170)).toBeLessThan(4) })

const LOW: Pt[] = [[110, 145], [146, 145], [160, 200], [164, 350], [92, 350], [96, 200], [110, 145]]
test('one line between the legs says legs, one from the waist down may be a seam, and pleats are pleats', () => {
  expect(paper().pen(...LOW).pen([129, 214], [126, 349]).middle(LOW)).toBe('legs'); expect(paper().pen(...LOW).pen([129, 146], [128, 349]).middle(LOW)).toBe('maybe')
  expect(paper().pen(...LOW).middle(LOW)).toBeUndefined(); expect(paper().pen(...LOW).pen([128, 146], [128, 280]).middle(LOW)).toBeUndefined() // it ends above the hem
  expect(paper().pen(...LOW).pen([128, 150], [128, 349]).pen([112, 150], [110, 349]).pen([144, 150], [146, 349]).middle(LOW)).toBeUndefined()
})
test('hair and a hat do not come along with the dress they hang down to, and can still be tapped', () => {
  const d = paper().fill(GREEN, 30, 80, () => 30).fill(RED, 81, 300, half), with_ = d.tap(128, 200)!, without = d.tap(128, 200, undefined, [128, 78])!
  expect(ys(with_.one)[0]).toBeLessThan(35); expect(ys(without.one)[0]).toBeGreaterThan(64); expect(ys(without.one)[1]).toBeGreaterThan(296); expect(ys(d.tap(128, 45, undefined, [128, 78])!.one)[0]).toBeLessThan(35)
})
