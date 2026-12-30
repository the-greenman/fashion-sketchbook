import type { Body } from '../adapters/figure-gltf.ts'
import { canRehearse, rehearse } from '../adapters/cloth-webgpu.ts'
import { posesOf } from '../adapters/rehearsal.ts'
import type { Walker } from '../adapters/walker.ts'
import { carriedBy, laidOn, type Laid, type Round } from '../core/fine.ts'
import type { GarmentMesh } from '../core/garment.ts'
import type { Fabric } from '../core/sim.ts'

/** Metres between the points of the fine cloth; the cloth that is solved while somebody watches has 0.028. */
const THREAD = 0.014
export interface Dressed { id: string; coarse: GarmentMesh; /** cut it again with finer thread */ cut(thread: number): GarmentMesh; /** one cloth for each panel */ fabrics: Fabric[]; hangs: boolean }
interface Fine { mesh: GarmentMesh; laid: Laid; round: Round; out: Float32Array; from: Float32Array }

/**
 * Finer cloth for the walk, where the device can work it out. The plain cloth is solved all the while and is what everybody sees first. A round of the walk is
 * worked out beside it, and when it is there the figure goes over to it, without a word. Where it cannot be, or fails, nothing changes and nothing is said.
 */
export class Finer {
  private run = 0; private worn?: Map<string, Fine>; private asked = ''; private share = 0
  /** what became of it, for whoever looks for it: a test, or a person at the console */
  state = 'nothing asked'
  constructor(private body: Body, private standing: Float32Array, /** the garments are to be drawn with other points now */ private changed: () => void) {}
  /** Another outfit, or another cut: what was worked out is of no use. */
  drop() { this.run++; const had = !!this.worn; this.worn = undefined; this.asked = ''; this.share = 0; this.state = 'nothing asked'; return had }
  mesh(id: string) { return this.worn?.get(id)?.mesh }
  /** whether she must go on walking for a moment, until the plain cloth is shown again */
  get shown() { return this.share > 0 }
  /** She walks: work it out, unless it is there, or was tried and could not be. */
  ask(dressed: () => Dressed[], walk: string, stride: number, air: number) {
    const key = `${walk},${stride},${air}`; if (this.asked === key || !canRehearse()) return; this.asked = key; const mine = ++this.run, on = () => mine === this.run; this.state = 'waiting'
    void (async () => {
      await new Promise((r) => setTimeout(r, 700)); if (!on()) return // she sets off first, and a dial may still be turning
      const since = performance.now(), breathe = () => new Promise((r) => setTimeout(r, 30)), list = dressed().filter((d) => !d.coarse.fitted); if (!list.length || list.some((d) => !d.coarse.pattern)) { this.state = 'nothing here is cut from a pattern'; return }
      const cut: { d: Dressed; mesh: GarmentMesh; laid: Laid }[] = []
      for (const d of list) { let mesh: GarmentMesh | undefined; for (const thread of [THREAD, THREAD * 1.2, THREAD * 1.5]) { await breathe(); if (!on()) return; try { mesh = d.cut(thread); break } catch { /* a thread of this length does not sew here; a little longer may */ } } if (!mesh) throw new Error(`${d.id} cannot be cut finer`); await breathe(); cut.push({ d, mesh, laid: laidOn(d.coarse, mesh) }) }
      await breathe(); if (!on()) return; const sewn = performance.now(), poses = posesOf(this.body, walk, stride, air), rounds = await rehearse(cut.map(({ d, mesh }) => ({ mesh, fabrics: d.fabrics, hangs: d.hangs })), this.body, this.standing, poses, { stop: () => !on(), told: (s) => { if (on()) this.state = `${Math.round(s * 100)}%` } }); if (!rounds || !on()) return
      this.worn = new Map(cut.map(({ d, mesh, laid }, i) => [d.id, { mesh, laid, round: rounds[i], out: new Float32Array(mesh.positions.length), from: new Float32Array(mesh.positions.length) }])); this.share = 0
      this.state = `ready: ${cut.map((c) => c.mesh.positions.length / 3).join(' + ')} points, cut in ${((sewn - since) / 1000).toFixed(1)} s, solved in ${((performance.now() - sewn) / 1000).toFixed(1)} s`; this.changed()
    })().catch((e: unknown) => { if (on()) this.state = `not here: ${e instanceof Error ? e.message : e}` })
  }
  /** A moment later. `walking`: whether she is to be seen in it. */
  tick(dt: number, walking: boolean, walker: Walker) { const to = this.worn && walking && walker.round ? 1 : 0; this.share = Math.max(0, Math.min(1, this.share + (to ? dt / 0.6 : -dt / 0.35))) }
  /** Where the points of a garment are now, in the frame the cloth is solved in, from where the plain cloth is. */
  positions(id: string, plain: Float32Array, walker: Walker): Float32Array {
    const f = this.worn?.get(id); if (!f) return plain; const now = walker.round, k = this.share * this.share * (3 - 2 * this.share)
    if (k < 1 || !now) carriedBy(f.laid, plain, f.out); if (!k || !now) return f.out
    f.round.at(now.at, f.from); const e = walker.ownFelt.elements, F = f.from, o = f.out
    for (let i = 0; i < o.length; i += 3) { const x = F[i], y = F[i + 1], z = F[i + 2]; for (let c = 0; c < 3; c++) { const v = e[c] * x + e[4 + c] * y + e[8 + c] * z + e[12 + c]; o[i + c] = k < 1 ? o[i + c] * (1 - k) + v * k : v } }
    return o
  }
}
