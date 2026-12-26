import { strokeShape, mirrored, type Brush, type Sample } from '../core/brush.ts'
import { fromUV, PAGE, toUV } from '../core/figure.ts'
import type { Pt } from '../core/geom.ts'
import type { Finish, Material, Weave } from '../core/book.ts'
import { smoothInk } from '../core/smooth.ts'

/** Every ink layer has this size, whatever the screen. */
export const INK_W = 1024, INK_H = Math.round((INK_W * PAGE.h) / PAGE.w)
export const toInk = (p: Pt): Pt => { const [u, v] = toUV(p); return [u * INK_W, (1 - v) * INK_H] }
export const fromInk = ([x, y]: Pt): Pt => fromUV([x / INK_W, 1 - y / INK_H])

export function sheet(from?: CanvasImageSource, w = INK_W, h = INK_H): HTMLCanvasElement {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h })
  if (from) c.getContext('2d')!.drawImage(from, 0, 0, w, h)
  return c
}
export const path = (pts: Pt[], close = true) => { const p = new Path2D(); pts.forEach((q) => p.lineTo(q[0], q[1])); if (close) p.closePath(); return p }

let grain: HTMLCanvasElement | undefined
/** Paper tooth: a tile of uneven alpha that crayon catches on. */
function tooth() {
  if (grain) return grain
  grain = sheet(undefined, 128, 128)
  const g = grain.getContext('2d')!, d = g.createImageData(128, 128)
  let s = 7
  for (let i = 3; i < d.data.length; i += 4) { s = (s * 16807) % 2147483647; const n = s / 2147483647; d.data[i] = n < 0.16 ? 70 : 185 + n * 70 }
  g.putImageData(d, 0, 0)
  return grain
}

/** One stroke in progress over a layer. The layer itself is never touched: `result` is a new one. */
export class Stroke {
  readonly result: HTMLCanvasElement
  private samples: Sample[] = []
  private base: HTMLCanvasElement
  private brush: Brush
  private stylus: boolean
  private mirror: boolean
  constructor(base: HTMLCanvasElement | undefined, brush: Brush, stylus: boolean, mirror: boolean) {
    this.base = base ?? sheet(); this.result = sheet(this.base); this.brush = brush; this.stylus = stylus; this.mirror = mirror
  }
  add(s: Sample, done = false) {
    this.samples.push(s)
    const g = this.result.getContext('2d')!
    g.globalCompositeOperation = 'copy'; g.globalAlpha = 1; g.drawImage(this.base, 0, 0)
    g.globalCompositeOperation = this.brush.kind === 'eraser' ? 'destination-out' : 'source-over'
    if (this.brush.kind === 'crayon') {
      const t = sheet(tooth(), 128, 128), q = t.getContext('2d')!; q.globalCompositeOperation = 'source-in'; q.fillStyle = this.brush.color; q.fillRect(0, 0, 128, 128)
      g.fillStyle = g.createPattern(t, 'repeat')!; g.globalAlpha = 0.85
    } else g.fillStyle = this.brush.color
    for (const pts of this.mirror ? [this.samples, mirrored(this.samples, INK_W)] : [this.samples]) g.fill(path(strokeShape(pts, this.brush, this.stylus, done)))
  }
  /** The bare line, for scissors. */
  get line(): Pt[] { return this.samples.map(([x, y]) => [x, y]) }
}

const WEAVES: Record<Weave, (g: CanvasRenderingContext2D, n: number) => void> = {
  plain: () => {},
  stripe: (g, n) => g.fillRect(0, 0, n, n / 5),
  check: (g, n) => { g.fillRect(0, 0, n, n / 3); g.fillRect(0, 0, n / 3, n) },
  dot: (g, n) => { g.beginPath(); g.arc(n / 2, n / 2, n / 5, 0, 7); g.fill() },
  knit: (g, n) => { g.lineWidth = n / 9; g.beginPath(); g.moveTo(0, n * 0.2); g.lineTo(n / 2, n * 0.8); g.lineTo(n, n * 0.2); g.stroke() },
}
/** Cloth with nothing drawn on it. */
export function weave(g: CanvasRenderingContext2D, m: Pick<Material, 'color' | 'weave'>, w: number, h: number, tile = 26, print?: CanvasImageSource) {
  g.fillStyle = m.color; g.fillRect(0, 0, w, h)
  if (print) g.drawImage(print, 0, 0, w, h) // dyed into the cloth, so the weave shows over it
  const t = sheet(undefined, tile, tile), q = t.getContext('2d')!
  q.fillStyle = q.strokeStyle = 'rgba(30,40,90,.22)'; WEAVES[m.weave](q, tile)
  g.fillStyle = g.createPattern(t, 'repeat')!; g.fillRect(0, 0, w, h)
}
/** Material and ink meet here and nowhere else. */
export function cloth(ink: CanvasImageSource | undefined, m: Pick<Material, 'color' | 'weave'>, finish: Finish = 'drawn'): HTMLCanvasElement {
  const c = sheet(), g = c.getContext('2d')!
  weave(g, m, INK_W, INK_H, 26, ink && finish === 'smooth' ? smoothed(ink) : undefined)
  if (ink && finish === 'drawn') g.drawImage(ink, 0, 0)
  return c
}
function smoothed(ink: CanvasImageSource) {
  const half = halfSize(ink), s = smoothInk(half), c = sheet(undefined, half.width, half.height)
  c.getContext('2d')!.putImageData(new ImageData(s.data as Uint8ClampedArray<ArrayBuffer>, s.width, s.height), 0, 0); return c
}
/** Closed shapes on a layer, traced at half size, in page metres. */
export const halfSize = (from: CanvasImageSource) => sheet(from, INK_W / 2, INK_H / 2).getContext('2d')!.getImageData(0, 0, INK_W / 2, INK_H / 2)
export const fromHalf = ([x, y]: Pt): Pt => fromInk([x * 2, y * 2])
