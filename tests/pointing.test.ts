import { expect, test } from 'vitest'
import type { Pt } from '../src/core/geom.ts'
import { chalked, choose, same } from '../src/app/pointing.ts'
import { SCENE, STAIN, TASKS, says } from '../src/app/trial-dress.ts'

const ring = ([x, y]: Pt, a: number, b = a): Pt[] => Array.from({ length: 25 }, (_, i) => [x + a * Math.cos(i / 4), y + b * Math.sin(i / 4)])
const pin = (id: string) => SCENE.pins.find((p) => p.id === id)!.at, line = (id: string) => SCENE.lines.find((l) => l.id === id)!.line, S = { ...SCENE, buttons: [{ id: 'Cut the pattern', box: [620, 100, 120, 44] as [number, number, number, number] }] }
const near = (l: Pt[], a: number, b: number): Pt[] => l.slice(Math.floor(a * l.length), Math.ceil(b * l.length)).map(([x, y]) => [x + 4, y - 3])

test('each of the ten things can be said with chalk', () => {
  const drawn: Pt[][] = [ring(pin('waist, left'), 25), near(line('neckline'), 0, 1), near(line('hem'), 0, 0.5), near(line('waist seam'), 0, 1).flatMap(([x, y]): Pt[] => [[x, y], [x + 1, y]]), ring([355, 540], 95, 270), ring(STAIN, 22), ring([300, 470], 190, 380), [pin('shoulder, right')], near(line('side, right'), 0.3, 0.72), ring([680, 122], 80, 40)]
  expect(TASKS.map((t, i) => (same(chalked(S, drawn[i], 1), t.is) ? 'yes' : `${t.ask}: ${says(chalked(S, drawn[i], 1))}`))).toEqual(TASKS.map(() => 'yes'))
})
test('choosing takes pins, lines and pieces, and a second tap the whole dress', () => {
  const at: Pt = [340, 600], one = choose(S, at, 1); expect([one, choose(S, at, 1, one), choose(S, [20, 20], 1)]).toEqual([{ what: 'piece', id: 'skirt, right' }, { what: 'whole' }, undefined])
})
test('a stretch is the same if most of it is, and a pin only if it is that pin', () => {
  const s = (from: number, to: number) => ({ what: 'stretch' as const, id: 'hem', from, to }); expect([same(s(0, 0.6), s(0, 0.5)), same(s(0.4, 1), s(0, 0.5)), same({ what: 'pin', id: 'a' }, { what: 'pin', id: 'b' })]).toEqual([true, false, false])
})
