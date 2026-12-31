import { strokeShape, mirrored, type Brush, type Sample } from '../core/brush.ts'
import { fromUV, PAGE, toUV } from '../core/figure.ts'
import type { Pt } from '../core/geom.ts'
import { clothOf, printOf, PRINTS, type Cloth, type Made, type Print } from '../core/cloth.ts'
import { ACROSS } from '../core/library.ts'
import { affine, seenFrom, type Placed } from '../core/placed.ts'
import { smoothInk } from '../core/smooth.ts'
import { Folded } from './folded.ts'

/** Every ink layer has this size, whatever the screen. */
export const INK_W = 1024, INK_H = Math.round((INK_W * PAGE.h) / PAGE.w)
export const toInk = (p: Pt): Pt => { const [u, v] = toUV(p); return [u * INK_W, (1 - v) * INK_H] }
export const fromInk = ([x, y]: Pt): Pt => fromUV([x / INK_W, 1 - y / INK_H])

/** every drawing of the notebook: whoever reads its pixels asks here for them (`inks.whole`) */
export const inks = new Folded()
export function sheet(from?: CanvasImageSource, w = INK_W, h = INK_H): HTMLCanvasElement {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h })
  if (from) c.getContext('2d')!.drawImage(inks.whole(from), 0, 0, w, h)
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
  private samples: Sample[] = []; /** the tooth of the paper in the colour of the crayon */ private wax?: HTMLCanvasElement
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
    g.globalCompositeOperation = 'copy'; g.globalAlpha = 1; g.drawImage(inks.whole(this.base), 0, 0)
    g.globalCompositeOperation = this.brush.kind === 'eraser' ? 'destination-out' : 'source-over'
    if (this.brush.kind === 'crayon') {
      if (!this.wax) { const t = (this.wax = sheet(tooth(), 128, 128)), q = t.getContext('2d')!; q.globalCompositeOperation = 'source-in'; q.fillStyle = this.brush.color; q.fillRect(0, 0, 128, 128) } // once a stroke, not once for every step of the pen
      g.fillStyle = g.createPattern(this.wax, 'repeat')!; g.globalAlpha = 0.85
    } else g.fillStyle = this.brush.color
    for (const pts of this.mirror ? [this.samples, mirrored(this.samples, INK_W)] : [this.samples]) g.fill(path(strokeShape(pts, this.brush, this.stylus, done)))
  }
  /** A whole stroke at once, drawn finished. */
  run(s: Sample[]) { if (!s.length) return this; this.samples = s.slice(0, -1); this.add(s.at(-1)!, true); return this }
  /** The bare line, for scissors. */
  get line(): Pt[] { return this.samples.map(([x, y]) => [x, y]) }
}

/** One repeat of cloth, and how much of the world it covers, in metres. */
export const TILE = 512; export const REPEAT = ACROSS
type G = CanvasRenderingContext2D
const lines = (g: G, a: string, step: number, w: number, slant = 0) => { g.strokeStyle = a; g.lineWidth = w; g.beginPath(); for (let i = -512; i < 1024; i += step) { g.moveTo(i, 0); g.lineTo(i + slant, 512) } g.stroke() }
const D = 'rgba(20,25,60,.10)', L = 'rgba(255,255,255,.14)', DYES: Record<string, string> = { dark: 'rgba(20,25,60,.34)', light: 'rgba(255,255,255,.85)' }
/** A print as it lies on a tile. What runs over the edge of a repeat is drawn by its neighbour, and there is a row of neighbours all round. */
function printed(g: G, p: Print) {
  if (!p.marks.length) return; const one = Math.round(TILE / p.times), px = one * p.times, c = px === TILE ? undefined : sheet(undefined, px, px), k = c ? c.getContext('2d')! : g, u = one / 100 // a repeat is a whole number of pixels, or its edges would show
  const all = Array.from({ length: p.times + 2 }, (_, i) => i - 1)
  draw(k, p, u, all.flatMap((i) => all.map((j): Pt => [i * one, j * one]))); if (c) g.drawImage(c, 0, 0, TILE, TILE)
}
/** What is drawn in a print's repeat, at each of these places, the lowest mark first in all of them. `u` is a hundredth of the repeat. */
function draw(k: G, p: Print, u: number, spots: Pt[]) {
  k.save(); k.lineCap = k.lineJoin = 'round'; const was = k.getTransform()
  for (const m of p.marks) {
    const shape = new Path2D(m.shape === 'path' ? m.d : undefined); if (m.shape === 'dot') shape.arc(0, 0, m.r, 0, 7); if (m.shape === 'box') shape.rect(0, 0, m.w, m.h)
    if (m.fill) k.fillStyle = DYES[m.fill] ?? m.fill; if (m.line) { k.strokeStyle = DYES[m.line] ?? m.line; k.lineWidth = m.width! }
    for (const [i, j] of spots) for (const [x, y] of m.at ?? [[0, 0]]) { k.setTransform(was); k.transform(u, 0, 0, u, i + x * u, j + y * u); if (m.fill) k.fill(shape); if (m.line) k.stroke(shape) }
  }
  k.restore()
}
/** The prints put on a garment once, as they are seen from one side, on a layer the size of a page. From behind the layer is the other way round, as the cloth of the back takes it. */
function placedOn(g: G, placed: readonly Placed[] | undefined, side: 'front' | 'back', own?: readonly Print[]) {
  const px = INK_W / PAGE.w
  for (const { p, over } of seenFrom(placed, side)) {
    if (p.side === 'round') continue // it goes along the cloth: `ringed`
    const print = [...(own ?? []), ...PRINTS].find((q) => q.id === p.print); if (!print) continue; const w = p.wide * px, row = p.row ?? 1, [x, y] = toInk(p.at)
    g.save(); if (side === 'back' && !over) g.transform(-1, 0, 0, 1, INK_W, 0); g.translate(x, y); g.rotate(((p.turn ?? 0) * Math.PI) / 180); draw(g, print, w / 100, Array.from({ length: row }, (_, i): Pt => [(i - row / 2) * w, -w / 2])); g.restore()
  }
}
const pictures = new Map<string, string>()
/** One print by itself as a picture, with room all round for what runs over its square: three squares wide, the middle one its own. */
export function alone(p: Print): string {
  const key = JSON.stringify([p.id, p.marks]); let u = pictures.get(key); if (u) return u
  const c = sheet(undefined, 768, 768); draw(c.getContext('2d')!, p, 2.56, [[256, 256]]); u = c.toDataURL(); if (pictures.size > 40) pictures.clear(); pictures.set(key, u); return u
}
/** One print by itself on a cutting of the garment's dye, to choose by. */
export function stamp(p: Print, dye: string): string { const c = sheet(undefined, 96, 60), g = c.getContext('2d')!; g.fillStyle = dye === 'drawing' ? '#fff' : dye; g.fillRect(0, 0, 96, 60); g.translate(22, 4); draw(g, p, 0.52, [[0, 0]]); return c.toDataURL() }
/** What of a page lies on a flat piece: each thread of the piece brings its own bit along, from where it shows on the page to where it lies on the table. `threads` are three places on the page and three on the picture of the piece. */
export function carried(page: HTMLCanvasElement, w: number, h: number, threads: { from: Pt[]; to: Pt[] }[]): HTMLCanvasElement {
  const c = sheet(undefined, w, h), g = c.getContext('2d')!
  for (const { from, to } of threads) {
    const m = affine(from, to); if (!m) continue; const mid = [0, 1].map((i) => (to[0][i] + to[1][i] + to[2][i]) / 3), wide = to.map(([x, y]): Pt => { const d = Math.hypot(x - mid[0], y - mid[1]) || 1; return [x + ((x - mid[0]) / d) * 0.8, y + ((y - mid[1]) / d) * 0.8] }) // a little over its edge, or the threads would show between two
    const xs = from.map((q) => q[0]), ys = from.map((q) => q[1]), x0 = Math.max(0, Math.floor(Math.min(...xs)) - 2), y0 = Math.max(0, Math.floor(Math.min(...ys)) - 2), W = Math.min(page.width, Math.ceil(Math.max(...xs)) + 2) - x0, H = Math.min(page.height, Math.ceil(Math.max(...ys)) + 2) - y0; if (W <= 0 || H <= 0) continue
    g.save(); g.clip(path(wide)); g.transform(...m); g.drawImage(page, x0, y0, W, H, x0, y0, W, H); g.restore()
  }
  return c
}
/** A picture said again all the way round, laid on a flat piece thread by thread. `from` says where a corner of a thread is in the ring: across in pictures, with 0 in the middle of one, and down in heights of one, with 0 at its top. */
export function ringed(c: HTMLCanvasElement, p: Print, turn: number, size: number, threads: { from: Pt[]; to: Pt[] }[]) {
  // The ring is drawn once, as a strip, and each thread takes its bit of that: colours that lie over each other would show at the edge of every thread if each drew its own.
  const g = c.getContext('2d')!, spans = threads.map(({ from }) => Math.max(...from.map((q) => q[0])) - Math.min(...from.map((q) => q[0]))), many = Math.min(12, Math.ceil(Math.max(0, ...spans)) + 2), px = Math.max(32, Math.floor(Math.min(640, 4096 / many, size * 1.5))), strip = sheet(undefined, many * px, 2 * px), s = strip.getContext('2d')!
  s.scale(px, px); for (let k = -1; k <= many + 1; k++) { s.save(); s.translate(k, 1); s.rotate((turn * Math.PI) / 180); draw(s, p, 0.01, [[-0.5, -0.5]]); s.restore() }
  for (const { from, to } of threads) {
    const ys = from.map((q) => q[1]), xs = from.map((q) => q[0]); if (Math.max(...ys) < -0.5 || Math.min(...ys) > 1.5) continue; const m = affine(from, to); if (!m) continue
    const mid = [0, 1].map((i) => (to[0][i] + to[1][i] + to[2][i]) / 3), wide = to.map(([x, y]): Pt => { const d = Math.hypot(x - mid[0], y - mid[1]) || 1; return [x + ((x - mid[0]) / d) * 0.8, y + ((y - mid[1]) / d) * 0.8] })
    g.save(); g.clip(path(wide)); g.transform(...m); g.drawImage(strip, Math.floor(Math.min(...xs)), -0.5, many, 2); g.restore()
  }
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
export interface Marks { ink?: CanvasImageSource; paint?: CanvasImageSource; /** prints put on it once, as seen from this side */ placed?: { list?: readonly Placed[]; side: 'front' | 'back' } }
/**
 * A garment as the page can show it. `drawing`: the sketch on white paper. `cloth`: what it is made of, with the paint on it and
 * as much of the sketch as it asks for. `glass`: only what lies over the cloth, for cloth that has its own grain.
 */
export function look({ ink, paint, placed }: Marks, m: Made, as: 'drawing' | 'cloth' | 'glass', own?: readonly Print[]): HTMLCanvasElement {
  const c = sheet(), g = c.getContext('2d')!
  if (as !== 'glass') { g.fillStyle = '#fff'; g.fillRect(0, 0, INK_W, INK_H) }
  if (as === 'drawing') { if (ink) g.drawImage(inks.whole(ink), 0, 0); return c }
  if (as === 'cloth') {
    if (ink && m.colour === 'drawing') g.drawImage(smoothed(ink), 0, 0, INK_W, INK_H)
    const p = g.createPattern(tile(m, own), 'repeat')!, k = ((REPEAT / PAGE.w) * INK_W) / TILE; p.setTransform(new DOMMatrix([k, 0, 0, k, INK_W / 2, 0])); g.fillStyle = p; g.fillRect(0, 0, INK_W, INK_H)
  }
  if (ink && m.sketch) { g.globalAlpha = m.sketch; g.drawImage(inks.whole(ink), 0, 0); g.globalAlpha = 1 }
  if (placed) placedOn(g, placed.list, placed.side, own); if (paint) g.drawImage(inks.whole(paint), 0, 0)
  return c
}
function smoothed(ink: CanvasImageSource) {
  const half = halfSize(ink), s = smoothInk(half), c = sheet(undefined, half.width, half.height)
  c.getContext('2d')!.putImageData(new ImageData(s.data as Uint8ClampedArray<ArrayBuffer>, s.width, s.height), 0, 0); return c
}
/** Closed shapes on a layer, traced at half size, in page metres. */
export const halfSize = (from: CanvasImageSource) => { const c = sheet(from, INK_W / 2, INK_H / 2), d = c.getContext('2d')!.getImageData(0, 0, INK_W / 2, INK_H / 2); c.width = c.height = 0 /* its room is free at once, and not when somebody comes to clear up */; return d }
export const fromHalf = ([x, y]: Pt): Pt => fromInk([x * 2, y * 2])

/** A sheet's pixels as a file to keep, and back. */
/** A drawing as a file. `toBlob` waits until the page has nothing to do, a second for each drawing while a figure moves; a canvas off the screen does not wait. */
export async function inkBlob(c: HTMLCanvasElement): Promise<Blob> {
  const shut = photos.get(c); if (shut) return shut
  inks.whole(c); inks.mend(c) // never keep a page the tablet has wiped
  return blobOf(c, 'image/png')
}
async function blobOf(c: HTMLCanvasElement, type: 'image/png' | 'image/jpeg'): Promise<Blob> {
  if (typeof OffscreenCanvas === 'function' && 'convertToBlob' in OffscreenCanvas.prototype) try { const o = new OffscreenCanvas(c.width, c.height); o.getContext('2d')!.drawImage(c, 0, 0); return await o.convertToBlob({ type, quality: 0.88 }) } catch { /* the way below always works */ }
  return new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('The drawing could not be kept.'))), type, 0.88))
}
/** Photos, each a file behind a canvas without a size. A photo does not fold up small as a drawing does, so it is opened only to be looked at. */
const photos = new WeakMap<HTMLCanvasElement, Blob>(), links = new WeakMap<Blob, string>()
export function shutPhoto(b: Blob): HTMLCanvasElement { const c = sheet(undefined, 0, 0); photos.set(c, b); return c }
export const takePhoto = async (c: HTMLCanvasElement) => shutPhoto(await blobOf(c, 'image/jpeg'))
/** where a page can fetch it from */
export function photoLink(c: HTMLCanvasElement): string { const b = photos.get(c); if (!b) return ''; let l = links.get(b); if (!l) links.set(b, (l = URL.createObjectURL(b))); return l }
export async function inkFrom(b: Blob): Promise<HTMLCanvasElement> { const i = await createImageBitmap(b), c = sheet(i, i.width, i.height); i.close(); return c }
