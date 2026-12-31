import { PAGE } from '../core/figure.ts'
import { inside, resample, smooth, type Pt } from '../core/geom.ts'
import { enough, pictured, recall, shows, traced, tracesOf, type Known, type Traces } from '../core/known.ts'
import { evened, figuresOn, findPage, layFlat, liftDrawing, paleLines, stature, type Drawn } from '../core/page.ts'
import { findRegions, liftInk, type Raster, type Region } from '../core/photo.ts'
import { mirrored, poseOf, POSES, samePose, type Pose } from '../core/pose.ts'
import { drag, fitOf, footOf, warper, type Grip, type Joints } from '../core/register.ts'
import { INK_H, INK_W, inks, sheet, takePhoto } from '../stage/ink.ts'

/** how high a photo is read, and the page in it once it lies flat */
const TALL = 2000, FLAT = 1400
/** our figure as it stands in a pose */
type Stance = (pose?: Pose) => { outline: Pt[]; joints: Joints }
/** One drawing found on the page, with our figure standing under it. */
export interface Found { drawn: Drawn; outlines: Pt[][]; /** goes into the notebook */ take: boolean; pose?: Pose; joints: Joints; /** a limb was moved by hand, so the pose is read off the dots */ moved?: boolean; /** somebody said how it stands, here and now */ said?: boolean; /** the printed figure under it, if the notebook knows it */ known?: Known<HTMLCanvasElement>; /** what shows of that figure, and the way from the page to its cells */ traces: Traces; toCells: (p: Pt) => Pt }
/** A drawing on its way to being a page, and its printed figure if there is something new to remember of it. */
export interface PaperPage { ink: HTMLCanvasElement; lines: Pt[][]; pose?: Pose; figure?: { was?: string; is: Omit<Known<HTMLCanvasElement>, 'id'> } }
const everyJoint = (j: Joints, to: (p: Pt) => Pt) => Object.fromEntries(Object.entries(j).map(([k, p]) => [k, to(p)])) as Joints
const read = (c: HTMLCanvasElement) => { inks.whole(c); return c.width ? traced(c.getContext('2d')!.getImageData(0, 0, c.width, c.height)) : undefined }
export type PhotoTool = 'choose' | 'cut' | 'trace'

/** A photo on its way to becoming pages: find the notebook's page in it, lay it flat, and find the drawings on it. Or one garment alone, with the figure stood under it. No markup. */
export class PhotoImport {
  /** every drawing becomes a page, or one garment is taken by hand */
  whole = $state(true)
  found = $state.raw<Found[]>([])
  /** the drawing that is being stood */
  now = $state(0)
  tool = $state<PhotoTool>('choose')
  regions = $state.raw<(Region & { traced?: boolean })[]>([])
  chosen = $state<number[]>([])
  joints = $state<Joints>()!
  w = $state(1)
  h = $state(1)
  readonly flat: HTMLCanvasElement
  private raster: Raster
  private ink: Float32Array
  private page: Joints
  private stance: Stance

  constructor(img: CanvasImageSource & { width: number; height: number }, stance: Stance, /** the printed figures the notebook knows */ known: readonly Known<HTMLCanvasElement>[] = []) {
    const k = Math.min(1, TALL / Math.max(img.width, img.height)), c = sheet(undefined, Math.round(img.width * k), Math.round(img.height * k)), g = c.getContext('2d')!; g.imageSmoothingQuality = 'high' /* the printed lines are thinner than a pixel, and shrunk any other way they fall to bits */; g.drawImage(img, 0, 0, c.width, c.height); const taken = g.getImageData(0, 0, c.width, c.height); c.width = c.height = 0
    const { page, ink } = evened(layFlat(taken, findPage(taken), FLAT)); this.raster = page; this.ink = ink; this.w = page.width; this.h = page.height; this.stance = stance; this.page = stance().joints
    this.flat = sheet(undefined, this.w, this.h); this.flat.getContext('2d')!.putImageData(new ImageData(page.data as Uint8ClampedArray<ArrayBuffer>, this.w, this.h), 0, 0)
    const all = figuresOn(ink, this.w, this.h), pale = paleLines(ink, this.w, this.h)
    this.found = all.map((drawn) => { const at = stature(pale, this.w, this.h, all, drawn), t = tracesOf(pale, all, drawn, at.x), seen = recall(t.it, known, read), o = stance().outline, high = Math.max(...o.map((p) => p[1])), s = (at.foot - at.top) / high; return { drawn, take: true, traces: t.it, toCells: t.toCells, ...(seen && { known: seen.is, pose: seen.is.pose }), outlines: findRegions(Float32Array.from(drawn.part), this.w, this.h, { threshold: 0.5, close: 0.008, minArea: 0.0005, fill: true }).map((r) => smooth(resample(r.outline, 14), 2)), joints: seen ? everyJoint(seen.is.joints, (p) => t.toPage(seen.to(p))) : everyJoint(this.page, ([x, y]) => [at.x + (x - this.page.neck[0]) * s, at.foot - y * s]) } })
    this.now = Math.max(0, this.found.findIndex((f) => !f.known)) // begin with the one that has to be told
    if (!this.found.length) this.byHand(true)
  }

  /** the page of paper itself, laid flat, to be kept beside what came from it */
  photo() { return takePhoto(this.flat) }
  // --- every drawing a page
  get one() { return this.found[this.now] }
  get taken() { return this.found.filter((f) => f.take).length }
  private change(more: Partial<Found>) { this.found = this.found.map((f, i) => (i === this.now ? { ...f, ...more } : f)) }
  /** Stand the figure of this drawing another way. Its neck stays where it is, and so does its size. */
  pose(pose?: Pose) { const f = this.one, had = this.stance(f.pose).joints, to = this.stance(pose).joints, s = this.size(f, had), n = f.joints.neck; this.change({ pose, moved: false, said: true, take: true, joints: everyJoint(to, ([x, y]) => [n[0] + (x - to.neck[0]) * s, n[1] - (y - to.neck[1]) * s]) }) }
  /** pixels of the photo to a metre of our figure, from the neck to the middle of the feet */
  private size(f: Found, own: Joints) { const far = (j: Joints) => { const q = footOf(j, 0); return Math.hypot(q[0] - j.neck[0], q[1] - j.neck[1]) }; return far(f.joints) / far(own) }
  standAs(id: string) { this.pose(POSES.find((p) => p.id === id)?.pose) }
  turn() { const p = this.one.pose; if (p) this.pose(mirrored(p)) }
  /** the pose of the library it stands in, whichever way round */
  get standing() { const p = this.one?.moved ? undefined : this.one, is = p && POSES.find((x) => samePose(x.pose, p.pose) || (x.pose && p.pose && samePose(mirrored(x.pose), p.pose))); return { id: is?.id, turns: !!p?.pose && !samePose(mirrored(p.pose), p.pose) } }
  dots(grip: Grip, p: Pt) { const joints = drag($state.snapshot(this.one.joints) as Joints, this.h, grip, p), limb = grip !== 'all' && grip !== 'stretch'; this.change({ joints, said: true, ...(limb && { moved: true, pose: poseOf(joints, 1) }) }) }
  leave() { this.change({ take: !this.one.take }) }
  /** The drawings that were taken, each as it was drawn, standing on our figure in its pose. */
  pages(): PaperPage[] {
    return this.found.filter((f) => f.take).map((f) => {
      const own = this.stance(f.pose).joints, a = f.joints.neck, b = footOf(f.joints, 0), c = own.neck, d = footOf(own, 0), u: Pt = [b[0] - a[0], b[1] - a[1]], v: Pt = [d[0] - c[0], c[1] - d[1]], n = v[0] ** 2 + v[1] ** 2, k: Pt = [(u[0] * v[0] + u[1] * v[1]) / n, (u[1] * v[0] - u[0] * v[1]) / n] // turned and made larger, and nothing else
      const toPhoto = ([x, y]: Pt): Pt => { const p = x - c[0], q = c[1] - y; return [a[0] + k[0] * p - k[1] * q, a[1] + k[1] * p + k[0] * q] }, z = k[0] ** 2 + k[1] ** 2, toPage = ([x, y]: Pt): Pt => { const p = x - a[0], q = y - a[1]; return [c[0] + (k[0] * p + k[1] * q) / z, c[1] - (k[0] * q - k[1] * p) / z] }
      const px = liftDrawing(this.raster, this.ink, f.drawn, ([x, y]) => toPhoto([PAGE.x0 + (x / INK_W) * PAGE.w, PAGE.y0 + (1 - y / INK_H) * PAGE.h]), INK_W, INK_H), ink = sheet(); ink.getContext('2d')!.putImageData(new ImageData(px.data as Uint8ClampedArray<ArrayBuffer>, INK_W, INK_H), 0, 0)
      return { ink, lines: f.outlines.map((o) => o.map(toPage)), pose: f.pose, figure: this.toRemember(f) }
    })
  }
  /** What the notebook should remember of the figure under a drawing: how somebody said it stands, or a better look at one it knows. One that nobody said anything of is not remembered: that it stands straight may only be how it began. */
  private toRemember(f: Found): PaperPage['figure'] {
    const old = f.known && read(f.known.lines); if (!enough(f.traces) || (!f.said && !(old && shows(f.traces) > shows(old)))) return
    const p = pictured(f.traces), lines = sheet(undefined, p.width, p.height); lines.getContext('2d')!.putImageData(new ImageData(p.data as Uint8ClampedArray<ArrayBuffer>, p.width, p.height), 0, 0)
    return { was: f.known?.id, is: { lines, ...(f.pose && { pose: f.pose }), joints: everyJoint($state.snapshot(f.joints) as Joints, f.toCells) } }
  }

  // --- one garment, by hand
  byHand(on: boolean) { this.whole = !on; if (!on || this.regions.length) return; this.find(); if (this.regions.length) this.toggle(0); else this.tool = 'trace' }
  private find() { this.regions = [...findRegions(this.ink, this.w, this.h).filter(({ box: [x, y, X, Y] }) => (X - x) * (Y - y) < 0.6 * this.w * this.h && x > 3 && y > 3 && X < this.w - 4 && Y < this.h - 4), ...this.regions.filter((r) => r.traced)] }
  /** Croquis pages in the wild put about two thirds of the sheet between neck and ankles. */
  private stand(r: Region) {
    const s = (this.h * 0.68) / (this.page.neck[1] - this.page.ankle_l[1]), cx = (r.box[0] + r.box[2]) / 2, top = r.box[1]
    this.joints = Object.fromEntries(Object.entries(this.page).map(([k, [x, y]]) => [k, [cx + x * s, top + (this.page.neck[1] - y) * s]])) as Joints
  }
  toggle(i: number) {
    if (i < 0) return
    if (!this.chosen.length) this.stand(this.regions[i])
    this.chosen = this.chosen.includes(i) ? this.chosen.filter((k) => k !== i) : [...this.chosen, i]
  }
  tap(p: Pt) { this.toggle(this.regions.findLastIndex((r) => inside(r.outline, ...p))) }
  /** A line drawn over the photo: scissors part two garments, tracing makes one where the page is too faint to read. */
  line(pts: Pt[]) {
    if (pts.length < 3) return
    if (this.tool === 'trace') {
      const outline = resample(pts, 6), x = outline.map((p) => p[0]), y = outline.map((p) => p[1])
      this.regions = [...this.regions, { outline, area: 0, traced: true, box: [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)] }]; this.toggle(this.regions.length - 1); return
    }
    const r = 9
    for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2) || 1
      for (let k = 0; k <= n; k++) { const cx = Math.round(a[0] + ((b[0] - a[0]) * k) / n), cy = Math.round(a[1] + ((b[1] - a[1]) * k) / n)
        for (let y = Math.max(0, cy - r); y <= Math.min(this.h - 1, cy + r); y++) for (let x = Math.max(0, cx - r); x <= Math.min(this.w - 1, cx + r); x++) this.ink[y * this.w + x] = 0 } }
    this.find(); this.chosen = []
  }
  /** Outlines and ink, as if they had been drawn on our page, over a figure with these joints. */
  lift(page: Joints): { outline: Pt[]; ink: HTMLCanvasElement }[] {
    return this.chosen.map((i) => {
      const r = this.regions[i], fit = fitOf(r.outline, this.joints), toPage = warper(this.joints, page, fit), toPhoto = warper(page, this.joints, fit)
      const px = liftInk(this.raster, r, ([x, y]) => toPhoto([PAGE.x0 + (x / INK_W) * PAGE.w, PAGE.y0 + (1 - y / INK_H) * PAGE.h]), INK_W, INK_H, 1)
      const ink = sheet(); ink.getContext('2d')!.putImageData(new ImageData(px.data as Uint8ClampedArray<ArrayBuffer>, INK_W, INK_H), 0, 0)
      return { outline: resample(r.outline.map(toPage).map(([x, y]): Pt => [x, Math.max(0.03, y)]), 0.012), ink }
    })
  }
}
