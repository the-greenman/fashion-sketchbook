import initJolt from 'jolt-physics/wasm-compat'
import type JoltNS from 'jolt-physics/wasm-compat'
import type { Figure } from '../core/figure.ts'
import type { GarmentMesh } from '../core/garment.ts'
import { blend, LEG_GAP, LEG_PADDING, type BoneMatrices, type ClothSim, type Fabric } from '../core/sim.ts'

type J = typeof JoltNS
let loading: Promise<J> | undefined, here: J | undefined

/** Who meets whom: the trunk and legs stop all cloth; the arms stop only cloth that has sleeves. */
const BODY = 0, CLOTH = 1, ARM = 2, SLEEVED = 3

/** ClothSim on Jolt's XPBD soft bodies. The figure is one kinematic convex hull per bone. */
export async function createJoltSim(fig: Figure, pageBones: BoneMatrices, substeps = 2): Promise<ClothSim> { here = await (loading ??= initJolt() as unknown as Promise<J>); return built(here, fig, pageBones, substeps) }
/** One more of them, at once. Nothing while the solver is still being fetched, which the first `createJoltSim` sees to. */
export const joltSimNow = (fig: Figure, pageBones: BoneMatrices, substeps = 2): ClothSim | undefined => here && built(here, fig, pageBones, substeps)
function built(Jolt: J, fig: Figure, pageBones: BoneMatrices, substeps: number): ClothSim {
  const settings = new Jolt.JoltSettings()
  const pairs = new Jolt.ObjectLayerPairFilterTable(4); pairs.EnableCollision(BODY, CLOTH); pairs.EnableCollision(BODY, SLEEVED); pairs.EnableCollision(ARM, SLEEVED)
  const bp = new Jolt.BroadPhaseLayerInterfaceTable(4, 2)
  for (const [layer, wide] of [[BODY, 0], [ARM, 0], [CLOTH, 1], [SLEEVED, 1]]) bp.MapObjectToBroadPhaseLayer(layer, new Jolt.BroadPhaseLayer(wide))
  settings.mObjectLayerPairFilter = pairs; settings.mBroadPhaseLayerInterface = bp
  settings.mObjectVsBroadPhaseLayerFilter = new Jolt.ObjectVsBroadPhaseLayerFilterTable(bp, 2, pairs, 4)
  settings.mMaxWorkerThreads = 0
  const jolt = new Jolt.JoltInterface(settings); Jolt.destroy(settings)
  const world = jolt.GetPhysicsSystem(), bodies = world.GetBodyInterface()
  const nb = fig.bones.length, vec = new Jolt.Vec3(), rvec = new Jolt.RVec3(), quat = new Jolt.Quat()
  const tmp = new Jolt.Mat44(), col = new Jolt.Vec4()
  const setMat = (m: JoltNS.Mat44, a: ArrayLike<number>, o: number) => {
    for (let c = 0; c < 4; c++) { col.Set(a[o + c * 4], a[o + c * 4 + 1], a[o + c * 4 + 2], c === 3 ? 1 : 0); m.SetColumn4(c, col) }
    return m
  }

  // --- colliders: each bone's hull is built from the skin it moves, in that bone's own frame
  const inv = invertAll(pageBones), colliders: { bone: number; id: JoltNS.BodyID }[] = []
  for (let b = 0; b < nb; b++) {
    if (/index|middle|pinky|ring|thumb|Root/.test(fig.bones[b].name)) continue
    const pts = new Jolt.ArrayVec3(); let n = 0
    for (let v = 0; v < fig.positions.length / 3; v++) for (let k = 0; k < 4; k++) if (fig.skinIndex[v * 4 + k] === b && fig.skinWeight[v * 4 + k] > 0.35) {
      const p = apply(inv, b * 16, fig.bones[b].part === 'leg' ? padded(fig, b, v) : fig.positions, fig.bones[b].part === 'leg' ? 0 : v * 3); vec.Set(p[0], p[1], p[2]); pts.push_back(vec); n++; break
    }
    if (n < 8) { Jolt.destroy(pts); continue }
    const hs = new Jolt.ConvexHullShapeSettings(); hs.mPoints = pts; hs.mMaxConvexRadius = 0.002
    const shape = hs.Create().Get()
    const q = quatOf(pageBones, b * 16); rvec.Set(pageBones[b * 16 + 12], pageBones[b * 16 + 13], pageBones[b * 16 + 14]); quat.Set(q[0], q[1], q[2], q[3])
    // shortcut: hands pass through sleeveless garments, because on the page they hang inside wide skirts; revisit with a pose that lifts the arms clear first
    const arm = fig.bones[b].part === 'arm' && !fig.bones[b].name.startsWith('clavicle'), cs = new Jolt.BodyCreationSettings(shape, rvec, quat, Jolt.EMotionType_Kinematic, arm ? ARM : BODY); cs.mFriction = 0.5
    const body = bodies.CreateBody(cs); bodies.AddBody(body.GetID(), Jolt.EActivation_Activate)
    colliders.push({ bone: b, id: body.GetID() }); Jolt.destroy(cs); Jolt.destroy(pts)
  }

  rvec.Set(0, -0.1, 0); quat.Set(0, 0, 0, 1); vec.Set(100, 0.1, 100)
  const ground = new Jolt.BodyCreationSettings(new Jolt.BoxShape(vec), rvec, quat, Jolt.EMotionType_Static, BODY); ground.mFriction = 0.2
  bodies.CreateAndAddBody(ground, Jolt.EActivation_DontActivate); Jolt.destroy(ground)

  const garments = new Map<number, { body: JoltNS.Body; mp: JoltNS.SoftBodyMotionProperties; out: Float32Array; base: number; stride: number; life: number }>()
  const pose = new Jolt.ArrayMat44(); pose.resize(nb)
  /** what sits on the skin needs no solver, only the pose */
  const fitted = new Map<number, { g: GarmentMesh; out: Float32Array }>(), skin = new Float32Array(nb * 16)
  let next = 1, air = 1
  const damp = (life: number) => 0.6 - 0.5 * life + 2 * (1 - air)

  return {
    addGarment(g, fabric, pieces) {
      if (g.fitted) { fitted.set(next, { g, out: g.positions.slice() }); return next++ }
      const s = new Jolt.SoftBodySharedSettings(), N = g.positions.length / 3
      const vert = new Jolt.SoftBodySharedSettingsVertex(), face = new Jolt.SoftBodySharedSettingsFace(0, 0, 0, 0)
      const at = pieces && g.pattern ? blend(g, pieces) : undefined, mass = at ? at.mass : lumped(g, fabric.weight), life = at ? at.life : fabric.life
      const f3 = new Jolt.Float3(0, 0, 0)
      for (let i = 0; i < N; i++) { f3.x = g.positions[i * 3]; f3.y = g.positions[i * 3 + 1]; f3.z = g.positions[i * 3 + 2]; vert.mPosition = f3; vert.mInvMass = 1 / mass[i]; s.mVertices.push_back(vert) }
      for (const list of [g.front, g.back]) for (let t = 0; t < list.length; t += 3) {
        for (let k = 0; k < 3; k++) face.set_mVertex(k, list[t + k])
        s.AddFace(face)
      }
      const set = (a: JoltNS.SoftBodySharedSettingsVertexAttributes, stretch: number, stiffness: number) => {
        a.mCompliance = 1e-6 + stretch ** 2 * 4e-3; a.mShearCompliance = a.mCompliance * 4 + 2e-5
        a.mBendCompliance = 10 ** (0.5 - 4 * stiffness)
        a.mLRAType = Jolt.SoftBodySharedSettings_ELRAType_None
      }
      // Distance bend, not dihedral: dihedral blew up within three seconds of walking on every garment tried.
      if (at) { // a cloth for each point: Jolt gives each thread the mean of its two ends
        const list = new Jolt.ArraySoftBodySharedSettingsVertexAttributes(); list.resize(N)
        for (let i = 0; i < N; i++) set(list.at(i), at.stretch[i], at.stiffness[i])
        s.CreateConstraints(list.data(), N, Jolt.SoftBodySharedSettings_EBendType_Distance); Jolt.destroy(list)
      } else { const a = new Jolt.SoftBodySharedSettingsVertexAttributes(); set(a, fabric.stretch, fabric.stiffness); s.CreateConstraints(a, 1, Jolt.SoftBodySharedSettings_EBendType_Distance) }
      if (g.pattern) for (let i = 0; i < s.mEdgeConstraints.size(); i++) { const e = s.mEdgeConstraints.at(i), l = g.pattern.rest(e.get_mVertex(0), e.get_mVertex(1)); if (l) e.mRestLength = l }

      // held vertices follow the skin; everything else is free cloth
      s.mInvBindMatrices.resize(nb)
      for (let b = 0; b < nb; b++) { const ib = s.mInvBindMatrices.at(b); ib.mJointIndex = b; ib.mInvBind = setMat(tmp, inv, b * 16) }
      const held = [...g.hold.keys()].filter((i) => g.hold[i] < 1)
      s.mSkinnedConstraints.resize(held.length)
      held.forEach((i, j) => {
        const sk = s.mSkinnedConstraints.at(j)
        sk.mVertex = i; sk.mMaxDistance = g.hold[i]; sk.mBackStopDistance = 1e9; sk.mBackStopRadius = 40
        for (let k = 0; k < 4; k++) { const w = sk.get_mWeights(k); w.mInvBindIndex = g.skinIndex[i * 4 + k]; w.mWeight = g.skinWeight[i * 4 + k] }
      })
      s.CalculateSkinnedConstraintNormals()
      s.Optimize()
      rvec.Set(0, 0, 0); quat.Set(0, 0, 0, 1)
      const cs = new Jolt.SoftBodyCreationSettings(s, rvec, quat, g.sleeves ? SLEEVED : CLOTH)
      cs.mNumIterations = g.pattern ? 7 : 6; cs.mLinearDamping = damp(life); cs.mFriction = 0.3; cs.mVertexRadius = 0.006
      cs.mUpdatePosition = false; cs.mAllowSleeping = false; cs.mMaxLinearVelocity = 12; cs.mFacesDoubleSided = true
      const body = bodies.CreateSoftBody(cs); bodies.AddBody(body.GetID(), Jolt.EActivation_Activate)
      const mp = Jolt.castObject(body.GetMotionProperties(), Jolt.SoftBodyMotionProperties), vs = mp.GetVertices()
      const base = Jolt.getPointer(vs.at(0).mPosition), stride = N > 1 ? Jolt.getPointer(vs.at(1).mPosition) - base : 0
      garments.set(next, { body, mp, out: g.positions.slice(), base, stride, life })
      Jolt.destroy(cs)
      return next++
    },
    setAir(share) { air = share; for (const g of garments.values()) g.mp.SetLinearDamping(damp(g.life)) },
    removeGarment(id) { fitted.delete(id); const g = garments.get(id); if (g) { bodies.RemoveBody(g.body.GetID()); bodies.DestroyBody(g.body.GetID()); garments.delete(id) } },
    step(dt, bones) {
      for (const c of colliders) {
        const o = c.bone * 16, q = quatOf(bones, o)
        rvec.Set(bones[o + 12], bones[o + 13], bones[o + 14]); quat.Set(q[0], q[1], q[2], q[3]); bodies.MoveKinematic(c.id, rvec, quat, dt)
      }
      for (let b = 0; b < nb; b++) setMat(pose.at(b), bones, b * 16)
      for (const g of garments.values()) g.mp.SkinVertices(g.body.GetCenterOfMassTransform(), pose.data(), nb, false, jolt.GetTempAllocator())
      jolt.Step(dt, substeps)
      if (fitted.size) for (let b = 0; b < nb; b++) times(bones, inv, b * 16, skin)
      for (const { g, out } of fitted.values()) for (let i = 0; i < out.length / 3; i++) for (let c = 0; c < 3; c++) { let s = 0
        for (let k = 0; k < 4; k++) { const w = g.skinWeight[i * 4 + k], o = g.skinIndex[i * 4 + k] * 16; if (w) s += w * (skin[o + c] * g.positions[i * 3] + skin[o + 4 + c] * g.positions[i * 3 + 1] + skin[o + 8 + c] * g.positions[i * 3 + 2] + skin[o + 12 + c]) }
        out[i * 3 + c] = s }
    },
    positions(id) {
      const f = fitted.get(id); if (f) return f.out
      const g = garments.get(id)!, F = Jolt.HEAPF32, N = g.out.length / 3
      for (let i = 0; i < N; i++) { const o = (g.base + i * g.stride) >> 2; g.out[i * 3] = F[o]; g.out[i * 3 + 1] = F[o + 1]; g.out[i * 3 + 2] = F[o + 2] }
      return g.out
    },
    dispose() { Jolt.destroy(jolt) },
  }
}

function lumped(g: GarmentMesh, density: number) {
  const m = new Float32Array(g.positions.length / 3).fill(1e-6), P = g.positions
  for (const l of [g.front, g.back]) for (let t = 0; t < l.length; t += 3) {
    const [a, b, c] = [l[t] * 3, l[t + 1] * 3, l[t + 2] * 3], u = [0, 1, 2].map((k) => P[b + k] - P[a + k]), v = [0, 1, 2].map((k) => P[c + k] - P[a + k])
    const A = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2
    for (let k = 0; k < 3; k++) m[l[t + k]] += (A * density) / 3
  }
  return m
}

/** A point of the skin, moved straight out from the line of its bone: a thicker leg, but no longer and no further to one side. */
const spot = new Float32Array(3)
function padded(fig: Figure, bone: number, v: number) {
  const { a, b } = fig.bones[bone], P = fig.positions, e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], q = [P[v * 3] - a[0], P[v * 3 + 1] - a[1], P[v * 3 + 2] - a[2]], t = (q[0] * e[0] + q[1] * e[1] + q[2] * e[2]) / (e[0] * e[0] + e[1] * e[1] + e[2] * e[2] || 1)
  for (let k = 0; k < 3; k++) { const c = a[k] + e[k] * t; spot[k] = c + (P[v * 3 + k] - c) * LEG_PADDING }
  // not past the middle of the body, unless the skin itself is there
  const x = P[v * 3], s = Math.sign(a[0] + b[0]) || 1; spot[0] = s * Math.max(s * spot[0], Math.min(LEG_GAP, s * x))
  return spot
}

/** Inverses of rigid transforms. */
function invertAll(m: Float32Array) {
  const r = new Float32Array(m.length)
  for (let o = 0; o < m.length; o += 16) {
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r[o + i * 4 + j] = m[o + j * 4 + i]
    for (let j = 0; j < 3; j++) r[o + 12 + j] = -(m[o + j * 4] * m[o + 12] + m[o + j * 4 + 1] * m[o + 13] + m[o + j * 4 + 2] * m[o + 14])
    r[o + 15] = 1
  }
  return r
}
/** out = a * b, for the one 4x4 at `o`. */
function times(a: Float32Array, b: Float32Array, o: number, out: Float32Array) { for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) out[o + c * 4 + r] = a[o + r] * b[o + c * 4] + a[o + 4 + r] * b[o + c * 4 + 1] + a[o + 8 + r] * b[o + c * 4 + 2] + a[o + 12 + r] * b[o + c * 4 + 3] }
const apply = (m: Float32Array, o: number, p: Float32Array, i: number) =>
  [0, 1, 2].map((k) => m[o + k] * p[i] + m[o + 4 + k] * p[i + 1] + m[o + 8 + k] * p[i + 2] + m[o + 12 + k])

function quatOf(m: Float32Array, o: number) {
  const [a, b, c, d, e, f, g, h, i] = [m[o], m[o + 4], m[o + 8], m[o + 1], m[o + 5], m[o + 9], m[o + 2], m[o + 6], m[o + 10]]
  const t = a + e + i
  const q = t > 0 ? [h - f, c - g, d - b, 1 + t] : a > e && a > i ? [1 + a - e - i, b + d, c + g, h - f] : e > i ? [b + d, 1 + e - a - i, f + h, c - g] : [c + g, f + h, 1 + i - a - e, d - b]
  const l = Math.hypot(...q)
  return q.map((x) => x / l)
}
