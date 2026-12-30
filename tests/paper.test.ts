import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { pagePose, parseBody, snapshot } from '../src/adapters/figure-gltf.ts'
import { pdf } from '../src/adapters/pdf.ts'
import type { Order } from '../src/core/cutter.ts'
import { finished, type Finished } from '../src/core/finished.ts'
import { area, dist, inside, type Pt } from '../src/core/geom.ts'
import { booklet, steps } from '../src/core/making-up.ts'
import { narrow } from '../src/core/openings.ts'
import { seams } from '../src/core/match.ts'
import { nearest } from '../src/core/moved.ts'
import { drawnIn, grown, HEM, MARGIN, pagesOf, PAPERS, printed, SPARE, spread, wordsWide, wrapped, type Mark } from '../src/core/paper.ts'
import { house } from '../src/core/pattern.ts'
import { ORDERS } from './cutter-contract.ts'

const b = readFileSync('public/body.glb'), body = await parseBody(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer); pagePose(body)
const cutter = house(snapshot(body)), [A4] = PAPERS, layers = (k: string) => /^(waistband|sleeve-cuff|collar)/.test(k)
const teeth: Pt[] = [[0.275, 0.6], [0.24, 0.68], [0.2, 0.6], [0.16, 0.68], [0.12, 0.6], [0.08, 0.68], [0.04, 0.6]], side: Pt[] = [[0.115, 1.366], [0.165, 1.1], ...teeth]
const all: Record<string, Order> = { ...ORDERS, open: { ...ORDERS.dress, made: { front: 'open' } }, band: { ...ORDERS.skirt, made: { waist: 'band' } }, sleeves: { ...ORDERS.top, sleeve: { length: 0.8, width: [[0, 1.1], [1, 1.5]] }, made: { cuffs: 'cuff' } }, own: { ...ORDERS.dress, seams: [{ id: 'q', side: 'front', line: [[-0.3, 1], [0.3, 1]] }] } as Order, toothed: { ...ORDERS.skirt, front: [[0, 1.36], ...side, [0, 0.68], ...side.toReversed().map(([x, y]): Pt => [-x, y])] } }
const made = Object.fromEntries(Object.entries(all).map(([k, o]) => { const p = cutter.cut(o).pattern!, l = finished(p), s = seams(p.edges!(true)); return [k, { o, l, s, p: printed(l, s, layers) }] }))
const ring = (l: Pt[]) => [...l, l[0]], ask = (o: Order) => ({ name: 'Mine', kind: o.kind, made: o.made, sizes: cutter.sizes }), texts = (l: readonly Mark[]) => l.flatMap((m) => ('text' in m ? [m] : [])), find = (k: string, key: string) => made[k].p.find((p) => p.key === key)!

test('cloth to spare is put outside, as wide as it is said, and a tight inward curve does not cross itself', () => {
  const sq: Pt[] = [[0, 0], [1, 0], [1, 1], [0, 1]], g = grown(sq, [0.02, 0.01, 0.01, 0.01]); expect(area(g)).toBeCloseTo(1.02 * 1.03, 6)
  const cup: Pt[] = [[0, 0], [1, 0], [1, 1], ...Array.from({ length: 21 }, (_, i): Pt => [0.5 + 0.005 * Math.cos((i / 20) * Math.PI), 1 - 0.1 * Math.sin((i / 20) * Math.PI)]), [0, 1]], n = grown(cup, cup.map(() => 0.01))
  for (let i = 0; i < n.length; i++) for (let j = i + 2; j < n.length; j++) { if (!i && j === n.length - 1) continue; const [a, c, d, e] = [n[i], n[(i + 1) % n.length], n[j], n[(j + 1) % n.length]], t = (p: Pt, q: Pt, r: Pt) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); expect(t(a, c, d) * t(a, c, e) < -1e-12 && t(d, e, a) * t(d, e, c) < -1e-12, `${i} ${j}`).toBe(false) }
})
test('round every piece there is cloth to spare: 1 cm at a seam, 2 cm at a hem, and never less', () => {
  for (const [k, { p, l }] of Object.entries(made)) for (const q of p) { const f = l.find((x) => x.key === q.key)!, cut = q.cut.map(ring); if (q.raw) continue
    for (const e of f.edges) if (e.to.length && !e.edge.includes('-dart-')) for (const v of e.line.slice(3, -3)) { const at = nearest(cut, v); if (!q.cut.some((c) => inside(c, ...v))) continue; expect(at.d, `${k} ${q.key} ${e.edge}`).toBeGreaterThan(SPARE * 0.8); expect(at.d, `${k} ${q.key} ${e.edge}`).toBeLessThan(SPARE * 1.05) } }
  const s = find('skirt', 'skirt.back'), sewn = made.skirt.l.find((x) => x.key === 'skirt.back')!.outlines[0]; expect(Math.min(...sewn.map((v) => v[1])) - s.box[1]).toBeCloseTo(HEM, 3); expect(s.hem).toBe(true)
})
test('a hem of points has nothing to spare, on any piece of the garment', () => { expect(made.toothed.p.every((p) => p.raw && !p.hem)).toBe(true); expect(made.skirt.p.some((p) => p.raw)).toBe(false) })
test('a piece and its twin are printed once, and all that is worn is cut', () => {
  for (const [k, { p, l }] of Object.entries(made)) expect(p.reduce((n, q) => n + q.times / (layers(q.key) ? 2 : 1), 0), k).toBe(l.reduce((n, f) => n + (k === 'open' && /\.front$/.test(f.key) ? 2 : 1), 0))
  expect(made.trousers.p.map((p) => [p.name, p.times, p.turned])).toEqual([['Front leg', 2, true], ['Back leg', 2, true]]); expect(find('open', 'bodice.front')).toMatchObject({ name: 'Front', times: 2 }); expect(find('sleeves', 'sleeve-cuff.r').times).toBe(4)
})
test('the numbers at the edges are those of the seams, and a notch has one that meets it', () => {
  const says = (k: string, key: string) => new Set(texts(find(k, key).marks).map((m) => m.text)); expect([...says('trousers', 'leg.front.r')].sort()).toEqual(['1', '2', '3']); expect([...says('trousers', 'leg.back.r')].sort()).toEqual(['1', '2', '4']); expect(says('own', 'skirt.front/q.a').has('A')).toBe(true); expect(says('own', 'skirt.front/q.b').has('A')).toBe(true)
  const notches = (k: string, key: string) => find(k, key).marks.filter((m) => 'line' in m && m.as === 'cut' && m.line.length === 2).length; expect(notches('sleeves', 'sleeve.r')).toBe(6) // at the armhole one in front and two at the back, one on each side of the seam under the arm, one at the cuff
})
test('an edge that is longer than what it is sewn to says how short it is made, and then they are equally long', () => {
  const edge = (piece: string, long: number, to: string): Finished => ({ ...made.dress.l[0], key: piece, edges: [{ edge: 'waist', long, line: [[0, 0], [long, 0]], to: [{ piece: to, edge: 'waist' }] }] }) as Finished
  const d = drawnIn([edge('skirt.front', 0.4, 'bodice.front'), edge('bodice.front', 0.3, 'skirt.front')]); expect([...d]).toEqual([['skirt.front waist', { to: expect.closeTo(0.3, 9), gather: true }]])
})
test('the skirt of a dress is cut to the waist of its top, so nothing there is gathered', () => { for (const k of ['dress', 'open', 'own']) expect([...drawnIn(made[k].l).keys()].filter((e) => /waist/.test(e)), k).toEqual([]) })

/** where a point of a piece lies, as counted from the upper left corner of its sheet, in millimetres */
const lies = (at: Pt, [x, y]: Pt): Pt => [x * 1000 + at[0], -(y * 1000 + at[1])]
test('the pages hold every line at life size, no two pieces lie on each other, and no page is empty', () => {
  for (const paper of PAPERS) for (const [k, { p }] of Object.entries(made)) {
    const W = paper.wide - 2 * MARGIN, H = paper.tall - 2 * MARGIN, sheets = spread(p, paper), n = sheets.flatMap((s) => s.pages.filter(Boolean)); expect(n).toEqual(n.map((_, i) => i + 1)); expect(sheets.flatMap((s) => s.on)).toHaveLength(p.length)
    for (const s of sheets) { const boxes = s.on.map(({ p: q, at }) => [...lies(at, [q.box[0], q.box[3]]), ...lies(at, [q.box[2], q.box[1]])]); boxes.forEach((a, i) => boxes.slice(i + 1).forEach((c) => expect(a[0] < c[2] && c[0] < a[2] && a[1] < c[3] && c[1] < a[3], k).toBe(false)))
      for (const { p: q, at } of s.on) for (const v of q.cut.flat()) { const [x, y] = lies(at, v), c = Math.floor(x / W), r = Math.floor(y / H); expect(x >= 0 && y >= 0 && c < s.across && r < s.down, `${k} ${q.key}`).toBe(true); expect(s.pages[r * s.across + c], `${k} ${q.key}`).toBeGreaterThan(0) } }
    expect(pagesOf(sheets, paper, 'Mine')).toHaveLength(n.length)
  }
})
test('no words are cut in two by the edge of a page', () => {
  for (const [k, { p }] of Object.entries(made)) for (const page of pagesOf(spread(p, A4), A4, 'Mine')) for (const m of texts(page.inside)) { const x0 = m.at[0], x1 = x0 + wordsWide(m.text, m.size); for (const e of [MARGIN, A4.wide - MARGIN]) expect(x0 < e - 0.5 && x1 > e + 0.5 && m.at[1] > MARGIN && m.at[1] < A4.tall - MARGIN, `${k}: ${m.text}`).toBe(false) }
})
test('it is sewn in the order of the numbers, every seam is spoken of, and what is narrow is left open', () => {
  for (const [k, { o, l, s, p }] of Object.entries(made)) {
    const list = steps(l, s, p, ask(o)), sew = list.filter((x) => !/^(Before|When|What is only|Join the pieces)/.test(x.head)).flatMap((x) => x.seams).map(Number); expect(new Set(sew), k).toEqual(new Set(s.map((x) => x.n))); expect(sew.filter((n) => s[n - 1].turn !== 'ends'), k).toEqual(s.filter((x) => x.turn !== 'ends').map((x) => x.n))
    for (const x of list) expect(x.text).not.toMatch(/undefined|NaN|right side/)
  }
  expect(narrow(made.dress.l, ask(ORDERS.dress))!.waist).toBeLessThan(0.65); expect(narrow(made.open.l, ask(all.open))).toBeUndefined(); expect(steps(made.trousers.l, made.trousers.s, made.trousers.p, ask(ORDERS.trousers)).map((x) => x.head)).toEqual(expect.arrayContaining(['Join the legs', 'Finish the edges']))
  const zip = { ...ask(ORDERS.dress), made: { back: 'zip' } }; expect(steps(made.dress.l, made.dress.s, made.dress.p, zip)[1].text).toContain('You chose a zip at the back. This pattern has no seam there') // a pattern that could not be parted
})
test('words are broken between words and fit', () => { const l = wrapped('one two three four five six seven', 4, 20); expect(l.join(' ')).toBe('one two three four five six seven'); for (const t of l) expect(wordsWide(t, 4)).toBeLessThanOrEqual(20) })
test('the file is a PDF of the size of the paper, its places are where it says, and odd letters do no harm', () => {
  for (const paper of PAPERS) {
    const { l, s, o } = made.dress, pages = booklet(l, s, { ...ask(o), name: 'Zoë’s (new) dress \\ 流' }, paper), f = Buffer.from(pdf(pages, paper, 'Zoë’s')).toString('latin1'); expect(f.startsWith('%PDF-1.4')).toBe(true); expect(f.match(/\/Type \/Page /g)).toHaveLength(pages.length); expect(f).toContain(`/MediaBox [0 0 ${paper.id === 'a4' ? '595.28 841.89' : '612 792'}]`); expect(f).toContain('/PrintScaling /None'); expect(f).not.toMatch(/NaN|undefined|Infinity/)
    const x = Number(/startxref\n(\d+)/.exec(f)![1]); expect(f.slice(x, x + 4)).toBe('xref'); [...f.slice(x).matchAll(/^(\d{10}) 00000 n/gm)].forEach((m, i) => expect(f.slice(Number(m[1]), Number(m[1]) + 12)).toContain(`${i + 1} 0 obj`)); for (const m of f.matchAll(/\/Length (\d+) >>\nstream\n/g)) expect(f.slice(m.index + m[0].length + Number(m[1]), m.index + m[0].length + Number(m[1]) + 10)).toBe('\nendstream')
    expect(f).toContain('<5a6feb9273')
  }
})
test('the square on the first page is 5 cm', () => {
  const { l, s, o } = made.skirt, [first] = booklet(l, s, ask(o), A4), sq = first.over.find((m) => 'line' in m) as { line: Pt[] }; expect(dist(sq.line[0], sq.line[1])).toBeCloseTo(50, 6); expect(dist(sq.line[1], sq.line[2])).toBeCloseTo(50, 6)
})
