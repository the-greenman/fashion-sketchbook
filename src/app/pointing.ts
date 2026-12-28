import { dist, inside, length, type Pt } from '../core/geom.ts'

/** Tests only (Test L): what a tap or a chalk line on a drawing means. If chalk is built, this becomes the `Spot` of the architecture. */
export type Found = { what: 'pin' | 'line' | 'piece' | 'button'; id: string } | { what: 'stretch'; id: string; from: number; to: number } | { what: 'place'; at: Pt } | { what: 'whole' }
export interface Scene { pins: { id: string; at: Pt }[]; lines: { id: string; line: Pt[] }[]; pieces: { id: string; outline: Pt[] }[]; buttons: { id: string; box: [x: number, y: number, w: number, h: number] }[] }

const middle = (l: Pt[]): Pt => [l.reduce((s, p) => s + p[0], 0) / l.length, l.reduce((s, p) => s + p[1], 0) / l.length]
/** The nearest place on a line: how far off, and how far along from 0 to 1. */
export function along(line: Pt[], p: Pt) {
  const L = length(line) || 1; let best = { d: Infinity, t: 0 }, run = 0
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i], s = dist(a, b), k = s ? Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (s * s))) : 0
    const d = dist(p, [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]); if (d < best.d) best = { d, t: (run + s * k) / L }; run += s
  }
  return best
}
const nearest = <T>(l: T[], far: (x: T) => number, within: number) => { const b = l.map((x) => ({ x, d: far(x) })).sort((a, b) => a.d - b.d)[0]; return b && b.d < within ? b.x : undefined }
const pressed = (s: Scene, [x, y]: Pt) => s.buttons.find(({ box: [a, b, w, h] }) => x >= a && y >= b && x <= a + w && y <= b + h)

/** What a tap chooses, as the sketchbook does today: a pin, a line or a piece. A second tap on the same piece takes the whole garment. `u`: drawing units in one pixel. */
export function choose(s: Scene, p: Pt, u: number, had?: Found): Found | undefined {
  const pin = nearest(s.pins, (q) => dist(q.at, p), 20 * u); if (pin) return { what: 'pin', id: pin.id }
  const line = nearest(s.lines, (l) => along(l.line, p).d, 12 * u); if (line) return { what: 'line', id: line.id }
  const piece = s.pieces.find((q) => inside(q.outline, ...p)); if (!piece) return
  return had?.what === 'piece' && had.id === piece.id ? { what: 'whole' } : { what: 'piece', id: piece.id }
}

/** What a chalk line means: a dot is the thing under it, a ring is what it goes round, and a line along an edge is that stretch of it. */
export function chalked(s: Scene, l: Pt[], u: number): Found | undefined {
  if (!l.length) return
  const mid = middle(l), size = Math.max(...l.map((p) => dist(p, l[0]))), onCloth = (p: Pt): Found | undefined => (s.pieces.some((q) => inside(q.outline, ...p)) ? { what: 'place', at: p } : undefined)
  if (size < 10 * u) { const b = pressed(s, l[0]); if (b) return { what: 'button', id: b.id }; const c = choose(s, l[0], u); return c?.what === 'piece' ? onCloth(l[0]) : c }
  if (dist(l[0], l.at(-1)!) < length(l) * 0.25) {
    const button = s.buttons.find(({ box: [x, y, w, h] }) => inside(l, x + w / 2, y + h / 2)); if (button) return { what: 'button', id: button.id }
    const pins = s.pins.filter((q) => inside(l, ...q.at)); if (pins.length === s.pins.length) return { what: 'whole' }
    const most = s.pieces.map((q) => ({ q, share: q.outline.filter((p) => inside(l, ...p)).length / q.outline.length })).sort((a, b) => b.share - a.share)[0]
    if (most && most.share > 0.7) return { what: 'piece', id: most.q.id }
    if (pins.length === 1) return { what: 'pin', id: pins[0].id }
    const line = s.lines.map((q) => ({ q, share: q.line.filter((p) => inside(l, ...p)).length / q.line.length })).sort((a, b) => b.share - a.share)[0]
    if (line && line.share > 0.8) return { what: 'line', id: line.q.id }
    return onCloth(mid) ?? (line && line.share > 0.15 ? { what: 'line', id: line.q.id } : undefined)
  }
  const by = s.lines.map((q) => { const at = l.map((p) => along(q.line, p)); return { id: q.id, off: at.reduce((t, x) => t + x.d, 0) / at.length, from: Math.min(...at.map((x) => x.t)), to: Math.max(...at.map((x) => x.t)) } }).filter((x) => x.off < 16 * u && x.to - x.from > 0.08).sort((a, b) => a.off - b.off)[0]
  if (by) return by.to - by.from > 0.85 ? { what: 'line', id: by.id } : { what: 'stretch', id: by.id, from: by.from, to: by.to }
  return onCloth(mid)
}

/** Is it what was meant? A stretch may be a little off at its ends, a place by `near`. */
export function same(a: Found | undefined, b: Found, near = 40): boolean {
  if (!a || a.what !== b.what) return false
  if (a.what === 'place' && b.what === 'place') return dist(a.at, b.at) < near
  if (a.what === 'stretch' && b.what === 'stretch') return a.id === b.id && (Math.min(a.to, b.to) - Math.max(a.from, b.from)) / (Math.max(a.to, b.to) - Math.min(a.from, b.from)) > 0.5
  return a.what === 'whole' || (a as { id: string }).id === (b as { id: string }).id
}
