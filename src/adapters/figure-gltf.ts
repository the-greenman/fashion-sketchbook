import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { Bone, Figure, Part, V3 } from '../core/figure.ts'
import { LIMBS, type Pose } from '../core/pose.ts'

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

/** How the figure stands on the page. Without a pose, straight: arms lowered from the A-pose. Bones have identity rest rotation, so these are plain z turns. */
export function pagePose(body: Body, pose?: Pose, armDrop = 0.35) {
  for (const b of body.bones) b.quaternion.identity()
  for (const [s, k] of [['l', -1], ['r', 1]] as const) {
    body.bones.find((b) => b.name === `upperarm_${s}`)!.rotation.set(0, 0, k * armDrop)
    body.bones.find((b) => b.name === `lowerarm_${s}`)!.rotation.set(0.6, 0, k * -0.02) // rest pose has forearms forward; bring them into the page plane
    body.bones.find((b) => b.name === `thigh_${s}`)!.rotation.set(0, 0, k * 0.085) // croquis stance: feet close
  }
  const rest = body.mesh.skeleton.boneInverses[body.bones.findIndex((b) => b.name === 'pelvis')].clone().invert()
  body.bones.find((b) => b.name === 'pelvis')!.position.setFromMatrixPosition(rest)
  if (pose) lean(body, pose)
}
/** Turn each part, in the plane of the page, until it leans as the pose says: hips, back, shoulders, then the limbs from the body outwards. */
function lean({ bones }: Body, pose: Pose) {
  const top = bones[0], at = (n: string) => bones.find((b) => b.name === n)!, spot = (n: string) => at(n).getWorldPosition(new THREE.Vector3()), axis = new THREE.Vector3(0, 0, 1), rad = Math.PI / 180
  const turn = (b: THREE.Bone, by: number) => { const q = b.getWorldQuaternion(new THREE.Quaternion()).premultiply(new THREE.Quaternion().setFromAxisAngle(axis, by)); b.quaternion.copy(b.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q)); top.updateMatrixWorld(true) }
  const across = (n: string) => spot(`${n}_l`).sub(spot(`${n}_r`)), middle = (n: string) => spot(`${n}_l`).add(spot(`${n}_r`)).multiplyScalar(0.5), spine = bones.filter((b) => b.name.startsWith('spine'))
  top.updateMatrixWorld(true); const x = spot('pelvis').x
  turn(at('pelvis'), pose.hips * rad)
  for (let k = 0; k < 3; k++) { const d = middle('upperarm').sub(middle('thigh')), by = Math.atan2(d.x, d.y) - pose.back * rad; for (const b of spine) turn(b, by / spine.length) }
  const s = across('upperarm'); turn(spine.at(-1)!, pose.shoulders * rad - Math.atan2(s.y, s.x))
  turn(at('neck_01'), -0.7 * at('neck_01').getWorldQuaternion(new THREE.Quaternion()).z * 2) // the head stays nearly upright
  for (const side of ['l', 'r'] as const) {
    LIMBS.forEach(([n], i) => { const [bone, end] = [['upperarm', 'lowerarm'], ['lowerarm', 'hand'], ['thigh', 'calf'], ['calf', 'foot']][i], d = spot(`${end}_${side}`).sub(spot(`${bone}_${side}`)); turn(at(`${bone}_${side}`), pose[`${n}_${side}`] * rad - Math.atan2(d.x, -d.y)) })
    const fore = pose[`fore_${side}`] * (side === 'l' ? -1 : 1); if (fore > 20) turn(at(`hand_${side}`), (side === 'l' ? 1 : -1) * (fore + 6) * rad) // a hand on the hip lies along it, or it would reach into the skirt
    turn(at(`foot_${side}`), -at(`foot_${side}`).getWorldQuaternion(new THREE.Quaternion()).z * 2) // soles flat
  }
  // on the floor, the feet about the middle of the page
  const low = Math.min(...['l', 'r'].map((q) => spot(`foot_${q}`).y)) - 0.071, feet = middle('foot').x; at('pelvis').position.y -= low; at('pelvis').position.x += x - (feet * 0.5 + spot('neck_01').x * 0.5); top.updateMatrixWorld(true)
}
/** Where the bones are in a pose, without disturbing the figure. */
export const bonesIn = (body: Body, pose: Pose): Bone[] => inPose(body, pose, () => bonesOf(body))
/** The whole figure as it stands in a pose, for its outline on a sheet. */
export const figureIn = (body: Body, pose: Pose): Figure => inPose(body, pose, () => snapshot(body))
/** Look at the figure in a pose, and leave it standing as it was. */
function inPose<T>(body: Body, pose: Pose, see: () => T): T {
  const had = body.bones.map((b) => ({ q: b.quaternion.clone(), p: b.position.clone() })), top = body.bones[0]
  top.position.set(0, 0, 0); pagePose(body, pose); top.quaternion.identity(); top.updateMatrixWorld(true); const out = see()
  body.bones.forEach((b, i) => { b.quaternion.copy(had[i].q); b.position.copy(had[i].p) }); top.updateMatrixWorld(true); return out
}

/** Freeze the current pose for the core. */
export function snapshot(body: Body): Figure {
  const { mesh } = body, n = mesh.geometry.attributes.position.count, positions = new Float32Array(n * 3), v = new THREE.Vector3()
  root(mesh).updateMatrixWorld(true)
  for (let i = 0; i < n; i++) mesh.localToWorld(mesh.getVertexPosition(i, v)).toArray(positions, i * 3)
  return {
    positions, index: mesh.geometry.index!.array, skinIndex: mesh.geometry.attributes.skinIndex.array, skinWeight: mesh.geometry.attributes.skinWeight.array,
    bones: bonesOf(body),
  }
}
function bonesOf({ bones }: Body): Bone[] {
  const at = (b: THREE.Object3D) => b.getWorldPosition(new THREE.Vector3()).toArray() as V3
  return bones.map((b) => {
    const a = at(b), kid = b.children.find((c) => (c as THREE.Bone).isBone && !/clavicle|thigh/.test(c.name))
    return { name: b.name, part: partOf(b.name), a, b: kid ? at(kid) : (b.name === 'head' ? [a[0], a[1] + 0.2, a[2]] : a) }
  })
}
const root = (o: THREE.Object3D): THREE.Object3D => (o.parent ? root(o.parent) : o)
