// Drafts src/library/blocks/trousers.json: FreeSewing's trouser block (Titan, MIT) for the figure in public/body.glb.
// usage, from the project folder: node scripts/draft.mjs scripts/build-trouser-block.ts waistbandWidth=0
// Draft it again whenever the figure, LEG_PADDING or LEG_GAP change.
import { readFileSync, writeFileSync } from 'node:fs'
// @ts-expect-error it comes without types
import { Titan } from '@freesewing/titan'
const root = new URL('..', import.meta.url).pathname.replace(/\/$/, '')
const { pagePose, parseBody, snapshot } = await import(root + '/src/adapters/figure-gltf.ts'), { Mould } = await import(root + '/src/core/mould.ts'), { Legs } = await import(root + '/src/core/leg.ts'), { bodyField } = await import(root + '/src/core/figure.ts'), { LEG_PADDING } = await import(root + '/src/core/sim.ts')
const file = readFileSync(root + '/public/body.glb'), body = await parseBody(file.buffer.slice(file.byteOffset, file.byteOffset + file.length) as ArrayBuffer); pagePose(body)
const fig = snapshot(body), m = new Mould(fig), legs = new Legs(fig), mm = (v: number) => Math.round(v * 1000), skin = bodyField(fig, ['torso', 'leg'])
const { waistY } = JSON.parse(readFileSync(root + '/src/library/blocks/bodice.json', 'utf8')), crotch = legs.crotch, knee = fig.bones.find((b: any) => b.name === 'calf_l').a[1]
// --- what a dressmaker would write down
let seatY = crotch; for (let y = crotch; y < waistY; y += 0.01) if (m.ring(y).girth > m.ring(seatY).girth) seatY = y
const waist = m.ring(waistY), seat = m.ring(seatY)
// the seat is measured on the body the solver has: its legs are thicker than the figure's, hips included, and cloth cut for the figure would be stretched over them
const solid = new Legs(fig, LEG_PADDING), EASE = 0.008; for (let y = crotch + 0.01; y < waistY; y += 0.01) { const a = solid.ring(y, () => EASE), b = solid.ring(seatY, () => EASE); if (a.cf + a.cb > b.cf + b.cb) seatY = y }
const hips = solid.ring(seatY, () => EASE)
// the cross seam: down the middle of the front, between the legs, up the middle of the back, where the cloth will lie on that body, and a little under it
const UNDER = 0.012, { along } = await import(root + '/src/core/mould.ts'), corner = (y: number, back: boolean) => { const r = solid.ring(y, () => EASE); return (r.cf > 0 ? along(r, r.side + (back ? r.cb : -r.cf))[1] : NaN) as number }
const run = (z: (y: number) => number) => { let l = 0, py = waistY, pz = z(waistY); for (let y = waistY - 0.01; y > crotch; y -= 0.01) { const q = z(y); if (Number.isNaN(q)) break; l += Math.hypot(y - py, q - pz); py = y; pz = q } return { l: l + (py - crotch) + UNDER, z: pz } }
const f = run((y) => corner(y, false)), b = run((y) => corner(y, true)), under = f.z - b.z
const measurements = { waist: mm(waist.girth), waistBack: mm(waist.girth - 2 * waist.side), seat: mm(2 * (hips.cf + hips.cb)), seatBack: mm(2 * hips.cb), crossSeam: mm(f.l + b.l + under), crossSeamFront: mm(f.l + under * 0.45),
  knee: mm(legs.ring(knee).girth), waistToFloor: mm(waistY), waistToKnee: mm(waistY - knee), waistToHips: mm((waistY - seatY) * 0.45), waistToSeat: mm(waistY - seatY), waistToUpperLeg: mm(waistY - crotch) }
const options = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.split('='); return [k, +v] }))
const p = new Titan({ measurements, complete: false, options } as never) as any; p.draft()
const logs = p.setStores[0].logs; if (logs.error.length) throw new Error(logs.error.join()); if (logs.warn?.length) console.log('warnings', logs.warn)
type XY = { x: number; y: number }
const pt = (q: XY) => [+(q.x / 1000).toFixed(5), +(-q.y / 1000).toFixed(5)]
const runs = (path: any) => { const out: number[][][] = []; let at = [0, 0]
  for (const o of path.ops) { if (o.type === 'close') continue; const to = pt(o.to); if (o.type === 'move') { at = to; continue }
    if (o.type === 'line') { if (Math.hypot(at[0] - to[0], at[1] - to[1]) > 1e-4) out.push([at, to]) }
    else { const a = at, b = pt(o.cp1), c = pt(o.cp2); out.push(Array.from({ length: 25 }, (_, i) => { const t = i / 24, u = 1 - t; return [0, 1].map((k) => +(u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * to[k]).toFixed(5)) })) }
    at = to } return out }
const F = p.parts[0]['titan.front'], B = p.parts[0]['titan.back'], names = (part: any) => Object.fromEntries(Object.entries(part.points).filter(([, q]: any) => Number.isFinite(q.x) && Number.isFinite(q.y)).map(([n, q]: any) => [n, pt(q)]))
if (process.env.DUMP) { console.log(measurements, { waistY, seatY, crotch, knee }); for (const [n, part] of [['front', F], ['back', B]] as const) { console.log(n, 'paths', Object.keys(part.paths)); console.log(names(part)); console.log(runs(part.paths.seam).map((r) => `${r[0]} .. ${r.at(-1)} (${r.length})`)) } }
// --- each piece from the waist to the fork, in one frame: x inwards from the outseam, y up from the level of the fork. Below that the app cuts each leg as it was drawn.
const piece = (part: any, flip: 1 | -1, curve: string) => { const P = part.points, fork = pt(P.fork), to = ([x, y]: number[]) => [+(flip * x).toFixed(5), +(y - fork[1]).toFixed(5)]
  const loop = runs(part.paths.seam).flatMap((r, i) => (i ? r.slice(1) : r)).map(to), near = (q: number[]) => { let b = 0; loop.forEach((v, i) => { if (Math.hypot(v[0] - q[0], v[1] - q[1]) < Math.hypot(loop[b][0] - q[0], loop[b][1] - q[1])) b = i }); return b }
  const walk = (a: number, b: number) => { const out = [loop[a]], n = loop.length - 1, d = flip; for (let i = a; i !== b; ) { i = (i + d + n) % n; out.push(loop[i]) } return out }
  const wOut = near(to(pt(P.styleWaistOut))), wIn = near(to(pt(P.styleWaistIn))), f = near([flip * fork[0], 0]), down = walk(wOut, near(to(pt(P.floorOut)))), k = down.findIndex((v) => v[1] <= 0), a = down[k - 1], b = down[k], t = a[1] / (a[1] - b[1])
  const centre: number[][] = [loop[wIn]]; for (let i = wIn; i !== f; ) { i = (i - flip + (loop.length - 1)) % (loop.length - 1); centre.push(loop[i]) }
  return { side: [...down.slice(0, k), [+(a[0] + (b[0] - a[0]) * t).toFixed(5), 0]], centre, start: to(pt(P[curve + 'SeamCurveStart'])), max: to(pt(P[curve + 'SeamCurveMax'])) } }
const front = piece(F, 1, 'crotch'), back = piece(B, -1, 'cross')
if (process.env.DUMP) console.log(JSON.stringify({ front, back }))
writeFileSync(root + '/src/library/blocks/trousers.json', JSON.stringify({ measurements, options, waistY: +waistY.toFixed(3), seatY: +seatY.toFixed(3), crotchY: +crotch.toFixed(4), front, back }) + '\n')
console.log('written', JSON.stringify(measurements), 'front', front.side.length, front.centre.length, 'back', back.side.length, back.centre.length)
