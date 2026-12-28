import type { Pt } from './geom.ts'

/**
 * A print put on a garment once, or some of them in a row, instead of all over. It lies on the garment and not on a piece: its place is a place on the
 * pattern's sheet, so it runs on over every seam, and stays where it is when the pattern is cut again.
 */
export interface Placed { id: string; /** the id of a print: its one repeat is the picture */ print: string; /** `round`: one after another all the way round, body, arms and legs alike, in whole ones, so each may come out a little wider or narrower than `wide` */ side: 'front' | 'back' | 'round'; /** its middle, in body metres as seen from the side it is on */ at: Pt; /** how wide one of them is, in metres */ wide: number; /** degrees, clockwise as it is seen. Left out, it stands straight. */ turn?: number; /** how many lie side by side. Left out, one. Of those that go round there are as many as there is room for. */ row?: number }
export const SIDES = ['front', 'back', 'round'] as const, MOST_PLACED = 12, LONGEST_ROW = 24, NARROWEST = 0.02, WIDEST = 1.2

/** a place in the picture, from its middle, as a place on the sheet */
const out = (p: Placed, x: number, y: number): Pt => { const a = ((p.turn ?? 0) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return [p.at[0] + x * c + y * s, p.at[1] - x * s + y * c] }
/** and back */
const into = (p: Placed, q: Pt): Pt => { const a = ((p.turn ?? 0) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), x = q[0] - p.at[0], y = q[1] - p.at[1]; return [x * c - y * s, x * s + y * c] }
/** Its frame, from the top left, clockwise. */
export const frameOf = (p: Placed): Pt[] => { const w = (p.wide * (p.row ?? 1)) / 2, h = p.wide / 2; return [out(p, -w, h), out(p, w, h), out(p, w, -h), out(p, -w, -h)] }
/** Where its two pins are: the one at a corner says how large it is, the one above it which way up. `off` is how far above, in metres. */
export const holdsOf = (p: Placed, off: number): { size: Pt; turn: Pt } => ({ size: frameOf(p)[2], turn: out(p, 0, p.wide / 2 + off) })
export const covers = (p: Placed, q: Pt) => { const [x, y] = into(p, q); return (p.side === 'round' || Math.abs(x) <= (p.wide * (p.row ?? 1)) / 2) && Math.abs(y) <= p.wide / 2 }

const fine = (v: number) => Math.round(v * 1e4) / 1e4 + 0, held = (v: number, a: number, b: number) => fine(Math.max(a, Math.min(b, v)))
export const moved = (p: Placed, by: Pt): Placed => ({ ...p, at: [held(p.at[0] + by[0], -0.9, 0.9), held(p.at[1] + by[1], 0, 2)] })
/** As large as it is when its corner is at `q`: the middle stays. */
export const sized = (p: Placed, q: Pt): Placed => { const [x, y] = into(p, q), w = (p.row ?? 1) / 2, h = 0.5; return { ...p, wide: held((x * w - y * h) / (w * w + h * h), NARROWEST, WIDEST) } }
/** Turned until its top points at `q`. Near a quarter turn it stands straight. */
export const turned = (p: Placed, q: Pt): Placed => { const { turn: _, ...rest } = p, a = Math.round((Math.atan2(q[0] - p.at[0], q[1] - p.at[1]) * 180) / Math.PI), near = Math.round(a / 90) * 90, t = Math.abs(a - near) < 4 ? near : a; return t % 360 ? { ...rest, turn: t } : rest }
/** What is seen of it from one side: as it lies, or turned over if it was put on the other side and comes through. */
export const seenFrom = (l: readonly Placed[] | undefined, side: 'front' | 'back'): { p: Placed; over: boolean }[] => (l ?? []).filter((p) => p.side === side || p.side === 'round').map((p) => ({ p, over: p.side === 'round' && side === 'back' }))

/** Only what can be read, on a print that is there. */
export const readPlaced = (l: unknown, known: (print: string) => boolean): Placed[] => (Array.isArray(l) ? l : []).filter((p) => p && typeof p.id === 'string' && known(p.print) && SIDES.includes(p.side) && Array.isArray(p.at) && p.at.length === 2 && p.at.every(Number.isFinite) && p.wide >= NARROWEST && p.wide <= WIDEST && (p.turn === undefined || Number.isFinite(p.turn)) && (p.row === undefined || (Number.isInteger(p.row) && p.row >= 1 && p.row <= LONGEST_ROW))).slice(0, MOST_PLACED).map((p) => { if (p.side !== 'round' || !p.row) return p; const { row: _, ...rest } = p; return rest })

/** The flat change that takes three places to three others, as a canvas takes it. Nothing if the first three lie in a line. */
export function affine(from: readonly Pt[], to: readonly Pt[]): [number, number, number, number, number, number] | undefined {
  const [a, b, c] = from, [p, q, r] = to, x1 = b[0] - a[0], y1 = b[1] - a[1], x2 = c[0] - a[0], y2 = c[1] - a[1], d = x1 * y2 - x2 * y1; if (Math.abs(d) < 1e-9) return
  const one = (i: 0 | 1) => { const u = q[i] - p[i], v = r[i] - p[i], x = (u * y2 - v * y1) / d, y = (v * x1 - u * x2) / d; return [x, y, p[i] - x * a[0] - y * a[1]] as const }, [m, n, e] = one(0), [k, l, f] = one(1); return [m, k, n, l, e, f]
}
