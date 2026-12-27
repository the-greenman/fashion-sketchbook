// Drives the running app as a person would and keeps what it looked like. usage: node scripts/shoot-app.mjs <outdir> [size...]
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright')
import { mkdirSync } from 'node:fs'
const out = process.argv[2]; mkdirSync(out, { recursive: true })
const SIZES = { desk: [1280, 800], tab: [820, 1180], phone: [390, 844] }
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
await Promise.all((process.argv.slice(3).length ? process.argv.slice(3) : Object.keys(SIZES)).map(async (n) => {
  const [width, height] = SIZES[n], p = await b.newPage({ viewport: { width, height } }), t0 = Date.now()
  const shot = (k) => p.screenshot({ path: `${out}/${n}_${k}.png` }), log = (...a) => console.log(n, ((Date.now() - t0) / 1000).toFixed(1), ...a)
  p.on('pageerror', (e) => log('ERR', e.message)); p.on('console', (m) => m.type() === 'error' && log('console', m.text()))
  try {
    await p.goto(process.env.URL ?? 'http://localhost:5199/?empty'); await p.waitForFunction('window.studio?.croquis', null, { timeout: 25000 }); await shot('0open')
    await p.getByRole('button', { name: 'New page' }).click()
    const r = await p.locator('.ink').boundingBox(), at = (x, y) => [r.x + ((x + 0.75) / 1.5) * r.width, r.y + (1 - (y + 0.12) / 2.25) * r.height]
    const draw = async (pts) => { await p.mouse.move(...at(...pts[0])); await p.mouse.down(); for (const q of pts) await p.mouse.move(...at(...q), { steps: 3 }); await p.mouse.up() }
    // a dress, half of it, with mirror on
    await p.getByRole('button', { name: 'Crayon: broad, grainy colour' }).click(); await p.getByRole('button', { name: 'Draw both sides at once' }).click(); await p.getByRole('button', { name: 'Red' }).click(); await shot('1colour')
    await p.keyboard.press('p')
    await draw([[0, 1.526], [0.06, 1.57], [0.1, 1.69], [0.15, 1.668], [0.15, 1.548], [0.17, 1.45], [0.125, 1.264], [0.2, 1.036], [0.3, 0.654], [0.34, 0.491], [0.2, 0.458], [0, 0.436]])
    await p.keyboard.press('c')
    for (let y = 0.5; y < 1.35; y += 0.08) await draw([[0.02, y], [0.1, y + 0.03]])
    await shot('2drawn')
    await p.getByRole('button', { name: 'Turn', exact: true }).click(); await p.waitForFunction("window.studio.mode==='turn'"); log('sewn', await p.evaluate('window.studio.worn.map(w=>w.piece.name).join()')); await p.waitForTimeout(1500); await shot('3turn')
    await p.getByRole('button', { name: 'Walk', exact: true }).click(); await p.evaluate('window.studio.advance(150)'); await shot('4walk'); log('step ms', await p.evaluate('window.studio.stepMs.toFixed(1)'))
    await p.getByRole('button', { name: 'Page', exact: true }).click(); await p.keyboard.press('h'); await p.mouse.click(...at(0, 0.9)); await p.waitForTimeout(200); await shot('5card')
    await p.getByRole('button', { name: 'Wardrobe' }).click(); await p.waitForTimeout(300); await shot('6wardrobe')
    log('sideways scroll', await p.evaluate('document.documentElement.scrollWidth>innerWidth'))
  } catch (e) { log('STOP', e.message.split('\n')[0]); await shot('stop') }
  await p.close()
}))
await b.close()
