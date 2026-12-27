// Builds public/body.glb: a croquis-proportioned figure (MakeHuman base mesh, CC0) with
// Quaternius' Universal Animation Library clips (CC0) retargeted on to it.
// usage: node scripts/build-body.ts <mpfb2 data dir> <AnimationLibrary_Godot_Standard.glb>
import { readFileSync, writeFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'

;(globalThis as any).self = globalThis
;(globalThis as any).FileReader = class {
  result: any; onloadend?: () => void
  readAsArrayBuffer(b: Blob) { b.arrayBuffer().then((r) => { this.result = r; this.onloadend?.() }) }
}
const [data, animPath] = process.argv.slice(2)

// --- mesh -------------------------------------------------------------------
const pos: number[][] = [], quads: number[][] = []
let group = ''
for (const line of readFileSync(`${data}/3dobjs/base.obj`, 'utf8').split('\n')) {
  const t = line.trim().split(/\s+/)
  if (t[0] === 'v') pos.push(t.slice(1, 4).map(Number))
  else if (t[0] === 'g') group = t[1]
  else if (t[0] === 'f' && group === 'body') quads.push(t.slice(1).map((s) => parseInt(s) - 1))
}
const morph = (file: string, w: number) => {
  for (const l of gunzipSync(readFileSync(`${data}/targets/${file}.target.gz`)).toString().split('\n')) {
    if (!l || l[0] === '#') continue
    const [i, x, y, z] = l.trim().split(/\s+/).map(Number)
    pos[i][0] += x * w; pos[i][1] += y * w; pos[i][2] += z * w
  }
}
const M = 'macrodetails/', K = 'female-young-averagemuscle-'
for (const r of ['african', 'asian', 'caucasian']) morph(`${M}${r}-female-young`, 1 / 3)
morph(`${M}universal-${K}averageweight`, 0.45); morph(`${M}universal-${K}minweight`, 0.55)
morph(`${M}proportions/${K}averageweight-idealproportions`, 0.8)
morph(`${M}height/${K}averageweight-maxheight`, 0.35)
// Croquis legs: about 9 heads tall rather than 7.5
morph('legs/upperlegs-height-incr', 1); morph('legs/lowerlegs-height-incr', 1)

// a croquis face: an egg that narrows to the chin
morph('head/head-oval', 0.8); morph('chin/chin-width-decr', 0.8); morph('chin/chin-triangle', 0.5)

const S = 0.1 // MakeHuman decimetres -> metres
const nBody = 13380
let minY = Infinity
for (let i = 0; i < nBody; i++) minY = Math.min(minY, pos[i][1])
const P = pos.map(([x, y, z]) => new THREE.Vector3(x * S, (y - minY) * S, z * S))

// --- skeleton: bones at joint-cube centres, identity rest rotation --------------
const cubes: Record<string, number[]> = {}
group = ''
for (const line of readFileSync(`${data}/3dobjs/base.obj`, 'utf8').split('\n')) {
  const t = line.trim().split(/\s+/)
  if (t[0] === 'g') group = t[1]
  else if (t[0] === 'f' && group.startsWith('joint-')) (cubes[group] ??= []).push(...t.slice(1).map((s) => parseInt(s) - 1))
}
const rig = JSON.parse(readFileSync(`${data}/rigs/standard/rig.game_engine.json`, 'utf8'))
const joint = (e: any) => {
  const ids = e.strategy === 'CUBE' ? [...new Set(cubes[e.cube_name])] : e.strategy === 'VERTEX' ? [e.vertex_index] : e.vertex_indices
  if (!ids?.length) throw new Error('joint ' + JSON.stringify(e))
  return ids.reduce((a: THREE.Vector3, i: number) => a.add(P[i]), new THREE.Vector3()).divideScalar(ids.length)
}
const names: string[] = []
const visit = (n: string) => { names.push(n); for (const k of Object.keys(rig)) if (rig[k].parent === n) visit(k) }
visit('Root')
const head = Object.fromEntries(names.map((n) => [n, n === 'Root' ? new THREE.Vector3() : joint(rig[n].head)]))
const tail = Object.fromEntries(names.map((n) => [n, joint(rig[n].tail)]))
const bones = names.map((n) => Object.assign(new THREE.Bone(), { name: n }))
const bone = (n: string) => bones[names.indexOf(n)]
for (const n of names) {
  const p = rig[n].parent
  bone(n).position.copy(head[n]).sub(p ? head[p] : new THREE.Vector3())
  if (p) bone(p).add(bone(n))
}

const weights: [number, number][][] = Array.from({ length: nBody }, () => [])
const W = JSON.parse(readFileSync(`${data}/rigs/standard/weights.game_engine.json`, 'utf8')).weights
for (const [n, list] of Object.entries<[number, number][]>(W)) for (const [v, w] of list) if (v < nBody && names.includes(n)) weights[v].push([names.indexOf(n), w])
const si = new Uint16Array(nBody * 4), sw = new Float32Array(nBody * 4)
weights.forEach((l, v) => {
  l.sort((a, b) => b[1] - a[1]); const top = l.slice(0, 4), sum = top.reduce((a, b) => a + b[1], 0) || 1
  if (!top.length) top.push([0, 1])
  top.forEach(([b, w], k) => { si[v * 4 + k] = b; sw[v * 4 + k] = w / (l.length ? sum : 1) })
})
// --- slim: notebook figures are about a fifth narrower for their height. Limbs keep their length, the trunk its height, all lose width.
const SLIM = 0.8, slim = (n: string) => { // how this bone shrinks what hangs on it
  if (/^head/.test(n)) return new THREE.Matrix3().set(1.04, 0, 0, 0, 1.07, 0, 0, 0, 1)
  if (!/arm|hand|index|middle|pinky|ring|thumb|thigh|calf/.test(n)) return new THREE.Matrix3().set(SLIM, 0, 0, 0, 1, 0, 0, 0, SLIM)
  const u = tail[n].clone().sub(head[n]).normalize(), k = 1 - SLIM, m = [u.x, u.y, u.z].flatMap((a, i) => [u.x, u.y, u.z].map((b, j) => k * a * b + (i === j ? SLIM : 0)))
  return new THREE.Matrix3().set(...(m as [number, number, number, number, number, number, number, number, number]))
}
const was = Object.fromEntries(names.map((n) => [n, head[n].clone()])), S3 = Object.fromEntries(names.map((n) => [n, slim(n)]))
for (const n of names) { const p = rig[n].parent; head[n] = was[n].clone().sub(p ? was[p] : new THREE.Vector3()).applyMatrix3(p ? S3[p] : S3[n]).add(p ? head[p] : new THREE.Vector3()); if (n === 'head') head[n].y += 0.013 /* a longer neck */; bone(n).position.copy(head[n]).sub(p ? head[p] : new THREE.Vector3()) }
for (let v = 0; v < nBody; v++) { const to = new THREE.Vector3(); for (let k = 0; k < 4; k++) { const n = names[si[v * 4 + k]]; if (sw[v * 4 + k]) to.addScaledVector(P[v].clone().sub(was[n]).applyMatrix3(S3[n]).add(head[n]), sw[v * 4 + k]) } P[v].copy(to) }
// --- shoulders: the notebook's run in one straight line from a corner at the neck to the tip. Whatever swells above that line comes down on to it.
const NECK = [0.048, 1.752], TIP = [0.168, 1.692], line = (x: number) => NECK[1] - ((x - NECK[0]) * (NECK[1] - TIP[1])) / (TIP[0] - NECK[0]), ease = (t: number) => { const u = Math.min(1, Math.max(0, t)); return u * u * (3 - 2 * u) }
const tops = Array.from({ length: 41 }, (_, i) => { let t = 0; for (let v = 0; v < nBody; v++) if (Math.abs(Math.abs(P[v].x) - i * 0.005) < 0.006 && P[v].y < 1.8) t = Math.max(t, P[v].y); return t })
const over = tops.map((t, i) => Math.max(0, t - line(Math.max(NECK[0], i * 0.005))) * ease((i * 0.005 - 0.03) / 0.02) * ease((0.185 - i * 0.005) / 0.04)).map((_, i, a) => (a[Math.max(0, i - 1)] + a[i] + a[Math.min(40, i + 1)]) / 3)
for (let v = 0; v < nBody; v++) { const p = P[v], x = Math.abs(p.x) / 0.005, i = Math.floor(x); if (i < 40 && p.y < 1.82) p.y -= (over[i] * (1 - x + i) + over[i + 1] * (x - i)) * ease(1 - (tops[i] - p.y) / 0.16) }
const geo = new THREE.BufferGeometry()
geo.setAttribute('position', new THREE.Float32BufferAttribute(P.slice(0, nBody).flatMap((p) => p.toArray()), 3))
geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4))
geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4))
geo.setIndex(quads.flatMap((q) => (q.length === 4 ? [q[0], q[1], q[2], q[0], q[2], q[3]] : q)))
geo.computeVertexNormals()
const mesh = new THREE.SkinnedMesh(geo, new THREE.MeshStandardMaterial({ color: 0xffffff }))
mesh.name = 'Figure'
mesh.add(bones[0]); mesh.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(bones))

// --- retarget: carry each source bone's world-space rotation away from its rest pose --------
const buf = readFileSync(animPath)
const src = await new Promise<any>((ok, no) => new GLTFLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length) as ArrayBuffer, '', ok, no))
const root: THREE.Object3D = src.scene
const sb = (n: string) => root.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(n))!
const map: Record<string, string> = { pelvis: 'DEF-hips', spine_01: 'DEF-spine.001', spine_02: 'DEF-spine.002', spine_03: 'DEF-spine.003', neck_01: 'DEF-neck', head: 'DEF-head' }
for (const [s, S2] of [['l', 'L'], ['r', 'R']]) Object.assign(map, {
  [`clavicle_${s}`]: `DEF-shoulder.${S2}`, [`upperarm_${s}`]: `DEF-upper_arm.${S2}`, [`lowerarm_${s}`]: `DEF-forearm.${S2}`, [`hand_${s}`]: `DEF-hand.${S2}`,
  [`thigh_${s}`]: `DEF-thigh.${S2}`, [`calf_${s}`]: `DEF-shin.${S2}`, [`foot_${s}`]: `DEF-foot.${S2}`, [`ball_${s}`]: `DEF-toe.${S2}` })
const FINGERS = { thumb: 'thumb', index: 'f_index', middle: 'f_middle', ring: 'f_ring', pinky: 'f_pinky' }
for (const [s, S2] of [['l', 'L'], ['r', 'R']]) for (const [t, f] of Object.entries(FINGERS)) for (const k of ['01', '02', '03']) map[`${t}_${k}_${s}`] = `DEF-${f}.${k}.${S2}`
for (const [t, s] of Object.entries(map)) if (!root.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(s))) throw new Error(`no ${s} for ${t}`)
root.updateMatrixWorld(true)
const wq = (o: THREE.Object3D) => o.getWorldQuaternion(new THREE.Quaternion()), wp = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3())
const mixer = new THREE.AnimationMixer(root)
const clipOf = (n: string) => src.animations.find((a: any) => a.name === n)
// The bind pose of the source is its rest; limbs are aligned by direction so A-pose vs T-pose does not matter.
const child: Record<string, string> = { upperarm: 'lowerarm', lowerarm: 'hand', thigh: 'calf', calf: 'foot', clavicle: 'upperarm', foot: 'ball' }
const rest: Record<string, THREE.Quaternion> = {}
/** Which way a hand bone points and which way the palm is wide. Direction alone would leave it free to roll. */
const frame = (at: (n: string) => THREE.Vector3, bone: string, s: string) => {
  const m = bone.match(/^(\w+)_0([123])$/), [a, b] = !m ? ['hand', 'middle_01'] : m[2] === '3' ? [`${m[1]}_02`, `${m[1]}_03`] : [bone, `${m[1]}_0${+m[2] + 1}`]
  const x = at(`${b}_${s}`).clone().sub(at(`${a}_${s}`)).normalize(), z = x.clone().cross(at(`pinky_01_${s}`).clone().sub(at(`index_01_${s}`))).normalize()
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, z.clone().cross(x), z))
}
for (const [t, s] of Object.entries(map)) {
  const q0inv = wq(sb(s)).invert()
  const m = t.match(/^(\w+)_([lr])$/), c = m && child[m[1]]
  const A = new THREE.Quaternion()
  if (c && m[1] !== 'foot' && m[1] !== 'clavicle') {
    const cn = `${c}_${m[2]}`
    A.setFromUnitVectors(head[cn].clone().sub(head[t]).normalize(), wp(sb(map[cn])).sub(wp(sb(s))).normalize())
  }
  if (m && (m[1] === 'hand' || /_0[123]$/.test(m[1]))) A.copy(frame((n) => wp(sb(map[n])), m[1], m[2])).multiply(frame((n) => head[n], m[1], m[2]).invert())
  rest[t] = q0inv.multiply(A)
}
const srcHip0 = wp(sb('DEF-hips')).y, scale = head.pelvis.y / srcHip0
const FPS = 30
const retarget = (name: string, as: string) => {
  const clip = clipOf(name), n = Math.round(clip.duration * FPS)
  mixer.stopAllAction(); mixer.clipAction(clip).play()
  const times = Array.from({ length: n + 1 }, (_, i) => (i / n) * clip.duration)
  const rot: Record<string, number[]> = {}, hip: number[] = []
  const prev: Record<string, THREE.Quaternion> = {}
  for (const t of times) {
    mixer.setTime(Math.min(t, clip.duration - 1e-4)); root.updateMatrixWorld(true)
    const D: Record<string, THREE.Quaternion> = {}
    for (const b of names) {
      const p = rig[b].parent
      D[b] = map[b] ? wq(sb(map[b])).multiply(rest[b]) : p ? D[p].clone() : new THREE.Quaternion()
      if (!map[b]) continue
      const q = (p ? D[p].clone().invert() : new THREE.Quaternion()).multiply(D[b]).normalize()
      if (/_0[123]_/.test(b) && !b.startsWith('spine')) q.slerp(new THREE.Quaternion(), 0.55) // the source walks with its fists closed
      if (prev[b] && prev[b].dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w)
      prev[b] = q; (rot[b] ??= []).push(...q.toArray())
    }
    const h = wp(sb('DEF-hips')).multiplyScalar(scale)
    hip.push(h.x, h.y, h.z)
  }
  // glue the lowest foot to the floor: croquis legs are longer than the source's
  const tracks: THREE.KeyframeTrack[] = Object.entries(rot).map(([b, v]) => new THREE.QuaternionKeyframeTrack(`${b}.quaternion`, times, v))
  const m2 = new THREE.AnimationMixer(mesh), pos0 = bone('pelvis').position.clone()
  const probe = new THREE.AnimationClip(as, clip.duration, tracks); m2.clipAction(probe).play()
  const feet: number[] = [0, 0].flatMap((_, k) => Array.from({ length: nBody }, (_, v) => v).filter((v) => P[v].y < 0.03 && (P[v].x > 0) === !!k))
  const v3 = new THREE.Vector3()
  times.forEach((t, i) => {
    m2.setTime(Math.min(t, clip.duration - 1e-4)); bone('pelvis').position.set(hip[i * 3], hip[i * 3 + 1], hip[i * 3 + 2]); mesh.updateMatrixWorld(true)
    let low = Infinity
    for (let k = 0; k < feet.length; k += 3) low = Math.min(low, mesh.getVertexPosition(feet[k], v3).y)
    hip[i * 3 + 1] -= low
  })
  m2.stopAllAction(); m2.uncacheRoot(mesh)
  for (const b of bones) b.quaternion.identity(); bone('pelvis').position.copy(pos0)
  tracks.push(new THREE.VectorKeyframeTrack('pelvis.position', times, hip))
  return new THREE.AnimationClip(as, clip.duration, tracks)
}
const clips = [retarget('Walk_Formal_Loop', 'walk'), retarget('Walk_Loop', 'stroll'), retarget('Idle_Loop', 'idle'), retarget('Dance_Loop', 'dance')]
mesh.updateMatrixWorld(true)
const scene = new THREE.Scene(); scene.add(mesh)
const out = await new GLTFExporter().parseAsync(scene, { binary: true, animations: clips, onlyVisible: false }) as ArrayBuffer
writeFileSync('public/body.glb', Buffer.from(out))
const H = Math.max(...P.slice(0, nBody).map((p) => p.y)), chin = head.head.y
console.log(`body.glb ${(out.byteLength / 1e6).toFixed(2)} MB, ${nBody} verts, height ${H.toFixed(2)} m, ~${(H / (H - chin)).toFixed(1)} heads, hips at ${head.pelvis.y.toFixed(2)}`)
for (const n of ['upperarm_l', 'lowerarm_l', 'hand_l', 'thigh_l', 'calf_l', 'foot_l', 'neck_01', 'spine_01', 'spine_03']) console.log(n, head[n].toArray().map((x: number) => x.toFixed(3)).join(' '))
