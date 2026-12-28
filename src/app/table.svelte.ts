import { fetchBody, figureIn, pagePose, snapshot, type Body } from '../adapters/figure-gltf.ts'
import { saveFile } from '../adapters/save-file.ts'
import { createJoltSim } from '../adapters/sim-jolt.ts'
import { idbStore } from '../adapters/store-idb.ts'
import { Walker } from '../adapters/walker.ts'
import * as B from '../core/book.ts'
import type { Brush, Sample } from '../core/brush.ts'
import { clothOf, madeOf, PLAIN, twins, type Made, type PieceMade } from '../core/cloth.ts'
import { moves, Refused, type Command, type Who } from '../core/command.ts'
import { Workroom } from '../core/cutter.ts'
import { deskOf } from '../core/desk.ts'
import { Session } from '../core/session.ts'
import { mcp } from '../adapters/mcp.ts'
import { eyesOf } from './desk.ts'
import { Door } from './door.svelte.ts'
import { backOf, flip, frontOf, lay, movePin, pinned, pinsOf, type Edge } from '../core/edge.ts'
import type { Figure } from '../core/figure.ts'
import type { GarmentMesh } from '../core/garment.ts'
import { area, resample, type Pt } from '../core/geom.ts'
import { guessKind, type Kind } from '../core/kind.ts'
import { house } from '../core/pattern.ts'
import { silhouette, touched } from '../core/photo.ts'
import type { Layout } from '../core/pieces.ts'
import { formLines } from '../core/relief.ts'
import { highlighted } from '../core/pick.ts'
import { bend, poseKey, POSES, samePose, shift, straighten, type Pose } from '../core/pose.ts'
import { jointsOf, type Joints } from '../core/register.ts'
import type { ClothSim } from '../core/sim.ts'
import { mainColour } from '../core/smooth.ts'
import type { BookStore } from '../core/store.ts'
import { fromHalf, fromInk, halfSize, INK_H, INK_W, inkBlob, inkFrom, look, path, sheet, Stroke, tile, toInk } from '../stage/ink.ts'
import { Stage } from '../stage/stage.ts'

/** Where you are. Sketch and tracing are on the wooden table, pattern and figure on the cutting mat. `pick` is tracing paper laid down, before a garment is chosen. */
/** `pieces` is the pattern's second sheet: what was cut, laid flat. */
export type Place = 'sketch' | 'pick' | 'trace' | 'pattern' | 'pieces' | 'figure'
/** What is in hand. Pen, crayon and eraser make marks. Pins and edge change a garment's shape, and never make a mark. */
export type Tool = 'pen' | 'crayon' | 'eraser' | 'pin' | 'edge'
type Marks = 'pen' | 'crayon' | 'eraser'
const HAS: Record<Place, Tool[]> = { sketch: ['pen', 'crayon', 'eraser'], pick: [], trace: ['pen', 'crayon', 'eraser', 'pin', 'edge'], pattern: ['pin', 'edge'], pieces: [], figure: [] }
type C = HTMLCanvasElement; type Book = B.Book<C>; type Sheet = B.Sheet<C>; export type Garment = B.Garment<C>
export interface View { x: number; y: number; w: number; h: number }
const KINDS: Kind[] = ['top', 'skirt', 'dress', 'trousers'], FULL: View = { x: 0, y: 0, w: INK_W, h: INK_H }, MAT: Place[] = ['pattern', 'pieces', 'figure']

/**
 * What is on the table: which sheet of the notebook is in front of you, the tool in hand, and the figure that wears what is cut. No markup.
 * The notebook itself is a `Book` from the core, and every change to it is one of the core's own. This class only says which change, and shows the result.
 */
export class Table {
  place = $state<Place>('sketch'); tool = $state<Tool>('pen'); side = $state<B.Side>('front'); color = $state('#24305e'); size = $state({ pen: 7, crayon: 34, eraser: 40 })
  book = $state.raw<Book>(B.emptyBook()); sheet = $state(''); garment = $state(''); attempt = $state('')
  /** the shape the highlighter found, not yet a garment */
  found = $state.raw<{ outline: Pt[]; kind: Kind }>(); through = $state(35); /** the edge while a pin is being moved */ moving = $state.raw<Edge>(); 
  /** the part of the page a pattern sheet shows */
  view = $state.raw<View>(FULL); walking = $state(false); air = $state(0); says = $state(''); fetching = $state(false); busy = $state(''); undoable = $state(0); drawn = $state(0); live = $state.raw<Pt[]>([])
  readonly fig: Figure; readonly body: Pt[]; /** the notebook is kept in this browser */ readonly kept: boolean
  private past: (() => void)[] = []; private stroke?: Stroke; private line: Pt[] = []; private held?: string; private glow = sheet()
  private stage: Stage; private canvas: C; private walker: Walker; private room: Workroom; private sim?: ClothSim; private cloths = new Map<string, number>(); /** what each worn garment is made of: its own cloth first, then each that a piece has of its own, as the figure was given them */ private stuffs = new Map<string, Made[]>(); private owed = 0; private then = 0; private job = 0; private sewing = 0
  private store?: BookStore; private ids: WeakMap<C, string>; private timer = 0; private writing = Promise.resolve()
  private rig: Body; private stands = new Map<string, { outline: Pt[]; joints: Joints; fig: Figure }>(); private inner = new Map<string, Pt[][]>(); private faces = new Map<string, string>(); private under = new WeakMap<C, Map<string, C>>()

  /** Fetch the figure, and open the notebook kept in this browser if there is one. */
  static async open(canvas: C, bodyUrl: string): Promise<Table> {
    const body = await fetchBody(bodyUrl), ids = new WeakMap<C, string>(); let store = await Promise.race([idbStore(), new Promise<undefined>((ok) => setTimeout(ok, 3000))]).catch(() => undefined), // some frames neither open a store nor refuse one
      book: Book | undefined, told = ''
    try { const json = store && (await store.load()); if (json) book = await B.opened(json, async (id) => { const b = await store!.getInk(id), c = b ? await inkFrom(b) : sheet(); ids.set(c, id); return c }) }
    catch (e) { told = `${e instanceof Error ? e.message : 'The notebook could not be read.'} It is left as it is, and nothing is saved this time.`; store = undefined } // never write over what could not be read
    const t = new Table(canvas, body, book, store, ids); if (told) t.say(told)
    if (new URLSearchParams(location.search).has('desk')) (globalThis as { desk?: unknown }).desk = t.assistant // a door for trying the assistant's side by hand, until a relay is joined to it
    return t
  }
  constructor(canvas: C, bodyIn: Body, book?: Book, store?: BookStore, ids = new WeakMap<C, string>()) {
    pagePose(bodyIn); this.rig = bodyIn; this.canvas = canvas; this.stage = new Stage(canvas, bodyIn); this.stage.stand(false); this.stage.noPage()
    this.walker = new Walker(bodyIn); this.walker.update(0); this.fig = snapshot(bodyIn); this.room = new Workroom(house(this.fig)); this.body = silhouette(this.fig); this.stands.set('', { ...this.still, fig: this.fig }); this.store = store; this.kept = !!store; this.ids = ids
    if (book?.sheets.length) this.book = book; else { const s = sampleSheet(); this.book = B.addSheet(B.emptyBook<C>(), s.ink, s.lines).book }
    this.session = new Session<C>(this.book, this.room.world, (b) => this.shown(b)); this.sheet = this.book.sheets.at(-1)!.id; requestAnimationFrame(this.frame)
  }
  get sheets() { return this.book.sheets }
  get garments() { return this.book.garments }
  /** the name of the outfit a sketch belongs to */
  named(sheet: string) { return B.outfitOf(this.book, sheet)?.name ?? '' }
  get page() { return this.sheets.find((s) => s.id === this.sheet)! }
  get now() { return this.garments.find((g) => g.id === this.garment) }
  get tr() { return this.now?.tries.find((t) => t.id === this.attempt) }
  get mat() { return MAT.includes(this.place) }
  /** the tools that lie in the roll in this place */
  get tools() { return HAS[this.place] }
  /** the tool in hand makes marks */
  get marks() { return this.tool !== 'pin' && this.tool !== 'edge' }
  /** the outfit on the table: the one the sheet in front of you belongs to */
  get onTable() { return B.outfitOf(this.book, this.sheet)! }
  /** the garments traced from that outfit's own sketches */
  get outfit() { return B.own(this.book, this.onTable.id) }
  /** what that outfit's figure has on, from the skin out */
  get wearing() { return B.worn(this.book, this.onTable.id) }
  /** the edge being worked on: a try's on tracing paper, the pattern's own on the mat */
  private get base() { return this.place === 'pattern' ? this.now?.cut?.edge : this.tr?.edge }
  get shape() { return this.moving ?? this.base }
  /** the edge on the side in front of you, as seen on it */
  get edge() { const e = this.shape; return e && (this.side === 'front' ? frontOf(e) : flip(backOf(e))) }
  get pins() { const e = this.shape; return e ? pinsOf(e, this.side === 'back') : [] }
  /** which sheet in the piles is in front of you */
  get here() { return this.place === 'figure' ? 'f' : this.place === 'pieces' ? 'q' + this.garment : this.place === 'pattern' ? 'c' + this.garment : this.place === 'trace' ? 't' + this.attempt : 'p' + this.sheet }
  say(t: string) { this.says = t; clearTimeout(this.job); this.job = window.setTimeout(() => (this.says = ''), 5000) }
  go(p: Place) { this.piece = '';
    this.walking = false; this.live = []; this.fetching = false; if (p !== this.place) { this.past = []; this.undoable = 0 } if (p === 'sketch' || p === 'pick') this.wipe()
    this.view = p === 'pattern' ? this.around(this.now!.cut!.edge) : FULL; const shaped = this.place === 'trace' || this.place === 'pattern'; this.place = p; if (HAS[p].length && (!HAS[p].includes(this.tool) || (p === 'trace' && !shaped))) this.tool = HAS[p].includes('pin') ? 'pin' : 'pen' // a garment arrives with its pins showing
    this.drawn++; if (this.mat) void this.sew()
  }
  /** Pull a sheet out of the piles. */
  goto(here: string) {
    const k = here[0], x = here.slice(1)
    if (k === 'f') return this.go('figure')
    if (k === 'p') return this.turn(x)
    if (k === 'c') return this.toPattern(x)
    if (k === 'q') return this.toPattern(x, 'pieces')
    const g = this.garments.find((g) => g.tries.some((t) => t.id === x)); if (g) this.open(g.id, x)
  }

  // --- the notebook: every change is a new book, an earlier book is an undo step, and each is written down a moment later
  /** The notebook with no screen: the book, its count of changes and who made them. Every change goes through it, and it tells this class of each new book. */
  private session!: Session<C>
  get revision() { return this.session.revision }
  get log() { return this.session.log }
  /**
   * Do a command, whoever asks, or throw `Refused` with the reason. Undo takes it back. The figure is sewn again if cloth could have moved, and only dressed again if not.
   */
  run(c: Command, by: Who = 'you') {
    const was = this.book; if (!this.session.run(c, by)) return false; const now = this.book
    this.keep(() => { this.put(was, 'you', 'taken back'); void this.sew() }); if (this.mat) void this.sew(moves(was, now))
    if (by === 'assistant') this.say(`The assistant changed ${now.garments.find((g) => g.id === c.garment)?.name ?? 'the notebook'}. Undo takes it back.`)
    return true
  }
  private desk?: ReturnType<typeof mcp>
  /** Where an assistant's messages are answered: the notebook read, and changed by the same commands as from the screen. */
  get assistant() { return (this.desk ??= mcp(deskOf(this.session as Session<unknown>, { eyes: eyesOf(this), run: (c, by) => this.run(c, by) }))) }
  /** The door an assistant comes in by, shut until you open it. */
  readonly door = new Door(() => this.assistant)
  /** The same from the screen: a refusal is said, not thrown. True if it was done. */
  private ask(c: Command) { try { this.run(c); return true } catch (e) { if (!(e instanceof Refused)) throw e; this.say(e.message); return false } }
  private put(b: Book, by: Who = 'you', what: Command | string = 'by hand') { this.session.put(b, by, what) }
  /** the session has a new book: show it, and write it down a moment later */
  private shown(b: Book) { this.book = b; this.drawn++; if (!this.store) return; clearTimeout(this.timer); this.timer = window.setTimeout(() => (this.writing = this.writing.then(() => this.write())), 800) }
  /** A change that Undo takes back. */
  private change(b: Book, also?: () => void, by?: Who, what?: Command | string) { const was = this.book; this.put(b, by, what); this.keep(() => { this.put(was, 'you', 'taken back'); also?.() }) }
  private keep(back: () => void) { this.past.push(back); if (this.past.length > 40) this.past.shift(); this.undoable = this.past.length; this.drawn++ }
  undo() { this.past.pop()?.(); this.undoable = this.past.length; this.drawn++ }
  private async write() {
    const store = this.store!, inkId = async (c: C) => { let id = this.ids.get(c); if (!id) { this.ids.set(c, (id = B.newId())); await store.putInk(id, await inkBlob(c)) } return id }
    try { await store.save(await B.saved(this.book, inkId)) } catch { this.say('This could not be saved. It is here until you close the page.') }
  }

  // --- sheets
  /** A new sheet. Its figure stands as the one in front of you does, unless it is told to stand straight. */
  add(ink = sheet(), lines = sheet(), straight = false) { const { book, id } = B.addSheet(this.book, ink, lines, straight ? undefined : this.page.pose); this.put(book); this.turn(id) }

  // --- poses: a sheet of paper has one, and everything after it is on the straight figure
  /** The figure as it stands in a pose: its outline and its joints. No pose is the straight figure patterns are cut on. */
  private stance(pose?: Pose) { const k = poseKey(pose); let s = this.stands.get(k); if (!s) { const f = figureIn(this.rig, pose!); this.stands.set(k, (s = { outline: silhouette(f), joints: jointsOf(f), fig: f })) } return s }
  /** the pose of the blue figure in front of you: a sheet of paper has its own, and everything after it is straight */
  private get stood() { return this.place === 'sketch' || this.place === 'pick' ? this.page.pose : undefined }
  /** the blue figure of the sheet in front of you */
  get croquis() { return this.stance(this.stood).outline }
  /** The pen lines inside that figure, which make it one to draw on. Seen from behind when the sheet is turned over. */
  get forms() { return this.lines(this.stood, this.side === 'back' && this.place !== 'sketch' && this.place !== 'pick') }
  private lines(pose?: Pose, back = false) { const k = `${poseKey(pose)}|${back}`; let l = this.inner.get(k); if (!l) this.inner.set(k, (l = formLines(this.stance(pose).fig, back))); return l }
  /** the poses a sheet can have, each with a small figure standing in it */
  get poses() { return POSES.map((p) => { const k = poseKey(p.pose); if (!this.faces.has(k)) this.faces.set(k, this.thumb({ pose: p.pose })); return { id: p.id, name: p.name, image: this.faces.get(k)!, on: samePose(p.pose, this.page.pose) } }) }
  /** Stand the figure of this sheet another way. Only while nothing is drawn on it: a drawing belongs to the pose it was drawn in. */
  setPose(id: string) {
    const p = POSES.find((x) => x.id === id); if (!p || samePose(p.pose, this.page.pose)) return
    if (this.inked(this.page.ink) || this.outfit.length) return this.say('This sheet is drawn on already. Take a new sheet of paper for another pose.')
    this.change(B.poseSheet(this.book, this.sheet, p.pose))
  }
  /** A drawing off this sheet, laid on the straight figure. Nothing if the sheet stands straight already. */
  private flat(outline: Pt[]) { const p = this.page.pose; return p && straighten(outline, this.stance(p).joints, this.stance().joints) }
  private bent(from: C, back: (p: Pt) => Pt) { const c = sheet(from), g = c.getContext('2d')!, r = bend(g.getImageData(0, 0, INK_W, INK_H), (p) => toInk(back(fromInk(p)))); g.putImageData(new ImageData(r.data as Uint8ClampedArray<ArrayBuffer>, INK_W, INK_H), 0, 0); return c }
  /** The sketch as it lies under a garment's tracing paper: straightened the way the garment was, so the two still fit. The sketch itself is never changed. */
  private sketch(g: Garment) { const p = this.page; if (!p.pose || !g.fit) return p.ink; let m = this.under.get(p.ink); if (!m) this.under.set(p.ink, (m = new Map())); let c = m.get(g.id); if (!c) m.set(g.id, (c = this.bent(p.ink, shift(this.stance(p.pose).joints, this.stance().joints, g.fit).back))); return c }
  turn(to: string) { this.sheet = to; this.garment = ''; this.go('sketch') }
  wipe() { this.found = undefined; this.glow = sheet(); this.drawn++ }
  /** A photo of a notebook page, already stood on our figure, becomes a sheet of paper. Each drawing's outline parts it from the next. */
  addPhoto(parts: { outline: Pt[]; ink: C }[]) {
    const ink = sheet(), lines = sheet(), a = ink.getContext('2d')!, b = lines.getContext('2d')!; b.lineWidth = 6
    for (const p of parts) { a.drawImage(p.ink, 0, 0); b.stroke(path(p.outline.map(toInk))) } this.add(ink, lines, true)
  }
  /** what a photo is stood on */
  get still() { return { outline: this.body, joints: jointsOf({ bones: this.fig.bones }) } }

  // --- the pen
  /** the pixels the pen is on */
  private get ink() { return this.place === 'sketch' ? this.page.ink : this.tr!.ink[this.side] }
  private brush(): Brush { const t = this.tool as Marks; return { kind: t, color: this.color, size: this.size[t] } }
  /** The dropper: the next touch takes the colour under it. */
  private fetch(p: Sample) {
    this.fetching = false; const back = this.place === 'trace' && this.side === 'back', at = (c: C, x: number) => c.getContext('2d')!.getImageData(Math.round(x), Math.round(p[1]), 1, 1).data
    for (const [r, g, b, a] of this.place === 'sketch' ? [at(this.page.ink, p[0])] : [at(this.tr!.ink[this.side], p[0]), at(this.page.ink, back ? INK_W - p[0] : p[0])]) if (a > 60) { this.color = '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join(''); return }
    this.say('There is no colour there.')
  }
  /**
   * The tool in hand decides what a touch does, and nothing else does: a mark, a pin moved, or a stretch of the edge drawn again.
   * `reach` is how near a pin counts as on it, in the page's own units. A finger, once a pen has been seen, only moves pins.
   */
  down(p: Sample, stylus: boolean, reach = 30, draws = true) {
    if (this.place === 'figure' || this.place === 'pieces' || (!draws && this.tool !== 'pin' && this.place !== 'pick')) return; if (this.fetching) return this.fetch(p); this.line = [[p[0], p[1]]]; if (this.place === 'pick') { this.live = this.line; return }
    if (this.tool === 'pin') {
      const near = this.pins.filter((q) => q.free).map((q) => ({ q, d: Math.hypot(toInk(q.at)[0] - p[0], toInk(q.at)[1] - p[1]) })).sort((a, b) => a.d - b.d)[0]
      if (near && near.d < reach * 2.5) this.held = `${near.q.half} ${near.q.id}`; else { this.line = []; this.say(this.side === 'back' ? 'From behind, only the pins at the neck and the hem move.' : 'Take a blue pin to move it.') }
      return
    }
    if (this.tool === 'edge') { this.live = this.line; return }
    this.stroke = new Stroke(this.ink, this.brush(), stylus, false); this.stroke.add(p); this.drawn++
  }
  move(p: Sample) {
    if (!this.line.length) return
    if (this.held) { const [half, id] = this.held.split(' ') as ['right' | 'left', string]; this.moving = movePin(this.base!, half, id, fromInk([p[0], p[1]]), this.side === 'back'); return }
    this.line = [...this.line, [p[0], p[1]]]; if (this.stroke) { this.stroke.add(p); this.drawn++ } else this.live = this.line
  }
  up() {
    const l = this.line, st = this.stroke; this.line = []; this.live = []; this.stroke = undefined; if (!l.length) return
    if (this.held) { this.held = undefined; const e = this.moving; this.moving = undefined; if (e) this.reshape(e); return }
    if (this.place === 'pick') return this.shine(l)
    if (this.tool === 'edge') { const e = this.laid(l); if (e) this.reshape(e); else if (l.length > 4) this.say(this.side === 'back' ? 'From behind, draw the neck or the hem again, right across.' : 'Start and end on the thread, and that stretch is replaced.'); return }
    if (!st) return
    if (this.place === 'sketch') {
      let lines: C | undefined; const s = this.page, t = this.tool as Marks
      if (t !== 'crayon') { lines = sheet(s.lines); const g = lines.getContext('2d')!; g.globalCompositeOperation = t === 'eraser' ? 'destination-out' : 'source-over'; g.lineWidth = this.size[t]; g.lineCap = g.lineJoin = 'round'; g.stroke(path(l, false)) }
      this.change(B.inkSheet(this.book, s.id, st.result, lines)); return
    }
    const t = this.tr!; this.change(B.editTry(this.book, this.garment, t.id, { ink: { ...t.ink, [this.side]: st.result } }))
  }
  private laid(l: Pt[]) { const back = this.side === 'back'; return lay(this.base!, l.map((q): Pt => { const [x, y] = fromInk(q); return [back ? -x : x, y] }), back) }
  /** A new edge for what is in front of you: the try, or the pattern, which the figure then wears. */
  private reshape(edge: Edge) {
    const g = this.now!
    if (this.place !== 'pattern') return this.change(B.editTry(this.book, g.id, this.attempt, { edge }))
    const cut = { ...g.cut!, edge }, fit = () => { const e = this.now?.cut?.edge; if (e && !inside(this.around(e, 0), this.view)) this.view = this.around(e); void this.sew() }
    if (!this.room.world.fits({ ...g, cut })) return this.say('No pattern fits that shape. Try a simpler edge.')
    this.change(B.edit(this.book, g.id, { cut }), fit); fit()
  }
  /** Left becomes what right is, or they go their own ways. */
  match() { const e = this.base!; this.reshape({ ...e, left: e.left === e.right ? { ...e.right } : e.right }) }
  get alike() { const e = this.base; return !!e && e.left === e.right }
  private shine(l: Pt[]) {
    const was = this.glow, had = this.found, tap = l.every((q) => Math.hypot(q[0] - l[0][0], q[1] - l[0][1]) < 14), c = tap ? sheet() : sheet(this.glow), g = c.getContext('2d')!; // a tap chooses afresh, a scribble adds to what is chosen
    g.lineWidth = tap ? 6 : 90; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#000'; g.stroke(path(l.length > 1 ? l : [l[0], [l[0][0] + 1, l[0][1]]], false)); this.glow = c
    const p = this.page, w = INK_W / 2, h = INK_H / 2, on = (x: C) => Uint8Array.from(touched(halfSize(x)), (v) => (v > 0.2 ? 1 : 0)), o = highlighted(touched(halfSize(p.ink)), on(p.lines), on(c), w, h, tap)?.map(fromHalf)
    if (tap && !o) { this.glow = was; return this.say('No garment is closed there. Scribble over it instead.') }
    if (o) g.fill(path(o.map(toInk)))
    if (o && o.length > 8) { const outline = resample(o, 0.012), k = guessKind(this.flat(outline)?.outline ?? outline, this.fig); this.found = { outline, kind: KINDS.includes(k) ? k : 'dress' } }
    this.keep(() => { this.glow = was; this.found = had })
  }
  /** The one way on from the sheet in front of you, and why not if it cannot be taken yet. `at` is where on the sheet it belongs, when it belongs to something chosen. */
  get next(): { says: string; go: () => void; no?: string; at?: Pt } | undefined {
    const g = this.now, f = this.found
    if (this.place === 'sketch') return this.inked(this.page.ink) ? { says: 'Trace a garment', go: () => this.go('pick') } : undefined
    if (this.place === 'pick') { if (!f) return; const l = f.outline.map(toInk), xs = l.map((p) => p[0]); return { says: f.kind === 'trousers' ? 'Trace these trousers' : `Trace this ${f.kind}`, go: () => this.pick(), at: [(Math.min(...xs) + Math.max(...xs)) / 2, Math.max(...l.map((p) => p[1]))] } }
    if (this.place === 'trace' && g) return this.why ? { says: 'Cut the pattern', go: () => {}, no: this.why } : this.fresh ? { says: 'To its pattern', go: () => this.toPattern(g.id) } : { says: g.cut ? 'Cut it again' : 'Cut the pattern', go: () => this.cut() }
    if ((this.place === 'pattern' || this.place === 'pieces') && g) return { says: 'See it worn', go: () => { const b = B.wear(this.book, this.onTable.id, g.id, true); if (b !== this.book) this.put(b); this.go('figure') } } // a garment that was taken off is put back on: the step says worn
  }
  private marked = new WeakMap<C, boolean>()
  private inked(c: C) { let m = this.marked.get(c); if (m === undefined) { const s = sheet(c, 24, 36); m = s.getContext('2d')!.getImageData(0, 0, 24, 36).data.some((v, i) => i % 4 === 3 && v > 8); this.marked.set(c, m) } return m }
  /** What the highlighter found goes onto a tracing sheet of its own, with its edge pinned. */
  pick() {
    const f = this.found; if (!f) return; const c = sheet(), g = c.getContext('2d')!; g.save(); g.clip(path(f.outline.map(toInk))); g.drawImage(this.page.ink, 0, 0); g.restore()
    const made = { ...PLAIN, colour: mainColour(halfSize(c), Math.abs(area(f.outline.map(toInk))) / 4) ?? '#e6d9bd' } // no colour in the sketch: unbleached calico, as first tries are cut from
    const s = this.flat(f.outline) // drawn in a pose, traced on the straight figure
    const { book, id } = B.addGarment(this.book, this.sheet, f.kind, pinned(s?.outline ?? f.outline, f.kind), made, s ? this.bent(c, s.back) : c, sheet(), s?.fit); this.put(book); this.wipe(); this.open(id)
  }
  /** Go to a try of a garment: its last, unless you say which. */
  open(g: string, t?: string) { this.garment = g; const x = this.now!; this.attempt = t ?? x.tries.at(-1)!.id; this.side = 'front'; this.sheet = x.sheet; this.go('trace') }
  /** A new sheet over this one. The edge comes along, the pencil marks stay behind. */
  again() { const { book, id } = B.addTry(this.book, this.garment, this.attempt, sheet(), sheet()); this.put(book); this.open(this.garment, id) }
  look(s: B.Side) { this.side = s; this.drawn++ }
  /** why this try cannot be cut, if it cannot */
  get why() { const g = this.now, t = this.tr; return g && t && this.room.cutter.refuses({ kind: g.kind, front: frontOf(t.edge) }) }
  /** the pattern was cut from this try as it is now */
  get fresh() { const g = this.now, t = this.tr; return !!g && !!t && B.fresh(g, t) }
  /** which try the pattern in front of you was cut from */
  get cutFrom() { const g = this.now; return g?.tries.find((t) => t.id === g.cut?.from)?.n ?? 1 }
  cut() {
    const g = this.now!; if (!this.ask({ do: 'cut_pattern', garment: g.id, try: this.attempt })) return
    if (g.cut) this.say('Cut again. Its cloth, dye and print came along.'); this.toPattern(g.id)
  }
  toPattern(g: string, sheet: 'pattern' | 'pieces' = 'pattern') { const x = this.garments.find((y) => y.id === g); if (!x?.cut) return; this.garment = g; this.sheet = x.sheet; this.side = 'front'; this.go(sheet) }
  /** The pieces a garment's pattern is cut into, laid flat, each with its key and what it is made of. Nothing if no pattern fits it. */
  cutUp(g: Garment) { const l = g.cut && this.room.laid(g.cut); return l && { ...l, pieces: l.pieces.map((p) => ({ ...p, made: madeOf(g.made, g.pieces, p.key) })) } }
  /** the cut pieces of the garment in front of you, on their own sheet */
  get pieces() { const g = this.now; return this.place === 'pieces' && g?.cut ? this.cutUp(g) : undefined }
  /** Back to the pattern before this one. The sheets stay as they are. */
  before() { this.put(B.swapCut(this.book, this.garment)); this.go('pattern') }
  private around(e: Edge, pad = 0.1): View { const l = [...frontOf(e), ...backOf(e)].map(toInk), xs = l.map((p) => p[0]), ys = l.map((p) => p[1]), k = pad * (toInk([1, 0])[0] - toInk([0, 0])[0]), x = Math.min(...xs) - k, y = Math.min(...ys) - k; return { x, y, w: Math.max(...xs) + k - x, h: Math.max(...ys) + k - y } }

  // --- the figure
  /** what the figure has on, from the skin out. While you are at a pattern, it wears that too. */
  get worn() { const o = this.onTable.id, g = this.now; return B.worn((this.place === 'pattern' || this.place === 'pieces') && g?.cut ? B.wear(this.book, o, g.id, true) : this.book, o) }
  /** the wardrobe: every garment with a pattern that this outfit does not have on, its own first */
  get off() { const on = this.onTable, own = (g: Garment) => on.sheets.includes(g.sheet); return this.garments.filter((g) => g.cut && !on.wears.includes(g.id)).sort((a, b) => +own(b) - +own(a)) }
  private mesh(g: Garment, layer: number) { return this.room.made(g.cut!, layer) }
  /** Say whether the pattern has sleeves, or leave it to the drawing. */
  sleeved(v?: boolean) { this.ask({ do: 'sleeves', garment: this.garment, sleeves: v === undefined ? 'drawn' : v ? 'yes' : 'no' }) }
  /** the piece chosen on the pieces sheet, by the name it shares with its twin */
  piece = $state('')
  /** what the chosen piece is made of, and whether any of that is its own */
  get chosen() { const g = this.now; return this.piece && g ? { made: madeOf(g.made, g.pieces, this.piece), own: !!g.pieces?.[this.piece] } : undefined }
  /** Tap a piece to choose it and its twin; tap it again to let go. */
  choose(key: string) { const k = twins(key); this.piece = this.piece === k ? '' : k }
  /** Give the chosen piece something of its own, or with nothing given make it as its garment again. */
  dressPiece(m?: PieceMade) { this.ask(m ? { do: 'dress_piece', garment: this.garment, piece: this.piece, ...m } : { do: 'piece_as_garment', garment: this.garment, piece: this.piece }) }
  dress(m: PieceMade) { this.ask({ do: 'dress', garment: this.garment, ...m }) }
  wear(g: Garment, on: boolean) { if (this.ask({ do: 'wear', garment: g.id, on, outfit: this.onTable.id }) && !on && this.garment === g.id && this.place === 'figure') this.garment = '' }
  /** The order of what is worn, counted from the outermost. */
  relayer(from: number, to: number) { const g = this.worn.toReversed()[from]; if (g) this.ask({ do: 'layer', garment: g.id, to, outfit: this.onTable.id }) }
  /** A tap on the figure: the garment under it. */
  tap(x: number, y: number) { const g = this.stage.pick(x, y)?.piece; if (g) this.toPattern(g) }
  setAir(v: number) { this.air = v; this.sim?.setAir(v) }
  private async sew(again = true) {
    const worn = this.worn, stuff = (m: Made) => { const { shine, sheer } = clothOf(m); return { tile: tile(m), shine, sheer } }, same = (m: Made) => [m.cloth, m.colour, m.print].join()
    const skin = (g: Garment, mesh: GarmentMesh) => { // the garment's cloth, and one more for each cloth its pieces have of their own
      const c = look({}, g.made, 'glass'), own = new Map<string, { made: Made; panels: number[] }>()
      mesh.pattern?.panels.forEach((p, i) => { const m = madeOf(g.made, g.pieces, p.key), k = same(m); if (k === same(g.made)) return; if (!own.has(k)) own.set(k, { made: m, panels: [] }); own.get(k)!.panels.push(i) })
      this.stuffs.set(g.id, [g.made, ...[...own.values()].map((o) => o.made)]); return { front: c, back: c, ...stuff(g.made), own: [...own.values()].map((o) => ({ panels: o.panels, ...stuff(o.made) })) }
    }
    if (!again && this.sim) { worn.forEach((g, i) => { const m = this.mesh(g, i); this.stage.wear(g.id, m, skin(g, m), i) }); return }
    const mine = ++this.sewing; this.walker.reset(); this.walker.update(0); const sim = await createJoltSim(this.fig, this.walker.matrices()); if (mine !== this.sewing) return sim.dispose() // a later change is already being sewn
    sim.setAir(this.air); this.sim?.dispose(); this.sim = sim; this.stage.clear(); this.cloths.clear()
    worn.forEach((g, i) => { const m = this.mesh(g, i); this.stage.wear(g.id, m, skin(g, m), i); this.cloths.set(g.id, sim.addGarment(m, clothOf(g.made).fabric)) })
    for (let k = 0; k < 20; k++) sim.step(1 / 60, this.walker.matrices())
  }
  layout(w: number, h: number, page: { x: number; y: number; h: number }) { this.stage.layout(w, h, page); if (!this.stage.handled) this.stage.home(0.35) }
  private frame = (t: number) => {
    requestAnimationFrame(this.frame); this.owed = Math.min(this.owed + (t - this.then) / 1000, 1 / 30); this.then = t; if (!this.mat || !this.sim) return
    while (this.owed >= 1 / 60) { this.owed -= 1 / 60; this.tick() } this.stage.follow(this.walker.root.position); this.stage.show(true, true)
    const carry = this.walker.carry; for (const [g, c] of this.cloths) this.stage.move(g, this.sim.positions(c), carry); this.stage.render()
  }
  private tick() { const w = this.walker; if (this.walking) w.play('stroll'); w.blend = Math.max(0, Math.min(1, w.blend + (this.walking ? 1 : -1) / 60)); w.stride = Math.min(1, ...this.worn.map((g, i) => this.mesh(g, i).stride)); w.speed = 1.1 * w.stride; w.air = this.air; w.update(1 / 60); this.sim!.step(1 / 60, w.matrices()) }

  // --- what the page shows
  paint(under: C, over: C) {
    const u = under.getContext('2d')!, o = over.getContext('2d')!; for (const g of [u, o]) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, INK_W, INK_H) }
    if (this.place === 'pick') { u.globalAlpha = 0.6; u.drawImage(this.page.ink, 0, 0); u.globalAlpha = 1; return }
    if (this.place === 'sketch') { o.drawImage(this.stroke?.result ?? this.page.ink, 0, 0); return }
    const g = this.now, t = this.tr; if (this.place !== 'trace' || !g || !t) return; const last = g.tries.find((x) => x.n === t.n - 1)
    if (this.side === 'back') u.setTransform(-1, 0, 0, 1, INK_W, 0) // from behind, the same sketch the other way round
    u.globalAlpha = this.through / 100; u.drawImage(this.sketch(g), 0, 0); if (last) { u.globalAlpha = 0.3; u.drawImage(last.ink.front, 0, 0) }
    u.globalAlpha = 0.5; const shape = path(this.edge!.map(toInk)); u.save(); u.setTransform(1, 0, 0, 1, 0, 0); u.fillStyle = g.made.colour; u.fill(shape); u.restore() // the garment as it is now, wherever its edge has gone
    if (this.side === 'back') { u.globalAlpha = Math.max(0.25, this.through / 100); u.drawImage(t.ink.front, 0, 0); u.globalAlpha = 0.55; u.strokeStyle = '#535c80'; u.lineWidth = 4; u.stroke(path(frontOf(this.shape!).map(toInk))) }
    u.globalAlpha = 1; o.drawImage(this.stroke?.result ?? t.ink[this.side], 0, 0)
  }
  /** A small picture of a sheet for the piles: paper with its ink, a try with its edge, a pattern piece, or the figure as it is dressed. */
  thumb(of: { ink?: C; edge?: Pt[]; dye?: string; paper?: string; worn?: Garment[]; pose?: Pose; laid?: Layout & { pieces: { made?: Made }[] } }) {
    const c = sheet(undefined, 200, 300), g = c.getContext('2d')!; g.fillStyle = of.paper ?? '#fff'; g.fillRect(0, 0, 200, 300)
    if (of.laid?.w) { const l = of.laid, k = Math.min(184 / l.w, 284 / l.h); g.translate(100 - (l.w * k) / 2, 150 - (l.h * k) / 2); g.scale(k, k); g.strokeStyle = '#1c2547'; g.lineWidth = 3 / k; for (const p of l.pieces) for (const line of p.lines) { g.fillStyle = p.made?.colour ?? of.dye!; g.fill(path(line)); g.stroke(path(line)) } return c.toDataURL() }
    g.save(); g.save(); g.scale(200 / INK_W, 300 / INK_H)
    for (const w of of.worn ?? []) { g.fillStyle = w.made.colour; g.fill(path(frontOf(w.cut!.edge).map(toInk))) }
    if (of.edge && of.dye) { g.fillStyle = of.dye; g.fill(path(of.edge.map(toInk))) } g.restore(); if (of.ink) g.drawImage(of.ink, 0, 0, 200, 300); g.scale(200 / INK_W, 300 / INK_H)
    if (!of.paper) { g.strokeStyle = '#8ba2e2'; g.lineWidth = 5; g.stroke(path(this.stance(of.pose).outline.map(toInk))); g.lineWidth = 3; for (const l of this.lines(of.pose)) g.stroke(path(l.map(toInk), false)) } if (of.edge) { g.strokeStyle = '#1c2547'; g.lineWidth = 9; g.stroke(path(of.edge.map(toInk))) } return c.toDataURL()
  }

  // --- out
  /** What is in front of you, as a picture. */
  async picture(): Promise<Blob> {
    let c = this.canvas; if (this.mat) this.stage.render(); else { c = sheet(); const g = c.getContext('2d')!, t = this.tr; g.fillStyle = '#fff'; g.fillRect(0, 0, INK_W, INK_H); g.drawImage(t ? t.ink[this.side] : this.page.ink, 0, 0); if (t) { g.strokeStyle = '#1c2547'; g.lineWidth = 4; g.stroke(path(this.edge!.map(toInk))) } }
    return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('The picture could not be made.'))), 'image/png'))
  }
  /** What is in front of you, small, as a picture an assistant can be sent. */
  seen(): string { let c = this.canvas; if (this.mat) this.stage.render(); else c = sheet(this.tr ? this.tr.ink[this.side] : this.page.ink, INK_W, INK_H); const k = Math.min(1, 640 / c.width), s = sheet(undefined, Math.round(c.width * k), Math.round(c.height * k)), g = s.getContext('2d')!; g.fillStyle = this.mat ? '#2b4a8b' : '#fff'; g.fillRect(0, 0, s.width, s.height); g.drawImage(c, 0, 0, s.width, s.height); return s.toDataURL('image/jpeg', 0.8) }
  /** Save what is in front of you as a file: a picture, or the figure and what it wears in 3D. */
  async out(kind: 'png' | 'glb') {
    this.busy = kind === 'png' ? 'Making the picture' : 'Making the 3D model'
    try { await saveFile(`${this.onTable.name}.${kind}`, await (kind === 'png' ? this.picture() : this.model())); this.say('Saved.') } catch (e) { this.say(e instanceof Error ? e.message : 'The file was not saved.') }
    this.busy = ''
  }
  /** The figure and what it wears, for any 3D program. */
  async model(): Promise<Blob> {
    if (!this.wearing.length) throw new Error('Nothing is cut yet. Cut a pattern first.'); if (!this.mat) await this.sew()
    const { toGlb } = await import('../adapters/export-glb.ts'); return toGlb(this.stage.outfit((g, _, k) => look({}, this.stuffs.get(g)![k], 'cloth')))
  }
}
const inside = (a: View, b: View) => a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h

/** A quick sketch to start from: a top tucked into a skirt, so the top's hem is hidden. */
function sampleSheet(): Pick<Sheet, 'ink' | 'lines'> {
  const both = (h: Pt[]): Pt[] => [...h, ...h.toReversed().map(([x, y]): Pt => [-x, y])], rnd = (() => { let s = 5; return () => ((s = (s * 16807) % 2147483647) / 2147483647 - 0.5) })()
  const top = both([[0, 1.5], [0.05, 1.53], [0.075, 1.6], [0.08, 1.69], [0.13, 1.679], [0.125, 1.56], [0.143, 1.47], [0.112, 1.37], [0.112, 1.36], [0, 1.352]]), skirt = both([[0, 1.36], [0.115, 1.366], [0.165, 1.1], [0.22, 0.84], [0.275, 0.62], [0.14, 0.595], [0, 0.6]])
  let ink = sheet(); const lines = sheet(), pen = (l: Pt[], b: Brush) => { const s = new Stroke(ink, b, true, false); for (const [x, y] of l.map(toInk)) s.add([x + rnd() * 2.5, y + rnd() * 2.5, 0.5]); s.add([...toInk(l.at(-1)!), 0.5], true); return s.result }
  const fine = (l: Pt[]) => l.slice(1).flatMap((b, i) => { const a = l[i], n = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.02)); return Array.from({ length: n }, (_, k): Pt => [a[0] + ((b[0] - a[0]) * (k + 1)) / n, a[1] + ((b[1] - a[1]) * (k + 1)) / n]) })
  const fill = (o: Pt[], color: string) => { const was = ink, ys = o.map((p) => p[1]), lo = Math.min(...ys), hi = Math.max(...ys), z: Pt[] = []; for (let y = hi, s = 1; y > lo - 0.02; y -= 0.022, s = -s) z.push([s * 0.32, y]); ink = sheet(); const c = pen(fine(z), { kind: 'crayon', color, size: 26 }); ink = sheet(was); const g = ink.getContext('2d')!; g.save(); g.clip(path(o.map(toInk))); g.drawImage(c, 0, 0); g.restore() }
  const draw = (l: Pt[], keep = true) => { ink = pen(fine(l), { kind: 'pen', color: '#24305e', size: 7 }); if (keep) { const g = lines.getContext('2d')!; g.lineWidth = 7; g.stroke(path(l.map(toInk), false)) } }
  fill(top, '#ee8420'); fill(skirt, '#1f7a43'); draw([...top, top[0]]); draw([...skirt, skirt[0]]); for (const x of [-0.12, -0.02, 0.09]) draw([[x * 0.6, 1.2], [x * 1.2, 0.78]], false)
  return { ink, lines }
}
