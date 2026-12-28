import { expect, test } from 'vitest'
import { Pull, type Work } from '../src/app/pull.svelte.ts'
import { LARGEST, pulled, showing, whole, within } from '../src/core/window.ts'

const full = whole(1, 1, 0.5), wide = 200
test('a whole sheet lies in the middle of its frame, whatever shape the frame has', () => { expect(full).toEqual({ x: 0, y: -0.5, w: 1, h: 2 }); expect(whole(1, 1, 2)).toEqual({ x: -0.5, y: 0, w: 2, h: 1 }) })
test('what lies between the fingers stays between them, while they spread and move', () => {
  const v = pulled(full, full, wide, { by: [0, 0], zoom: 4, at: [60, 220] }), under = (w: typeof v, p: number[]) => [w.x + (p[0] * w.w) / wide, w.y + (p[1] * w.w) / wide]
  expect(under(v, [60, 220])[0]).toBeCloseTo(under(full, [60, 220])[0]); expect(under(v, [60, 220])[1]).toBeCloseTo(under(full, [60, 220])[1])
  const n = pulled(v, full, wide, { by: [-20, 12], zoom: 1.5, at: [40, 232] }); expect(under(n, [40, 232])[0]).toBeCloseTo(under(v, [60, 220])[0]); expect(under(n, [40, 232])[1]).toBeCloseTo(under(v, [60, 220])[1])
})
test('a sheet is never smaller than whole, never closer than the most, and never pulled off its frame', () => {
  expect(pulled(full, full, wide, { by: [50, 50], zoom: 0.2, at: [10, 10] })).toEqual(full); expect(pulled(full, full, wide, { by: [0, 0], zoom: 99, at: [10, 10] }).w).toBeCloseTo(1 / LARGEST)
  const v = pulled(full, full, wide, { by: [9999, -9999], zoom: 2, at: [10, 10] }); expect([v.x, v.y + v.h]).toEqual([0, 1.5])
  expect(showing(v, full, [v.x + 0.1, v.y + 0.1])).toBe(v); const s = showing(v, full, [0.9, 0]); expect(0.9 > s.x && 0.9 < s.x + s.w && 0 > s.y).toBe(true); expect(within(s, full)).toEqual(s)
})

/** a sheet under real pointer events, as far as they matter here */
function hands(marks: boolean) {
  const did: string[] = [], work: Work = { down: () => did.push('down'), move: () => did.push('move'), up: (lost) => did.push(lost ? 'lost' : 'up'), tap: () => did.push('tap') }, p = new Pull(() => ({ w: 1, h: 1, wide: 200, high: 400, marks }), work)
  globalThis.getComputedStyle ??= (() => ({ paddingLeft: '0', paddingTop: '0' })) as never
  const el = { getBoundingClientRect: () => ({ left: 0, top: 0 }) }, e = (id: number, x: number, y: number, t: number, type = 'touch') => ({ pointerId: id, pointerType: type, clientX: x, clientY: y, timeStamp: t, button: 0, currentTarget: el }) as unknown as PointerEvent
  return { p, did, e }
}
test('with pins in hand one finger moves a pin; a second finger means the sheet, and the pin is left where it was', () => {
  const { p, did, e } = hands(false); p.down(e(1, 80, 200, 0)); p.move(e(1, 90, 200, 500)); p.down(e(2, 120, 200, 600)); expect(did).toEqual(['down', 'move', 'lost']); p.move(e(2, 180, 200, 700)); expect(p.times).toBeCloseTo(3); p.up(e(2, 180, 200, 800)); p.move(e(1, 95, 200, 850)); p.up(e(1, 95, 200, 900)); expect(did).toHaveLength(3); p.whole(); expect(p.times).toBe(1)
})
test('once a pen has been used a finger does not paint, but a tap still chooses, and two fingers still pull', () => {
  const { p, did, e } = hands(true); p.down(e(9, 50, 50, 0, 'pen')); p.up(e(9, 50, 50, 50, 'pen')); did.length = 0; p.down(e(1, 80, 200, 1000)); p.up(e(1, 80, 200, 1080)); expect(did).toEqual(['tap'])
  p.down(e(1, 80, 200, 2000)); p.down(e(2, 120, 200, 2020)); p.move(e(2, 160, 200, 2100)); p.up(e(1, 80, 200, 2200)); p.up(e(2, 160, 200, 2210)); expect(did).toEqual(['tap']); expect(p.times).toBeCloseTo(2)
})
test('without a pen a finger paints, and what it began is dropped when the second finger comes at once', () => { const { p, did, e } = hands(true); p.down(e(1, 80, 200, 0)); p.down(e(2, 120, 200, 40)); p.move(e(2, 160, 200, 100)); expect(did).toEqual(['down', 'lost']); expect(p.times).toBeCloseTo(2) })
