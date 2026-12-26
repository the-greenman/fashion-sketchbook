import type { Body } from '../adapters/figure-gltf.ts'
import { snapshot } from '../adapters/figure-gltf.ts'
import { createJoltSim } from '../adapters/sim-jolt.ts'
import { Walker } from '../adapters/walker.ts'
import * as B from '../core/book.ts'
import type { Brush, BrushKind } from '../core/brush.ts'
import type { Figure } from '../core/figure.ts'
import { buildGarment, type Edge, type GarmentMesh } from '../core/garment.ts'
import { dist, inside, resample, type Pt } from '../core/geom.ts'
import { findRegions, touched } from '../core/photo.ts'
import { jointsOf } from '../core/register.ts'
import type { ClothSim } from '../core/sim.ts'
import type { BookStore } from '../core/store.ts'
import { cloth, fromHalf, fromInk, halfSize, INK_H, INK_W, path, sheet, Stroke, toInk } from '../stage/ink.ts'
import { Stage } from '../stage/stage.ts'

export type Mode = 'page' | 'turn' | 'walk'
export type Tool = BrushKind | 'hand'
export type Side = 'front' | 'back'
export const GAITS = { stroll: 'Stroll', walk: 'Catwalk', idle: 'Stand', dance: 'Dance' } as const
export type Gait = keyof typeof GAITS
const SPEED: Record<Gait, number> = { stroll: 1.1, walk: 1.25, idle: 0, dance: 0 }

interface Moment { book: B.Book; page: string }
interface Rect { x: number; y: number; w: number; h: number }

/** Everything the sketchbook does, with no markup: tools, pages, sewing, waking up. Screens read its state and call its verbs. */
export class Studio {
  book = $state.raw<B.Book>(B.emptyBook())
  pageId = $state('')
  mode = $state<Mode>('page')
  tool = $state<Tool>('pen')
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
  croquis = $state('')
  /** rolling cost of one cloth step, for the bench */
  stepMs = 0

  page = $derived(this.book.pages.find((p) => p.id === this.pageId))
  worn = $derived((this.page?.worn ?? []).map((w) => ({ piece: B.pieceOf(this.book, w.piece), material: B.materialOf(this.book, w.material), finish: w.finish ?? 'drawn' })))
  current = $derived(this.worn.find((w) => w.piece.id === this.selected))

  private stage: Stage
  private walker: Walker
  private body: Body
  private fig: Figure
  private sim?: ClothSim
  private cloths = new Map<string, number>()
  private inks = new Map<string, HTMLCanvasElement>()
  private dressed = new Map<string, HTMLCanvasElement>()
  private sewn = new WeakMap<Pt[], { key: string; g: GarmentMesh }>()
  private past: Moment[] = []
  private overlay: HTMLCanvasElement
  private store: BookStore
  private rect: Rect = { x: 0, y: 0, w: 1, h: 1 }
  private stroke?: { s: Stroke; pointer: number; on?: { piece: string; side: Side }; last: Pt }
  private drag?: { from: Pt; by: Pt }
  private walked = 0
  private owed = 0
  private then = 0
  private stale = true
  private hush = 0
  private marked = ''
  private penned = false
  private saving = 0

  constructor(canvas: HTMLCanvasElement, overlay: HTMLCanvasElement, body: Body, store: BookStore) {
    this.overlay = overlay; this.body = body; this.store = store
    this.stage = new Stage(canvas, body); this.walker = new Walker(body); this.walker.update(0); this.fig = snapshot(body)
    overlay.width = INK_W; overlay.height = INK_H
  }

  async open(book?: B.Book) {
    this.book = book ?? (await this.store.load()) ?? B.emptyBook()
    await Promise.all([...B.inkIds(this.book)].map(async (id) => { const b = this.inks.has(id) ? undefined : await this.store.getInk(id); if (b) this.inks.set(id, sheet(await createImageBitmap(b))) }))
    this.pageId = this.book.pages.at(-1)!.id; this.past = []; this.undoable = 0
    this.croquis = this.portrait(); this.touch()
    requestAnimationFrame(this.frame)
  }

  // --- changing the book: every change is a new Book, so undo is a list of old ones
  private commit(book: B.Book, page = this.pageId) {
    this.past.push({ book: this.book, page: this.pageId }); if (this.past.length > 20) this.past.shift()
    this.undoable = this.past.length; this.book = book; this.pageId = page; this.touch(); this.save()
  }
  undo() {
    const m = this.past.pop(); if (!m) return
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

  newPage() { this.selected = undefined; const p = { id: B.newId(), name: `Page ${this.book.pages.length + 1}`, worn: [] }; void this.setMode('page'); this.commit(B.addPage(this.book, p), p.id) }
  async turnTo(id: string) { this.selected = undefined; this.pageId = id; this.touch(); if (this.mode !== 'page') await this.sew() }
  rename(name: string) { if (name.trim()) this.commit(B.editPage(this.book, this.pageId, { name: name.trim() })) }

  /** Copy a part of any drawing onto this page. */
  async pull(piece: string) {
    const src = this.book.pages.flatMap((p) => p.worn).findLast((w) => w.piece === piece)?.material ?? B.BARE, id = B.newId()
    this.commit(B.clonePiece(this.book, this.pageId, piece, src, id)); this.selected = id
    this.say(`Copied ${B.pieceOf(this.book, piece).name.toLowerCase()} onto this page.`)
    if (this.mode !== 'page') await this.sew()
  }
  async dress(change: { material?: string; finish?: B.Finish }) { if (!this.selected) return; this.commit(B.dress(this.book, this.pageId, this.selected, change)); if (this.mode !== 'page') await this.sew() }
  async relayer(by: 1 | -1) { if (!this.selected) return; this.commit(B.relayer(this.book, this.pageId, this.selected, by)); if (this.mode !== 'page') await this.sew() }
  async takeOff() { if (!this.selected) return; const id = this.selected; this.selected = undefined; this.commit(B.takeOff(this.book, this.pageId, id)); if (this.mode !== 'page') await this.sew() }
  renamePiece(name: string) { if (this.selected && name.trim()) this.commit(B.editPiece(this.book, this.selected, { name: name.trim() })) }

  get joints() { return jointsOf(this.fig) }
  /** Garments lifted from a photo become a new page. */
  addPhoto(parts: { outline: Pt[]; ink: HTMLCanvasElement }[]) {
    const p: B.Page = { id: B.newId(), name: `Page ${this.book.pages.length + 1}`, worn: [] }
    let b = B.addPage(this.book, p)
    for (const x of parts) b = B.addPiece(b, p.id, this.newPiece(b, x.outline, this.addInk(x.ink)), B.BARE)
    this.selected = undefined; this.commit(b, p.id); void this.setMode('page')
  }
  /** Name a new piece by where it sits, so the drawer reads like a wardrobe. */
  private nameFor(b: B.Book, outline: Pt[]) {
    const y = outline.map((p) => p[1]), top = Math.max(...y), low = Math.min(...y), at = (n: string) => this.fig.bones.find((x) => x.name === n)!.a[1]
    const kind = top > at('neck_01') + 0.1 && low > at('spine_03') ? 'Hat' : top < at('calf_l') ? 'Shoes' : low > at('thigh_l') - 0.12 ? 'Top' : top > at('spine_03') ? 'Dress' : 'Skirt'
    return `${kind} ${b.pieces.filter((p) => p.name.startsWith(kind)).length + 1}`
  }
  private newPiece(b: B.Book, outline: Pt[], ink: string): B.Piece { return { id: B.newId(), name: this.nameFor(b, outline), outline, ink: { front: ink } } }

  // --- from ink to pieces
  /** Closed shapes in loose ink become pieces. Small marks on top of a piece become part of it. */
  gather() {
    const loose = this.page?.loose && this.inks.get(this.page.loose); if (!loose) return
    const half = halfSize(loose)
    const find = (close: number) => findRegions(touched(half), half.width, half.height, { close, threshold: 0.35, fill: true })
    // a hand-drawn line often stops just short of closing: bridge wider gaps if that encloses far more
    const all = (r: { area: number }[]) => r.reduce((s, x) => s + x.area, 0), tight = find(0.007), wide = find(0.02)
    const found = (all(wide) > all(tight) * 1.6 ? wide : tight).map((r) => resample(r.outline.map(fromHalf), 0.012))
    const size = (o: Pt[]) => { const x = o.map((p) => p[0]), y = o.map((p) => p[1]); return (Math.max(...x) - Math.min(...x)) * (Math.max(...y) - Math.min(...y)) }
    let b = this.book, used = false
    const host = (o: Pt[]) => this.worn.findLast((w) => o.every((p) => inside(w.piece.outline, ...p)) && size(o) < size(w.piece.outline) * 0.3)
    for (const o of found) if (!host(o)) { b = B.addPiece(b, this.pageId, this.newPiece(b, o, this.page!.loose!), B.BARE); used = true }
    if (!used) for (const w of this.worn) { // nothing new: it was detail
      const c = sheet(this.inks.get(w.piece.ink.front)), g = c.getContext('2d')!; g.clip(path(w.piece.outline.map(toInk))); g.drawImage(loose, 0, 0)
      b = B.editPiece(b, w.piece.id, { ink: { ...w.piece.ink, front: this.addInk(c) } }); used = true
    }
    if (!used) { this.say('That line is not closed yet. Join its ends and it becomes cloth.'); return }
    this.commit(B.editPage(b, this.pageId, { loose: undefined }))
  }
  private cut(line: Pt[]) {
    const target = this.current ?? this.worn.findLast((w) => line.some((p) => inside(w.piece.outline, ...fromInk(p)))); if (!target) { this.say('Draw the cut across a piece.'); return }
    const c = sheet(undefined, INK_W / 2, INK_H / 2), g = c.getContext('2d')!; g.scale(0.5, 0.5)
    g.fill(path(target.piece.outline.map(toInk))); g.globalCompositeOperation = 'destination-out'; g.lineWidth = 5; g.stroke(path(line, false))
    const parts = findRegions(touched(halfSize(c)), INK_W / 2, INK_H / 2, { close: 0, threshold: 0.5, minArea: 0.001 }).map((r) => resample(r.outline.map(fromHalf), 0.012))
    if (parts.length < 2) { this.say('The cut has to go right across, from edge to edge.'); return }
    this.commit(B.splitPiece(this.book, this.pageId, target.piece.id, parts.map((outline) => ({ outline, name: this.nameFor(this.book, outline) })))); this.selected = undefined; this.tool = 'hand'
    this.say(`Cut into ${parts.length}. Each part is now its own piece.`)
  }
  garment(piece: B.Piece, layer: number): GarmentMesh {
    const key = `${layer}|${JSON.stringify(piece.edges ?? [])}`, had = this.sewn.get(piece.outline); if (had?.key === key) return had.g
    const g = buildGarment(piece.outline, this.fig, { edges: piece.edges, layer }); this.sewn.set(piece.outline, { key, g }); return g
  }
  /** Flip the seam under the pen between sewn and open. */
  private flipSeam(at: Pt) {
    const w = this.current; if (!w) return
    const g = this.garment(w.piece, this.worn.indexOf(w)), n = g.outline.length
    let i = 0; g.outline.forEach((p, k) => { if (dist(p, at) < dist(g.outline[i], at)) i = k })
    if (dist(g.outline[i], at) > 0.06) return
    const was = g.edges[i], is: Edge = was === 'seam' ? 'open' : 'seam', run = [i]
    for (const d of [1, -1]) for (let k = 1; k < n / 2 && g.edges[(i + d * k + n) % n] === was; k++) run.push((i + d * k + n) % n)
    const mine = run.map((k) => ({ at: g.outline[k], is }))
    this.commit(B.editPiece(this.book, w.piece.id, { edges: [...(w.piece.edges ?? []).filter((e) => !mine.some((m) => dist(m.at, e.at) < 0.02)), ...mine] }))
  }

  // --- off the page
  async setMode(mode: Mode) {
    if (mode === this.mode) return
    if (this.mode === 'page') {
      this.busy = 'Sewing'; await new Promise((r) => setTimeout(r, 30)) // let the word appear first; shortcut: sewing blocks the page for up to half a second a piece, move to a worker when outfits pass five pieces
      this.gather(); this.seams = false
      if (!this.worn.length) { this.busy = ''; if (!this.says) this.say('Draw a garment on the figure first.'); return }
      if (this.tool === 'scissors') this.tool = 'hand'
      this.mode = mode; await this.sew(); this.busy = ''
      this.stage.swing(mode === 'turn' ? 0.6 : 0.35, matchMedia('(prefers-reduced-motion: reduce)').matches)
    } else if (mode === 'page') { this.walker.reset(); this.walked = 0; this.stage.home(); this.stage.clear(); this.sim?.dispose(); this.sim = undefined }
    this.mode = mode; this.touch()
  }
  private async sew() {
    this.walker.reset(); this.walked = 0
    const worn = this.worn, sim = await createJoltSim(this.fig, this.walker.matrices())
    this.sim?.dispose(); this.sim = sim; this.stage.clear(); this.cloths.clear()
    worn.forEach(({ piece, material, finish }, i) => {
      const g = this.garment(piece, i)
      this.stage.wear(piece.id, g, { front: this.cloth(piece, material, 'front', finish), back: this.cloth(piece, material, 'back', finish) }, i)
      this.cloths.set(piece.id, sim.addGarment(g, material.fabric))
    })
  }
  /** Material plus ink, kept until either changes. */
  private cloth(p: B.Piece, m: B.Material, side: Side, finish: B.Finish = 'drawn') {
    const ink = (side === 'back' && p.ink.back) || p.ink.front, key = `${ink}|${m.id}|${finish}`
    let c = this.dressed.get(key); if (!c) { c = cloth(this.inks.get(ink), m, finish); this.dressed.set(key, c); if (this.dressed.size > 24) this.dressed.delete(this.dressed.keys().next().value!) }
    return c
  }
  setGait(g: Gait) { this.gait = g }

  // --- time
  private frame = (now: number) => {
    requestAnimationFrame(this.frame)
    this.owed = Math.min(this.owed + (now - this.then) / 1000, 1 / 30); this.then = now // a slow machine shows slow motion, not a jump
    const marks = `${this.selected}${this.seams}`; if (marks !== this.marked) { this.marked = marks; this.stale = true }
    if (this.mode === 'page') { if (this.stale) { this.stale = false; this.paint(); this.stage.show(false, false); this.stage.render() } return }
    let moved = false
    while (this.owed >= 1 / 60) { this.owed -= 1 / 60; this.tick(); moved = true }
    if (moved) this.pose()
    this.stage.render()
  }
  /** One sixtieth of a second. */
  private tick() {
    const w = this.walker, on = this.mode === 'walk'
    if (on) w.play(this.gait)
    w.blend = Math.max(0, Math.min(1, w.blend + (on ? 1 : -1) / 60))
    w.stride = SPEED[this.gait] ? Math.min(...[...this.worn.entries()].map(([i, x]) => this.garment(x.piece, i).stride)) : 1
    w.speed = SPEED[this.gait] * w.stride
    this.walked += on ? w.speed * w.blend / 60 : 0
    w.heading = Math.max(0, this.walked - 1.4) / 1.3 // straight off the page, then round in front of it
    w.update(1 / 60)
    const t = performance.now(); this.sim?.step(1 / 60, w.matrices()); this.stepMs += (performance.now() - t - this.stepMs) * 0.05
  }
  private pose() {
    for (const [id, c] of this.cloths) if (this.sim) this.stage.move(id, this.sim.positions(c))
    this.stage.follow(this.walker.root.position); this.stage.show(true, true)
  }
  /** Run ahead without drawing. For tests and thumbnails. */
  advance(frames: number) { for (; frames > 0; frames--) this.tick(); this.pose(); this.stage.render() }

  // --- the page
  layout(w: number, h: number, page: Rect) { this.rect = page; this.stage.layout(w, h, page); if (this.mode === 'page') this.stage.home(); this.touch() }
  private touch() { this.stale = true; this.drawn++ }
  private portrait() { this.stage.show(false, false); this.stage.render(); const r = this.rect, k = this.stage.renderer.getPixelRatio(), c = sheet(undefined, 200, 300); c.getContext('2d')!.drawImage(this.stage.renderer.domElement, r.x * k, r.y * k, r.w * k, r.h * k, 0, 0, 200, 300); return c.toDataURL() }
  private paint() {
    const g = this.overlay.getContext('2d')!; g.clearRect(0, 0, INK_W, INK_H)
    for (const { piece, material, finish } of this.worn) {
      const o = path(piece.outline.map(toInk)), live = this.stroke?.on?.piece === piece.id && this.stroke.s.result
      g.save(); if (this.drag && piece.id === this.selected) g.translate(...this.drag.by)
      g.save(); g.clip(o); g.drawImage(live ? cloth(live, material) : this.cloth(piece, material, 'front', finish), 0, 0); g.restore()
      g.strokeStyle = 'rgba(36,48,94,.45)'; g.lineWidth = 2; g.stroke(o)
      if (piece.id === this.selected) this.paintSeams(g, piece)
      g.restore()
    }
    const loose = this.stroke && !this.stroke.on ? this.stroke.s.result : this.page?.loose && this.inks.get(this.page.loose)
    if (loose) g.drawImage(loose, 0, 0)
  }
  private paintSeams(g: CanvasRenderingContext2D, piece: B.Piece) {
    const pin = getComputedStyle(this.overlay).getPropertyValue('--pin').trim() || '#d6335c'
    g.strokeStyle = pin; g.lineCap = 'round'
    if (!this.seams) { g.setLineDash([10, 9]); g.lineWidth = 4; g.stroke(path(piece.outline.map(toInk))); g.setLineDash([]); return }
    const m = this.garment(piece, this.worn.findIndex((w) => w.piece === piece)), q = m.outline.map(toInk)
    q.forEach((p, i) => { const n = q[(i + 1) % q.length]; if (m.edges[i] === 'open') { g.lineWidth = 9; g.stroke(path([p, n], false)) } else if (i % 2) { g.lineWidth = 4; g.stroke(path([p, n], false)) } })
  }
  /** A small picture of one piece, or of a page. */
  thumb(what: { piece: string } | { page: string }): string {
    const c = sheet(undefined, 200, 300), g = c.getContext('2d')!; g.scale(200 / INK_W, 300 / INK_H)
    const list = 'piece' in what ? [{ piece: what.piece, material: this.book.pages.flatMap((p) => p.worn).findLast((w) => w.piece === what.piece)?.material ?? B.BARE, finish: undefined }] : B.pageOf(this.book, what.page).worn
    for (const w of list) { const p = B.pieceOf(this.book, w.piece); g.save(); g.clip(path(p.outline.map(toInk))); g.drawImage(this.cloth(p, B.materialOf(this.book, w.material), 'front', w.finish), 0, 0); g.restore() }
    const loose = 'page' in what && B.pageOf(this.book, what.page).loose
    if (loose && this.inks.has(loose)) g.drawImage(this.inks.get(loose)!, 0, 0)
    return c.toDataURL()
  }

  // --- the pen. Returns whether the studio took the touch; if not, it is a turn of the figure.
  private at(x: number, y: number): Pt { return [((x - this.rect.x) / this.rect.w) * INK_W, ((y - this.rect.y) / this.rect.h) * INK_H] }
  private pick(x: number, y: number) { const { width, height } = this.stage.renderer.domElement.getBoundingClientRect(); return this.stage.pick((x / width) * 2 - 1, 1 - (y / height) * 2) }
  down(e: { x: number; y: number; pressure: number; id: number; stylus: boolean; finger?: boolean }): boolean {
    if (this.stroke) return true
    this.penned ||= e.stylus
    if (e.finger && this.penned && this.tool !== 'hand') { this.stage.stopSwing(); this.stage.orbit.enabled = true; return this.mode === 'page' } // once there is a pen, fingers turn and palms do nothing
    this.stage.stopSwing()
    if (this.mode !== 'page') {
      const h = this.pick(e.x, e.y)
      if (this.tool === 'hand' || !h) { if (h) this.selected = h.piece; this.stage.orbit.enabled = true; return false }
      const p = B.pieceOf(this.book, h.piece), ink = this.inks.get((h.side === 'back' && p.ink.back) || p.ink.front)
      this.stage.orbit.enabled = false; this.begin(e, ink, { piece: h.piece, side: h.side }, [h.uv[0] * INK_W, (1 - h.uv[1]) * INK_H]); return true
    }
    const at = this.at(e.x, e.y), m = fromInk(at)
    if (this.tool === 'hand') {
      if (this.seams && this.selected) { this.flipSeam(m); return true }
      const hit = this.worn.findLast((w) => inside(w.piece.outline, ...m)); this.selected = hit?.piece.id
      if (hit) this.drag = { from: at, by: [0, 0] }
      this.stale = true; return true
    }
    const on = this.tool !== 'scissors' && this.current ? { piece: this.current.piece.id, side: 'front' as const } : undefined
    const base = this.tool === 'scissors' ? this.page?.loose : on ? this.current!.piece.ink.front : this.page?.loose
    this.begin(e, base ? this.inks.get(base) : undefined, on, at); return true
  }
  private begin(e: { pressure: number; id: number; stylus: boolean }, ink: HTMLCanvasElement | undefined, on: { piece: string; side: Side } | undefined, at: Pt) {
    const kind = this.tool as BrushKind, brush: Brush = { kind, color: kind === 'scissors' ? '#d6335c' : this.color, size: this.sizes[kind] }
    this.stroke = { s: new Stroke(ink, brush, e.stylus, this.mirror && this.mode === 'page' && kind !== 'scissors'), pointer: e.id, on, last: at }; this.extend(at, e.pressure)
  }
  private extend(at: Pt, pressure: number, done = false) {
    const k = this.stroke!; k.last = at; k.s.add([...at, pressure || 0.5], done); this.stale = true
    if (this.mode !== 'page' && k.on) this.stage.repaint(k.on.piece, k.on.side, cloth(k.s.result, this.worn.find((w) => w.piece.id === k.on!.piece)!.material))
  }
  move(e: { x: number; y: number; pressure: number; id: number }) {
    if (this.drag) { const at = this.at(e.x, e.y); this.drag.by = [at[0] - this.drag.from[0], at[1] - this.drag.from[1]]; this.stale = true; return }
    const k = this.stroke; if (!k || k.pointer !== e.id) return
    if (this.mode === 'page') return this.extend(this.at(e.x, e.y), e.pressure)
    const h = this.pick(e.x, e.y); if (!h || h.piece !== k.on!.piece || h.side !== k.on!.side) return
    this.extend([h.uv[0] * INK_W, (1 - h.uv[1]) * INK_H], e.pressure)
  }
  up() {
    if (this.drag) {
      const [dx, dy] = this.drag.by, w = this.current; this.drag = undefined
      if (w && Math.hypot(dx, dy) > 12) {
        const c = sheet(); c.getContext('2d')!.drawImage(this.inks.get(w.piece.ink.front)!, dx, dy)
        this.commit(B.editPiece(this.book, w.piece.id, { outline: w.piece.outline.map((p) => { const q = toInk(p); return fromInk([q[0] + dx, q[1] + dy]) }), ink: { front: this.addInk(c) } }))
      }
      this.stale = true; return
    }
    const k = this.stroke; if (!k) return
    this.extend(k.last, 0.5, true); this.stroke = undefined; this.stage.orbit.enabled = true
    if (this.tool === 'scissors') { this.cut(k.s.line); this.touch(); return }
    const id = this.addInk(k.s.result)
    if (!k.on) this.commit(B.editPage(this.book, this.pageId, { loose: id }))
    else { const p = B.pieceOf(this.book, k.on.piece); this.commit(B.editPiece(this.book, p.id, { ink: k.on.side === 'back' ? { ...p.ink, back: id } : { front: id, back: p.ink.back ?? (this.mode === 'page' ? undefined : p.ink.front) } }))
      const w = this.worn.find((x) => x.piece.id === p.id)!; if (this.mode !== 'page') this.stage.repaint(p.id, k.on.side, this.cloth(w.piece, w.material, k.on.side, w.finish))
      if (w.finish !== 'drawn') this.say(`Your line is kept, but this cloth is set to ${w.finish}. Choose Pencil to see it.`) }
  }

  // --- taking it with you
  picture(): Promise<Blob> {
    const src = this.stage.renderer.domElement, c = sheet(undefined, src.width, src.height), g = c.getContext('2d')!, k = this.stage.renderer.getPixelRatio()
    if (this.mode === 'page') { this.selected = undefined; this.paint() }
    this.stage.render(); g.drawImage(src, 0, 0); if (this.mode === 'page') g.drawImage(this.overlay, this.rect.x * k, this.rect.y * k, this.rect.w * k, this.rect.h * k)
    return new Promise((r) => c.toBlob((b) => r(b!), 'image/png'))
  }
  async model(): Promise<Blob> { if (this.mode === 'page') await this.setMode('turn'); if (this.mode === 'page') throw new Error('There is nothing to export yet.'); const { toGlb } = await import('../adapters/export-glb.ts'); return toGlb(this.stage.outfit) }
}
