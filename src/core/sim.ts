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
