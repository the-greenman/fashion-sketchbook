import type { Pt } from './geom.ts'
import { findRegions } from './photo.ts'

/**
 * What a highlighter ran over. `lines` are pen lines, `ink` all marks, `glow` the highlighter; all w by h.
 * A closed part that is mostly covered is taken whole, one that is hardly touched is left out, anything between goes as far as the highlighter, up to the lines.
 */
export function highlighted(ink: Float32Array, lines: Uint8Array, glow: Uint8Array, w: number, h: number, tap = false): Pt[] | undefined {
  const all = new Float32Array(ink.length), out = new Uint8Array(ink.length), todo: number[] = [], solid = (i: number) => ink[i] > 0.05
  const go = (i: number, ok: (i: number) => boolean, seen: Uint8Array) => { if (!seen[i] && ok(i)) { seen[i] = 1; todo.push(i) } }, spread = (f: (i: number) => void) => { while (todo.length) { const i = todo.pop()!, x = i % w; if (x) f(i - 1); if (x < w - 1) f(i + 1); if (i >= w) f(i - w); if (i < out.length - w) f(i + w) } }
  for (let x = 0; x < w; x++) { go(x, (i) => !solid(i), out); go((h - 1) * w + x, (i) => !solid(i), out) } for (let y = 0; y < h; y++) { go(y * w, (i) => !solid(i), out); go(y * w + w - 1, (i) => !solid(i), out) }
  spread((i) => go(i, (k) => !solid(k), out))
  const seen = new Uint8Array(ink.length)
  for (let s = 0; s < ink.length; s++) { if (seen[s] || out[s] || lines[s]) continue
    const part: number[] = []; go(s, () => true, seen); while (todo.length) { const i = todo.pop()!, x = i % w; part.push(i); for (const k of [x ? i - 1 : i, x < w - 1 ? i + 1 : i, i - w, i + w]) if (k >= 0 && k < ink.length) go(k, (q) => !out[q] && !lines[q], seen) }
    const share = part.reduce((t, i) => t + glow[i], 0) / part.length; if (share > (tap ? 0 : 0.5)) for (const i of part) all[i] = 1; else if (!tap && share > 0.15) for (const i of part) all[i] = glow[i]
  }
  const r = findRegions(all, w, h, { threshold: 0.5, close: 0.006, fill: true, blur: 0 })[0]; if (r || tap) return r?.outline
  return findRegions(Float32Array.from(glow), w, h, { threshold: 0.5, close: 0.02, fill: true, blur: 0 })[0]?.outline // nothing closed there: the highlighter's own shape will do to start from
}
