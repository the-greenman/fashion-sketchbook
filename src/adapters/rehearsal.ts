import type { Body } from './figure-gltf.ts'
import { Walker } from './walker.ts'

/** Every pose she takes from standing as she was sewn into her clothes to the end of the second round of a clip, FPS a second. */
export interface Poses { bones: Float32Array[]; /** where she is herself in each, for cloth told from there */ own: Float32Array[]; /** the arms are out of the way of the skirt until then */ arms: boolean[]; /** the first pose of the round that is kept, and how many there are */ from: number; round: number; seconds: number }
export const FPS = 30
/** The figure is posed for each in turn, and left standing as it was. */
export function posesOf(body: Body, clip: string, stride: number, air: number): Poses {
  const had = body.bones.map((b) => ({ q: b.quaternion.clone(), p: b.position.clone() })), w = new Walker(body), out: Poses = { bones: [], own: [], arms: [], from: 0, round: 0, seconds: body.clips[clip].duration }
  const n = Math.round(out.seconds * FPS), dt = out.seconds / n, keep = (arms: boolean) => { out.bones.push(w.matrices()); out.own.push(new Float32Array(w.ownFelt.elements)); out.arms.push(arms) }, ease = (t: number) => t * t * (3 - 2 * t), UP = 0.75
  w.air = air; w.stride = stride; w.update(0)
  for (let k = 0; k < 24; k++) keep(false) // hang
  for (let k = 0; k < 18; k++) { w.lifted = UP * ease((k + 1) / 18); w.update(0); keep(false) } // the hands come out of a wide skirt
  for (let k = 0; k < 16; k++) keep(true)
  for (let k = 0; k < 24; k++) { w.lifted = UP * (1 - ease((k + 1) / 24)); w.update(0); keep(true) }
  w.lifted = 0; w.play(clip); for (let k = 0; k < n; k++) { w.blend = Math.min(1, (k + 1) / FPS); w.update(dt); keep(true) }
  // the first round began while she set off, so the clip is where it would be, and the second is as every one after it
  out.from = out.bones.length; out.round = n; for (let k = 0; k < n; k++) { w.update(dt); keep(true) }
  w.done(); body.bones.forEach((b, i) => { b.quaternion.copy(had[i].q); b.position.copy(had[i].p) }); body.bones[0].updateMatrixWorld(true); return out
}
