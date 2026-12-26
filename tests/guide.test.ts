import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { FLOW, HANDS, SOURCES, STYLE } from '../src/app/guide.ts'

test('every rule has its own number, in order, so a review can name it', () => {
  expect(STYLE.map((r) => r.id)).toEqual(STYLE.map((_, i) => `S${i + 1}`)); expect([...HANDS, ...FLOW].map((r) => r.id)).toEqual([...HANDS, ...FLOW].map((_, i) => `I${i + 1}`))
  expect([...HANDS, ...FLOW, ...STYLE].filter((r) => r.why && !SOURCES[r.why])).toEqual([])
})
test('a rule that is not wholly in the sketchbook says what is missing, and no other does', () => {
  for (const r of [...STYLE, ...HANDS, ...FLOW]) { expect(!!r.today, r.id).toBe(r.state !== 'now'); expect(r.text, r.id).not.toMatch(/\btoday\b|at the moment|not yet/i) }
})
/** WCAG contrast, by day and by night, for every pair of tokens that words are set in. */
test('words can be read on everything they are printed on', () => {
  const css = readFileSync('src/ui/tokens.css', 'utf8'), take = (from: number) => Object.fromEntries([...css.slice(from, css.indexOf('}', from)).matchAll(/--([\w-]+): (#[0-9a-f]{6})/g)].map((m) => [m[1], m[2]]))
  const day = take(css.indexOf(':root {')), night = { ...day, ...take(css.indexOf(":root[data-theme='dark'] {")) }
  const light = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0)
  const ratio = (a: string, b: string) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }
  for (const [when, t] of [['day', day], ['night', night]] as const) for (const [ink, on] of [['ink', 'card'], ['soft', 'card'], ['ink', 'tab'], ['ink', 'held'], ['ink', 'hover'], ['cloth-ink', 'cloth'], ['card', 'ink']]) expect(ratio(t[ink], t[on]), `${ink} on ${on}, ${when}`).toBeGreaterThan(4.5)
})
