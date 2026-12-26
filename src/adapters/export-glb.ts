import type * as THREE from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'

/** The figure and its outfit as they stand now, for any 3D program. */
export async function toGlb(objects: THREE.Object3D[]): Promise<Blob> {
  const out = await new GLTFExporter().parseAsync(objects, { binary: true, maxTextureSize: 1024 })
  return new Blob([out as ArrayBuffer], { type: 'model/gltf-binary' })
}
