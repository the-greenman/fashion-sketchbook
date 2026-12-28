import type { Pt } from './geom.ts'

/** The part of a sheet that is seen, in the sheet's own measure. A sheet pulled larger is a smaller window. */
export interface Window { x: number; y: number; w: number; h: number }
/** how many times as large a sheet can be pulled */
export const LARGEST = 12

/** The smallest window that shows a whole sheet, `w` by `h`, in a frame of this shape (its width over its height). */
export function whole(w: number, h: number, shape: number): Window { const W = Math.max(w, h * shape), H = W / shape; return { x: (w - W) / 2, y: (h - H) / 2, w: W, h: H } }
/** A window kept on the sheet: no wider than all of it, no closer than LARGEST, and not past an edge. */
export function within(v: Window, full: Window): Window {
  const w = Math.max(full.w / LARGEST, Math.min(full.w, v.w)), h = (w * full.h) / full.w, x = v.x + (v.w - w) / 2, y = v.y + (v.h - h) / 2
  return { x: Math.max(full.x, Math.min(full.x + full.w - w, x)), y: Math.max(full.y, Math.min(full.y + full.h - h, y)), w, h }
}
/** Two fingers, or a wheel, on a frame `wide` pixels across: what lay under `at` before it moved `by` lies under it still, `zoom` times as large. */
export function pulled(v: Window, full: Window, wide: number, { by, zoom, at }: { by: Pt; zoom: number; at: Pt }): Window {
  const w = Math.max(full.w / LARGEST, Math.min(full.w, v.w / zoom)), was = v.w / wide, now = w / wide
  return within({ x: v.x + (at[0] - by[0]) * was - at[0] * now, y: v.y + (at[1] - by[1]) * was - at[1] * now, w, h: (w * full.h) / full.w }, full)
}
/** The same window moved so that a place is in the middle of it, if it was not to be seen. */
export function showing(v: Window, full: Window, q: Pt): Window { return q[0] > v.x && q[0] < v.x + v.w && q[1] > v.y && q[1] < v.y + v.h ? v : within({ ...v, x: q[0] - v.w / 2, y: q[1] - v.h / 2 }, full) }
