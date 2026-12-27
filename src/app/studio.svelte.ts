import type { Body } from '../adapters/figure-gltf.ts'
import { snapshot } from '../adapters/figure-gltf.ts'
import { createJoltSim } from '../adapters/sim-jolt.ts'
import { Walker } from '../adapters/walker.ts'
import * as B from '../core/book.ts'
import type { Brush, BrushKind } from '../core/brush.ts'
import { clothOf, PLAIN, type Made } from '../core/cloth.ts'
import { PAGE, turned, type Figure } from '../core/figure.ts'
import { sewGarment, type Edge, type GarmentMesh } from '../core/garment.ts'
import { area, dist, inside, resample, type Pt } from '../core/geom.ts'
import { cutKinds, FITTED, guessKind, HUNG, KINDS, kindName, rank, type Kind } from '../core/kind.ts'
import { first, Posing } from './posing.ts'
import { Mould } from '../core/mould.ts'
import { noPattern, tailor } from '../core/pattern.ts'
import { closedShapes, openEnds } from '../core/line.ts'
import { findRegions, silhouette, touched } from '../core/photo.ts'
import { poseKey, POSES, samePose, type Pose } from '../core/pose.ts'
import { fitOf, type Joints } from '../core/register.ts'
import { partInk, partOutlines, separate, type Mark } from '../core/separate.ts'
import type { ClothSim } from '../core/sim.ts'
import { mainColour, smoothInk } from '../core/smooth.ts'
import type { BookStore } from '../core/store.ts'
import { fromHalf, fromInk, halfSize, INK_H, INK_W, look, path, sheet, Stroke, tile, toInk, type Marks } from '../stage/ink.ts'
import { Stage } from '../stage/stage.ts'

export type Mode = 'page' | 'turn' | 'walk'
export type Tool = BrushKind | 'hand' | 'dropper'
export type Side = 'front' | 'back'
/** What the pen is for. `draw`: on paper, to say what a garment is. `paint`: on the cloth of a garment that is there. */
export type Job = 'draw' | 'paint'
const MARKS: readonly Tool[] = ['pen', 'crayon', 'eraser']
/** Half a sheet's pixels in one square metre. */
const DOTS = (INK_W / 2 / PAGE.w) ** 2
export const GAITS = { stroll: 'Stroll', walk: 'Catwalk', idle: 'Stand', dance: 'Dance' } as const
export type Gait = keyof typeof GAITS
const SPEED: Record<Gait, number> = { stroll: 1.1, walk: 1.25, idle: 0, dance: 0 }

/** What a scribble can say a part is. `skip` leaves it off: hair, skin, shoes you do not want. */
export type PartName = Kind | 'skip'
export const PARTS: { id: PartName; name: string; color: string }[] = [
  ...KINDS.map((k, i) => ({ id: k.id, name: k.name, color: ['#c9a227', '#2f55c4', '#1f9e6e', '#d6335c', '#7a46b8', '#e07b1f', '#2a8fb8', '#9a5a2c'][i] })), { id: 'skip', name: 'Not clothes', color: '#7d8494' }]
const SKIP = KINDS.length
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const shape = (outlines: Pt[][]) => { const p = new Path2D(); for (const o of outlines) p.addPath(path(o.map(toInk))); return p }
/** A small picture can show only one side: the front if there is anything there. */
const sameSide = (b: B.Book, worn: B.Worn[]) => { const a = (w: B.Worn) => B.pieceOf(b, w.piece).angle, at = worn.some((w) => !a(w)) ? 0 : worn.map(a)[0]; return worn.filter((w) => B.isFlat({ angle: a(w) }, at)) }
/** Nothing anyone could see, such as what the eraser leaves. */
const bare = ({ data }: ImageData) => { let n = 0; for (let i = 3; i < data.length; i += 4) if (data[i] > 25 && ++n > 12) return false; return true }
const holds = (p: B.Piece, at: Pt) => p.outlines.some((o) => inside(o, ...at))

interface Moment { book: B.Book; page: string }
interface Rect { x: number; y: number; w: number; h: number }

/** Everything the sketchbook does, with no markup: tools, pages, sewing, waking up. Screens read its state and call its verbs. */
export class Studio {
  book = $state.raw<B.Book>(B.emptyBook())
  pageId = $state('')
  mode = $state<Mode>('page')
  private held = $state<Tool>('pen')
  private wish = $state<Job>('draw')
  /** Off the page there is only cloth to mark. */
  job = $derived<Job>(this.mode === 'page' ? this.wish : 'paint')
  /** what to go back to after the eyedropper */
  brush = $state<'pen' | 'crayon'>('crayon')
  get tool() { return this.held }
  set tool(t) { if (t === 'pen' || t === 'crayon') this.brush = t; this.held = t }
  /** the garment the eyedropper was last on: what new cloth is made of, and what it joins */
  picked = $state.raw<{ piece: string; made: Made; wash?: string }>()
  joining = $state(true)
  color = $state('#24305e')
  sizes = $state({ pen: 7, crayon: 26, eraser: 44, scissors: 4 })
  mirror = $state(false)
  selected = $state<string>()
  seams = $state(false)
  gait = $state<Gait>('stroll')
  says = $state('')
  busy = $state('')
  /** how many steps back there are */
  undoable = $state(0)
  /** bumped whenever thumbnails should look again */
  drawn = $state(0)
  /** taking the chosen piece apart: scribbles so far, and which part the next one names */
  parting = $state.raw<{ pick: PartName; marks: (Mark & { name: PartName })[] }>()
  /** showing where the joints are in the chosen drawing, in ink pixels */
  fitting = $state.raw<{ piece: string; joints: Joints; sleeves?: boolean }>()
  /** the part that was just cut off, until something else is chosen or it is settled */
  private slice = $state('')
  /** wardrobe: put on over what is there, instead of swapping */
  over = $state(false)
  croquis = $state('')
  /** rolling cost of one cloth step, for the bench */
  stepMs = 0
  private fps = 60

  page = $derived(this.book.pages.find((p) => p.id === this.pageId))
  worn = $derived((this.page?.worn ?? []).map((w) => ({ piece: B.pieceOf(this.book, w.piece), made: w as Made })))
  wardrobe = $derived(this.pageId ? B.wardrobe(this.book, this.pageId) : [])
  air = $derived(this.book.air ?? B.AIR)
  current = $derived(this.worn.find((w) => w.piece.id === this.selected))
  /** how far round the figure is turned on this page */
  angle = $derived(this.page?.angle ?? 0)
  /** how it stands there */
  pose = $derived(this.page?.pose)
  /** drawn from here, so they lie flat on the page; the others are shown as they hang */
  flat = $derived(this.worn.filter((w) => B.isFlat(w.piece, this.angle)))
  /** what the chosen piece was cut from */
  whole = $derived(this.current && B.cutFrom(this.book, this.current.piece.id))
  sliced = $derived(this.mode === 'page' && this.slice && this.slice === this.selected ? this.current?.piece : undefined)
  /** ink that was looked at and encloses nothing */
  private unclosed = $state('')
  stray = $derived(!!this.page?.loose && this.page.loose === this.unclosed)
  /** where that line stops, and the joins that would close it */
  gap = $derived.by(() => { const c = this.stray && this.inks.get(this.unclosed); if (!c) return; const { ends, joins } = openEnds(halfSize(c)); return { ends: ends.map(([x, y]): Pt => [x * 2, y * 2]), joins: joins.map((j) => j.map(([x, y]): Pt => [x * 2, y * 2])) } })
  source = $derived(this.picked && this.worn.find((w) => w.piece.id === this.picked!.piece))
  /** what the next mark becomes, in words */
  doing = $derived.by(() => {
    if (this.parting || this.fitting || this.mode === 'walk') return ''
    if (this.tool === 'dropper') return 'Tap a colour to fetch it'
    if (this.tool === 'hand') return this.mode === 'page' ? 'Tap a garment to choose it' : 'Tap a garment to choose it, drag to turn'
    if (this.tool === 'scissors') return 'Cutting a garment into parts'
    if (this.job === 'draw') return this.joining && this.source && B.isFlat(this.source.piece, this.angle) ? `Drawing on paper: a new garment, or more of ${this.source.piece.name}` : 'Drawing on paper: a new garment'
    return this.current && this.mode === 'page' ? `Painting on the cloth of ${this.current.piece.name}` : 'Painting on the cloth you touch'
  })

  private stage: Stage
  private walker: Walker
  private body: Body
  private posing: Posing
  private standing = ''
  private hinted = false
  private portraits = $state.raw<Record<string, string>>({})
  private fig: Figure
  private mould: Mould
  private sim?: ClothSim
  private cloths = new Map<string, number>()
  private inks = new Map<string, HTMLCanvasElement>()
  private dressed = new Map<string, HTMLCanvasElement>()
  private sewn = new WeakMap<Pt[][], { key: string; g: GarmentMesh }>()
  /** how each garment hung when last seen in Turn */
  private hung = new WeakMap<GarmentMesh, Float32Array>()
  private shown = new Map<string, string>()
  private past: Moment[] = []
  private last = { act: '', at: 0 }
  private resew = 0
  private overlay: HTMLCanvasElement
  private store: BookStore
  private rect: Rect = { x: 0, y: 0, w: 1, h: 1 }
  private stroke?: { s: Stroke; pointer: number; on?: { piece: string; side: Side; layer: 'ink' | 'paint' }; last: Pt; /** on hanging cloth, not on the page */ cloth: boolean }
  private tap?: { id: number; x: number; y: number }
  /** a garment on its way off the page, in ink pixels */
  private towed?: { id: number; at: Pt; by: Pt }
  private probe?: { color: string; wash?: string; from?: Studio['worn'][number] }
  private walked = 0
  private owed = 0
  private then = 0
  private stale = true
  private hush = 0
  private marked = ''
  private penned = false
  private saving = 0
  private marking?: { pointer: number; line: Pt[] }
  private split?: { piece: B.Piece; look: ReturnType<typeof smoothInk>; shape: Float32Array; own?: Int8Array; tinted?: HTMLCanvasElement }
  private thumbs = new Map<string, string>()

  constructor(canvas: HTMLCanvasElement, overlay: HTMLCanvasElement, body: Body, store: BookStore) {
    this.overlay = overlay; this.body = body; this.store = store
    this.stage = new Stage(canvas, body); this.walker = new Walker(body); this.walker.update(0); this.fig = snapshot(body); this.mould = new Mould(this.fig)
    this.posing = new Posing(body, this.fig, { get: (id) => this.inks.get(id), add: (c) => this.addInk(c) })
    overlay.width = INK_W; overlay.height = INK_H
  }

  async open(book?: B.Book) {
    this.book = book ?? (await this.store.load()) ?? B.emptyBook()
    await Promise.all([...B.inkIds(this.book)].map(async (id) => { const b = this.inks.has(id) ? undefined : await this.store.getInk(id); if (b) this.inks.set(id, sheet(await createImageBitmap(b))) }))
    if (this.book.squash) this.squash()
    this.pageId = this.book.pages.at(-1)!.id; this.past = []; this.undoable = 0; this.wish = 'draw'; this.tool = 'pen'
    this.stand(); for (const { pose } of POSES) { this.walker.pose(pose); this.portray(pose) } this.standing = '-'; this.croquis = this.portraits['']; this.touch()
    requestAnimationFrame(this.frame)
  }

  // --- changing the book: every change is a new Book, so undo is a list of old ones
  private commit(book: B.Book, page = this.pageId, act = '') {
    book = this.posing.settle(book, page)
    const now = performance.now(), more = act && act === this.last.act && now - this.last.at < 1500; this.last = { act, at: now } // sliding a dial is one change, not thirty
    if (!more) { this.past.push({ book: this.book, page: this.pageId }); if (this.past.length > 20) this.past.shift() }
    this.undoable = this.past.length; this.book = book; this.pageId = page; this.touch(); this.save()
  }
  undo() {
    if (this.fitting) { this.stopParting(); return }
    if (this.parting?.marks.length) { this.parting = { ...this.parting, marks: this.parting.marks.slice(0, -1) }; this.shareOut(); return }
    const m = this.past.pop(); if (!m) return; this.says = ''
    this.undoable = this.past.length; this.book = m.book; this.pageId = m.page
    if (!this.current) this.selected = undefined
    this.touch(); this.save(); if (this.mode !== 'page') void this.sew()
  }
  private save() {
    clearTimeout(this.saving)
    this.saving = window.setTimeout(async () => {
      const keep = new Set([...B.inkIds(this.book), ...this.past.flatMap((m) => [...B.inkIds(m.book)])])
      for (const id of this.inks.keys()) if (!keep.has(id)) this.inks.delete(id)
      try { await this.store.save(this.book) } catch { this.say('This browser would not keep the sketchbook. Export it before you leave.') }
    }, 400)
  }
  private addInk(c: HTMLCanvasElement) {
    const id = B.newId(); this.inks.set(id, c)
    c.toBlob((b) => b && this.store.putInk(id, b).catch(() => {}))
    return id
  }
  say(text: string, ms = 5000) { this.says = text; clearTimeout(this.hush); this.hush = window.setTimeout(() => (this.says = ''), ms) }

  newPage() { this.fitting = this.parting = this.selected = undefined; const p = { id: B.newId(), name: `Page ${this.book.pages.length + 1}`, worn: [], pose: this.pose }; void this.setMode('page'); this.commit(B.addPage(this.book, p), p.id); this.wish = 'draw'; if (this.tool === 'dropper') this.tool = this.brush }
  /** Say what the pen is for. What was drawn on paper becomes cloth the moment there is cloth to paint. */
  async setJob(job: Job) {
    if (this.tool === 'hand') this.tool = this.brush
    if (job === 'draw') { if (this.mode !== 'page') await this.setMode('page') } else {
      if (this.mode === 'page') this.gather()
      if (!this.worn.length) { this.say(this.stray ? 'Join the ends of your line first. Then it is a garment, and you can paint on it.' : 'There is no cloth yet. Draw a garment first.'); return }
      if (this.tool === 'scissors') this.tool = this.brush
    }
    this.wish = job; this.stale = true
  }
  async turnTo(id: string) { this.fitting = this.parting = this.selected = undefined; this.pageId = id; this.touch(); if (this.mode !== 'page') await this.sew() }
  rename(name: string) { if (name.trim()) this.commit(B.editPage(this.book, this.pageId, { name: name.trim() })) }

  /** Copy a part of any drawing onto this page. */
  async pull(piece: string) {
    const src = this.book.pages.flatMap((p) => p.worn).findLast((w) => w.piece === piece) ?? PLAIN, id = B.newId()
    this.commit(B.clonePiece(this.book, this.pageId, piece, src, id)); this.selected = id
    this.say(`Copied ${B.pieceOf(this.book, piece).name.toLowerCase()} onto this page.`)
    if (this.mode !== 'page') await this.sew()
  }
  /** Tap in the wardrobe: on, or off again. */
  async tryOn(piece: string) {
    this.fitting = this.parting = undefined; const id = B.newId(); this.commit(B.tryOn(this.book, this.pageId, piece, this.over, id)); this.selected = this.worn.some((w) => w.piece.id === id) ? id : undefined
    if (this.mode !== 'page') await (this.worn.length ? this.sew() : this.setMode('page'))
  }
  async setKind(kind: Kind) {
    const p = this.current?.piece; if (!p || p.kind === kind) return
    this.commit(B.editPiece(this.book, p.id, { kind, name: p.name.startsWith(kindName(p.kind)) ? B.nameOf(this.book, kind) : p.name })); if (this.mode !== 'page') await this.sew()
  }
  setAir(air: number) { this.book = { ...this.book, air }; this.sim?.setAir(air); this.save() }
  /** Change the cloth, the colour, the print or how much sketch shows. Each leaves the others alone. */
  async dress(change: Partial<Made>) {
    const id = this.selected, was = this.current?.made; if (!id || !was) return
    this.commit(B.dress(this.book, this.pageId, id, { ...(change.colour && { chosen: true }), ...change }), this.pageId, change.sketch === undefined ? '' : `sketch ${id}`)
    if (this.mode === 'page') { if (!this.stray) this.gather(); this.wish = 'paint'; if (this.tool === 'scissors') this.tool = this.brush } else if (change.cloth && change.cloth !== was.cloth) await this.sew(); else this.wear(this.worn.findIndex((w) => w.piece.id === id))
  }
  /** Back to the colour the drawing is mostly made of. From now on it follows the drawing again. */
  async matchDrawing() { if (this.current) await this.dress({ colour: this.mainOf(this.current.piece), chosen: undefined }) }
  mainOf(p: B.Piece) { const ink = this.inks.get(p.ink.front); return ink ? this.fill(p.outlines, ink).colour : PLAIN.colour }
  /** Cut it fuller, or sew along the drawn line instead of a pattern. */
  /** Off the page. A part that was cut off goes for good, a garment goes back to the wardrobe. */
  async discard() {
    const p = this.current?.piece; if (!p) return; const cut = !!this.whole; this.selected = undefined; this.slice = ''
    this.commit(B.throwAway(this.book, this.pageId, p.id)); this.say(cut ? `${p.name} is thrown away. Undo brings it back.` : `${p.name} is off. It hangs in the wardrobe.`); if (this.mode !== 'page') await this.sew()
  }
  setCut(change: NonNullable<B.Piece['cut']>) {
    const p = this.current?.piece; if (!p) return
    this.commit(B.editPiece(this.book, p.id, { cut: { ...p.cut, ...change } }), this.pageId, `cut ${p.id}`)
    clearTimeout(this.resew); if (this.mode !== 'page') this.resew = window.setTimeout(() => { if (this.mode !== 'page') void this.sew() }, 250)
  }
  /** The flat pieces the chosen garment is cut from, or why it has none. */
  patternOf(w: Studio['worn'][number]) { const why = noPattern(this.posing.flat(w.piece).piece, this.fig), g = why || w.piece.cut?.edge ? undefined : this.garment(w.piece, this.worn.indexOf(w)); return { why, panels: g?.pattern?.panels } }
  async relayer(by: 1 | -1) { if (!this.selected) return; this.commit(B.relayer(this.book, this.pageId, this.selected, by)); if (this.mode !== 'page') await this.sew() }
  async takeOff() { if (!this.selected) return; const id = this.selected; this.selected = undefined; this.commit(B.takeOff(this.book, this.pageId, id)); if (this.mode !== 'page') await this.sew() }
  renamePiece(name: string) { if (this.selected && name.trim()) this.commit(B.editPiece(this.book, this.selected, { name: name.trim() })) }

  joints(pose?: Pose): Joints { return this.posing.joints(pose) }

  // --- how the figure stands
  /** The poses there are, with a small figure standing in each. One read from a photo joins them on its own page. */
  poses = $derived.by(() => { const own = this.pose && !POSES.some((p) => samePose(p.pose, this.pose)); return [...POSES, ...(own ? [{ id: 'photo', name: 'From the photo', pose: this.pose }] : [])].map((p) => ({ ...p, image: this.portraits[poseKey(p.pose)] ?? this.croquis, on: samePose(p.pose, this.pose) })) })
  /** Stand another way. What is worn is drawn again in the new pose, and cloth moves into it. */
  async setPose(pose?: Pose) {
    if (samePose(pose, this.pose)) return
    if (this.mode === 'walk') await this.setMode('turn')
    if (this.mode === 'page') this.gather()
    const { loose, aside, angle } = this.page!, ink = (id: string, a?: number) => this.posing.loose(id, this.pose, pose, a), open = !!loose && loose === this.unclosed
    this.commit(B.editPage(this.book, this.pageId, { pose, loose: loose && ink(loose, angle), aside: aside?.map((a) => ({ ...a, ink: ink(a.ink, a.angle) })) })); if (open) this.unclosed = this.page!.loose!
    if (this.mode === 'page' && this.worn.length && !this.hinted) { this.hinted = true; this.say('If a garment does not follow, choose it and press Fit to figure.', 8000) }
    if (this.mode !== 'page') await this.sew()
  }
  /** Bring the figure into the page's pose, if it is not in it yet. */
  private stand() {
    const k = poseKey(this.pose); if (k === this.standing) return
    this.standing = k; this.walker.pose(this.pose); this.hung = new WeakMap(); this.shown.clear(); if (this.mode === 'page' && !this.portraits[k]) this.portray(this.pose)
  }
  private portray(pose?: Pose) { this.portraits = { ...this.portraits, [poseKey(pose)]: this.portrait() } }
  /** Drawings from when the figure was wider become as narrow as it is now, once. */
  private squash() {
    const name = (id: string) => `${id}s`, book = B.squashed(this.book, name)
    for (const id of this.book.squash!) { const from = this.inks.get(id); if (!from) continue; const c = sheet(); c.getContext('2d')!.drawImage(from, INK_W * 0.1, 0, INK_W * 0.8, INK_H); this.inks.set(name(id), c); c.toBlob((b) => b && this.store.putInk(name(id), b).catch(() => {})) }
    this.book = book; this.save()
  }

  /** Garments lifted from a photo become a new page. */
  addPhoto(parts: { outline: Pt[]; ink: HTMLCanvasElement }[], pose?: Pose) {
    const p: B.Page = { id: B.newId(), name: `Page ${this.book.pages.length + 1}`, worn: [], pose }, what = (o: Pt[]) => this.kindOf(o, pose, 0)
    let b = B.addPage(this.book, p)
    const shoes = parts.filter((x) => what(x.outline) === 'shoes'), ink = sheet(); for (const x of shoes) ink.getContext('2d')!.drawImage(x.ink, 0, 0)
    for (const x of parts) if (!shoes.includes(x)) b = B.addPiece(b, p.id, this.newPiece(b, [x.outline], this.addInk(x.ink), pose, 0), this.fill([x.outline], x.ink))
    if (shoes.length) b = B.addPiece(b, p.id, this.newPiece(b, shoes.map((x) => x.outline), this.addInk(ink), pose, 0), this.fill(shoes.map((x) => x.outline), ink))
    this.commit(b, p.id); void this.setMode('page'); this.wish = 'draw'; this.tool = 'hand'; this.selected = this.worn.length === 1 ? this.worn[0].piece.id : undefined
    this.say('Is there more than one garment in this shape? Choose it, then Separate.', 8000)
  }
  private newPiece(b: B.Book, outlines: Pt[][], ink: string, pose = this.pose, angle = this.angle): B.Piece { const kind = this.kindOf(outlines[0], pose, angle); return { id: B.newId(), name: B.nameOf(b, kind), kind, outlines, ...(angle && { angle }), ...(pose && { pose }), ink: { front: ink } } }
  private edge?: Pt[]
  /** The straight figure as a line, to stand under a drawing while its joints are shown. */
  get still() { return { outline: (this.edge ??= silhouette(this.fig)), joints: this.joints() } }
  /** Guessed on the straight figure, whatever pose it was drawn in. */
  private straight(o: Pt[], pose = this.pose, angle = this.angle): Pt[] { return this.posing.flat({ outlines: [o], pose, angle } as B.Piece).piece.outlines[0] }
  private kindOf(o: Pt[], pose = this.pose, angle = this.angle) { return guessKind(this.straight(o, pose, angle), this.from(angle)) }

  /** The first cloth of a new drawing: one plain cloth in the drawing's main colour, however many strokes it took. The sketch keeps the rest. */
  private fill(outlines: Pt[][], ink: CanvasImageSource): Made {
    const c = sheet(undefined, INK_W / 2, INK_H / 2), g = c.getContext('2d', { willReadFrequently: true })!; g.scale(0.5, 0.5); g.clip(shape(outlines)); g.drawImage(ink, 0, 0)
    return { ...PLAIN, colour: mainColour(g.getImageData(0, 0, c.width, c.height), outlines.reduce((s, o) => s + Math.abs(area(o)), 0) * DOTS) ?? PLAIN.colour }
  }
  /** A drawing that changed may be another colour now. A colour somebody chose stays. */
  private refill(b: B.Book, id: string) {
    const w = B.pageOf(b, this.pageId).worn.find((x) => x.piece === id), p = B.pieceOf(b, id), ink = this.inks.get(p.ink.front); if (!w || w.chosen || !ink) return b
    return B.dress(b, this.pageId, id, { colour: this.fill(p.outlines, ink).colour })
  }

  // --- the eyedropper: pick up a garment's colour and cloth, then draw more of it
  private get blank() { return !this.worn.length && !this.page?.loose }
  /** Colour under a point: `color` is the darkest third close by, the line itself; `wash` is what lies around it. */
  private sample(w: Studio['worn'][number] | undefined, [x, y]: Pt, side: Side = 'front') {
    const r = 24, n = 2 * r + 1, g = sheet(undefined, n, n).getContext('2d', { willReadFrequently: true })!; g.translate(r - x, r - y)
    if (w) {
      g.clip(shape(w.piece.outlines)); g.drawImage(this.cloth(w, side, this.job === 'draw' ? 'drawing' : 'cloth'), 0, 0) // what is seen is what is picked up
    } else g.drawImage(this.inks.get(this.page!.loose!)!, 0, 0)
    const d = g.getImageData(0, 0, n, n).data, near: number[][] = [], around: number[][] = []
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const o = (j * n + i) * 4, far = Math.hypot(i - r, j - r); if (d[o + 3] < (w ? 200 : 90)) continue
      const c = [d[o], d[o + 1], d[o + 2]]; if (far <= 7) near.push(c); if (far <= 14) around.push(c)
    }
    if (!near.length) return
    near.sort((a, b) => Math.min(...a) - Math.min(...b))
    const mean = (l: number[][]) => '#' + [0, 1, 2].map((k) => Math.round(l.reduce((s, c) => s + c[k], 0) / l.length).toString(16).padStart(2, '0')).join('')
    return { color: mean(near.slice(0, Math.ceil(near.length * 0.35))), wash: mean(around) }
  }
  /** Loose ink lies on top, so it is looked at first. */
  private probeAt(e: { x: number; y: number }) {
    const at = this.at(e.x, e.y), m = fromInk(at), line = this.page?.loose ? this.sample(undefined, at) : undefined
    let w = this.flat.findLast((x) => holds(x.piece, m)), cloth = !line && w ? this.sample(w, at) : undefined
    if (!line && !w) [w, cloth] = this.onHanging(e)
    if (line) this.probe = { color: line.color }; else if (cloth) this.probe = { ...cloth, from: w }
    const got = line ?? cloth; if (got) this.color = got.color
  }
  private onHanging(e: { x: number; y: number }) {
    const h = this.pick(e.x, e.y), w = h && this.worn.find((x) => x.piece.id === h.piece); return [w, w && this.sample(w, [h!.uv[0] * INK_W, (1 - h!.uv[1]) * INK_H], h!.side)] as const
  }
  private adopt() {
    const p = this.probe; this.probe = undefined; if (!p) { this.say('Tap a drawing to pick up its colour and cloth.'); return }
    this.color = p.color; this.selected = undefined; this.tool = this.brush
    const w = p.from; if (!w) { this.say('Picked up the colour of your line.'); return }
    if (this.mode === 'page' && this.page?.loose && this.source && this.picked!.piece !== w.piece.id) this.gather() // finish what was meant for the last garment
    const stuff = `Picked up this colour and ${clothOf(w.made).name.toLowerCase()}.`
    this.picked = { piece: w.piece.id, made: w.made, wash: p.wash }; this.joining = true
    this.say(this.job === 'draw' ? `${stuff} ${this.flat.includes(w) ? `Draw on from the edge and it joins ${w.piece.name}.` : 'What you draw next is made of it.'}` : `${stuff} Now paint with it, or choose Draw to add more of ${w.piece.name}.`, 7000)
  }
  /** A new piece in the picked cloth, or else in a plain one. */
  private clothe(b: B.Book, piece: B.Piece, ink: CanvasImageSource) { const p = this.picked?.made; return B.addPiece(b, this.pageId, piece, p ? { ...p, chosen: true } : this.fill(piece.outlines, ink)) }
  /** Which new shapes meet the picked garment, give or take the width of a line? */
  private touching(shapes: Pt[][]) {
    const s = this.joining && this.source; if (!s || !B.isFlat(s.piece, this.angle)) return []
    const garment = shape(s.piece.outlines), quarter = () => { const c = sheet(undefined, INK_W / 4, INK_H / 4), g = c.getContext('2d')!; g.scale(0.25, 0.25); return [c, g] as const }
    return shapes.filter((o) => {
      const [c, g] = quarter(), [both, q] = quarter(), p = shape([o]); g.fill(p); g.lineWidth = 28; g.lineJoin = 'round'; g.stroke(p)
      q.fill(garment); q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'source-in'; q.drawImage(c, 0, 0)
      const d = q.getImageData(0, 0, both.width, both.height).data; for (let i = 3; i < d.length; i += 4) if (d[i] > 128) return true
      return false
    })
  }
  /** The picked garment gets bigger: its outline takes the new shapes in, and its ink runs on under them. */
  private grow(b: B.Book, by: Pt[][], loose: HTMLCanvasElement) {
    const p = this.source!.piece, was = shape(p.outlines), more = shape(by), c = sheet(undefined, INK_W / 2, INK_H / 2), g = c.getContext('2d')!
    g.scale(0.5, 0.5); g.fill(was); g.fill(more); g.lineWidth = 8; g.lineJoin = 'round'; g.stroke(more)
    const mask = touched(halfSize(c)), trace = (close: number) => findRegions(mask, INK_W / 2, INK_H / 2, { close, threshold: 0.5, minArea: 0.001 }).map((r) => resample(r.outline.map(fromHalf), 0.012))
    let outlines = trace(0); if (outlines.length > p.outlines.length) outlines = trace(0.014) // a hair's gap should not make two pieces
    const ink = (id: string) => {
      const n = sheet(this.inks.get(id)), q = n.getContext('2d')!; q.fillStyle = q.strokeStyle = this.picked!.wash ?? this.color; q.lineWidth = 36; q.lineJoin = 'round'; q.fill(more); q.stroke(more)
      q.save(); q.clip(was); q.clearRect(0, 0, INK_W, INK_H); q.drawImage(this.inks.get(id)!, 0, 0); q.restore(); q.drawImage(loose, 0, 0); return this.addInk(n)
    }
    return this.refill(B.editPiece(b, p.id, { outlines, ink: { front: ink(p.ink.front), back: p.ink.back && ink(p.ink.back) } }), p.id)
  }

  // --- the page can be turned to any side of the figure
  goTo(angle: number) {
    if (B.between(angle, this.angle) < 0.005) return
    this.gather(); const left = this.page?.loose
    this.selected = undefined; this.book = B.turnPage(this.book, this.pageId, angle); this.unclosed = this.page?.loose ?? ''; this.touch(); this.save()
    this.says = ''; if (left) this.say('Your open line stays on that side. Turn back to finish it.')
  }
  /** Draw the missing bits of an open line, in its own colour. */
  joinEnds() {
    const c = sheet(this.inks.get(this.page!.loose!)), g = c.getContext('2d')!; g.lineWidth = 5; g.lineCap = 'round'
    for (const [a, b] of this.gap!.joins) { const d = g.getImageData(a[0] - 4, a[1] - 4, 9, 9).data; let k = 3; for (let i = 3; i < d.length; i += 4) if (d[i] > d[k]) k = i; g.strokeStyle = d[k] ? `rgb(${d[k - 3]} ${d[k - 2]} ${d[k - 1]})` : this.color; g.stroke(path([a, b], false)) }
    this.commit(B.editPage(this.book, this.pageId, { loose: this.addInk(c) })); this.gather()
  }
  rubOut() { this.commit(B.editPage(this.book, this.pageId, { loose: undefined })) }
  /** Go where the chosen garment was drawn, to cut it or change its seams. */
  async toDrawing() { const p = this.current?.piece; if (!p) return; await this.setMode('page', p.angle ?? 0); if (B.isFlat(p, this.angle)) this.selected = p.id }
  private from(angle = 0) { return angle ? turned(this.fig, angle) : this.fig }

  // --- from ink to pieces
  /** Closed shapes in loose ink become pieces. Small marks on top of a piece become part of it. */
  gather() {
    const loose = this.page?.loose && this.inks.get(this.page.loose); if (!loose) return
    const half = halfSize(loose); if (bare(half)) { this.book = B.editPage(this.book, this.pageId, { loose: undefined }); this.touch(); this.save(); return }
    const each = closedShapes(half).map((r) => resample(r.outline.map(fromHalf), 0.012)), isShoe = (o: Pt[]) => this.kindOf(o) === 'shoes'
    const size = (o: Pt[]) => { const x = o.map((p) => p[0]), y = o.map((p) => p[1]); return (Math.max(...x) - Math.min(...x)) * (Math.max(...y) - Math.min(...y)) }
    let b = this.book, used = false
    const host = (o: Pt[]) => this.flat.findLast((w) => w.piece.outlines.some((q) => o.every((p) => inside(q, ...p)) && size(o) < size(q) * 0.3))
    const join = this.touching(each), fresh = each.filter((o) => !join.includes(o) && !host(o)), shoes = fresh.filter(isShoe)
    if (join.length) { b = this.grow(b, join, loose); used = true }
    for (const o of [...fresh.filter((o) => !isShoe(o)).map((o) => [o]), ...(shoes.length ? [shoes] : [])]) { b = this.clothe(b, this.newPiece(b, o, this.page!.loose!), loose); used = true }
    if (!used) for (const w of this.flat) { // nothing new: detail, if it is on the garment at all
      const on = sheet(), h = on.getContext('2d')!; h.clip(shape(w.piece.outlines)); h.drawImage(loose, 0, 0); if (bare(halfSize(on))) continue
      const c = sheet(this.inks.get(w.piece.ink.front)), g = c.getContext('2d')!; g.clip(shape(w.piece.outlines)); g.drawImage(loose, 0, 0)
      b = this.refill(B.editPiece(b, w.piece.id, { ink: { ...w.piece.ink, front: this.addInk(c) } }), w.piece.id); used = true
    }
    if (!used) { this.unclosed = this.page!.loose!; this.stale = true; return }
    this.commit(B.editPage(b, this.pageId, { loose: undefined }))
  }
  private cut(line: Pt[]) {
    const target = this.flat.find((w) => w === this.current) ?? this.flat.findLast((w) => line.some((p) => holds(w.piece, fromInk(p)))); if (!target) { this.say(this.flat.length < this.worn.length ? 'Cut a garment on the side it was drawn from. Choose it, then Go to its drawing.' : 'Draw the cut across a piece.'); return }
    const c = sheet(undefined, INK_W / 2, INK_H / 2), g = c.getContext('2d')!; g.scale(0.5, 0.5)
    g.fill(shape(target.piece.outlines)); g.globalCompositeOperation = 'destination-out'; g.lineWidth = 5; g.stroke(path(line, false))
    const parts = findRegions(touched(halfSize(c)), INK_W / 2, INK_H / 2, { close: 0, threshold: 0.5, minArea: 0.001 }).map((r) => resample(r.outline.map(fromHalf), 0.012))
    if (parts.length <= target.piece.outlines.length) { this.say('The cut has to go right across, from edge to edge.'); return }
    const names: string[] = [], was = target.piece, off = `${was.name} offcut`
    this.commit(this.parts(was.id, cutKinds({ kind: was.kind, outlines: was.outlines.map((o) => this.straight(o)) }, parts.map((o) => this.straight(o)), this.from(this.angle)).map(({ kind, offcut, rest }, i) => { const name = offcut ? off : rest ? was.name : B.nameOf(this.book, kind, names); names.push(name); return { outlines: [parts[i]], kind, name } })))
    const size = (w: Studio['worn'][number]) => w.piece.outlines.reduce((s, o) => s + Math.abs(area(o)), 0), mine = this.worn.filter((w) => w.piece.from === was.id).toSorted((a, b) => size(a) - size(b))[0]
    this.tool = 'hand'; this.selected = this.slice = mine.piece.id; this.says = ''
  }
  /** Taken apart, each part is filled again in its own main colour. */
  private parts(id: string, cuts: Parameters<typeof B.splitPiece>[3]) { let b = B.splitPiece(this.book, this.pageId, id, cuts); for (const w of B.pageOf(b, this.pageId).worn) if (B.pieceOf(b, w.piece).from === id) b = this.refill(b, w.piece); return b }
  /** Undo a cut or a separation, however long ago. */
  putBack() {
    const w = this.whole; if (!w) return; this.commit(B.putBack(this.book, this.pageId, this.selected!)); this.selected = w.id; if (this.mode !== 'page') void this.sew()
    this.say(`${w.name} is whole again, as it was before the cut. Parts you kept are in the wardrobe.`)
  }
  // --- taking a piece apart: scribble on each part, see it coloured in, then make them pieces
  /** Show the drawing as it was made, with dots for the joints. */
  async fit() {
    const id = this.selected; if (!id) return
    await this.toDrawing(); const p = this.current?.piece; if (p?.id !== id) return
    this.stopParting(); this.says = ''; this.seams = false
    this.fitting = { piece: id, sleeves: p.drawn?.sleeves, joints: Object.fromEntries(Object.entries(this.posing.shown(p)).map(([k, q]) => [k, toInk(q)])) as Joints }
  }
  private get dots() { return Object.fromEntries(Object.entries(this.fitting!.joints).map(([k, q]) => [k, fromInk(q)])) as Joints }
  /** Whether the drawing being fitted has sleeves: as said, or else as it looks with the dots where they are. */
  get sleeves() { const f = this.fitting!; return f.sleeves ?? first(B.pieceOf(this.book, f.piece)).outlines.some((o) => { const a = fitOf(o, this.dots); return a.arm_l || a.arm_r }) }
  /** The dots lie on the drawing's joints: bring both into the pose of the page. */
  finishFit() {
    const f = this.fitting; if (!f) return
    const { dots, sleeves } = this; this.stopParting(); this.commit(this.posing.fit(this.book, this.pageId, f.piece, dots, sleeves))
  }
  async part() {
    const id = this.selected; if (!id) return
    await this.toDrawing(); const piece = this.current?.piece; if (piece?.id !== id) return
    const half = halfSize(this.inks.get(piece.ink.front) ?? sheet()), look = smoothInk(half), c = sheet(undefined, half.width, half.height), g = c.getContext('2d')!
    g.scale(0.5, 0.5); g.fill(shape(piece.outlines)); for (let i = 0; i < look.data.length; i += 4) if (!look.data[i + 3]) look.data.fill(255, i, i + 4)
    this.split = { piece, look, shape: touched(halfSize(c)).map((v) => (v > 0.5 ? 1 : 0)) }
    this.says = ''; this.seams = false; this.fitting = undefined; this.parting = { pick: piece.kind === 'dress' || piece.kind === 'coat' ? 'top' : piece.kind, marks: [] }; this.stale = true
  }
  stopParting() { this.fitting = this.parting = this.split = undefined; this.stale = true }
  private shareOut() {
    const s = this.split!, { width: w, height: h } = s.look; this.stale = true
    if (!this.parting!.marks.length) { s.own = s.tinted = undefined; return }
    s.own = separate(s.look, s.shape, this.parting!.marks)
    const px = new ImageData(w, h), rgb = PARTS.map((p) => [1, 3, 5].map((k) => parseInt(p.color.slice(k, k + 2), 16)))
    s.own.forEach((k, i) => { if (k >= 0) { px.data.set(rgb[k], i * 4); px.data[i * 4 + 3] = 165 } })
    s.tinted = sheet(undefined, w, h); s.tinted.getContext('2d')!.putImageData(px, 0, 0)
  }
  /** Each marked part becomes a piece of its own, with its own ink. The whole drawing stays in the book. */
  finishParting() {
    const s = this.split, own = s?.own, names = new Set(this.parting?.marks.map((m) => m.name)), kinds = KINDS.map((k) => k.id).filter((k) => names.has(k))
    if (!s || !own || !kinds.length) { this.say('Scribble on a garment first.'); return }
    if (kinds.length === 1 && !names.has('skip')) { this.stopParting(); void this.setKind(kinds[0]); return }
    const { width: w, height: h } = s.look, taken: string[] = []
    const share = (id: string, k: number) => { const c = sheet(this.inks.get(id)), g = c.getContext('2d')!, r = partInk(g.getImageData(0, 0, INK_W, INK_H), own, w, k, 60); g.putImageData(new ImageData(r.data as Uint8ClampedArray<ArrayBuffer>, INK_W, INK_H), 0, 0); return this.addInk(c) }
    const cuts = kinds.map((kind) => {
      const k = rank(kind), over = FITTED.includes(kind) ? [] : kinds.map(rank).filter((x) => x > k), name = B.nameOf(this.book, kind, taken); taken.push(name)
      return { name, kind, outlines: partOutlines(own, w, h, k, over, 24).map((o) => resample(o.map(fromHalf), 0.012)), ink: { front: share(s.piece.ink.front, k), back: s.piece.ink.back && share(s.piece.ink.back, k) } }
    }).filter((c) => c.outlines.length)
    this.stopParting(); this.commit(this.parts(s.piece.id, cuts)); this.selected = undefined; this.tool = 'hand'
    this.say(cuts.length > 1 ? `Now ${cuts.length} pieces: ${cuts.map((c) => kindName(c.kind).toLowerCase()).join(', ')}.` : 'The rest has been left off.')
  }
  private paintParts(g: CanvasRenderingContext2D) {
    const { marks, pick } = this.parting!; if (this.split?.tinted) g.drawImage(this.split.tinted, 0, 0, INK_W, INK_H)
    const line = (l: Pt[], name: PartName) => { const p = path(l, false); g.lineCap = g.lineJoin = 'round'; g.lineWidth = 16; g.strokeStyle = '#fff'; g.stroke(p); g.lineWidth = 10; g.strokeStyle = PARTS.find((x) => x.id === name)!.color; g.stroke(p) }
    for (const m of marks) line(m.line.map(([x, y]): Pt => [x * 2, y * 2]), m.name)
    if (this.marking) line(this.marking.line, pick)
    g.font = '600 30px "Outfit Variable", sans-serif'; g.textAlign = 'center'; g.lineWidth = 7; g.strokeStyle = '#fff'; g.fillStyle = '#1c2547'
    for (const m of new Map(marks.map((m) => [m.name, m])).values()) { const [x, y] = m.line[m.line.length >> 1], t = PARTS.find((p) => p.id === m.name)!.name; g.strokeText(t, x * 2, y * 2 - 18); g.fillText(t, x * 2, y * 2 - 18) }
  }
  /** Cut from a pattern where there is one for it; otherwise, or if asked, sewn along the drawn line. */
  garment(drawn: B.Piece, layer: number): GarmentMesh {
    const { piece, posed } = this.posing.flat(drawn), key = `${layer}|${piece.kind}|${JSON.stringify([piece.edges ?? [], piece.cut])}`, had = this.sewn.get(drawn.outlines); if (had?.key === key) return had.g
    let g: GarmentMesh | undefined
    if (!piece.cut?.edge && !noPattern(piece, this.fig)) try { g = tailor(piece.kind, piece.outlines[0], this.mould, { fullness: piece.cut?.fullness, layer }) } catch { /* too odd a shape for the block: the drawn line still works */ }
    g ??= sewGarment(piece.outlines, this.fig, { angle: piece.angle, edges: piece.edges, layer, fitted: FITTED.includes(piece.kind), band: HUNG.includes(piece.kind) }); g = this.posing.colour(g, posed); this.sewn.set(drawn.outlines, { key, g }); return g
  }
  /** Flip the seam under the pen between sewn and open. */
  private flipSeam(at: Pt) {
    const w = this.current; if (!w || !this.garment(w.piece, this.worn.indexOf(w)).lines.length) return
    const far = (o: Pt[]) => Math.min(...o.map((p) => dist(p, at))), g = this.garment(w.piece, this.worn.indexOf(w)).lines.reduce((a, b) => (far(b.outline) < far(a.outline) ? b : a)), n = g.outline.length
    let i = 0; g.outline.forEach((p, k) => { if (dist(p, at) < dist(g.outline[i], at)) i = k })
    if (dist(g.outline[i], at) > 0.06) return
    const was = g.edges[i], is: Edge = was === 'seam' ? 'open' : 'seam', run = [i]
    for (const d of [1, -1]) for (let k = 1; k < n / 2 && g.edges[(i + d * k + n) % n] === was; k++) run.push((i + d * k + n) % n)
    const mine = run.map((k) => ({ at: g.outline[k], is }))
    this.commit(B.editPiece(this.book, w.piece.id, { edges: [...(w.piece.edges ?? []).filter((e) => !mine.some((m) => dist(m.at, e.at) < 0.02)), ...mine] }))
  }

  // --- off the page
  /** Leaving Turn keeps the angle the figure was turned to, unless `to` says otherwise. */
  async setMode(mode: Mode, to?: number) {
    if (mode === this.mode) { if (to !== undefined) this.goTo(to); return }
    this.fitting = this.parting = undefined
    if (this.mode === 'page') {
      this.busy = 'Sewing'; await new Promise((r) => setTimeout(r, 30)) // let the word appear first; shortcut: sewing blocks the page for up to half a second a piece, move to a worker when outfits pass five pieces
      this.gather(); this.seams = false
      if (!this.worn.length) { this.busy = ''; if (!this.says) this.say('Draw a garment on the figure first.'); return }
      if (this.tool === 'scissors') this.tool = this.brush
      this.mode = mode; await this.sew(); this.busy = ''
      if (mode === 'turn') this.startTurn()
    } else if (mode === 'turn') { await this.sew(); this.startTurn() } // back onto the page
    else if (mode === 'page') {
      const at = this.stage.azimuth, was = this.mode, moved = was === 'turn' && this.stage.handled
      if (was === 'turn' && this.sim) for (const [id, c] of this.cloths) { const i = this.worn.findIndex((w) => w.piece.id === id); if (i >= 0) this.hung.set(this.garment(this.worn[i].piece, i), this.sim.positions(c).slice()) }
      this.walker.reset(); this.walked = 0; this.stage.clear(); this.shown.clear(); this.sim?.dispose(); this.sim = undefined
      this.mode = mode; const id = this.selected; this.goTo(to ?? (moved ? B.settle(at, [...this.worn.map((w) => w.piece.angle ?? 0), ...(this.page?.aside ?? []).map((a) => a.angle)]) : this.angle)); this.selected = id
    }
    this.stage.stand(mode !== 'walk'); if (mode === 'walk') this.stage.swing(0.35, still())
    this.mode = mode; this.touch()
  }
  /** From the front, a little turn shows what Turn does; from anywhere else, stay there. */
  private startTurn() { this.stage.home(this.angle); this.stage.handled = false; if (!this.angle) this.stage.swing(0.6, still()) }
  private async sew() {
    this.walker.reset(); this.walked = 0; if (this.pose) { this.walker.lean = 0; this.walker.update(0) } // cut and sewn on the straight figure
    const worn = this.worn, sim = await createJoltSim(this.fig, this.walker.matrices()); sim.setAir(this.air)
    this.sim?.dispose(); this.sim = sim; this.stage.clear(); this.shown.clear(); this.cloths.clear()
    worn.forEach(({ piece, made }, i) => { this.wear(i); this.cloths.set(piece.id, sim.addGarment(this.garment(piece, i), clothOf(made).fabric)) })
    if (this.pose) for (let k = 1; k <= 45; k++) { const t = k / 45; this.walker.lean = t * t * (3 - 2 * t); this.walker.update(0); sim.step(1 / 60, this.walker.matrices()) } // and then worn into the pose
  }
  /** Put a garment on the figure as it looks now. How it hangs is not touched. */
  private wear(i: number) {
    const w = this.worn[i]; if (!w) return
    const g = this.garment(w.piece, i), { shine, sheer } = clothOf(w.made), grain = !!g.pattern && w.made.colour !== 'drawing', as = grain ? 'glass' : 'cloth' // shortcut: a drawing's own colours are laid on flat from the front, print and all; give them the grain when a part can have its own cloth
    this.stage.wear(w.piece.id, g, { front: this.cloth(w, 'front', as), back: this.cloth(w, 'back', as), tile: grain ? tile(w.made) : undefined, shine, sheer }, i)
  }
  private marks(p: B.Piece, side: Side): Marks { return { ink: this.inks.get((side === 'back' && p.ink.back) || p.ink.front), paint: p.paint?.[side] ? this.inks.get(p.paint[side]) : undefined } }
  /** One side of a garment as a picture, kept until something in it changes. */
  private cloth({ piece: p, made: m }: Pick<Studio['worn'][number], 'piece' | 'made'>, side: Side, as: Parameters<typeof look>[2] = 'cloth') {
    const key = [as, (side === 'back' && p.ink.back) || p.ink.front, p.paint?.[side], m.cloth, m.colour, m.print, m.sketch, m.chosen].join('|')
    let c = this.dressed.get(key); if (!c) { c = look(this.marks(p, side), m, as); this.dressed.set(key, c); if (this.dressed.size > 24) this.dressed.delete(this.dressed.keys().next().value!) }
    return c
  }
  setGait(g: Gait) { this.gait = g }

  // --- time
  private frame = (now: number) => {
    requestAnimationFrame(this.frame)
    if (now > this.then) this.fps += (1000 / (now - this.then) - this.fps) * 0.03
    this.owed = Math.min(this.owed + (now - this.then) / 1000, 1 / 30); this.then = now // a slow machine shows slow motion, not a jump
    const marks = `${this.selected}${this.seams}`; if (marks !== this.marked) { this.marked = marks; this.stale = true }
    if (this.mode === 'page') { if (this.stale) { this.stale = false; this.paint(); this.hang(); this.stage.render() } return }
    let moved = false
    while (this.owed >= 1 / 60) { this.owed -= 1 / 60; this.tick(); moved = true }
    if (moved) this.place()
    this.stage.render()
  }
  /** One sixtieth of a second. */
  private tick() {
    const w = this.walker, on = this.mode === 'walk'; w.air = this.air
    if (on) w.play(this.gait)
    w.blend = Math.max(0, Math.min(1, w.blend + (on ? 1 : -1) / 60))
    w.stride = SPEED[this.gait] ? Math.min(...[...this.worn.entries()].map(([i, x]) => this.garment(x.piece, i).stride)) : 1
    w.speed = SPEED[this.gait] * w.stride
    this.walked += on ? w.speed * w.blend / 60 : 0
    w.heading = Math.max(0, this.walked - 1.4) / 1.3 // straight off the page, then round in front of it
    w.update(1 / 60)
    const t = performance.now(); this.sim?.step(1 / 60, w.matrices()); this.stepMs += (performance.now() - t - this.stepMs) * 0.05
  }
  private place() {
    const carry = this.walker.carry; for (const [id, c] of this.cloths) if (this.sim) this.stage.move(id, this.sim.positions(c), carry)
    this.stage.follow(this.walker.root.position); this.stage.show(true, true)
  }
  /** Run ahead without drawing. For tests and thumbnails. */
  advance(frames: number) { for (; frames > 0; frames--) this.tick(); this.place(); this.stage.render() }

  // --- the page
  layout(w: number, h: number, page: Rect) { this.rect = page; this.stage.layout(w, h, page); if (this.mode === 'page') this.stage.home(this.angle); this.touch() }
  private touch() { this.stand(); this.stale = true; this.drawn++ }
  private portrait() { this.stage.show(false, false); this.stage.render(); const r = this.rect, k = this.stage.renderer.getPixelRatio(), c = sheet(undefined, 200, 300), g = c.getContext('2d')!; g.globalCompositeOperation = 'multiply'; for (let i = 0; i < 5; i++) g.drawImage(this.stage.renderer.domElement, r.x * k, r.y * k, r.w * k, r.h * k, 0, 0, 200, 300); return c.toDataURL() /* inked over: a hairline vanishes at this size */ }
  /** What was drawn from another side shows as it hangs. It lies under the flat drawings, whatever the layers say. */
  private hang() {
    this.stage.home(this.angle); this.stage.show(true, false)
    const others = this.worn.filter((w) => !this.flat.includes(w)), gone = new Set(this.shown.keys())
    for (const w of others) {
      const p = w.piece, i = this.worn.indexOf(w), g = this.garment(p, i), key = [i, JSON.stringify([p.ink, p.paint, w.made, p.kind, p.edges, p.cut]), p.outlines[0][0]].join('|'); gone.delete(p.id)
      if (this.shown.get(p.id) === key) continue
      this.wear(i); this.stage.move(p.id, this.hung.get(g) ?? this.posing.worn(g, this.pose)); this.shown.set(p.id, key)
    }
    for (const id of gone) { this.stage.remove(id); this.shown.delete(id) }
  }
  private paint() {
    const g = this.overlay.getContext('2d')!; g.clearRect(0, 0, INK_W, INK_H)
    if (this.fitting) { // the figure of the page would only be in the way
      const d = first(B.pieceOf(this.book, this.fitting.piece)), o = shape(d.outlines); g.fillStyle = '#fff'; g.fillRect(0, 0, INK_W, INK_H); g.save(); g.clip(o)
      for (const id of [d.ink.front, d.paint?.front]) if (id && this.inks.has(id)) g.drawImage(this.inks.get(id)!, 0, 0)
      g.restore(); g.strokeStyle = 'rgba(36,48,94,.45)'; g.lineWidth = 2; g.stroke(o); return
    }
    const as = this.job === 'draw' ? 'drawing' : 'cloth'
    for (const w of this.flat) {
      const { piece, made } = w, o = shape(piece.outlines), on = this.stroke?.on?.piece === piece.id && this.stroke.on
      g.save(); if (this.towed && piece.id === this.selected) g.translate(...this.towed.by)
      g.save(); g.clip(o); if (as === 'cloth') g.globalAlpha = 1 - (clothOf(made).sheer ?? 0); g.drawImage(on ? look({ ...this.marks(piece, 'front'), [on.layer]: this.stroke!.s.result }, made, as) : this.cloth(w, 'front', as), 0, 0); g.restore()
      g.strokeStyle = 'rgba(36,48,94,.45)'; g.lineWidth = 2; g.stroke(o)
      if (piece.id === this.selected && !this.parting) this.paintSeams(g, piece)
      g.restore()
    }
    const loose = this.stroke && !this.stroke.on ? this.stroke.s.result : this.page?.loose && this.inks.get(this.page.loose)
    if (loose && this.stray && !this.stroke && !this.gap?.ends.length) { // a mark without ends: ring it, or a pale or tiny one cannot be found
      const c = sheet(loose), q = c.getContext('2d')!; q.globalCompositeOperation = 'source-in'; q.fillStyle = getComputedStyle(this.overlay).getPropertyValue('--pin').trim() || '#d6335c'; q.fillRect(0, 0, INK_W, INK_H)
      for (let a = 0; a < 16; a++) g.drawImage(c, Math.cos((a * Math.PI) / 8) * 9, Math.sin((a * Math.PI) / 8) * 9)
    }
    if (loose) g.drawImage(loose, 0, 0)
    if (loose && this.gap && !this.stroke) { // P20: dark thread with a white edge, a ring at each end
      const dark = getComputedStyle(this.overlay).getPropertyValue('--mark').trim() || '#24305e'; g.lineCap = 'round'
      for (const j of this.gap.joins) for (const [c, w] of [['#fff', 12], [dark, 6]] as const) { g.strokeStyle = c; g.lineWidth = w; g.setLineDash([0.1, 14]); g.stroke(path(j, false)) }
      g.setLineDash([]); g.fillStyle = '#fff'
      for (const [x, y] of this.gap.ends) for (const [c, w] of [['#fff', 13], [dark, 6]] as const) { g.beginPath(); g.arc(x, y, 14, 0, 7); g.strokeStyle = c; g.lineWidth = w; g.stroke(); if (c === dark) g.fill() }
    }
    if (this.parting) this.paintParts(g)
  }
  private paintSeams(g: CanvasRenderingContext2D, piece: B.Piece) {
    const pin = getComputedStyle(this.overlay).getPropertyValue('--pin').trim() || '#d6335c'
    g.strokeStyle = pin; g.lineCap = 'round'
    if (!this.seams) { g.setLineDash([10, 9]); g.lineWidth = 4; g.stroke(shape(piece.outlines)); g.setLineDash([]); return }
    for (const m of this.garment(piece, this.worn.findIndex((w) => w.piece === piece)).lines) { const q = m.outline.map(toInk)
    q.forEach((p, i) => { const n = q[(i + 1) % q.length]; if (m.edges[i] === 'open') { g.lineWidth = 9; g.stroke(path([p, n], false)) } else if (i % 2) { g.lineWidth = 4; g.stroke(path([p, n], false)) } }) }
  }
  /** A small picture of a page, or of one piece filling the frame. */
  thumb(what: { piece: string } | { page: string }, sketch = false): string {
    const one = 'piece' in what, page = one ? undefined : B.pageOf(this.book, what.page)
    const list = one ? [this.book.pages.flatMap((p) => p.worn).findLast((w) => w.piece === what.piece) ?? { ...PLAIN, piece: what.piece }] : sameSide(this.book, page!.worn)
    const key = `${sketch}|${one}|${page?.loose ?? ''}|` + list.map((w) => { const p = B.pieceOf(this.book, w.piece); return `${p.ink.front}${p.outlines.map((o) => o[0])}${JSON.stringify([w, p.paint])}` }).join('|'), had = this.thumbs.get(key); if (had) return had
    const c = sheet(undefined, 200, one ? 200 : 300), g = c.getContext('2d')!
    if (one) { const q = B.pieceOf(this.book, what.piece).outlines.flat().map(toInk), x = q.map((p) => p[0]), y = q.map((p) => p[1]), x0 = Math.min(...x), y0 = Math.min(...y), w = Math.max(...x) - x0, h = Math.max(...y) - y0, k = 184 / Math.max(w, h); g.translate(100 - (x0 + w / 2) * k, 100 - (y0 + h / 2) * k); g.scale(k, k) } else g.scale(200 / INK_W, 300 / INK_H)
    for (const w of list) { const p = B.pieceOf(this.book, w.piece), o = shape(p.outlines); g.save(); g.clip(o); g.drawImage(this.cloth({ piece: p, made: w }, 'front', w.chosen && !sketch ? 'cloth' : 'drawing'), 0, 0); g.restore(); g.strokeStyle = 'rgba(36,48,94,.45)'; g.lineWidth = 3; g.stroke(o) }
    if (page?.loose && this.inks.has(page.loose)) g.drawImage(this.inks.get(page.loose)!, 0, 0)
    if (this.thumbs.size > 300) this.thumbs.clear()
    const url = c.toDataURL(); this.thumbs.set(key, url); return url
  }
  /** What to read out when someone asks whether their device keeps up. */
  get speed() { return `${this.stepMs.toFixed(0)} ms of cloth a step, ${Math.min(120, this.fps).toFixed(0)} pictures a second` }

  // --- the pen. Returns whether the studio took the touch; if not, it is a turn of the figure.
  private at(x: number, y: number): Pt { return [((x - this.rect.x) / this.rect.w) * INK_W, ((y - this.rect.y) / this.rect.h) * INK_H] }
  private pick(x: number, y: number) { const { width, height } = this.stage.renderer.domElement.getBoundingClientRect(); return this.stage.pick((x / width) * 2 - 1, 1 - (y / height) * 2) }
  down(e: { x: number; y: number; pressure: number; id: number; stylus: boolean; finger?: boolean }): boolean {
    if (this.stroke) return true
    this.penned ||= e.stylus
    if (e.finger && this.penned && this.tool !== 'hand' && this.tool !== 'dropper') { this.stage.stopSwing(); this.stage.orbit.enabled = true; return this.mode === 'page' } // once there is a pen, fingers turn and palms do nothing
    this.stage.stopSwing()
    if (this.parting) { this.marking = { pointer: e.id, line: [this.at(e.x, e.y)] }; this.stale = true; return true }
    if (this.tool === 'dropper') {
      if (this.mode !== 'page') { this.tap = e; this.stage.orbit.enabled = true; return false } // a tap picks, a drag still turns
      if (!this.blank) { this.probe = undefined; this.tap = e; this.probeAt(e); return true }
      this.tool = this.brush
    }
    if (this.mode !== 'page') {
      const h = this.pick(e.x, e.y)
      if (this.tool === 'hand' || !h) { if (h) this.selected = h.piece; this.stage.orbit.enabled = true; return false }
      this.stage.orbit.enabled = false; this.onCloth(e, h); return true
    }
    const at = this.at(e.x, e.y), m = fromInk(at)
    if (this.tool === 'hand') {
      if (this.seams && this.selected) { this.flipSeam(m); return true }
      const hit = this.flat.findLast((w) => holds(w.piece, m)); this.selected = hit?.piece.id ?? this.pick(e.x, e.y)?.piece; this.towed = hit && { id: e.id, at, by: [0, 0] }
      this.stale = true; return true
    }
    const marks = MARKS.includes(this.tool), mine = this.current && this.flat.includes(this.current) ? this.current : undefined, touched = mine && holds(mine.piece, m) ? mine : this.flat.findLast((w) => holds(w.piece, m))
    if (marks && this.job === 'paint') {
      const w = mine ?? touched, h = w ? undefined : this.pick(e.x, e.y)
      if (w) this.begin(e, w.piece.paint?.front ? this.inks.get(w.piece.paint.front) : undefined, { piece: w.piece.id, side: 'front', layer: 'paint' }, at); else if (h) this.onCloth(e, h); else this.say('Paint goes on cloth. To draw a new garment, choose Draw.')
      return true
    }
    const rub = this.tool === 'eraser' && !this.page?.loose && touched // on paper the eraser rubs whatever is drawn there
    this.begin(e, rub ? this.inks.get(rub.piece.ink.front) : this.page?.loose ? this.inks.get(this.page.loose) : undefined, rub ? { piece: rub.piece.id, side: 'front', layer: 'ink' } : undefined, at); return true
  }
  private onCloth(e: { pressure: number; id: number; stylus: boolean }, h: NonNullable<ReturnType<Stage['pick']>>) {
    const p = B.pieceOf(this.book, h.piece); const was = p.paint?.[h.side]; this.begin(e, was ? this.inks.get(was) : undefined, { piece: h.piece, side: h.side, layer: 'paint' }, [h.uv[0] * INK_W, (1 - h.uv[1]) * INK_H], true)
  }
  /** Left and right match only from the front and the back, standing straight. */
  get even() { return !this.pose && Math.abs(Math.sin(this.angle)) < 0.05 }
  private begin(e: { pressure: number; id: number; stylus: boolean }, ink: HTMLCanvasElement | undefined, on: NonNullable<Studio['stroke']>['on'], at: Pt, cloth = false) {
    const kind = this.tool as BrushKind, brush: Brush = { kind, color: kind === 'scissors' ? '#d6335c' : this.color, size: this.sizes[kind] }
    this.stroke = { s: new Stroke(ink, brush, e.stylus, this.mirror && this.even && !cloth && kind !== 'scissors'), pointer: e.id, on, last: at, cloth }; this.extend(at, e.pressure)
  }
  private extend(at: Pt, pressure: number, done = false) {
    const k = this.stroke!; k.last = at; k.s.add([...at, pressure || 0.5], done); this.stale = true
    if (k.cloth && k.on) { const i = this.worn.findIndex((x) => x.piece.id === k.on!.piece), w = this.worn[i]; this.stage.repaint(k.on.piece, k.on.side, look({ ...this.marks(w.piece, k.on.side), paint: k.s.result }, w.made, this.garment(w.piece, i).pattern && w.made.colour !== 'drawing' ? 'glass' : 'cloth')) }
  }
  move(e: { x: number; y: number; pressure: number; id: number }) {
    if (this.tap) {
      if (this.tap.id !== e.id) return
      if (this.mode === 'page') this.probeAt(e); else if (Math.hypot(e.x - this.tap.x, e.y - this.tap.y) > 6) this.tap = undefined
      return
    }
    if (this.towed) { if (this.towed.id === e.id) { const [x, y] = this.at(e.x, e.y), { at } = this.towed; this.towed.by = [x - at[0], y - at[1]]; this.stale = true } return }
    if (this.marking) { if (this.marking.pointer === e.id) { this.marking.line.push(this.at(e.x, e.y)); this.stale = true } return }
    const k = this.stroke; if (!k || k.pointer !== e.id) return
    if (!k.cloth) return this.extend(this.at(e.x, e.y), e.pressure)
    const h = this.pick(e.x, e.y); if (!h || h.piece !== k.on!.piece || h.side !== k.on!.side) return
    this.extend([h.uv[0] * INK_W, (1 - h.uv[1]) * INK_H], e.pressure)
  }
  up() {
    if (this.tap) {
      const t = this.tap; this.tap = undefined
      if (this.mode !== 'page') {
        const [w, got] = this.onHanging(t); if (!w) return
        this.probe = got && { ...got, from: w }
      }
      this.adopt(); return
    }
    if (this.towed) { // let go off the page it is gone, on the page it is back where it is worn
      const { at, by } = this.towed, x = at[0] + by[0], y = at[1] + by[1]; this.towed = undefined; this.stale = true; if (Math.hypot(...by) < 8) this.slice = ''; if (x < 0 || y < 0 || x > INK_W || y > INK_H) void this.discard(); return
    }
    if (this.marking) { const { pick, marks } = this.parting!; this.parting = { pick, marks: [...marks, { name: pick, part: pick === 'skip' ? SKIP : rank(pick), line: this.marking.line.map(([x, y]): Pt => [x / 2, y / 2]) }] }; this.marking = undefined; this.shareOut(); return }
    const k = this.stroke; if (!k) return
    this.extend(k.last, 0.5, true); this.stroke = undefined; this.stage.orbit.enabled = true
    if (this.tool === 'scissors') { this.cut(k.s.line); this.touch(); return }
    if (this.tool === 'eraser' && (!k.on || k.on.layer === 'paint') && bare(halfSize(k.s.result))) {
      const p = k.on && B.pieceOf(this.book, k.on.piece); if (!k.on && this.page?.loose) { this.rubOut(); return }
      if (!p?.paint?.[k.on!.side]) { this.stale = true; if (p) this.say('Nothing is painted here yet. To rub out part of the drawing, choose Draw.'); return }
    }
    const id = this.addInk(k.s.result), open = this.stray
    if (!k.on) { this.commit(B.editPage(this.book, this.pageId, { loose: id })); if (open) this.gather(); return } // it was waiting to be closed: look at once
    const p = B.pieceOf(this.book, k.on.piece); this.commit(k.on.layer === 'paint' ? B.editPiece(this.book, p.id, { paint: { ...p.paint, [k.on.side]: id } }) : this.refill(B.editPiece(this.book, p.id, { ink: { ...p.ink, front: id } }), p.id))
    if (this.mode !== 'page') this.wear(this.worn.findIndex((x) => x.piece.id === p.id))
  }

  // --- taking it with you
  picture(): Promise<Blob> {
    const src = this.stage.renderer.domElement, c = sheet(undefined, src.width, src.height), g = c.getContext('2d')!, k = this.stage.renderer.getPixelRatio()
    if (this.mode === 'page') { this.selected = undefined; this.paint(); this.hang() }
    this.stage.render(); g.drawImage(src, 0, 0); if (this.mode === 'page') g.drawImage(this.overlay, this.rect.x * k, this.rect.y * k, this.rect.w * k, this.rect.h * k)
    return new Promise((r) => c.toBlob((b) => r(b!), 'image/png'))
  }
  async model(): Promise<Blob> { if (this.mode === 'page') await this.setMode('turn'); if (this.mode === 'page') throw new Error('There is nothing to export yet.'); const { toGlb } = await import('../adapters/export-glb.ts'); return toGlb(this.stage.outfit((id, side) => this.cloth(this.worn.find((w) => w.piece.id === id)!, side))) }
}
