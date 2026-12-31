import { existsSync, readFileSync } from 'node:fs'
import { beforeAll, describe, expect, test } from 'vitest'
import { isPicture, srsStore, unpack, type Engine, type Files } from '../src/adapters/srs/store.ts'
import * as B from '../src/core/book.ts'
import type { SavedBook } from '../src/core/book.ts'
import { PLAIN } from '../src/core/cloth.ts'
import { JOINTS, type Joints } from '../src/core/register.ts'
import { letGo, movePin, pinned } from '../src/core/edge.ts'
import { addNote, changeNote } from '../src/core/note.ts'
import { ORDERS } from './cutter-contract.ts'
import { pagePose, parseBody, snapshot } from '../src/adapters/figure-gltf.ts'
import { Workroom } from '../src/core/cutter.ts'
import { handed } from '../src/core/finished.ts'
import { house } from '../src/core/pattern.ts'

const wasm = 'vendor/srs-bindings/srs_bindings_bg.wasm', types = readFileSync('src/adapters/srs/notebook.srspkg.json', 'utf8')
/** a disk, and what was done to it last */
function disk() {
  const all = new Map<string, Uint8Array>(), last = { put: [] as string[], drop: [] as string[] }
  const files: Files = { async open() { return { files: Object.fromEntries([...all].filter(([p]) => !isPicture(p))), pictures: [...all.keys()].filter(isPicture) } }, async read(p) { return all.get(p) }, async write(put, drop) { for (const [p, b] of Object.entries(put)) all.set(p, b.slice()); for (const p of drop) all.delete(p); last.put = Object.keys(put); last.drop = drop } }
  return { files, all, last }
}
/** a notebook with something of everything in it. Its drawings are words. */
function full() {
  const a = B.addSheet(B.emptyBook<string>(), 'ink a', 'lines a'), b = B.addSheet(a.book, 'ink b', 'lines b'), posed = B.poseSheet(b.book, b.id, { hips: 1, back: -2, shoulders: 3.5, arm_l: 4, fore_l: 5, arm_r: 6, fore_r: 7, thigh_l: 8, calf_l: 9, thigh_r: 10, calf_r: 11 })
  const d = B.addGarment(posed, a.id, 'dress', pinned(ORDERS.dress.front, 'dress'), PLAIN, 'df', 'db'), s = B.addGarment(d.book, b.id, 'skirt', pinned(ORDERS.skirt.front, 'skirt'), { ...PLAIN, cloth: 'denim', colour: '#24305e' }, 'sf', 'sb')
  const of = (k: B.Book<string>, id: string) => k.garments.find((g) => g.id === id)!, e = of(s.book, d.id).tries[0].edge, hem = e.left.pins.find((p) => p.id === 'hem')!.p, uneven = { ...movePin(letGo(e, 'left', 'hem')!, 'left', 'hem', [-hem[0], hem[1] - 0.1], false), back: { mid: [[0, 1.4], [0.04, 1.41], [0.08, 1.42]] as [number, number][] } }
  let k = B.edit(s.book, d.id, { makings: { slit: 'left' }, fit: { arm_l: true, arm_r: false, legs: true } }); k = B.cutPattern(k, d.id, of(k, d.id).tries[0].id); k = B.edit(k, d.id, { cut: { ...of(k, d.id).cut!, edge: uneven, sleeves: true, sleeve: 'puff' } }); k = B.cutPattern(k, d.id, of(k, d.id).tries[0].id); k = B.cutPattern(k, s.id, of(k, s.id).tries[0].id)
  k = B.addSeam(B.dressPiece(k, d.id, 'skirt.front', { cloth: 'satin' }), d.id, 'front', [[-0.2, 1], [0.2, 1.05]]).book; k = B.paintPieces(k, d.id, { 'skirt.front': 'paint' })
  const [one, two] = k.outfits; k = { ...k, outfits: [{ ...one, wears: [d.id, s.id] }, { ...two, wears: [s.id] }] } // the skirt is worn in both
  k = B.signed(B.addOutfit(k, 'Its idea').book, k) // an assistant's
  k = addNote(k, 'n1', { what: 'outfit', id: k.outfits[0].id }, 'Like walking out of the sea.\nHeavy at the hem.', { kind: 'aim' }); k = addNote(k, 'n2', { what: 'garment', id: d.id, pin: { half: 'left', id: 'hem', side: 'front' } }, 'Does it drag?', { kind: 'question' }); k = addNote(k, 'n3', { what: 'sketch', id: a.id }, 'From the beach.'); k = addNote(k, 'n4', { what: 'garment', id: d.id, piece: 'skirt.front' }, 'Satin here')
  const asked = k; k = B.signed(addNote(k, 'n5', { what: 'garment', id: d.id }, 'A little.', { to: 'n2' }), asked)
  k = B.edit(B.addPrint(B.addPrint(k, { id: 'sea', name: 'Sea', times: 4, marks: [{ shape: 'path', d: 'M0 50 Q25 30 50 50', line: '#2b6cb0', width: 4 }, { shape: 'path', d: 'M0 0L9 0L9 9Z', at: [[10, 10], [50.5, 60]], fill: 'dark' }] }), { id: 'rain', name: 'Rain', times: 2, by: 'assistant', marks: [{ shape: 'dot', r: 3, at: [[50, 50]], fill: 'light' }, { shape: 'box', w: 2, h: 20, at: [[0, 0]], fill: 'dark', line: 'light', width: 0.5 }] }), s.id, { made: { ...PLAIN, print: 'sea' } })
  k = B.edit(k, s.id, { cut: { ...of(k, s.id).cut!, edging: { name: 'Teeth', wide: 0.05, deep: 0.04, line: [[0, 0], [50, 100], [100, 0]], by: 'assistant' }, measures: { waist: 0.7, hip: 0.98 }, moves: [{ piece: 'skirt.back', edge: 'seam.side-back.l', pins: [{ at: 0.25, by: [0, -0.01] }], by: 'assistant' }, { piece: 'skirt.front', edge: 'seam.side-front.r', pins: [{ at: 0, by: [0, 0] }, { at: 1, by: [0.02, 0] }] }] } }) // an assistant's, on a pattern of yours
  k = { ...k, hands: [{ on: s.id, what: 'garment', topic: 'hem', by: 'assistant', when: 1700000000000, times: 2 }, { on: a.id, what: 'sketch', topic: 'drawing', when: 1700000100000, times: 9 }] }
  const joints = Object.fromEntries(JOINTS.map((j, i) => [j, [i, i * 2.5]])) as Joints; k = B.knowFigure(B.knowFigure(k, { lines: 'figure a', pose: posed.sheets[1].pose, joints }), { lines: 'figure b', joints }); k = B.addPaper(k, 'photo', [a.id, b.id])
  return { book: k, dress: d.id, skirt: s.id, sheet: a.id }
}
/** its patterns without what they were cut for: the first types had no place for that */
const bareOf = ({ cut, was }: B.Garment<string>) => { const plain = (c?: B.Cut) => { if (!c) return; const { makings: _, edge: { pairs: __, ...edge }, ...rest } = c; return { ...rest, edge } }; return { cut: plain(cut), was: plain(was) } }
const J = (x: unknown) => JSON.parse(JSON.stringify(x))

test('the SRS engine is here to be tested with', () => { expect(existsSync(wasm), 'run: node scripts/fetch-srs.mjs').toBe(true) })
describe.runIf(existsSync(wasm))('a notebook kept in SRS', () => {
  let engine: Engine
  beforeAll(async () => { const m = await import('../vendor/srs-bindings/srs_bindings.js'); m.initSync({ module: readFileSync(wasm) }); engine = m.SrsRepository })
  const put = async (store: Awaited<ReturnType<typeof srsStore>>, book: B.Book<string>) => { const down = await B.saved(book, async (ink) => { await store.putInk(ink, new Blob([ink])); return ink }); await store.save(down); return J(down) }

  test('comes back the same, with everything there can be in it, and SRS finds nothing wrong', async () => {
    const d = disk(), store = await srsStore(engine, types, d.files); expect(await store.load()).toBeUndefined()
    const down = await put(store, full().book); expect(store.faults()).toEqual([])
    const again = await srsStore(engine, types, d.files); expect(J(await again.load())).toEqual(down); expect(await (await again.getInk('paint'))!.text()).toBe('paint'); expect(await again.getInk('nothing')).toBeUndefined(); expect(again.faults()).toEqual([])
    const book = (await B.opened(await again.load(), async (id) => id))!; expect(J(await B.saved(book, async (x) => x))).toEqual(down)
  })
  test('writes only what changed, before and after it is opened again', async () => {
    const d = disk(), store = await srsStore(engine, types, d.files), f = full(); await put(store, f.book); d.last.put = []; await put(store, f.book); expect(d.last.put).toEqual([])
    const next = B.edit(f.book, f.skirt, { made: { ...PLAIN, colour: '#ff0000' } }), again = await srsStore(engine, types, d.files); await again.load(); d.last.put = []; await put(again, next)
    expect(d.last.put.filter((p) => p.startsWith('records/'))).toEqual([expect.stringMatching(/garment/)]); expect(d.last.put.some(isPicture)).toBe(false); expect(d.last.drop).toEqual([]); expect(d.last.put.length).toBeLessThan(4)
  })
  test('follows what is thrown away, taken out and forgotten, and leaves no picture behind', async () => {
    const d = disk(), f = full(), first = await srsStore(engine, types, d.files); await put(first, f.book); const store = await srsStore(engine, types, d.files); await store.load()
    let k = B.addTry(f.book, f.dress, f.book.garments.find((g) => g.id === f.dress)!.tries[0].id, 'f2', 'b2').book; k = B.throwAway(k, 'try', k.garments.find((g) => g.id === f.dress)!.tries[1].id); k = B.throwAway(k, 'garment', f.skirt); k = B.throwAway(k, 'sketch', f.sheet); k = B.throwAway(k, 'outfit', k.outfits[1].id)
    const down = await put(store, k); expect(store.faults()).toEqual([]); expect(J(await (await srsStore(engine, types, d.files)).load())).toEqual(down)
    const back = B.takeOut(k, f.skirt), up = await put(store, back); expect(store.faults()).toEqual([]); expect(J(await (await srsStore(engine, types, d.files)).load())).toEqual(up)
    const { basket: _, ...bare } = k, few = await put(store, { ...bare, garments: [], sheets: k.sheets.slice(1), outfits: [{ ...k.outfits[0], sheets: [k.sheets[1].id], wears: [] }] }); expect(store.faults()).toEqual([]); expect([...d.all.keys()].filter(isPicture)).toHaveLength(5) /* the sketch that is left, the two figures the notebook knows, and the photo it is on */; expect(J(await (await srsStore(engine, types, d.files)).load())).toEqual(few)
  })
  test('leaves alone what another SRS tool has put in the repository', async () => {
    const d = disk(), f = full(), store = await srsStore(engine, types, d.files); await put(store, f.book)
    const m = await import('../vendor/srs-bindings/srs_bindings.js'), r = m.SrsRepository.load_archive(await store.archive()), before = new Set(d.all.keys())
    const o = f.book.outfits[0], list = (r.list_containers('{}') as Map<string, string>[]).map((c) => Object.fromEntries(c instanceof Map ? c : Object.entries(c))), box = list.find((c) => c.title === o.name)!.containerId
    const talk = r.open_mcp_session(); talk.handle(JSON.stringify({ jsonrpc: '2.0', id: 0, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'another tool', version: '1' } } }))
    const said = JSON.parse(talk.handle(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'note_create', arguments: { title: 'Ask about the hem', sections: [{ name: 'body', content: 'Is it long enough?' }], containerId: box } } }))!), ask = JSON.parse(said.result.content[0].text).instanceId as string
    const tree = r.export_tree(), files: [string, Uint8Array][] = (tree instanceof Map ? [...tree] : Object.entries(tree)).filter(([p]) => !p.startsWith('.srs/cache/')), note = files.map(([p]) => p).filter((p) => !before.has(p)); expect(note.length).toBeGreaterThan(0); await d.files.write(Object.fromEntries(files), [])
    const again = await srsStore(engine, types, d.files); await again.load(); await put(again, B.addTry(f.book, f.dress, f.book.garments.find((g) => g.id === f.dress)!.tries[0].id, 'f2', 'b2').book); expect([...d.all].some(([p, b]) => p.startsWith('records/') && new TextDecoder().decode(b).includes(ask))).toBe(true)
    expect([...d.all.keys()].some((p) => p.startsWith(`containers/${box}/`) && p.includes(ask))).toBe(true) // still in its outfit, though what lies there has changed; expect(again.faults()).toEqual([])
  })
  test('comes back out of its file, with its name, and a file of something else is refused in words', async () => {
    const d = disk(), store = await srsStore(engine, types, d.files, () => 'Summer'), down = await put(store, full().book), other = disk(); await other.files.write(unpack(engine, await store.archive()), [])
    const back = await srsStore(engine, types, other.files); expect(back.title).toBe('Summer'); expect(J(await back.load())).toEqual(down); expect(await (await back.getInk('ink a'))!.text()).toBe('ink a')
    expect(() => unpack(engine, new Uint8Array([1, 2, 3]))).toThrow('has to be a .srs file'); const strange = engine.create(JSON.stringify({ namespace: 'a.b', title: 'Minutes' })); expect(() => unpack(engine, strange.export_archive())).toThrow('no sketchbook in this file')
  })
  test('handed over, it has its finished pieces and what it uses of the library with it, and a piece is the same record the next time', async () => {
    const glb = readFileSync('public/body.glb'), body = await parseBody(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length) as ArrayBuffer); pagePose(body); const room = new Workroom(house(snapshot(body)))
    const f = full(), d = disk(), store = await srsStore(engine, types, d.files), down = await put(store, f.book), along = (b: B.Book<string>) => handed(b, (id) => room.made(b.garments.find((g) => g.id === id)!.cut!).pattern)
    const seen = (bytes: Uint8Array) => { const l = Object.entries(unpack(engine, bytes)).filter(([p]) => p.startsWith('records/')).map(([, b]) => JSON.parse(new TextDecoder().decode(b))).filter((r) => r.fieldValues); return { pieces: new Map(l.filter((r) => r.typeName === 'cut-piece').map((r) => [r.fieldValues.key as string, r])), parts: l.filter((r) => r.typeName === 'library-part').map((r) => `${r.fieldValues.shelf} ${r.fieldValues.key}`).sort() } }
    const one = seen(await store.archive(along(f.book))); expect(store.faults()).toEqual([]); expect(one.parts).toEqual(expect.arrayContaining(['cloth cotton', 'cloth satin', 'kind dress', 'kind skirt', 'sleeve puff']))
    const front = one.pieces.get(`${f.skirt}/now/skirt.front`)!.fieldValues; expect(front.cloth).toBe('cotton'); expect(front.outlines[0].outline_points.length).toBeGreaterThan(4); expect(front.cut_edges.find((e: any) => e.piece_edge === 'seam.side-front.r').sewn_to).toEqual([{ sewn_piece: 'skirt.side-front.r', sewn_edge: 'seam.front' }])
    const redyed = B.edit(f.book, f.skirt, { made: { ...PLAIN, colour: '#112233' } }); await put(store, redyed); const two = seen(await store.archive(along(redyed))); expect([...two.pieces].map(([k, r]) => `${k} ${r.instanceId}`).sort()).toEqual([...one.pieces].map(([k, r]) => `${k} ${r.instanceId}`).sort()); expect(two.pieces.get(`${f.skirt}/now/skirt.front`)!.fieldValues.colour).toBe('#112233')
    const other = disk(); await other.files.write(unpack(engine, await store.archive()), []); const back = await srsStore(engine, types, other.files); await back.load(); await put(back, f.book); expect(J(await (await srsStore(engine, types, other.files)).load())).toEqual(down) // the sketchbook reads its own patterns, not the pieces
    await put(store, B.throwAway(f.book, 'garment', f.skirt)); expect(store.faults()).toEqual([])
  })
  test('the example for other readers opens, is sound, and has pieces that name each other', async () => {
    const d = disk(); await d.files.write(unpack(engine, new Uint8Array(readFileSync('examples/flame-outfit.srs'))), []); const s = await srsStore(engine, types, d.files), b = (await s.load()) as SavedBook; expect(s.faults()).toEqual([]); expect(b.garments.map((g) => g.name).sort()).toEqual(['Bell top', 'Flame skirt'])
    const l = [...d.all].filter(([p]) => p.startsWith('records/')).map(([, x]) => JSON.parse(new TextDecoder().decode(x))).filter((r) => r.typeName === 'cut-piece').map((r) => r.fieldValues); expect(l).toHaveLength(10); expect([...d.all].filter(([p, x]) => p.startsWith('records/') && new TextDecoder().decode(x).includes('"piece-picture"')).length).toBe(8)
    for (const p of l) for (const e of p.cut_edges) for (const t of e.sewn_to ?? []) expect(l.some((q) => q.cut_from === p.cut_from && q.piece === t.sewn_piece && q.cut_edges.some((x: any) => x.piece_edge === t.sewn_edge))).toBe(true)
  })
  test('shows a record as it is written, and the way from a pattern to its tracing, its sketch and back', async () => {
    const d = disk(), f = full(), store = await srsStore(engine, types, d.files); await put(store, f.book); const g = f.book.garments.find((x) => x.id === f.dress)!, c = store.card('pattern', `${f.dress}/now`)!
    expect(c).toMatchObject({ type: 'pattern', name: 'Dress 1, pattern', key: `${f.dress}/now`, by: 'person', lies: [f.book.outfits[0].name], joined: [{ how: 'derived-from', to: { type: 'tracing', name: 'Dress 1, try 1' } }] }); expect(c.says).toContain('cut by'); expect(c.named.map((n) => [n.field, n.by.name]).sort()).toEqual([['cut_for', 'Dress 1, pattern, its makings'], ['pattern', 'Dress 1']]); expect(c.fields.find((x) => x.name === 'kind')!.text).toBe('dress')
    const t = store.card(c.joined[0].to.id)!; expect(t.key).toBe(g.tries[0].id); expect(t.fields.find((x) => x.name === 'front')!.text).toBe('a picture'); expect(t.joins).toHaveLength(2) // the pattern and the one before it
    const s = store.card(t.joined[0].to.id)!; expect(s).toMatchObject({ type: 'sketch', key: f.sheet }); expect(s.named.map((n) => n.by.type).sort()).toEqual(['change', 'garment', 'note', 'notebook', 'outfit', 'paper-page']); expect(store.card('note', 'n5')!.by).toBe('assistant')
    expect(store.count).toBe(d.all.size ? [...d.all.keys()].filter((p) => p.startsWith('records/')).length : 0); expect(store.card('garment', 'zz')).toBeUndefined(); expect(store.card('zz')).toBeUndefined()
  })
  test('a notebook kept with the types from before notes takes the new ones, and then holds notes', async () => {
    const d = disk(), f = full(), { edging: ___, moves: ____, measures: _____m, ...plainCut } = f.book.garments.find((g) => g.id === f.skirt)!.cut!, { notes: _, prints: __, hands: _____, figures: ______, papers: _______, ...bare } = B.edit(B.edit(f.book, f.skirt, { made: PLAIN, cut: plainCut }), f.dress, bareOf(f.book.garments.find((g) => g.id === f.dress)!)), old = await srsStore(engine, readFileSync('tests/notebook-1.0.0.srspkg.json', 'utf8'), d.files); await put(old, bare)
    const store = await srsStore(engine, types, d.files); await store.load(); const down = await put(store, f.book); expect(down.notes).toHaveLength(5); expect(store.faults()).toEqual([]); const again = await srsStore(engine, types, d.files); expect(J(await again.load())).toEqual(down); expect(again.faults()).toEqual([])
    d.last.put = []; await put(again, changeNote(f.book, 'n4', { text: 'Silk here' })); expect(d.last.put.filter((p) => p.startsWith('records/'))).toEqual([expect.stringMatching(/note/)])
  })
  test('is a repository any SRS tool can read: an outfit is a container, a garment is in each that wears it, and one file holds it all', async () => {
    const d = disk(), store = await srsStore(engine, types, d.files), f = full(); await put(store, f.book)
    const m = await import('../vendor/srs-bindings/srs_bindings.js'), r = m.SrsRepository.load_archive(await store.archive()), plain = (x: unknown): any => (x instanceof Map ? Object.fromEntries([...x].map(([k, v]) => [k, plain(v)])) : Array.isArray(x) ? x.map(plain) : x)
    expect(plain(r.validate()).summary).toMatchObject({ errors: 0, warnings: 0 })
    const by = (n: string) => plain(r.list_records('{}')).find((x: any) => x.displayLabel === n)?.record.createdBy; expect([by('Its idea').kind, by(f.book.outfits[0].name).kind, by('Teeth').kind]).toEqual(['ai', 'human', 'ai'])
    const told = plain(r.list_relations('{}')).map((x: any) => `${x.sourceLabel} ${x.relationType} ${x.targetLabel}`); expect(told).toEqual(expect.arrayContaining(['Dress 1, pattern derived-from Dress 1, try 1', 'Dress 1, try 1 derived-from Outfit 1, sketch'])); expect(told).toHaveLength(5)
    const box = plain(r.list_containers('{}')).find((c: any) => c.title === f.book.outfits[0].name).containerId, lie = plain(r.get_container_outline(box)).entries.map((e: any) => [plain(r.list_records('{}')).find((x: any) => x.instanceId === e.instanceId).displayLabel, e.depth]); expect(lie).toEqual(expect.arrayContaining([['Like walking out of the sea.', 1], ['Does it drag?', 1], ['A little.', 2]])); expect([by('A little.').kind, by('Does it drag?').kind]).toEqual(['ai', 'human'])
    const skirt = plain(r.list_records('{}')).find((x: any) => x.record.typeName === 'garment' && x.record.fieldValues.key === f.skirt); expect(plain(r.list_containers('{}')).map((c: any) => c.title)).toEqual(expect.arrayContaining(f.book.outfits.map((o) => o.name))); expect(plain(r.containers_for_instance(skirt.instanceId))).toHaveLength(2)
    expect(plain(r.list_attachments('{}')).entries).toHaveLength(B.inkIds(await B.saved(f.book, async (x) => x)).size)
  })
})
