import { besidePage, coloursOn } from '../core/palette.ts'
import { CRAYONS } from './crayons.ts'
import { fetchBody, figureIn, pagePose, snapshot, type Body } from '../adapters/figure-gltf.ts'
import { pdf } from '../adapters/pdf.ts'
import { installed, keepSafe, offline } from '../adapters/installed.ts'
import { saveFile } from '../adapters/save-file.ts'
import { booklet } from '../core/making-up.ts'
import { PAPERS } from '../core/paper.ts'
import { createJoltSim, joltSimNow } from '../adapters/sim-jolt.ts'
import { Books } from './books.svelte.ts'
import { Records } from './records.svelte.ts'
import { beside } from '../adapters/beside.ts'
import { manyRound, roundOf } from '../core/round.ts'
import { handsOn, TOPICS } from '../core/hands.ts'
import { calledBy, finished, handed, type Handed } from '../core/finished.ts'
import { openSrs } from '../adapters/srs/open.ts'
import { idbStore } from '../adapters/store-idb.ts'
import { Walker } from '../adapters/walker.ts'
import * as B from '../core/book.ts'
import { strokeShape, type Brush, type Sample } from '../core/brush.ts'
import { liesRight, MIDDLE, wholeOf } from '../core/half.ts'
import { clothOf, madeOf, namesOfPiece, PLAIN, PRINTS, twins, type Made, type PieceMade, type Print } from '../core/cloth.ts'
import { moves, Refused, type Command, type Who } from '../core/command.ts'
import { orderOf, Workroom } from '../core/cutter.ts'
import { deskOf } from '../core/desk.ts'
import type { Focus } from '../core/focus.ts'
import { answersTo, notesOn, type Note, type NoteKind } from '../core/note.ts'
import { Session } from '../core/session.ts'
import { mcp } from '../adapters/mcp.ts'
import { eyesOf } from './desk.ts'
import { Door } from './door.svelte.ts'
import { Finer } from './finer.ts'
import { backOf, bringBack, flip, frontOf, lay, meant, movePin, pinned, pinsOf, type Edge, takePin } from '../core/edge.ts'
import { PAGE, type Figure } from '../core/figure.ts'
import type { EdgeOf, GarmentMesh } from '../core/garment.ts'
import { even, area, inside as within, resample, type Pt } from '../core/geom.ts'
import { EDGES, putShape, SHAPES, shelf, SLEEVES } from '../core/detail.ts'
import type { Edging } from '../core/library.ts'
import { saidOf, makingsFor, CUT, cutFrom, HUNG, guessKind, guessTwo, kindSaid, namesOf, parted, topOf, type Kind, type Where } from '../core/kind.ts'
import { marksOf } from '../core/making.ts'
import { house } from '../core/pattern.ts'
import { matches, meetsWhat, seams } from '../core/match.ts'
import type { Drafter } from '../core/blocks.ts'
import { MEASURES, sizesOf, type Measure, type Measured } from '../core/measures.ts'
import { silhouette, touched } from '../core/photo.ts'
import { CutEdges } from './cut-edges.svelte.ts'
import type { Layout } from '../core/pieces.ts'
import { formLines } from '../core/relief.ts'
import { highlighted } from '../core/pick.ts'
import { middleLine, tapped } from '../core/apart.ts'
import type { PaperPage } from './photo-import.svelte.ts'
import { bend, poseKey, POSES, samePose, shift, straighten, type Pose } from '../core/pose.ts'
import { jointsOf, type Joints } from '../core/register.ts'
import { hang } from '../core/hang.ts'
import type { ClothSim } from '../core/sim.ts'
import { mainColour } from '../core/smooth.ts'
import { backTo, key, line, name as nameOf, short, step, there, up, type Place, type Stop } from '../core/trail.ts'
import { covers, holdsOf, moved as shifted, seenFrom, sized, turned, type Placed } from '../core/placed.ts'
import { nearest } from '../core/moved.ts'
import { carried, fromHalf, fromInk, halfSize, INK_H, INK_W, inkBlob, inkFrom, inks, look, path, ringed, photoLink, REPEAT, TILE, sheet, shutPhoto, Stroke, tile, toInk } from '../stage/ink.ts'
import { Stage } from '../stage/stage.ts'

/** Where you are (`core/trail.ts`). The notebook, sketch and tracing are on the wooden table; pattern, pieces and the outfit's figure on the cutting mat. */
export type { Place }
/** What is in hand. Pen, crayon and eraser make marks. Pins and edge change a garment's shape, and never make a mark. */
export type Tool = 'pen' | 'crayon' | 'eraser' | 'pin' | 'edge' | 'scissors'
type Marks = 'pen' | 'crayon' | 'eraser'
const HAS: Record<Place, Tool[]> = { book: [], sketch: ['pen', 'crayon', 'eraser'], pick: [], trace: ['pen', 'crayon', 'eraser', 'pin', 'edge'], pattern: ['pin', 'edge', 'scissors'], pieces: ['pen', 'crayon', 'eraser', 'pin'], figure: [] }
type C = HTMLCanvasElement; type Book = B.Book<C>; type Sheet = B.Sheet<C>; export type Garment = B.Garment<C>
export interface View { x: number; y: number; w: number; h: number }
/** how far above a print the pin that turns it is, in metres */
export const TURN_PIN = 0.035
/** dots of paint to a metre of cloth: the same as the page, so a nib is as wide on cloth as on paper */
export const PAINT = INK_W / PAGE.w
/** the notebook in this browser, with SRS following behind it */
type Kept = ReturnType<typeof beside<Awaited<ReturnType<typeof openSrs>>>>
const FULL: View = { x: 0, y: 0, w: INK_W, h: INK_H }, MAT: Place[] = ['pattern', 'pieces', 'figure']

/** how long a hand is still before it is a hold and not a tap, in milliseconds */
const HOLD = 450
const BOX = CRAYONS.map((c) => c[1])
/** what an empty page has in sight, the first first */
const FIRST = ['Navy', 'Red', 'Yellow', 'Pine', 'Blue', 'Orange'].map((n) => CRAYONS.find((c) => c[0] === n)![1])
/** One thing on the slip at your hand. `no` lies there pale, and `says` tells why. */
export interface Can { id: 'smooth' | 'corner' | 'alone' | 'out' | 'pin' | 'straight' | 'drafted'; name: string; says: string; on?: boolean; no?: boolean; go: () => void }
/** What was picked out under tracing paper. `two`: it goes on past the waist, so it could be one garment or two. */
interface Found { outline: Pt[]; kind: Kind; /** the drawing itself says whether it is two, so nobody has to be asked */ sure?: boolean; /** a line down its middle, which may be a seam or where two legs part */ asks?: boolean; as?: 'one' | 'two'; two?: { below: boolean; names: string; other: Pt[]; /** the thread they part at, on the page */ y: number; from: number; to: number; tap: Pt } }
/**
 * What is on the table: which sheet of the notebook is in front of you, the tool in hand, and the figure that wears what is cut. No markup.
 * The notebook itself is a `Book` from the core, and every change to it is one of the core's own. This class only says which change, and shows the result.
 */
export class Table {
  place = $state<Place>('sketch'); tool = $state<Tool>('pen'); side = $state<B.Side>('front'); color = $state('#24305e'); size = $state({ pen: 7, crayon: 34, eraser: 40 })
  book = $state.raw<Book>(B.emptyBook()); /** the outfit on the table, by its id */ suit = $state(''); sheet = $state(''); garment = $state(''); attempt = $state('')
  /** the sheets you came through, oldest first. Where you are now is not on it. */
  trail = $state.raw<Stop[]>([])
  /** the shape the highlighter found, not yet a garment */
  found = $state.raw<Found>(); through = $state(35); /** the edge while a pin is being moved */ moving = $state.raw<Edge>(); /** the pin last tapped: "half id" */ picked = $state<string>(); 
  /** the part of the page a pattern sheet shows */
  view = $state.raw<View>(FULL); walking = $state(false); air = $state(0); says = $state(''); fetching = $state(false); busy = $state(''); drawn = $state(0); live = $state.raw<Pt[]>([])
  readonly fig: Figure; readonly body: Pt[]; /** the notebook is kept in this browser */ readonly kept: boolean
  /** what was chosen under tracing paper, step by step: taken back there, and forgotten when the paper is lifted */ private picks: (() => void)[] = []; private stroke?: Stroke; private line: Pt[] = []; private held?: string; private glow = sheet()
  private stage: Stage; private canvas: C; private walker: Walker; /** its bones as it stands, whatever it does later */ private standing: Float32Array; private room: Workroom; private sim?: ClothSim; /** finer cloth for the walk, on a device that can */ readonly finer: Finer; private cloths = new Map<string, number>(); /** what each worn garment is made of: its own cloth first, then each that a piece has of its own, as the figure was given them */ private stuffs = new Map<string, Made[]>(); private owed = 0; private then = 0; private job = 0; private sewing = 0
  /** the shelf this notebook was taken from. None where nothing can be kept. */ readonly books?: Books
  private store?: Kept; private ids: WeakMap<C, string>; private timer = 0; private writing = Promise.resolve()
  private rig: Body; private stands = new Map<string, { outline: Pt[]; joints: Joints; fig: Figure }>(); private inner = new Map<string, Pt[][]>(); private faces = new Map<string, string>(); private under = new WeakMap<C, Map<string, C>>()

  /** Fetch the figure, and open the notebook kept in this browser if there is one. */
  static async open(canvas: C, bodyUrl: string): Promise<Table> {
    const body = await fetchBody(bodyUrl), ids = new WeakMap<C, string>(); let [store, books] = (await Promise.race([Books.open().then(async (k) => [beside(await idbStore(k.places.main), () => openSrs(k.places.srs, () => k.title)), k] as const), new Promise<undefined>((ok) => setTimeout(ok, 3000))]).catch(() => undefined)) ?? [], // some frames neither open a store nor refuse one
      book: Book | undefined, told = ''
    try { const json = store && (await store.load()); if (json) { let turn: Promise<unknown> = Promise.resolve(), lost = 0 // one drawing after the other, each folded up before the next: all at once they would not fit a tablet
      const one = async (id: string) => { const b = await store!.getInk(id), c = b ? await inkFrom(b) : sheet(); if (b) ids.set(c, id); else lost++; inks.add(c); if (inks.opened > 8) inks.tidy(); return c }
      book = await B.opened(json, (id) => { const c = turn.then(() => one(id)); turn = c.catch(() => {}); return c }, async (id) => { const b = await store!.getInk(id); if (!b) { lost++; return sheet(undefined, 0, 0) } const c = shutPhoto(b); ids.set(c, id); return c }); if (lost) told = 'A drawing of this notebook could not be found, and its sheet is empty.' } }
    catch (e) { told = `${e instanceof Error ? e.message : 'The notebook could not be read.'} It is left as it is, and nothing is saved this time.`; store = undefined } // never write over what could not be read
    const t = new Table(canvas, body, book, store, ids, books); if (told) t.say(told)
    if (book?.sheets.length) t.resume()
    if (new URLSearchParams(location.search).has('desk')) (globalThis as { desk?: unknown }).desk = t.assistant // a door for trying the assistant's side by hand, until a relay is joined to it
    return t
  }
  constructor(canvas: C, bodyIn: Body, book?: Book, store?: Kept, ids = new WeakMap<C, string>(), books?: Books) {
    this.books = books; if (books) books.leave = async () => { await this.saveNow(); const o = this.store && this.outfits[0]; return o && this.thumb(o.sketch ? { ink: o.sketch.ink, pose: o.sketch.pose, worn: o.worn } : { worn: o.worn }) }
    pagePose(bodyIn); this.rig = bodyIn; this.canvas = canvas; this.stage = new Stage(canvas, bodyIn); this.stage.stand(false); this.stage.noPage()
    this.walker = new Walker(bodyIn); this.walker.update(0); this.standing = this.walker.matrices().slice(); this.finer = new Finer(bodyIn, this.standing, () => void this.sew(false)); this.fig = snapshot(bodyIn); this.room = new Workroom(house(this.fig, () => this.drafter), { blank: () => sheet(), drawnOn: (ink) => this.inked(ink as C) }); this.body = silhouette(this.fig); this.stands.set('', { ...this.still, fig: this.fig }); this.store = store; this.kept = !!store; this.ids = ids
    if (book?.sheets.length) this.book = book; else { const s = (books?.list.length ?? 0) > 1 ? { ink: sheet(), lines: sheet() } : sampleSheet(); /* only the very first notebook shows how it is done */ this.book = B.addSheet(B.emptyBook<C>(), s.ink, s.lines).book }
    this.session = new Session<C>(this.book, this.room.world, (b, was) => this.shown(b, was), 24 /* a pen stroke keeps a whole page of pixels: more steps than this runs a tablet out of room for drawings, and then nothing can be saved */); for (const c of B.inksOf(this.book)) inks.add(c); this.sheet = this.book.sheets.at(-1)!.id; this.suit = B.outfitOf(this.book, this.sheet)!.id; if (book?.sheets.length) this.place = 'book' // a notebook you come back to opens at its outfits
    if (this.garments.some((g) => g.cut?.measures)) void this.draftsman()
    requestAnimationFrame(this.frame); void offline().then(() => (this.offline = true))
    for (const e of ['visibilitychange', 'pagehide']) addEventListener(e, () => { if (!document.hidden && inks.mendAll()) this.drawn++; if (this.unsaved && (e === 'pagehide' || document.hidden)) void this.saveNow() }, true) // a tablet puts a page away without closing it, and may never come back to it
  }
  /** Who drafts for other measurements than the figure's: fetched when somebody first asks for some, or when a notebook has them. */
  private drafter = $state.raw<Drafter>(); private coming?: Promise<void>
  private draftsman() { return (this.coming ??= import('../adapters/draft-freesewing.ts').then((m) => { this.drafter = m.draft }, () => { this.coming = undefined; this.say('What is needed to cut for other measurements could not be fetched. Until it is, the pieces are the figure’s.') })) }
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
  get marks() { return this.tool === 'pen' || this.tool === 'crayon' || this.tool === 'eraser' }
  /** the outfit on the table: the one the sheet in front of you belongs to */
  get onTable() { return this.book.outfits.find((o) => o.id === this.suit) ?? this.book.outfits[0] }
  /** the garments traced from that outfit's own sketches */
  get outfit() { return B.own(this.book, this.onTable.id) }
  /** what that outfit's figure has on, from the skin out */
  get wearing() { return B.worn(this.book, this.onTable.id) }
  /** the edge being worked on: a try's on tracing paper, the pattern's own on the mat */
  // --- holding still with the pins in hand: what can be done there comes up at the pen (I72)
  private asked = $state.raw<{ at: Pt; of: 'pin' | 'thread' | 'seam' | 'print' | 'cut pin' | 'cut edge'; book: Book; here: string }>(); private wait = 0; private shut = false
  private get spot_() { return `${this.here} ${this.side} ${this.tool} ${this.attempt}` }
  /** What is offered, for which thing, and where on the page. By the rules of I72: what the thing is first, then what is done to it, and what takes it away last. Any change, and going anywhere else, puts it away. */
  get offer(): { at: Pt; of: string; can: Can[] } | undefined {
    const o = this.asked; if (!o || o.book !== this.book || o.here !== this.spot_ || this.tool !== 'pin') return; const at = o.at, x = this.cutEdges
    if (o.of === 'pin') { const q = this.pin; return q && { at, of: 'pin', can: [{ id: 'smooth', name: 'Smooth', says: 'Smooth: the thread runs on through this pin', on: !q.corner, go: () => q.corner && this.pinCorner(false) }, { id: 'corner', name: 'Corner', says: 'Corner: the thread turns sharply at this pin', on: q.corner, go: () => q.corner || this.pinCorner(true) }, { id: 'alone', name: 'Alone', says: this.twin.says, on: q.alone, no: !this.twin.can, go: () => this.pinAlone() }, { id: 'out', name: 'Take out', says: this.spare ? 'Take this pin out' : 'This pin stays: it holds the shape', no: !this.spare, go: () => this.takePin() }] } }
    if (o.of === 'thread') return { at, of: 'place on the thread', can: [{ id: 'pin', name: 'Pin here', says: 'Put a pin in here', go: () => this.addPin(at) }] }
    if (o.of === 'seam') return this.seam ? { at, of: 'seam', can: [{ id: 'out', name: 'Take out', says: 'Take this seam out', go: () => this.takeSeam() }] } : undefined
    if (o.of === 'print') { const p = this.placedNow?.p; return p && { at, of: 'print', can: [{ id: 'straight', name: 'Straight', says: 'Stand it straight', no: !p.turn, go: () => this.movePut({ turn: 0 }) }, { id: 'out', name: 'Take off', says: 'Take it off', go: () => this.takeOff() }] } }
    const c = x.chosen; if (!c) return; const back: Can = { id: 'drafted', name: 'As drafted', says: 'Put this edge back as it was drafted', no: !c.moved, go: () => x.asDrafted() }
    return o.of === 'cut edge' ? { at, of: 'edge', can: [{ id: 'pin', name: 'Pin here', says: 'Put a pin in here', no: x.full, go: () => x.addPin(at) }, back] } : x.pin && { at, of: 'pin', can: [{ id: 'out', name: 'Take out', says: x.pin.end ? 'The pin at an end stays' : 'Take this pin out', no: x.pin.end, go: () => x.takePin() }, back] }
  }
  putAway() { if (this.asked?.of === 'seam') this.seam = ''; this.asked = undefined }
  private meant(p: Pt, reach: number) { const free = this.pins.filter((q) => q.free), m = meant(free.map((q) => toInk(q.at)), this.side === 'front' ? (this.edge ?? []).map(toInk) : [], p, reach); return typeof m === 'number' ? free[m] : m }
  /** Ask for it at once: the pen or a finger was held, or the other button of a mouse pressed. On the sheet of pieces the place is in metres, as for paint. */
  hold(p: Pt, reach: number) {
    if (this.tool !== 'pin') return; const ask = (of: NonNullable<typeof this.asked>['of'], at = p) => { this.asked = { at, of, book: this.book, here: this.spot_ } }
    if (this.place === 'pieces') { const m = this.cutEdges.ask(p, reach); if (m) { this.piece = ''; ask(m.of, m.at) } return }
    if (this.place !== 'trace' && this.place !== 'pattern') return
    const m = this.meant(p, reach), on = m === 'thread' || (m && Math.hypot(toInk(m.at)[0] - p[0], toInk(m.at)[1] - p[1]) < reach * 0.75)
    if (!on) { // on the cloth: a seam of your own, then a picture; only then the nearest pin
      const seam = this.seams.map((s) => ({ s, d: nearest([s.line], p).d })).sort((a, b) => a.d - b.d)[0]; if (seam && seam.d < reach) { this.putId = ''; this.picked = undefined; this.seam = seam.s.id; return ask('seam') }
      this.near = reach; const put = this.place === 'pattern' ? this.putAt([p[0], p[1], 0.5]) : undefined; if (put) { this.choosePut(put); return ask('print') }
    }
    if (!m) return; this.putId = ''; this.picked = m === 'thread' ? undefined : `${m.half} ${m.id}`; ask(m === 'thread' ? 'thread' : 'pin', m === 'thread' ? p : toInk(m.at))
  }
  /** Put a pin in the thread, there. */
  addPin(p: Pt) { const at = fromInk(p), was = new Set(this.pins.map((q) => `${q.half} ${q.id}`)); this.picked = undefined; if (this.edit({ do: 'add_pin', x: at[0], y: at[1] })) { this.picked = this.pins.map((q) => `${q.half} ${q.id}`).find((k) => !was.has(k)); this.fitted() } }
  private get base() { return this.place === 'pattern' ? this.now?.cut?.edge : this.tr?.edge }
  get shape() { return this.moving ?? this.base }
  /** the edge on the side in front of you, as seen on it */
  get edge() { const e = this.shape; return e && (this.side === 'front' ? frontOf(e) : flip(backOf(e))) }
  /** The standard elements offered for the garment in front of you, on the side shown, each with what is said now. */
  get makings() { const g = this.now; if (!g || (this.place !== 'trace' && this.place !== 'pattern')) return []; const said = saidOf(g.kind, g.makings); const sleeved = this.place === 'pattern' && this.room.world.pieces(g).some((p) => p.key.startsWith('sleeve')); return makingsFor(g.kind, this.side).filter((m) => sleeved || !m.choices.some((c) => c.piece?.edge === 'cuff')).map((m) => { const c = m.choices.find((c) => c.id === said[m.id]), on = c?.piece?.edge ?? (c?.patch && 'pocket'); return { ...m, value: said[m.id], /** it was asked for and is not sewn on */ why: on && this.place === 'pattern' ? this.room.world.edges(g).unsewn?.[on] : undefined } }) }
  make(making: string, choice: string) { this.ask({ do: 'make', garment: this.garment, making, choice }) }
  /** The quiet marks of what was said, on the side shown. */
  get said() { const g = this.now, e = this.edge; return g && e ? marksOf(g.kind, g.makings, this.side, e) : { lines: [], dots: [] } }
  get pins() { const e = this.shape; return e ? pinsOf(e, this.side === 'back').map((p) => ({ ...p, picked: `${p.half} ${p.id}` === this.picked, noted: this.pinned_.has(`${p.half} ${p.id}`) })) : [] }
  /** The shelves of shapes that fit the garment in front of you. An edge shape is drawn on this very garment; a sleeve as itself. Sleeves are chosen on the pattern: on a tracing their shelf is empty, and says so. */
  get shapes() {
    const e = this.base, g = this.now; if (!e || !g || this.side === 'back' || (this.place !== 'trace' && this.place !== 'pattern')) return []
    const svg = (box: string, w: number, d: string) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}"><path fill="#f4f3ee" stroke="#2b56c5" stroke-width="${w}" stroke-linejoin="round" d="${d}Z"/></svg>`)
    const edge = (l: Pt[]) => { const xs = l.map((p) => p[0]), ys = l.map((p) => p[1]), w = Math.max(...xs) * 2 + 0.08, top = Math.max(...ys) + 0.04, h = top - Math.min(...ys) + 0.04; return svg(`${-w / 2} 0 ${w} ${h}`, Math.max(w, h) / 60, 'M' + l.map(([px, py]) => `${px.toFixed(3)} ${(top - py).toFixed(3)}`).join('L')) }
    const arm = (x: (typeof SLEEVES)[number]) => { const n = 12, half = (t: number) => { const i = Math.max(0, x.width.findLastIndex((p) => p[0] <= t)), a = x.width[i], b = x.width[Math.min(x.width.length - 1, i + 1)]; return 9 * (b[0] > a[0] ? a[1] + ((b[1] - a[1]) * (t - a[0])) / (b[0] - a[0]) : a[1]) * (1 - 0.25 * t * x.length) }, at = (k: number, s: number) => `${(50 + s * half(k / n) + 14 * (k / n) * x.length).toFixed(1)} ${(8 + 84 * (k / n) * x.length).toFixed(1)}`; return svg('0 0 100 100', 1.8, 'M' + [...Array.from({ length: n + 1 }, (_, k) => at(k, -1)), ...Array.from({ length: n + 1 }, (_, k) => at(n - k, 1))].join('L')) }
    return (kindSaid(g.kind).shapes as readonly Where[]).filter((w, _, all) => w !== 'edge' || (this.place === 'pattern' && !all.includes('hem'))).map((where) => where === 'edge' ? { id: where, name: shelf('hem').name, shapes: [] } : where === 'sleeve' && this.place !== 'pattern' ? { id: where, name: shelf(where).name, shapes: [] } : ({ id: where, name: shelf(where).name, shapes: where === 'sleeve' ? [{ id: 'drawn', name: 'As drawn', image: undefined, on: !g.cut?.sleeve && g.cut?.sleeves !== false }, { id: 'none', name: 'None', image: undefined, on: g.cut?.sleeves === false }, ...SLEEVES.map((x) => ({ id: x.id, name: x.name, image: arm(x), on: g.cut?.sleeves !== false && g.cut?.sleeve === x.id }))] : SHAPES[where].shapes.map((x) => ({ id: x.id, name: x.name, image: edge(frontOf(putShape(e, where, x))), on: false })) }))
  }
  /** How the hem of this pattern can be cut: plain, the library's ways, and those other patterns in the notebook have. The one it has is shown as it is. Nothing where a hem cannot be cut. */
  get hems() {
    const g = this.now; if (!g?.cut || this.place !== 'pattern' || this.side === 'back' || !(kindSaid(g.kind).shapes as readonly Where[]).includes('edge')) return undefined
    const has = g.cut.edging, lib = new Set<string>(EDGES.map((e) => e.name)), own = new Map<string, Edging>(); for (const e of [has, ...this.book.garments.map((x) => x.cut?.edging)]) if (e && !lib.has(e.name) && !own.has(e.name)) own.set(e.name, e)
    const image = (e?: Edging) => { const n = 3, high = e ? (100 / n) * (e.deep / e.wide) : 0, line = e ? Array.from({ length: n }, (_, i) => e.line.map(([a, d]) => `${(((i + a / 100) * 100) / n).toFixed(1)} ${(72 - high + (d / 100) * high).toFixed(1)}`)).flat() : ['0 72', '100 72']; return 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path fill="#f4f3ee" stroke="#2b56c5" stroke-width="1.8" stroke-linejoin="round" d="M-3 -3L${line.join('L')}L103 -3Z"/></svg>`) }
    return { list: [{ id: 'plain', name: 'Plain', image: image(), on: !has }, ...EDGES.map((e) => ({ id: e.id, name: e.name, image: image(e), on: has?.name === e.name })), ...[...own.values()].map((e) => ({ id: `own ${e.name}`, name: e.name, image: image(e), on: has?.name === e.name }))], wide: has && String(Math.round(has.wide * 100)), own }
  }
  cutHem(id: string) { const e = this.hems?.own.get(id.slice(4)); this.ask(id.startsWith('own ') && e ? { do: 'edge_hem', garment: this.garment, name: e.name, wide: e.wide, deep: e.deep, line: JSON.stringify(e.line) } : { do: 'edge_hem', garment: this.garment, edge: id }) }
  /** One repeat wider or narrower, and as much deeper or shallower. */
  widen(cm: string) { const e = this.now?.cut?.edging; if (e) this.ask({ do: 'edge_hem', garment: this.garment, wide: +cm / 100, deep: Math.min(0.2, Math.max(0.005, Math.round(((e.deep * +cm) / 100 / e.wide) * 1000) / 1000)) }) }
  putShape(where: Where, shape: string) { if (where === 'sleeve' && shape === 'none') return void this.ask({ do: 'sleeves', garment: this.garment, sleeves: 'no' }); if (this.ask({ do: 'put_shape', garment: this.garment, on: this.place === 'pattern' ? 'pattern' : 'tracing', ...(this.place !== 'pattern' && { try: this.attempt }), where, shape } as unknown as Command)) { this.picked = undefined; this.fitted() } }
  /** the pin that was tapped, while it is still there */
  get pin() { return this.tool === 'pin' ? this.pins.find((p) => p.picked) : undefined }
  /** whether the pin can go: the ones that hold the shape stay */
  get spare() { const p = this.pin, e = this.base, n = p && e && this.side === 'front' ? takePin(e, p.half, p.id) : undefined; return !!n && !!e && pinsOf(n, false).length < pinsOf(e, false).length }
  pinCorner(corner: boolean) { const p = this.pin; if (p && this.edit({ do: 'pin_corner', half: p.half, pin: p.id, corner })) this.fitted() }
  /** whether the pin can be let go from its twin, or brought back, and what that does */
  get twin(): { can: boolean; says: string } { const p = this.pin, e = this.base; if (!p || !e || this.side === 'back' || p.id === 'mid' || p.id === 'low') return { can: false, says: 'A pin on the middle belongs to both sides' }; return !p.alone ? { can: true, says: 'Alone: let this pin go from its twin' } : bringBack(e, p.half, p.id) ? { can: true, says: 'Alone: tap to bring it back to its twin' } : { can: false, says: 'Alone: it has no twin on the other side' } }
  pinAlone() { const p = this.pin; if (p && this.edit({ do: 'pin_alone', half: p.half, pin: p.id, alone: !p.alone })) this.fitted() }
  takePin() { const p = this.pin; if (p && this.edit({ do: 'take_pin', half: p.half, pin: p.id })) { this.picked = undefined; this.fitted() } }
  /** where you are, and how you have it */
  get at(): Stop { const p = this.place, g = p === 'trace' || p === 'pattern' || p === 'pieces'; return { place: p, ...(p !== 'book' && { outfit: this.suit }), ...(p !== 'book' && p !== 'figure' && { sheet: this.sheet }), ...(g && { garment: this.garment }), ...(p === 'trace' && { attempt: this.attempt }), ...(g && { side: this.side }), ...(HAS[p].length > 0 && { tool: this.tool }) } }
  /** what an assistant is told you are at */
  get focus(): Focus { const p = this.pin; return { at: this.at, ...(p && { pin: { half: p.half, id: p.id } }), ...(this.piece && { piece: this.piece }), ...(this.seam && { seam: this.seam }), ...(this.cutEdges.on && { edge: this.cutEdges.on }), ...(this.placedNow && { placed: this.putId }) } }
  /** which sheet in the piles is in front of you */
  get here() { return key(this.at) }
  /** what the sheet in front of you is called */
  get title() { return nameOf(this.book, this.at) }

  // --- moving: the way on, a tap in the piles, and back. Moving changes nothing in the notebook.
  private depth = 0
  /** A move, however many steps it takes inside: where you were is added to the way you came. */
  private moved(f: () => void) { if (this.depth) return f(); const was = this.at; this.depth++; try { f() } finally { this.depth-- } this.trail = step(this.trail, was, this.at); this.drawn++ }
  /** where you are, by name: from the notebook in to the sheet in front of you */
  get whereabouts() { return line(this.book, this.at).map((s) => short(this.book, s)) }
  /** To the sheet at place `n` of that line, as you left it if you have been there. It is a move like any other, so Back leads here again. */
  climb(n: number) { const to = line(this.book, this.at)[n]; if (to) this.moved(() => this.restore(this.trail.findLast((s) => key(s) === key(to)) ?? to)) }
  private get before_(): Stop | undefined { return this.place === 'pick' ? { ...this.at, place: 'sketch' } : (backTo(this.book, this.trail)?.to ?? up(this.book, this.at)) }
  /** The way back, by the name of where it goes. In a notebook only just opened it leads up the line. Nothing at the notebook itself. */
  get wayBack() { const to = this.before_; return to && { says: `Back to ${nameOf(this.book, to)}`, go: () => this.back() } }
  /** Back one step. The sheet is as you left it: the same side up, the same tool in hand. */
  back() {
    if (this.place === 'pick') return this.restore({ ...this.at, place: 'sketch' })
    const t = backTo(this.book, this.trail); if (t) { this.trail = t.trail; return this.restore(t.to) }
    const to = up(this.book, this.at); if (to) this.restore(to)
  }
  /** A notebook opens where it was left, on this device. A tablet that put the page away comes back to the same page. */
  private get left() { return `sketchbook-left${this.books?.here ?? ''}` }
  private resume() { try { const s = JSON.parse(localStorage.getItem(this.left) ?? 'null') as Stop | null; if (s && there(this.book, s)) this.restore(s.place === 'pick' ? { ...s, place: 'sketch' } : s) } catch { /* nothing kept, or nothing that can be read: it opens at its outfits */ } }
  /** called by the screen whenever another sheet is in front of you */
  leaveOff() { try { localStorage.setItem(this.left, JSON.stringify(this.at)) } catch { /* a page that may keep nothing */ } }
  private restore(s: Stop) {
    this.depth++
    try { if (s.sheet) this.sheet = s.sheet; const o = s.outfit ?? B.outfitOf(this.book, this.sheet)?.id; if (o) this.suit = o; this.garment = s.garment ?? ''; this.attempt = s.attempt ?? ''; this.arrive(s.place); this.side = s.side ?? 'front'; if (s.tool && HAS[s.place].includes(s.tool as Tool)) this.tool = s.tool as Tool }
    finally { this.depth-- } this.drawn++
  }
  /** a note the slip that says something can take you to */
  pointed = $state('')
  say(t: string, note = '') { this.says = t; this.pointed = note; clearTimeout(this.job); this.job = window.setTimeout(() => { this.says = ''; this.pointed = '' }, note ? 15000 : 5000) }
  go(p: Place) { this.moved(() => this.arrive(p)) }
  private arrive(p: Place) { this.cutEdges.letGo(); this.piece = ''; this.seam = ''; this.putId = ''
    this.walking = false; this.live = []; this.fetching = false; if (p === 'sketch' || p === 'pick' || this.place === 'pick') this.wipe()
    if (p === 'figure' && !this.onTable.wears.includes(this.garment)) this.garment = ''
    this.view = p === 'pattern' ? this.around(this.now!.cut!.edge) : FULL; const shaped = this.place === 'trace' || this.place === 'pattern'; this.place = p; if (HAS[p].length && (!HAS[p].includes(this.tool) || (p === 'trace' && !shaped))) this.tool = HAS[p].includes('pin') ? 'pin' : 'pen' // a garment arrives with its pins showing
    this.drawn++; if (this.mat) void this.sew()
  }
  /** Pull a sheet out of the piles. */
  goto(here: string) {
    const k = here[0], x = here.slice(1), n = this.next
    if (k === 'b') return this.go('book')
    if (k === 'f') return this.go('figure')
    if (here === 'gt') return this.place === 'sketch' && n ? n.go() : this.say(this.place === 'sketch' ? 'Draw the outfit first. Then a garment can be traced from it.' : 'Go to the sketch and trace a garment there: its tracing is made from it.') // an empty outline: taken if it is the next step, and says what comes first if not
    if (here.startsWith('gc')) { const g = this.garments.find((g) => g.id === here.slice(2)); return this.place === 'trace' && g?.id === this.garment && n && !n.no ? n.go() : this.say(`No pattern is cut for ${g?.name ?? 'it'}. ${this.place === 'trace' && g?.id === this.garment ? (n?.no ?? '') : 'Go to its tracing first, and cut it there.'}`) }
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
  run(c: Command, by: Who = 'you', undo = true) {
    const was = this.book; if (!this.session.run(c, by, undo ? this.here : undefined)) return false; const now = this.book
    if (this.mat) void this.sew(moves(was, now))
    if (by === 'assistant' && (c.do === 'write_note' || c.do === 'answer_note')) { const n = now.notes!.at(-1)!; this.say(`The assistant ${n.to ? 'answered a note' : 'laid a note'} on ${this.called(n)}: ${n.text.length > 90 ? n.text.slice(0, 89) + '…' : n.text}`, n.to ?? n.id) }
    else if (by === 'assistant' && c.do === 'new_print') this.say(`The assistant made a print, ${now.prints!.at(-1)!.name}. It lies with the prints.`)
    else if (by === 'assistant') this.say(`The assistant changed ${now.garments.find((g) => g.id === c.garment)?.name ?? 'the notebook'}. Undo takes it back.`)
    return true
  }
  private desk?: ReturnType<typeof mcp>
  /** Where an assistant's messages are answered: the notebook read, and changed by the same commands as from the screen. */
  get assistant() { return (this.desk ??= mcp(deskOf(this.session as Session<unknown>, { eyes: eyesOf(this), focus: () => this.focus, tryOn: (g) => this.tryOn(g as Garment), run: (c, by) => this.run(c, by) }))) }
  /** The door an assistant comes in by, shut until you open it. */
  readonly door = new Door(() => this.assistant)
  /** The same from the screen: a refusal is said, not thrown. True if it was done. */
  private ask(c: Command, undo: boolean | '' = true) { try { return this.run(c, 'you', undo !== '') } catch (e) { if (!(e instanceof Refused)) throw e; this.say(e.message); return false } }
  private put(b: Book, by: Who = 'you', what: Command | string = 'by hand', at?: string) { this.session.put(b, by, what, at) }
  /** the session has a new book: show it, and write it down a moment later */
  private shown(b: Book, was = this.book) { for (const c of B.inksOf(b)) inks.add(c); this.book = b; if (!this.drafter && b.garments.some((g) => g.cut?.measures)) void this.draftsman(); this.drawn++; this.stay(was); if (this.place === 'pattern' && !this.moving && this.now?.placed !== was.garments.find((g) => g.id === this.garment)?.placed) this.fit() /* a picture on a sleeve is out past the drawn edge */; if (!this.store) return; clearTimeout(this.timer); this.unsaved = true; this.timer = window.setTimeout(() => void this.saveNow(), 400) }
  private unsaved = false
  /** If the sheet in front of you has gone into the basket, whoever threw it, you are at the nearest sheet above it that is still there. The way you came loses the sheets that are gone. */
  private stay(was: Book) { if (there(this.book, this.at) || !this.book.outfits.length) return; let to = up(was, this.at); while (to && !there(this.book, to)) to = up(was, to); this.trail = this.trail.filter((s) => there(this.book, s)); this.restore(to ?? { place: 'book' }) }
  /** What throwing away the sheet in front of you throws: the sketch, the try if the garment has another, else the garment, and at the figure the outfit. Nothing at the notebook, on tracing paper only laid down, or for the notebook's only outfit. */
  get throwable(): { what: 'sketch' | 'try' | 'garment' | 'outfit'; id: string; says: string } | undefined {
    const p = this.place, g = this.now
    if (p === 'sketch') return !B.begun(this.book, this.onTable.id) && this.onTable.sheets.length === 1 && this.book.outfits.length > 1 ? { what: 'outfit', id: this.onTable.id, says: 'Throw this page away' } /* all there is of it */ : { what: 'sketch', id: this.sheet, says: 'Throw this sketch away' }
    if (p === 'figure') return this.book.outfits.length > 1 ? { what: 'outfit', id: this.onTable.id, says: 'Throw this outfit away' } : undefined
    if (!g || p === 'pick' || p === 'book') return undefined
    return p === 'trace' && g.tries.length > 1 ? { what: 'try', id: this.attempt, says: 'Throw this try away' } : { what: 'garment', id: g.id, says: `Throw ${g.name} away` }
  }
  /** Throw away the sheet in front of you. It goes into the basket, you are at the sheet above it, and Undo there brings it back. */
  throwAway() { const t = this.throwable; if (!t) return; const was = this.book; let to = up(was, this.at); const gone = B.throwAway(was, t.what, t.id); while (to && !there(gone, to)) to = up(was, to)
    try { if (this.session.run({ do: 'throw_away', what: t.what, id: t.id }, 'you', key(to ?? { place: 'book' }))) this.say(`${gone.basket?.[0].name ?? 'It'} is in the basket. Undo brings it back.`) } catch (e) { if (!(e instanceof Refused)) throw e; this.say(e.message) }
  }
  /** what lies in the basket, the last thrown first, each with its picture and why it cannot come out yet */
  get basket() { return (this.book.basket ?? []).map((t) => { const sheet = (id?: string) => this.sheets.find((s) => s.id === id), s = t.what === 'sketch' ? sheet(t.id) : t.what === 'outfit' ? sheet(t.outfit.sheets[0]) : undefined, g = t.what === 'garment' ? t.garment : undefined, x = t.what === 'try' ? t.try : g && !g.cut ? g.tries.at(-1) : undefined
    return { id: t.id, name: t.name, held: B.held(this.book, t.id), image: this.thumb(g?.cut ? { edge: frontOf(g.cut.edge), dye: g.made.colour } : x ? { ink: x.ink.front, edge: frontOf(x.edge) } : s ? { ink: s.ink, pose: s.pose } : {}) } }) }
  /** Take something out of the basket: it is back where it was. */
  takeOut(id: string) { if (this.ask({ do: 'take_out', id })) this.say('It is back where it was.') }
  /** A change that Undo takes back, on the sheet it was made on. */
  private change(b: Book) { this.put(b, 'you', 'by hand', this.here) }
  /** how many changes to the sheet in front of you can be taken back */
  get undoable() { void this.drawn; return this.place === 'pick' ? this.picks.length : this.session.undoable(this.here) }
  /** Take back the last change to the sheet in front of you. It never moves you, and what was changed on other sheets since stays. */
  undo() {
    if (this.place === 'pick') { this.picks.pop()?.(); this.drawn++; return }
    const was = this.book; if (this.session.undo(this.here)) this.stepped(was)
  }
  get redoable() { void this.drawn; return this.place === 'pick' ? 0 : this.session.redoable(this.here) }
  /** Do again what was last taken back here. */
  redo() { const was = this.book; if (this.place !== 'pick' && this.session.redo(this.here)) this.stepped(was) }
  private stepped(was: Book) { if (this.place === 'pattern') this.fit(); if (this.mat) void this.sew(moves(was, this.book)) }
  /** Two or three fingers tapped. Nobody sees a button go down, so it is said. */
  byTap(way: 'undo' | 'redo') { if (way === 'undo' ? !this.undoable : !this.redoable) return this.say(way === 'undo' ? 'There is nothing to take back on this sheet.' : 'There is nothing to do again on this sheet.'); this[way](); this.say(way === 'undo' ? 'Taken back. Three fingers do it again.' : 'Done again.') }
  /** keep the whole pattern in sight */
  private fit() { const e = this.now?.cut?.edge; if (e && !inside(this.around(e, 0), this.view)) this.view = this.around(e) }
  /** the browser was asked not to clear this away: once there is something to lose */ private guarded = false
  private async write() {
    const store = this.store!, there = new Set(await store.kept()), going = new Map<C, Promise<string>>(), keep = async (c: C) => { const id = B.newId(); await store.putInk(id, await inkBlob(c)); this.ids.set(c, id); return id }, inkId = async (c: C) => { const id = this.ids.get(c); if (id && there.has(id)) return id /* a drawing that Undo brought back was cleared away when it was gone, and is kept again */; let p = going.get(c); if (!p) going.set(c, (p = keep(c))); return p } /* named only once it is kept: a drawing that could not be kept is tried again at the next save */
    try { await store.save(await B.saved(this.book, inkId)); if (!this.guarded) { this.guarded = true; void keepSafe() } } catch (e) { this.say(`This could not be saved. It is here until you close the page. (${e instanceof Error ? e.message : e})`) }
  }

  // --- sheets
  private get posed() { return POSES.find((p) => p.pose && samePose(p.pose, this.page?.pose))?.id }
  /** One more page for the outfit on the table. Its figure stands as the one in front of you does, unless it is told how. */
  add(pose = this.posed) { if (this.ask({ do: 'new_sketch', outfit: this.suit, ...(pose && { pose }) }, '')) this.turn(this.sheets.at(-1)!.id) }
  /** A new outfit, begun with a blank sketch. */
  newOutfit() { const o = this.book.outfits.at(-1), p = o?.sheets.length === 1 && !B.begun(this.book, o.id) ? this.sheets.find((s) => s.id === o.sheets[0]) : undefined; if (p && !this.inked(p.ink)) return this.turn(p.id) /* the last page is still empty: that is the one */; this.begin() }
  private begin(pose?: string) { if (this.ask({ do: 'new_sketch', ...(pose && { pose }) }, '')) this.turn(this.sheets.at(-1)!.id) }

  // --- the pages of the notebook, while you draw
  /** this page among them all. There is always an empty one to go on with, and never two: `fresh` says that the next one is still to come. */
  get leaf() { const l = B.leaves(this.book, this.sheet), called = (id?: string) => id && nameOf(this.book, { place: 'sketch', sheet: id }); return { ...l, fresh: !l.after && !this.blank, from: called(l.before), to: called(l.after) } }
  /** nothing is drawn on the page in front of you */
  /** where the photo of the paper page this one came from can be looked at */
  get paperPage() { const p = B.paperOf(this.book, this.sheet); return p && photoLink(p.photo) }
  get blank() { return this.place === 'sketch' && !this.inked(this.page.ink) }
  leafOn(way: 1 | -1) { const l = this.leaf, to = way > 0 ? l.after : l.before; if (to) this.turn(to); else if (way > 0 && l.fresh) this.begin(this.posed) }
  /** Open an outfit: its figure, wearing it. While nothing is cut for it there is nothing to see there, and it opens at its first page. */
  toOutfit(id: string) { this.moved(() => { const o = this.book.outfits.find((o) => o.id === id); if (!o) return; this.suit = id; this.sheet = o.sheets[0] ?? this.sheet; this.garment = ''; this.arrive(o.sheets.length && !B.begun(this.book, id) ? 'sketch' : 'figure') }) }
  /** every outfit of the notebook, with the sketch that stands for it */
  get outfits() { return this.book.outfits.map((o) => ({ id: o.id, name: o.name, pages: o.sheets.length, sketch: this.sheets.find((s) => s.id === o.sheets[0]), worn: B.worn(this.book, o.id) })) }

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
  get poses() { return POSES.map((p) => { const k = poseKey(p.pose); if (!this.faces.has(k)) this.faces.set(k, this.thumb({ pose: p.pose, bold: true })); return { id: p.id, name: p.name, image: this.faces.get(k)!, on: samePose(p.pose, this.page.pose) } }) }
  /** Stand the figure of this page another way. A drawing belongs to the pose it was drawn in, so once something is drawn it is one more page of the outfit that stands so. */
  setPose(id: string) {
    if (!this.blank) return this.add(id); const p = POSES.find((x) => x.id === id); if (!p || samePose(p.pose, this.page.pose)) return
    this.ask({ do: 'pose_sheet', sheet: this.sheet, pose: id })
  }
  /** A drawing off this sheet, laid on the straight figure. Nothing if the sheet stands straight already. */
  private flat(outline: Pt[]) { const p = this.page.pose; return p && straighten(outline, this.stance(p).joints, this.stance().joints) }
  private bent(from: C, back: (p: Pt) => Pt) { const c = sheet(from), g = c.getContext('2d')!, r = bend(g.getImageData(0, 0, INK_W, INK_H), (p) => toInk(back(fromInk(p)))); g.putImageData(new ImageData(r.data as Uint8ClampedArray<ArrayBuffer>, INK_W, INK_H), 0, 0); return c }
  /** The sketch as it lies under a garment's tracing paper: straightened the way the garment was, so the two still fit. The sketch itself is never changed. */
  private sketch(g: Garment) { const p = this.page; if (!p.pose || !g.fit) return inks.whole(p.ink); let m = this.under.get(p.ink); if (!m) this.under.set(p.ink, (m = new Map())); let c = m.get(g.id); if (!c) m.set(g.id, (c = inks.add(this.bent(p.ink, shift(this.stance(p.pose).joints, this.stance().joints, g.fit).back)))); return inks.whole(c) }
  turn(to: string) { this.moved(() => { this.sheet = to; this.suit = B.outfitOf(this.book, to)?.id ?? this.suit; this.garment = ''; this.arrive('sketch') }) }
  wipe() { this.found = undefined; this.glow = sheet(); this.picks = []; this.drawn++ }
  /** A garment comes to the table in the outfit that is open if that one wears it or drew it, and in its own outfit if not. */
  private seat(g: Garment) { const o = this.onTable; if (!o.wears.includes(g.id) && !o.sheets.includes(g.sheet)) this.suit = B.outfitOf(this.book, g.sheet)?.id ?? this.suit }
  /** Garments lifted off a photo by hand, already stood on our figure, become one more page of the outfit. Each drawing's outline parts it from the next. */
  addPhoto(parts: { outline: Pt[]; ink: C }[], photo?: C) { const ink = sheet(), a = ink.getContext('2d')!; for (const p of parts) a.drawImage(p.ink, 0, 0); this.addPages([{ ink, lines: parts.map((p) => p.outline) }], photo, this.suit) }
  /** The drawings of a page of paper, each a page of its own that begins an outfit, or one more page of the outfit `to`. The empty page at the end is used first. You are left at the first of them. */
  addPages(pages: PaperPage[], /** the page of paper they are from */ photo?: C, to?: string) {
    let book = this.book, first = ''; const came: string[] = []; const o = book.outfits.at(-1), spare = !to && o?.sheets.length === 1 && !B.begun(book, o.id) ? book.sheets.find((s) => s.id === o.sheets[0]) : undefined
    pages.forEach((p, i) => {
      const lines = sheet(), g = lines.getContext('2d')!; g.lineWidth = 4; for (const l of p.lines) g.stroke(path(l.map(toInk)))
      if (!i && spare && !this.inked(spare.ink)) { book = B.inkSheet(book, spare.id, p.ink, lines); book = B.poseSheet(book, spare.id, p.pose); first = spare.id; came.push(first) } else { const r = B.addSheet(book, p.ink, lines, p.pose, to); book = r.book; first ||= r.id; came.push(r.id) }
      if (p.figure) book = B.knowFigure(book, p.figure.is, p.figure.was)
    })
    if (!first) return; if (photo) book = B.addPaper(book, photo, came); this.put(book); this.turn(first); this.say(pages.length > 1 ? `${pages.length} pages from your photo. The next one is at the corner.` : 'A page from your photo.')
  }
  /** our figure in any pose, to stand under a drawing */
  figure(pose?: Pose) { const { outline, joints } = this.stance(pose); return { outline, joints } }
  /** what a photo is stood on */
  get still() { return { outline: this.body, joints: jointsOf({ bones: this.fig.bones }) } }

  // --- the pen
  /** the pixels the pen is on */
  private get ink() { return inks.whole(this.place === 'sketch' ? this.page.ink : this.tr!.ink[this.side]) }
  // --- the colours of the page in front of you (I73)
  /** those drawn with here since the notebook was opened, the last first */
  private last = $state.raw<Record<string, string[]>>({}); private onPage = $state.raw<string[]>([])
  private drewWith() { const l = this.last[this.here] ?? []; if (l[0] !== this.color) this.last = { ...this.last, [this.here]: [this.color, ...l.filter((c) => c !== this.color)] } }
  /** Look at what the page is drawn in. Done once, when you come to it: a page is a million dots. */
  lookAtColours() {
    const seen = this.place === 'sketch' || this.place === 'pick' ? [this.page.ink] : this.place === 'trace' ? [this.tr!.ink[this.side], this.page.ink] : this.place === 'pieces' ? Object.values(this.now?.paint ?? {}) : [], small = sheet(undefined, 256, 384), g = small.getContext('2d')!, px: Uint8ClampedArray[] = []; g.imageSmoothingEnabled = false
    for (const c of seen) { g.clearRect(0, 0, 256, 384); g.drawImage(inks.whole(c), 0, 0, 256, 384); px.push(g.getImageData(0, 0, 256, 384).data) }
    this.onPage = [...new Set(px.flatMap((p) => coloursOn(p, BOX)))]
  }
  /** at most so many colours for beside the page; `full` makes up the number on a page with few */
  few(most: number, full = false) { return besidePage(this.color, this.last[this.here] ?? [], this.onPage, BOX, most, full ? FIRST : []) }
  private brush(): Brush { const t = this.tool as Marks; return { kind: t, color: this.color, size: this.size[t] } }
  /** The dropper: the next touch takes the colour under it. */
  private fetch(p: Sample) {
    this.fetching = false; const back = this.place === 'trace' && this.side === 'back', at = (c: C, x: number) => inks.whole(c).getContext('2d')!.getImageData(Math.round(x), Math.round(p[1]), 1, 1).data
    for (const [r, g, b, a] of this.place === 'sketch' ? [at(this.page.ink, p[0])] : [at(this.tr!.ink[this.side], p[0]), at(this.page.ink, back ? INK_W - p[0] : p[0])]) if (a > 60) { this.color = '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join(''); return }
    this.say('There is no colour there.')
  }
  /**
   * The tool in hand decides what a touch does, and nothing else does: a mark, a pin moved, or a stretch of the edge drawn again.
   * `reach` is how near a pin counts as on it, in the page's own units. A finger, once a pen has been seen, only moves pins.
   */
  down(p: Sample, stylus: boolean, reach = 30, draws = true) {
    if (this.place === 'figure' || this.place === 'pieces' || (!draws && this.tool !== 'pin' && this.place !== 'pick')) return; if (this.fetching) return this.fetch(p); this.line = [[p[0], p[1]]]; if (this.place === 'pick') { const t = this.parting, f = this.found?.two; if (t && f && Math.abs(p[1] - t[1]) < reach && p[0] > f.from - reach && p[0] < f.to + reach) this.partingAt = t[1]; else this.live = this.line; return }
    if (this.tool === 'pin') {
      this.shut = !!this.offer; this.putAway(); clearTimeout(this.wait); this.near = reach; this.wait = window.setTimeout(() => this.hold([p[0], p[1]], reach), HOLD); if (this.place === 'pattern' && (this.grip = this.gripAt(p, reach))) return
      const near = this.pins.filter((q) => q.free).map((q) => ({ q, d: Math.hypot(toInk(q.at)[0] - p[0], toInk(q.at)[1] - p[1]) })).sort((a, b) => a.d - b.d)[0]
      if (near && near.d < reach * 2.5) { this.held = `${near.q.half} ${near.q.id}`; this.heldAt = toInk(near.q.at) } else if (this.side === 'back' && !this.putAt(p)) { this.line = []; this.putId = ''; this.say(`From behind, only the pins at the ${topOf(this.now?.kind)} and the hem move.`) } // off a pin, the touch may be a tap on the thread: `up` knows
      return
    }
    if (this.tool === 'edge' || this.tool === 'scissors') { this.live = this.line; return }
    if (inks.mend(this.ink)) this.drawn++
    this.stroke = new Stroke(this.ink, this.brush(), stylus, false); this.stroke.add(p); this.drawn++
  }
  /** What was begun was never meant: a second finger came down, and it is the sheet that is moved. */
  letBe() { clearTimeout(this.wait); this.line = []; this.live = []; this.stroke = undefined; this.grip = this.shifting = this.held = this.moving = this.partingAt = undefined; this.drawn++ }
  move(p: Sample) {
    if (!this.line.length) return
    if (this.partingAt !== undefined) { this.line = [this.line[0], [p[0], p[1]]]; this.partingAt = this.found!.two!.y + p[1] - this.line[0][1]; return }
    if (this.grip && !this.shifting && Math.hypot(p[0] - this.line[0][0], p[1] - this.line[0][1]) < this.near / 4) return
    if (this.grip) { clearTimeout(this.wait); this.asked = undefined }
    if (this.tool === 'pin' && !this.grip && !this.moving) { if (Math.hypot(p[0] - this.line[0][0], p[1] - this.line[0][1]) < this.near / 4) return; clearTimeout(this.wait); this.asked = undefined } // a hand is never quite still: until it has gone a little way it is a tap, or a hold
    if (this.grip) { this.line = [this.line[0], [p[0], p[1]]]; this.shifting = this.gripped(this.line); return }
    if (this.held) { const [half, id] = this.held.split(' ') as ['right' | 'left', string]; this.moving = movePin(this.base!, half, id, fromInk(this.dragged(p)), this.side === 'back'); this.line = [this.line[0], [p[0], p[1]]]; return } // the line of a held pin is where it was taken and where it is now
    this.line = [...this.line, [p[0], p[1]]]; if (this.stroke) { this.stroke.add(p); this.drawn++ } else this.live = this.line
  }
  /** where the held pin goes: as far as the hand has gone, so it does not jump to a hand that took it from beside it */
  private heldAt: Pt = [0, 0]
  private dragged(p: readonly number[]): Pt { return [this.heldAt[0] + p[0] - this.line[0][0], this.heldAt[1] + p[1] - this.line[0][1]] }
  up() {
    clearTimeout(this.wait); if (this.tool === 'pin' && this.asked) { this.line = []; this.held = this.grip = undefined; return } // it was held, and what was asked for lies open
    const to = this.line.length && this.held ? this.dragged(this.line.at(-1)!) : undefined
    if (this.tool === 'pin' && !this.moving && !this.grip && this.line.length) {
      const [a, z] = [this.line[0], this.line.at(-1)!]; if (this.shut) { this.line = []; this.held = undefined; return } // a tap beside what was offered puts it away, and does nothing else
      if (Math.hypot(z[0] - a[0], z[1] - a[1]) < this.near / 4 && !this.putId && !(this.place === 'pattern' && !this.held && this.putAt([a[0], a[1], 0.5]))) { const m = this.meant([a[0], a[1]], this.near); if (m === 'thread') { this.line = []; this.held = undefined; return this.addPin([a[0], a[1]]) } if (m) this.held = `${m.half} ${m.id}` }
    }
    const l = this.line, st = this.stroke; this.line = []; this.live = []; this.stroke = undefined; if (!l.length) return
    if (this.grip) { const far = Math.hypot(l.at(-1)![0] - l[0][0], l.at(-1)![1] - l[0][1]) > this.near / 4, p = this.gripped(l), all = this.grip.by === 'all'; this.grip = this.shifting = undefined; if (!far) { if (all) this.putId = '' } else this.ask({ do: 'move_print', garment: this.garment, placed: p.id, x: p.at[0], y: p.at[1], wide: p.wide, turn: p.turn ?? 0 }); return }
    if (this.tool === 'pin' && !this.held) { const on = this.place === 'pattern' ? this.putAt([l[0][0], l[0][1], 0.5]) : undefined, was = this.putId; this.putId = ''; if (Math.hypot(l.at(-1)![0] - l[0][0], l.at(-1)![1] - l[0][1]) < 12) { if (on) return this.choosePut(on); if (was || this.side === 'back') return } } // a tap beside it lets go of it, and does nothing else
    if (this.held) { this.putId = ''; const [half, pin] = this.held.split(' '), at = fromInk(to ?? l.at(-1)!), moved = !!this.moving; this.held = undefined; this.moving = undefined; this.picked = moved ? `${half} ${pin}` : this.picked === `${half} ${pin}` ? undefined : `${half} ${pin}`; if (moved && this.edit({ do: 'move_pin', half, pin, x: at[0], y: at[1] })) this.fitted(); return }
    if (this.tool === 'pin') { const a = l[0], z = l.at(-1)!; this.picked = undefined; if (Math.hypot(z[0] - a[0], z[1] - a[1]) >= 12) this.say('Take a blue pin to move it, or tap the thread to put a pin in.'); else this.addPin([a[0], a[1]]); return }
    if (this.partingAt !== undefined) { const y = this.partingAt, went = Math.abs(l.at(-1)![1] - l[0][1]) > 6; this.partingAt = undefined; return went ? this.partAs('two', y) : this.shine(l) }
    if (this.place === 'pick') return this.shine(l)
    if (this.tool === 'scissors') return this.snip(l)
    if (this.tool === 'edge') { if (l.length > 4 && this.edit({ do: 'redraw_edge', line: l.map(fromInk).map((p) => p.map((v) => v.toFixed(4)).join()).join(' ') })) this.fitted(); return }
    if (!st) return; if (this.tool !== 'eraser') this.drewWith()
    if (this.place === 'sketch') {
      let lines: C | undefined; const s = this.page, t = this.tool as Marks
      if (t !== 'crayon') { inks.whole(s.lines); inks.mend(s.lines); lines = sheet(s.lines); const g = lines.getContext('2d')!; g.globalCompositeOperation = t === 'eraser' ? 'destination-out' : 'source-over'; g.lineWidth = this.size[t]; g.lineCap = g.lineJoin = 'round'; g.stroke(path(l, false)) }
      this.change(B.inkSheet(this.book, s.id, st.result, lines)); return
    }
    const t = this.tr!; this.change(B.editTry(this.book, this.garment, t.id, { ink: { ...t.ink, [this.side]: st.result } }))
  }
  /** A change to the edge in front of you: the try's, or the pattern's, which the figure then wears. */
  private edit(c: Record<string, unknown>) { return this.ask({ garment: this.garment, on: this.place === 'pattern' ? 'pattern' : 'tracing', ...(this.place !== 'pattern' && { try: this.attempt }), ...(c.do !== 'sides_alike' && { side: this.side }), ...c } as unknown as Command) }
  private fitted() { if (this.place === 'pattern') this.fit() }
  // --- seams of your own: the scissors draw them on the pattern, on the side in front of you
  /** the seam that was tapped, and whose slip can take it out */
  seam = $state('')
  /** the seams of your own on the side in front of you, on the page, and why one is not sewn */
  get seams() { const c = this.place === 'pattern' ? this.now?.cut : undefined; if (!c?.seams) return []; let un: Record<string, string> | undefined; try { un = this.room.made(c).pattern?.unlaid } catch { /* no pattern fits: nothing is sewn */ } return c.seams.filter((s) => s.side === this.side).map((s) => ({ id: s.id, line: s.line.map(toInk), why: un?.[s.id], picked: s.id === this.seam })) }
  /** With the scissors: a tap on a seam picks it, and a line from edge to edge cuts one. */
  private snip(l: Pt[]) {
    const long = l.reduce((n, p, i) => n + (i ? Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) : 0), 0)
    if (long < 12) { const near = this.seams.map((s) => ({ s, d: Math.min(...s.line.map((q) => Math.hypot(q[0] - l[0][0], q[1] - l[0][1]))) })).sort((a, b) => a.d - b.d)[0]; this.seam = near && near.d < 30 ? (near.s.id === this.seam ? '' : near.s.id) : ''; if (!this.seam && !near) this.say('Draw a line across the cloth, from edge to edge.'); return }
    const body = l.map(fromInk), line = even(body, Math.max(1, Math.min(200, Math.round(body.reduce((n, q, i) => n + (i ? Math.hypot(q[0] - body[i - 1][0], q[1] - body[i - 1][1]) : 0), 0) / 0.01)))); this.seam = ''; this.ask({ do: 'cut_seam', garment: this.garment, side: this.side, line: line.map((p) => p.map((v) => v.toFixed(4)).join()).join(' ') })
  }
  /** Take the picked seam out again. */
  takeSeam() { if (this.seam && this.ask({ do: 'take_out_seam', garment: this.garment, seam: this.seam })) this.seam = '' }
  /** Left becomes what right is, or they go their own ways. */
  match() { if (this.edit({ do: 'sides_alike', alike: !this.alike })) this.fitted() }
  get alike() { const e = this.base; return !!e && e.left === e.right }
  private shine(l: Pt[]) {
    const was = this.glow, had = this.found, tap = l.every((q) => Math.hypot(q[0] - l[0][0], q[1] - l[0][1]) < 14), c = tap ? sheet() : sheet(this.glow), g = c.getContext('2d')!; // a tap chooses afresh, a scribble adds to what is chosen
    g.lineWidth = tap ? 6 : 90; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#000'; g.stroke(path(l.length > 1 ? l : [l[0], [l[0][0] + 1, l[0][1]]], false)); this.glow = c
    if (tap) { const f = this.meantBy(l[0]); if (!f) { this.glow = was; return this.say('Nothing is drawn there. Tap inside a garment, or scribble over it.') } g.fill(path(f.outline.map(toInk))); this.found = f; this.picks.push(() => { this.glow = was; this.found = had }); this.drawn++; return }
    const p = this.page, w = INK_W / 2, h = INK_H / 2, on = (x: C) => Uint8Array.from(touched(halfSize(x)), (v) => (v > 0.2 ? 1 : 0)), o = highlighted(touched(halfSize(p.ink)), on(p.lines), on(c), w, h)?.map(fromHalf)
    if (o) g.fill(path(o.map(toInk)))
    if (o && o.length > 8) this.found = this.guessed(o)
    this.picks.push(() => { this.glow = was; this.found = had }); this.drawn++
  }
  private guessed(o: Pt[]) { const outline = resample(o, 0.012), k = guessKind(this.flat(outline)?.outline ?? outline, this.fig); return { outline, kind: CUT.includes(k) ? k : 'dress' } }
  /** whether a sketch that goes on past the waist was called one garment or two, and where it was parted: said once, it holds for the next garment of that sketch */
  private apart = new Map<string, { as: 'one' | 'two'; at?: number }>()
  /** What a tap on the sketch means. Where it could be one garment or two, both are there and the likelier one is chosen. */
  private meantBy(at: Pt, said = this.apart.get(this.sheet)): Found | undefined {
    const p = this.page, all = halfSize(p.ink), lines = Uint8Array.from(touched(halfSize(p.lines)), (v) => (v > 0.2 ? 1 : 0)), half = ([x, y]: Pt): Pt => [x / 2, y / 2], [mid, waist] = half(toInk([0, this.room.cutter.waist])), body = { waist, mid, metre: INK_W / 2 / PAGE.w, neck: half(toInk(this.stance(p.pose).joints.neck)) }, w = all.width, h = all.height
    const f = tapped({ ink: touched(all), lines, data: all.data, w, h }, half(at), body, said?.at), between = (o: Pt[]) => middleLine({ lines, w, h }, o, body, half(toInk([0, this.room.cutter.crotch]))[1]); if (!f) return
    if (!f.two) { const g = this.guessed(f.one.map(fromHalf)), l = HUNG.includes(g.kind) && !cutFrom(g.kind, 'trousers') ? between(f.one) : undefined; return l ? { ...g, kind: 'trousers', asks: l === 'maybe' } : g }
    const { mine, other, below } = f.two, o = { mine: this.guessed(mine.map(fromHalf)), other: this.guessed(other.map(fromHalf)) }
    const low = (below ? o.mine : o.other).outline, l = between(below ? f.two.mine : f.two.other), is = guessTwo(this.flat(low)?.outline ?? low, this.fig, l === 'legs' || (!!l && f.sure)), legs = cutFrom(is.low, 'trousers'), as = said?.as ?? (f.sure || legs ? 'two' : 'one'), two = { below, names: is.names, other: o.other.outline, y: f.two.at * 2, from: f.two.from * 2, to: f.two.to * 2, tap: at }
    return { ...(as === 'one' ? { ...this.guessed(f.one.map(fromHalf)), kind: is.one } : { ...o.mine, kind: below ? is.low : is.top }), as, sure: (f.sure || legs) && !(said?.at !== undefined), ...(as === 'two' && below && legs && l === 'maybe' && { asks: true }), two }
  }
  /** Say what the thing is that was tapped. */
  callFound(kind: Kind) { const f = this.found; if (f) this.found = { ...f, kind, ...(f.two?.below && { two: { ...f.two, names: namesOf(kind) } }) } }
  /** Say that what was tapped is one garment, or two, or where the two part. */
  partAs(as: 'one' | 'two', y?: number) {
    const f = this.found; if (!f?.two) return; const said = { as, at: y === undefined ? this.apart.get(this.sheet)?.at : y / 2 }, { from, to, below } = f.two, now = this.meantBy(y === undefined ? f.two.tap : [(from + to) / 2, y + (below ? 16 : -16)], said); // the same half stays chosen, wherever the thread goes
    if (!now?.two) return; const was = this.apart.get(this.sheet), sheet = this.sheet
    this.apart.set(sheet, said); this.found = now; this.picks.push(() => { if (was) this.apart.set(sheet, was); else this.apart.delete(sheet); this.found = f }); this.drawn++
  }
  /** the thread two garments part at, under the hand while it is dragged: where it begins across, and its height */
  private partingAt = $state<number>()
  get parting(): Pt | undefined { const f = this.found; return f?.two && f.as === 'two' ? [f.two.from, this.partingAt ?? f.two.y] : undefined }
  /** The one way on from the sheet in front of you, and why not if it cannot be taken yet. `at` is where on the sheet it belongs, when it belongs to something chosen. */
  get next(): { says: string; go: () => void; no?: string; at?: Pt } | undefined {
    const g = this.now, f = this.found
    if (this.place === 'sketch') return this.inked(this.page.ink) ? { says: 'Trace a garment', go: () => this.go('pick') } : undefined
    if (this.place === 'pick') { if (!f) return; const l = f.outline.map(toInk), xs = l.map((p) => p[0]); return { says: `Trace ${kindSaid(f.kind).this}`, go: () => this.pick(), at: [(Math.min(...xs) + Math.max(...xs)) / 2, Math.max(...l.map((p) => p[1]))] } }
    if (this.place === 'trace' && g) return this.why ? { says: 'Cut the pattern', go: () => {}, no: this.why } : this.fresh ? { says: 'To its pattern', go: () => this.toPattern(g.id) } : { says: g.cut ? 'Cut it again' : 'Cut the pattern', go: () => this.cut() }
    if ((this.place === 'pattern' || this.place === 'pieces') && g) return { says: 'See it worn', go: () => { this.ask({ do: 'wear', garment: g.id, on: true, outfit: this.onTable.id }, ''); this.go('figure') } } // a garment that was taken off is put back on: the step says worn
  }
  private marked = new WeakMap<C, boolean>()
  private inked(c: C) { let m = this.marked.get(c); if (m === undefined) { /* at full size: a single thin line is lost in a small picture. What a rubber leaves behind is fainter, and does not count */ const o = inks.whole(c), d = o.getContext('2d')!.getImageData(0, 0, o.width, o.height).data; let n = 0; for (let i = 3; i < d.length && n < 12; i += 4) if (d[i] > 48) n++; m = n >= 12; this.marked.set(c, m) } return m }
  /** What the highlighter found goes onto a tracing sheet of its own, with its edge pinned. */
  pick() {
    const f = this.found; if (!f) return; const c = sheet(), g = c.getContext('2d')!; g.save(); g.clip(path(f.outline.map(toInk))); g.drawImage(inks.whole(this.page.ink), 0, 0); g.restore()
    const made = { ...PLAIN, colour: mainColour(halfSize(c), Math.abs(area(f.outline.map(toInk))) / 4) ?? '#e6d9bd' } // no colour in the sketch: unbleached calico, as first tries are cut from
    const s = this.flat(f.outline) // drawn in a pose, traced on the straight figure
    const { book, id } = B.addGarment(this.book, this.sheet, f.kind, pinned(cutFrom(f.kind, 'trousers') ? parted(s?.outline ?? f.outline, this.room.cutter.crotch) : (s?.outline ?? f.outline), f.kind), made, s ? this.bent(c, s.back) : c, sheet(), s?.fit); this.put(book); this.wipe(); this.open(id)
  }
  /** Go to a try of a garment: its last, unless you say which. */
  open(g: string, t?: string) { this.moved(() => { this.garment = g; const x = this.now!; this.attempt = t ?? x.tries.at(-1)!.id; this.side = 'front'; this.sheet = x.sheet; this.seat(x); this.arrive('trace') }) }
  /** A new sheet over this one. The edge comes along, the pencil marks stay behind. */
  again() { if (this.ask({ do: 'new_try', garment: this.garment, try: this.attempt }, '')) this.open(this.garment, this.now!.tries.at(-1)!.id) }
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
  toPattern(g: string, sheet: 'pattern' | 'pieces' = 'pattern') { const x = this.garments.find((y) => y.id === g); if (!x?.cut) return; this.moved(() => { this.garment = g; this.sheet = x.sheet; this.seat(x); this.side = 'front'; this.arrive(sheet) }) }
  /** The pieces a garment's pattern is cut into, laid flat, each with its key and what it is made of. Nothing if no pattern fits it. */
  cutUp(g: Garment, /** as the figure wears it, whatever it is cut for */ own = false) { const l = g.cut && this.room.laid(g.cut, own); return l && { ...l, pieces: l.pieces.map((p) => ({ ...p, made: madeOf(g.made, g.pieces, p.key) })) } }
  /** the cut pieces of the garment in front of you, on their own sheet */
  get pieces() { const g = this.trying, on = g?.placed && this.place === 'pieces' ? this.onPieces(g) : undefined, l = this.place === 'pieces' && g?.cut ? this.cutUp(g) : undefined; return l && { ...l, pieces: l.pieces.map((p) => ({ ...p, paint: this.painted(this.paintOn(g!, p)), placed: this.painted(on?.get(p.key)) })) } }

  /** the measurements while a tape is being pulled: seen on the sheet, and kept when it is let go */
  private pulled = $state.raw<{ of: string; measures: Measured }>(); private rest = 0
  private get trying() { const g = this.now, p = this.pulled; return g?.cut && p?.of === g.id ? { ...g, cut: { ...g.cut, measures: p.measures } } : g }
  /** What the pieces are cut for: those measurements that matter to this garment, in centimetres. */
  get sizes() {
    const g = this.trying; if (this.place !== 'pieces' || !g?.cut) return; const own = this.room.cutter.sizes, all = sizesOf(g.cut.measures, own), cm = (v: number) => Math.round(v * 200) / 2, keys = this.room.world.pieces(g).map((p) => p.key), has = (k: string) => keys.some((x) => x.startsWith(k))
    // a tape that no piece would follow is not offered: an arm without a sleeve, the hips of a top that ends at the waist
    const list = kindSaid(g.kind).measures.filter((k) => (k !== 'arm' || has('sleeve')) && (k !== 'hip' || !has('bodice') || has('skirt'))).map((id) => { const { name, least, most } = MEASURES[id]; return { id, name, least: least * 100, most: most * 100, cm: cm(all[id]), other: Math.abs(all[id] - own[id]) > 0.0026 } })
    return { list, changed: list.filter((x) => x.other), why: this.room.unsized(g.cut), waiting: !!g.cut.measures && !this.drafter }
  }
  /** Pull one tape. The pieces follow when the hand rests: cutting them takes up to half a second. */
  pull(id: Measure, cm: number) { const g = this.now; if (!g?.cut) return; void this.draftsman(); clearTimeout(this.rest); this.rest = window.setTimeout(() => (this.pulled = { of: g.id, measures: { ...g.cut!.measures, [id]: cm / 100 } }), 120) }
  /** Let it go. Without a measurement, all of them go back to the figure's. */
  measure(id?: Measure, cm?: number) { clearTimeout(this.rest); this.ask({ do: 'measure', garment: this.garment, ...(id && { measurement: id, metres: cm! / 100 }) }); this.pulled = undefined }

  // --- prints put on a garment once
  private flats = new WeakMap<readonly Placed[], WeakMap<GarmentMesh, { prints: unknown; on: Map<string, C> }>>()
  /** Those prints as they lie on each flat piece, cut apart where the pieces are. */
  private onPieces(g: Garment, own = false): Map<string, C> | undefined {
    if (!g.cut || !g.placed) return; const l = this.room.laid(g.cut, own); if (!l) return; const m = own ? this.mesh(g, 0) : this.room.sized(g.cut), prints = this.book.prints; let flat = this.flats.get(g.placed); if (!flat) this.flats.set(g.placed, (flat = new WeakMap())); const had = flat.get(m); if (had && had.prints === prints) return had.on; if (!m.pattern) return
    const sides = (['front', 'back'] as const).map((side) => look({ placed: { list: g.placed, side } }, g.made, 'glass', this.book.prints)), on = new Map<string, C>(), { grain, panel, panels } = m.pattern, tri = [...m.front, ...m.back], nF = m.front.length / 3
    for (const p of l.pieces) { const threads = [[], []] as { from: Pt[]; to: Pt[] }[][], k = panels.findIndex((q) => q.key === p.key)
      panel.forEach((of, t) => { if (of === k) threads[t < nF ? 0 : 1].push({ from: [0, 1, 2].map((i): Pt => { const v = tri[t * 3 + i]; return [m.uvs[v * 2] * INK_W, (1 - m.uvs[v * 2 + 1]) * INK_H] }), to: [0, 1, 2].map((i): Pt => [(p.off[0] + grain[(t * 3 + i) * 2] - p.x) * PAINT, (p.off[1] - grain[(t * 3 + i) * 2 + 1] - p.y) * PAINT]) }) })
      const i = threads[0].length ? 0 : 1; if (threads[i].length) on.set(p.key, carried(sides[i], Math.max(1, Math.round(p.w * PAINT)), Math.max(1, Math.round(p.h * PAINT)), threads[i])) }
    const rings = g.placed.filter((p) => p.side === 'round'), way = rings.length ? roundOf(m) : undefined
    if (way) for (const p of l.pieces) { const k = panels.findIndex((q) => q.key === p.key), c = on.get(p.key) ?? sheet(undefined, Math.max(1, Math.round(p.w * PAINT)), Math.max(1, Math.round(p.h * PAINT)))
      for (const q of rings) { const print = this.printed(q.print); if (!print) continue; const threads: { from: Pt[]; to: Pt[] }[] = []
        panel.forEach((of, t) => { if (of !== k) return; const high = m.lies?.(q.at[1]) ?? q.at[1], long = way.girth(way.tube[t], high), many = manyRound(long, q.wide), s = way.at(t), h = way.high(t); if (!long) return
          threads.push({ from: [0, 1, 2].map((i): Pt => [(s[i] - q.at[0] / long) * many, 0.5 + (high - h[i]) / q.wide]), to: [0, 1, 2].map((i): Pt => [(p.off[0] + grain[(t * 3 + i) * 2] - p.x) * PAINT, (p.off[1] - grain[(t * 3 + i) * 2 + 1] - p.y) * PAINT]) }) })
        ringed(c, print, q.turn ?? 0, q.wide * PAINT, threads) }
      on.set(p.key, c) }
    flat.set(m, { prints, on }); return on
  }
  /** the one that was tapped, by its id, and as it is while it is dragged */
  putId = $state(''); private shifting = $state.raw<Placed>(); private grip?: { by: 'all' | 'size' | 'turn'; was: Placed; over: boolean }; private near = 0
  private printed = (id: string) => [...(this.book.prints ?? []), ...PRINTS].find((q) => q.id === id)
  /** Those to be seen on the pattern, on the side in front of you, the lowest first. */
  get placed(): { p: Placed; over: boolean; print?: Print; picked: boolean }[] { const g = this.place === 'pattern' ? this.now : undefined; return seenFrom(g?.placed, this.side).map(({ p, over }) => ({ p: this.shifting?.id === p.id ? this.shifting : p, over, print: this.printed(p.print), picked: p.id === this.putId })) }
  /** the one its slip is about, whichever side it lies on */
  get placedNow() { const p = this.place === 'pattern' ? this.now?.placed?.find((q) => q.id === this.putId) : undefined; return p && { p, name: this.printed(p.print)?.name ?? 'Print' } }
  /** Put a print on once, in the middle, ready to be moved. */
  putOn(print: string) { if (this.ask({ do: 'place_print', garment: this.garment, print, side: this.side })) this.choosePut(this.now!.placed!.at(-1)!.id) }
  choosePut(id: string) { const p = this.now?.placed?.find((q) => q.id === id); this.picked = undefined; this.seam = ''; this.putId = id; if (!p) return; this.tool = 'pin'; if (p.side !== 'round' && p.side !== this.side) this.look(p.side) }
  /** From its slip. Put on the other side, it stays where it is on the body. */
  movePut(more: { side?: Placed['side']; turn?: number; row?: number }) { const p = this.placedNow?.p; if (p && this.ask({ do: 'move_print', garment: this.garment, placed: p.id, ...more, ...(more.side && (more.side === 'back') !== (p.side === 'back') && { x: -p.at[0] }) })) this.choosePut(p.id) }
  takeOff() { if (this.ask({ do: 'take_off_print', garment: this.garment, placed: this.putId })) this.putId = '' }
  /** a place on the page as a place on a print's own side: seen through the garment, it is the other way round */
  private onSide(p: ArrayLike<number>, over: boolean): Pt { const [x, y] = fromInk([p[0], p[1]]); return [over ? -x : x, y] }
  /** what a touch takes hold of on the print that is chosen */
  private gripAt(p: Sample, reach: number) {
    const c = this.placed.find((x) => x.picked); if (!c) return; const at = this.onSide(p, c.over), r = (reach * PAGE.w) / INK_W, h = holdsOf(c.p, TURN_PIN), far = (q: Pt) => Math.hypot(q[0] - at[0], q[1] - at[1]), by = far(h.size) < r * 1.5 && far(h.size) <= far(h.turn) ? 'size' : far(h.turn) < r * 1.5 ? 'turn' : covers(c.p, at) ? 'all' : undefined
    return by && { by, was: c.p, over: c.over } as const
  }
  private gripped(l: readonly (readonly number[])[]): Placed { const { by, was, over } = this.grip!, a = this.onSide(l[0] as number[], over), z = this.onSide(l.at(-1) as number[], over), d: Pt = [z[0] - a[0], z[1] - a[1]], h = holdsOf(was, TURN_PIN), to = (q: Pt): Pt => [q[0] + d[0], q[1] + d[1]]; return by === 'all' ? shifted(was, d) : by === 'size' ? sized(was, to(h.size)) : turned(was, to(h.turn)) }
  /** the uppermost print under a tap, unless the tap is on the thread */
  private putAt(p: Sample) { const e = this.edge; if (!e || nearest([[...e, e[0]].map(toInk)], [p[0], p[1]]).d < this.near) return; return this.placed.findLast((x) => covers(x.p, this.onSide(p, x.over)))?.p.id }

  // --- paint on cloth
  /** a piece's paint as a picture the sheet can show */
  private painted(c?: C) { if (!c) return; let u = this.pictures.get(c); if (!u) this.pictures.set(c, (u = inks.whole(c).toDataURL())); return u }
  private pictures = new WeakMap<C, string>()
  /** What is painted on a piece. One that is parted down its middle, because a zip was chosen, has its half of what was painted on the whole; and whole again, it has both halves. */
  private paintOn(g: Garment, p: { key: string; w: number; h: number }): C | undefined {
    const all = g.paint; if (!all) return; const whole = wholeOf(p.key), own = all[p.key], W = Math.max(1, Math.round(p.w * PAINT)), H = Math.max(1, Math.round(p.h * PAINT))
    const made = (from: C, name: string, make: () => C) => { let l = this.halved.get(from); if (!l) this.halved.set(from, (l = new Map())); let c = l.get(name); if (!c) l.set(name, (c = make())); return c }
    if (whole) { const c = own ? undefined : all[whole]; return c ? made(c, `${p.key} ${W} ${H}`, () => { const s = sheet(undefined, W, H), from = inks.whole(c), w = Math.min(W, from.width); s.getContext('2d')!.drawImage(from, liesRight(p.key) ? from.width - w : 0, 0, w, from.height, 0, 0, W, H); return s }) : own }
    const two = (['r', 'l'] as const).map((s) => `${p.key}/${MIDDLE}.${s}`); if (!two.some((k) => all[k])) return own
    const half = two.filter((x) => all[x]); return made(all[half[0]], `${W} ${H} ${half.length > 1 ? this.numbered(all[half[1]]) : ''} ${own ? this.numbered(own) : ''}`, () => { const s = sheet(own, W, H), k = s.getContext('2d')!; for (const x of half) { const c = inks.whole(all[x]), right = liesRight(x), w = Math.min(W, c.width); k.clearRect(right ? W - w : 0, 0, w, H); k.drawImage(c, right ? W - w : 0, 0, w, H) } return s })
  }
  private halved = new WeakMap<C, Map<string, C>>(); private numbers = new WeakMap<C, number>(); private count = 0
  private numbered(c: C) { let n = this.numbers.get(c); if (n === undefined) this.numbers.set(c, (n = ++this.count)); return n }
  /** the stroke being painted on the sheet of pieces: its samples in dots of paint, and whether a pen with pressure draws it */
  private daubing = $state<Sample[]>([]); private nib = false; private steady = 6
  /** that stroke as a shape on the sheet, in metres. An eraser's has no colour. */
  get daub() { if (this.daubing.length < 2) return; const b = this.brush(); return { line: strokeShape(this.daubing, b, this.nib, false).map(([x, y]): Pt => [x / PAINT, y / PAINT]), colour: b.kind === 'eraser' ? undefined : b.color } }
  /** Pen down on the sheet of pieces, at a place in metres on that sheet. */
  paintDown(at: Pt, pressure: number, stylus: boolean, reach = 0.02) { if (this.place !== 'pieces') return; if (this.tool === 'pin') { this.shut = !!this.offer; this.putAway(); clearTimeout(this.wait); this.wait = window.setTimeout(() => this.hold(at, reach), HOLD); return this.cutEdges.down(at, reach) } this.nib = stylus; this.steady = Math.min(6, (reach / 2) * PAINT); this.daubing = [[at[0] * PAINT, at[1] * PAINT, pressure]] }
  paintMove(at: Pt, pressure: number) { if (this.tool === 'pin') { this.cutEdges.move(at); if (this.cutEdges.going) { clearTimeout(this.wait); this.asked = undefined; this.shut = false } return } if (this.daubing.length) this.daubing = [...this.daubing, [at[0] * PAINT, at[1] * PAINT, pressure]] }
  /** Pen up. A tap chooses the piece under it. A stroke is paint on every piece it crosses, and stops at each piece's edge; the eraser takes paint off the same way. */
  paintUp(off = false) {
    if (this.tool === 'pin') { clearTimeout(this.wait); return this.cutEdges.up(off || !!this.asked || this.shut) }
    const s = this.daubing, l = this.pieces, g = this.now; this.daubing = []; if (!s.length || !l || !g) return
    if (Math.max(...s.map((p) => Math.hypot(p[0] - s[0][0], p[1] - s[0][1]))) < this.steady) { const at: Pt = [s[0][0] / PAINT, s[0][1] / PAINT]; return this.tapPiece(at) }
    const b = this.brush(), rub = b.kind === 'eraser', st = new Stroke(sheet(undefined, Math.ceil(l.w * PAINT), Math.ceil(l.h * PAINT)), rub ? { ...b, kind: 'pen', color: '#000' } : b, this.nib, false).run(s)
    const xs = s.map((p) => p[0]), ys = s.map((p) => p[1]), box = [Math.min(...xs) - b.size, Math.min(...ys) - b.size, Math.max(...xs) + b.size, Math.max(...ys) + b.size], paint: Record<string, C> = {}
    for (const p of l.pieces) {
      const X = p.x * PAINT, Y = p.y * PAINT, W = Math.max(1, Math.round(p.w * PAINT)), H = Math.max(1, Math.round(p.h * PAINT)), had = this.paintOn(g, p); if (X > box[2] || Y > box[3] || X + W < box[0] || Y + H < box[1] || (rub && !had)) continue
      const c = sheet(had, W, H), k = c.getContext('2d')!, edge = new Path2D(); for (const o of p.lines) edge.addPath(path(o.map(([x, y]): Pt => [((x - p.x) * W) / p.w, ((y - p.y) * H) / p.h])))
      k.clip(edge); k.globalCompositeOperation = rub ? 'destination-out' : 'source-over'; k.drawImage(st.result, X, Y, p.w * PAINT, p.h * PAINT, 0, 0, W, H); paint[p.key] = c
    }
    if (!rub) this.drewWith()
    if (!Object.keys(paint).length) return rub ? undefined : this.say('Paint goes on a piece of cloth. That stroke missed them all.')
    this.change(B.paintPieces(this.book, g.id, paint)); void this.sew(false)
  }
  tapPiece(at: Pt) { const hit = this.pieces?.pieces.find((p) => p.lines.some((o) => within(o, at[0], at[1]))); if (hit) this.choose(hit.key); else this.piece = '' }

  /** the edges of the pieces, with Pins in hand. Both sides of the body move at once so long as the two sides of the pattern are alike. */
  readonly cutEdges = new CutEdges(() => { const g = this.now, laid = this.tool === 'pin' ? this.pieces : undefined; return g?.cut && laid && { laid, edges: this.room.world.edges(g).edges, moves: g.cut.moves ?? [], pair: g.cut.edge.left === g.cut.edge.right } },
    (e, pins) => this.ask({ do: 'move_edge', garment: this.garment, piece: e.piece, edge: e.edge, ...(pins && { pins: JSON.stringify(pins.map((p) => [p.at, ...p.by])) }), both_sides: this.now!.cut!.edge.left === this.now!.cut!.edge.right }),
    (text) => this.say(text), (at) => this.tapPiece(at))

  /** What the chosen piece is sewn to: each seam with its number, and where its edges lie on the sheet. Not while one edge is being worked on. */
  readonly joins = $derived.by(() => {
    const g = this.trying, laid = this.piece && !this.cutEdges.on ? this.pieces : undefined; if (!g?.cut || !laid) return []
    let all: EdgeOf[]; try { all = this.room.sized(g.cut).pattern?.edges?.(true) ?? [] } catch { return [] }
    const called = (key: string) => laid.pieces.find((p) => p.key === key || p.key.startsWith(`${key}/`))?.name.replace(/, part \d+$/, '') ?? 'Piece'
    return matches(all, this.piece).map((m) => ({ n: m.n, name: m.name, to: meetsWhat(m, called), edges: [...m.own, ...m.to].map((e) => this.cutEdges.lies({ laid }, e)) }))
  })
  private rings = new WeakMap<readonly Placed[], Placed[]>()
  /** those that go round, by themselves: the same list for as long as the prints are the same, so that they are drawn once */
  private ringsOf(all: readonly Placed[], rings: Placed[]) { let l = this.rings.get(all); if (!l) this.rings.set(all, (l = rings)); return l }
  /** A garment's paint as the figure's cloth takes it: one picture of the flat pieces, and where each panel of the sewn pattern lies in it. */
  private paintFor(g: Garment, mesh: GarmentMesh) {
    const rings = g.placed?.filter((p) => p.side === 'round') ?? [], on = rings.length ? this.onPieces({ ...g, placed: this.ringsOf(g.placed!, rings) }, true) : undefined, l = g.cut && mesh.pattern && (on || (g.paint && Object.keys(g.paint).length)) ? this.room.laid(g.cut, true) : undefined; if (!l) return
    const picture = sheet(undefined, Math.ceil(l.w * PAINT), Math.ceil(l.h * PAINT)), k = picture.getContext('2d')!; for (const p of l.pieces) for (const c of [on?.get(p.key), this.paintOn(g, p)]) if (c) k.drawImage(inks.whole(c), p.x * PAINT, p.y * PAINT, p.w * PAINT, p.h * PAINT)
    return { picture, boxes: this.boxesIn(l, mesh, picture) }
  }
  private boxesIn(l: { pieces: { key: string; x: number; y: number; w: number; h: number }[] }, mesh: GarmentMesh, c: C) { return mesh.pattern!.panels.map((q) => { const p = l.pieces.find((x) => x.key === q.key); return p && { x: (p.x * PAINT) / c.width, y: (p.y * PAINT) / c.height, w: (p.w * PAINT) / c.width, h: (p.h * PAINT) / c.height } }) }
  /** A garment as one picture of its flat pieces, with everything on them: cloth along the grain, prints put on once, paint. For programs that know nothing of our layers. */
  private flatPicture(id: string) {
    const g = this.garments.find((x) => x.id === id), l = g && this.cutUp(g, true), mesh = g?.cut && this.mesh(g, 0); if (!g || !l || !mesh || !mesh.pattern) return
    const picture = sheet(undefined, Math.ceil(l.w * PAINT), Math.ceil(l.h * PAINT)), k = picture.getContext('2d')!, on = this.onPieces(g, true), u = (REPEAT * PAINT) / TILE, over = 3 // a little more cloth than the piece, so that no gap shows at a seam
    for (const p of l.pieces) { const x = p.x * PAINT, y = p.y * PAINT, w = p.w * PAINT, h = p.h * PAINT, cloth = k.createPattern(tile(p.made, this.book.prints), 'repeat')!; cloth.setTransform(new DOMMatrix([u, 0, 0, u, p.off[0] * PAINT, p.off[1] * PAINT])); k.fillStyle = '#fff'; k.fillRect(x - over, y - over, w + 2 * over, h + 2 * over); k.fillStyle = cloth; k.fillRect(x - over, y - over, w + 2 * over, h + 2 * over)
      for (const c of [on?.get(p.key), this.paintOn(g, p)]) if (c) k.drawImage(inks.whole(c), x, y, w, h) }
    return { picture, boxes: this.boxesIn(l, mesh, picture) }
  }
  /** Back to the pattern before this one. The sheets stay as they are. */
  before() { if (this.ask({ do: 'pattern_before', garment: this.garment })) this.arrive('pattern') }
  /** Say what kind of thing the garment in front of you is. */
  callIt(kind: Kind) { if (this.ask({ do: 'call_it', garment: this.garment, kind })) this.fitted() }
  /** Give the garment, or the outfit on the table, a name of your own. */
  name(of: 'garment' | 'outfit', name: string) { const n = name.trim(); if (!n) return; if (of === 'garment') this.ask({ do: 'rename', garment: this.garment, name: n }); else this.ask({ do: 'name_outfit', outfit: this.onTable.id, name: n }) }
  /** The part of the paper a pattern needs, and at its foot some more, so that the corner that turns it over lies on no pin. */
  private around(e: Edge, pad = 0.1): View { const g = this.now, l = [...frontOf(e), ...backOf(e), ...((g?.cut?.edge === e && g.cut.sleeve && g.placed?.length && this.room.world.reach!(g)) || [])].map(toInk), xs = l.map((p) => p[0]), ys = l.map((p) => p[1]), k = pad * (toInk([1, 0])[0] - toInk([0, 0])[0]), x = Math.min(...xs) - k, y = Math.min(...ys) - k; return { x, y, w: Math.max(...xs) + k - x, h: (Math.max(...ys) + k - y) * (pad ? 1.12 : 1) } }

  // --- notes: words laid on what is in front of you
  /** the note that is open, and whether the fold that holds them is */
  noted = $state(''); noting = $state(false)
  /** what a note is on, by name */
  private called({ about: a }: Note) { return (a.what === 'outfit' ? this.outfits.find((o) => o.id === a.id)?.name : a.what === 'sketch' ? `${this.named(a.id)}, sketch` : this.garments.find((g) => g.id === a.id)?.name) ?? 'something in the basket' }
  /** the pins of the garment in front of you that have a note on them, on the side shown */
  private get pinned_() { return new Set(notesOn(this.book, 'garment', this.garment).flatMap((n) => (n.about.pin?.side === this.side ? [`${n.about.pin.half} ${n.about.pin.id}`] : []))) }
  /** the pieces that have a note on them, by the key they share with their twin */
  get piecesNoted() { return new Set(notesOn(this.book, 'garment', this.garment).flatMap((n) => n.about.piece ?? [])) }
  /** Who changed what of the thing in front of you, the last first. Nothing where only you have. */
  get hands() {
    const p = this.place, l = handsOn(this.book, p === 'sketch' ? this.sheet : p === 'figure' ? this.onTable.id : this.garment); if (p === 'book' || p === 'pick' || !l.some((h) => h.by)) return []
    return l.slice(0, 6).map((h) => `${h.by ? 'The assistant' : 'You'} changed ${TOPICS[h.topic]}, ${new Date(h.when).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}.`)
  }
  /** The notes on what is in front of you, and what a new one could be laid on: the most exact first. */
  get notes() {
    const p = this.place, g = this.now, o = this.onTable, on = (what: Note['about']['what'], id: string, where?: string) => notesOn(this.book, what, id).map((n) => ({ n, where })), clothes = p === 'trace' || p === 'pattern' || p === 'pieces', pin = this.pin
    const list = p === 'sketch' ? [...on('outfit', o.id), ...on('sketch', this.sheet, 'This sketch')] : p === 'figure' ? [...(g ? on('garment', g.id, g.name) : []), ...on('outfit', o.id)] : clothes && g ? on('garment', g.id) : []
    const abouts = p === 'sketch' ? [{ id: 'outfit', name: 'The outfit' }, { id: 'sketch', name: 'This sketch' }] : p === 'figure' ? [...(g ? [{ id: 'garment', name: g.name }] : []), { id: 'outfit', name: o.name }] : clothes && g ? [...(pin ? [{ id: 'pin', name: 'This pin' }] : []), ...(p === 'pieces' && this.piece ? [{ id: 'piece', name: 'This piece' }] : []), { id: 'garment', name: g.name }] : []
    let names: { key: string; name: string }[] | undefined; const piece = (key: string) => { names ??= g?.cut ? this.room.world.pieces(g) : []; return names.find((x) => twins(x.key) === key)?.name ?? 'A piece it no longer has' }
    const said = (n: Note) => ({ id: n.id, text: n.text, yours: !n.by, by: `${n.by ? 'Assistant' : 'You'}, ${new Date(n.when).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}` })
    return { abouts, items: list.map(({ n, where }) => { const { piece: k, pin: q } = n.about; return { ...said(n), kind: n.kind ?? ('plain' as const), where: k ? piece(k) : q ? (q.side === 'back' ? 'A pin at the back' : 'A pin') : where, on: k ? k === this.piece : !!q && !!pin && pin.id === q.id && pin.half === q.half && q.side === this.side, answers: answersTo(this.book, n.id).map(said) } }) }
  }
  /** the note on the pin that was tapped, if there is one */
  get pinNote() { const p = this.pin; return p?.noted ? notesOn(this.book, 'garment', this.garment).findLast((n) => n.about.pin?.id === p.id && n.about.pin.half === p.half && n.about.pin.side === this.side)?.id : undefined }
  /** Lay a note on one of the things `notes` offers. */
  writeNote(text: string, on: string) {
    const p = this.pin, part = on === 'pin' && p ? { pin: p.id, half: p.half, side: this.side } : on === 'piece' ? { piece: this.piece } : {}
    if (this.ask({ do: 'write_note', on: on === 'outfit' || on === 'sketch' ? on : 'garment', id: on === 'outfit' ? this.onTable.id : on === 'sketch' ? this.sheet : this.garment, text, ...part })) this.noted = this.book.notes!.at(-1)!.id
  }
  answerNote(note: string, text: string) { this.ask({ do: 'answer_note', note, text }) }
  changeNote(note: string, text: string) { this.ask({ do: 'change_note', note, text }) }
  callNote(note: string, kind: NoteKind | 'plain') { this.ask({ do: 'call_note', note, kind }) }
  takeNote(note: string) { if (this.ask({ do: 'take_out_note', note })) this.say('The note is gone. Undo brings it back.') }
  /** Go to what a note is on, with its pin or its piece chosen, and the note open. */
  toNote(id: string) {
    const n = this.book.notes?.find((x) => x.id === id); this.says = this.pointed = ''; if (!n) return this.say('That note is gone.'); const { what, id: of, piece, pin } = n.about, g = what === 'garment' ? this.garments.find((x) => x.id === of) : undefined
    if (what === 'garment' ? !g : what === 'sketch' ? !B.outfitOf(this.book, of) : !this.outfits.some((o) => o.id === of)) return this.say('What that note is on lies in the basket.')
    const here = (...p: Place[]) => this.garment === of && p.includes(this.place)
    if (what === 'outfit') { if (this.onTable.id !== of || (this.place !== 'figure' && this.place !== 'sketch')) this.toOutfit(of) } else if (what === 'sketch') { if (this.place !== 'sketch' || this.sheet !== of) this.turn(of) }
    else if (piece && g!.cut) { if (!here('pieces')) this.toPattern(of, 'pieces'); if (this.pieces?.pieces.some((p) => twins(p.key) === piece)) this.piece = piece; else this.say('Its pattern has no such piece now.') }
    else if (pin) {
      if (!here('trace', 'pattern')) { if (g!.cut) this.toPattern(of); else this.open(of) } if (this.side !== pin.side) this.look(pin.side); this.tool = 'pin'
      if (this.pins.some((p) => p.id === pin.id && p.half === pin.half)) this.picked = `${pin.half} ${pin.id}`; else { this.picked = undefined; this.say('That pin has been taken out since.') }
    } else if (!here('trace', 'pattern', 'pieces') && !(this.place === 'figure' && this.garment === of)) { if (g!.cut) this.toPattern(of); else this.open(of) }
    this.noted = id; this.noting = true
  }

  // --- the figure
  /** what the figure has on, from the skin out. While you are at a pattern, it wears that too. */
  get worn() { const o = this.onTable.id, g = this.now; return B.worn((this.place === 'pattern' || this.place === 'pieces') && g?.cut ? B.wear(this.book, o, g.id, true) : this.book, o) }
  /** the wardrobe: every garment that has a pattern, whichever outfit it was first drawn for. This outfit's own come first. */
  get wardrobe() { const on = this.onTable, own = (g: Garment) => on.sheets.includes(g.sheet); return this.garments.filter((g) => g.cut).sort((a, b) => +own(b) - +own(a)).map((g) => ({ garment: g, on: on.wears.includes(g.id) })) }
  private mesh(g: Garment, layer: number) { return this.room.made(g.cut!, layer) }
  /** the piece chosen on the pieces sheet, by the name it shares with its twin */
  piece = $state('')
  /** what the chosen piece is made of, and whether any of that is its own */
  get chosen() { const g = this.now; return this.piece && g ? { made: madeOf(g.made, g.pieces, this.piece), own: namesOfPiece(this.piece).some((k) => g.pieces?.[k]) } : undefined }
  /** Tap a piece to choose it and its twin; tap it again to let go. */
  choose(key: string) { this.cutEdges.letGo(); const k = twins(key); this.piece = this.piece === k ? '' : k }
  /** Give the chosen piece something of its own, or with nothing given make it as its garment again. */
  dressPiece(m?: PieceMade) { this.ask(m ? { do: 'dress_piece', garment: this.garment, piece: this.piece, ...m } : { do: 'piece_as_garment', garment: this.garment, piece: this.piece }) }
  dress(m: PieceMade) { this.ask({ do: 'dress', garment: this.garment, ...m }) }
  /** the prints this notebook has of its own, and whether anything is printed with each */
  get prints() { return (this.book.prints ?? []).map((p) => ({ ...p, used: B.printedWith(this.book, p.id).length > 0 })) }
  /** A print of your own that starts as one there is. What gave it away is printed with it from now on. */
  ownPrint(p: Print, put: (m: PieceMade) => void) { if (this.ask({ do: 'new_print', name: `${p.name} ${(this.book.prints?.length ?? 0) + 1}`, times: p.times, marks: JSON.stringify(p.marks) })) put({ print: this.book.prints!.at(-1)!.id }) }
  changePrint(print: string, more: { name?: string; times?: number }) { if (more.name === undefined || more.name.trim()) this.ask({ do: 'change_print', print, ...more }) }
  takePrint(print: string) { if (this.ask({ do: 'take_out_print', print })) this.say('The print is gone. Undo brings it back.') }
  wear(g: Garment, on: boolean) { if (this.ask({ do: 'wear', garment: g.id, on, outfit: this.onTable.id }) && !on && this.garment === g.id && this.place === 'figure') this.garment = '' }
  /** The order of what is worn, counted from the outermost. */
  relayer(from: number, to: number) { const g = this.worn.toReversed()[from]; if (g) this.ask({ do: 'layer', garment: g.id, to, outfit: this.onTable.id }) }
  /** Watch the pieces go onto the figure and be sewn. */
  /** What the pattern is printed on: Letter where that is what printers hold, and A4 everywhere else. */
  paper = $state(/-(US|CA|MX|PH|CO|CL|VE)$/i.test(navigator.language) ? 'letter' : 'a4')
  /** The pattern as a file to print: its pieces at life size over pages, and how it is sewn. */
  async printOut() {
    const g = this.now; if (!g?.cut) return
    try {
      if (g.cut.measures) await this.draftsman(); const pattern = this.room.sized(g.cut).pattern; if (!pattern?.edges) return this.say('There are no pieces to print.')
      const own = this.room.cutter.sizes, paper = PAPERS.find((p) => p.id === this.paper)!, pages = booklet(finished(pattern), seams(pattern.edges(true)), { name: g.name, kind: g.kind, made: g.makings, sizes: this.room.unsized(g.cut) ? own : sizesOf(g.cut.measures, own) }, paper)
      await this.give(`${g.name}.pdf`, new Blob([pdf(pages, paper, g.name)], { type: 'application/pdf' }), `Saved: ${pages.length} pages. Begin with the first, it says how.`)
    } catch (e) { this.say(e instanceof Error ? e.message : 'The pattern was not saved.') }
  }
  watch(still: boolean) { this.piece = ''; this.cutEdges.letGo(); this.stage.gather(this.garment, still) }
  /** A tap on the figure: the garment under it. Beside its pieces, the piece under it. */
  tap(x: number, y: number) { const hit = this.stage.pick(x, y); if (this.place === 'pieces' && (!hit || (hit.piece === this.garment && hit.panel))) { if (hit) this.choose(hit.panel!); else this.piece = ''; return } if (hit) this.toPattern(hit.piece) }
  setAir(v: number) { this.air = v; this.sim?.setAir(v) }
  /** a cloth for each panel, where a piece has one of its own: it falls as that cloth, and does not only look like it */
  private falls(g: Garment, mesh: GarmentMesh) { const own = mesh.pattern?.panels.map((p) => clothOf(madeOf(g.made, g.pieces, p.key)).fabric); return own?.some((f) => f !== clothOf(g.made).fabric) ? own : undefined }
  /** what is worn, for whoever cuts it finer */
  private dressed() { return this.worn.map((g, i) => { const coarse = this.mesh(g, i); return { id: g.id, coarse, cut: (thread: number) => this.room.cutter.cut({ ...orderOf(g.cut!, i), thread }), fabrics: coarse.pattern?.panels.map((p) => clothOf(madeOf(g.made, g.pieces, p.key)).fabric) ?? [], hangs: HUNG.includes(g.cut!.kind) } }) }
  /** Hang a garment by itself in a solver of its own, whatever the figure is doing, and measure it. */
  private tryOn(g: Garment) { const sim = joltSimNow(this.fig, this.standing); if (!sim) throw new Error('The figure is not ready yet. Try again in a moment.'); try { const m = this.mesh(g, 0); return hang(sim, m, clothOf(g.made).fabric, this.falls(g, m), this.standing, this.fig) } finally { sim.dispose() } }
  private async sew(again = true) {
    const worn = this.worn, stuff = (m: Made) => { const { shine, sheer } = clothOf(m); return { tile: tile(m, this.book.prints), shine, sheer } }, same = (m: Made) => [m.cloth, m.colour, m.print].join()
    const skin = (g: Garment, mesh: GarmentMesh) => { // the garment's cloth, and one more for each cloth its pieces have of their own
      const [c, behind] = (['front', 'back'] as const).map((side) => look({ placed: { list: g.placed, side } }, g.made, 'glass', this.book.prints)), own = new Map<string, { made: Made; panels: number[] }>()
      mesh.pattern?.panels.forEach((p, i) => { const m = madeOf(g.made, g.pieces, p.key), k = same(m); if (k === same(g.made)) return; if (!own.has(k)) own.set(k, { made: m, panels: [] }); own.get(k)!.panels.push(i) })
      this.stuffs.set(g.id, [g.made, ...[...own.values()].map((o) => o.made)]); return { front: c, back: behind, ...stuff(g.made), own: [...own.values()].map((o) => ({ panels: o.panels, ...stuff(o.made) })), paint: this.paintFor(g, mesh) }
    }
    if (!again && this.sim) { worn.forEach((g, i) => { const m = this.finer.mesh(g.id) ?? this.mesh(g, i); this.stage.wear(g.id, m, skin(g, m), i) }); return }
    this.finer.drop()
    const mine = ++this.sewing; this.walker.reset(); this.walker.update(0); const sim = await createJoltSim(this.fig, this.walker.matrices()); if (mine !== this.sewing) return sim.dispose() // a later change is already being sewn
    sim.setAir(this.air); this.sim?.dispose(); this.sim = sim; this.stage.clear(); this.cloths.clear()
    worn.forEach((g, i) => { const m = this.mesh(g, i); this.stage.wear(g.id, m, skin(g, m), i); this.cloths.set(g.id, sim.addGarment(m, clothOf(g.made).fabric, this.falls(g, m))) })
    for (let k = 0; k < 20; k++) sim.step(1 / 60, this.walker.matrices())
  }
  layout(w: number, h: number, page: { x: number; y: number; h: number }) { this.stage.layout(w, h, page); if (!this.stage.handled) this.stage.home(0.35) }
  private frame = (t: number) => {
    requestAnimationFrame(this.frame); this.owed = Math.min(this.owed + (t - this.then) / 1000, 1 / 30); this.then = t; if (!this.mat || !this.sim) return
    while (this.owed >= 1 / 60) { this.owed -= 1 / 60; this.tick() } this.stage.follow(this.walker.root.position); this.stage.show(true, true); if (this.place === 'pieces' && this.piece) this.stage.showPiece(this.garment, this.piece, (k) => twins(k) === this.piece); else this.stage.showPiece()
    const carry = this.walker.carry; for (const [g, c] of this.cloths) this.stage.move(g, this.finer.positions(g, this.sim.positions(c), this.walker), carry); this.stage.render(); if (this.canvas.dataset.cloth !== this.finer.state) this.canvas.dataset.cloth = this.finer.state
  }
  private tick() { const w = this.walker; if (this.walking) w.play('runway'); w.home = !this.walking; w.blend = Math.max(0, Math.min(1, w.blend + (this.walking || this.finer.shown || Math.abs(w.astray) > 0.2 ? 1 : -1) / 60)); w.stride = Math.min(1, ...this.worn.map((g, i) => this.mesh(g, i).stride)); w.air = this.air; if (this.walking) this.finer.ask(() => this.dressed(), 'runway', w.stride, this.air); this.finer.tick(1 / 60, this.walking, w); w.update(1 / 60); this.sim!.step(1 / 60, w.matrices()) }

  // --- what the page shows
  paint(under: C, over: C) {
    const u = under.getContext('2d')!, o = over.getContext('2d')!; for (const g of [u, o]) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, INK_W, INK_H) }
    if (this.place === 'pick') { u.globalAlpha = 0.6; u.drawImage(inks.whole(this.page.ink), 0, 0); u.globalAlpha = 1; return }
    if (this.place === 'sketch') { o.drawImage(this.stroke?.result ?? inks.whole(this.page.ink), 0, 0); return }
    const g = this.now, t = this.tr; if (this.place !== 'trace' || !g || !t) return; const last = g.tries.find((x) => x.n === t.n - 1)
    if (this.side === 'back') u.setTransform(-1, 0, 0, 1, INK_W, 0) // from behind, the same sketch the other way round
    u.globalAlpha = this.through / 100; u.drawImage(this.sketch(g), 0, 0); if (last) { u.globalAlpha = 0.3; u.drawImage(inks.whole(last.ink.front), 0, 0) }
    u.globalAlpha = 0.5; const shape = path(this.edge!.map(toInk)); u.save(); u.setTransform(1, 0, 0, 1, 0, 0); u.fillStyle = g.made.colour; u.fill(shape); u.restore() // the garment as it is now, wherever its edge has gone
    if (this.side === 'back') { u.globalAlpha = Math.max(0.25, this.through / 100); u.drawImage(inks.whole(t.ink.front), 0, 0); u.globalAlpha = 0.55; u.strokeStyle = '#535c80'; u.lineWidth = 4; u.stroke(path(frontOf(this.shape!).map(toInk))) }
    u.globalAlpha = 1; o.drawImage(this.stroke?.result ?? inks.whole(t.ink[this.side]), 0, 0)
  }
  /** a drawing as small as the piles show it, made once: the drawing itself can stay folded up */
  private little(c: C) { let s = this.littles.get(c); if (!s) this.littles.set(c, (s = sheet(c, 200, 300))); return s }
  private littles = new WeakMap<C, C>()
  /** A small picture of a sheet for the piles: paper with its ink, a try with its edge, a pattern piece, or the figure as it is dressed. */
  thumb(of: { /** the figure is what it is about */ bold?: boolean; ink?: C; edge?: Pt[]; dye?: string; paper?: string; worn?: Garment[]; pose?: Pose; laid?: Layout & { pieces: { made?: Made }[] } }) {
    const c = sheet(undefined, 200, 300), g = c.getContext('2d')!; g.fillStyle = of.paper ?? '#fff'; g.fillRect(0, 0, 200, 300)
    if (of.laid?.w) { const l = of.laid, k = Math.min(184 / l.w, 284 / l.h); g.translate(100 - (l.w * k) / 2, 150 - (l.h * k) / 2); g.scale(k, k); g.strokeStyle = '#1c2547'; g.lineWidth = 3 / k; for (const p of l.pieces) for (const line of p.lines) { g.fillStyle = p.made?.colour ?? of.dye!; g.fill(path(line)); g.stroke(path(line)) } return c.toDataURL() }
    g.save(); g.save(); g.scale(200 / INK_W, 300 / INK_H)
    for (const w of of.worn ?? []) { g.fillStyle = w.made.colour; g.fill(path(frontOf(w.cut!.edge).map(toInk))) }
    if (of.edge && of.dye) { g.fillStyle = of.dye; g.fill(path(of.edge.map(toInk))) } g.restore(); if (of.ink) g.drawImage(this.little(of.ink), 0, 0); g.scale(200 / INK_W, 300 / INK_H)
    if (!of.paper) { g.strokeStyle = of.bold ? '#3f5cc0' : '#8ba2e2'; g.lineWidth = of.bold ? 11 : 5; g.stroke(path(this.stance(of.pose).outline.map(toInk))); g.lineWidth = 3; for (const l of this.lines(of.pose)) g.stroke(path(l.map(toInk), false)) } if (of.edge) { g.strokeStyle = '#1c2547'; g.lineWidth = 9; g.stroke(path(of.edge.map(toInk))) } return c.toDataURL()
  }

  // --- out
  /** an app on a Home Screen, and not a page in a browser */ readonly app = installed(); /** every part of it is on this device: it opens without the internet */ offline = $state(false)
  /** A file that is made and waits for one more tap, because the device lets go of the first one while a large file is being made. */
  ready = $state.raw<{ name: string; save: () => void }>()
  private async give(name: string, data: Blob, said = 'Saved.') {
    this.ready = undefined; const r = await saveFile(name, data)
    if (r === 'ask') this.ready = { name, save: () => void this.give(name, data, said).catch((e) => this.say(e instanceof Error ? e.message : 'The file was not saved.')) }
    else this.say(r === 'left' ? 'The file was not saved.' : said)
  }
  /** What is in front of you, as a picture. */
  async picture(): Promise<Blob> {
    let c = this.canvas; if (this.mat) this.stage.render(); else { c = sheet(); const g = c.getContext('2d')!, t = this.tr; g.fillStyle = '#fff'; g.fillRect(0, 0, INK_W, INK_H); g.drawImage(inks.whole(t ? t.ink[this.side] : this.page.ink), 0, 0); if (t) { g.strokeStyle = '#1c2547'; g.lineWidth = 4; g.stroke(path(this.edge!.map(toInk))) } }
    return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('The picture could not be made.'))), 'image/png'))
  }
  /** What is in front of you, small, as a picture an assistant can be sent. */
  seen(): string { let c = this.canvas; if (this.mat) this.stage.render(); else c = sheet(this.tr ? this.tr.ink[this.side] : this.page.ink, INK_W, INK_H); const k = Math.min(1, 640 / c.width), s = sheet(undefined, Math.round(c.width * k), Math.round(c.height * k)), g = s.getContext('2d')!; g.fillStyle = this.mat ? '#2b4a8b' : '#fff'; g.fillRect(0, 0, s.width, s.height); g.drawImage(c, 0, 0, s.width, s.height); return s.toDataURL('image/jpeg', 0.8) }
  /** Save what is in front of you as a file: a picture, or the figure and what it wears in 3D. */
  async out(kind: 'png' | 'glb') {
    this.busy = kind === 'png' ? 'Making the picture' : 'Making the 3D model'
    try { await this.give(`${this.onTable.name}.${kind}`, await (kind === 'png' ? this.picture() : this.model())) } catch (e) { this.say(e instanceof Error ? e.message : 'The file was not saved.') }
    this.busy = ''
  }
  /** Everything is on the disk when this is done, and not only soon. */
  private async saveNow() { clearTimeout(this.timer); this.unsaved = false; if (this.store) await (this.writing = this.writing.then(() => this.write())) }
  /** Open a notebook that comes as a file, beside this one. */
  async bring(file?: Blob) { if (!file || !this.books) return; this.busy = 'Reading the notebook'; try { await this.books.bring(file) } catch (e) { this.say(e instanceof Error ? e.message : 'This file could not be read.') } this.busy = '' }
  /** What is drawn on each cut piece of every garment and does not repeat, for whoever gets the notebook. A picture is called by what is in it, so the same one is the same file the next time. */
  private async drawnOn() {
    const list: NonNullable<Handed['pictures']> = [], png = new Map<string, Blob>()
    for (const g of this.garments) { if (!g.cut || !(g.placed?.length || g.paint)) continue; const l = this.room.laid(g.cut), on = this.onPieces(g)
      for (const p of l?.pieces ?? []) { const a = on?.get(p.key), b = this.paintOn(g, p); if (!a && !b) continue; const c = sheet(undefined, Math.max(1, Math.round(p.w * PAINT)), Math.max(1, Math.round(p.h * PAINT))), k = c.getContext('2d')!; for (const x of [a, b]) if (x) k.drawImage(inks.whole(x), 0, 0, c.width, c.height)
        if (!k.getImageData(0, 0, c.width, c.height).data.some((v, i) => i % 4 === 3 && v)) continue
        const blob = await inkBlob(c), ink = `piece-${calledBy(new Uint8Array(await blob.arrayBuffer()))}`
        png.set(ink, blob); list.push({ garment: g.id, piece: p.key, name: p.name, ink, at: [p.x - p.off[0], p.off[1] - p.y], wide: p.w, tall: p.h }) } }
    return { list, png }
  }
  /** The whole notebook as one file, which any SRS tool can open. */
  async takeAlong() {
    if (!this.store) return; this.busy = 'Packing the notebook'
    try { if (this.garments.some((g) => g.cut?.measures)) await this.draftsman(); await this.saveNow(); const s = await this.store.level(); const { list, png } = await this.drawnOn(), along = handed(this.book, (id) => { const c = this.garments.find((g) => g.id === id)?.cut; try { return c && this.room.sized(c).pattern } catch { return undefined /* no pattern fits: it goes along without pieces */ } })
      await this.give(`${s.title}.srs`, new Blob([(await s.archive({ ...along, pictures: list }, png)) as Uint8Array<ArrayBuffer>], { type: 'application/zip' })) } catch (e) { this.say(`The notebook was not saved as a file. It is still here. (${e instanceof Error ? e.message : e})`) }
    this.busy = ''
  }
  /** the records the notebook is written down as. None where nothing can be kept. */
  readonly records = new Records(async () => { await this.saveNow(); return this.store!.level() })
  /** the record behind the sheet in front of you */
  get record(): [type: string, key: string] { const p = this.place, g = this.garment; return p === 'book' ? ['notebook', 'notebook'] : p === 'figure' ? ['outfit', this.onTable.id] : p === 'trace' ? ['tracing', this.attempt] : p === 'pattern' || p === 'pieces' ? ['pattern', `${g}/now`] : ['sketch', this.sheet] }
  /** The sheet a record stands for, if it is on one, and the way there. */
  sheetOf(type: string, key = ''): (() => void) | undefined {
    const g = this.garments.find((x) => x.id === key || (type === 'pattern' && `${x.id}/now` === key) || (type === 'tracing' && x.tries.some((t) => t.id === key)))
    const go = type === 'notebook' ? () => this.go('book') : type === 'outfit' && this.book.outfits.some((o) => o.id === key) ? () => this.toOutfit(key) : type === 'sketch' && B.outfitOf(this.book, key) ? () => this.turn(key) : type === 'note' && this.book.notes?.some((n) => n.id === key) ? () => this.toNote(this.book.notes!.find((n) => n.id === key)!.to ?? key) : !g ? undefined : type === 'tracing' ? () => this.open(g.id, key) : (type === 'pattern' || type === 'garment') && g.cut ? () => this.toPattern(g.id) : type === 'garment' ? () => this.open(g.id) : undefined
    return this.record[0] === type && this.record[1] === key ? undefined : go
  }
  /** The figure and what it wears, for any 3D program. */
  async model(): Promise<Blob> {
    if (!this.wearing.length) throw new Error('Nothing is cut yet. Cut a pattern first.'); if (!this.mat) await this.sew()
    const { toGlb } = await import('../adapters/export-glb.ts'); return toGlb(this.stage.outfit((g, _, k) => look({}, this.stuffs.get(g)![k], 'cloth', this.book.prints), (g) => this.flatPicture(g)))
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
