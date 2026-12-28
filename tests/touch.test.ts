import { expect, test } from 'vitest'
import { Touches, type Point } from '../src/core/touch.ts'

const at = (id: number, t: number, type: Point['type'] = 'touch', x = id * 100, y = 0): Point => ({ id, type, x, y, t })
const pen = (h: Touches, t = 0) => { h.down(at(9, t, 'pen')); h.up(at(9, t + 10, 'pen')) }

test('without a pen a finger draws; once there is a pen it only chooses', () => {
  const h = new Touches(); expect([h.down(at(1, 0)), h.up(at(1, 50))]).toEqual(['draw', 'line'])
  pen(h, 100); expect([h.down(at(1, 1000)), h.move(at(1, 1010)), h.up(at(1, 1050))]).toEqual(['wait', undefined, 'tap'])
})
test('two fingers undo, three redo, and slow or moving ones do neither', () => {
  const tap = (n: number, long = 100, far = 0) => { const h = new Touches(); pen(h); for (let i = 1; i <= n; i++) h.down(at(i, 1000 + i)); h.move(at(1, 1050, 'touch', 100 + far)); let r; for (let i = 1; i <= n; i++) r = h.up(at(i, 1000 + long)); return r }
  expect([tap(2), tap(3), tap(2, 900), tap(2, 100, 60)]).toEqual(['undo', 'redo', undefined, undefined])
})
test('a palm does nothing while the pen writes, or just after', () => {
  const h = new Touches(); h.down(at(9, 0, 'pen')); expect([h.down(at(1, 20)), h.up(at(1, 60)), h.move(at(9, 70, 'pen'))]).toEqual(['palm', undefined, 'draw'])
  h.up(at(9, 100, 'pen')); expect([h.down(at(2, 300)), h.up(at(2, 340)), h.down(at(3, 600))]).toEqual(['palm', undefined, 'wait'])
})
test('a finger that holds while the pen works is not a tap', () => {
  const h = new Touches(); pen(h); h.down(at(1, 1000)); expect([h.held, h.down(at(9, 1050, 'pen')), h.up(at(9, 1100, 'pen')), h.up(at(1, 1120))]).toEqual([true, 'draw', 'line', undefined])
})
test('without a pen, a second finger at once takes back the line the first began', () => {
  const h = new Touches(); expect([h.down(at(1, 0)), h.down(at(2, 40)), h.up(at(1, 90)), h.up(at(2, 100))]).toEqual(['draw', 'stop', undefined, 'undo'])
})
test('two fingers move and stretch the page', () => {
  const h = new Touches(); pen(h); h.down(at(1, 1000)); h.down(at(2, 1010)); expect(h.move(at(2, 1050, 'touch', 300))).toEqual({ by: [50, 0], zoom: 2, turn: 0, at: [200, 0] })
})
test('two fingers turn what they hold, the short way round', () => {
  const h = new Touches(); pen(h); h.down(at(1, 1000, 'touch', 0)); h.down(at(2, 1010, 'touch', 100)); const r = h.move(at(2, 1050, 'touch', 0, -100))
  expect(r).toMatchObject({ by: [-50, -50], zoom: 1 }); expect((r as { turn: number }).turn).toBeCloseTo(-Math.PI / 2)
})
test('with nothing in hand that marks, a finger never draws, pen or no pen', () => {
  const h = new Touches(); expect([h.down(at(1, 0), false), h.down(at(2, 900), false)]).toEqual(['wait', 'wait']); expect(h.move(at(2, 950, 'touch', 300))).toMatchObject({ zoom: 2 })
})
