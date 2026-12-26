import * as THREE from 'three'
import type { Body } from './figure-gltf.ts'
import { pagePose } from './figure-gltf.ts'

/** Drives the skeleton: from the page pose, through a blend, into a clip. Also carries the figure forward so cloth feels the air. */
export class Walker {
  readonly root: THREE.Object3D
  private page: { q: THREE.Quaternion; p: THREE.Vector3 }[]
  private mixer: THREE.AnimationMixer
  private action?: THREE.AnimationAction
  /** 0 = on the page, 1 = fully in the clip */
  blend = 0
  speed = 0
  /** 1 = the clip's full step; a narrow hem needs less */
  stride = 1
  heading = 0
  private body: Body
  private legs: Set<THREE.Bone>
  private feet: { b: THREE.Bone; y: number }[]
  constructor(body: Body) {
    this.body = body
    this.root = body.bones[0]
    this.root.position.set(0, 0, 0)
    pagePose(body)
    this.page = body.bones.map((b) => ({ q: b.quaternion.clone(), p: b.position.clone() }))
    this.root.updateMatrixWorld(true)
    this.legs = new Set(body.bones.filter((b) => /thigh|calf|foot|ball/.test(b.name)))
    this.feet = body.bones.filter((b) => /^(foot|ball)_/.test(b.name)).map((b) => ({ b, y: b.matrixWorld.elements[13] }))
    this.mixer = new THREE.AnimationMixer(this.root)
  }
  play(name: string) {
    const a = this.mixer.clipAction(this.body.clips[name]); if (a === this.action) return
    a.reset().play(); if (this.action) a.crossFadeFrom(this.action, 0.5, false)
    this.action = a
  }
  update(dt: number) {
    if (this.blend > 0) this.mixer.update(dt)
    const k = this.blend * this.blend * (3 - 2 * this.blend)
    this.body.bones.forEach((b, i) => { if (i === 0) return
      const p = this.page[i]
      b.quaternion.slerp(p.q, 1 - k * (this.legs.has(b) ? this.stride : 1)); if (b.name === 'pelvis') b.position.lerp(p.p, 1 - k)
    })
    // shorter steps lift the feet; put the lower one back on the floor
    this.root.position.y = 0; this.root.updateMatrixWorld(true)
    this.root.position.y = -Math.min(...this.feet.map(({ b, y }) => b.matrixWorld.elements[13] - y))
    this.root.rotation.y = this.heading
    this.root.position.x += Math.sin(this.heading) * this.speed * k * dt; this.root.position.z += Math.cos(this.heading) * this.speed * k * dt
    this.root.updateMatrixWorld(true)
  }
  matrices(out = new Float32Array(this.body.bones.length * 16)) { this.body.bones.forEach((b, i) => b.matrixWorld.toArray(out, i * 16)); return out }
  reset() { this.blend = 0; this.heading = 0; this.root.position.set(0, 0, 0); this.update(0) }
}
