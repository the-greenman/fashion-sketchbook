import { PAGE } from '../core/figure.ts'
import { inside, resample, type Pt } from '../core/geom.ts'
import { findRegions, flatten, inkMap, liftInk, type Raster, type Region } from '../core/photo.ts'
import { fitOf, warper, type Joint, type Joints } from '../core/register.ts'
import { INK_H, INK_W, sheet } from '../stage/ink.ts'

const TALL = 1100
export type PhotoTool = 'choose' | 'cut' | 'trace'

/** A photo on its way to becoming a page: flatten it, find the garments, stand the figure under them. No markup. */
export class PhotoImport {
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

  constructor(img: CanvasImageSource & { width: number; height: number }, page: Joints) {
    const k = Math.min(1, TALL / img.height); this.flat = sheet(img, Math.round(img.width * k), Math.round(img.height * k)); this.w = this.flat.width; this.h = this.flat.height
    const g = this.flat.getContext('2d')!
    this.raster = flatten(g.getImageData(0, 0, this.w, this.h)); g.putImageData(new ImageData(this.raster.data as Uint8ClampedArray<ArrayBuffer>, this.w, this.h), 0, 0)
    this.ink = inkMap(this.raster); this.page = page
    this.find()
    if (this.regions.length) this.toggle(0)
  }
  private find() { this.regions = [...findRegions(this.ink, this.w, this.h).filter(({ box: [x, y, X, Y] }) => (X - x) * (Y - y) < 0.6 * this.w * this.h), ...this.regions.filter((r) => r.traced)] }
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
      const outline = resample(pts, 5), x = outline.map((p) => p[0]), y = outline.map((p) => p[1])
      this.regions = [...this.regions, { outline, area: 0, traced: true, box: [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)] }]; this.toggle(this.regions.length - 1); return
    }
    const r = 7
    for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2) || 1
      for (let k = 0; k <= n; k++) { const cx = Math.round(a[0] + ((b[0] - a[0]) * k) / n), cy = Math.round(a[1] + ((b[1] - a[1]) * k) / n)
        for (let y = Math.max(0, cy - r); y <= Math.min(this.h - 1, cy + r); y++) for (let x = Math.max(0, cx - r); x <= Math.min(this.w - 1, cx + r); x++) this.ink[y * this.w + x] = 0 } }
    this.find(); this.chosen = []
  }
  /** Move one joint, or with `all` the whole figure. */
  nudge(j: Joint, [x, y]: Pt, all = false) {
    const [dx, dy] = [x - this.joints[j][0], y - this.joints[j][1]]
    this.joints = Object.fromEntries(Object.entries(this.joints).map(([k, p]) => [k, all || k === j ? [p[0] + dx, p[1] + dy] : p])) as Joints
  }
  /** Turn and stretch the whole figure about its neck, by dragging the point between the ankles. */
  stretch([x, y]: Pt) {
    const J = this.joints, n = J.neck, a: Pt = [(J.ankle_l[0] + J.ankle_r[0]) / 2 - n[0], (J.ankle_l[1] + J.ankle_r[1]) / 2 - n[1]], b: Pt = [x - n[0], y - n[1]], d = a[0] ** 2 + a[1] ** 2
    const c = (a[0] * b[0] + a[1] * b[1]) / d, s = (a[0] * b[1] - a[1] * b[0]) / d
    if (Math.hypot(c, s) < 0.05) return
    this.joints = Object.fromEntries(Object.entries(J).map(([k, [px, py]]) => { const u = px - n[0], v = py - n[1]; return [k, [n[0] + c * u - s * v, n[1] + s * u + c * v]] })) as Joints
  }
  /** Outlines and ink, as if they had been drawn on our page, over a figure with these joints. */
  lift(page: Joints): { outline: Pt[]; ink: HTMLCanvasElement }[] {
    return this.chosen.map((i) => {
      const r = this.regions[i], fit = fitOf(r.outline, this.joints), toPage = warper(this.joints, page, fit), toPhoto = warper(page, this.joints, fit)
      const px = liftInk(this.raster, r, ([x, y]) => toPhoto([PAGE.x0 + (x / INK_W) * PAGE.w, PAGE.y0 + (1 - y / INK_H) * PAGE.h]), INK_W, INK_H, 28)
      const ink = sheet(); ink.getContext('2d')!.putImageData(new ImageData(px.data as Uint8ClampedArray<ArrayBuffer>, INK_W, INK_H), 0, 0)
      return { outline: resample(r.outline.map(toPage).map(([x, y]): Pt => [x, Math.max(0.03, y)]), 0.012), ink }
    })
  }
}
