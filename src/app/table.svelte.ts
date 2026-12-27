import { pagePose, snapshot, type Body } from '../adapters/figure-gltf.ts'
import { createJoltSim } from '../adapters/sim-jolt.ts'
import { Walker } from '../adapters/walker.ts'
import type { Brush, Sample } from '../core/brush.ts'
import { clothOf, PLAIN, type Made } from '../core/cloth.ts'
import { backOf, flip, frontOf, lay, ownRun, pinned, pull, pullBack, type Edge, type Own } from '../core/edge.ts'
import type { Figure } from '../core/figure.ts'
import type { GarmentMesh } from '../core/garment.ts'
import { area, resample, type Pt } from '../core/geom.ts'
import { guessKind, kindName, rank, type Kind } from '../core/kind.ts'
import { Mould } from '../core/mould.ts'
import { noPattern, tailor } from '../core/pattern.ts'
import { silhouette, touched } from '../core/photo.ts'
import { highlighted } from '../core/pick.ts'
import { jointsOf } from '../core/register.ts'
import type { ClothSim } from '../core/sim.ts'
import { mainColour } from '../core/smooth.ts'
import { fromHalf, fromInk, halfSize, INK_H, INK_W, look, path, sheet, Stroke, tile, toInk } from '../stage/ink.ts'
import { Stage } from '../stage/stage.ts'

/** Where you are. Sketch and tracing are on the wooden table, pattern and figure on the cutting mat. `pick` is tracing paper laid down, before a garment is chosen. */
export type Place = 'sketch' | 'pick' | 'trace' | 'pattern' | 'figure'
export type Tool = 'pen' | 'crayon' | 'eraser'; export type Side = 'front' | 'back'
type C = HTMLCanvasElement
/** A sheet of paper with a whole outfit sketched on it. */
export interface Sheet { id: string; name: string; ink: C; /** the pen's lines alone: they part one garment from the next */ lines: C }
/** One try at a garment, on its own sheet of tracing paper. */
export interface Try { id: string; n: number; edge: Edge; ink: { front: C; back: C } }
/** A pattern: the edge it was cut to, which can be refined, and the try it came from. */
export interface Cut { kind: Kind; edge: Edge; /** the try's edge when it was cut */ of: Edge; from: number }
export interface Garment { id: string; name: string; kind: Kind; sheet: string; tries: Try[]; made: Made; cut?: Cut; was?: Cut; worn: boolean; /** from the skin out */ layer: number }
export interface View { x: number; y: number; w: number; h: number }
const id = () => Math.random().toString(36).slice(2, 8), KINDS: Kind[] = ['top', 'skirt', 'dress'], FULL: View = { x: 0, y: 0, w: INK_W, h: INK_H }, MAT: Place[] = ['pattern', 'figure']

/** The sketchbook: its sheets, what is being worked on, and the figure that wears it. No markup. */
export class Table {
  place = $state<Place>('sketch'); tool = $state<Tool>('pen'); side = $state<Side>('front'); color = $state('#24305e'); size = $state({ pen: 7, crayon: 34, eraser: 40 })
  sheets = $state.raw<Sheet[]>([]); sheet = $state(''); garments = $state.raw<Garment[]>([]); garment = $state(''); attempt = $state('')
  /** the shape the highlighter found, not yet a garment */
  found = $state.raw<{ outline: Pt[]; kind: Kind }>(); through = $state(35); /** the edge while a pin is being moved */ moving = $state.raw<Edge>(); /** a line just drawn that could be the edge */ offer = $state.raw<Edge>()
  /** the part of the page a pattern sheet shows */
  view = $state.raw<View>(FULL); walking = $state(false); air = $state(0); says = $state(''); fetching = $state(false); busy = $state(''); undoable = $state(0); drawn = $state(0); live = $state.raw<Pt[]>([])
  readonly fig: Figure; readonly body: Pt[]
  private past: (() => void)[] = []; private stroke?: Stroke; private line: Pt[] = []; private held?: string; private glow = sheet()
  private stage: Stage; private canvas: C; private walker: Walker; private mould: Mould; private sim?: ClothSim; private cloths = new Map<string, number>(); private meshes = new Map<string, GarmentMesh>(); private owed = 0; private then = 0; private job = 0; private sewing = 0
  constructor(canvas: C, bodyIn: Body) {
    pagePose(bodyIn); this.canvas = canvas; this.stage = new Stage(canvas, bodyIn); this.stage.stand(false); this.stage.noPage()
    this.walker = new Walker(bodyIn); this.walker.update(0); this.fig = snapshot(bodyIn); this.mould = new Mould(this.fig); this.body = silhouette(this.fig)
    const s = sampleSheet(); this.sheets = [s]; this.sheet = s.id; requestAnimationFrame(this.frame)
  }
  get page() { return this.sheets.find((s) => s.id === this.sheet)! }
  get now() { return this.garments.find((g) => g.id === this.garment) }
  get tr() { return this.now?.tries.find((t) => t.id === this.attempt) }
  get mat() { return MAT.includes(this.place) }
  /** the garments of the outfit on the table */
  get outfit() { return this.garments.filter((g) => g.sheet === this.sheet) }
  /** the edge being worked on: a try's on tracing paper, the pattern's own on the mat */
  private get base() { return this.place === 'pattern' ? this.now?.cut?.edge : this.tr?.edge }
  get shape() { return this.moving ?? this.base }
  /** the edge on the side in front of you, as seen on it */
  get edge() { const e = this.shape; return e && (this.side === 'front' ? frontOf(e) : flip(backOf(e))) }
  /** The pins you can see. From behind, those it shares with the front are sewn down. */
  get pins(): { id: string; at: Pt; free: boolean; half: 'right' | 'left' }[] {
    const e = this.shape; if (!e) return []; const back = this.side === 'back'
    return (['right', 'left'] as const).flatMap((half) => e[half].pins.flatMap(({ id, p }) => { const own = id === 'mid' || id === 'low'; if (own && half === 'left') return []; if (id === 'out' && narrow(e[half])) return []; const q = back && own ? ownRun(e, id as Own)[0] : p, m = half === 'left' ? -1 : 1; return [{ id, half, free: !back || own, at: [q[0] * m * (back ? -1 : 1), q[1]] as Pt }] }))
  }
  /** which sheet in the piles is in front of you */
  get here() { return this.place === 'figure' ? 'f' : this.place === 'pattern' ? 'c' + this.garment : this.place === 'trace' ? 't' + this.attempt : 'p' + this.sheet }
  say(t: string) { this.says = t; clearTimeout(this.job); this.job = window.setTimeout(() => (this.says = ''), 5000) }
  go(p: Place) {
    this.walking = false; this.offer = undefined; this.live = []; if (p !== this.place) { this.past = []; this.undoable = 0 } if (p === 'sketch' || p === 'pick') this.wipe()
    this.view = p === 'pattern' ? this.around(this.now!.cut!.edge) : FULL; this.place = p; this.drawn++; if (this.mat) void this.sew()
  }
  /** Pull a sheet out of the piles. */
  goto(here: string) {
    const k = here[0], x = here.slice(1)
    if (k === 'f') return this.go('figure')
    if (k === 'p') return this.turn(x)
    if (k === 'c') return this.toPattern(x)
    const g = this.garments.find((g) => g.tries.some((t) => t.id === x)); if (g) this.open(g.id, x)
  }

  // --- sheets
  add(ink = sheet(), lines = sheet()) { const n = this.sheets.length + 1, s = { id: id(), name: `Outfit ${n}`, ink, lines }; this.sheets = [...this.sheets, s]; this.turn(s.id) }
  turn(to: string) { this.sheet = to; this.garment = ''; this.go('sketch') }
  wipe() { this.found = undefined; this.glow = sheet(); this.drawn++ }
  /** A photo of a notebook page, already stood on our figure, becomes a sheet of paper. Each drawing's outline parts it from the next. */
  addPhoto(parts: { outline: Pt[]; ink: C }[]) {
    const ink = sheet(), lines = sheet(), a = ink.getContext('2d')!, b = lines.getContext('2d')!; b.lineWidth = 6
    for (const p of parts) { a.drawImage(p.ink, 0, 0); b.stroke(path(p.outline.map(toInk))) } this.add(ink, lines)
  }
  /** what a photo is stood on */
  get still() { return { outline: this.body, joints: jointsOf({ bones: this.fig.bones }) } }

  // --- the pen
  private target(): { get: () => C; set: (c: C) => void } {
    if (this.place === 'sketch') { const s = this.page; return { get: () => s.ink, set: (c) => (s.ink = c) } }
    const t = this.tr!, side = this.side; return { get: () => t.ink[side], set: (c) => (t.ink[side] = c) }
  }
  /** The dropper: the next touch takes the colour under it. */
  private fetch(p: Sample) {
    this.fetching = false; const back = this.place === 'trace' && this.side === 'back', at = (c: C, x: number) => c.getContext('2d')!.getImageData(Math.round(x), Math.round(p[1]), 1, 1).data
    for (const [r, g, b, a] of this.place === 'sketch' ? [at(this.page.ink, p[0])] : [at(this.tr!.ink[this.side], p[0]), at(this.page.ink, back ? INK_W - p[0] : p[0])]) if (a > 60) { this.color = '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join(''); return }
    this.say('There is no colour there.')
  }
  private brush(): Brush { const t = this.tool; return { kind: t === 'eraser' ? 'eraser' : t === 'crayon' ? 'crayon' : 'pen', color: this.color, size: this.size[t] } }
  /** `reach` is how near a pin the pen has to land to take it, in the page's own units. */
  down(p: Sample, stylus: boolean, reach = 30, /** a finger, once a pen has been seen, only moves things */ draws = true) {
    if (this.place === 'figure' || (!draws && this.place === 'sketch')) return; if (this.fetching) return this.fetch(p); this.line = [[p[0], p[1]]]; this.offer = undefined; if (this.place === 'pick') { this.live = this.line; return }
    if (this.place !== 'sketch') {
      const d = (a: Pt, b: Pt) => Math.hypot(toInk(a)[0] - b[0], toInk(a)[1] - b[1]), all = this.pins, near = all.filter((q) => q.free).map((q) => ({ q, d: d(q.at, [p[0], p[1]]) })).sort((a, b) => a.d - b.d)[0], room = near ? Math.min(...all.filter((q) => q !== near.q).map((q) => d(q.at, toInk(near.q.at)))) : 0
      if (near && near.d < Math.min(reach, room * 0.4)) { this.held = `${near.q.half} ${near.q.id}`; return } // where pins crowd, each keeps less to itself, so a line can still begin between them
    }
    if (!draws) { this.line = []; return }
    if (this.place === 'pattern') { this.live = this.line; return } // on a pattern there is nothing to draw but its edge
    this.stroke = new Stroke(this.target().get(), this.brush(), stylus, false); this.stroke.add(p); this.drawn++
  }
  move(p: Sample) { if (!this.line.length) return; if (this.held) return this.tug(fromInk([p[0], p[1]])); this.line = [...this.line, [p[0], p[1]]]; if (this.stroke) { this.stroke.add(p); this.drawn++ } else this.live = this.line }
  up() {
    const l = this.line, st = this.stroke; this.line = []; this.live = []; this.stroke = undefined; if (!l.length) return
    if (this.held) { this.held = undefined; const e = this.moving; this.moving = undefined; if (e) this.reshape(e); return }
    if (this.place === 'pick') return this.shine(l)
    if (this.place === 'pattern') { const e = this.laid(l); if (e) this.reshape(e); else if (l.length > 4) this.say('To change the edge, start and end on the thread.'); return }
    if (!st) return
    const t = this.target(), was = t.get(), s = this.place === 'sketch' ? this.page : undefined, lines = s?.lines; t.set(st.result)
    if (s && this.tool !== 'crayon') { const c = sheet(s.lines), g = c.getContext('2d')!; g.globalCompositeOperation = this.tool === 'eraser' ? 'destination-out' : 'source-over'; g.lineWidth = this.size[this.tool]; g.lineCap = g.lineJoin = 'round'; g.stroke(path(l, false)); s.lines = c }
    this.keep(() => { t.set(was); if (s) s.lines = lines! }); if (this.found) this.wipe()
    if (this.place === 'trace' && this.tool !== 'eraser') this.offer = this.laid(l) // it could also be a detail, so it stays a pencil line until you say
  }
  private laid(l: Pt[]) { const back = this.side === 'back'; return lay(this.base!, l.map((q): Pt => { const [x, y] = fromInk(q); return [back ? -x : x, y] }), back) }
  /** The line just drawn becomes the edge, and goes from the drawing. */
  take() { const e = this.offer; if (!e) return; this.undo(); this.reshape(e); this.offer = undefined }
  private tug(to: Pt) {
    const [half, id] = this.held!.split(' ') as ['right' | 'left', string], e = this.base!
    if (this.side === 'back') { this.moving = pullBack(e, id as Own, to[1]); return }
    const p: Pt = [half === 'left' ? -to[0] : to[0], to[1]], one = (h: Edge['right']) => { const was = h.pins.find((q) => q.id === id)!.p; let n = pull(h, id, p); if (id === 'in' && narrow(h)) { const o = h.pins.find((q) => q.id === 'out')!.p; n = pull(n, 'out', [o[0] + p[0] - was[0], o[1] + p[1] - was[1]]) } if (id === 'hem') { const low = h.pins.at(-1)!.p; n = pull(n, 'low', [0, low[1] + p[1] - was[1]]) } return n } // the hem goes up and down as a whole
    if (e.right === e.left) { const r = one(e.right); this.moving = { ...e, right: r, left: r } } else if (id === 'mid' || id === 'low') this.moving = { ...e, right: one(e.right), left: one(e.left) }; else this.moving = { ...e, [half]: one(e[half]) }
  }
  /** A new edge for what is in front of you: the try, or the pattern, which the figure then wears. */
  private reshape(edge: Edge) {
    const g = this.now!, gid = g.id, find = () => this.garments.find((x) => x.id === gid)!
    if (this.place === 'pattern') {
      const was = g.cut!, next = { ...was, edge }; try { this.mesh({ ...g, cut: next }, 0) } catch { return this.say('No pattern fits that shape. Try a simpler edge.') }
      const set = (cut: Cut) => { this.edit(find(), { cut }); if (!inside(this.around(cut.edge, 0), this.view)) this.view = this.around(cut.edge); void this.sew() }
      set(next); this.keep(() => set(was)); return
    }
    const t = this.tr!, set = (e: Edge) => this.edit(find(), { tries: find().tries.map((x) => (x.id === t.id ? { ...x, edge: e } : x)) }), was = t.edge; set(edge); this.keep(() => set(was))
  }
  /** Left becomes what right is, or they go their own ways. */
  match() { const e = this.base!; this.reshape({ ...e, left: e.left === e.right ? { ...e.right } : e.right }) }
  get alike() { const e = this.base; return !!e && e.left === e.right }
  private keep(back: () => void) { this.past.push(back); if (this.past.length > 40) this.past.shift(); this.undoable = this.past.length; this.drawn++ }
  undo() { this.past.pop()?.(); this.undoable = this.past.length; this.offer = undefined; this.drawn++ }
  private shine(l: Pt[]) {
    const c = sheet(this.glow), g = c.getContext('2d')!, was = this.glow, had = this.found, tap = l.every((q) => Math.hypot(q[0] - l[0][0], q[1] - l[0][1]) < 14); g.lineWidth = tap ? 6 : 90; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#000'; g.stroke(path(l.length > 1 ? l : [l[0], [l[0][0] + 1, l[0][1]]], false)); this.glow = c
    const p = this.page, w = INK_W / 2, h = INK_H / 2, on = (x: C) => Uint8Array.from(touched(halfSize(x)), (v) => (v > 0.2 ? 1 : 0)), o = highlighted(touched(halfSize(p.ink)), on(p.lines), on(c), w, h, tap)?.map(fromHalf)
    if (tap && !o) { this.glow = was; return this.say('No garment is closed there. Scribble over it instead.') }
    if (o) g.fill(path(o.map(toInk)))
    if (o && o.length > 8) { const outline = resample(o, 0.012), k = guessKind(outline, this.fig); this.found = { outline, kind: KINDS.includes(k) ? k : 'dress' } }
    this.keep(() => { this.glow = was; this.found = had })
  }
  /** What the highlighter found goes onto a tracing sheet of its own, with its edge pinned. */
  pick() {
    const f = this.found; if (!f) return; const c = sheet(), g = c.getContext('2d')!; g.save(); g.clip(path(f.outline.map(toInk))); g.drawImage(this.page.ink, 0, 0); g.restore()
    const n = this.garments.filter((x) => x.kind === f.kind).length, half = halfSize(c), made = { ...PLAIN, colour: mainColour(half, Math.abs(area(f.outline.map(toInk))) / 4) ?? '#e6d9bd' } // no colour in the sketch: unbleached calico, as first tries are cut from
    const t: Try = { id: id(), n: 1, edge: pinned(f.outline, f.kind), ink: { front: c, back: sheet() } }, x: Garment = { id: id(), name: `${kindName(f.kind)} ${n + 1}`, kind: f.kind, sheet: this.sheet, tries: [t], made, worn: true, layer: rank(f.kind) * 100 + this.garments.length }
    this.garments = [...this.garments, x]; this.wipe(); this.open(x.id)
  }
  /** Go to a try of a garment: its last, unless you say which. */
  open(g: string, t?: string) { this.garment = g; const x = this.now!; this.attempt = t ?? x.tries.at(-1)!.id; this.side = 'front'; this.sheet = x.sheet; this.go('trace') }
  /** A new sheet over this one. The edge comes along, the pencil marks stay behind. */
  again() { const g = this.now!, t: Try = { id: id(), n: g.tries.length + 1, edge: this.tr!.edge, ink: { front: sheet(), back: sheet() } }; this.edit(g, { tries: [...g.tries, t] }); this.open(g.id, t.id) }
  look(s: Side) { this.side = s; this.offer = undefined; this.drawn++ }
  edit(g: Garment, more: Partial<Garment>) { this.garments = this.garments.map((x) => (x.id === g.id ? { ...g, ...more } : x)) }
  /** why this try cannot be cut, if it cannot */
  get why() { const g = this.now, t = this.tr; return g && t && noPattern({ kind: g.kind, outlines: [frontOf(t.edge)] }, this.fig) }
  /** the pattern was cut from this try as it is now */
  get fresh() { const c = this.now?.cut, t = this.tr; return !!c && !!t && c.of === t.edge && c.from === t.n }
  cut() {
    const g = this.now!, t = this.tr!, next: Cut = { kind: g.kind, edge: t.edge, of: t.edge, from: t.n }
    try { this.mesh({ ...g, cut: next }, 0) } catch { return this.say('No pattern fits this shape yet. Try a simpler edge.') }
    this.edit(g, { cut: next, was: g.cut, worn: true }); if (g.cut) this.say('Cut again. Its cloth, dye and print came along.'); this.toPattern(g.id)
  }
  toPattern(g: string) { const x = this.garments.find((y) => y.id === g); if (!x?.cut) return; this.garment = g; this.sheet = x.sheet; this.side = 'front'; this.go('pattern') }
  /** Back to the pattern before this one. The sheets stay as they are. */
  before() { const g = this.now!; this.edit(g, { cut: g.was, was: g.cut }); this.go('pattern') }
  private around(e: Edge, pad = 0.1): View { const l = [...frontOf(e), ...backOf(e)].map(toInk), xs = l.map((p) => p[0]), ys = l.map((p) => p[1]), k = pad * (toInk([1, 0])[0] - toInk([0, 0])[0]), x = Math.min(...xs) - k, y = Math.min(...ys) - k; return { x, y, w: Math.max(...xs) + k - x, h: Math.max(...ys) + k - y } }

  // --- the figure
  /** what the figure has on, from the skin out */
  get worn() { return this.outfit.filter((g) => g.cut && (g.worn || (this.place === 'pattern' && g.id === this.garment))).sort((a, b) => a.layer - b.layer) }
  get off() { return this.outfit.filter((g) => g.cut && !g.worn) }
  private mesh(g: Garment, layer: number) {
    const c = g.cut!, k = [g.id, layer, tag(c.edge), c.kind].join(); let m = this.meshes.get(k)
    if (!m) { m = tailor(c.kind, frontOf(c.edge), this.mould, { layer, behind: Object.keys(c.edge.back).length ? backOf(c.edge) : undefined }); this.meshes.set(k, m) } return m
  }
  dress(m: Partial<Made>) { this.edit(this.now!, { made: { ...this.now!.made, ...m } }); void this.sew(!!m.cloth) }
  wear(g: Garment, on: boolean) { this.edit(g, { worn: on }); if (!on && this.garment === g.id && this.place === 'figure') this.garment = ''; void this.sew() }
  /** The order of what is worn, outermost first. */
  relayer(from: number, to: number) { const o = this.worn.toReversed(); o.splice(to, 0, ...o.splice(from, 1)); const at = new Map(o.toReversed().map((g, i) => [g.id, i])); this.garments = this.garments.map((g) => (at.has(g.id) ? { ...g, layer: at.get(g.id)! } : g)); void this.sew() }
  /** A tap on the figure: the garment under it. */
  tap(x: number, y: number) { const g = this.stage.pick(x, y)?.piece; if (g) this.toPattern(g) }
  setAir(v: number) { this.air = v; this.sim?.setAir(v) }
  private async sew(again = true) {
    const worn = this.worn, skin = (g: Garment) => { const { shine, sheer } = clothOf(g.made), c = look({}, g.made, 'glass'); return { front: c, back: c, tile: tile(g.made), shine, sheer } }
    if (!again && this.sim) { worn.forEach((g, i) => this.stage.wear(g.id, this.mesh(g, i), skin(g), i)); return }
    const mine = ++this.sewing; this.walker.reset(); this.walker.update(0); const sim = await createJoltSim(this.fig, this.walker.matrices()); if (mine !== this.sewing) return sim.dispose() // a later change is already being sewn
    sim.setAir(this.air); this.sim?.dispose(); this.sim = sim; this.stage.clear(); this.cloths.clear()
    worn.forEach((g, i) => { const m = this.mesh(g, i); this.stage.wear(g.id, m, skin(g), i); this.cloths.set(g.id, sim.addGarment(m, clothOf(g.made).fabric)) })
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
    u.globalAlpha = this.through / 100; u.drawImage(this.page.ink, 0, 0); if (last) { u.globalAlpha = 0.3; u.drawImage(last.ink.front, 0, 0) }
    u.globalAlpha = 0.5; const shape = path(this.edge!.map(toInk)); u.save(); u.setTransform(1, 0, 0, 1, 0, 0); u.fillStyle = g.made.colour; u.fill(shape); u.restore() // the garment as it is now, wherever its edge has gone
    if (this.side === 'back') { u.globalAlpha = Math.max(0.25, this.through / 100); u.drawImage(t.ink.front, 0, 0); u.globalAlpha = 0.55; u.strokeStyle = '#535c80'; u.lineWidth = 4; u.stroke(path(frontOf(this.shape!).map(toInk))) }
    u.globalAlpha = 1; o.drawImage(this.stroke?.result ?? t.ink[this.side], 0, 0)
  }
  /** A small picture of a sheet for the piles: paper with its ink, a try with its edge, a pattern piece, or the figure as it is dressed. */
  thumb(of: { ink?: C; edge?: Pt[]; dye?: string; paper?: string; worn?: Garment[] }) {
    const c = sheet(undefined, 200, 300), g = c.getContext('2d')!; g.fillStyle = of.paper ?? '#fff'; g.fillRect(0, 0, 200, 300); g.save(); g.scale(200 / INK_W, 300 / INK_H)
    for (const w of of.worn ?? []) { g.fillStyle = w.made.colour; g.fill(path(frontOf(w.cut!.edge).map(toInk))) }
    if (of.edge && of.dye) { g.fillStyle = of.dye; g.fill(path(of.edge.map(toInk))) } g.restore(); if (of.ink) g.drawImage(of.ink, 0, 0, 200, 300); g.scale(200 / INK_W, 300 / INK_H)
    if (!of.paper) { g.strokeStyle = '#8ba2e2'; g.lineWidth = 5; g.stroke(path(this.body.map(toInk))) } if (of.edge) { g.strokeStyle = '#1c2547'; g.lineWidth = 9; g.stroke(path(of.edge.map(toInk))) } return c.toDataURL()
  }

  // --- out
  /** What is in front of you, as a picture. */
  async picture(): Promise<Blob> {
    let c = this.canvas; if (this.mat) this.stage.render(); else { c = sheet(); const g = c.getContext('2d')!, t = this.tr; g.fillStyle = '#fff'; g.fillRect(0, 0, INK_W, INK_H); g.drawImage(t ? t.ink[this.side] : this.page.ink, 0, 0); if (t) { g.strokeStyle = '#1c2547'; g.lineWidth = 4; g.stroke(path(this.edge!.map(toInk))) } }
    return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('The picture could not be made.'))), 'image/png'))
  }
  /** The figure and what it wears, for any 3D program. */
  async model(): Promise<Blob> {
    if (!this.outfit.some((g) => g.cut && g.worn)) throw new Error('Nothing is cut yet. Cut a pattern first.'); if (!this.mat) await this.sew()
    const { toGlb } = await import('../adapters/export-glb.ts'); return toGlb(this.stage.outfit((g) => look({}, this.garments.find((x) => x.id === g)!.made, 'cloth')))
  }
}
const inside = (a: View, b: View) => a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h
/** A strap too narrow for two pins has one, and moves as a whole. */
const narrow = (h: Edge['right']) => { const at = (id: string) => h.pins.find((p) => p.id === id)?.p, a = at('in'), b = at('out'); return !!a && !!b && Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.07 }
const tags = new WeakMap<object, number>(); let next = 0; const tag = (o: object) => { if (!tags.has(o)) tags.set(o, next++); return tags.get(o)! }

/** A quick sketch to start from: a top tucked into a skirt, so the top's hem is hidden. */
function sampleSheet(): Sheet {
  const both = (h: Pt[]): Pt[] => [...h, ...h.toReversed().map(([x, y]): Pt => [-x, y])], rnd = (() => { let s = 5; return () => ((s = (s * 16807) % 2147483647) / 2147483647 - 0.5) })()
  const top = both([[0, 1.5], [0.05, 1.53], [0.075, 1.6], [0.08, 1.69], [0.13, 1.679], [0.125, 1.56], [0.143, 1.47], [0.112, 1.37], [0.112, 1.36], [0, 1.352]]), skirt = both([[0, 1.36], [0.115, 1.366], [0.165, 1.1], [0.22, 0.84], [0.275, 0.62], [0.14, 0.595], [0, 0.6]])
  let ink = sheet(); const lines = sheet(), pen = (l: Pt[], b: Brush) => { const s = new Stroke(ink, b, true, false); for (const [x, y] of l.map(toInk)) s.add([x + rnd() * 2.5, y + rnd() * 2.5, 0.5]); s.add([...toInk(l.at(-1)!), 0.5], true); return s.result }
  const fine = (l: Pt[]) => l.slice(1).flatMap((b, i) => { const a = l[i], n = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.02)); return Array.from({ length: n }, (_, k): Pt => [a[0] + ((b[0] - a[0]) * (k + 1)) / n, a[1] + ((b[1] - a[1]) * (k + 1)) / n]) })
  const fill = (o: Pt[], color: string) => { const was = ink, ys = o.map((p) => p[1]), lo = Math.min(...ys), hi = Math.max(...ys), z: Pt[] = []; for (let y = hi, s = 1; y > lo - 0.02; y -= 0.022, s = -s) z.push([s * 0.32, y]); ink = sheet(); const c = pen(fine(z), { kind: 'crayon', color, size: 26 }); ink = sheet(was); const g = ink.getContext('2d')!; g.save(); g.clip(path(o.map(toInk))); g.drawImage(c, 0, 0); g.restore() }
  const draw = (l: Pt[], keep = true) => { ink = pen(fine(l), { kind: 'pen', color: '#24305e', size: 7 }); if (keep) { const g = lines.getContext('2d')!; g.lineWidth = 7; g.stroke(path(l.map(toInk), false)) } }
  fill(top, '#ee8420'); fill(skirt, '#1f7a43'); draw([...top, top[0]]); draw([...skirt, skirt[0]]); for (const x of [-0.12, -0.02, 0.09]) draw([[x * 0.6, 1.2], [x * 1.2, 0.78]], false)
  return { id: id(), name: 'Outfit 1', ink, lines }
}
