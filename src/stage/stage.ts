import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { Body } from '../adapters/figure-gltf.ts'
import type { GarmentMesh, Spot } from '../core/garment.ts'
import { PAGE } from '../core/figure.ts'
import { laidBefore, onItsWay } from '../core/gather.ts'
import { carryPockets, withPockets } from '../core/pocket.ts'
import { REPEAT } from './ink.ts'

/** The cloth itself, apart from what lies over it. `tile` is one repeat that follows the grain. */
interface Stuff { tile?: HTMLCanvasElement; shine?: boolean; sheer?: number }
export interface Skin extends Stuff { front: HTMLCanvasElement; back: HTMLCanvasElement; /** pieces of the pattern made of something else: which panels, and of what */ own?: (Stuff & { panels: number[] })[]; /** what is painted on the cloth: one picture of the pieces lying flat, and for each panel of the pattern where its box is in that picture, as parts of the whole (x to the right, y down). It lies over everything else. */ paint?: { picture: HTMLCanvasElement; boxes: ({ x: number; y: number; w: number; h: number } | undefined)[] } }
interface Worn { /** the garment as it was cut, if it has pockets: they go where its cloth goes */ pockets?: GarmentMesh; /** which piece each drawn point is of, and where it lies on it flat, in metres */ cloth?: { of: number[]; grain: Float32Array }; /** while its pieces go onto the body: where they come from, and in which order */ going?: { from: ReturnType<typeof laidBefore>; order: number[]; since: number; ms: number }; /** which panel of the pattern each drawn thread belongs to, and the name of each panel */ cut?: { panel: Uint16Array; keys: string[] }; /** how much nearer the eye its cloth is drawn */ nearer: number; /** what lies over a piece that is shown */ lit?: THREE.Object3D[]; parts: THREE.Object3D[]; mesh: THREE.Mesh; /** the same cloth where its inside is seen, if that is drawn by itself */ inside?: THREE.Mesh; geo: THREE.BufferGeometry; textures: THREE.Texture[]; /** how many cloths it is made of */ stuffs: number; /** where each drawn point lies in a picture of the flat pieces, given where each piece lies in it */ flat?: (boxes: NonNullable<Skin['paint']>['boxes']) => THREE.BufferAttribute; /** which point of the simulated cloth each drawn point is */ from: Uint32Array; /** the cloth as one skin, for light that runs smoothly over seams */ whole: THREE.BufferGeometry; /** what is sewn on: where each button and each point of a line of stitching sits on the cloth */ trims?: { spots: Spot[]; buttons?: THREE.InstancedMesh; lines?: THREE.BufferAttribute; /** which way the cloth under each point of a line faces */ faces?: THREE.BufferAttribute } }

const BEHIND = -0.3 // metres from the figure back to the page
const cssColor = (el: Element, name: string) => new THREE.Color(getComputedStyle(el).getPropertyValue(name).trim() || '#888')

/** Draws the figure and what it wears, as line art on paper. Knows nothing about tools, documents or physics. */
export class Stage {
  readonly renderer: THREE.WebGLRenderer
  readonly scene = new THREE.Scene()
  readonly camera = new THREE.PerspectiveCamera(12, 1, 1, 80)
  readonly orbit: OrbitControls
  private worn = new Map<string, Worn>()
  private floor: THREE.Mesh
  private figureLine: THREE.ShaderMaterial
  private body: Body
  private ray = new THREE.Raycaster()
  private page: THREE.Mesh
  private size = { w: 1, h: 1, page: 1 }
  private easing?: { to: number; t: number; from: number; /** when it began and how many milliseconds it takes, if not the usual moment */ since?: number; ms?: number }
  private onPage = true
  /** has anyone turned the figure themselves since this was last cleared? */
  handled = false
  private facing = 0 // which way the paper looks, in radians from the front

  constructor(canvas: HTMLCanvasElement, body: Body) {
    this.body = body
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true })
    this.renderer.setPixelRatio(Math.min(2, devicePixelRatio))
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xcfd3e6, 2.2))
    const sun = new THREE.DirectionalLight(0xffffff, 1.5); sun.position.set(-2, 4, 5); this.scene.add(sun)

    const paper = cssColor(canvas, '--paper'), guide = cssColor(canvas, '--guide')
    body.mesh.material = formLines(setBack(new THREE.MeshBasicMaterial({ color: paper }), 0.02), guide); body.mesh.frustumCulled = false
    const line = body.mesh.clone(); line.bind(body.mesh.skeleton, body.mesh.bindMatrix)
    line.material = this.figureLine = outlineMaterial(guide, 0.0028, true, 0.07); line.frustumCulled = false
    this.scene.add(body.mesh, line, body.bones[0])

    // a soft pencil shadow on the page's floor
    const c = document.createElement('canvas'); c.width = c.height = 128
    const g = c.getContext('2d')!, r = g.createRadialGradient(64, 64, 4, 64, 64, 62); r.addColorStop(0, 'rgba(60,70,120,.32)'); r.addColorStop(1, 'rgba(60,70,120,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128)
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }))
    this.floor.position.y = 0.002; this.floor.visible = false; this.scene.add(this.floor)

    // the page itself, standing behind the figure
    this.page = new THREE.Mesh(new THREE.PlaneGeometry(PAGE.w, PAGE.h), new THREE.MeshBasicMaterial({ color: paper, side: THREE.DoubleSide, depthWrite: false }))
    this.page.position.set(PAGE.x0 + PAGE.w / 2, PAGE.y0 + PAGE.h / 2, BEHIND); this.page.renderOrder = -1; this.scene.add(this.page)

    this.orbit = new OrbitControls(this.camera, canvas)
    this.orbit.enablePan = false; this.orbit.enableDamping = true; this.stand(true)
    let from = 0
    this.orbit.addEventListener('start', () => { this.easing = undefined; from = this.azimuth })
    this.orbit.addEventListener('end', () => { this.handled ||= Math.abs(this.azimuth - from) > 0.02 })
  }

  /** Fit the view so that, seen square on, PAGE covers `page` (css pixels) exactly. */
  layout(w: number, h: number, page: { x: number; y: number; h: number }) {
    const was = this.distance
    this.size = { w, h, page: page.h }
    this.renderer.setSize(w, h, false); this.camera.aspect = w / h
    this.camera.setViewOffset(w, h, w / 2 - page.x - (page.h * PAGE.w) / PAGE.h / 2, h / 2 - page.y - page.h / 2, w, h)
    if (this.size.w > 1) this.camera.position.sub(this.orbit.target).multiplyScalar(this.distance / was).add(this.orbit.target) // keep the figure the size of its page
    this.orbit.minDistance = this.distance * 0.35; this.orbit.maxDistance = this.distance * 1.6
  }
  private get distance() { return ((PAGE.h / 2) * (this.size.h / this.size.page)) / Math.tan((this.camera.fov * Math.PI) / 360) }
  get azimuth() { return this.orbit.getAzimuthalAngle() }
  /** Face the page square on, with the figure turned on it. */
  home(angle = 0) {
    this.easing = undefined
    this.orbit.target.set(PAGE.x0 + PAGE.w / 2, PAGE.y0 + PAGE.h / 2, 0)
    this.camera.position.set(this.orbit.target.x + Math.sin(angle) * this.distance, this.orbit.target.y, Math.cos(angle) * this.distance); this.orbit.update()
  }
  /**
   * On the page the paper always faces the reader, so a drag turns the figure and nothing else.
   * Off it, the paper stays where it stood, turned back to the front the figure walks away from, and the view is free.
   */
  /** No paper behind the figure: it stands on the cutting mat. */
  noPage() { this.page.visible = false }
  stand(onPage: boolean) {
    this.onPage = onPage
    this.orbit.minPolarAngle = onPage ? Math.PI / 2 : 0; this.orbit.maxPolarAngle = Math.PI * (onPage ? 0.5 : 0.52)
  }
  private placePage() {
    this.facing = this.onPage ? this.orbit.getAzimuthalAngle() : this.facing * 0.9
    const d = this.onPage ? this.orbit.getDistance() : this.distance, k = (d - BEHIND) / d // from behind, still exactly the size it has at the figure
    this.page.scale.set(k, k, 1); this.page.rotation.y = this.facing
    this.page.position.x = PAGE.x0 + PAGE.w / 2 + Math.sin(this.facing) * BEHIND; this.page.position.z = Math.cos(this.facing) * BEHIND
  }
  /** Swing round the figure to an angle, in radians from the front. */
  swing(to: number, instant = false) { this.easing = { to, from: this.orbit.getAzimuthalAngle(), t: instant ? 1 : 0 } }
  stopSwing() { this.easing = undefined }
  private ease() {
    const e = this.easing; if (!e) return
    e.t = Math.min(1, e.ms ? (performance.now() - e.since!) / e.ms : e.t + 1 / 40)
    const a = e.from + (e.to - e.from) * e.t * e.t * (3 - 2 * e.t), o = this.orbit.target, r = Math.hypot(this.camera.position.x - o.x, this.camera.position.z - o.z)
    this.camera.position.x = o.x + Math.sin(a) * r; this.camera.position.z = o.z + Math.cos(a) * r
    if (e.t === 1) this.easing = undefined
  }
  get moving() { return !!this.easing }

  /** `layer` counts outwards from the skin, so outer garments win where cloth touches. */
  wear(id: string, cut: GarmentMesh, skin: Skin, layer = 0, lineColor = '#333a66') {
    this.remove(id); const g = withPockets(cut)
    const { from, index, uvs, grain, first, of } = laidOut(g), geo = new THREE.BufferGeometry(), whole = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(from.length * 3), 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(from.length * 3), 3).setUsage(THREE.DynamicDrawUsage))
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2)); if (grain) geo.setAttribute('grain', new THREE.BufferAttribute(grain, 2)); geo.setIndex(new THREE.BufferAttribute(index, 1))
    // one group of threads for each cloth on each side: the garment's own first, then each piece that differs
    const own = (g.pattern && grain && skin.own) || [], nF = g.front.length / 3, group = Uint8Array.from({ length: index.length / 3 }, (_, t) => (own.findIndex((o) => o.panels.includes(g.pattern!.panel[t])) + 1) * 2 + (t < nF ? 0 : 1))
    const order = [...group.keys()].sort((a, b) => group[a] - group[b] || a - b), sorted = new Uint32Array(index.length); order.forEach((t, i) => sorted.set(index.subarray(t * 3, t * 3 + 3), i * 3)); geo.setIndex(new THREE.BufferAttribute(sorted, 1))
    for (let m = 0, at = 0; m < (own.length + 1) * 2; m++) { const n = order.filter((t) => group[t] === m).length * 3; geo.addGroup(at, n, m); at += n }
    whole.setAttribute('position', new THREE.BufferAttribute(g.positions.slice(), 3)); whole.setIndex([...g.front, ...g.back])
    const paint = (c: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t }
    const textures = [skin.front, skin.back].map(paint), [front, back] = textures, tiled = (s: Stuff) => { const tile = grain && s.tile ? paint(s.tile) : undefined; if (tile) { tile.wrapS = tile.wrapT = THREE.RepeatWrapping; textures.push(tile) } return tile }
    let daub: THREE.CanvasTexture | undefined
    let flat: Worn['flat']
    if (g.pattern && grain && of) { // where each point lies in a picture of the flat pieces: its place in its own piece's box, as the pieces sheet lays it
      const ext = g.pattern.panels.map((p) => { const a = p.lines.flat(); if (!a.length) return; const xs = a.map((q) => q[0]), ys = a.map((q) => q[1]), x0 = Math.min(...xs), y1 = Math.max(...ys); return { x0, y1, w: Math.max(...xs) - x0 || 1, h: y1 - Math.min(...ys) || 1 } })
      flat = (boxes) => { const at = new Float32Array(from.length * 2); of.forEach((k, n) => { const e = ext[k], b = boxes[k]; if (!e || !b) return; at[n * 2] = b.x + ((grain[n * 2] * REPEAT - e.x0) / e.w) * b.w; at[n * 2 + 1] = 1 - (b.y + ((e.y1 - grain[n * 2 + 1] * REPEAT) / e.h) * b.h) }); return new THREE.BufferAttribute(at, 2) }
      if (skin.paint) { geo.setAttribute('onSheet', flat(skin.paint.boxes)); daub = paint(skin.paint.picture); daub.premultiplyAlpha = true; textures.push(daub) }
    }
    const nearer = -0.05 * layer // shortcut: garments do not push each other, so the outer one is simply drawn in front; needs cloth-to-cloth contact when layers should move together
    // Only cloth whose outside is seen is drawn nearer. The inside is of the far half of the garment: drawn nearer, the back of a collar came out in front of the throat. So the two are drawn apart, each as near as it is.
    const stuffs = [skin, ...own].map((s) => ({ s, tile: tiled(s) })), cloth = (by: number, side: THREE.Side) => new THREE.Mesh(geo, stuffs.flatMap(({ s, tile }) => [front, back].map((map) => clothMaterial(map, tile, s, by, daub, side))))
    const mesh = cloth(nearer, layer ? THREE.FrontSide : THREE.DoubleSide), inside = layer ? cloth(0, THREE.BackSide) : undefined, parts: THREE.Object3D[] = [...(inside ? [inside] : []), mesh, new THREE.Mesh(geo, outlineMaterial(new THREE.Color(lineColor), 0.003, false, 0.004))]
    if (g.pattern) { // the stitching, on the same points as the cloth
      const seams = new THREE.BufferGeometry(); seams.setAttribute('position', geo.attributes.position); seams.setAttribute('faces', geo.attributes.normal); seams.setIndex(g.pattern.seams.flatMap(([a, b]) => [first[a], first[b]]))
      parts.push(new THREE.LineSegments(seams, setBack(new THREE.LineBasicMaterial({ color: lineColor, transparent: true, opacity: 0.35 }), nearer - 0.004, -0.004)))
    }
    let trims: Worn['trims']
    if (g.trims) { // buttons first, then every point of every line; a line is drawn from point to point
      const B = g.trims.buttons, L = g.trims.lines, spots = [...B, ...L.flat()]; trims = { spots }
      if (B.length) { const ball = new THREE.SphereGeometry(0.007, 10, 8); ball.setAttribute('faces', new THREE.InstancedBufferAttribute(new Float32Array(B.length * 3), 3).setUsage(THREE.DynamicDrawUsage)); trims.buttons = new THREE.InstancedMesh(ball, setBack(new THREE.MeshBasicMaterial({ color: lineColor }), nearer - 0.006, -0.006), B.length); parts.push(trims.buttons) }
      if (L.length) { const sewn = new THREE.BufferGeometry(), idx: number[] = []; let at = 0; for (const l of L) { for (let k = 0; k + 1 < l.length; k++) idx.push(at + k, at + k + 1); at += l.length }
        trims.lines = new THREE.BufferAttribute(new Float32Array(at * 3), 3).setUsage(THREE.DynamicDrawUsage); sewn.setAttribute('position', trims.lines); trims.faces = new THREE.BufferAttribute(new Float32Array(at * 3), 3).setUsage(THREE.DynamicDrawUsage); sewn.setAttribute('faces', trims.faces); sewn.setIndex(idx); parts.push(new THREE.LineSegments(sewn, setBack(new THREE.LineBasicMaterial({ color: lineColor, transparent: true, opacity: 0.7 }), nearer - 0.006, -0.006))) }
    }
    for (const p of parts) p.frustumCulled = false; mesh.userData.piece = id; if (inside) inside.userData.piece = id
    this.scene.add(...parts); const panel = g.pattern?.panel; this.worn.set(id, { cloth: of && grain && { of, grain: grain.map((v) => v * REPEAT) }, cut: panel && { panel: Uint16Array.from(order, (t) => panel[t]), keys: g.pattern!.panels.map((p) => p.key) }, nearer, parts, mesh, inside, geo, textures, stuffs: own.length + 1, from, whole, trims, flat, ...(cut.pockets && { pockets: cut }) }); if (this.shown?.id === id) this.light(id); this.move(id, cut.positions)
  }
  /** the piece of a garment that is shown on the figure, and which panels are of it */
  private shown?: { id: string; piece: string; is: (panel: string) => boolean }
  /** Show where one piece of a garment is: highlighter over it and a thread round it, as on tracing paper. If it is round the other side, the figure turns until it is seen. */
  showPiece(id = '', piece = '', is: (panel: string) => boolean = () => false) {
    if ((this.shown?.id ?? '') === id && (this.shown?.piece ?? '') === piece) return
    const was = this.shown?.id; this.shown = piece ? { id, piece, is } : undefined; if (was) this.light(was); if (!piece) return
    this.light(id); const w = this.worn.get(id); if (w) this.turnTo(w)
  }
  private light(id: string) {
    const w = this.worn.get(id); if (!w) return
    for (const o of (w.lit ?? []) as (THREE.Mesh | THREE.LineSegments)[]) { this.scene.remove(o); o.geometry.dispose(); (o.material as THREE.Material).dispose() } w.parts = w.parts.filter((p) => !w.lit?.includes(p)); w.lit = undefined
    const s = this.shown, tris = s?.id === id ? this.threads(w) : []; if (!tris.length) return
    const all = w.geo.index!.array, corners = tris.flatMap((t) => [all[t * 3], all[t * 3 + 1], all[t * 3 + 2]]), once = new Map<string, [number, number]>()
    for (const t of tris) for (let k = 0; k < 3; k++) { const a = all[t * 3 + k], b = all[t * 3 + ((k + 1) % 3)], [p, q] = [w.from[a], w.from[b]], key = `${w.cut!.panel[t]},${Math.min(p, q)},${Math.max(p, q)}`; if (!once.delete(key)) once.set(key, [a, b]) } // an edge with cloth on one side only is where the piece ends
    const on = (index: number[]) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', w.geo.attributes.position); g.setAttribute('normal', w.geo.attributes.normal); g.setAttribute('faces', w.geo.attributes.normal); g.setIndex(index); return g }, el = this.renderer.domElement, dab = document.createElement('canvas').getContext('2d')!
    dab.fillStyle = getComputedStyle(el).getPropertyValue('--glow').trim(); dab.fillRect(0, 0, 1, 1) // however the style sheet writes it
    const [r, g, b, a] = dab.getImageData(0, 0, 1, 1).data, glow = new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace), near = w.nearer - 0.003
    w.lit = [new THREE.Mesh(on(corners), setBack(new THREE.MeshBasicMaterial({ color: glow, transparent: true, opacity: a / 255, side: THREE.DoubleSide, depthWrite: false }), near, -0.003)), new THREE.LineSegments(on([...once.values()].flat()), setBack(new THREE.LineBasicMaterial({ color: cssColor(el, '--seam') }), near - 0.004, -0.004))]
    for (const o of w.lit) { o.frustumCulled = false; o.position.copy(w.mesh.position); o.quaternion.copy(w.mesh.quaternion); o.scale.copy(w.mesh.scale) }
    this.scene.add(...w.lit); w.parts.push(...w.lit)
  }
  /** the threads of the piece that is shown */
  private threads(w: Worn) { const s = this.shown, c = w.cut; return s && c ? [...c.panel.keys()].filter((t) => s.is(c.keys[c.panel[t]])) : [] }
  private turnTo(w: Worn) {
    const P = w.geo.attributes.position as THREE.BufferAttribute, all = w.geo.index!.array, [a, b, c, sum] = Array.from({ length: 4 }, () => new THREE.Vector3()), eye = this.camera.position.clone().sub(this.orbit.target).setY(0).normalize(); let seen = 0, whole = 0
    for (const t of this.threads(w)) { a.fromBufferAttribute(P, all[t * 3]); b.fromBufferAttribute(P, all[t * 3 + 1]).sub(a); c.fromBufferAttribute(P, all[t * 3 + 2]).sub(a); b.cross(c).applyQuaternion(w.mesh.quaternion).setY(0); const d = b.length(); whole += d; if (b.dot(eye) > 0) seen += d; sum.add(b) }
    if (seen > whole * 0.4 || sum.length() < whole * 0.2) return // enough of it is seen, or it goes all the way round
    const now = this.orbit.getAzimuthalAngle(), by = Math.atan2(sum.x, sum.z) - now; this.swing(now + Math.atan2(Math.sin(by), Math.cos(by)))
  }
  /** Show how a garment is made: its pieces hover flat before the body, go to it one after another, and are sewn. The figure turns once round meanwhile, unless `still`. */
  gather(id: string, still = false) {
    const w = this.worn.get(id); if (!w?.cloth || !w.cut) return; const { of, grain } = w.cloth, n = w.cut.keys.length, from = laidBefore(grain, w.geo.attributes.position.array, of, n), ms = 2500 + 900 * Math.min(n, 7), now = this.orbit.getAzimuthalAngle(), round = 2 * Math.PI
    // those in sight set off first, and the rest as they come round
    const seen = from.faces.map((f) => (Math.atan2(f[0], f[2]) - now + 0.9 + 2 * round) % round), order: number[] = []; seen.map((_, k) => k).sort((a, b) => seen[a] - seen[b] || a - b).forEach((k, place) => (order[k] = place))
    w.going = { from, order, since: performance.now(), ms }; if (!still) this.easing = { to: now + round, from: now, t: 0, since: performance.now(), ms }
  }
  private go(w: Worn) {
    const g = w.going, of = w.cloth?.of; if (!g || !of) return; const t = (performance.now() - g.since) / g.ms; if (t >= 1) { w.going = undefined; return }
    const way = g.order.map((o) => onItsWay(t, o, g.order.length)), P = w.geo.attributes.position.array, N = w.geo.attributes.normal.array
    of.forEach((k, i) => { const x = way[k], f = g.from.faces[k]; for (let q = 0; q < 3; q++) { P[i * 3 + q] = g.from.at[i * 3 + q] * (1 - x) + P[i * 3 + q] * x; N[i * 3 + q] = f[q] * (1 - x) + N[i * 3 + q] * x } })
  }
  /** `carry` takes the cloth from where it was worked out to where the figure is. */
  move(id: string, positions: Float32Array, carry = new THREE.Matrix4()) {
    const w = this.worn.get(id); if (!w) return
    for (const m of w.parts) carry.decompose(m.position, m.quaternion, m.scale)
    ;(w.whole.attributes.position as THREE.BufferAttribute).copyArray(positions); w.whole.computeVertexNormals(); if (w.pockets) carryPockets(w.pockets, w.whole.attributes.position.array as Float32Array, w.whole.attributes.normal.array as Float32Array)
    for (const k of ['position', 'normal']) { const to = w.geo.attributes[k], a = to.array, b = w.whole.attributes[k].array; w.from.forEach((v, i) => { a[i * 3] = b[v * 3]; a[i * 3 + 1] = b[v * 3 + 1]; a[i * 3 + 2] = b[v * 3 + 2] }); to.needsUpdate = true }
    this.go(w)
    if (w.trims) { // what is sewn on goes where its cloth went, lifted a little off it
      const P = w.whole.attributes.position.array, N = w.whole.attributes.normal.array, nb = w.trims.buttons?.count ?? 0, m = new THREE.Matrix4()
      w.trims.spots.forEach((s, i) => { const at = [0, 0, 0], n = [0, 0, 0]; for (let k = 0; k < 3; k++) for (let x = 0; x < 3; x++) { n[x] += s.w[k] * N[s.v[k] * 3 + x]; at[x] += s.w[k] * (P[s.v[k] * 3 + x] + N[s.v[k] * 3 + x] * (i < nb ? 0.004 : 0.0015)) }
        if (i < nb) { w.trims!.buttons!.setMatrixAt(i, m.makeTranslation(at[0], at[1], at[2])); (w.trims!.buttons!.geometry.attributes.faces as THREE.BufferAttribute).setXYZ(i, n[0], n[1], n[2]) } else { w.trims!.lines!.setXYZ(i - nb, at[0], at[1], at[2]); w.trims!.faces!.setXYZ(i - nb, n[0], n[1], n[2]) } })
      if (w.trims.buttons) w.trims.buttons.instanceMatrix.needsUpdate = w.trims.buttons.geometry.attributes.faces.needsUpdate = true; if (w.trims.lines) w.trims.lines.needsUpdate = w.trims.faces!.needsUpdate = true }
  }
  repaint(id: string, side: 'front' | 'back', c: HTMLCanvasElement) { const t = this.worn.get(id)?.textures[side === 'front' ? 0 : 1]; if (t) { t.image = c; t.needsUpdate = true } }
  remove(id: string) { const w = this.worn.get(id); if (!w) return; this.scene.remove(...w.parts); w.geo.dispose(); w.textures.forEach((t) => t.dispose()); this.worn.delete(id) }
  show(garments: boolean, floor: boolean) { for (const w of this.worn.values()) for (const p of w.parts) p.visible = garments && (!w.going || (p as THREE.Mesh).geometry === w.geo); // what is sewn is only there once it is sewn
    this.floor.visible = floor }

  /** Where on which garment is the pen? Lets people draw on cloth from any angle. */
  pick(ndcX: number, ndcY: number): { piece: string; /** which piece of its pattern */ panel?: string; side: 'front' | 'back'; uv: [number, number] } | undefined {
    this.ray.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera)
    const meshes = [...this.worn.values()].flatMap((w) => (w.inside ? [w.mesh, w.inside] : [w.mesh])).filter((m) => m.visible); for (const m of meshes) { m.geometry.computeBoundingSphere() }
    const h = this.ray.intersectObjects(meshes, false)[0]
    const c = h && this.worn.get(h.object.userData.piece)?.cut; return h && { piece: h.object.userData.piece, panel: c?.keys[c.panel[h.faceIndex!]], side: h.face!.materialIndex! % 2 === 0 ? 'front' : 'back', uv: [h.uv!.x, h.uv!.y] }
  }
  /** Keep the camera with the figure as it walks. */
  follow(at: THREE.Vector3) {
    const d = new THREE.Vector3(at.x - this.orbit.target.x, 0, at.z - this.orbit.target.z)
    this.orbit.target.add(d); this.camera.position.add(d); this.floor.position.set(at.x, 0.002, at.z)
  }
  clear() { for (const id of [...this.worn.keys()]) this.remove(id) }
  /** What to hand to an exporter: the figure and its clothes, without page, shadow or pencil lines. Other programs know nothing of our grain, so a garment comes with one picture of its pieces lying flat, or, with no pieces, one of each side. */
  /** `picture` paints one side of a garment in one of its cloths: 0 is the garment's own, then its pieces that differ, in the order they were given. */
  outfit(picture: (id: string, side: 'front' | 'back', stuff: number) => HTMLCanvasElement, pieces: (id: string) => Skin['paint']): THREE.Object3D[] {
    return [this.body.mesh, this.body.bones[0], ...[...this.worn].map(([id, w]) => {
      const geo = w.geo.clone().deleteAttribute('grain').deleteAttribute('onSheet'), laid = w.flat && pieces(id), painted = (c: HTMLCanvasElement) => { const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide }) }
      if (laid) { geo.setAttribute('uv', w.flat!(laid.boxes)); geo.clearGroups() }
      const m = new THREE.Mesh(geo, laid ? painted(laid.picture) : Array.from({ length: w.stuffs }, (_, k) => (['front', 'back'] as const).map((s) => painted(picture(id, s, k)))).flat())
      m.position.copy(w.mesh.position); m.quaternion.copy(w.mesh.quaternion); m.scale.copy(w.mesh.scale); m.name = id; return m
    })]
  }
  render() { this.ease(); this.orbit.update(); this.placePage(); this.renderer.render(this.scene, this.camera) }
}

/** Points where two pieces of a pattern meet are drawn once for each, because each has its own grain. */
function laidOut(g: GarmentMesh) {
  const index = new Uint32Array(g.front.length + g.back.length); index.set(g.front); index.set(g.back, g.front.length)
  if (!g.pattern) return { from: Uint32Array.from({ length: g.positions.length / 3 }, (_, i) => i), index, uvs: g.uvs, first: [], of: undefined, grain: undefined }
  const from: number[] = [], uvs: number[] = [], grain: number[] = [], first: number[] = [], of: number[] = [], seen = new Map<string, number>(), { grain: flat, panel } = g.pattern
  index.forEach((v, c) => {
    const x = flat[c * 2], y = flat[c * 2 + 1], k = `${v},${panel[(c / 3) | 0]},${Math.round(x * 1e4)},${Math.round(y * 1e4)}`; let n = seen.get(k)
    if (n === undefined) { seen.set(k, (n = from.length)); first[v] ??= n; from.push(v); uvs.push(g.uvs[v * 2], g.uvs[v * 2 + 1]); grain.push(x / REPEAT, y / REPEAT); of.push(panel[(c / 3) | 0]) }
    index[c] = n
  })
  return { from: new Uint32Array(from), index, uvs: new Float32Array(uvs), grain: new Float32Array(grain), first, of }
}
function clothMaterial(map: THREE.Texture, tile: THREE.Texture | undefined, { shine, sheer }: Stuff, back: number, paint?: THREE.Texture, side: THREE.Side = THREE.DoubleSide) {
  const o = { map, side, ...(sheer && { transparent: true, opacity: 1 - sheer }) }
  const m = setBack(shine ? new THREE.MeshPhongMaterial({ ...o, specular: 0x777777, shininess: 24 }) : new THREE.MeshLambertMaterial(o), back); if (!tile && !paint) return m
  const before = m.onBeforeCompile; m.customProgramCacheKey = () => `cloth${back}${tile ? 't' : ''}${paint ? 'p' : ''}`
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r); if (tile) s.uniforms.tile = { value: tile }; if (paint) s.uniforms.paint = { value: paint }
    s.vertexShader = (tile ? 'attribute vec2 grain; varying vec2 vGrain;\n' : '') + (paint ? 'attribute vec2 onSheet; varying vec2 vFlat;\n' : '') + s.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n' + (tile ? 'vGrain = grain;' : '') + (paint ? 'vFlat = onSheet;' : ''))
    // the cloth's own repeat under the dye, then the paint over both
    s.fragmentShader = (tile ? 'uniform sampler2D tile; varying vec2 vGrain;\n' : '') + (paint ? 'uniform sampler2D paint; varying vec2 vFlat;\n' : '') + s.fragmentShader.replace('#include <map_fragment>', (tile ? 'vec4 over = texture2D(map, vMapUv); diffuseColor.rgb *= mix(texture2D(tile, vGrain).rgb, over.rgb, over.a);' : '#include <map_fragment>') + (paint ? '\nvec4 daub = texture2D(paint, vFlat); diffuseColor.rgb = diffuseColor.rgb * (1.0 - daub.a) + daub.rgb;' : ''))
  }
  return m
}

/** Inverted hull: only back faces, pushed out along the normal, so just the contour shows. */
function outlineMaterial(color: THREE.Color, width: number, skinned: boolean, back = 0) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, uniforms: { c: { value: color }, w: { value: width } },
    vertexShader: `uniform float w;
      #include <common>
      ${skinned ? '#include <skinning_pars_vertex>' : ''}
      void main() {
        #include <beginnormal_vertex>
        ${skinned ? '#include <skinbase_vertex>\n#include <skinnormal_vertex>' : ''}
        #include <begin_vertex>
        ${skinned ? '#include <skinning_vertex>' : ''}
        vec4 p = modelViewMatrix * vec4(transformed + normalize(objectNormal) * w, 1.);
        gl_Position = projectionMatrix * p;
        ${pushBack(back)}
      }`,
    fragmentShader: 'uniform vec3 c; void main() { gl_FragColor = vec4(c, 1.); \n#include <colorspace_fragment>\n }',
  })
}

/** Gentle lines inside the figure's outline, where its surface turns away from the eye or faces the floor: the side of the nose, under the chin and the bust, the seat. Fainter than the outline, and they move as the figure turns. */
function formLines(mat: THREE.MeshBasicMaterial, line: THREE.Color) {
  const before = mat.onBeforeCompile; mat.customProgramCacheKey = () => 'form'
  mat.onBeforeCompile = (s, r) => {
    before.call(mat, s, r); s.uniforms.formLine = { value: line }
    s.vertexShader = 'varying vec3 vFormN; varying vec3 vFormV; varying float vFormUnder;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvFormN = transformedNormal; vFormUnder = -(normalize(transformedNormal) * mat3(viewMatrix)).y; vFormV = projectionMatrix[3][3] == 1. ? vec3(0., 0., 1.) : -mvPosition.xyz;')
    s.fragmentShader = 'uniform vec3 formLine; varying vec3 vFormN; varying vec3 vFormV; varying float vFormUnder;\n' + s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, formLine, max(smoothstep(.45, .95, 1. - abs(dot(normalize(vFormN), normalize(vFormV)))) * .45, smoothstep(.25, .7, vFormUnder) * .4));')
  }
  return mat
}

/** Compare depth as if the surface were `m` metres further away, without moving it on screen. Keeps skin from poking through cloth. */
const pushBack = (m: number) => `{ vec4 q = projectionMatrix * (p - vec4(0., 0., ${m.toFixed(4)}, 0.)); gl_Position.z = q.z / q.w * gl_Position.w; }`
/** With `inside` the surface has a `faces`, which way its cloth faces: where that is away from the eye it is moved by `inside` instead. For what is sewn on, which has no inside of its own. */
function setBack<M extends THREE.Material>(mat: M, m: number, inside = m) {
  const both = inside !== m
  mat.customProgramCacheKey = () => `back${m},${inside}` // three compares only the function's text, which is the same for every m
  mat.onBeforeCompile = (s) => { s.vertexShader = (both ? 'attribute vec3 faces;\n' : '') + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>\n{ vec4 p = mvPosition; ${both ? `if (dot(normalMatrix * faces, -p.xyz) > 0.) ${pushBack(m)} else ${pushBack(inside)}` : pushBack(m)} }`) }
  return mat
}
