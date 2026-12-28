// Drafts src/library/blocks/bodice.json: FreeSewing's bodice block (Bella, MIT) and the sleeve it fits to that bodice's armhole, for the figure in public/body.glb.
// There is one figure, so it is drafted once, here, and the app carries the result. Run again when the figure changes.
// usage: node scripts/draft.mjs scripts/build-block.ts
import { readFileSync, writeFileSync } from 'node:fs'
// @ts-expect-error it comes without types
import { Bella } from '@freesewing/bella'
import { pagePose, parseBody, snapshot } from '../src/adapters/figure-gltf.ts'
import { Mould } from '../src/core/mould.ts'

const file = readFileSync('public/body.glb'), body = await parseBody(file.buffer.slice(file.byteOffset, file.byteOffset + file.length) as ArrayBuffer); pagePose(body)
const m = new Mould(snapshot(body)), g = (y: number) => m.ring(y).girth, mm = (v: number) => Math.round(v * 1000)

// --- what a dressmaker would write down
let waistY = 1.3; for (let y = 1.3; y <= 1.46; y += 0.01) if (g(y) < g(waistY)) waistY = y
let bustY = 1.48; for (let y = 1.48; y < 1.62; y += 0.01) if (m.ring(y).p[6][1] > m.ring(bustY).p[6][1]) bustY = y
const top = (x: number) => { for (let y = 1.79; y > 1.5; y -= 0.004) if (m.shoulder.depthIn(x, y) > 0) return y; return 0 }
const hpsX = 0.056, hpsY = top(hpsX), tipX = 0.138, tipY = top(tipX)
// the front, from the neck end of the shoulder to the waist: a tape held taut over the skin, from the very top of the shoulder, straight across every hollow
const taut = (from: number, to: number) => { const h: number[][] = []; for (let i = 0; i <= 200; i++) { const y = from + ((to - from) * i) / 200, z = i ? m.shoulder.front(hpsX, y) : (m.shoulder.front(hpsX, from) + m.shoulder.back(hpsX, from)) / 2; if (Number.isNaN(z)) continue; while (h.length > 1 && (h.at(-1)![0] - h.at(-2)![0]) * (z - h.at(-2)![1]) - (h.at(-1)![1] - h.at(-2)![1]) * (y - h.at(-2)![0]) <= 0) h.pop(); h.push([y, z]) } return h }
const line = taut(hpsY, waistY), along = (to: number) => line.reduce((l, p, i) => (i && p[0] >= to - 1e-9 ? l + Math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1]) : l), 0), len = along(waistY), toBust = along(line.reduce((a, p) => (Math.abs(p[0] - bustY) < Math.abs(a - bustY) ? p[0] : a), 9))
const chest = g(bustY), waist = g(waistY)
const measurements = { chest: mm(chest), waist: mm(waist), waistBack: mm(waist * 0.49), underbust: mm(g(bustY - 0.08)), highBust: mm(chest * 0.94), bustSpan: 132, neck: mm(hpsX * 2 * 2.75), hpsToBust: mm(toBust), hpsToWaistFront: mm(len), hpsToWaistBack: mm(hpsY - waistY + 0.02), shoulderToShoulder: mm(tipX * 2 + 0.016), shoulderSlope: Math.round((Math.atan2(hpsY - tipY, tipX - hpsX) * 180) / Math.PI), biceps: 208, shoulderToWrist: 560, waistToArmpit: mm((hpsY - waistY) * 0.47), wrist: 128 }

// --- the block, darts drawn straight so that both sides of one match
const p = new Bella({ measurements, complete: false, options: { waistDartCurve: 0, bustDartCurve: 0, bustDartLength: 0.75, waistDartLength: 0.8 } } as never) as any; p.draft()
const err = p.setStores[0].logs.error; if (err.length) throw new Error(err.join())
type XY = { x: number; y: number }
const pt = (q: XY) => [+(q.x / 1000).toFixed(5), +(-q.y / 1000).toFixed(5)]
const runs = (path: any) => { const out: number[][][] = []; let at = [0, 0]
  for (const o of path.ops) { if (o.type === 'close') continue; const to = pt(o.to); if (o.type === 'move') { at = to; continue }
    if (o.type === 'line') { if (Math.hypot(at[0] - to[0], at[1] - to[1]) > 1e-4) out.push([at, to]) }
    else { const a = at, b = pt(o.cp1), c = pt(o.cp2); out.push(Array.from({ length: 25 }, (_, i) => { const t = i / 24, u = 1 - t; return [0, 1].map((k) => +(u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * to[k]).toFixed(5)) })) }
    at = to } return out }
const F = p.parts[0]['bella.frontSideDart'], B = p.parts[0]['bella.back'], S = p.parts[0]['bella.sleeve'], pick = (part: any, names: string[]) => Object.fromEntries(names.map((n) => [n, pt(part.points[n])]))
writeFileSync('src/library/blocks/bodice.json', JSON.stringify({ measurements, waistY: +waistY.toFixed(3), hpsY: +hpsY.toFixed(3),
  front: { runs: runs(F.paths.seam), at: pick(F, ['bustDartTip', 'bustDartTop', 'bustDartBottom', 'waistDartTip', 'waistDartLeft', 'waistDartRight', 'armhole', 'sideHem', 'cfHem']) },
  back: { runs: runs(B.paths.seam), at: pick(B, ['dartTip', 'dartBottomLeft', 'dartBottomRight', 'armhole', 'waistSide', 'cbWaist']) },
  // the sleeve head, from the front of the underarm over the top to the back of it; its length is the armhole's. Below it the app cuts the sleeve as long and as wide as it was drawn.
  sleeve: { cap: runs(S.paths.sleevecap).flatMap((r, i) => (i ? r.slice(1) : r)), at: pick(S, ['bicepsRight', 'bicepsLeft', 'sleeveTip', 'wristRight', 'wristLeft']) } }) + '\n')
console.log(measurements, 'front', runs(F.paths.seam).length, 'back', runs(B.paths.seam).length, 'sleeve head', Math.round(S.paths.sleevecap.length()), 'mm')
