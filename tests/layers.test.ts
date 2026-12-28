import { readdirSync, readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

/** Who may import whom. Each layer lists the folders it may use, and the packages it owns. */
const MAY: Record<string, { from: string[]; packages: RegExp }> = {
  core: { from: ['core'], packages: /^(delaunator|@kninnug\/constrainautor|d3-contour|perfect-freehand)$/ },
  adapters: { from: ['core', 'adapters'], packages: /^(three|three\/addons\/.*|jolt-physics\/.*|idb)$/ },
  stage: { from: ['core', 'stage'], packages: /^(three|three\/addons\/.*)$/ },
  ui: { from: ['ui'], packages: /^(svelte|@lucide\/svelte\/.*|@fontsource-variable\/.*)$/ },
  app: { from: ['core', 'adapters', 'stage', 'ui', 'app'], packages: /^(svelte|@lucide\/svelte\/.*)$/ },
}
const read = (d: string) => readdirSync(`src/${d}`).map((f) => ({ f, s: readFileSync(`src/${d}/${f}`, 'utf8') }))

test.each(Object.keys(MAY))('%s only reaches where it may', (layer) => {
  const wrong: string[] = []
  for (const { f, s } of read(layer)) for (const [, type, path] of s.matchAll(/(?:import|export)\s+(type\s+)?[^'"\n]*?from\s+['"]([^'"]+)['"]/g)) {
    const to = path.startsWith('../') ? path.split('/')[1] : path.startsWith('./') ? layer : undefined
    if (to ? !MAY[layer].from.includes(to) && !type : !MAY[layer].packages.test(path)) wrong.push(`${f} -> ${path}`)
  }
  expect(wrong).toEqual([])
})
test('core never touches the browser', () => {
  for (const { f, s } of read('core')) expect(s.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '').match(/\b(document|window|navigator|HTMLCanvasElement|localStorage)\b/)?.[0], f).toBeUndefined()
})
test('components take every colour from the tokens', () => {
  for (const { f, s } of read('ui').filter(({ f }) => f.endsWith('.svelte'))) expect(s.match(/<style>[\s\S]*/)?.[0].match(/#[0-9a-f]{3,8}\b|rgba?\(/i)?.[0], f).toBeUndefined()
})

// --- the building rules of docs/architecture.md that a machine can check. Each test names its rule.
test('B5: markup talks to a state class, never to an adapter or the scene', () => {
  for (const { f, s } of read('app').filter(({ f }) => f.endsWith('.svelte'))) expect(s.match(/from\s+['"]\.\.\/(adapters\/[^'"]+|stage\/stage\.ts)['"]/)?.[1], f).toBeUndefined()
})
test('B5: a state file has no markup, and only state files and components may use runes', () => {
  for (const { f, s } of read('app').filter(({ f }) => f.endsWith('.ts'))) { expect(s.includes('<svelte:') || /<\/(div|span|button)>/.test(s), f).toBe(false); if (!f.endsWith('.svelte.ts')) expect(/\$(state|derived|effect)\b/.test(s), f).toBe(false) }
})
test('B6: the notebook is never changed in place', () => {
  const book = readFileSync('src/core/book.ts', 'utf8'); expect(book.match(/\.(push|pop|shift|unshift|sort|reverse)\(/g)?.filter((m) => m !== '.sort(') ?? []).toEqual([]) // sort is only ever called on a fresh list from filter
  const table = readFileSync('src/app/table.svelte.ts', 'utf8'); expect(table.match(/this\.(book|sheets|garments)\.\w+\s*=[^=]|this\.(sheets|garments)\s*=[^=]/)?.[0]).toBeUndefined()
})
test('B11: every core module is used by a test of its own, unless it only describes a shape', () => {
  const tests = readdirSync('tests').map((f) => readFileSync(`tests/${f}`, 'utf8')).join(), SHAPES = ['brush.ts'], SEWN_WITH_PATTERN = ['sew.ts'] // this list may only get shorter
  expect(read('core').filter(({ f }) => f.endsWith('.ts') && !tests.includes(`src/core/${f}`)).map(({ f }) => f)).toEqual([...SHAPES, ...SEWN_WITH_PATTERN].sort())
})

/** The pattern engine: the files that know blocks, gores, sleeves and seams. */
const ENGINE = ['pattern', 'sew', 'sleeve', 'trousers', 'leg', 'mould', 'garment']
test('B15: the pattern engine is reached only through a Cutter', () => {
  const wrong: string[] = []
  for (const layer of Object.keys(MAY)) for (const { f, s } of read(layer)) {
    if (layer === 'core' && ENGINE.includes(f.replace(/\.ts$/, ''))) continue
    for (const [, type, names, path] of s.matchAll(/import\s+(type\s+)?\{([^}]*)\}\s+from\s+['"]([^'"]+)['"]/g)) {
      if (!ENGINE.some((e) => path.endsWith(`/${e}.ts`)) || type) continue
      const values = names.split(',').map((n) => n.trim()).filter((n) => n && !n.startsWith('type ')); if (values.join() !== 'house') wrong.push(`${layer}/${f} takes ${values.join(', ')} from ${path}`)
    }
  }
  expect(wrong).toEqual([])
})
test('B16: what an assistant can do is decided in the core, with no screen', () => {
  for (const f of ['command', 'reading', 'session', 'desk', 'cutter']) expect(readFileSync(`src/core/${f}.ts`, 'utf8').match(/from\s+['"]\.\.\/(app|stage|adapters|ui)\//)?.[1], f).toBeUndefined()
  expect(readFileSync('src/app/desk.ts', 'utf8')).not.toMatch(/forms\(|COMMANDS|apply\(/) // the screen adds pictures, and no tool that changes anything
})
