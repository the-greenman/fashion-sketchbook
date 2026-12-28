import type { GarmentMesh } from './garment.ts'

/** Cloth behaviour only. What it looks like is the material's business, not the solver's. */
export interface Fabric {
  /** kg per square metre: chiffon 0.04, cotton 0.15, denim 0.4 */
  weight: number
  /** 0 = does not give, 1 = jersey */
  stretch: number
  /** 0 = falls like silk, 1 = stands like felt */
  stiffness: number
  /** 0 = heavy air, moves slowly; 1 = lively */
  life: number
}

/** The solver's legs are this much thicker than the figure's, each about the line of its own bone. Legs swing about 8 cm a frame, more than a calf's radius: padding them and stepping twice a frame stops cloth tunnelling. Cloth that goes round a leg is cut to clear it. */
export const LEG_PADDING = 1.3
/** The padding stops this far short of the middle of the body. Thighs padded past it would overlap, and the cloth between two trouser legs would be inside both. */
export const LEG_GAP = 0.01

/** Column-major 4x4 world matrices, one per bone, in Figure bone order. */
export type BoneMatrices = Float32Array

/** What each point of a garment is made of, when its pieces are of different cloths: `pieces` has one cloth for each panel of the pattern. Weight is exact: each triangle weighs what its own cloth weighs. Stretch and stiffness are the mean, by area, of the cloths that meet at the point, so a seam between two cloths is half of each. `life` is one number for the whole garment: its mean by area. */
export function blend(g: GarmentMesh, pieces: Fabric[]) {
  const N = g.positions.length / 3, P = g.positions, panel = g.pattern!.panel, mass = new Float32Array(N).fill(1e-6), area = new Float64Array(N), stretch = new Float32Array(N), stiffness = new Float32Array(N)
  let t3 = 0, total = 0, life = 0
  for (const l of [g.front, g.back]) for (let t = 0; t < l.length; t += 3, t3++) {
    const f = pieces[panel[t3]]; if (!f) throw new Error(`No cloth for piece ${panel[t3]}`)
    const [a, b, c] = [l[t] * 3, l[t + 1] * 3, l[t + 2] * 3], u = [0, 1, 2].map((k) => P[b + k] - P[a + k]), v = [0, 1, 2].map((k) => P[c + k] - P[a + k])
    const A = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2
    total += A; life += A * f.life
    for (let k = 0; k < 3; k++) { const i = l[t + k]; mass[i] += (A * f.weight) / 3; area[i] += A; stretch[i] += A * f.stretch; stiffness[i] += A * f.stiffness }
  }
  for (let i = 0; i < N; i++) { const A = area[i] || 1; stretch[i] /= A; stiffness[i] /= A }
  return { mass, stretch, stiffness, life: life / (total || 1) }
}

export interface ClothSim {
  /** `pieces`: a cloth for each panel of the garment's pattern, where they are not all the garment's own. Without it the whole garment is of `fabric`. */
  addGarment(mesh: GarmentMesh, fabric: Fabric, pieces?: Fabric[]): number
  removeGarment(id: number): void
  /** 0 = still air, which also calms the cloth; 1 = none of that calming. How much of the walk the cloth feels is decided by the poses it is given. */
  setAir(share: number): void
  /** Advance to the given body pose. */
  step(dt: number, bones: BoneMatrices): void
  /** Live vertex positions, valid until the next step. */
  positions(id: number): Float32Array
  dispose(): void
}
