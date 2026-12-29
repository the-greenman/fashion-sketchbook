import { readFileSync } from 'node:fs'
import { beforeAll, expect, test } from 'vitest'
import { pagePose, parseBody, snapshot } from '../src/adapters/figure-gltf.ts'
import { CutEdges, type Bench } from '../src/app/cut-edges.svelte.ts'
import type { EdgeOf } from '../src/core/garment.ts'
import { dist, type Pt } from '../src/core/geom.ts'
import { Mould } from '../src/core/mould.ts'
import { alongAt, dragged, edgeName, foreseen, forTheOther, meets, pinsOn, samePins, shift, type Move, type MovePin } from '../src/core/moved.ts'
import { tailor } from '../src/core/pattern.ts'
import { layOut } from '../src/core/pieces.ts'
import { ORDERS } from './cutter-contract.ts'

let mould: Mould
beforeAll(async () => { const b = readFileSync('public/body.glb'), body = await parseBody(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer); pagePose(body); mould = new Mould(snapshot(body)) })
const upright = (s: 1 | -1): EdgeOf => { const line: Pt[][] = [Array.from({ length: 11 }, (_, i): Pt => [0, i / 50])]; return { piece: 'a', edge: 'side.r', long: 0.2, from: [0, 0], to: [0, 0.2], line, drafted: line, kept: [0, 1], out: [s, 0] } }

test('an edge starts with a pin at each end and one in the middle, on what is left of it', () => {
  expect(pinsOn(upright(1)).map((p) => [p.at, p.end])).toEqual([[0, true], [0.5, false], [1, true]]); expect(pinsOn({ ...upright(1), kept: [0.5, 1] }).map((p) => p.at)).toEqual([0.5, 0.75, 1])
  const put = pinsOn(upright(1), [{ at: 0.5, by: [0.02, 0] }], [0.25, 0.27]); expect(put.map((p) => p.at)).toEqual([0, 0.25, 0.5, 1]); expect(put[1].by).toEqual([0.02, 0]) // a pin put in changes nothing until it is dragged
})
test('a dragged pin goes no further than an edge can, and the rest stays', () => {
  const p = pinsOn(upright(1)), n = dragged(p, 1, [0.3, -0.01]); expect(n[1].by).toEqual([0.1, -0.01]); expect(n[0].by).toEqual([0, 0]); const seen = foreseen(upright(1), [], dragged(p, 1, [0.03, 0])); expect(seen.line[0][5][0]).toBeCloseTo(0.03); expect(seen.line[0][0]).toEqual([0, 0]); expect(seen.long).toBeGreaterThan(0.205)
  expect(alongAt(upright(1), [], [0.01, 0.05])).toBeCloseTo(0.25, 2); expect(shift([], 0.5)).toEqual([0, 0])
})
test('the other edge goes as far outwards, whichever way that is', () => {
  const pins: MovePin[] = [{ at: 0, by: [0.02, 0.01] }], got = forTheOther(upright(1), upright(-1), pins); expect(got).toEqual([{ at: 0, by: [-0.02, 0.01] }]); expect(forTheOther(upright(1), upright(-1), [])).toEqual([]); expect(samePins(got, [{ at: 0, by: [-0.02, 0.01] }, { at: 1, by: [-0.02, 0.01] }])).toBe(true); expect(samePins(got, pins)).toBe(false); expect(samePins([], [])).toBe(true)
})
test('what comes of two lengths is said in words', () => {
  expect(meets(0.2, 0.201)).toBe('The two are the same length.'); expect(meets(0.21, 0.2)).toBe('This edge is 1.0 cm longer than the one it is sewn to. It is eased in, and that hardly shows.'); expect(meets(0.2, 0.25)).toContain('shorter than the one it is sewn to. The other is gathered in.')
  expect([edgeName('side.r'), edgeName('seam.side-front.l', 'Side front'), edgeName('cuff')]).toEqual(['side seam', 'seam to the side front', 'cuff'])
})

/** the sheet of pieces of a real garment, and what is put on it */
function sheet(kind: 'top' | 'dress' | 'skirt' | 'trousers', more = {}) {
  let moves: Move[] = []; const said: string[] = [], taps: Pt[] = [], put: unknown[] = []
  const bench = (): Bench => { const g = tailor(kind, ORDERS[kind].front, mould, { moves, ...more }).pattern!, l = layOut(g.panels.filter((p) => p.lines.length)); return { laid: { pieces: l.pieces.map((p, i) => ({ ...p, key: g.panels.filter((q) => q.lines.length)[i].key })) }, edges: g.edges!(), moves, pair: true } }
  let now = bench(); const make = () => new CutEdges(() => now, (e, pins) => { put.push([e.edge, pins]); moves = [...moves.filter((m) => m.piece !== e.piece || m.edge !== e.edge), ...(pins ? [{ piece: e.piece, edge: e.edge, pins }] : [])]; now = bench(); return true }, (t) => said.push(t), (at) => taps.push(at))
  return { c: make(), again: make, said, taps, put, get now() { return now } }
}
const mid = (l: Pt[][]) => l[0][l[0].length >> 1]
test('every edge lies on the outline of its piece as it is laid out, on both sides of the sheet', () => {
  for (const kind of ['top', 'dress', 'skirt', 'trousers'] as const) { const s = sheet(kind); expect(s.c.quiet.length, kind).toBeGreaterThan(7); for (const x of s.c.quiet) { expect(x.lines.length, x.name).toBeGreaterThan(0); const out = s.now.laid.pieces.filter((p) => p.key === x.e.piece).flatMap((p) => p.lines.flat()); for (const q of x.lines.flat()) expect(Math.min(...out.map((o) => dist(o, q))), x.name).toBeLessThan(0.03) } }
})
test('a tap chooses an edge and shows what it is sewn to; a dragged pin moves it; the other can follow; and it goes back', () => {
  const s = sheet('top'), side = s.c.quiet.find((x) => x.e.piece === 'bodice.front' && x.e.edge === 'side.r')!, at = mid(side.lines); s.c.down(at, 0.01); s.c.up(); expect(s.c.on).toEqual({ piece: 'bodice.front', edge: 'side.r' }); expect(s.c.mate!.e.piece).toBe('bodice.back'); expect(s.c.chosen!.name).toMatch(/side seam$/)
  const c = s.c.chosen!, pin = c.heads[1].at; s.c.down(pin, 0.01); s.c.move([pin[0] + 0.03, pin[1]]); expect(s.c.chosen!.heads[1].at[0]).toBeCloseTo(pin[0] + 0.03, 3); expect(s.c.chosen!.says).toContain('longer'); s.c.up(true); expect(s.put).toEqual([]) // a palm: nothing is done
  s.c.down(pin, 0.01); s.c.move([pin[0] + 0.03, pin[1]]); s.c.up(); expect(s.put).toHaveLength(1); const n = s.again(); n.choose(side.e); expect(n.chosen!.moved).toBe(true); expect(n.chosen!.e.long).toBeGreaterThan(side.e.long + 0.003); expect(n.level).toBe(false); const gap = (e: EdgeOf) => Math.abs(e.long - e.sewnTo!.long), before = gap(n.chosen!.e); expect(before).toBeGreaterThan(0.02)
  n.otherToo(); const both = s.again(); both.choose(side.e); expect(both.level).toBe(true); expect(gap(both.chosen!.e)).toBeLessThan(0.003); expect(both.chosen!.says).toBe('The two are the same length.'); both.asDrafted(); const back = s.again(); back.choose(side.e); expect(back.chosen!.moved).toBe(false)
})
test('a tap on the thread puts a pin in, a tap on a pin is for its slip, and it can be taken out; beside every edge the cloth is meant', () => {
  const s = sheet('top'), side = s.c.quiet.find((x) => x.e.piece === 'bodice.back' && x.e.edge === 'side.l')!; s.c.choose(side.e); const l = s.c.chosen!.lines[0], q = l[Math.round(l.length * 0.25)]; s.c.down(q, 0.008); s.c.up(); expect(s.c.chosen!.heads).toHaveLength(4); expect(s.c.pin).toBeDefined(); expect(s.put).toEqual([]); s.c.takePin(); expect(s.c.chosen!.heads).toHaveLength(3)
  s.c.down(l[0], 0.008); s.c.up(); expect(s.c.pin!.end).toBe(true); s.c.down([0, 0], 0.008); s.c.up(); expect(s.taps).toEqual([[0, 0]]); expect(s.c.on).toBeUndefined(); s.c.down([0, 0], 0.008); s.c.move([0.1, 0.1]); s.c.up(); expect(s.said[0]).toContain('Take a blue pin')
})
test('moved in or out, by a little or a lot, the other edge can always be made to meet it, and it goes the same way', () => {
  for (const by of [-0.03, -0.015, 0.015, 0.03]) { const s = sheet('top'), e = s.c.quiet.find((x) => x.e.piece === 'bodice.front' && x.e.edge === 'side.l')!.e; s.c.choose(e); const pin = s.c.chosen!.heads[1].at; s.c.down(pin, 0.01); s.c.move([pin[0] + by, pin[1]]); s.c.up()
    const n = s.again(); n.choose(e); n.otherToo(); const both = s.again(); both.choose(e); expect(Math.abs(both.chosen!.e.long - both.chosen!.e.sewnTo!.long), `${by}`).toBeLessThan(0.003); expect(both.level).toBe(true)
    const m = s.now.moves.find((x) => x.piece === 'bodice.back')!.pins.find((p) => p.at > 0.3 && p.at < 0.7)!, side = both.mate!.e; expect(Math.sign(m.by[0] * side.out[0] + m.by[1] * side.out[1])).toBe(-Math.sign(by)) }
})
test('the leg of trousers: an outseam let out, and the back follows it', () => {
  const s = sheet('trousers'), e = s.c.quiet.find((x) => x.e.edge.startsWith('outseam') && /front/.test(x.e.piece))!.e, drafted = e.long - e.sewnTo!.long; s.c.choose(e); const h = s.c.chosen!.heads[1].at; s.c.down(h, 0.01); s.c.move([h[0] + 0.03, h[1]]); s.c.up(); const n = s.again(); n.choose(e); expect(n.chosen!.moved).toBe(true); n.otherToo(); const both = s.again(); both.choose(e); expect(both.level).toBe(true); expect(Math.abs(both.chosen!.e.long - both.chosen!.e.sewnTo!.long - drafted)).toBeLessThan(0.004)
})
test('the two lengths are said beside the edges: on the sheet, and on no pin, no edge of the two and not on each other', () => {
  const s = sheet('top'), w = 0.75, h = 1.1, dot = 0.0022
  for (const { e } of [...s.c.quiet]) { s.c.letGo(); s.c.choose(e); const says = s.c.labels(dot, { x: 0, y: 0, w, h }), at = says.map((l) => l.at); expect(at).toHaveLength(s.c.mate ? 2 : 1)
    for (const q of at) { expect(q[0]).toBeGreaterThan(24 * dot); expect(q[0]).toBeLessThan(w - 24 * dot); for (const p of s.c.chosen!.heads) expect(Math.abs(p.at[0] - q[0]) > 24 * dot || Math.abs(p.at[1] - q[1]) > 8 * dot, `${e.piece} ${e.edge}`).toBe(true) }
    if (at[1]) expect(Math.abs(at[0][0] - at[1][0]) > 44 * dot || Math.abs(at[0][1] - at[1][1]) > 14 * dot, `${e.piece} ${e.edge}`).toBe(true) }
})
test('on the cloth of a narrow piece the piece is meant, close to an edge the edge, and beside the cloth the edge again', () => {
  const s = sheet('skirt'), x = s.c.quiet.find((q) => q.e.piece === 'skirt.side-front.r')!, at = mid(x.lines), way = x.label.out, off = (d: number): Pt => [at[0] + way[0] * d, at[1] + way[1] * d], tap = (q: Pt) => { s.c.letGo(); s.c.down(q, 0.05); s.c.up(); return s.c.on?.edge }
  expect(tap(off(-0.035))).toBeUndefined(); expect(s.taps).toHaveLength(1); expect(tap(off(-0.01))).toBe(x.e.edge); expect(tap(off(0.015))).toBeDefined(); expect(s.taps).toHaveLength(1)
})
test('a piece that was cut in two by the scissors still has its edges, each part where it lies', () => {
  const s = sheet('dress', { seams: [{ id: 'mine', side: 'front', line: [[-0.4, 0.8], [0.4, 0.8]] }] }); expect(s.now.laid.pieces.some((p) => p.key.includes('/mine'))).toBe(true); const x = s.c.quiet.find((q) => q.e.piece === 'skirt.front' && q.e.edge === 'seam.side-front.r')!; expect(x.lines).toHaveLength(2); expect(x.e.long).toBeCloseTo(sheet('dress').c.quiet.find((q) => q.e.piece === 'skirt.front' && q.e.edge === 'seam.side-front.r')!.e.long, 2)
})
