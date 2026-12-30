import Delaunator from 'delaunator'
import Constrainautor from '@kninnug/constrainautor'
import { area, dist, inside, normals, resample, smooth, untangle, type Pt } from './geom.ts'
import type { Pocket } from './pocket.ts'
import { bodyField, nearestBone, spin, toUV, turned, type Bone, type Figure, type Part, type V3 } from './figure.ts'

export type Edge = 'seam' | 'open'

/** A sewn garment standing around the body. Front and back share vertices along seams. */
export interface GarmentMesh {
  /** cut for another body than the figure's: how high a height of the drawing lies on that one */ lies?: (y: number) => number
  positions: Float32Array
  uvs: Float32Array
  front: Uint32Array
  back: Uint32Array
  /** how far each vertex may stray from the body it rests on; Infinity = free cloth */
  hold: Float32Array
  skinIndex: Uint16Array
  skinWeight: Float32Array
  /** each closed line it was cut from, with what became of every edge */
  lines: { outline: Pt[]; edges: Edge[] }[]
  sleeves: boolean
  /** sits on the skin and goes where it goes: boots, socks */
  fitted: boolean
  /** share of a full step the hem leaves room for, 0.25..1 */
  stride: number
  /** only if it was cut from one */
  pattern?: Pattern
  /** what is sewn on and not cut: buttons, and lines of stitching such as a zip. Each is a spot on the cloth, and moves with it. */
  trims?: Trims
  /** small pieces that lie on it and go where it goes. The solver does not see them, and whoever draws it asks `withPockets` for both. */
  pockets?: Pocket[]
}
/** A spot on the cloth: a triangle of its points, and how much of each. */
export interface Spot { v: [number, number, number]; w: [number, number, number]; side: 'front' | 'back' }
export interface Trims { buttons: Spot[]; lines: Spot[][] }

/** An edge of a cut piece that can be moved by hand. Lengths in metres, as it is cut. */
export interface EdgeOf { piece: string; edge: string; long: number; /** its two ends on the flat piece, x to the right and y up: 0 and 1 of the way along */ from: Pt; to: Pt; /** the edge as it is, from the one end to the other; in two where a dart parts it */ line: Pt[][]; /** the same as it was drafted, before it was moved */ drafted: Pt[][]; /** from where to where of the way along it is still there, once the garment is cut to its drawing */ kept: [number, number]; /** away from the cloth, one long */ out: Pt; /** what it is sewn to, and how long that is: a longer one is eased in */ sewnTo?: { piece: string; edge: string; long: number }; /** all it is sewn to, where that is more than one: a waist, to every piece of a skirt */ sewnToAll?: { piece: string; edge: string; long: number }[] }
/** What the cloth was like before it was sewn. */
export interface Pattern {
  /** flat place of each corner of each triangle, front then back, in metres along the grain */
  grain: Float32Array
  /** which panel each triangle was cut from */
  panel: Uint8Array
  seams: [number, number][]
  /** length of the thread between two vertices as it was cut; without it the solver would take the shape it is given for the shape at rest */
  rest: (a: number, b: number) => number | undefined
  panels: { key: string; name: string; lines: Pt[][]; /** for each point of each line, whether a seam starts or ends there */ ends?: boolean[][] }[]
  /** seams of one's own that could not be laid on the pieces, by id, and why */
  unlaid?: Record<string, string>
  /** the edges of the pieces that can be moved. Worked out when it is asked for. */
  edges?: (/** also those that cannot be moved, as a waist seam */ all?: boolean) => EdgeOf[]
  /** moved edges that were left out, by `piece/edge`, and why */
  unmoved?: Record<string, string>
  /** where a pocket goes on the pieces under it: the way round it. `only` says that the twin of this piece has none */
  marked?: { piece: string; line: Pt[]; only: boolean }[]
  /** pieces that were asked for and could not be sewn on, by the edge they go on, or `pocket`, and why */
  unsewn?: Record<string, string>
}

const SKIN = 0.014 // metres of air between skin and cloth
const LAYER = 0.007 // and between one garment and the next

/**
 * Arms that point towards or away from the reader, as they do when the figure is seen from the side.
 * Such an arm is in front of the cloth, not in a sleeve: it comes out through a hole.
 */
const armsThrough = (fig: Figure): { shoulder: Bone; arm: Bone }[] => ['l', 'r'].flatMap((s) => {
  const [shoulder, arm] = ['clavicle_', 'upperarm_'].map((n) => fig.bones.find((b) => b.name === n + s)!), { a, b } = shoulder
  return Math.abs(b[2] - a[2]) > 0.45 * Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) ? [{ shoulder, arm }] : []
})

/** Does the outline run down the arm, or only pass over a hanging hand? */
export function hasSleeves(outline: Pt[], fig: Figure) {
  const through = armsThrough(fig).map((x) => x.arm), arms = fig.bones.filter((b) => b.name.startsWith('upperarm') && !through.includes(b))
  return arms.some(({ a, b }) => [0.4, 0.55, 0.7].every((t) => inside(outline, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)))
}

/**
 * Which edges of the drawing are sewn, and which stay open for the body to pass through?
 * Open where the line crosses the body well inside its silhouette (necklines, armholes, cut-outs),
 * or where it runs across a limb (hems, cuffs). Everything else is a silhouette, or the top of a shoulder:
 * front and back meet there.
 */
export function classifyEdges(outline: Pt[], fig: Figure, sleeves = hasSleeves(outline, fig)): Edge[] {
  const step = dist(outline[0], outline[1])
  const nrm = normals(smooth(outline, Math.round((0.035 / step) ** 2 * 2)))
  const through = armsThrough(fig).length > 0, whole = bodyField(fig, through ? ['torso', 'leg', 'head'] : ['torso', 'leg', 'arm', 'head'])
  const bones = fig.bones.filter((b) => sleeves || b.part !== 'arm')
  const shoulder = through ? [] : overShoulder(outline, fig)
  const raw = outline.map(([x, y], i): Edge => {
    const [nx, ny] = nrm[i]
    if (whole.depthIn(x + nx * 0.02, y + ny * 0.02) > 0.035) return 'open'
    const { bone } = nearestBone(bones, x, y)
    const dx = bone.b[0] - bone.a[0], dy = bone.b[1] - bone.a[1]
    return Math.abs(nx * dx + ny * dy) / (Math.hypot(dx, dy) || 1) > 0.72 ? 'open' : 'seam'
  })
  const r = Math.max(1, Math.round(0.03 / step)), n = raw.length
  return raw.map((_, i) => {
    if (shoulder[i]) return 'seam'
    let open = 0
    for (let k = -r; k <= r; k++) if (raw[(i + k + n) % n] === 'open') open++
    return open > r ? 'open' : 'seam'
  })
}

/** Seams someone set by hand win over the guess. */
const correct = (guess: Edge[], outline: Pt[], by: { at: Pt; is: Edge }[] = []) => guess.map((e, i) => by.findLast((o) => dist(o.at, outline[i]) < 0.02)?.is ?? e)

/** The tops of straps and shoulders: upward-facing stretches close under the collarbone line, away from the neck. */
function overShoulder(outline: Pt[], fig: Figure) {
  const nrm = normals(smooth(outline, 1)), bones = fig.bones.filter((b) => b.part !== 'arm' || b.name.startsWith('clavicle'))
  return outline.map(([x, y], i) => {
    const { bone, t, d } = nearestBone(bones, x, y)
    return nrm[i][1] > 0.55 && bone.name.startsWith('clavicle') && t > 0.15 && d < 0.1
  })
}

export function buildGarment(drawn: Pt[], fig: Figure, opts: { spacing?: number; edges?: { at: Pt; is: Edge }[]; layer?: number; fitted?: boolean; /** hangs from its own top edge, as a skirt or trousers do */ band?: boolean } = {}): GarmentMesh {
  const h = opts.spacing ?? 0.03
  // the edge is sampled twice as finely as the inside, or thin straps would vanish
  const edge = h / 2, outline = untangle(resample(untangle(smooth(resample(drawn, edge / 2), 2)), edge))
  if (area(outline) < 0) outline.reverse()
  const nb = outline.length, sleeves = hasSleeves(outline, fig)
  const edges = correct(classifyEdges(outline, fig, sleeves), outline, opts.edges), EASE = opts.fitted ? 0.005 : SKIN + (opts.layer ?? 0) * LAYER
  const seam = edges.map((e) => e === 'seam')

  // --- flat mesh: the outline plus a triangular lattice inside it
  const pts: Pt[] = [...outline]
  const xs = outline.map((p) => p[0]), ys = outline.map((p) => p[1])
  for (let y = Math.min(...ys), row = 0; y < Math.max(...ys); y += h * 0.866, row++)
    for (let x = Math.min(...xs) + (row % 2) * h * 0.5; x < Math.max(...xs); x += h)
      if (inside(outline, x, y) && outline.every((p) => dist(p, [x, y]) > h * 0.5)) pts.push([x, y])
  const del = Delaunator.from(pts)
  new Constrainautor(del, outline.map((_, i) => [i, (i + 1) % nb]) as [number, number][])
  const tri: number[] = []
  for (let t = 0; t < del.triangles.length; t += 3) {
    const [a, b, c] = [del.triangles[t], del.triangles[t + 1], del.triangles[t + 2]]
    if (!inside(outline, (pts[a][0] + pts[b][0] + pts[c][0]) / 3, (pts[a][1] + pts[b][1] + pts[c][1]) / 3)) continue
    const ccw = area([pts[a], pts[b], pts[c]])
    if (Math.abs(ccw) > 1e-9) tri.push(...(ccw > 0 ? [a, b, c] : [a, c, b]))
  }
  const n = pts.length, lap = laplacian(pts, tri)
  const parts: Part[] = sleeves ? ['torso', 'leg', 'arm'] : ['torso', 'leg']
  const hips = fig.bones.find((b) => b.name === 'thigh_l')!.a[1], skirt = inside(outline, 0, hips - 0.12)
  const body = bodyField(fig, parts, { skirt }), through = armsThrough(fig), shoulder = through.length ? [] : overShoulder(outline, fig)

  // --- a line drawn just inside the silhouette still has to go round the body: push seams out, spread the push inwards
  const push = [new Float64Array(n), new Float64Array(n)], nrm = normals(smooth(outline, 6)), fixed = new Uint8Array(n)
  for (let i = 0; i < nb; i++) if (seam[i]) {
    fixed[i] = 1
    const [dx, dy] = shoulder[i] ? [0, 1] : nrm[i]
    for (let d = 0; d <= 0.16; d += 0.004) if (body.depthIn(pts[i][0] + dx * d, pts[i][1] + dy * d) < -EASE * 0.7) { push[0][i] = dx * d; push[1][i] = dy * d; break }
  }
  relax(lap, push[0], fixed); relax(lap, push[1], fixed)
  const X = pts.map((p, i) => p[0] + push[0][i]), Y = pts.map((p, i) => p[1] + push[1][i])

  // --- inflate: solving laplacian(u) = -2 with u = 0 on seams makes sqrt(u) the half-circle over any strip,
  //     so skirts and sleeves become tubes without anyone naming them
  const u = new Float64Array(n)
  relax(lap, u, fixed, 2)
  const side = (sgn: 1 | -1) => {
    const z = new Float64Array(n), floor = new Float64Array(n)
    for (let i = 0; i < n; i++) {
      const m = body.mid(X[i], Y[i]), skin = sgn > 0 ? body.front(X[i], Y[i]) : -body.back(X[i], Y[i])
      floor[i] = Number.isNaN(skin) ? -9 : skin + EASE
      z[i] = fixed[i] ? sgn * m : Math.max(sgn * m + 0.6 * Math.sqrt(Math.max(0, u[i])), floor[i])
    }
    for (let k = 0; k < 40; k++) for (let i = 0; i < n; i++) if (!fixed[i]) { // pull taut over the body like a hull
      const l = lap[i]; let s = 0
      for (const [j, w] of l.n) s += z[j] * w
      z[i] = Math.max(floor[i], z[i] * 0.4 + (s / l.sum) * 0.6)
    }
    return z.map((v) => v * sgn)
  }
  const zf = side(1), zb = side(-1)

  // --- sew: back panel reuses the front's seam vertices
  const backOf = new Uint32Array(n), pos: number[] = [], uv: number[] = [], src: number[] = []
  const add = (i: number, z: number) => { pos.push(X[i], Y[i], z); uv.push(...toUV(pts[i])); src.push(i); return src.length - 1 }
  for (let i = 0; i < n; i++) add(i, zf[i])
  for (let i = 0; i < n; i++) backOf[i] = i < nb && seam[i] ? i : add(i, zb[i])
  const back = new Uint32Array(tri.length)
  for (let t = 0; t < tri.length; t += 3) { back[t] = backOf[tri[t]]; back[t + 1] = backOf[tri[t + 2]]; back[t + 2] = backOf[tri[t + 1]] }

  const all = new Uint8Array(src.length)
  for (let i = 0; i < nb; i++) if (!seam[i]) all[i] = all[backOf[i]] = 1
  const cut = opts.fitted || !through.length ? { pos, uv, rim: all, front: new Uint32Array(tri), back } : armholes(through, pos, uv, all, tri, back)
  const positions = new Float32Array(cut.pos), rim = cut.rim
  const { skinIndex, skinWeight, hold } = rest(positions, rim, fig, parts)
  if (opts.band) waistband(positions, fig, { skinIndex, skinWeight, hold })
  return { positions, uvs: new Float32Array(cut.uv), front: cut.front, back: cut.back, hold, skinIndex, skinWeight, lines: [{ outline, edges }], sleeves, fitted: !!opts.fitted, stride: opts.fitted ? 1 : strideFor(outline, fig) }
}

const ARMHOLE = 0.07 // metres from the middle of the arm to the edge of the cloth
/** Take away the cloth an arm would run through, and round off what is left. */
function armholes(arms: { shoulder: Bone; arm: Bone }[], pos: number[], uv: number[], rim: Uint8Array, front: ArrayLike<number>, back: ArrayLike<number>) {
  const mix = (a: V3, b: V3, t: number) => a.map((v, k) => v + (b[k] - v) * t) as V3
  const axes = arms.map(({ shoulder, arm }): V3[] => [mix(shoulder.a, shoulder.b, 0.6), arm.a, mix(arm.a, arm.b, 0.3)])
  /** the nearest point in the middle of an arm */
  const core = (p: V3) => { let best: V3 = p, d = Infinity
    for (const line of axes) for (let k = 0; k + 1 < line.length; k++) { const [a, b] = [line[k], line[k + 1]], e = b.map((v, i) => v - a[i]), q = mix(a, b, Math.max(0, Math.min(1, p.reduce((s, v, i) => s + (v - a[i]) * e[i], 0) / e.reduce((s, v) => s + v * v, 0)))), far = Math.hypot(...p.map((v, i) => v - q[i])); if (far < d) { d = far; best = q } }
    return { at: best, d } }
  const P = (i: number): V3 => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], inHole = pos.length ? Array.from({ length: pos.length / 3 }, (_, i) => core(P(i)).d < ARMHOLE) : []
  const kept = [front, back].map((l) => { const out: number[] = []; for (let t = 0; t < l.length; t += 3) { const f = [l[t], l[t + 1], l[t + 2]]; if (f.filter((i) => inHole[i]).length < 2) out.push(...f) } return out })
  const to = new Map<number, number>(), used = { pos: [] as number[], uv: [] as number[], rim: [] as number[] }
  const index = kept.map((l) => new Uint32Array(l.map((i) => { let j = to.get(i); if (j === undefined) { j = to.size; to.set(i, j)
    const p = P(i), c = inHole[i] && !rim[i] ? core(p) : undefined; used.pos.push(...(c ? mix(c.at, p, ARMHOLE / c.d) : p)); used.uv.push(uv[i * 2], uv[i * 2 + 1]); used.rim.push(rim[i]) } return j })))
  // the cut follows the triangles, so its edge is ragged: draw each point of it towards its neighbours along the edge
  const seen = new Map<string, [number, number]>(); for (const l of index) for (let t = 0; t < l.length; t++) { const a = l[t], b = l[t % 3 === 2 ? t - 2 : t + 1], k = `${Math.min(a, b)},${Math.max(a, b)}`; if (!seen.delete(k)) seen.set(k, [a, b]) }
  const old = [...to.keys()], drawn = (j: number) => rim[old[j]] === 1, beside = new Map<number, number[]>()
  for (const [a, b] of seen.values()) if (!drawn(a) || !drawn(b)) for (const [i, j] of [[a, b], [b, a]]) beside.set(i, [...(beside.get(i) ?? []), j])
  for (let k = 0; k < 12; k++) for (const [i, near] of beside) if (!drawn(i) && near.length === 2) for (const [list, n] of [[used.pos, 3], [used.uv, 2]] as const) for (let c = 0; c < n; c++) list[i * n + c] = list[i * n + c] / 2 + (list[near[0] * n + c] + list[near[1] * n + c]) / 4
  for (const i of beside.keys()) used.rim[i] = 1
  return { pos: used.pos, uv: used.uv, rim: new Uint8Array(used.rim), front: index[0], back: index[1] }
}

/**
 * A piece may be more than one closed line: a pair of boots is one thing to put on.
 * `angle` is where it was drawn from: it is sewn as seen from there, then turned back with the figure.
 */
export function sewGarment(outlines: Pt[][], fig: Figure, { angle = 0, ...opts }: Parameters<typeof buildGarment>[2] & { angle?: number } = {}): GarmentMesh {
  if (angle) { const g = sewGarment(outlines, turned(fig, angle), opts), P = g.positions; for (let i = 0; i < P.length; i += 3) P.set(spin([P[i], P[i + 1], P[i + 2]], angle), i); return g }
  const all = outlines.map((o) => buildGarment(o, fig, opts)); if (all.length === 1) return all[0]
  const from: number[] = []; let n = 0; for (const g of all) { from.push(n); n += g.positions.length / 3 }
  const floats = (k: 'positions' | 'uvs' | 'hold' | 'skinWeight') => new Float32Array(all.flatMap((g) => [...g[k]]))
  const faces = (k: 'front' | 'back') => new Uint32Array(all.flatMap((g, i) => [...g[k]].map((v) => v + from[i])))
  return { positions: floats('positions'), uvs: floats('uvs'), hold: floats('hold'), skinWeight: floats('skinWeight'), skinIndex: new Uint16Array(all.flatMap((g) => [...g.skinIndex])), front: faces('front'), back: faces('back'),
    lines: all.flatMap((g) => g.lines), sleeves: all.some((g) => g.sleeves), fitted: all[0].fitted, stride: Math.min(...all.map((g) => g.stride)) }
}

/** A narrow skirt shortens the step, as it does in life. Fitted to four drawn garments: see test/walk.test.ts. */
function strideFor(outline: Pt[], fig: Figure) {
  const knee = fig.bones.find((b) => b.name === 'calf_l')!.a[1], xs = outline.filter((p) => p[1] < knee + 0.05).map((p) => p[0])
  return xs.length ? Math.min(0.75, Math.max(0.25, (Math.max(...xs) - Math.min(...xs) - 0.16) / 0.75)) : 1
}

export const LEGS = [['thigh_l', 'calf_l'], ['calf_l', 'foot_l'], ['thigh_r', 'calf_r'], ['calf_r', 'foot_r']], ARMS = [['upperarm_l', 'lowerarm_l'], ['lowerarm_l', 'hand_l'], ['upperarm_r', 'lowerarm_r'], ['lowerarm_r', 'hand_r']]
/**
 * How many times do the leg bones run through the cloth? Anything above zero is a leg sticking out of a skirt, or with `ARMS` an arm out of its sleeve.
 * `bones` are the live matrices, `positions` the live cloth. `to` is the share of each bone that counts, from its joint: a wrist is thinner than cloth is fine, and may show at the edge of a cuff.
 */
export function pierced(g: Pick<GarmentMesh, 'front' | 'back'>, positions: Float32Array, fig: Figure, bones: Float32Array, limbs = LEGS, to = 1) {
  const at = (n: string) => { const o = fig.bones.findIndex((b) => b.name === n) * 16 + 12; return [bones[o], bones[o + 1], bones[o + 2]] }
  const sub = (a: number[], b: number[]) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
  let n = 0
  for (const [p, q] of limbs) {
    const o = at(p), e = sub(at(q), o)
    for (const l of [g.front, g.back]) for (let t = 0; t < l.length; t += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => [positions[l[t + k] * 3], positions[l[t + k] * 3 + 1], positions[l[t + k] * 3 + 2]])
      const e1 = sub(b, a), e2 = sub(c, a), h = cross(e, e2), d = dot(e1, h)
      if (Math.abs(d) < 1e-10) continue
      const s = sub(o, a), u = dot(s, h) / d, w = cross(s, e1), v = dot(e, w) / d, r = dot(e2, w) / d
      if (u >= 0 && v >= 0 && u + v <= 1 && r >= 0 && r <= to) n++
    }
  }
  return n
}

/** A skirt cut or drawn below the hips has nothing to rest on, so its top edge is tied to them. */
function waistband(pos: Float32Array, fig: Figure, { skinIndex, skinWeight, hold }: Pick<GarmentMesh, 'skinIndex' | 'skinWeight' | 'hold'>) {
  const pelvis = fig.bones.findIndex((b) => b.name === 'pelvis'); let top = -Infinity; for (let i = 1; i < pos.length; i += 3) top = Math.max(top, pos[i])
  for (let i = 0; i < hold.length; i++) if (pos[i * 3 + 1] > top - 0.05) {
    if (hold[i] === Infinity) for (let k = 0; k < 4; k++) { skinIndex[i * 4 + k] = pelvis; skinWeight[i * 4 + k] = k ? 0 : 1 }
    hold[i] = Math.min(hold[i], 0.012)
  }
}

/** Attach each vertex to the nearest skin, and decide how tightly it is held there. */
function rest(pos: Float32Array, rim: Uint8Array, fig: Figure, parts: Part[]) {
  const N = pos.length / 3, skinIndex = new Uint16Array(N * 4), skinWeight = new Float32Array(N * 4), hold = new Float32Array(N).fill(Infinity)
  const use = new Set(parts), P = fig.positions
  const dominant = (v: number) => { let k = 0; for (let j = 1; j < 4; j++) if (fig.skinWeight[v * 4 + j] > fig.skinWeight[v * 4 + k]) k = j; return fig.bones[fig.skinIndex[v * 4 + k]] }
  const cand: number[] = [] // every third skin vertex is plenty at cloth resolution
  for (let v = 0; v < P.length / 3; v += 3) if (use.has(dominant(v).part)) cand.push(v)
  for (let i = 0; i < N; i++) {
    let best = 0, bd = Infinity
    for (const v of cand) { const d = (P[v * 3] - pos[i * 3]) ** 2 + (P[v * 3 + 1] - pos[i * 3 + 1]) ** 2 + (P[v * 3 + 2] - pos[i * 3 + 2]) ** 2; if (d < bd) { bd = d; best = v } }
    for (let k = 0; k < 4; k++) { skinIndex[i * 4 + k] = fig.skinIndex[best * 4 + k]; skinWeight[i * 4 + k] = fig.skinWeight[best * 4 + k] }
    const gap = Math.sqrt(bd), part = dominant(best).part
    if (part !== 'leg' && gap < 0.05) hold[i] = rim[i] ? 0.006 + gap * 0.2 : 0.012 + gap * 0.6
  }
  return { skinIndex, skinWeight, hold }
}

type Lap = { n: [number, number][]; sum: number; area: number }[]
function laplacian(p: Pt[], tri: number[]): Lap {
  const w = p.map(() => new Map<number, number>()), a = new Float64Array(p.length)
  for (let t = 0; t < tri.length; t += 3) for (let k = 0; k < 3; k++) {
    const i = tri[t + k], j = tri[t + ((k + 1) % 3)], o = tri[t + ((k + 2) % 3)]
    const ux = p[i][0] - p[o][0], uy = p[i][1] - p[o][1], vx = p[j][0] - p[o][0], vy = p[j][1] - p[o][1], cr = Math.abs(ux * vy - uy * vx)
    const cot = Math.max(0.02, (ux * vx + uy * vy) / (cr || 1e-9)) / 2
    w[i].set(j, (w[i].get(j) ?? 0) + cot); w[j].set(i, (w[j].get(i) ?? 0) + cot); a[o] += cr / 6
  }
  return w.map((m, i) => ({ n: [...m], sum: [...m.values()].reduce((s, x) => s + x, 0) || 1, area: a[i] }))
}

/** Solve laplacian(x) = -rhs in place by over-relaxed Gauss-Seidel; unfixed borders are free (zero slope). */
function relax(lap: Lap, x: Float64Array, fixed: Uint8Array, rhs = 0) {
  for (let k = 0; k < 600; k++) for (let i = 0; i < x.length; i++) if (!fixed[i]) {
    let s = rhs * lap[i].area
    for (const [j, w] of lap[i].n) s += w * x[j]
    x[i] += 1.85 * (s / lap[i].sum - x[i])
  }
}
