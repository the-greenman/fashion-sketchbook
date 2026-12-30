// Takes a notebook out of its .srs file and writes what a fashion show needs: every worn garment cut and sewn by the sketchbook's own
// cutter, but with finer thread; what each piece is made of; and the figure's walk as bones. Python and Blender read it from there.
// usage: node show/run-export.mjs <notebook.srs> <folder> [thread spacing in metres]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import * as THREE from 'three'
import { isPicture, srsStore, unpack, type Files } from '../src/adapters/srs/store.ts'
import { pagePose, parseBody, snapshot, type Body } from '../src/adapters/figure-gltf.ts'
import * as B from '../src/core/book.ts'
import { clothOf, madeOf, printOf, type Made } from '../src/core/cloth.ts'
import { orderOf } from '../src/core/cutter.ts'
import { ACROSS, LIBRARY } from '../src/core/library.ts'
import { trimsOf } from '../src/core/making.ts'
import { Mould } from '../src/core/mould.ts'
import { noPattern, tailor } from '../src/core/pattern.ts'
import { layOut } from '../src/core/pieces.ts'
import { seenFrom } from '../src/core/placed.ts'
import { manyRound, roundOf } from '../src/core/round.ts'
import { PAGE } from '../src/core/figure.ts'
import types from '../src/adapters/srs/notebook.srspkg.json?raw'

const [file, out, spacing = '0.011'] = process.env.SHOW_ARGS!.split('\n'), H = +spacing
mkdirSync(out, { recursive: true })

/** Arrays in one flat file, with a list of where each one lies. */
class Pack { private parts: Uint8Array[] = []; private at = 0; list: Record<string, { type: string; shape: number[]; at: number }> = {}
  add(name: string, a: Float32Array | Uint32Array | Uint16Array | Uint8Array, ...shape: number[]) { const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength), pad = (8 - (b.length % 8)) % 8; this.list[name] = { type: a.constructor.name.replace('Array', '').toLowerCase(), shape: shape.map((s) => (s < 0 ? a.length / shape.filter((x) => x > 0).reduce((p, x) => p * x, 1) : s)), at: this.at }; this.parts.push(b, new Uint8Array(pad)); this.at += b.length + pad }
  write(path: string, more: object = {}) { writeFileSync(`${path}.bin`, Buffer.concat(this.parts)); writeFileSync(`${path}.json`, JSON.stringify({ ...more, arrays: this.list }, null, 1)) } }

// --- the notebook
const engine = await import('../vendor/srs-bindings/srs_bindings.js'); await engine.default({ module_or_path: readFileSync('vendor/srs-bindings/srs_bindings_bg.wasm') } as never)
const tree = unpack(engine.SrsRepository, new Uint8Array(readFileSync(file)))
const files: Files = { async open() { return { files: Object.fromEntries(Object.entries(tree).filter(([p]) => !isPicture(p))), pictures: Object.keys(tree).filter(isPicture) } }, async read(p) { return tree[p] }, async write() {} }
const store = await srsStore(engine.SrsRepository, types, files), book = (await B.opened(await store.load(), async (id) => id))!
const ink = async (id: string) => { const b = await store.getInk(id); if (!b) return; mkdirSync(`${out}/ink`, { recursive: true }); writeFileSync(`${out}/ink/${id}.png`, Buffer.from(await b.arrayBuffer())); return `ink/${id}.png` }

// --- the figure
const glb = readFileSync('public/body.glb'), body = await parseBody(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length) as ArrayBuffer)
pagePose(body); const fig = snapshot(body), mould = new Mould(fig), standing = matrices(body)
function matrices(b: Body) { b.bones[0].updateMatrixWorld(true); return new Float32Array(b.bones.flatMap((x) => x.matrixWorld.toArray())) }

// --- prints are drawn as SVG, so that they are as sharp as the picture is large. Same marks and same order as `stage/ink.ts`.
const DYES: Record<string, string> = { dark: 'rgb(20,25,60)|.34', light: 'rgb(255,255,255)|.85' }, dye = (k: 'fill' | 'stroke', c?: string) => { if (!c) return `${k}="none"`; const [a, o] = (DYES[c] ?? c).split('|'); return `${k}="${a}"${o ? ` ${k}-opacity="${o}"` : ''}` }
type P = (typeof LIBRARY.prints)[number]
const marks = (p: P, spots: [number, number][]) => p.marks.map((m) => spots.map(([i, j]) => (m.at ?? [[0, 0]]).map(([x, y]) => { const s = `${dye('fill', m.fill)} ${dye('stroke', m.line)} stroke-width="${m.width ?? 0}" stroke-linecap="round" stroke-linejoin="round" transform="translate(${i + x} ${j + y})"`; return m.shape === 'dot' ? `<circle r="${m.r}" ${s}/>` : m.shape === 'box' ? `<rect width="${m.w}" height="${m.h}" ${s}/>` : `<path d="${m.d}" ${s}/>` }).join('')).join('')).join('\n')
const NEAR = [-100, 0, 100].flatMap((i) => [-100, 0, 100].map((j): [number, number] => [i, j]))
const svg = (box: string, w: number, h: number, inner: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" width="${w}" height="${h}">${inner}</svg>`
mkdirSync(`${out}/prints`, { recursive: true })
const printFile = (m: Made) => { const p = printOf(m, book.prints); if (!p.marks.length) return; writeFileSync(`${out}/prints/${p.id}.svg`, svg('0 0 100 100', 2048, 2048, marks(p, NEAR))); return { file: `prints/${p.id}.svg`, id: p.id, name: p.name, repeat: ACROSS / p.times } }
/** what was put on once, on a layer the size of a page, as the cloth of that side takes it */
const placedFile = (g: B.Garment<string>, side: 'front' | 'back') => {
  const inner = seenFrom(g.placed?.filter((p) => p.side !== 'round'), side).flatMap(({ p, over }) => { const print = [...(book.prints ?? []), ...LIBRARY.prints].find((q) => q.id === p.print); if (!print) return []; const k = 1000, w = (p.wide * k) / 100, row = p.row ?? 1, x = (p.at[0] - PAGE.x0) * k, y = (PAGE.y0 + PAGE.h - p.at[1]) * k
    const it = `<g transform="translate(${x} ${y}) rotate(${p.turn ?? 0}) scale(${w})">${marks(print, Array.from({ length: row }, (_, i): [number, number] => [(i - row / 2) * 100, -50]))}</g>`; return [side === 'back' && !over ? `<g transform="matrix(-1 0 0 1 ${PAGE.w * k} 0)">${it}</g>` : it] })
  if (!inner.length) return; writeFileSync(`${out}/prints/placed-${g.id}-${side}.svg`, svg(`0 0 ${PAGE.w * 1000} ${PAGE.h * 1000}`, PAGE.w * 4000, PAGE.h * 4000, inner.join('\n'))); return `prints/placed-${g.id}-${side}.svg`
}
/** The prints that go all the way round: each corner of each thread gets its place in the ring, as `app/table.svelte.ts` works it out. The picture is one repeat across and two high, the ring in the middle half. */
const ringsOf = (g: B.Garment<string>, mesh: ReturnType<typeof tailor>, k: Pack) => (g.placed ?? []).filter((p) => p.side === 'round').flatMap((q, n) => {
  const print = [...(book.prints ?? []), ...LIBRARY.prints].find((x) => x.id === q.print); if (!print) return []; const way = roundOf(mesh), panel = mesh.pattern!.panel, uv = new Float32Array(panel.length * 6).fill(-9)
  panel.forEach((_, t) => { const long = way.girth(way.tube[t], q.at[1]); if (!long) return; const many = manyRound(long, q.wide), s = way.at(t), h = way.high(t); for (let i = 0; i < 3; i++) { uv[(t * 3 + i) * 2] = (s[i] - q.at[0] / long) * many + 0.5; uv[(t * 3 + i) * 2 + 1] = 1 - (0.5 + (q.at[1] - h[i]) / q.wide + 0.5) / 2 } })
  const file = `prints/ring-${g.id}-${n}.svg`; writeFileSync(`${out}/${file}`, svg('0 -50 100 200', 2048, 4096, [-100, 0, 100].map((i) => `<g transform="translate(${i} 0) rotate(${q.turn ?? 0} 50 50)">${marks(print, [[0, 0]])}</g>`).join('\n'))); k.add(`ring${n}`, uv, -1, 3, 2); return [{ file, uv: `ring${n}`, wide: q.wide }]
})
const stuff = (m: Made) => { const c = clothOf(m); return { cloth: c.id, surface: c.surface, shine: !!c.shine, sheer: c.sheer ?? 0, fabric: c.fabric, colour: m.colour, sketch: m.sketch, print: printFile(m) } }

// --- the garments of every outfit that wears something, from the skin out
const outfits: object[] = []
for (const o of book.outfits) {
  const garments: object[] = [], worn = B.worn(book, o.id)
  for (const [layer, g] of worn.entries()) {
    const order = orderOf(g.cut!, layer); let mesh: ReturnType<typeof tailor> | undefined, used = H
    if (noPattern({ kind: order.kind, outlines: [order.front] }, fig)) { console.log('no pattern', g.name); continue }
    for (const h of [H, H * 1.2, H * 0.85, 0.014, 0.018, 0.022, 0.028]) try { mesh = tailor(order.kind, order.front, mould, { layer, spacing: h, behind: order.back, sleeves: order.sleeves, sleeve: order.sleeve, made: order.made, seams: order.seams, edging: order.edging, moves: order.moves }); used = h; break } catch (e) { console.log(`${g.name}: thread of ${h} does not sew:`, (e as Error).message) }
    if (!mesh?.pattern) continue
    const pat = mesh.pattern, trims = trimsOf(mesh, order.kind, order.made, order.front, order.back?.map(([x, y]) => [-x, y])), k = new Pack(), T = [...mesh.front, ...mesh.back]
    k.add('positions', mesh.positions, -1, 3); k.add('triangles', new Uint32Array(T), -1, 3); k.add('nfront', new Uint32Array([mesh.front.length / 3]), 1); k.add('uv', mesh.uvs, -1, 2); k.add('grain', pat.grain, -1, 3, 2); k.add('panel', pat.panel, -1); k.add('hold', mesh.hold, -1); k.add('skinIndex', mesh.skinIndex, -1, 4); k.add('skinWeight', mesh.skinWeight, -1, 4); k.add('seams', new Uint32Array(pat.seams.flat()), -1, 2)
    const spots = trims ? [...trims.buttons, ...trims.lines.flat()] : []; if (spots.length) { k.add('spotV', new Uint32Array(spots.flatMap((s) => s.v)), -1, 3); k.add('spotW', new Float32Array(spots.flatMap((s) => s.w)), -1, 3) }
    const cut = pat.panels.filter((p) => p.lines.length), laid = layOut(cut), panels = await Promise.all(pat.panels.map(async (p) => { const id = g.paint?.[p.key], a = p.lines.flat(), xs = a.map((q) => q[0]), ys = a.map((q) => q[1]); return { key: p.key, name: p.name, lines: p.lines, box: a.length ? [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] : undefined, made: stuff(madeOf(g.made, g.pieces, p.key)), paint: id && (await ink(id)) } }))
    const from = g.tries.find((t) => t.id === g.cut!.from) ?? g.tries.at(-1)!, usesInk = g.made.colour === 'drawing' || g.made.sketch > 0 || Object.values(g.pieces ?? {}).some((p) => p.colour === 'drawing')
    const rings = ringsOf(g, mesh, k); k.write(`${out}/${o.id}-${layer}-${g.id}`, { rings, id: g.id, name: g.name, kind: g.kind, layer, spacing: used, sleeves: mesh.sleeves, stride: mesh.stride, made: stuff(g.made), panels, laid: { w: laid.w, h: laid.h }, buttons: trims?.buttons.length ?? 0, lines: trims?.lines.map((l) => l.length) ?? [], placed: { front: placedFile(g, 'front'), back: placedFile(g, 'back') }, ink: usesInk ? { front: await ink(from.ink.front), back: await ink(from.ink.back) } : undefined, unlaid: pat.unlaid, unmoved: pat.unmoved })
    garments.push({ file: `${o.id}-${layer}-${g.id}`, name: g.name, kind: g.kind, stride: mesh.stride, points: mesh.positions.length / 3, threads: T.length / 3, spacing: used }); console.log(o.name, '|', g.name, g.kind, clothOf(g.made).id, 'points', mesh.positions.length / 3, 'spacing', used)
  }
  if (garments.length) outfits.push({ id: o.id, name: o.name, garments, notes: (book.notes ?? []).filter((n) => n.about.id === o.id).map((n) => n.text) }); else console.log(o.name, 'wears nothing that is cut')
}

// --- the walk: down the runway, a pose at the end, round, and back. `stroll` as the sketchbook walks it.
// The figure is carried along by whichever foot is on the floor, so no foot slides.
const FPS = 96, bones = body.bones, at = (n: string) => bones.find((b) => b.name === n)!, legs = new Set(bones.filter((b) => /thigh|calf|foot|ball/.test(b.name)))
const stanceOf = (pose?: Parameters<typeof pagePose>[1]) => { bones[0].position.set(0, 0, 0); bones[0].quaternion.identity(); pagePose(body, pose); return bones.map((b) => ({ q: b.quaternion.clone(), p: b.position.clone() })) }
const smooth = (t: number) => { const u = Math.min(1, Math.max(0, t)); return u * u * (3 - 2 * u) }
// what makes a walk a runway walk: the feet nearly on one line, the arms close and the hands loose, more of the hips
const ACROSS_ = new THREE.Vector3(1, 0, 0), UPRIGHT: Record<string, number> = { spine_01: -0.05, spine_02: -0.04, spine_03: -0.03, neck_01: -0.02, head: 0.05 }
const STYLE: Record<string, number> = { thigh: 0.055, upperarm: 0.13 }, SOFT = /index|middle|ring|pinky|thumb/, FRONT = new THREE.Vector3(0, 0, 1), turnZ = new THREE.Quaternion(), sway = new THREE.Euler()
function walk(name: string, stride: number, pose: string, { clip = process.env.CLIP ?? 'walk', down = 6.2, hold = 2.6, back = 4.2 } = {}) {
  const straight = stanceOf(), posed = stanceOf(LIBRARY.poses.find((p) => p.id === pose)?.pose), root = bones[0], mixer = new THREE.AnimationMixer(root), act = mixer.clipAction(body.clips[clip]); act.play(); mixer.setTime(0)
  const soles = ['l', 'r'].flatMap((s) => [`foot_${s}`, `ball_${s}`]), low = (() => { stanceOf(); root.updateMatrixWorld(true); return soles.map((n) => at(n).getWorldPosition(new THREE.Vector3()).y) })()
  const settle = 1.6 /* standing straight, as it was sewn: the cloth comes to hang */, start = 1.0, stop = 0.7, T = settle + start + down + stop + hold + 0.8 + back, F = Math.round(T * FPS), list = new Float32Array(F * bones.length * 16), rootOf = new Float32Array(F * 3)
  const plan = (['l', 'r'] as const).map((q) => ({ hip: at(`thigh_${q}`), knee: at(`calf_${q}`), ankle: at(`foot_${q}`), ball: at(`ball_${q}`), o: new THREE.Vector3(), yaw: 0, was: undefined as undefined | { heel: THREE.Vector3; ball: THREE.Vector3; yaw: number }, step: -1, from: new THREE.Vector3(), fromYaw: 0 }))
  let heading = 0, x = 0, z = 0, clock = 0; const last = new Map<string, THREE.Vector3>(); let vx = 0, vz = 0
  for (let f = 0; f < F; f++) {
    const t = f / FPS, t1 = settle + start + down, going = t < settle ? 0 : t < t1 ? smooth((t - settle) / start) : t < t1 + stop + hold ? 1 - smooth((t - t1) / stop) : smooth((t - t1 - stop - hold) / 0.8), inPose = smooth((t - t1) / stop) * (1 - smooth((t - t1 - stop - hold) / 0.6))
    if (going > 0) clock += (1 / FPS) * Math.max(0.35, going); mixer.setTime(clock)
    const turnAt = t1 + stop + hold - 0.1; heading = Math.PI * smooth((t - turnAt) / 2.0)
    bones.forEach((b, i) => { if (!i) return; const s = straight[i], p = posed[i], q = s.q.clone().slerp(p.q, inPose), v = s.p.clone().lerp(p.p, inPose); if (SOFT.test(b.name)) b.quaternion.slerp(s.q, 0.5); if (UPRIGHT[b.name]) b.quaternion.slerp(s.q, 0.45).premultiply(turnZ.setFromAxisAngle(ACROSS_, UPRIGHT[b.name])); const lean = STYLE[b.name.replace(/_[lr]$/, '')]; if (lean) b.quaternion.premultiply(turnZ.setFromAxisAngle(FRONT, (b.name.endsWith('_l') ? -1 : 1) * lean)); if (b.name === 'pelvis') { sway.setFromQuaternion(b.quaternion, 'YXZ'); sway.x *= 0.3; sway.y *= 1.35; sway.z *= 1.7; b.quaternion.setFromEuler(sway) } b.quaternion.slerp(q, 1 - going * (legs.has(b) ? stride : 1)); if (b.name === 'pelvis') b.position.lerp(v, 1 - going) })
    root.position.set(0, 0, 0); root.rotation.y = heading; root.updateMatrixWorld(true)
    const now = soles.map((n) => at(n).getWorldPosition(new THREE.Vector3())), lift = Math.min(...now.map((p, i) => p.y - low[i]))
    // the foot that bears the weight: a soft choice of the lower ones, so weight passes from heel to toe and from foot to foot
    let sw = 0, dx = 0, dz = 0; now.forEach((p, i) => { const w = Math.exp(-(p.y - low[i] - lift) / 0.006), was = last.get(soles[i]); if (was) { dx -= w * (p.x - was.x); dz -= w * (p.z - was.z); sw += w } last.set(soles[i], p) })
    if (sw) { const k = 0.35; vx += (dx / sw - vx) * k; vz += (dz / sw - vz) * k; if (t < settle) vx = vz = 0; x += vx; z += vz }
    root.position.set(x, -lift, z); root.updateMatrixWorld(true); feet(plan, low, t < settle); bones.forEach((b, i) => b.matrixWorld.toArray(list, (f * bones.length + i) * 16)); root.position.toArray(rootOf, f * 3)
  }
  mixer.stopAllAction(); mixer.uncacheRoot(root); const k = new Pack(); k.add('bones', list, F, bones.length, 4, 4); k.add('root', rootOf, F, 3)
  k.write(`${out}/walk-${name}`, { fps: FPS, frames: F, settle, start, poseAt: t(settle + start + down + stop), turnAt: t(settle + start + down + stop + hold), stride, pose, clip, names: bones.map((b) => b.name) }); console.log('walk', name, 'frames', F, 'at the pose z =', rootOf[Math.round(t(settle + start + down + stop + 1)) * 3 + 2].toFixed(2), 'x', rootOf[Math.round(t(settle + start + down + stop + 1)) * 3].toFixed(2))
  function t(s: number) { return Math.round(s * FPS) }
}
/** The figure as a dressmaker's form: the chest one smooth surface, as it is under a foundation garment. Everything in the show uses this one. */
function dressForm() {
  const P = new Float32Array(body.mesh.geometry.attributes.position.array), n = P.length / 3, near: Set<number>[] = Array.from({ length: n }, () => new Set()), I = body.mesh.geometry.index!.array
  for (let t = 0; t < I.length; t += 3) for (let k = 0; k < 3; k++) { near[I[t + k]].add(I[t + ((k + 1) % 3)]); near[I[t + ((k + 1) % 3)]].add(I[t + k]) }
  const share = Float32Array.from({ length: n }, (_, i) => { const y = P[i * 3 + 1], z = P[i * 3 + 2]; return z < 0.03 || Math.abs(P[i * 3]) > 0.17 ? 0 : smooth((y - 1.3) / 0.06) * smooth((1.62 - y) / 0.06) * smooth((z - 0.03) / 0.03) })
  for (let k = 0; k < 24; k++) { const Q = P.slice(); for (let i = 0; i < n; i++) if (share[i]) for (let c = 0; c < 3; c++) { let s = 0; for (const j of near[i]) s += Q[j * 3 + c]; P[i * 3 + c] += share[i] * 0.6 * (s / near[i].size - Q[i * 3 + c]) } }
  return P
}
/** Feet that are on the floor stay where they are, whatever the rest of her does: when she stops, turns or takes up a pose. One that is left too far from where it belongs takes a step there. */
type Leg = { hip: THREE.Bone; knee: THREE.Bone; ankle: THREE.Bone; ball: THREE.Bone; o: THREE.Vector3; yaw: number; was?: { heel: THREE.Vector3; ball: THREE.Vector3; yaw: number }; step: number; from: THREE.Vector3; fromYaw: number }
function feet(legs: Leg[], low: number[], first: boolean) {
  const spot = (b: THREE.Object3D) => b.getWorldPosition(new THREE.Vector3()), UP = new THREE.Vector3(0, 1, 0), STEP = 0.42 * FPS
  legs.forEach((g, i) => {
    const heel = spot(g.ankle), ball = spot(g.ball), d = ball.clone().sub(heel), yaw = Math.atan2(d.x, d.z), h = [heel.y - low[i * 2], ball.y - low[i * 2 + 1]].map((v) => Math.max(0, v)), other = legs[1 - i]
    if (g.was && !first) {
      const wh = Math.exp(-h[0] / 0.008), wb = Math.exp(-h[1] / 0.008), down = Math.min(1, wh + wb), k = wh + wb + 1e-9; let turn = yaw - g.was.yaw; turn = Math.atan2(Math.sin(turn), Math.cos(turn))
      if (g.step >= 0) { g.step++; const u = smooth(g.step / STEP); g.o.copy(g.from).multiplyScalar(1 - u); g.yaw = g.fromYaw * (1 - u); if (g.step >= STEP) g.step = -1 }
      else {
        g.o.x -= down * (wh * (heel.x - g.was.heel.x) + wb * (ball.x - g.was.ball.x)) / k; g.o.z -= down * (wh * (heel.z - g.was.heel.z) + wb * (ball.z - g.was.ball.z)) / k; g.yaw -= down * turn
        const back = Math.exp(-(1 - down) / (0.09 * FPS)); g.o.multiplyScalar(back); g.yaw *= back
        if (down > 0.5 && other.step < 0 && (g.o.length() > 0.06 || Math.abs(g.yaw) > 0.3)) { g.step = 0; g.from.copy(g.o); g.fromYaw = g.yaw }
      }
    }
    g.was = { heel, ball, yaw }
    const a = spot(g.hip), b = spot(g.knee), T = heel.clone().add(g.o); if (g.step >= 0) T.y += 0.045 * Math.sin(Math.PI * Math.min(1, g.step / STEP)); if (T.distanceTo(heel) < 1e-5 && Math.abs(g.yaw) < 1e-4) return
    const l1 = a.distanceTo(b), l2 = b.distanceTo(heel), v = T.clone().sub(a), D = Math.min(v.length(), l1 + l2 - 0.0008), n = v.clone().normalize(), foot = g.ankle.getWorldQuaternion(new THREE.Quaternion()), along = (l1 * l1 + D * D - l2 * l2) / (2 * D), out = Math.sqrt(Math.max(0, l1 * l1 - along * along))
    const bend = b.clone().sub(a); bend.addScaledVector(n, -bend.dot(n)); if (bend.length() < 0.004) bend.set(d.x, 0, d.z); bend.normalize(); const knee = a.clone().addScaledVector(n, along).addScaledVector(bend, out), end = a.clone().addScaledVector(n, D)
    const swing = (o: THREE.Bone, from: THREE.Vector3, to: THREE.Vector3) => { const q = new THREE.Quaternion().setFromUnitVectors(from.normalize(), to.normalize()).multiply(o.getWorldQuaternion(new THREE.Quaternion())); o.quaternion.copy(o.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q)); o.updateMatrixWorld(true) }
    swing(g.hip, b.clone().sub(a), knee.clone().sub(a)); swing(g.knee, spot(g.ankle).sub(spot(g.knee)), end.clone().sub(knee))
    const q = new THREE.Quaternion().setFromAxisAngle(UP, g.yaw).multiply(foot); g.ankle.quaternion.copy(g.knee.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q)); g.ankle.updateMatrixWorld(true)
  })
}
const f = new Pack(); f.add('positions', fig.positions, -1, 3); f.add('triangles', new Uint32Array(fig.index), -1, 3); f.add('skinIndex', new Uint16Array(fig.skinIndex), -1, 4); f.add('skinWeight', new Float32Array(fig.skinWeight), -1, 4); f.add('standing', standing, -1, 4, 4)
f.add('bind', new Float32Array(body.mesh.skeleton.boneInverses.flatMap((m) => m.toArray())), -1, 4, 4); f.add('rest', dressForm(), -1, 3); f.write(`${out}/figure`, { names: bones.map((b) => b.name) })
for (const [i, o] of (outfits as { id: string; garments: { stride: number }[] }[]).entries()) walk(o.id, Math.min(1, ...o.garments.map((g) => g.stride)), ['hand', 'hands', 'apart'][i % 3], {})
writeFileSync(`${out}/show.json`, JSON.stringify({ title: store.title, source: file, outfits, poses: LIBRARY.poses.map((p) => p.id) }, null, 1)); console.log('poses', LIBRARY.poses.map((p) => p.id).join(' '))
