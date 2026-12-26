import { bonesIn, type Body } from '../adapters/figure-gltf.ts'
import * as B from '../core/book.ts'
import { fromUV, toUV, turned, type Figure } from '../core/figure.ts'
import type { GarmentMesh } from '../core/garment.ts'
import type { Pt } from '../core/geom.ts'
import { bend, poseKey, samePose, shift, type Pose } from '../core/pose.ts'
import { fitOf, jointsOf, type Fit, type Joints } from '../core/register.ts'
import { fromInk, INK_H, INK_W, sheet, toInk } from '../stage/ink.ts'

interface Inks { get(id: string): HTMLCanvasElement | undefined; add(c: HTMLCanvasElement): string }

/** Between the poses things are drawn in and the straight figure they are cut on. */
export class Posing {
  private known = new Map<string, Joints>()
  private flats = new WeakMap<Pt[][], { piece: B.Piece; bare: boolean; posed?: (p: Pt) => Pt }>()
  private body: Body
  private straight: Figure
  private inks: Inks
  constructor(body: Body, straight: Figure, inks: Inks) { this.body = body; this.straight = straight; this.inks = inks }

  joints(pose?: Pose, angle = 0): Joints {
    const k = `${poseKey(pose)}|${angle}`; let j = this.known.get(k)
    if (!j) this.known.set(k, (j = jointsOf({ bones: turned({ ...this.straight, positions: new Float32Array(), bones: pose ? bonesIn(this.body, pose) : this.straight.bones }, angle).bones })))
    return j
  }
  private between(from: Pose | undefined, to: Pose | undefined, angle: number | undefined, outlines: Pt[][], shown?: Joints, sleeves?: boolean) {
    const a = shown ?? this.joints(from, angle), fits = outlines.map((o) => fitOf(o, a, sleeves)), any = (k: keyof Fit) => fits.some((f) => f[k])
    return shift(a, this.joints(to, angle), { arm_l: any('arm_l'), arm_r: any('arm_r'), legs: any('legs') }, !shown)
  }
  /** Straightened, as patterns and guesses need it. An arm away from the body shows best whether there are sleeves, so that is looked at before. `posed` leads back to where it was drawn. */
  flat(p: B.Piece): { piece: B.Piece & { bare?: boolean }; posed?: (p: Pt) => Pt } {
    if (!p.pose) return { piece: p.drawn?.sleeves === undefined ? p : { ...p, bare: !p.drawn.sleeves } }
    let f = this.flats.get(p.outlines); if (!f || f.piece.edges?.length !== p.edges?.length) { const { go, back } = this.between(p.pose, undefined, p.angle, p.outlines, undefined, p.drawn?.sleeves); const j = this.joints(p.pose, p.angle); f = { piece: moved(p, go), bare: !p.outlines.some((o) => { const f = fitOf(o, j, p.drawn?.sleeves); return f.arm_l || f.arm_r }), posed: back }; this.flats.set(p.outlines, f) }
    return { piece: { ...p, outlines: f.piece.outlines, edges: f.piece.edges, bare: f.bare }, posed: f.posed }
  }
  /** Sewn straight, its colours still come from the drawing as it stands on the page. */
  colour(g: GarmentMesh, posed?: (p: Pt) => Pt): GarmentMesh {
    if (!posed) return g
    const uvs = g.uvs.slice(); for (let i = 0; i < uvs.length; i += 2) uvs.set(toUV(posed(fromUV([uvs[i], uvs[i + 1]]))), i)
    return { ...g, uvs, lines: g.lines.map((l) => ({ ...l, outline: l.outline.map(posed) })) }
  }
  /** Where a garment that has not hung yet will be, near enough: moved along in the plane of the page. */
  worn(g: GarmentMesh, pose?: Pose): Float32Array {
    if (!pose) return g.positions
    const { go } = this.between(undefined, pose, 0, []), P = g.positions.slice(); for (let i = 0; i < P.length; i += 3) P.set(go([P[i], P[i + 1]]), i); return P
  }
  /** Everything worn on a page stands the way its page does. The drawing as it was made is kept beside it, so no picture is ever bent twice. */
  settle(b: B.Book, page: string): B.Book {
    const { pose, worn } = B.pageOf(b, page)
    for (const w of worn) {
      const p = B.pieceOf(b, w.piece); if (samePose(p.pose, pose)) continue
      b = this.redraw(b, p, first(p), pose)
    }
    return b
  }
  /** Say where the joints are in the drawing as it was made, and it is fitted afresh. */
  fit(b: B.Book, page: string, id: string, joints: Joints, sleeves: boolean) { const p = B.pieceOf(b, id); return this.redraw(b, p, { ...first(p), joints, sleeves }, B.pageOf(b, page).pose) }
  /** Where they are now. */
  shown(p: B.Piece): Joints { const d = first(p); return d.joints ?? this.joints(d.pose, p.angle) }
  private redraw(b: B.Book, p: B.Piece, from: B.Drawn, pose?: Pose): B.Book {
    if (!from.joints && samePose(from.pose, pose)) return B.editPiece(b, p.id, { ...from, pose, edges: from.edges, paint: from.paint, drawn: undefined }) // spelled out: what was saved as nothing is not in `from` at all
    const { go, back } = this.between(from.pose, pose, p.angle, from.outlines, from.joints, from.sleeves), ink = (id: string) => this.inks.add(this.bent(this.inks.get(id), back)), both = <T extends { front?: string; back?: string }>(l: T): T => ({ ...l, ...(l.front && { front: ink(l.front) }), ...(l.back && { back: ink(l.back) }) })
    const { outlines, edges } = moved(from, go); return B.editPiece(b, p.id, { outlines, edges, ink: both(from.ink), paint: from.paint && both(from.paint), pose, drawn: from })
  }
  /** Loose ink goes along too; it may be anything, so it follows the trunk. */
  loose(id: string, from: Pose | undefined, to: Pose | undefined, angle?: number) { return this.inks.add(this.bent(this.inks.get(id), this.between(from, to, angle, []).back)) }
  private bent(from: HTMLCanvasElement | undefined, back: (p: Pt) => Pt) {
    const c = sheet(from), g = c.getContext('2d')!, r = bend(g.getImageData(0, 0, INK_W, INK_H), (p) => toInk(back(fromInk(p))))
    g.putImageData(new ImageData(r.data as Uint8ClampedArray<ArrayBuffer>, INK_W, INK_H), 0, 0); return c
  }
}
/** The drawing as it was made. */
export const first = (p: B.Piece): B.Drawn => p.drawn ?? { pose: p.pose, outlines: p.outlines, edges: p.edges, ink: p.ink, paint: p.paint }
const moved = <T extends Pick<B.Piece, 'outlines' | 'edges'>>(p: T, go: (p: Pt) => Pt): T => ({ ...p, outlines: p.outlines.map((o) => o.map(go)), edges: p.edges?.map((e) => ({ ...e, at: go(e.at) })) })
