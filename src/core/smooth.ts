import type { Raster } from './photo.ts'

/**
 * Turn crayon into cloth: find the drawing's few colours, give every spot the colour that rules its neighbourhood.
 * Strokes, gaps and pencil lines vanish; areas of colour stay where they were drawn.
 */
export function smoothInk({ width: w, height: h, data }: Raster, { colours = 4, reach = 0.011 } = {}): Raster {
  // colours are weighed by how much ink they carry, so bare paper between strokes has no say
  const px: number[] = []
  for (let i = 0; i < w * h; i += 7) if (data[i * 4 + 3] > 90) px.push(i * 4)
  const out = new Uint8ClampedArray(data.length)
  if (!px.length) return { width: w, height: h, data: out }
  const d2 = (o: number, c: number[]) => (data[o] - c[0]) ** 2 + (data[o + 1] - c[1]) ** 2 + (data[o + 2] - c[2]) ** 2
  let mid = [[data[px[0]], data[px[0] + 1], data[px[0] + 2]]]
  while (mid.length < colours) { // start each new colour from the ink least like those chosen, ignoring strays
    const far = px.map((o) => ({ o, d: Math.min(...mid.map((c) => d2(o, c))) })).sort((a, b) => b.d - a.d)[Math.floor(px.length * 0.03)]
    if (far.d < 45 ** 2) break
    mid.push([data[far.o], data[far.o + 1], data[far.o + 2]])
  }
  const nearest = (o: number) => { let k = 0; for (let j = 1; j < mid.length; j++) if (d2(o, mid[j]) < d2(o, mid[k])) k = j; return k }
  for (let r = 0; r < 8; r++) {
    const sum = mid.map(() => [0, 0, 0, 0])
    for (const o of px) { const s = sum[nearest(o)], a = data[o + 3]; s[0] += data[o] * a; s[1] += data[o + 1] * a; s[2] += data[o + 2] * a; s[3] += a }
    mid = sum.map((s, k) => (s[3] ? [s[0] / s[3], s[1] / s[3], s[2] / s[3]] : mid[k]))
  }
  // what the eye sees is ink over white paper, so that is the colour the cloth gets
  const dye = mid.map(() => [0, 0, 0, 0])
  for (const o of px) { const s = dye[nearest(o)], a = data[o + 3] / 255; for (let c = 0; c < 3; c++) s[c] += a * (data[o + c] * a + 255 * (1 - a)); s[3] += a }
  // each colour's ink, blurred three times; the strongest wins. Spreading further each time fills what was left bare.
  const best = new Float32Array(w * h), who = new Int8Array(w * h).fill(-1)
  for (const spread of [1, 4, 16]) {
    if (!who.includes(-1)) break
    const open = who.map((k) => (k < 0 ? 1 : 0)); best.fill(0)
    for (let k = 0; k < mid.length; k++) {
      const m = new Float32Array(w * h); for (let i = 0; i < m.length; i++) if (data[i * 4 + 3] > 25 && nearest(i * 4) === k) m[i] = data[i * 4 + 3]
      let b = m; for (let n = 0; n < 3; n++) b = blur(b, w, h, Math.max(1, Math.round(h * reach * spread)))
      for (let i = 0; i < b.length; i++) if (open[i] && b[i] > best[i] && b[i] > 4) { best[i] = b[i]; who[i] = k }
    }
  }
  for (let i = 0; i < who.length; i++) if (who[i] >= 0) { const c = dye[who[i]]; for (let k = 0; k < 3; k++) out[i * 4 + k] = c[k] / (c[3] || 1); out[i * 4 + 3] = 255 }
  return { width: w, height: h, data: out }
}

/** The colour a drawing is mostly made of. Nothing if only its lines were drawn: `shape` is how many pixels it covers, and a coloured-in one is mostly ink. */
export function mainColour(ink: Raster, shape: number): string | undefined {
  let n = 0; for (let i = 3; i < ink.data.length; i += 4) if (ink.data[i] > 90) n++
  if (n < shape * 0.2) return
  const { data } = smoothInk(ink), seen = new Map<string, number>()
  for (let i = 0; i < data.length; i += 28) if (data[i + 3]) { const k = '#' + [0, 1, 2].map((c) => data[i + c].toString(16).padStart(2, '0')).join(''); seen.set(k, (seen.get(k) ?? 0) + 1) }
  return [...seen].sort((a, b) => b[1] - a[1])[0]?.[0]
}

function blur(s: Float32Array, w: number, h: number, r: number) {
  const pass = (a: Float32Array, n: number, m: number, step: number, jump: number) => {
    const o = new Float32Array(a.length)
    for (let k = 0; k < m; k++) { let t = 0
      for (let i = 0; i < r; i++) t += a[k * jump + Math.min(n - 1, i) * step]
      for (let i = 0; i < n; i++) { if (i + r < n) t += a[k * jump + (i + r) * step]; if (i - r - 1 >= 0) t -= a[k * jump + (i - r - 1) * step]; o[k * jump + i * step] = t / (2 * r + 1) } }
    return o
  }
  return pass(pass(s, w, h, 1, w), h, w, w, 1)
}
