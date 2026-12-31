import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path/posix'
import { expect, test } from 'vitest'
import { COMMANDS } from '../src/core/command.ts'
import { CUT, KINDS } from '../src/core/kind.ts'

/** Who may import whom. Each layer lists the folders it may use, and the packages it owns. */
const MAY: Record<string, { from: string[]; packages: RegExp }> = {
  core: { from: ['core', 'library'], packages: /^(delaunator|@kninnug\/constrainautor|d3-contour|perfect-freehand)$/ },
  adapters: { from: ['core', 'adapters'], packages: /^(three|three\/addons\/.*|jolt-physics\/.*|idb|@freesewing\/(bella|titan)|vendor\/srs-bindings\/.*)$/ },
  stage: { from: ['core', 'stage'], packages: /^(three|three\/addons\/.*)$/ },
  ui: { from: ['ui'], packages: /^(svelte|@lucide\/svelte\/.*|@fontsource-variable\/.*)$/ },
  app: { from: ['core', 'adapters', 'stage', 'ui', 'app'], packages: /^(svelte|@lucide\/svelte\/.*)$/ },
}
/** every file of a layer that is code, also in its folders */
const read = (d: string) => (readdirSync(`src/${d}`, { recursive: true }) as string[]).filter((f) => /\.(ts|svelte|css)$/.test(f)).map((f) => ({ f, s: readFileSync(`src/${d}/${f}`, 'utf8') }))

test.each(Object.keys(MAY))('%s only reaches where it may', (layer) => {
  const wrong: string[] = []
  for (const { f, s } of read(layer)) for (const [, type, path] of s.matchAll(/(?:import|export)\s+(type\s+)?[^'"\n]*?from\s+['"]([^'"]+)['"]/g)) {
    const at = path.startsWith('.') ? join('src', layer, dirname(f), path) : path, to = at.startsWith('src/') ? at.split('/')[1] : undefined // what lies outside src is a package
    if (to ? !MAY[layer].from.includes(to) && !type : !MAY[layer].packages.test(at)) wrong.push(`${f} -> ${path}`)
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
  const tests = readdirSync('tests').map((f) => readFileSync(`tests/${f}`, 'utf8')).join(), SHAPES = ['brush.ts'] // this list may only get shorter
  expect(read('core').filter(({ f }) => f.endsWith('.ts') && !tests.includes(`src/core/${f}`)).map(({ f }) => f)).toEqual(SHAPES)
})

/** The pattern engine: the files that know blocks, gores, sleeves and seams. */
const ENGINE = ['pattern', 'sew', 'lay', 'sleeve', 'trousers', 'leg', 'mould', 'garment', 'edging', 'alter', 'tape', 'carry', 'blocks', 'middle']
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

/** One list of what can be cut (asked for by the owner on 2026-12-28): a kind of garment cannot be added without the choices on the screen following. */
test('the kinds of garment are listed once, in core/kind.ts: no screen or stage file keeps a list of its own', () => {
  const ids = KINDS.map((k) => k.id), wrong: string[] = []
  for (const layer of ['app', 'ui', 'stage', 'adapters']) for (const { f, s } of read(layer)) { if (['guide.ts', 'Parts.svelte', 'Way.svelte', 'styleguide.ts', 'Styleguide.svelte', 'Practice.svelte'].includes(f)) continue // the guide's own pictures are not the sketchbook
    s.split('\n').forEach((line, i) => { for (const m of line.matchAll(/\[[^\][]*\]/g)) if (ids.filter((id) => m[0].includes(`'${id}'`)).length > 1) wrong.push(`${layer}/${f}:${i + 1} lists kinds by hand: ${m[0].slice(0, 80)}`) }) }
  expect(wrong).toEqual([])
  for (const k of CUT) expect(ids).toContain(k)
})

/** B14, kept by count: what the table still does to the notebook with its own hands. Readers, and the three changes that carry pixels, which a command cannot hold. This list may only get shorter. */
test('B14: the screen changes the notebook only by commands, but for pixels', () => {
  const s = readFileSync('src/app/table.svelte.ts', 'utf8'), used = [...new Set([...s.matchAll(/\bB\.([a-zA-Z]+)\((?:this\.)?book/g)].map((m) => m[1]))].sort()
  const READS = ['begun', 'held', 'inksOf', 'leaves', 'outfitOf', 'own', 'paperOf', 'printedWith', 'saved', 'worn'], PIXELS = ['addGarment', 'addSheet', 'editTry', 'inkSheet', 'paintPieces'], ALONG = ['addPaper', 'knowFigure', 'poseSheet'] /* the pose of a page that comes from a photo, the printed figure it was drawn on, and the page of paper itself, set in the same step as its pixels */, PREVIEW = ['wear'] // `wear` only shows what a pattern would look like worn: its book is never kept
  expect(used).toEqual([...READS, ...PIXELS, ...ALONG, ...PREVIEW].sort())
  expect(s.match(/this\.(put|change)\(/g)!.length).toBe(PIXELS.length + 1) // each pixel change, the one `change` that passes them on, and nothing else
})
test('every command can be done from the screen, or is on the short list of those only an assistant has', () => {
  const app = read('app').map((x) => x.s).join(), ONLY = ['new_outfit'] // this list may only get shorter
  expect(Object.keys(COMMANDS).filter((k) => !app.includes(`do: '${k}'`))).toEqual(ONLY)
})
test('nothing in core/kind.ts is kept that nothing uses', () => {
  const kind = readFileSync('src/core/kind.ts', 'utf8'), rest = ['core', 'adapters', 'stage', 'ui', 'app'].flatMap((l) => read(l)).filter((x) => x.f !== 'kind.ts').map((x) => x.s).join()
  for (const [, name] of kind.matchAll(/^export (?:const|function) (\w+)/gm)) expect(rest, name).toMatch(new RegExp(`\\b${name}\\b`))
})
test('B17: nothing asks whether a garment is one kind by name', () => {
  // a question about one kind is answered by its entry in the library, through core/kind.ts, so a new kind is answered everywhere at once. The engine asks which blocks a kind is cut from, never its name.
  const asks = ['core', 'adapters', 'stage', 'ui', 'app'].flatMap((l) => read(l)).filter((x) => x.f !== 'guide.ts' && !/Styleguide|Parts|Way|Practice/.test(x.f)).filter((x) => new RegExp(`[=!]== '(${KINDS.map((k) => k.id).join('|')})'`).test(x.s)).map((x) => x.f)
  expect(asks).toEqual([])
})

test('B17: the library is data and nothing else, and has one reader', () => {
  const files = readdirSync('src/library', { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => f.name); expect(files.length).toBeGreaterThan(8); expect(files.filter((f) => !f.endsWith('.json'))).toEqual([])
  // the blocks are read by one file of the engine, until pieces are entries like any other (docs/plan.md, stage 6)
  const wrong = ['core', 'adapters', 'stage', 'ui', 'app'].flatMap((l) => read(l).flatMap(({ f, s }) => [...s.matchAll(/from\s+['"]([^'"]*library\/[^'"]+)['"]/g)].map((m) => `${f} reads ${m[1].replace(/.*library\//, '')}`))).filter((x) => !x.startsWith('library.ts reads '))
  expect(wrong.sort()).toEqual(['blocks.ts reads blocks/bodice.json', 'blocks.ts reads blocks/trousers.json']) // this list may only get shorter
})
