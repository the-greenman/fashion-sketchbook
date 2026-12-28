import type { Pt } from './geom.ts'

/** One pointer, as any screen reports it. `t` is in milliseconds. */
export interface Point { id: number; type: 'pen' | 'touch' | 'mouse'; x: number; y: number; t: number }
export type Move = { by: Pt; zoom: number; /** radians, clockwise on the screen */ turn: number; at: Pt }

/** How long after the pen lifts a touch still counts as the hand that held it. */
const PALM = 400, TAP = 300, STILL = 10
/**
 * Who does what: the pen marks, fingers move things. Two fingers tapped undo, three redo.
 * Until a pen has been seen a finger draws, so it works without one.
 */
export class Touches {
  penned = false
  private drawing?: number
  private lifted = -Infinity
  private palms = new Set<number>()
  private on = new Map<number, { from: Pt; at: Pt }>()
  private most = 0
  private since = 0
  private moved = false

  /** a finger is resting on something, on purpose */
  get held() { return this.penned && this.on.size > 0 }
  /** how many fingers are down, palms left out */
  get fingers() { return this.on.size }
  /** `stop` means a second finger came down at once: what the first began was never a line. `marks`: what is in hand makes marks. If not, a finger never draws, pen or no pen. */
  down(e: Point, marks = true): 'draw' | 'wait' | 'palm' | 'stop' {
    if (e.type !== 'touch') { this.penned ||= e.type === 'pen'; this.drawing = e.id; this.moved = true; return 'draw' } // a finger the pen worked beside was holding, not tapping
    if (this.penned && (this.drawing !== undefined || e.t - this.lifted < PALM)) { this.palms.add(e.id); return 'palm' }
    if (!this.on.size) { this.since = e.t; this.moved = false; this.most = 0 }
    this.on.set(e.id, { from: [e.x, e.y], at: [e.x, e.y] }); this.most = Math.max(this.most, this.on.size)
    if (this.penned || !marks) return 'wait'
    if (this.on.size === 1) { this.drawing = e.id; return 'draw' }
    if (this.drawing === undefined || e.t - this.since > TAP) return 'wait'
    this.drawing = undefined; return 'stop'
  }
  /** `draw`, or how far two fingers have moved, spread and turned, and about where. */
  move(e: Point): 'draw' | Move | undefined {
    const f = this.on.get(e.id), old = this.two()
    if (f) { f.at = [e.x, e.y]; this.moved ||= Math.hypot(e.x - f.from[0], e.y - f.from[1]) > STILL }
    if (e.id === this.drawing) return 'draw'
    const now = this.two(); if (!f || !old || !now || !this.moved) return
    return { by: [now.at[0] - old.at[0], now.at[1] - old.at[1]], zoom: now.apart / (old.apart || 1), turn: Math.atan2(Math.sin(now.way - old.way), Math.cos(now.way - old.way)), at: now.at }
  }
  up(e: Point): 'line' | 'tap' | 'undo' | 'redo' | undefined {
    this.palms.delete(e.id); this.on.delete(e.id)
    if (e.id === this.drawing) { this.drawing = undefined; if (e.type === 'pen') this.lifted = e.t; return 'line' }
    if (this.on.size || !this.most) return
    const n = this.most; this.most = 0
    return this.moved || e.t - this.since > TAP ? undefined : ([, 'tap', 'undo', 'redo'] as const)[n]
  }
  private two() {
    if (this.on.size !== 2) return
    const [a, b] = [...this.on.values()].map((f) => f.at); return { at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as Pt, apart: Math.hypot(a[0] - b[0], a[1] - b[1]), way: Math.atan2(b[1] - a[1], b[0] - a[0]) }
  }
}
