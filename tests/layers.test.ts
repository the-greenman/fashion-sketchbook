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
