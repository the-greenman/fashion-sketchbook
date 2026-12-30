import { readdirSync, readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { ASSETS, FLOW, HANDS, PARTS, SOURCES, STYLE } from '../src/app/guide.ts'

test('every rule has its own number, in order, so a review can name it', () => {
  expect(STYLE.map((r) => r.id)).toEqual(STYLE.map((_, i) => `S${i + 1}`)); expect([...HANDS, ...FLOW].map((r) => r.id)).toEqual([...HANDS, ...FLOW].map((_, i) => `I${i + 1}`))
  expect([...HANDS, ...FLOW, ...STYLE].filter((r) => r.why && !SOURCES[r.why])).toEqual([])
})
test('a rule that is not wholly in the sketchbook says what is missing, and no other does', () => {
  for (const r of [...STYLE, ...HANDS, ...FLOW]) { expect(!!r.today, r.id).toBe(r.state !== 'now'); expect(r.text, r.id).not.toMatch(/\btoday\b|at the moment|not yet/i) }
})
test('every component is a part in the guide, and says truly whether the sketchbook uses it', () => {
  const GUIDE = ['Styleguide', 'Parts', 'Mark', 'PageMarks', 'RuleList', 'Practice', 'Thread', 'Way'], used = readdirSync('src/app').filter((f) => f.endsWith('.svelte') && !GUIDE.includes(f.slice(0, -7))).map((f) => readFileSync('src/app/' + f, 'utf8')).join()
  const inUi = readdirSync('src/ui').filter((f) => f.endsWith('.svelte') && f !== 'Crayon.svelte').map((f) => f.slice(0, -7))
  expect([...new Set(PARTS.flatMap((p) => p.files))].sort()).toEqual(inUi.sort()); expect(PARTS.map((p) => p.id)).toEqual(PARTS.map((_, i) => `P${i + 1}`))
  const rules = [...STYLE, ...HANDS, ...FLOW].map((r) => r.id)
  for (const p of PARTS) { expect(!!p.today, p.id).toBe(p.state !== 'now'); expect(p.rules.filter((r) => !rules.includes(r)), p.id).toEqual([]); for (const f of p.files) expect(used.includes(`/ui/${f}.svelte'`), `${p.id} ${f}`).toBe(p.state !== 'new') }
})
test('S12: every picture, texture and typeface is listed under Assets, and nothing is listed that is not there', () => {
  const files = readdirSync('public', { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && !['_headers', 'manifest.webmanifest'].includes(f.name) /* said to the host and to the browser, and nobody sees them */).map((f) => `${f.parentPath}/${f.name}`.replace(/^public\//, '')), css = readFileSync('src/ui/tokens.css', 'utf8'), pkg = JSON.parse(readFileSync('package.json', 'utf8')).dependencies
  expect(ASSETS.map((a) => a.id)).toEqual(ASSETS.map((_, i) => `A${i + 1}`)); expect(ASSETS.flatMap((a) => a.file ?? []).sort()).toEqual(files.sort())
  const tokens = ASSETS.flatMap((a) => a.token ?? []); for (const t of tokens) expect(css, t).toContain(`${t}: `); for (const [, t] of css.matchAll(/(--[\w-]+): (?:url|repeating-|conic-|radial-)/g)) expect(tokens, t).toContain(t)
  const packages = ASSETS.flatMap((a) => a.pkg ?? []); for (const p of packages) expect(pkg, p).toHaveProperty([p]); for (const p of Object.keys(pkg).filter((p) => /font|lucide/.test(p))) expect(packages, p).toContain(p)
  for (const a of ASSETS) { expect([a.file, a.token, a.pkg].filter(Boolean), a.id).toHaveLength(1); for (const k of ['is', 'used', 'from', 'licence'] as const) expect(a[k], a.id).toBeTruthy() }
})
/** WCAG contrast, by day and by night, for every pair of tokens that words are set in. */
test('words can be read on everything they are printed on', () => {
  const css = readFileSync('src/ui/tokens.css', 'utf8'), take = (from: number) => Object.fromEntries([...css.slice(from, css.indexOf('}', from)).matchAll(/--([\w-]+): (#[0-9a-f]{6})/g)].map((m) => [m[1], m[2]]))
  const day = take(css.indexOf(':root {')), night = { ...day, ...take(css.indexOf(":root[data-theme='dark'] {")) }
  const light = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0)
  const ratio = (a: string, b: string) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }
  for (const [when, t] of [['day', day], ['night', night]] as const) for (const [ink, on] of [['ink', 'card'], ['soft', 'card'], ['ink', 'tab'], ['ink', 'held'], ['ink', 'hover'], ['cloth-ink', 'cloth'], ['card', 'ink']]) expect(ratio(t[ink], t[on]), `${ink} on ${on}, ${when}`).toBeGreaterThan(4.5)
})
test('P24: dividers that lie down never scroll, or a long shelf below them squashes them out of sight', () => { expect(readFileSync('src/ui/Rail.svelte', 'utf8')).toMatch(/\.flat \{[^}]*overflow: visible/) })
