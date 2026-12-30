// Puts the recorded walk (show/loop.py) into public/body.glb as the clip "runway". Everything else in the file stays as it is, to the byte.
// usage: node scripts/add-walk.ts <loop.json>     Run it again after `npm run body`, which makes the file anew without it.
import { readFileSync, writeFileSync } from 'node:fs'
const FILE = 'public/body.glb', NAME = 'runway'
const w = JSON.parse(readFileSync(process.argv[2], 'utf8')) as { seconds: number; frames: number; hips: number[][]; travel: number[][]; bones: Record<string, number[][]> }
const glb = readFileSync(FILE), jl = glb.readUInt32LE(12), g = JSON.parse(glb.subarray(20, 20 + jl).toString()); let bin = Buffer.from(glb.subarray(28 + jl, 28 + jl + g.buffers[0].byteLength))
const old = g.animations.findIndex((a: { name: string }) => a.name === NAME); if (old >= 0) throw new Error(`${FILE} already has "${NAME}": take the file from before it (git checkout ${FILE}), or it would carry both`)
const node = (n: string) => { const i = g.nodes.findIndex((x: { name?: string }) => x.name === n); if (i < 0) throw new Error(`no bone ${n}`); return i }
const put = (v: number[], type: string, more = {}) => { // one accessor, four-byte aligned
  while (bin.length % 4) bin = Buffer.concat([bin, Buffer.alloc(1)]); const b = Buffer.from(new Float32Array(v).buffer), n = { SCALAR: 1, VEC3: 3, VEC4: 4 }[type]!
  g.bufferViews.push({ buffer: 0, byteOffset: bin.length, byteLength: b.length }); bin = Buffer.concat([bin, b]); g.accessors.push({ bufferView: g.bufferViews.length - 1, componentType: 5126, count: v.length / n, type, ...more }); return g.accessors.length - 1 }
const all = put(Array.from({ length: w.frames }, (_, i) => (i / (w.frames - 1)) * w.seconds), 'SCALAR', { min: [0], max: [Math.fround(w.seconds)] }), once = put([0], 'SCALAR', { min: [0], max: [0] })
const samplers: object[] = [], channels: object[] = [], track = (bone: string, path: string, v: number[][], type: string) => { samplers.push({ input: v.length > 1 ? all : once, output: put(v.flat(), type), interpolation: 'LINEAR' }); channels.push({ sampler: samplers.length - 1, target: { node: node(bone), path } }) }
track('Root', 'translation', w.travel.map(([x, z]) => [x, 0, z]), 'VEC3'); track('Root', 'rotation', w.travel.map(([, , y]) => [0, Math.sin(y / 2), 0, Math.cos(y / 2)]), 'VEC4')
track('pelvis', 'translation', w.hips, 'VEC3'); for (const [n, q] of Object.entries(w.bones)) track(n, 'rotation', q, 'VEC4')
g.animations.push({ name: NAME, samplers, channels }); while (bin.length % 4) bin = Buffer.concat([bin, Buffer.alloc(1)]); g.buffers[0].byteLength = bin.length
let json = Buffer.from(JSON.stringify(g)); json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 32)])
const head = Buffer.alloc(20), mid = Buffer.alloc(8); head.write('glTF', 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + json.length + bin.length, 8); head.writeUInt32LE(json.length, 12); head.write('JSON', 16); mid.writeUInt32LE(bin.length, 0); mid.write('BIN\0', 4, 'latin1')
writeFileSync(FILE, Buffer.concat([head, json, mid, bin])); console.log(`${FILE}: ${glb.length} -> ${28 + json.length + bin.length} bytes, ${NAME} ${w.seconds.toFixed(2)} s`)
