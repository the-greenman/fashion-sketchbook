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

export interface ClothSim {
  addGarment(mesh: GarmentMesh, fabric: Fabric): number
  removeGarment(id: number): void
  /** 0 = still air, which also calms the cloth; 1 = none of that calming. How much of the walk the cloth feels is decided by the poses it is given. */
  setAir(share: number): void
  /** Advance to the given body pose. */
  step(dt: number, bones: BoneMatrices): void
  /** Live vertex positions, valid until the next step. */
  positions(id: number): Float32Array
  dispose(): void
}
