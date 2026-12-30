/** Pixels folded up small, with nothing lost: a page is mostly empty paper, and what is drawn is mostly one colour after itself. */
const SAME = 0x80000000, LEAST = 3
/** Runs of the same pixel become a length and the pixel; whatever is between them is kept as it is, after its length. */
export function fold(px: Uint32Array): Uint32Array {
  let out = new Uint32Array(1024), n = 0; const room = (k: number) => { if (n + k > out.length) { const o = new Uint32Array(Math.max(out.length * 2, n + k)); o.set(out); out = o } }
  let from = 0 // where what is not yet written down begins
  const loose = (to: number) => { if (to > from) { room(to - from + 1); out[n++] = to - from; out.set(px.subarray(from, to), n); n += to - from } }
  for (let i = 0; i < px.length; ) { let j = i + 1; while (j < px.length && px[j] === px[i]) j++; if (j - i >= LEAST) { loose(i); room(2); out[n++] = (SAME | (j - i)) >>> 0; out[n++] = px[i]; from = j } i = j }
  loose(px.length); return out.slice(0, n)
}
export function unfold(f: Uint32Array, length: number): Uint32Array<ArrayBuffer> {
  const px = new Uint32Array(length); let at = 0
  for (let i = 0; i < f.length; ) { const h = f[i++], n = (h & ~SAME) >>> 0; if (h >= SAME) px.fill(f[i++], at, at + n); else { px.set(f.subarray(i, i + n), at); i += n } at += n }
  return px
}
/** nothing at all is drawn on it */
export const empty = (f: Uint32Array) => !f.length || (f.length === 2 && f[0] >= SAME && f[1] === 0)
