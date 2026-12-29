import { expect, test } from 'vitest'
import { Laid, type Work } from '../src/app/pull.svelte.ts'
import { filling, inRoom, lying, spread, whole } from '../src/core/window.ts'

const full = whole(1, 1, 0.5)
test('a whole sheet lies in the middle of its frame, whatever shape the frame has', () => { expect(full).toEqual({ x: 0, y: -0.5, w: 1, h: 2 }); expect(whole(1, 1, 2)).toEqual({ x: -0.5, y: 0, w: 2, h: 1 }) })
/** a sheet under real pointer events, as far as they matter here */
function hands(marks: boolean) {
  const did: string[] = [], work: Work = { down: () => did.push('down'), move: () => did.push('move'), up: (lost) => did.push(lost ? 'lost' : 'up'), tap: () => did.push('tap') }, p = new Laid(() => ({ rest: { x: 0, y: 0, w: 200, h: 400 }, room: { x: 0, y: 0, w: 200, h: 400 }, marks, host: [0, 0], most: 5 }), work)
  const e = (id: number, x: number, y: number, t: number, type = 'touch') => ({ pointerId: id, pointerType: type, clientX: x, clientY: y, timeStamp: t, button: 0 }) as unknown as PointerEvent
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

const rest = { x: 300, y: 60, w: 400, h: 600 }, room = { x: 80, y: 50, w: 900, h: 700 }
test('I50: a sheet to draw on grows under the fingers, and leaves no bare table while there is sheet to fill it', () => {
  const at = [450, 300] as [number, number], r = spread(rest, rest, room, { by: [0, 0], zoom: 4, at }, 5); expect((at[0] - r.x) / r.w).toBeCloseTo(150 / 400); expect((at[1] - r.y) / r.h).toBeCloseTo(240 / 600)
  const far = spread(r, rest, room, { by: [9999, -9999], zoom: 1, at }, 5); expect([far.x, far.y + far.h]).toEqual([80, 750]); expect(spread(r, rest, room, { by: [0, 0], zoom: 99, at }, 5).w).toBe(2000)
  expect(filling(rest, room)).toMatchObject({ h: 700, y: 50 }); expect(lying(rest, rest, room, 5)).toEqual(rest)
})
test('I50: two fingers send the table away, the mark the first one began is dropped, and pulling it small brings the table back', () => {
  const did: string[] = [], p = new Laid(() => ({ rest, room, marks: true, host: [0, 0], most: 5 }), { down: () => did.push('down'), move: () => did.push('move'), up: (lost) => did.push(lost ? 'lost' : 'up'), tap: () => did.push('tap') }), e = (id: number, x: number, t: number) => ({ pointerId: id, pointerType: 'touch', clientX: x, clientY: 300, timeStamp: t, button: 0 }) as unknown as PointerEvent
  p.down(e(1, 400, 0)); p.down(e(2, 500, 40)); p.move(e(2, 600, 100)); expect(did).toEqual(['down', 'lost']); expect(p.only).toBe(true); expect(p.times).toBeCloseTo(2); p.move(e(2, 420, 200)); expect(p.only).toBe(false); expect(p.lies).toEqual(rest)
})
test('what is said beside an edge keeps to what of the sheet is in the room', () => { expect(inRoom({ x: 0, y: 0, w: 1, h: 2 }, { x: -100, y: 0, w: 400, h: 800 }, 1 / 400, { x: 0, y: 0, w: 200, h: 400 })).toEqual({ x: 0.25, y: 0, w: 0.5, h: 1 }) })
