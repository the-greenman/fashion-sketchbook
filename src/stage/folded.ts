import { empty, fold, unfold } from '../core/fold.ts'

type C = HTMLCanvasElement
/**
 * The drawings of a notebook, of which only a few are open at a time. A tablet has little room for canvases (some 300 MB for a whole page, and a drawing is 6), and when it runs out they are blank from one moment to the next.
 * So every finished drawing is folded up small, and its canvas is emptied once others are in use. `whole` gives it back at once. What is folded up also mends a canvas the tablet has wiped.
 * A drawing in here is finished: a stroke makes a new one.
 */
export class Folded {
  private known = new WeakMap<C, { w: number; h: number; px?: Uint32Array }>(); /** those with their pixels, the one used last at the end */ private open = new Set<C>(); private timer?: ReturnType<typeof setTimeout>
  constructor(/** how many stay open */ private most = 6) {}
  add(c: C) { if (this.known.has(c) || !c.width || !c.height) return c; this.known.set(c, { w: c.width, h: c.height }); this.open.add(c); this.soon(); return c }
  /** The drawing with its pixels, to be used now. Any other canvas is given back as it is. */
  whole<T>(x: T): T { const c = x as unknown as C, k = this.known.get(c); if (!k) return x; if (!this.open.delete(c)) this.fill(c, k); this.open.add(c); if (this.open.size > this.most) this.soon(); return x }
  /** Look whether the tablet has wiped a drawing, and put it back if so. True if it had. */
  mend(c: C) { const k = this.known.get(c); if (!k?.px || empty(k.px) || !this.open.has(c) || !blank(c)) return false; this.fill(c, k); return true }
  mendAll() { return [...this.open].filter((c) => this.mend(c)).length > 0 }
  get opened() { return this.open.size }
  /** Fold what is new, and shut what has not been used for longest. */
  tidy() {
    clearTimeout(this.timer); this.timer = undefined
    for (const c of this.open) { const k = this.known.get(c)!; if (!k.px) { const g = c.getContext('2d'); if (g) k.px = fold(new Uint32Array(g.getImageData(0, 0, k.w, k.h).data.buffer)) } }
    for (const c of this.open) { if (this.open.size <= this.most) break; if (!this.known.get(c)!.px) continue; this.open.delete(c); c.width = c.height = 0 }
  }
  /** not in the middle of anything: whoever asked for a drawing is done with it by then */
  private soon() { if (this.open.size > this.most * 4) { clearTimeout(this.timer); this.timer = undefined } this.timer ??= setTimeout(() => this.tidy(), this.open.size > this.most * 4 ? 0 : 150) }
  private fill(c: C, { w, h, px }: { w: number; h: number; px?: Uint32Array }) { c.width = w; c.height = h; if (px) c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(unfold(px, w * h).buffer), w, h), 0, 0) }
}
/** Nothing is seen on it, looked at small. A thin line may be missed, and then it is only put back as it was. */
function blank(c: C) { const s = Object.assign(document.createElement('canvas'), { width: 32, height: 48 }), g = s.getContext('2d'); if (!g) return true; g.drawImage(c, 0, 0, 32, 48); const d = g.getImageData(0, 0, 32, 48).data; s.width = s.height = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) return false; return true }
