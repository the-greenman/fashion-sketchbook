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
  /** 0 = straight, as clothes are cut, 1 = in the page's pose */
  lean = 1
  /** 0 = on the page, 1 = fully in the clip */
  blend = 0
  speed = 0
  /** 1 = the clip's full step; a narrow hem needs less */
  stride = 1
  heading = 0
  /** Share of the walk the cloth feels as wind: 0 = still air, 1 = all of it. */
  air = 1
  /** Where the figure would be had it only travelled that share. Cloth is worked out here, then carried to where the figure is. */
  private felt = new THREE.Object3D()
  private was = 0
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
  }
  private stance(pose?: Pose): Stance { pagePose(this.body, pose); return this.body.bones.map((b) => ({ q: b.quaternion.clone(), p: b.position.clone() })) }
  /** Stand another way on the page. */
  pose(p?: Pose) { this.reset(); this.page = p ? this.stance(p) : this.straight; this.update(0) }
  play(name: string) {
    const a = this.mixer.clipAction(this.body.clips[name]); if (a === this.action) return
    a.reset().play(); if (this.action) a.crossFadeFrom(this.action, 0.5, false)
    this.action = a
  }
  update(dt: number) {
    if (this.blend > 0) this.mixer.update(dt)
    const k = this.blend * this.blend * (3 - 2 * this.blend)
    this.body.bones.forEach((b, i) => { if (i === 0) return
      const p = this.lean === 1 ? this.page[i] : { q: this.straight[i].q.clone().slerp(this.page[i].q, this.lean), p: this.straight[i].p.clone().lerp(this.page[i].p, this.lean) }
      b.quaternion.slerp(p.q, 1 - k * (this.legs.has(b) ? this.stride : 1)); if (b.name === 'pelvis') b.position.lerp(p.p, 1 - k)
    })
    // shorter steps lift the feet; put the lower one back on the floor
    this.root.position.y = 0; this.root.updateMatrixWorld(true)
    this.root.position.y = -Math.min(...this.feet.map(({ b, y }) => b.matrixWorld.elements[13] - y))
    this.root.rotation.y = this.heading
    this.felt.rotation.y += (this.heading - this.was) * this.air; this.was = this.heading; this.felt.position.y = this.root.position.y
    for (const [o, go] of [[this.root, 1], [this.felt, this.air]] as const) { const d = this.speed * k * dt * go; o.position.x += Math.sin(o.rotation.y) * d; o.position.z += Math.cos(o.rotation.y) * d }
    this.root.updateMatrixWorld(true); this.felt.updateMatrixWorld()
  }
  /** Bone matrices for the cloth, in the frame where only the felt share of the walk happens. */
  matrices(out = new Float32Array(this.body.bones.length * 16)) {
    const toFelt = this.root.matrixWorld.clone().invert().premultiply(this.felt.matrixWorld), m = new THREE.Matrix4()
    this.body.bones.forEach((b, i) => m.multiplyMatrices(toFelt, b.matrixWorld).toArray(out, i * 16)); return out
  }
  /** Carries cloth from that frame to where the figure really is. */
  get carry() { return this.felt.matrixWorld.clone().invert().premultiply(this.root.matrixWorld) }
  reset() { this.lean = 1; this.blend = this.heading = this.was = 0; this.root.position.set(0, 0, 0); this.felt.position.set(0, 0, 0); this.felt.rotation.y = 0; this.update(0) }
}
