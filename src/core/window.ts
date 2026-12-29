import type { Pt } from './geom.ts'

/** A part of a sheet, in the sheet's own measure. */
export interface Window { x: number; y: number; w: number; h: number }
/** The smallest window that shows a whole sheet, `w` by `h`, in a frame of this shape (its width over its height). */
export function whole(w: number, h: number, shape: number): Window { const W = Math.max(w, h * shape), H = W / shape; return { x: (w - W) / 2, y: (h - H) / 2, w: W, h: H } }
/** A sheet as it lies on the table, in pixels. */
export interface Lies { x: number; y: number; w: number; h: number }
/** A sheet kept in the room there is: no smaller than it lies at `rest`, and never pulled so far that the room is bare while there is sheet left to fill it. */
export function lying(r: Lies, rest: Lies, room: Lies, most: number): Lies {
  const w = Math.max(rest.w, Math.min(rest.w * most, r.w)), h = (w * rest.h) / rest.w, keep = (at: number, long: number, from: number, space: number) => Math.max(Math.min(from, from + space - long), Math.min(Math.max(from, from + space - long), at))
  return { x: keep(r.x, w, room.x, room.w), y: keep(r.y, h, room.y, room.h), w, h }
}
/** The sheet as large as the room holds all of it. */
export function filling(rest: Lies, room: Lies): Lies { const w = Math.max(rest.w, Math.min(room.w, (room.h * rest.w) / rest.h)), h = (w * rest.h) / rest.w; return { x: room.x + (room.w - w) / 2, y: room.y + (room.h - h) / 2, w, h } }
/** Two fingers on a sheet that itself grows: what lay under them lies under them still. */
export function spread(r: Lies, rest: Lies, room: Lies, { by, zoom, at }: { by: Pt; zoom: number; at: Pt }, most: number): Lies {
  const w = Math.max(rest.w, Math.min(rest.w * most, r.w * zoom)), k = w / r.w; return lying({ x: at[0] - (at[0] - by[0] - r.x) * k, y: at[1] - (at[1] - by[1] - r.y) * k, w, h: r.h * k }, rest, room, most)
}
/** What of a window is in the room, when the sheet it shows lies at `r`, one pixel of which is `dot` of the sheet. */
export function inRoom(v: Window, r: Lies, dot: number, room: Lies): Window { const x0 = Math.max(r.x, room.x), y0 = Math.max(r.y, room.y), x1 = Math.min(r.x + r.w, room.x + room.w), y1 = Math.min(r.y + r.h, room.y + room.h); return { x: v.x + (x0 - r.x) * dot, y: v.y + (y0 - r.y) * dot, w: Math.max(0, x1 - x0) * dot, h: Math.max(0, y1 - y0) * dot } }
