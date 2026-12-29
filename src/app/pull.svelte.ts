import type { Pt } from '../core/geom.ts'
import { Touches, type Point } from '../core/touch.ts'
import { filling, lying, spread, type Lies } from '../core/window.ts'

/** What the tool in hand does on the sheet, by places on the sheet. */
export interface Work { down(e: PointerEvent, at: Pt): void; move(e: PointerEvent, at: Pt): void; /** `lost`: it was never meant, so nothing is done */ up(lost: boolean): void; /** a finger tapped where only the pen draws */ tap(e: PointerEvent, at: Pt): void; /** two or three fingers tapped at once, anywhere on the sheet */ taps?(way: 'undo' | 'redo'): void }
/** Who the hand on a sheet belongs to: two fingers or a wheel pull the sheet, and every other touch goes to the tool. What pulling does is for the sheet to say. */
abstract class Sheet {
  private hands = new Touches(); private working?: number
  constructor(private work: Work) {}
  protected abstract get marks(): boolean
  protected abstract get larger(): boolean
  protected abstract pull(m: { by: Pt; zoom: number; at: Pt }): void
  /** where a pointer is, in pixels, and where that is on the sheet */
  protected abstract in(e: MouseEvent): Pt
  protected abstract on(p: Pt): Pt
  private point(e: PointerEvent): Point { const [x, y] = this.in(e); return { id: e.pointerId, type: e.pointerType === 'pen' || e.pointerType === 'touch' ? e.pointerType : 'mouse', x, y, t: e.timeStamp } }
  private stop() { if (this.working !== undefined) { this.working = undefined; this.work.up(true) } }
  down(e: PointerEvent) {
    if (e.button > 0) return; const marks = this.marks, did = this.hands.down(this.point(e), marks); if (did === 'palm') return
    if (did === 'stop') return this.stop()
    const first = did === 'wait' && !marks && this.hands.fingers === 1 && this.working === undefined // what makes no marks may be held by a finger, pen or no pen
    if (did === 'wait' && !first) { if (!marks) this.stop(); return } // a second finger: it is the sheet that is meant
    this.stop(); this.working = e.pointerId; this.work.down(e, this.on(this.in(e)))
  }
  move(e: PointerEvent) {
    if (e.pointerType === 'pen' && e.buttons & 1 && this.working === undefined) return this.down(e) // the pen is on the paper and nobody said it came down: an iPad that looks for handwriting can keep that to itself, and the line would never start
    const m = this.hands.move(this.point(e)); if (e.pointerId === this.working) this.work.move(e, this.on(this.in(e))); else if (typeof m === 'object' && this.working === undefined) this.pull(m)
  }
  up(e: PointerEvent, lost = false) {
    const did = this.hands.up(this.point(e)); if (e.pointerId === this.working) { this.working = undefined; this.work.up(lost) } else if ((did === 'undo' || did === 'redo') && !lost) this.work.taps?.(did); else if (did === 'tap' && !lost && this.marks) this.work.tap(e, this.on(this.in(e)))
  }
  /** A pinch on a trackpad comes as a wheel with Ctrl. The wheel alone moves a sheet that is larger than whole. */
  wheel(e: WheelEvent) { e.preventDefault(); if (this.working !== undefined) return; const k = e.deltaMode ? 16 : 1, at = this.in(e); if (e.ctrlKey || e.metaKey) this.pull({ by: [0, 0], zoom: Math.exp((-e.deltaY * k) / 300), at }); else if (this.larger) { const by: Pt = e.shiftKey && !e.deltaX ? [-e.deltaY * k, 0] : [-e.deltaX * k, -e.deltaY * k]; this.pull({ by, zoom: 1, at }) } }
}

/** Any sheet (I50): it grows on the table itself, from where it lies at rest to all the room there is and past it. While it is larger, the table is out of the way. `host` is where the table begins on the screen. */
export class Laid extends Sheet {
  private kept = $state.raw<Lies>()
  constructor(private table: () => { rest: Lies; room: Lies; marks: boolean; host: Pt; /** how many times as large it can be pulled */ most: number }, work: Work) { super(work) }
  protected get marks() { return this.table().marks }
  protected get larger() { return !!this.kept }
  /** where the sheet lies now */
  readonly lies = $derived.by(() => { const { rest, room, most } = this.table(); return this.kept ? lying(this.kept, rest, room, most) : rest })
  readonly times = $derived.by(() => this.lies.w / this.table().rest.w)
  /** only the page: the table is away */
  get only() { return !!this.kept }
  lay() { const { rest, room } = this.table(); this.kept = filling(rest, room) }
  whole() { this.kept = undefined }
  by(zoom: number) { const { room } = this.table(); this.pull({ by: [0, 0], zoom, at: [room.x + room.w / 2, room.y + room.h / 2] }) }
  /** Move the sheet so that a place on the table is in the middle of the room, if it was not to be seen. */
  show([x, y]: Pt) { const { room } = this.table(); if (this.kept && (x < room.x || y < room.y || x > room.x + room.w || y > room.y + room.h)) this.pull({ by: [room.x + room.w / 2 - x, room.y + room.h / 2 - y], zoom: 1, at: [room.x + room.w / 2, room.y + room.h / 2] }) }
  protected pull(m: { by: Pt; zoom: number; at: Pt }) { const { rest, room, most } = this.table(), r = spread(this.lies, rest, room, m, most); this.kept = r.w < rest.w * 1.005 ? undefined : r }
  protected in(e: MouseEvent): Pt { const [x, y] = this.table().host; return [e.clientX - x, e.clientY - y] }
  protected on(p: Pt): Pt { const r = this.lies; return [(p[0] - r.x) / r.w, (p[1] - r.y) / r.h] }
}
