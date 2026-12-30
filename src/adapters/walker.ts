import * as THREE from 'three'
import type { Body } from './figure-gltf.ts'
import { pagePose } from './figure-gltf.ts'
import type { Pose } from '../core/pose.ts'

type Stance = { q: THREE.Quaternion; p: THREE.Vector3 }[]
/** Drives the skeleton: from the page pose, through a blend, into a clip. Also carries the figure forward so cloth feels the air. */
export class Walker {
  readonly root: THREE.Object3D
  private straight: Stance
  private page: Stance
  private mixer: THREE.AnimationMixer
  private action?: THREE.AnimationAction
  /** Where a clip carries her, kept out of the mixer. A clip without it is walked on the spot, at `speed`. */
  private travels: Record<string, Travel | undefined> = {}
  private clips: Record<string, THREE.AnimationClip> = {}
  private travel?: Travel
  private since = 0
  /** where the soles were a moment ago, seen from the figure itself, and how fast that says she goes */
  private stood?: { x: number; z: number }[]
  private going = { x: 0, z: 0 }
  /** 0 = straight, as clothes are cut, 1 = in the page's pose */
  lean = 1
  /** 0 = on the page, 1 = fully in the clip */
  blend = 0
  /** m/s, in a clip that does not say itself how far it goes */
  speed = 0
  /** 1 = the clip's full step; a narrow hem needs less */
  stride = 1
  heading = 0
  /** how far the arms are lifted from the sides, in radians, to be dressed */
  lifted = 0
  /** Share of the walk the cloth feels as wind: 0 = still air, 1 = all of it. */
  air = 1
  /** She is to end up facing the way she stood on the page. She comes round on her own steps, so keep her walking until `astray` is small. */
  home = false
  /** how far round she is from the way she stood, -pi to pi */
  get astray() { return Math.atan2(Math.sin(this.heading), Math.cos(this.heading)) }
  /** Where the figure would be had it only travelled that share. Cloth is worked out here, then carried to where the figure is. */
  private felt = new THREE.Object3D()
  private body: Body
  private legs: Set<THREE.Bone>
  private feet: { b: THREE.Bone; y: number }[]
  constructor(body: Body) {
    this.body = body
    this.root = body.bones[0]
    this.root.position.set(0, 0, 0)
    this.straight = this.page = this.stance()
    this.root.updateMatrixWorld(true)
    this.legs = new Set(body.bones.filter((b) => /thigh|calf|foot|ball/.test(b.name)))
    this.feet = body.bones.filter((b) => /^(foot|ball)_/.test(b.name)).map((b) => ({ b, y: b.matrixWorld.elements[13] }))
    this.mixer = new THREE.AnimationMixer(this.root)
    for (const [name, c] of Object.entries(body.clips)) { const root = `${this.root.name}.`, own = c.tracks.filter((t) => !t.name.startsWith(root)), of = (k: string) => c.tracks.find((t) => t.name === root + k)
      this.clips[name] = new THREE.AnimationClip(name, c.duration, own); const p = of('position'), q = of('quaternion'); if (p && q) this.travels[name] = travelOf(p, q, c.duration) }
  }
  private stance(pose?: Pose): Stance { pagePose(this.body, pose); return this.body.bones.map((b) => ({ q: b.quaternion.clone(), p: b.position.clone() })) }
  /** Stand another way on the page. */
  pose(p?: Pose) { this.reset(); this.page = p ? this.stance(p) : this.straight; this.update(0) }
  play(name: string) {
    const a = this.mixer.clipAction(this.clips[name]); if (a === this.action) return
    a.reset().play(); if (this.action) a.crossFadeFrom(this.action, 0.5, false)
    this.action = a; this.travel = this.travels[name]; this.since = 0
  }
  update(dt: number) {
    if (this.blend > 0) this.mixer.update(dt)
    const k = this.blend * this.blend * (3 - 2 * this.blend)
    this.body.bones.forEach((b, i) => { if (i === 0) return
      const p = this.lean === 1 ? this.page[i] : { q: this.straight[i].q.clone().slerp(this.page[i].q, this.lean), p: this.straight[i].p.clone().lerp(this.page[i].p, this.lean) }
      b.quaternion.slerp(p.q, 1 - k * (this.legs.has(b) ? this.stride : 1)); if (b.name === 'pelvis') b.position.lerp(p.p, 1 - k)
    })
    if (this.lifted) for (const [s, q] of [['l', 1], ['r', -1]] as const) this.body.bones.find((b) => b.name === `upperarm_${s}`)!.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), q * this.lifted))
    // shorter steps lift the feet; put the lower one back on the floor
    this.root.position.y = 0; this.root.updateMatrixWorld(true)
    this.root.position.y = -Math.min(...this.feet.map(({ b, y }) => b.matrixWorld.elements[13] - y))
    let ahead = this.speed * k * dt, aside = 0
    if (this.travel && this.blend > 0) { const s = this.travel(this.since, dt); this.since += dt; ahead = s.ahead * k * this.stride; aside = s.aside * k * this.stride; if (!this.home) this.heading += s.turn }
    if (this.home) { const d = this.astray, most = 2.6 * dt; this.heading -= Math.max(-most, Math.min(most, d * Math.min(1, dt * 6))) }
    if ((this.stride < 1 || k < 1) && this.travel && k > 0) { // a shorter step, or one on the way into or out of the walk, goes less far: just so far that the foot that is down stays where it is
      // which is the one going back beneath her fastest: with short steps the other is hardly off the floor, so height does not tell them apart
      const now = this.soles(), was = this.stood
      if (was) { const back = now.map((f, i) => ({ x: (was[i].x - f.x) / dt, z: (was[i].z - f.z) / dt })), w = back.map((v) => Math.exp(v.z / 0.05)), all = w.reduce((a, b) => a + b, 0), e = Math.min(1, dt / 0.03)
        for (const c of ['x', 'z'] as const) this.going[c] += (back.reduce((a, v, i) => a + (v[c] * w[i]) / all, 0) - this.going[c]) * e
        ahead = this.going.z * dt; aside = this.going.x * dt }
      this.stood = now
    } else { this.stood = undefined; this.going = { x: 0, z: 0 } }
    this.root.rotation.y = this.heading
    this.felt.rotation.y = this.heading /* a turn is felt whole, however still the air: it is what swings a skirt */; this.felt.position.y = this.root.position.y
    for (const [o, go] of [[this.root, 1], [this.felt, this.air]] as const) { const s = Math.sin(o.rotation.y), c = Math.cos(o.rotation.y); o.position.x += (s * ahead + c * aside) * go; o.position.z += (c * ahead - s * aside) * go }
    this.root.updateMatrixWorld(true); this.felt.updateMatrixWorld()
  }
  /** Heel and ball of both feet, as she sees them: from her own middle, and the way she faces. */
  private soles() { const s = Math.sin(this.root.rotation.y), c = Math.cos(this.root.rotation.y), o = this.root.position; return this.feet.map(({ b }) => { const e = b.matrixWorld.elements, x = e[12] - o.x, z = e[14] - o.z; return { x: c * x - s * z, z: s * x + c * z } }) }
  /** Bone matrices for the cloth, in the frame where only the felt share of the walk happens. */
  matrices(out = new Float32Array(this.body.bones.length * 16)) {
    const toFelt = this.root.matrixWorld.clone().invert().premultiply(this.felt.matrixWorld), m = new THREE.Matrix4()
    this.body.bones.forEach((b, i) => m.multiplyMatrices(toFelt, b.matrixWorld).toArray(out, i * 16)); return out
  }
  /** How far into its round the clip is, in seconds. Only while she is wholly in a clip that carries her itself. */
  get round() { return this.travel && this.blend === 1 && this.action ? { at: this.since % this.action.getClip().duration, seconds: this.action.getClip().duration } : undefined }
  /** From her own place, facing as she faces, to the frame the cloth is solved in. */
  get ownFelt() { return this.felt.matrixWorld }
  /** Carries cloth from that frame to where the figure really is. */
  get carry() { return this.felt.matrixWorld.clone().invert().premultiply(this.root.matrixWorld) }
  /** Let go of the figure. */
  done() { this.mixer.stopAllAction(); this.mixer.uncacheRoot(this.root) }
  reset() { this.stood = undefined; this.going = { x: 0, z: 0 }; this.since = 0; this.action?.stop(); this.action = undefined; this.lean = 1; this.blend = this.heading = 0; this.root.position.set(0, 0, 0); this.felt.position.set(0, 0, 0); this.felt.rotation.y = 0; this.update(0) }
}

/** How far she goes in the next moment, told from the way she faces after it, and how much she turns. */
type Travel = (from: number, dt: number) => { ahead: number; aside: number; turn: number }
function travelOf(p: THREE.KeyframeTrack, q: THREE.KeyframeTrack, long: number): Travel {
  const P = p.InterpolantFactoryMethodLinear(new Float32Array(3)), Q = q.InterpolantFactoryMethodLinear(new Float32Array(4)), at = (t: number) => { const [x, , z] = P.evaluate(t), [, y, , w] = Q.evaluate(t); return { x, z, y: 2 * Math.atan2(y, w) } }
  const part = (a: number, b: number) => { const f = at(a), g = at(b), turn = Math.atan2(Math.sin(g.y - f.y), Math.cos(g.y - f.y)), s = Math.sin(g.y), c = Math.cos(g.y), x = g.x - f.x, z = g.z - f.z; return { ahead: s * x + c * z, aside: c * x - s * z, turn } }
  return (from, dt) => { const a = from % long, b = a + dt; if (b <= long) return part(a, b); const one = part(a, long), two = part(0, b - long); return { ahead: one.ahead + two.ahead, aside: one.aside + two.aside, turn: one.turn + two.turn } }
}
