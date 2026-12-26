// Makes the sketchbook people see first, by using the app itself. usage: make-samples.mjs <outdir> [cases.json next to photos]
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright')
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'; import { dirname, join } from 'node:path'
const [out, cases] = process.argv.slice(2); mkdirSync(join(out, 'ink'), { recursive: true })
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: 1280, height: 800 } })
p.on('pageerror', (e) => console.log('ERR', e.message))
await p.goto('http://localhost:5199/?empty'); await p.waitForFunction('window.studio?.croquis')
if (cases) {
  const list = JSON.parse(readFileSync(cases, 'utf8')).map((c) => ({ ...c, src: 'data:image/jpeg;base64,' + readFileSync(join(dirname(cases), c.photo)).toString('base64') }))
  for (const c of list) console.log(c.name, await p.evaluate(async (c) => {
    const { PhotoImport } = await import('/src/app/photo-import.svelte.ts'), s = window.studio
    const f = new PhotoImport(await createImageBitmap(await (await fetch(c.src)).blob()), s.joints()), k = f.h / 1200, sc = (q) => [q[0] * k, q[1] * k]
    if (c.cut) { f.tool = 'cut'; for (const l of c.cut) f.line([l[0], [(l[0][0] + l[1][0]) / 2, (l[0][1] + l[1][1]) / 2], l[1]].map(sc)); f.tool = 'choose' }
    f.chosen = []; for (const a of c.at) f.tap(sc(a)); f.joints = Object.fromEntries(Object.entries(c.joints).map(([j, q]) => [j, sc(q)]))
    const { poseOf } = await import('/src/core/pose.ts'), pose = c.pose === false ? undefined : poseOf(f.joints, 1); s.addPhoto(f.lift(s.joints(pose)), pose); await new Promise((r) => setTimeout(r, 50)); s.rename(c.name); return s.worn.map((w) => w.piece.name).join()
  }, c))
} else {
  const { stroke } = await import('./sample-drawings.mjs'); await stroke(p)
}
const data = await p.evaluate(async () => {
  const s = window.studio, B = await import('/src/core/book.ts'); let book = s.book
  const empty = book.pages.filter((q) => !q.worn.length); book = { ...book, pages: book.pages.filter((q) => q.worn.length) }; if (!book.pages.length) throw new Error('nothing drawn')
  const ink = {}; for (const id of B.inkIds(book)) ink[id] = s['inks'].get(id).toDataURL('image/webp', 0.9)
  return { book, ink, empty: empty.length }
})
const ink = {}; for (const [id, url] of Object.entries(data.ink)) { writeFileSync(join(out, 'ink', id + '.webp'), Buffer.from(url.split(',')[1], 'base64')); ink[id] = `ink/${id}.webp` }
writeFileSync(join(out, 'sample-book.json'), JSON.stringify({ book: data.book, ink })); console.log(data.book.pages.map((q) => q.name + ': ' + q.worn.length).join(', ')); await b.close()
