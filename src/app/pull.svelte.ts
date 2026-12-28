import type { Pt } from '../core/geom.ts'
import { Touches, type Point } from '../core/touch.ts'
import { pulled, showing, whole, within, type Window } from '../core/window.ts'

/** What the tool in hand does on the sheet, by places on the sheet. */
export interface Work { down(e: PointerEvent, at: Pt): void; move(e: PointerEvent, at: Pt): void; /** `lost`: it was never meant, so nothing is done */ up(lost: boolean): void; /** a finger tapped where only the pen draws */ tap(e: PointerEvent, at: Pt): void }
/** What there is to look at: the size of the sheet in its own measure, the frame it is seen in, in pixels, and whether the tool in hand makes marks (a finger may then only draw while no pen has been seen). */
export interface Frame { w: number; h: number; wide: number; high: number; marks: boolean }

/** A sheet that two fingers, a wheel or the keys pull larger and move about (I50, I53), and that hands every other touch to the tool. No markup. */
export class Pull {
  private kept = $state.raw<Window>(); private hands = new Touches(); private working?: number
  constructor(private frame: () => Frame, private work: Work) {}
  private readonly full = $derived.by(() => { const f = this.frame(); return whole(f.w, f.h, f.wide / f.high) })
  /** what is seen of the sheet */
  readonly seen = $derived.by(() => (this.kept ? within(this.kept, this.full) : this.full))
  /** how many times as large as whole */
  readonly times = $derived.by(() => this.full.w / this.seen.w)
  /** the size of one pixel on the sheet */
  readonly dot = $derived.by(() => this.seen.w / this.frame().wide)
  whole() { this.kept = undefined }
  show(q: Pt) { if (this.kept) this.kept = showing(this.seen, this.full, q) }
  /** larger or smaller about the middle, from the keys */
  by(zoom: number) { const f = this.frame(); this.pull({ by: [0, 0], zoom, at: [f.wide / 2, f.high / 2] }) }
  private pull(m: { by: Pt; zoom: number; at: Pt }) { const v = pulled(this.seen, this.full, this.frame().wide, m); this.kept = v.w > this.full.w * 0.995 ? undefined : v }

  /** where a pointer is in the frame, in pixels: the svg without its padding */
  private in(e: MouseEvent): Pt { const el = e.currentTarget as Element, r = el.getBoundingClientRect(), s = getComputedStyle(el); return [e.clientX - r.left - parseFloat(s.paddingLeft), e.clientY - r.top - parseFloat(s.paddingTop)] }
  private on(p: Pt): Pt { const v = this.seen; return [v.x + p[0] * this.dot, v.y + p[1] * this.dot] }
  private point(e: PointerEvent): Point { const [x, y] = this.in(e); return { id: e.pointerId, type: e.pointerType === 'pen' || e.pointerType === 'touch' ? e.pointerType : 'mouse', x, y, t: e.timeStamp } }
  private stop() { if (this.working !== undefined) { this.working = undefined; this.work.up(true) } }
  down(e: PointerEvent) {
    if (e.button) return; const { marks } = this.frame(), did = this.hands.down(this.point(e), marks); if (did === 'palm') return
    if (did === 'stop') return this.stop()
    const first = did === 'wait' && !marks && this.hands.fingers === 1 && this.working === undefined // what makes no marks may be held by a finger, pen or no pen
    if (did === 'wait' && !first) { if (!marks) this.stop(); return } // a second finger: it is the sheet that is meant
    this.stop(); this.working = e.pointerId; this.work.down(e, this.on(this.in(e)))
  }
  move(e: PointerEvent) { const m = this.hands.move(this.point(e)); if (e.pointerId === this.working) this.work.move(e, this.on(this.in(e))); else if (typeof m === 'object' && this.working === undefined) this.pull(m) }
  up(e: PointerEvent, lost = false) {
    const did = this.hands.up(this.point(e)); if (e.pointerId === this.working) { this.working = undefined; this.work.up(lost) } else if (did === 'tap' && !lost && this.frame().marks) this.work.tap(e, this.on(this.in(e)))
  }
  /** A pinch on a trackpad comes as a wheel with Ctrl. The wheel alone moves a sheet that is larger than whole. */
  wheel(e: WheelEvent) { e.preventDefault(); if (this.working !== undefined) return; const k = e.deltaMode ? 16 : 1, at = this.in(e); if (e.ctrlKey || e.metaKey) this.pull({ by: [0, 0], zoom: Math.exp((-e.deltaY * k) / 300), at }); else if (this.kept) { const by: Pt = e.shiftKey && !e.deltaX ? [-e.deltaY * k, 0] : [-e.deltaX * k, -e.deltaY * k]; this.pull({ by, zoom: 1, at }) } }
}
