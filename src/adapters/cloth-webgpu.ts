import type { GarmentMesh } from '../core/garment.ts'
import { closed, holdsOf, Round, strained, threadsOf } from '../core/fine.ts'
import type { Fabric } from '../core/sim.ts'
import type { Body } from './figure-gltf.ts'
import { FPS, type Poses } from './rehearsal.ts'

/**
 * Cloth solved beforehand on the graphics card (WebGPU), for one round of a walk. The method is that of `show/simulate.py`: extended position based
 * dynamics in small steps, where every thread wants the length it had on the flat pattern. It has all the time it needs, so it may be far finer than what
 * is solved while somebody watches. Whoever has no WebGPU never comes here.
 */
export interface Worn { mesh: GarmentMesh; /** one for each panel */ fabrics: Fabric[]; /** hangs from its own top edge */ hangs: boolean }
export const canRehearse = () => typeof navigator !== 'undefined' && !!navigator.gpu

/** Threads may be this many times as long as they were cut, all but one in a hundred. A snug shoulder reaches 1.4, in the film as well; more is cloth that tore or caught. */
const STRAIN = 1.6
/** Seconds it may take. A slower device keeps the plain cloth, and its battery. */
const PATIENCE = 120
const K = 8, PAIRS = 12, HEADS = 16384
const COMMON = /* wgsl */ `
struct U { n: u32, nb: u32, sub: u32, arms: u32, dt: f32, dt2: f32, calm: f32, gap: f32, room: f32, cellB: f32, cellU: f32, bones: u32 }
struct Skin { p: vec4f, d: vec4f, n: vec4f }
struct Rest { p: vec4f, n: vec4f, w: vec4f, i: vec4u }
@group(0) @binding(0) var<uniform> u: U;
fn cell(p: vec3f, s: f32) -> vec3i { return vec3i(floor(p / s)); }
fn slot(c: vec3i) -> u32 { return ((bitcast<u32>(c.x) * 73856093u) ^ (bitcast<u32>(c.y) * 19349663u) ^ (bitcast<u32>(c.z) * 83492791u)) % ${HEADS}u; }
`
const main = (body: string, size = 64) => `@compute @workgroup_size(${size}) fn main(@builtin(global_invocation_id) id: vec3u) { let i = id.x; ${body} }`
/** a kernel: what it holds (r or w, type, name), and what it does for each `i` */
const KERNELS: Record<string, { has: [string, string, string][]; does: string; coloured?: boolean }> = {
  body: { has: [['w', 'array<Skin>', 'B'], ['r', 'array<Rest>', 'R'], ['r', 'array<mat4x4f>', 'M']], does: `if (i >= u.nb) { return; } var p = vec3f(0); var n = vec3f(0); let r = R[i]; let o = u.sub * u.bones * 2u;
    for (var k = 0u; k < 4u; k++) { if (r.w[k] > 0) { let m = M[o + r.i[k]]; p += r.w[k] * (m * vec4f(r.p.xyz, 1)).xyz; n += r.w[k] * (m * vec4f(r.n.xyz, 0)).xyz; } }
    B[i].d = vec4f(select(p - B[i].p.xyz, vec3f(0), B[i].p.w == 0), 0); B[i].p = vec4f(p, 1); B[i].n = vec4f(normalize(n), 0);` },
  begin: { has: [['w', 'array<vec4f>', 'X'], ['w', 'array<vec4f>', 'O'], ['w', 'array<vec4f>', 'V'], ['r', 'array<vec4f>', 'N']], does: `if (i >= u.n) { return; } O[i] = vec4f(X[i].xyz, O[i].w); var v = V[i].xyz + vec3f(0, -9.81, 0) * u.dt; let nn = N[i].xyz; let k = 0.35 / O[i].w; let al = dot(v, nn);
    v -= nn * al * (1 - exp(-k * (0.4 + abs(al)) * u.dt)); v *= exp(-u.calm * u.dt); let s = length(v); if (s > 12) { v *= 12 / s; } V[i] = vec4f(v, 0); X[i] = vec4f(X[i].xyz + v * u.dt, X[i].w);` },
  threads: { coloured: true, has: [['w', 'array<vec4f>', 'X'], ['r', 'array<vec4f>', 'E']], does: `if (i >= c.count) { return; } let e = E[c.off + i]; let a = bitcast<u32>(e.x); let b = bitcast<u32>(e.y); let d = X[a].xyz - X[b].xyz; let l = length(d); if (l < 1e-7) { return; } let q = l - e.z; var soft = e.w; if (q < 0) { soft *= 6; }
    let s = -q / (X[a].w + X[b].w + soft / u.dt2) / l; X[a] = vec4f(X[a].xyz + d * (s * X[a].w), X[a].w); X[b] = vec4f(X[b].xyz - d * (s * X[b].w), X[b].w);` },
  folds: { coloured: true, has: [['w', 'array<vec4f>', 'X'], ['r', 'array<vec4u>', 'H'], ['r', 'array<vec4f>', 'Q'], ['r', 'array<f32>', 'S']], does: `if (i >= c.count) { return; } let h = H[c.off + i]; let g = Q[c.off + i]; var L = vec3f(0); var s = 0.0; for (var j = 0u; j < 4u; j++) { L += X[h[j]].xyz * g[j]; s += X[h[j]].w * g[j] * g[j]; }
    L /= s + S[c.off + i] / u.dt2; for (var j = 0u; j < 4u; j++) { let x = X[h[j]]; X[h[j]] = vec4f(x.xyz - L * (x.w * g[j]), x.w); }` },
  wipe: { has: [['w', 'array<atomic<u32>>', 'G']], does: `if (i < ${HEADS}u) { atomicStore(&G[i], 0u); }` },
  sortCloth: { has: [['w', 'array<atomic<u32>>', 'G'], ['w', 'array<u32>', 'L'], ['r', 'array<vec4f>', 'X']], does: `if (i >= u.n) { return; } L[i] = atomicExchange(&G[slot(cell(X[i].xyz, u.room))], i + 1u);` },
  sortUnder: { has: [['w', 'array<atomic<u32>>', 'G'], ['w', 'array<u32>', 'L'], ['r', 'array<vec4f>', 'X']], does: `if (i >= u.n) { return; } L[i] = atomicExchange(&G[slot(cell(X[i].xyz, u.cellU))], i + 1u);` },
  sortBody: { has: [['w', 'array<atomic<u32>>', 'G'], ['w', 'array<u32>', 'L'], ['r', 'array<Skin>', 'B']], does: `if (i >= u.nb) { return; } L[i] = atomicExchange(&G[slot(cell(B[i].p.xyz, u.cellB))], i + 1u);` },
  // cloth does not pass through itself: points that were not beside each other when it was sewn keep a thread's room
  apart: { has: [['r', 'array<vec4f>', 'X'], ['r', 'array<vec4f>', 'O'], ['r', 'array<vec4f>', 'Z'], ['r', 'array<u32>', 'G'], ['r', 'array<u32>', 'L'], ['w', 'array<vec4f>', 'D']], does: `if (i >= u.n) { return; } let p = X[i].xyz; let at = cell(p, u.room); var add = vec3f(0); var n = 0.0;
    for (var a = -1; a <= 1; a++) { for (var b = -1; b <= 1; b++) { for (var e = -1; e <= 1; e++) { let q = at + vec3i(a, b, e); var j = G[slot(q)]; var most = 0u;
      while (j != 0u && most < 64u) { let k = j - 1u; j = L[k]; most++; if (k == i || Z[k].w != Z[i].w || any(cell(X[k].xyz, u.room) != q)) { continue; } let d = p - X[k].xyz; let l = length(d); if (l >= u.room || l < 1e-7 || distance(Z[i].xyz, Z[k].xyz) < u.room * 2.2) { continue; }
        add += d * ((u.room - l) / l * X[i].w / (X[i].w + X[k].w)) - ((p - O[i].xyz) - (X[k].xyz - O[k].xyz)) * 0.1; n += 1; } } } } D[i] = vec4f(add, n);` },
  give: { has: [['w', 'array<vec4f>', 'X'], ['r', 'array<vec4f>', 'D']], does: `if (i < u.n && D[i].w > 0) { X[i] = vec4f(X[i].xyz + D[i].xyz * (1.2 / max(1.2, D[i].w)), X[i].w); }` },
  // the nearest points of her skin
  near: { has: [['r', 'array<vec4f>', 'X'], ['r', 'array<vec4f>', 'Z'], ['r', 'array<Skin>', 'B'], ['r', 'array<Rest>', 'R'], ['r', 'array<u32>', 'G'], ['r', 'array<u32>', 'L'], ['w', 'array<array<u32, 8>>', 'C']], does: `if (i >= u.n) { return; } let p = X[i].xyz; let at = cell(p, u.cellB); let bare = u.arms == 0u && fract(Z[i].w) < 0.25; var best: array<f32, ${K}>; var who: array<u32, ${K}>; for (var k = 0; k < ${K}; k++) { best[k] = 1.5 * u.cellB; best[k] *= best[k]; }
    for (var a = -1; a <= 1; a++) { for (var b = -1; b <= 1; b++) { for (var e = -1; e <= 1; e++) { let q = at + vec3i(a, b, e); var j = G[slot(q)]; var most = 0u;
      while (j != 0u && most < 256u) { let m = j - 1u; j = L[m]; most++; if (any(cell(B[m].p.xyz, u.cellB) != q) || (bare && R[m].n.w > 0)) { continue; } let d = p - B[m].p.xyz; var l = dot(d, d); if (l >= best[${K - 1}]) { continue; } var w = m + 1u;
        for (var k = 0; k < ${K}; k++) { if (l < best[k]) { let tl = best[k]; let tw = who[k]; best[k] = l; who[k] = w; l = tl; w = tw; } } } } } } C[i] = who;` },
  // the nearest point of a garment worn under this one
  below: { has: [['r', 'array<vec4f>', 'X'], ['r', 'array<vec4f>', 'Z'], ['r', 'array<u32>', 'G'], ['r', 'array<u32>', 'L'], ['w', 'array<u32>', 'W']], does: `if (i >= u.n) { return; } W[i] = 0u; let mine = floor(Z[i].w); if (mine < 1) { return; } let p = X[i].xyz; let at = cell(p, u.cellU); var best = u.cellU * u.cellU;
    for (var a = -1; a <= 1; a++) { for (var b = -1; b <= 1; b++) { for (var e = -1; e <= 1; e++) { let q = at + vec3i(a, b, e); var j = G[slot(q)]; var most = 0u; while (j != 0u && most < 256u) { let m = j - 1u; j = L[m]; most++; if (floor(Z[m].w) >= mine) { continue; } let d = p - X[m].xyz; let l = dot(d, d); if (l < best) { best = l; W[i] = m + 1u; } } } } }` },
  over: { has: [['w', 'array<vec4f>', 'X'], ['r', 'array<vec4f>', 'O'], ['r', 'array<vec4f>', 'N'], ['r', 'array<u32>', 'W']], does: `if (i >= u.n || W[i] == 0u) { return; } let j = W[i] - 1u; let d = X[i].xyz - X[j].xyz; let n = N[j].xyz; let far = dot(d, n); if (far >= 0.0045 || length(d - n * far) > u.cellU * 0.7) { return; }
    let s = min(0.0045 - far, 0.006); let t = (X[i].xyz - O[i].xyz) - (X[j].xyz - O[j].xyz); let f = t - n * dot(t, n); let l = length(f); var x = X[i].xyz + n * s; if (l > 1e-9) { x -= f * min(0.5, 0.3 * s / l); } X[i] = vec4f(x, X[i].w);` },
  held: { has: [['w', 'array<vec4f>', 'X'], ['r', 'array<Rest>', 'T'], ['r', 'array<mat4x4f>', 'M']], does: `if (i >= u.n) { return; } let r = T[i]; let h = r.n.x; if (h > 1) { return; } let o = (u.sub * 2u + 1u) * u.bones; var p = vec3f(0); for (var k = 0u; k < 4u; k++) { if (r.w[k] > 0) { p += r.w[k] * (M[o + r.i[k]] * vec4f(r.p.xyz, 1)).xyz; } }
    let d = X[i].xyz - p; let l = length(d); if (l > h) { X[i] = vec4f(X[i].xyz - d * ((l - h) / l * 0.5), X[i].w); }` },
  // her skin is a smooth surface through those nearest points
  skin: { has: [['w', 'array<vec4f>', 'X'], ['r', 'array<vec4f>', 'O'], ['r', 'array<vec4f>', 'Z'], ['r', 'array<Skin>', 'B'], ['r', 'array<array<u32, 8>>', 'C']], does: `if (i >= u.n) { return; } var x = X[i].xyz; var least = 9.0; var first = 0u; for (var k = 0; k < ${K}; k++) { let j = C[i][k]; if (j == 0u) { break; } let d = x - B[j - 1u].p.xyz; let l = dot(d, d); if (l < least) { least = l; first = j - 1u; } }
    if (least < 0.0036) { var far = 0.0; var n = vec3f(0); var v = vec3f(0); var all = 0.0; for (var k = 0; k < ${K}; k++) { let j = C[i][k]; if (j == 0u) { break; } let b = B[j - 1u]; if (dot(b.n, B[first].n) < 0.2) { continue; } let d = x - b.p.xyz; let w = exp((least - dot(d, d)) / 0.00025); all += w; far += w * dot(d, b.n.xyz); n += w * b.n.xyz; v += w * b.d.xyz; }
      far /= all; n = normalize(n); v /= all; let gap = u.gap + 0.0035 * floor(Z[i].w); if (far < gap) { let push = min(gap - far, 0.02); x += n * push; var t = (x - O[i].xyz) - v; t -= n * dot(t, n); let s = length(t); if (s > 1e-9) { x -= t * min(1, 0.45 * push / s); } } }
    x.y = max(x.y, 0.004); X[i] = vec4f(x, X[i].w);` },
  end: { has: [['r', 'array<vec4f>', 'X'], ['r', 'array<vec4f>', 'O'], ['w', 'array<vec4f>', 'V']], does: `if (i < u.n) { V[i] = vec4f((X[i].xyz - O[i].xyz) / u.dt, 0); }` },
  faces: { has: [['r', 'array<vec4f>', 'X'], ['w', 'array<vec4f>', 'N'], ['r', 'array<array<vec2u, 12>>', 'A']], does: `if (i >= u.n) { return; } var n = vec3f(0); for (var k = 0; k < ${PAIRS}; k++) { let p = A[i][k]; if (p.x == p.y) { break; } n += cross(X[p.x].xyz - X[i].xyz, X[p.y].xyz - X[i].xyz); } let l = length(n); N[i] = vec4f(select(vec3f(0, 0, 1), n / l, l > 1e-12), 0);` },
}

/** Solve it. Nothing if `stop` said so on the way. Throws what the card says when it cannot. `room` is given back between poses, so that the page goes on moving. */
export async function rehearse(worn: Worn[], body: Body, standing: Float32Array, poses: Poses, { substeps = 32, stop, told }: { substeps?: number; stop?: () => boolean; told?: (share: number) => void } = {}): Promise<Round[] | undefined> {
  const card = await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' }); if (!card || card.info?.isFallbackAdapter) throw new Error('no graphics card')
  const dev = await card.requestDevice(); let lost = ''; void dev.lost.then((i) => (lost = i.message || 'lost')); dev.addEventListener('uncapturederror', (e) => (lost ||= (e as GPUUncapturedErrorEvent).error.message))
  try {
    const nb = body.bones.length, cuts = worn.map((w) => threadsOf(w.mesh, w.fabrics)), sizes = worn.map((w) => w.mesh.positions.length / 3), offs = sizes.reduce((a, n) => [...a, a.at(-1)! + n], [0]), n = offs.at(-1)!
    // --- everything in arrays the card can hold
    const X = new Float32Array(n * 4), O = new Float32Array(n * 4), Z = new Float32Array(n * 4), T = new ArrayBuffer(n * 64), Tf = new Float32Array(T), Tu = new Uint32Array(T), A = new Uint32Array(n * PAIRS * 2), many = new Uint8Array(n); let threadLength = 0, threads = 0
    const colours: { e: { off: number; count: number }[]; h: { off: number; count: number }[] } = { e: [], h: [] }, E: number[] = [], Eu: number[] = [], H: number[] = [], Q: number[] = [], S: number[] = []
    worn.forEach(({ mesh: g, hangs }, m) => { const c = cuts[m], o = offs[m], hold = holdsOf(g, hangs, c.rim)
      for (let i = 0; i < sizes[m]; i++) { const at = (o + i) * 4, P = g.positions.subarray(i * 3, i * 3 + 3); X.set(P, at); X[at + 3] = 1 / c.mass[i]; O.set(P, at); O[at + 3] = c.mass[i] / c.span[i]; Z.set(P, at); Z[at + 3] = m + (g.sleeves ? 0.5 : 0); const r = (o + i) * 16; Tf.set(P, r); Tf[r + 4] = hold[i]; Tf.set(g.skinWeight.subarray(i * 4, i * 4 + 4), r + 8); Tu.set(g.skinIndex.subarray(i * 4, i * 4 + 4), r + 12) }
      for (const l of [g.front, g.back]) for (let t = 0; t < l.length; t += 3) for (let k = 0; k < 3; k++) { const i = o + l[t + k]; if (many[i] < PAIRS) A.set([o + l[t + ((k + 1) % 3)], o + l[t + ((k + 2) % 3)]], (i * PAIRS + many[i]++) * 2) }
      for (const l of c.rest) { threadLength += l; threads++ } })
    // the garments share no points, so a colour of each goes in one
    for (const [key, list] of [['e', cuts.map((c) => c.colours)], ['h', cuts.map((c) => c.foldColours)]] as const) for (let k = 0; k < Math.max(...list.map((l) => l.length - 1)); k++) { const off = key === 'e' ? E.length / 2 : S.length
      cuts.forEach((c, m) => { const l = list[m]; if (k >= l.length - 1) return; for (let i = l[k]; i < l[k + 1]; i++) if (key === 'e') { Eu.push(offs[m] + c.ends[i * 2], offs[m] + c.ends[i * 2 + 1]); E.push(c.rest[i], c.gives[i]) } else { for (let j = 0; j < 4; j++) { H.push(offs[m] + c.folds[i * 4 + j]); Q.push(c.bend[i * 4 + j]) } S.push(c.eases[i]) } })
      colours[key].push({ off, count: (key === 'e' ? E.length / 2 : S.length) - off }) }
    const Ea = new ArrayBuffer(E.length * 8), Ef = new Float32Array(Ea), Ei = new Uint32Array(Ea); for (let i = 0; i < E.length / 2; i++) { Ei[i * 4] = Eu[i * 2]; Ei[i * 4 + 1] = Eu[i * 2 + 1]; Ef[i * 4 + 2] = E[i * 2]; Ef[i * 4 + 3] = E[i * 2 + 1] }
    const geo = body.mesh.geometry.attributes, points = geo.position.count, R = new ArrayBuffer(points * 64), Rf = new Float32Array(R), Ru = new Uint32Array(R), arm = body.bones.map((b) => /upperarm|lowerarm|hand|thumb|index|middle|ring|pinky/.test(b.name))
    for (let i = 0; i < points; i++) { const r = i * 16; let most = 0, who = 0; for (let k = 0; k < 4; k++) { const w = geo.skinWeight.getComponent(i, k), b = geo.skinIndex.getComponent(i, k); Rf[r + 8 + k] = w; Ru[r + 12 + k] = b; if (w > most) { most = w; who = b } } Rf.set([geo.position.getX(i), geo.position.getY(i), geo.position.getZ(i), 1, geo.normal.getX(i), geo.normal.getY(i), geo.normal.getZ(i), arm[who] ? 1 : 0], r) }
    const spacing = threadLength / threads, room = Math.min(spacing * 0.6, 0.009), dt = 1 / FPS / substeps, life = cuts.reduce((a, c, i) => a + c.life * sizes[i], 0) / n

    // --- on the card
    const { STORAGE, COPY_DST, COPY_SRC, UNIFORM, MAP_READ } = GPUBufferUsage, buf = (data: ArrayBufferView | ArrayBuffer | number, usage = STORAGE | COPY_DST) => { const size = typeof data === 'number' ? data : data.byteLength, b = dev.createBuffer({ size: Math.max(16, Math.ceil(size / 4) * 4), usage }); if (typeof data !== 'number') dev.queue.writeBuffer(b, 0, data as ArrayBuffer); return b }
    const B: Record<string, GPUBuffer> = { X: buf(X, STORAGE | COPY_DST | COPY_SRC), O: buf(O), V: buf(n * 16), N: buf(n * 16), D: buf(n * 16), Z: buf(Z), T: buf(T), A: buf(A), E: buf(Ea), H: buf(Uint32Array.from(H)), Q: buf(Float32Array.from(Q)), S: buf(Float32Array.from(S)), R: buf(R), B: buf(points * 48), M: buf(substeps * nb * 2 * 64), C: buf(n * K * 4), W: buf(n * 4), Gc: buf(HEADS * 4), Lc: buf(n * 4), Gu: buf(HEADS * 4), Lu: buf(n * 4), Gb: buf(HEADS * 4), Lb: buf(points * 4) }
    const uni = buf(substeps * 256, UNIFORM | COPY_DST), list = [...colours.e, ...colours.h], tint = buf(Math.max(1, list.length) * 256, UNIFORM | COPY_DST), tints = new Uint32Array(list.length * 64); list.forEach((c, i) => tints.set([c.off, c.count], i * 64)); dev.queue.writeBuffer(tint, 0, tints)
    const entry = (binding: number, type: GPUBufferBindingType, hasDynamicOffset = false): GPUBindGroupLayoutEntry => ({ binding, visibility: GPUShaderStage.COMPUTE, buffer: { type, hasDynamicOffset } }), tintLayout = dev.createBindGroupLayout({ entries: [entry(0, 'uniform', true)] }), tintGroup = dev.createBindGroup({ layout: tintLayout, entries: [{ binding: 0, resource: { buffer: tint, size: 16 } }] })
    const kernel = async (name: string, as: Record<string, string> = {}) => { const { has, does, coloured } = KERNELS[name], layout = dev.createBindGroupLayout({ entries: [entry(0, 'uniform', true), ...has.map(([m], i) => entry(i + 1, m === 'w' ? 'storage' : 'read-only-storage'))] })
      const code = COMMON + has.map(([m, type, v], i) => `@group(0) @binding(${i + 1}) var<storage, ${m === 'w' ? 'read_write' : 'read'}> ${v}: ${type};`).join('\n') + (coloured ? '\nstruct Tint { off: u32, count: u32 }\n@group(1) @binding(0) var<uniform> c: Tint;' : '') + '\n' + main(does)
      const pipe = await dev.createComputePipelineAsync({ layout: dev.createPipelineLayout({ bindGroupLayouts: coloured ? [layout, tintLayout] : [layout] }), compute: { module: dev.createShaderModule({ code, label: name }), entryPoint: 'main' } })
      return { pipe, group: dev.createBindGroup({ layout, entries: [{ binding: 0, resource: { buffer: uni, size: 48 } }, ...has.map(([, , v], i) => ({ binding: i + 1, resource: { buffer: B[as[v] ?? v] } }))] }) } }
    const cloth = { G: 'Gc', L: 'Lc' }, under = { G: 'Gu', L: 'Lu' }, skin = { G: 'Gb', L: 'Lb' }, names = { body: ['body'], begin: ['begin'], threads: ['threads'], folds: ['folds'], wipeC: ['wipe', cloth], wipeU: ['wipe', under], wipeB: ['wipe', skin], sortC: ['sortCloth', cloth], sortU: ['sortUnder', under], sortB: ['sortBody', skin], apart: ['apart', cloth], give: ['give'], near: ['near', skin], below: ['below', under], over: ['over'], held: ['held'], skin: ['skin'], end: ['end'], faces: ['faces'] } as Record<string, [string, Record<string, string>?]>
    const k = Object.fromEntries(await Promise.all(Object.entries(names).map(async ([id, [name, as]]) => [id, await kernel(name, as)] as const)))

    // --- pose after pose
    const inverse = (m: Float32Array, o: number) => { const r = new Float32Array(16); for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) r[a * 4 + b] = m[o + b * 4 + a]; for (let a = 0; a < 3; a++) r[12 + a] = -(m[o + a * 4] * m[o + 12] + m[o + a * 4 + 1] * m[o + 13] + m[o + a * 4 + 2] * m[o + 14]); r[15] = 1; return r }
    const inv = [body.mesh.skeleton.boneInverses.map((m) => Float32Array.from(m.elements)), Array.from({ length: nb }, (_, b) => inverse(standing, b * 16))], M = new Float32Array(substeps * nb * 32), un = new ArrayBuffer(substeps * 256), uf = new Float32Array(un), uu = new Uint32Array(un), back = buf(n * 16, MAP_READ | COPY_DST), layers = worn.length > 1, wide = (c: number) => Math.ceil(c / 64)
    const kept: Int16Array[][] = worn.map(() => []), before: Int16Array[][] = worn.map(() => []), CLOSE = 10; const all = poses.from + poses.round, since = performance.now(); let prev = poses.bones[0]
    for (let f = 0; f < all; f++) {
      const to = poses.bones[f], early = f < 28, calm = 0.35 + 0.9 * (1 - life) + (early ? 90 : f < 82 ? 6 : 0)
      for (let s = 0; s < substeps; s++) { const t = (s + 1) / substeps; for (let b = 0; b < nb; b++) for (let set = 0; set < 2; set++) { const i = inv[set][b], o = ((s * 2 + set) * nb + b) * 16; for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let v = 0; for (let q = 0; q < 4; q++) { const at = b * 16 + q * 4 + r; v += (prev[at] + (to[at] - prev[at]) * t) * i[c * 4 + q] } M[o + c * 4 + r] = v } }
        uu.set([n, points, s, poses.arms[f] ? 1 : 0], s * 64); uf.set([dt, dt * dt, calm, 0.0075, room, 0.035, 0.022], s * 64 + 4); uu[s * 64 + 11] = nb }
      dev.queue.writeBuffer(B.M, 0, M); dev.queue.writeBuffer(uni, 0, un); const enc = dev.createCommandEncoder(), pass = enc.beginComputePass()
      const run = (id: string, s: number, count: number, tinted?: number) => { pass.setPipeline(k[id].pipe); pass.setBindGroup(0, k[id].group, [s * 256]); if (tinted !== undefined) pass.setBindGroup(1, tintGroup, [tinted * 256]); pass.dispatchWorkgroups(wide(count)) }
      for (let s = 0; s < substeps; s++) {
        run('body', s, points); run('begin', s, n); colours.e.forEach((c, i) => run('threads', s, c.count, i)); colours.h.forEach((c, i) => run('folds', s, c.count, colours.e.length + i))
        if (s % 2 === 0) { run('wipeC', s, HEADS); run('sortC', s, n) } run('apart', s, n); run('give', s, n)
        if (s % 4 === 0) { run('wipeB', s, HEADS); run('sortB', s, points); run('near', s, n); run('faces', s, n); if (layers) { run('wipeU', s, HEADS); run('sortU', s, n); run('below', s, n) } }
        if (layers) run('over', s, n); run('held', s, n); run('skin', s, n); run('end', s, n)
      }
      pass.end(); enc.copyBufferToBuffer(B.X, 0, back, 0, n * 16); dev.queue.submit([enc.finish()]); prev = to
      await back.mapAsync(GPUMapMode.READ); if (lost) throw new Error(lost); const P = new Float32Array(back.getMappedRange())
      if (!Number.isFinite(P[0] + P[(n >> 1) * 4] + P[n * 4 - 4])) throw new Error('the cloth blew up')
      if (f >= poses.from - CLOSE) { const o = poses.own[f]; worn.forEach((_, m) => { const out = new Int16Array(sizes[m] * 3); for (let i = 0; i < sizes[m]; i++) { const at = (offs[m] + i) * 4, x = P[at] - o[12], y = P[at + 1] - o[13], z = P[at + 2] - o[14]; for (let c = 0; c < 3; c++) out[i * 3 + c] = Math.round((x * o[c * 4] + y * o[c * 4 + 1] + z * o[c * 4 + 2]) / Round.STEP) } (f < poses.from ? before : kept)[m].push(out) }) }
      back.unmap(); if (stop?.()) return; if (f % 5 === 0) told?.(f / all); if (f === 20 && ((performance.now() - since) / 21) * all > PATIENCE * 1000) throw new Error('it would take too long')
    }
    const worst = kept.map((l, m) => [0, 0.25, 0.5, 0.75].map((s) => strained(cuts[m], l[Math.floor(s * l.length)], Round.STEP))).flat(), most = Math.max(...worst.map((w) => w.most)); if (most > STRAIN) throw new Error(`threads ${most.toFixed(2)} times as long as they were cut`)
    return kept.map((l, m) => closed(l, before[m], poses.seconds))
  } finally { dev.destroy() }
}
