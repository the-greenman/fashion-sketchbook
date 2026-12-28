<script lang="ts">
  /** Tests H and N: a board of 200 drawings, kept as lines or as pictures, under two fingers, a pen and a resting hand. Nothing here is kept. */
  import Crayon from '@lucide/svelte/icons/pencil'
  import Eraser from '@lucide/svelte/icons/eraser'
  import Pen from '@lucide/svelte/icons/pen'
  import Redo from '@lucide/svelte/icons/redo-2'
  import Undo from '@lucide/svelte/icons/undo-2'
  import { strokeShape, type BrushKind, type Sample } from '../core/brush.ts'
  import { dist, type Pt } from '../core/geom.ts'
  import { Touches, type Point } from '../core/touch.ts'
  import { path, sheet, tooth } from '../stage/ink.ts'
  import Bar from '../ui/Bar.svelte'
  import Button from '../ui/Button.svelte'
  import Card from '../ui/Card.svelte'
  import Segments from '../ui/Segments.svelte'
  import Tool from '../ui/Tool.svelte'
  import { CRAYONS } from './crayons.ts'
  import { DRESS } from './trial-dress.ts'

  type Kind = Exclude<BrushKind, 'scissors'>
  interface Line { pts: Sample[]; kind: Kind; color: string; shape: Path2D }
  interface Drawing { x: number; y: number; w: number; h: number; lines: Line[]; pic?: HTMLCanvasElement }
  /** dots of a picture in one unit of the board: a sheet of today's sharpness, 200 times over, would not fit in a tablet */
  const SHARP = 1.5, SIZE = { pen: 3, crayon: 13, eraser: 24 }
  let kept = $state<'lines' | 'pictures'>('lines'), tool = $state<Kind>('pen'), W = $state(900), H = $state(600), said = $state('Move about with two fingers, or press the button.'), running = $state(false)
  let seen = $state({ drew: 0, palm: 0, moved: 0, undid: 0, redid: 0 })
  let items: Drawing[] = [], past = $state.raw<Drawing[][]>([]), next = $state.raw<Drawing[][]>([]), box: HTMLElement, el: HTMLCanvasElement, view = { x: 20, y: 20, z: 0.45 }, live: Line | undefined, cut: Set<Drawing> | undefined, before: Drawing[] = []
  const hands = new Touches(), dyed: Record<string, HTMLCanvasElement> = {}

  function grain(g: CanvasRenderingContext2D, color: string) {
    if (!dyed[color]) { const t = (dyed[color] = sheet(tooth(), 128, 128)), q = t.getContext('2d')!; q.globalCompositeOperation = 'source-in'; q.fillStyle = color; q.fillRect(0, 0, 128, 128) }
    const p = g.createPattern(dyed[color], 'repeat')!; p.setTransform(new DOMMatrix().scale(1 / SHARP)); return p
  }
  const lay = (g: CanvasRenderingContext2D, l: Line) => { g.fillStyle = l.kind === 'crayon' ? grain(g, l.color) : l.color; g.globalAlpha = l.kind === 'crayon' ? 0.85 : 1; g.fill(l.shape); g.globalAlpha = 1 }
  const lineOf = (pts: Sample[], kind: Kind, color: string, stylus = true, done = true): Line => ({ pts, kind, color, shape: path(strokeShape(pts, { kind, color, size: SIZE[kind] / (done && kind === 'eraser' ? view.z : 1) }, stylus, done)) })
  function picture(it: Drawing): Drawing { const pic = sheet(undefined, Math.ceil(it.w * SHARP), Math.ceil(it.h * SHARP)), g = pic.getContext('2d')!; g.setTransform(SHARP, 0, 0, SHARP, -it.x * SHARP, -it.y * SHARP); for (const l of it.lines) lay(g, l); return { ...it, pic } }

  /** 200 dresses, none quite like another: an edge gone over twice, crayon in it, and a few folds. */
  function begin() {
    let s = 11; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647), k = 0.4
    items = Array.from({ length: 200 }, (_, n) => {
      const x = (n % 20) * 290 + rnd() * 30, y = Math.floor(n / 20) * 400 + rnd() * 30, wide = 0.8 + rnd() * 0.5, long = 0.7 + rnd() * 0.35, color = CRAYONS[3 + (n % 10)][1], at = ([a, b]: Pt, j = 0): Sample => [x + 120 + (a - 300) * k * wide + (rnd() - 0.5) * j, y + 60 + (b - 165) * k * long + (rnd() - 0.5) * j, 0.4 + rnd() * 0.3]
      const edge = DRESS.filter((_, i) => i % 5 === 0), lines = [lineOf([...edge, edge[0]].map((p) => at(p, 2)), 'pen', CRAYONS[0][1]), lineOf([...edge, edge[0]].map((p) => at(p, 5)), 'pen', CRAYONS[0][1])]
      for (let i = 0; i < 6; i++) lines.push(lineOf(Array.from({ length: 16 }, (_, q) => at([q % 2 ? 372 : 228, 330 + i * 72 + q * 5], 5)), 'crayon', color))
      for (let i = 0; i < 4; i++) lines.push(lineOf([0, 1, 2, 3, 4].map((q) => at([260 + i * 26 + (i - 1.5) * q * 6, 320 + q * 90], 3)), 'pen', CRAYONS[0][1]))
      const it = { x, y, w: 240, h: 330, lines }; return kept === 'pictures' ? picture(it) : it
    }); past = []; next = []; redraw()
  }

  // --- drawing it all, once a screen refresh and only when something changed
  let waiting = false, last = 0, gaps: number[] = []
  function redraw() { if (!waiting) { waiting = true; requestAnimationFrame(draw) } }
  function draw(t: number) {
    waiting = false; if (!el) return; if (last && t - last < 400) gaps.push(t - last); last = t
    const dpr = Math.min(2, devicePixelRatio), g = el.getContext('2d')!, z = view.z * dpr; if (el.width !== Math.round(W * dpr) || el.height !== Math.round(H * dpr)) { el.width = Math.round(W * dpr); el.height = Math.round(H * dpr) }
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, el.width, el.height); g.setTransform(z, 0, 0, z, view.x * dpr, view.y * dpr)
    const x0 = -view.x / view.z, y0 = -view.y / view.z, x1 = x0 + W / view.z, y1 = y0 + H / view.z
    for (const it of items) { if (it.x > x1 || it.y > y1 || it.x + it.w < x0 || it.y + it.h < y0) continue; if (it.pic) g.drawImage(it.pic, it.x, it.y, it.w, it.h); else for (const l of it.lines) lay(g, l) }
    if (live) lay(g, live)
  }
  const tell = () => { if (gaps.length < 8) return; const l = gaps.toSorted((a, b) => a - b), mean = l.reduce((a, b) => a + b, 0) / l.length; said = `Kept as ${kept}: ${Math.round(1000 / mean)} pictures a second, the slowest took ${Math.round(l.at(-1)!)} ms.` }
  const rest = () => { gaps = []; last = 0 }
  $effect(() => { void W; void H; redraw() })
  $effect(() => { void kept; begin(); rest(); said = 'Move about with two fingers, or press the button.' })

  /** The same way over the board each time, so that both ways of keeping are asked the same. */
  async function run() {
    running = true; rest(); const was = { ...view }, t0 = performance.now()
    await new Promise<void>((ok) => { const step = () => { const t = (performance.now() - t0) / 6000; if (t >= 1 || !el) { ok(); return } const z = 0.16 * Math.pow(12, (1 - Math.cos(t * 4 * Math.PI)) / 2), cx = 2900 + 1800 * Math.sin(t * 6), cy = 2000 + 900 * Math.cos(t * 5); view = { z, x: W / 2 - cx * z, y: H / 2 - cy * z }; redraw(); requestAnimationFrame(step) }; step() })
    tell(); rest(); view = was; running = false; redraw()
  }

  // --- hands
  const point = (e: PointerEvent): Point => ({ id: e.pointerId, type: e.pointerType === 'pen' ? 'pen' : e.pointerType === 'touch' ? 'touch' : 'mouse', x: e.clientX, y: e.clientY, t: e.timeStamp })
  const spot = (e: PointerEvent): Sample => { const r = box.getBoundingClientRect(); return [(e.clientX - r.left - view.x) / view.z, (e.clientY - r.top - view.y) / view.z, e.pressure || 0.5] }
  function zoom(k: number, sx: number, sy: number, by: Pt = [0, 0]) { const z = Math.max(0.08, Math.min(8, view.z * k)), q = z / view.z; view = { z, x: sx - (sx - view.x - by[0]) * q, y: sy - (sy - view.y - by[1]) * q }; redraw() }
  function rub(p: Sample) {
    const r = SIZE.eraser / 2 / view.z, [x, y] = p
    items = items.flatMap((it) => {
      if (x < it.x - r || y < it.y - r || x > it.x + it.w + r || y > it.y + it.h + r) return [it]
      if (!it.pic) { const lines = it.lines.filter((l) => !l.pts.some((q, i) => dist([q[0], q[1]], [x, y]) < r || (i && dist([(q[0] + l.pts[i - 1][0]) / 2, (q[1] + l.pts[i - 1][1]) / 2], [x, y]) < r))); return lines.length === it.lines.length ? [it] : lines.length ? [{ ...it, lines }] : [] }
      let to = it; if (!cut!.has(it)) { to = { ...it, pic: sheet(it.pic, it.pic.width, it.pic.height) }; cut!.add(to) } // the picture from before stays for Undo
      const g = to.pic!.getContext('2d')!; g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc((x - it.x) * SHARP, (y - it.y) * SHARP, r * SHARP, 0, 7); g.fill(); return [to]
    }); redraw()
  }
  let color = CRAYONS[0][1], stylus = false
  function down(e: PointerEvent) {
    if (running) return; box.setPointerCapture(e.pointerId); const r = hands.down(point(e))
    if (r === 'palm') seen.palm++; if (r === 'stop') { items = before; live = cut = undefined; redraw() } if (r === 'wait') rest(); if (r !== 'draw') return
    before = items; stylus = e.pointerType === 'pen'; if (tool === 'eraser') { cut = new Set(); rub(spot(e)) } else { live = lineOf([spot(e)], tool, tool === 'pen' ? color : CRAYONS[9][1], stylus, false); redraw() }
  }
  function move(e: PointerEvent) {
    const r = hands.move(point(e)); if (!r) return
    if (r !== 'draw') { const b = box.getBoundingClientRect(); zoom(r.zoom, r.at[0] - b.left, r.at[1] - b.top, r.by); moving = true; return }
    const l = e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]
    if (cut) for (const c of l) rub(spot(c)); else if (live) { live = lineOf([...live.pts, ...l.map(spot)], live.kind, live.color, stylus, false); redraw() }
  }
  let moving = false
  function up(e: PointerEvent) {
    const r = hands.up(point(e)); if (moving && r === undefined && !hands.held) { moving = false; seen.moved++; tell() }
    if (r === 'undo') { back(); seen.undid++ } if (r === 'redo') { forth(); seen.redid++ }
    if (r !== 'line' || !(live || cut)) return
    if (live) { const l = lineOf(live.pts, live.kind, live.color, stylus), xs = l.pts.map((p) => p[0]), ys = l.pts.map((p) => p[1]), m = SIZE[live.kind] * 1.5, x = Math.min(...xs) - m, y = Math.min(...ys) - m, it = { x, y, w: Math.max(...xs) + m - x, h: Math.max(...ys) + m - y, lines: [l] }; items = [...items, kept === 'pictures' ? picture(it) : it]; seen.drew++ }
    live = cut = undefined; if (items !== before) { past = [...past.slice(-30), before]; next = [] } redraw()
  }
  function lost(e: PointerEvent) { hands.up(point(e)); if (live || cut) items = before; live = cut = undefined; redraw() }
  function back() { if (!past.length) return; next = [...next, items]; items = past.at(-1)!; past = past.slice(0, -1); redraw() }
  function forth() { if (!next.length) return; past = [...past, items]; items = next.at(-1)!; next = next.slice(0, -1); redraw() }
  function wheel(e: WheelEvent) { e.preventDefault(); const b = box.getBoundingClientRect(); if (e.ctrlKey) zoom(Math.exp(-e.deltaY / 300), e.clientX - b.left, e.clientY - b.top); else { view = { ...view, x: view.x - e.deltaX, y: view.y - e.deltaY }; redraw() } }
  const pictures = $derived(kept === 'pictures' ? Math.round((200 * 240 * 330 * SHARP * SHARP * 4) / 1e6) : 0)
</script>

<div class="row"><Segments label="How the drawings are kept" options={[{ id: 'lines', name: 'Kept as lines' }, { id: 'pictures', name: 'Kept as pictures' }]} value={kept} onpick={(k) => (kept = k)} /><Button disabled={running} onclick={run}>Move over it for me</Button></div>
<div class="two">
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="board" bind:this={box} bind:clientWidth={W} bind:clientHeight={H} onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={lost} onwheel={wheel}><canvas bind:this={el} aria-label="A board with two hundred drawings"></canvas></div>
  <div class="roll"><Bar label="Tools"><Tool icon={Pen} label="Pen" on={tool === 'pen'} onclick={() => (tool = 'pen')} /><Tool icon={Crayon} label="Crayon" on={tool === 'crayon'} onclick={() => (tool = 'crayon')} /><Tool icon={Eraser} label="Eraser" on={tool === 'eraser'} onclick={() => (tool = 'eraser')} /><Tool icon={Undo} label="Undo" disabled={!past.length} onclick={back} /><Tool icon={Redo} label="Redo" disabled={!next.length} onclick={forth} /></Bar></div>
  <div class="side"><Card title="What it saw"><p role="status">{said}</p>
    <ul><li>Lines drawn: {seen.drew}</li><li>Times your resting hand was ignored: {seen.palm}</li><li>Times two fingers moved the board: {seen.moved}</li><li>Undone with two fingers: {seen.undid}</li><li>Done again with three: {seen.redid}</li></ul>
    <p class="does">{kept === 'lines' ? 'The eraser takes out whole lines.' : `The eraser rubs. The pictures take about ${pictures} MB while the board is open.`}</p></Card>
    <p class="ask">Two hundred drawings on one board. Move over it and pull it closer with two fingers. Draw with the pen while your hand rests on the page. Tap two fingers to undo, three to redo. Then change how the drawings are kept, and do the same again. <b>What I want to know:</b> does it keep up with your fingers; are lines sharper close up, and does that matter; is an eraser that takes a whole line better or worse than one that rubs; and did your resting hand ever draw or move anything?</p></div>
</div>

<style>
  .ask { margin: 0; padding: 0 4px; line-height: 1.4 } .row { display: flex; flex-wrap: wrap; gap: 8px 14px; align-items: center; margin: 10px 0 } .does { color: var(--soft); font-size: var(--text-small) } p, ul { margin: 0 } ul { padding-left: 18px }
  .two { position: relative; display: flex; gap: 14px } .board { flex: 1 1 auto; height: max(420px, min(100dvh - 140px, 900px)); background: var(--paper); box-shadow: var(--lift); overflow: hidden; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; cursor: crosshair }
  canvas { display: block; width: 100%; height: 100% } .roll { position: absolute; left: 10px; top: 10px } .side { flex: 0 0 270px; display: grid; gap: 12px; align-content: start }
  @media (max-width: 900px) { .two { flex-direction: column } .board { flex: none; height: 70vh } .side { flex: none } }
</style>
