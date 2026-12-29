// The bodice and the trouser block, drafted for any body by FreeSewing (MIT): Bella with the sleeve that fits its armhole, and Titan.
// `scripts/build-block.ts` and `build-trouser-block.ts` draft them for the figure and write them into the library. The app fetches this file only when somebody changes a measurement.
// @ts-expect-error it comes without types
import { Bella } from '@freesewing/bella'
// @ts-expect-error it comes without types
import { Titan } from '@freesewing/titan'
import type { Blocks, Drafter } from '../core/blocks.ts'

type XY = { x: number; y: number }
const pt = (q: XY) => [+(q.x / 1000).toFixed(5), +(-q.y / 1000).toFixed(5)]
const runs = (path: any) => { const out: number[][][] = []; let at = [0, 0]
  for (const o of path.ops) { if (o.type === 'close') continue; const to = pt(o.to); if (o.type === 'move') { at = to; continue }
    if (o.type === 'line') { if (Math.hypot(at[0] - to[0], at[1] - to[1]) > 1e-4) out.push([at, to]) }
    else { const a = at, b = pt(o.cp1), c = pt(o.cp2); out.push(Array.from({ length: 25 }, (_, i) => { const t = i / 24, u = 1 - t; return [0, 1].map((k) => +(u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * to[k]).toFixed(5)) })) }
    at = to } return out }
const drafted = (Design: any, measurements: object, options: object) => { const p = new Design({ measurements, complete: false, options }); p.draft(); const { error } = p.setStores[0].logs; if (error.length) throw new Error(error.join()); return p.parts[0] }

export const draft: Drafter = {
  bodice(tape) {
    // --- the block, darts drawn straight so that both sides of one match
    const p = drafted(Bella, tape.measurements, { waistDartCurve: 0, bustDartCurve: 0, bustDartLength: 0.75, waistDartLength: 0.8 }), F = p['bella.frontSideDart'], B = p['bella.back'], S = p['bella.sleeve'], pick = (part: any, names: string[]) => Object.fromEntries(names.map((n) => [n, pt(part.points[n])]))
    return { measurements: tape.measurements, waistY: tape.waistY, hpsY: tape.hpsY,
      front: { runs: runs(F.paths.seam), at: pick(F, ['bustDartTip', 'bustDartTop', 'bustDartBottom', 'waistDartTip', 'waistDartLeft', 'waistDartRight', 'armhole', 'sideHem', 'cfHem']) },
      back: { runs: runs(B.paths.seam), at: pick(B, ['dartTip', 'dartBottomLeft', 'dartBottomRight', 'armhole', 'waistSide', 'cbWaist']) },
      // the sleeve head, from the front of the underarm over the top to the back of it; its length is the armhole's. Below it the app cuts the sleeve as long and as wide as it was drawn.
      sleeve: { cap: runs(S.paths.sleevecap).flatMap((r, i) => (i ? r.slice(1) : r)), at: pick(S, ['bicepsRight', 'bicepsLeft', 'sleeveTip', 'wristRight', 'wristLeft']) } } as unknown as Blocks['bodice']
  },
  trousers(tape) {
    const options = { waistbandWidth: 0 }
    const p = drafted(Titan, tape.measurements, options), F = p['titan.front'], B = p['titan.back']
    // --- each piece from the waist to the fork, in one frame: x inwards from the outseam, y up from the level of the fork. Below that the app cuts each leg as it was drawn.
    const piece = (part: any, flip: 1 | -1, curve: string) => { const P = part.points, fork = pt(P.fork), to = ([x, y]: number[]) => [+(flip * x).toFixed(5), +(y - fork[1]).toFixed(5)]
      const loop = runs(part.paths.seam).flatMap((r, i) => (i ? r.slice(1) : r)).map(to), near = (q: number[]) => { let b = 0; loop.forEach((v, i) => { if (Math.hypot(v[0] - q[0], v[1] - q[1]) < Math.hypot(loop[b][0] - q[0], loop[b][1] - q[1])) b = i }); return b }
      const walk = (a: number, b: number) => { const out = [loop[a]], n = loop.length - 1; for (let i = a; i !== b; ) { i = (i + flip + n) % n; out.push(loop[i]) } return out }
      const wOut = near(to(pt(P.styleWaistOut))), wIn = near(to(pt(P.styleWaistIn))), f = near([flip * fork[0], 0]), down = walk(wOut, near(to(pt(P.floorOut)))), k = down.findIndex((v) => v[1] <= 0), a = down[k - 1], b = down[k], t = a[1] / (a[1] - b[1])
      const centre: number[][] = [loop[wIn]]; for (let i = wIn; i !== f; ) { i = (i - flip + (loop.length - 1)) % (loop.length - 1); centre.push(loop[i]) }
      return { side: [...down.slice(0, k), [+(a[0] + (b[0] - a[0]) * t).toFixed(5), 0]], centre, start: to(pt(P[curve + 'SeamCurveStart'])), max: to(pt(P[curve + 'SeamCurveMax'])) } }
    return { measurements: tape.measurements, options, waistY: tape.waistY, seatY: tape.seatY, crotchY: tape.crotchY, front: piece(F, 1, 'crotch'), back: piece(B, -1, 'cross') } as unknown as Blocks['trousers']
  },
}
