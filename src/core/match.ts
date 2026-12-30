import { twins } from './cloth.ts'
import type { EdgeOf } from './garment.ts'
import { dist, type Pt } from './geom.ts'
import { edgeName } from './moved.ts'

/** One seam of a piece: its number, the piece's own edges in it, and the edges of others they are sewn to. Left and right are one seam, as they are on a printed pattern. */
export interface Match { n: number; /** what kind of edge it is, in words */ name: string; own: EdgeOf[]; to: EdgeOf[] }

/** an edge and its mirror image by one name; a waist that darts divide is one waist */
const node = (e: { piece: string; edge: string }) => `${twins(e.piece)}/${e.edge.replace(/#\d+$/, '').replace(/\.[lr]$/, '')}`
const sewnTo = (e: EdgeOf) => e.sewnToAll ?? (e.sewnTo ? [e.sewnTo] : [])

/** The order things are sewn in, so that every part still lies flat when its turn comes: what a seam is told by, all its edges in a row, the first that fits. Its numbers follow it. An opening in the middle runs over the waist, and a band closes over it. */
const FIRST: readonly [Turn, RegExp][] = [['dart', /-dart-/], ['shoulder', /\/shoulder/], ['armhole', /\/armhole/], ['side', /^bodice.*\/side|\/underarm/], ['seam', /\/seam/], ['outseam', /\/outseam/], ['inseam', /\/inseam/], ['middle', /leg\S*\/middle/], ['waist', /^(?!.*waistband).*\/waist/], ['opening', /\/middle/], ['ends', /\/(end|side)( |$)/], ['waist', /\/waist/], ['cuff', /\/cuff/], ['neck', /./]]
export type Turn = 'dart' | 'shoulder' | 'armhole' | 'side' | 'seam' | 'outseam' | 'inseam' | 'middle' | 'opening' | 'ends' | 'waist' | 'cuff' | 'neck' | /** of a facing, which is on paper only: no seam of the sheet of pieces */ 'facing'
/** One seam of a whole pattern. `nodes` are its edges, left and right by one name. */
export interface Seam { n: number; turn: Turn; nodes: Set<string>; edges: EdgeOf[] }

/** Every seam of a pattern, numbered in the order they are sewn. The sheet of pieces and the printed pattern both have their numbers from here, so 3 on the one is 3 on the other. */
export function seams(edges: readonly EdgeOf[]): Seam[] {
  const out: Omit<Seam, 'n' | 'turn'>[] = []
  for (const e of edges) {
    if (!sewnTo(e).length) continue
    const nodes = [e, ...sewnTo(e)].map(node), same = out.filter((m) => nodes.some((k) => m.nodes.has(k))), m = same[0] ?? { nodes: new Set<string>(), edges: [] }; if (!same.length) out.push(m)
    for (const s of same.slice(1)) { s.nodes.forEach((k) => m.nodes.add(k)); m.edges.push(...s.edges); out.splice(out.indexOf(s), 1) }
    nodes.forEach((k) => m.nodes.add(k)); m.edges.push(e)
  }
  const turn = (m: { nodes: Set<string> }) => { const all = [...m.nodes].sort().join(' '); return FIRST.findIndex(([, is]) => is.test(all)) }
  return out.map((m) => ({ ...m, at: turn(m) })).sort((a, b) => a.at - b.at).map(({ at, ...m }, i) => ({ ...m, n: i + 1, turn: FIRST[at][0] }))
}
/** The seam an edge is of. */
export const seamOf = (all: readonly Seam[], e: { piece: string; edge: string }) => { const k = node(e); return all.find((s) => s.nodes.has(k)) }

/** What a piece is sewn to, numbered: the same number on two edges says that they meet. `piece` is the name it shares with its twin. An edge that is sewn to nothing has no number. */
export function matches(edges: readonly EdgeOf[], piece: string): Match[] {
  return seams(edges).flatMap(({ n, edges: all }) => {
    const own = all.filter((e) => twins(e.piece) === piece); if (!own.length) return []
    const to = all.filter((x) => !own.includes(x) && own.some((e) => sewnTo(e).some((s) => s.piece === x.piece && s.edge === x.edge)))
    return [{ n, name: seamName(own[0].edge), own, to }]
  })
}
export const seamName = (edge: string) => edgeName(edge.replace(/#\d+$/, '')).replace(/, .*/, '')

/** What a seam is sewn to, in words that follow "to". `called` gives the name of a piece. */
export function meetsWhat(m: Match, called: (piece: string) => string): string {
  if (m.to.length) return `the ${[...new Set(m.to.map((e) => called(e.piece).toLowerCase()))].join(', ').replace(/, ([^,]*)$/, ' and $1')}`
  return new Set(m.own.map((e) => e.piece)).size > 1 && !m.own[0].edge.includes('dart') ? 'its twin' : 'itself'
}

/** The lines the numbers of a seam are put on: each edge its own, and a dart the middle of its opening, since it is one thing. */
export function toTag<T extends { e: { piece: string; edge: string }; lines: Pt[][]; out: Pt }>(edges: readonly T[]): T[] {
  const dart = (x: T) => /-dart-/.test(x.e.edge) && `${x.e.piece} ${x.e.edge.replace(/-(in|out|upper|lower)(?=\.|$)/, '')}`, used = new Set<T>()
  return edges.flatMap((x) => { if (used.has(x)) return []; const k = dart(x), y = k ? edges.find((o) => o !== x && dart(o) === k) : undefined, a = x.lines[0], b = y?.lines[0]; if (!y || !a?.length || !b?.length) return [x]
    used.add(y); return [{ ...x, out: [0, 0] as Pt, lines: [Array.from({ length: 11 }, (_, i): Pt => { const p = at(a, i / 10), q = at(b, i / 10); return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2] })] }] })
}

/** Where the numbers go: on or just inside their edge, near its middle, and clear of each other as far as there is room. `r` is how large one is. */
export function tagged<T extends { lines: Pt[][]; out: Pt }>(edges: readonly T[], r: number): (T & { at: Pt })[] {
  const put: Pt[] = []
  return edges.flatMap((e) => {
    const l = e.lines.toSorted((a, b) => run(b) - run(a))[0]; if (!l?.length) return []
    let best = l[l.length >> 1], least = Infinity
    for (const inward of [0, 0.8, 1.6]) for (const t of [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8]) {
      const p = at(l, t), q: Pt = [p[0] - e.out[0] * inward * r, p[1] - e.out[1] * inward * r], cost = put.reduce((s, o) => s + Math.max(0, 2.1 * r - dist(o, q)) / r, 0) * 10 + inward / 2 + Math.abs(t - 0.5)
      if (cost < least) { least = cost; best = q }
    }
    put.push(best); return [{ ...e, at: best }]
  })
}
const run = (l: Pt[]) => l.reduce((s, p, i) => s + (i ? dist(l[i - 1], p) : 0), 0)
const at = (l: Pt[], t: number): Pt => { let left = t * run(l); for (let i = 1; i < l.length; i++) { const d = dist(l[i - 1], l[i]); if (left <= d && d) { const k = left / d; return [l[i - 1][0] + (l[i][0] - l[i - 1][0]) * k, l[i - 1][1] + (l[i][1] - l[i - 1][1]) * k] } left -= d } return l.at(-1)! }
