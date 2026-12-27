// The harder half: wardrobe, photo, cutting, seams, smooth cloth, export. usage: shoot-tour.mjs <outdir> <sample dir> <photo.jpg>
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright')
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
const [out, sample, photo] = process.argv.slice(2); mkdirSync(out, { recursive: true })
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const run = async (n, [width, height], steps) => {
  const p = await b.newPage({ viewport: { width, height } }), t0 = Date.now(), log = (...a) => console.log(n, ((Date.now() - t0) / 1000).toFixed(1), ...a)
  p.on('pageerror', (e) => log('ERR', e.message)); p.on('console', (m) => m.type() === 'error' && log('console', m.text()))
  await p.route('**/sample-book.json', (r) => r.fulfill({ path: sample + '/sample-book.json' })); await p.route('**/ink/*.webp', (r) => r.fulfill({ path: sample + '/ink/' + r.request().url().split('/').pop() }))
  let k = 0; const shot = (s) => p.screenshot({ path: `${out}/${n}_${k++}${s}.png` }), press = (name) => p.getByRole('button', { name, exact: true }).click()
  try { await p.goto(process.env.URL ?? 'http://localhost:5199/'); await p.waitForFunction('window.studio?.croquis'); 
    const at = async (x, y) => { const r = await p.locator('.ink').boundingBox(); return [r.x + ((x + 0.75) / 1.5) * r.width, r.y + (1 - (y + 0.12) / 2.25) * r.height] }
    await steps({ p, shot, press, log, at, drag: async (pts) => { await p.mouse.move(...(await at(...pts[0]))); await p.mouse.down(); for (const q of pts) await p.mouse.move(...(await at(...q)), { steps: 4 }); await p.mouse.up() } })
  } catch (e) { log('STOP', e.message.split('\n').slice(0, 2).join(' ')); await shot('stop') }
  await p.close()
}
const D = [1280, 800], L = [1180, 820], T = [820, 1180], only = process.env.ONLY?.split(',')
const scribble = async (p, at, part, pts) => { await p.getByRole('button', { name: part, exact: true }).click(); await p.mouse.move(...(await at(...pts[0]))); await p.mouse.down(); for (const q of pts) await p.mouse.move(...(await at(...q)), { steps: 5 }); await p.mouse.up() }
const dressUp = async ({ p, shot, press, log }) => { // a new outfit from the wardrobe
  await press('New page'); await press('Wardrobe'); await shot('empty'); const on = () => p.evaluate("studio.worn.map(w=>w.piece.name).join()+' | '+studio.says"), tiles = p.locator('.tiles button')
  await tiles.first().click(); log(await on()); await shot('one'); await tiles.last().click(); log(await on()); await press('Pink'); await press('Print'); await press('Dots'); await shot('dyed'); await press('Pages'); await shot('pages')
  await press('All'); await press('Turn'); await p.waitForFunction("studio.mode==='turn'&&!studio.busy"); await p.waitForTimeout(1000); await shot('turn'); await press('Walk'); await p.evaluate('studio.advance(150)'); await shot('walk')
  await press('Close'); await p.getByLabel('Wind').fill('90'); log('air', await p.evaluate('studio.air')); await p.evaluate('studio.advance(60)'); await shot('wind'); await press('Save a picture or 3D model'); await shot('save')
}
const tours = {
  dress: [L, dressUp], dresstall: [T, dressUp], dressphone: [[390, 844], dressUp],
  cut: [D, async ({ p, shot, press, log, drag }) => { await p.keyboard.press('x'); await drag([[-0.4, 0.98], [0, 0.96], [0.4, 0.98]]); log('after cut', await p.evaluate('studio.worn.map(w=>w.piece.name).join()+" | "+studio.says')); await shot('cut'); await press('Wardrobe'); await shot('shelf') }],
  cloth: [D, async ({ p, shot, press, log, at }) => { // from pencil to cloth
    await p.keyboard.press('h'); await p.mouse.click(...(await at(0, 0.9))); await shot('pencil'); await press('Paint: on the cloth'); await shot('paint'); await p.locator('.slip').getByRole('button', { name: 'Unroll' }).last().click(); await p.getByLabel('Sketch over it').fill('0'); await press('Main colour'); await shot('filled'); await press('All its colours'); await shot('colours'); await press('Cloth'); await press('Denim'); await shot('denim'); await press('Cotton')
    await p.getByText('Pattern', { exact: true }).click(); await press('Sew along my line instead'); await p.getByText('More', { exact: true }).click(); await press('Change seams'); await shot('seams'); const n = await p.evaluate('studio.current.piece.edges?.length??0'); const q = await p.evaluate('(()=>{const o=studio.current.piece.outlines[0];return o.reduce((a,b)=>b[1]<a[1]?b:a)})()'); await p.mouse.click(...(await at(...q))); log('edges', n, '->', await p.evaluate('studio.current.piece.edges?.length??0')); await press('Undo'); await press('Sew along my line instead'); const [x, y] = await at(0.02, 0.9)
    await press('Turn'); await p.waitForFunction("studio.mode==='turn'&&!studio.busy"); await p.waitForTimeout(1200); await shot('turn')
    // draw on the cloth from here, then look at the back
    await p.keyboard.press('p'); const s = await p.evaluate('studio.undoable'); await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + 30, y + 60, { steps: 8 }); await p.mouse.move(x - 20, y + 110, { steps: 8 }); await p.mouse.up(); log('drew on cloth', await p.evaluate('studio.undoable') - s); await shot('drawn')
    const g = await p.evaluate(async () => { const b = await studio.model(); return [...new Uint8Array(await b.arrayBuffer())] }); writeFileSync(out + '/model.glb', Buffer.from(g)); log('glb kB', g.length >> 10)
  }],
  angle: [L, async ({ p, shot, press, log, drag }) => { // turn the figure, draw from there, look from the front, walk
    const st = async (l) => log(l, await p.evaluate("[studio.mode,studio.angle,studio.worn.map(w=>w.piece.name+'@'+(w.piece.angle??0)+(studio.flat.includes(w)?' flat':'')).join(),studio.says].join(' | ')")), turn = async (dx) => { await p.keyboard.press('h'); await p.mouse.move(250, 790); await p.mouse.down(); await p.mouse.move(250 + dx, 790, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(900) }, still = () => p.waitForFunction("!studio.busy")
    await press('Turn'); await p.waitForFunction("studio.mode==='turn'&&!studio.busy"); await p.waitForTimeout(1200); await press('Page'); await st('not turned by hand: page stays'); await press('Turn'); await still(); await p.waitForTimeout(1200)
    await turn(-120); await shot('turned'); await press('Page'); await st('page'); await shot('page'); await p.keyboard.press('p')
    await drag([[-0.13, 1.5], [-0.17, 1.2], [-0.3, 0.8], [0.45, 0.72], [0.2, 1.15], [0.13, 1.5], [0, 1.45], [-0.13, 1.5]]); await shot('drawn'); await press('Turn'); await still(); await p.waitForTimeout(1200); await st('sewn'); await shot('sewn')
    await press('Page'); await st('page again'); await shot('flat'); await press('Back to the front'); await st('front'); await shot('front'); await p.evaluate("studio.tool='hand';studio.selected=studio.worn.find(w=>w.piece.angle).piece.id"); await p.getByText('More', { exact: true }).click(); await shot('card'); await press('Go to its drawing'); await st('its drawing'); await press('Separate'); await st('separate'); await shot('separate'); await press('Close')
    await press('Walk'); await still(); await p.evaluate('studio.advance(160)'); await shot('walk'); await press('Page'); await st('back'); await p.reload(); await p.waitForFunction('window.studio?.croquis'); await st('reloaded'); await shot('reloaded')
  }],
  offcut: [L, async ({ p, shot, press, log, drag }) => { // trim a corner, then take the cut back
    const st = async (l) => log(l, await p.evaluate("studio.worn.map(w=>w.piece.name+':'+w.piece.kind).join()+' | '+studio.says")); await st('start')
    await p.keyboard.press('x'); await drag([[0.12, 0.45], [0.24, 0.65], [0.42, 0.8]]); await st('corner cut'); await shot('cut'); await p.waitForTimeout(700); await p.reload(); await p.waitForFunction('window.studio?.croquis'); await p.evaluate("studio.tool='hand';studio.selected=studio.worn.at(-1).piece.id"); await press('Put back together'); await st('put back after a reload'); await shot('back')
    await p.keyboard.press('x'); await drag([[-0.4, 1.17], [0, 1.16], [0.4, 1.17]]); await st('waist cut'); await shot('waist')
  }],
  open: [L, async ({ p, shot, press, log, drag }) => { // stray marks never stop the page from turning
    const st = async (l) => log(l, await p.evaluate("[studio.angle,'loose '+!!studio.page.loose,'open '+studio.stray,'aside '+(studio.page.aside?.length??0),studio.says].join(' | ')"))
    await p.keyboard.press('e'); await drag([[-0.6, 1.8], [-0.5, 1.7]]); await st('eraser on nothing'); await p.evaluate('studio.goTo(1.2)'); await st('turned')
    await p.keyboard.press('p'); await drag([[-0.5, 1.6], [-0.4, 1.2], [-0.5, 0.9]]); await p.evaluate('studio.goTo(0)'); await st('line left behind'); await shot('front'); await p.evaluate('studio.goTo(1.2)'); await st('back at the line'); await shot('ringed')
    await press('Rub it out'); await st('rubbed out'); await shot('gone'); await p.evaluate('studio.goTo(0)'); await st('front')
    await p.keyboard.press('p'); await drag([[0.5, 1.6], [0.45, 1.2]]); await press('Turn'); await p.waitForFunction("studio.mode==='turn'&&!studio.busy"); await p.waitForTimeout(1200); await press('Page'); await st('through Turn'); await shot('again'); await press('Turn'); await p.waitForFunction("studio.mode==='turn'&&!studio.busy"); await press('Page'); await st('Page pressed at once')
  }],
  photo: [T, async ({ p, shot, press, log }) => {
    const t = Date.now(); await p.locator('input[type=file]').setInputFiles(photo); await p.waitForSelector('svg .region'); log('read ms', Date.now() - t, 'found', await p.locator('.region').count()); await shot('found')
    await press('Lift onto a page'); await p.waitForFunction("studio.worn.length&&!document.querySelector('.region')"); await shot('lifted'); await press('Turn'); await p.waitForFunction("studio.mode==='turn'&&!studio.busy"); await p.waitForTimeout(1200); await shot('turn')
  }],
}
await Promise.all(Object.entries(tours).filter(([k]) => !only || only.includes(k)).map(([k, v]) => run(k, ...v))); await b.close()
