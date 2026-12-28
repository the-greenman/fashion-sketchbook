import { strokeShape, mirrored, type Brush, type Sample } from '../core/brush.ts'
import { fromUV, PAGE, toUV } from '../core/figure.ts'
import type { Pt } from '../core/geom.ts'
import { clothOf, printOf, type Cloth, type Made, type Print } from '../core/cloth.ts'
import { ACROSS } from '../core/library.ts'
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
export function tooth() {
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
    this.base = base ?? sheet(); this.result = sheet(this.base, this.base.width, this.base.height); this.brush = brush; this.stylus = stylus; this.mirror = mirror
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
  /** A whole stroke at once, drawn finished. */
  run(s: Sample[]) { if (!s.length) return this; this.samples = s.slice(0, -1); this.add(s.at(-1)!, true); return this }
  /** The bare line, for scissors. */
  get line(): Pt[] { return this.samples.map(([x, y]) => [x, y]) }
}

/** One repeat of cloth, and how much of the world it covers, in metres. */
const TILE = 512; export const REPEAT = ACROSS
type G = CanvasRenderingContext2D
const lines = (g: G, a: string, step: number, w: number, slant = 0) => { g.strokeStyle = a; g.lineWidth = w; g.beginPath(); for (let i = -512; i < 1024; i += step) { g.moveTo(i, 0); g.lineTo(i + slant, 512) } g.stroke() }
const D = 'rgba(20,25,60,.10)', L = 'rgba(255,255,255,.14)', DYES: Record<string, string> = { dark: 'rgba(20,25,60,.34)', light: 'rgba(255,255,255,.85)' }
/** A print as it lies on a tile. What runs over the edge of a repeat is drawn by its neighbour, and there is a row of neighbours all round. */
function printed(g: G, p: Print) {
  if (!p.marks.length) return; const one = Math.round(TILE / p.times), px = one * p.times, c = px === TILE ? undefined : sheet(undefined, px, px), k = c ? c.getContext('2d')! : g, u = one / 100 // a repeat is a whole number of pixels, or its edges would show
  k.save(); k.lineCap = k.lineJoin = 'round'
  for (const m of p.marks) {
    const shape = new Path2D(m.shape === 'path' ? m.d : undefined); if (m.shape === 'dot') shape.arc(0, 0, m.r, 0, 7); if (m.shape === 'box') shape.rect(0, 0, m.w, m.h)
    if (m.fill) k.fillStyle = DYES[m.fill] ?? m.fill; if (m.line) { k.strokeStyle = DYES[m.line] ?? m.line; k.lineWidth = m.width! }
    for (let i = -1; i <= p.times; i++) for (let j = -1; j <= p.times; j++) for (const [x, y] of m.at ?? [[0, 0]]) { k.setTransform(u, 0, 0, u, i * one + x * u, j * one + y * u); if (m.fill) k.fill(shape); if (m.line) k.stroke(shape) }
  }
  k.restore(); if (c) g.drawImage(c, 0, 0, TILE, TILE)
}
const SURFACE: Record<Cloth['surface'], (g: G) => void> = {
  smooth: () => {},
  twill: (g) => { lines(g, D, 8, 3, 512); lines(g, L, 16, 2, 512) },
  knit: (g) => lines(g, D, 8, 2.5),
  wool: (g) => { for (let y = 0; y < 512; y += 16) for (let x = 0; x < 512; x += 16) { g.fillStyle = (x + y) % 32 ? D : L; g.fillRect(x, y, 8, 8); g.fillRect(x + 8, y + 8, 8, 8) } },
}
const tiles = new Map<string, HTMLCanvasElement>()
/** One repeat of the cloth: colour, then print, then the cloth's own surface. The only place the three meet. A colour taken from the drawing is not in the tile, because it does not repeat. */
export function tile(m: Made, /** the prints the notebook has of its own */ own?: readonly Print[]): HTMLCanvasElement {
  const p = printOf(m, own), key = [m.cloth, m.colour, p.id, own?.includes(p) ? JSON.stringify([p.times, p.marks]) : ''].join(); let c = tiles.get(key); if (c) return c
  c = sheet(undefined, TILE, TILE); const g = c.getContext('2d')!; if (m.colour !== 'drawing') { g.fillStyle = m.colour; g.fillRect(0, 0, TILE, TILE) }
  printed(g, p); SURFACE[clothOf(m).surface](g); if (tiles.size > 60) tiles.clear(); tiles.set(key, c); return c
}
/** A cutting to choose by, with the light on it that tells satin from cotton and chiffon from both. */
export function cutting(m: Made, own?: readonly Print[], w = 96, h = 60): HTMLCanvasElement {
  const c = sheet(undefined, w, h), g = c.getContext('2d')!, { shine, sheer } = clothOf(m)
  if (sheer) { g.fillStyle = '#6d7690'; for (let i = 0; i < w; i += 24) g.fillRect(i, 0, 12, h); g.globalAlpha = 1 - sheer * 1.8 }
  if (m.colour === 'drawing') { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h) }
  g.drawImage(tile(m, own), 0, 0, 240, 240); g.globalAlpha = 1
  if (shine) { const s = g.createLinearGradient(0, 0, w, h); for (const [at, a] of [[0, 0], [0.35, 0.75], [0.5, 0.1], [0.7, 0.55], [1, 0]]) s.addColorStop(at, `rgba(255,255,255,${a})`); g.fillStyle = s; g.fillRect(0, 0, w, h) }
  return c
}
/** What was put on a garment by hand: the sketch, and what was painted on its cloth. */
export interface Marks { ink?: CanvasImageSource; paint?: CanvasImageSource }
/**
 * A garment as the page can show it. `drawing`: the sketch on white paper. `cloth`: what it is made of, with the paint on it and
 * as much of the sketch as it asks for. `glass`: only what lies over the cloth, for cloth that has its own grain.
 */
export function look({ ink, paint }: Marks, m: Made, as: 'drawing' | 'cloth' | 'glass', own?: readonly Print[]): HTMLCanvasElement {
  const c = sheet(), g = c.getContext('2d')!
  if (as !== 'glass') { g.fillStyle = '#fff'; g.fillRect(0, 0, INK_W, INK_H) }
  if (as === 'drawing') { if (ink) g.drawImage(ink, 0, 0); return c }
  if (as === 'cloth') {
    if (ink && m.colour === 'drawing') g.drawImage(smoothed(ink), 0, 0, INK_W, INK_H)
    const p = g.createPattern(tile(m, own), 'repeat')!, k = ((REPEAT / PAGE.w) * INK_W) / TILE; p.setTransform(new DOMMatrix([k, 0, 0, k, INK_W / 2, 0])); g.fillStyle = p; g.fillRect(0, 0, INK_W, INK_H)
  }
  if (ink && m.sketch) { g.globalAlpha = m.sketch; g.drawImage(ink, 0, 0); g.globalAlpha = 1 }
  if (paint) g.drawImage(paint, 0, 0)
  return c
}
function smoothed(ink: CanvasImageSource) {
  const half = halfSize(ink), s = smoothInk(half), c = sheet(undefined, half.width, half.height)
  c.getContext('2d')!.putImageData(new ImageData(s.data as Uint8ClampedArray<ArrayBuffer>, s.width, s.height), 0, 0); return c
}
/** Closed shapes on a layer, traced at half size, in page metres. */
export const halfSize = (from: CanvasImageSource) => sheet(from, INK_W / 2, INK_H / 2).getContext('2d')!.getImageData(0, 0, INK_W / 2, INK_H / 2)
export const fromHalf = ([x, y]: Pt): Pt => fromInk([x * 2, y * 2])

/** A sheet's pixels as a file to keep, and back. */
export const inkBlob = (c: HTMLCanvasElement) => new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('The drawing could not be kept.'))), 'image/png'))
export async function inkFrom(b: Blob): Promise<HTMLCanvasElement> { const i = await createImageBitmap(b), c = sheet(i, i.width, i.height); i.close(); return c }
