import { expect, test } from 'vitest'
import { besidePage, coloursOn } from '../src/core/palette.ts'

const BOX = ['#24305e', '#1b1b1f', '#ffffff', '#d8352f', '#1f7a43', '#ee8420'], dots = (...l: [string, number, number?][]) => l.flatMap(([c, n, a = 255]) => Array.from({ length: n }, () => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)).concat(a)).flat())
test('I73: the colours of a page are those it is drawn in, the most first; a photo, a faint edge and a speck are none', () => {
  expect(coloursOn(dots(['#1f7a43', 3000], ['#24305e', 900], ['#d8352f', 2], ['#ee8420', 800, 60], ['#8a7f6c', 500]), BOX)).toEqual(['#1f7a43', '#24305e']); expect(coloursOn(dots(['#000000', 500, 0]), BOX)).toEqual([])
})
test('I73: an empty page has the colour in hand and no other; one that is taken up does not move the rest', () => {
  expect(besidePage('#d8352f', [], [], BOX, 5)).toEqual(['#d8352f']); const a = besidePage('#24305e', [], ['#1f7a43', '#ee8420'], BOX, 5); expect(a).toEqual(['#24305e', '#1f7a43', '#ee8420']); expect(besidePage('#ee8420', ['#24305e'], ['#1f7a43', '#ee8420'], BOX, 5)).toEqual(a)
  expect(besidePage('#1b1b1f', [], ['#ee8420'], BOX, 3, ['#d8352f', '#1f7a43'])).toEqual(['#1b1b1f', '#d8352f', '#ee8420']); expect(besidePage('#1b1b1f', [], [], BOX, 3, ['#1b1b1f', '#d8352f', '#1f7a43'])).toHaveLength(3)
  expect(besidePage('#d8352f', ['#1b1b1f'], ['#1f7a43', '#ee8420'], BOX, 3)).toEqual(['#1b1b1f', '#d8352f', '#1f7a43']); expect(besidePage('#abcdef', [], ['#1f7a43'], BOX, 5)).toEqual(['#1f7a43', '#abcdef'])
})
