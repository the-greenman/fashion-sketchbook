import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { Bone, Figure, Part, V3 } from '../core/figure.ts'

export interface Body {
  mesh: THREE.SkinnedMesh
  bones: THREE.Bone[]
  clips: Record<string, THREE.AnimationClip>
}

const partOf = (n: string): Part =>
  /clavicle|arm|hand|index|middle|pinky|ring|thumb/.test(n) ? 'arm' : /thigh|calf|foot|ball/.test(n) ? 'leg' : /head|neck/.test(n) ? 'head' : 'torso'

/** Some hosts refuse .glb files, so a copy in base64 beside it (`body.glb.json`) will do as well. */
export async function fetchBody(url: string): Promise<Body> {
  const r = await fetch(url).catch(() => undefined)
  if (r?.ok) return parseBody(await r.arrayBuffer())
  const text: string = await (await fetch(url + '.json')).json()
  return parseBody(Uint8Array.from(atob(text), (c) => c.charCodeAt(0)).buffer)
}

export async function parseBody(glb: ArrayBuffer): Promise<Body> {
  const g = await new GLTFLoader().parseAsync(glb, '')
  let mesh!: THREE.SkinnedMesh
  g.scene.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) mesh = o as THREE.SkinnedMesh })
  g.scene.updateMatrixWorld(true)
  return { mesh, bones: mesh.skeleton.bones, clips: Object.fromEntries(g.animations.map((c) => [c.name, c])) }
}

/** How the figure stands on the page: arms lowered from the A-pose. Bones have identity rest rotation, so these are plain z turns. */
export function pagePose(body: Body, armDrop = 0.42) {
  for (const b of body.bones) b.quaternion.identity()
  for (const [s, k] of [['l', -1], ['r', 1]] as const) {
    body.bones.find((b) => b.name === `upperarm_${s}`)!.rotation.set(0, 0, k * armDrop)
    body.bones.find((b) => b.name === `lowerarm_${s}`)!.rotation.set(0.6, 0, k * -0.02) // rest pose has forearms forward; bring them into the page plane
    body.bones.find((b) => b.name === `thigh_${s}`)!.rotation.set(0, 0, k * 0.085) // croquis stance: feet close
  }
  const rest = body.mesh.skeleton.boneInverses[body.bones.findIndex((b) => b.name === 'pelvis')].clone().invert()
  body.bones.find((b) => b.name === 'pelvis')!.position.setFromMatrixPosition(rest)
}

/** Freeze the current pose for the core. */
export function snapshot(body: Body): Figure {
  const { mesh, bones } = body, n = mesh.geometry.attributes.position.count, positions = new Float32Array(n * 3), v = new THREE.Vector3()
  root(mesh).updateMatrixWorld(true)
  for (let i = 0; i < n; i++) mesh.localToWorld(mesh.getVertexPosition(i, v)).toArray(positions, i * 3)
  const at = (b: THREE.Object3D) => b.getWorldPosition(new THREE.Vector3()).toArray() as V3
  return {
    positions, index: mesh.geometry.index!.array, skinIndex: mesh.geometry.attributes.skinIndex.array, skinWeight: mesh.geometry.attributes.skinWeight.array,
    bones: bones.map((b): Bone => {
      const a = at(b), kid = b.children.find((c) => (c as THREE.Bone).isBone && !/clavicle|thigh/.test(c.name))
      return { name: b.name, part: partOf(b.name), a, b: kid ? at(kid) : (b.name === 'head' ? [a[0], a[1] + 0.2, a[2]] : a) }
    }),
  }
}
const root = (o: THREE.Object3D): THREE.Object3D => (o.parent ? root(o.parent) : o)
