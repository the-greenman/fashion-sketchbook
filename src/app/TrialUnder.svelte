<script lang="ts">
  /** Tests I and N: a drawing moved about under the tracing paper, two ways of saying which of the two is meant. Nothing here is kept. */
  import Hand from '@lucide/svelte/icons/hand'
  import Pen from '@lucide/svelte/icons/pen'
  import Undo from '@lucide/svelte/icons/undo-2'
  import { strokeShape, type Sample } from '../core/brush.ts'
  import { dist, type Pt } from '../core/geom.ts'
  import { Touches, type Point } from '../core/touch.ts'
  import Bar from '../ui/Bar.svelte'
  import Button from '../ui/Button.svelte'
  import Card from '../ui/Card.svelte'
  import Segments from '../ui/Segments.svelte'
  import Tool from '../ui/Tool.svelte'
  import { d, DRESS, FIGURE } from './trial-dress.ts'

  /** where a drawing lies: its middle, its turn and its size */
  interface Place { x: number; y: number; r: number; k: number }
  /** the drawings, each about a middle of its own and as large as somebody happened to draw it */
  const DRAWINGS = [
    { id: 'dress', name: 'The dress', half: [130, 330] as Pt, lines: [d(DRESS.map(([x, y]): Pt => [x - 300 + 3 * Math.sin(y / 17), y - 470]), true), 'M-70 -170C-20 -158 20 -158 70 -170', 'M-30 -150C-36 0 -52 160 -60 300M28 -150C34 20 46 160 58 300'], at: { x: 215, y: 420, r: -0.14, k: 0.72 } },
    { id: 'sleeve', name: 'A sleeve, large', half: [130, 210] as Pt, lines: ['M-70 -190C-10 -214 60 -190 84 -140C110 -60 128 60 116 150C60 178 -20 180 -84 160C-104 60 -100 -80 -70 -190Z', 'M-84 160L-70 200C-10 216 60 212 104 194L116 150', 'M-40 -150C-54 -40 -50 60 -44 150M20 -160C34 -40 40 60 40 160'], at: { x: 390, y: 520, r: 0.2, k: 1.05 } },
    { id: 'collar', name: 'A collar, close up', half: [190, 100] as Pt, lines: ['M-180 -20C-120 -90 -50 -84 0 -70C50 -84 120 -90 180 -20C150 40 90 70 30 74L0 -10L-30 74C-90 70 -150 40 -180 -20Z', 'M-162 -14C-110 -66 -48 -64 0 -50C48 -64 110 -66 162 -14'], at: { x: 300, y: 330, r: 0, k: 1.2 } },
  ] as const
  const WAYS = [{ id: 'hand', name: 'By what is in hand' }, { id: 'finger', name: 'By how many fingers' }] as const
  let way = $state<(typeof WAYS)[number]['id']>('hand'), tool = $state<'pen' | 'hand'>('hand'), under = $state<(typeof DRAWINGS)[number]['id']>('dress'), places = $state<Record<string, Place>>(Object.fromEntries(DRAWINGS.map((x) => [x.id, { ...x.at }]))), traced = $state.raw<string[]>([]), live = $state(''), saw = $state('Nothing yet.')
  let view = $state({ x: 0, y: 0, z: 1 }), cw = $state(500), box: HTMLElement, slide: { id: number; at: Pt } | undefined, grip = -1, raw = 0, pts: Sample[] = [], stylus = false
  const hands = new Touches(), it = $derived(DRAWINGS.find((x) => x.id === under)!), at = $derived(places[under]), u = $derived(600 / cw / view.z), holds = $derived(way === 'finger' || tool === 'hand')
  /** a point of the drawing, on the sheet */
  const laid = ([x, y]: Pt, p = at): Pt => [p.x + p.k * (x * Math.cos(p.r) - y * Math.sin(p.r)), p.y + p.k * (x * Math.sin(p.r) + y * Math.cos(p.r))]
  const corner = $derived(laid([it.half[0], it.half[1]]))
  /** nearly straight is straight */
  const steady = (r: number) => (Math.abs(r) < 0.05 ? 0 : r)
  const point = (e: PointerEvent): Point => ({ id: e.pointerId, type: e.pointerType === 'pen' ? 'pen' : e.pointerType === 'touch' ? 'touch' : 'mouse', x: e.clientX, y: e.clientY, t: e.timeStamp })
  const spot = (x: number, y: number): Pt => { const r = box.getBoundingClientRect(); return [((x - r.left - view.x) / view.z) * (600 / cw), ((y - r.top - view.y) / view.z) * (600 / cw)] }
  const put = (p: Place) => { places[under] = { ...p, x: Math.max(0, Math.min(600, p.x)), y: Math.max(0, Math.min(900, p.y)), k: Math.max(0.15, Math.min(5, p.k)) } }

  function down(e: PointerEvent) {
    box.setPointerCapture(e.pointerId); const p = spot(e.clientX, e.clientY)
    if (way === 'finger' && dist(p, corner) < 26 * u) { grip = e.pointerId; raw = at.r; return }
    const r = hands.down(point(e), way === 'finger' || tool === 'pen')
    if (r === 'palm') { saw = 'Your resting hand was ignored.'; return }
    if (slide || r === 'stop') { slide = undefined; pts = []; live = ''; raw = at.r; return } // a second finger: now it is both
    if (r === 'draw' && (way === 'finger' || tool === 'pen')) { stylus = e.pointerType === 'pen'; pts = [[...p, e.pressure || 0.5]]; return }
    if (holds) { slide = { id: e.pointerId, at: p }; raw = at.r }
  }
  function move(e: PointerEvent) {
    const p = spot(e.clientX, e.clientY)
    if (grip === e.pointerId) { const c: Pt = [at.x, at.y], was = Math.atan2(it.half[1], it.half[0]); put({ ...at, r: steady(Math.atan2(Math.sin(Math.atan2(p[1] - c[1], p[0] - c[0]) - was), Math.cos(Math.atan2(p[1] - c[1], p[0] - c[0]) - was))), k: dist(p, c) / Math.hypot(...it.half) }); saw = 'The pin turned and stretched the drawing.'; return }
    const r = hands.move(point(e))
    if (r && r !== 'draw') {
      const b = box.getBoundingClientRect()
      if (way === 'hand' && tool === 'hand') { const now = spot(...r.at), was = spot(r.at[0] - r.by[0], r.at[1] - r.by[1]); raw += r.turn; const nr = steady(raw), a = nr - at.r, k = Math.max(0.15, Math.min(5, at.k * r.zoom)), q = k / at.k, x = (at.x - was[0]) * q, y = (at.y - was[1]) * q; put({ x: now[0] + x * Math.cos(a) - y * Math.sin(a), y: now[1] + x * Math.sin(a) + y * Math.cos(a), r: nr, k }); saw = 'Two fingers moved the drawing.' }
      else { zoom(r.zoom, r.at[0] - b.left, r.at[1] - b.top, r.by); saw = 'Two fingers moved the sheet.' }
      return
    }
    if (slide?.id === e.pointerId) { put({ ...at, x: at.x + p[0] - slide.at[0], y: at.y + p[1] - slide.at[1] }); slide.at = p; saw = 'One finger slid the drawing.'; return }
    if (r === 'draw' && pts.length) { for (const c of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) pts.push([...spot(c.clientX, c.clientY), c.pressure || 0.5]); live = d(strokeShape(pts, { kind: 'pen', color: '', size: 5 }, stylus, false), true) }
  }
  function up(e: PointerEvent) {
    if (grip === e.pointerId) { grip = -1; return } const r = hands.up(point(e)); if (slide?.id === e.pointerId) slide = undefined
    if (r === 'line' && pts.length > 1) { traced = [...traced, d(strokeShape(pts, { kind: 'pen', color: '', size: 5 }, stylus, true), true)]; saw = 'The pen traced.' } if (r === 'undo') { back(); saw = 'Two fingers undid a line.' }
    if (r === 'line') { pts = []; live = '' }
  }
  function lost(e: PointerEvent) { hands.up(point(e)); grip = -1; slide = undefined; pts = []; live = '' }
  const back = () => (traced = traced.slice(0, -1))
  function zoom(k: number, sx: number, sy: number, by: Pt = [0, 0]) { const z = Math.max(1, Math.min(5, view.z * k)), q = z / view.z; view = z === 1 ? { x: 0, y: 0, z } : { z, x: sx - (sx - view.x - by[0]) * q, y: sy - (sy - view.y - by[1]) * q } }
  function wheel(e: WheelEvent) { e.preventDefault(); const b = box.getBoundingClientRect(); if (way === 'hand' && tool === 'hand') { if (e.shiftKey) put({ ...at, r: at.r + (e.deltaY || e.deltaX) / 900 }); else put({ ...at, k: at.k * Math.exp(-e.deltaY / 500) }) } else zoom(Math.exp(-e.deltaY / 300), e.clientX - b.left, e.clientY - b.top) }
</script>

<div class="row"><Segments label="Which of the two moves" options={WAYS} value={way} onpick={(w) => { way = w; tool = w === 'finger' ? 'pen' : 'hand' }} /><Segments label="The drawing under the tracing" options={DRAWINGS} value={under} onpick={(x) => (under = x)} /></div>
<div class="two">
  <div class="roll"><Bar label="Tools">{#if way === 'hand'}<Tool icon={Hand} label="Move the drawing" on={tool === 'hand'} onclick={() => (tool = 'hand')} />{/if}<Tool icon={Pen} label="Pen" on={tool === 'pen'} onclick={() => (tool = 'pen')} /><Tool icon={Undo} label="Undo" disabled={!traced.length} onclick={back} /></Bar></div>
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="sheet" bind:this={box} bind:clientWidth={cw} onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={lost} onwheel={wheel}>
    <svg viewBox="0 0 600 900" role="img" aria-label="Tracing paper on the figure, with a drawing under it" style="transform:translate({view.x}px,{view.y}px) scale({view.z})">
      {#each FIGURE as f (f)}<path class="figure" d={f} />{/each}
      <g class={{ drawing: true, held: holds }} transform="translate({at.x} {at.y}) rotate({(at.r * 180) / Math.PI}) scale({at.k})"><rect x={-it.half[0]} y={-it.half[1]} width={it.half[0] * 2} height={it.half[1] * 2} />{#each it.lines as l (l)}<path d={l} />{/each}</g>
      <rect class="veil" width="600" height="900" />
      {#each traced as l, i (i)}<path class="traced" d={l} />{/each}{#if live}<path class="traced" d={live} />{/if}
      {#if way === 'finger'}<circle class="grip" cx={corner[0]} cy={corner[1]} r={9 * u} />{/if}
    </svg>
  </div>
  <div class="side"><Card title={it.name}><p role="status">{saw}</p><p>Turned {Math.round((at.r * 180) / Math.PI)}°, {at.k.toFixed(2)} times as large as it was drawn.</p>
    <Button onclick={() => (places[under] = { ...it.at })}>Put it back</Button>{#if view.z > 1}<Button onclick={() => (view = { x: 0, y: 0, z: 1 })}>Whole sheet</Button>{/if}
    <p class="does">Each drawing stays where you put it, also while another lies under the tracing. With a mouse: drag to slide, the wheel to stretch, and Shift with the wheel to turn.</p></Card>
    <p class="ask">The tracing paper lies on the blue figure. A drawing lies under it, the wrong size and a little crooked. Bring the dress to where it is worn and trace a part of it with the pen. Then put the sleeve under, then the collar. Two ways to say which you mean. <b>By what is in hand:</b> with the hand tool, fingers slide, turn and stretch the drawing; with the pen, two fingers move the sheet. <b>By how many fingers:</b> one finger slides the drawing, two always move the sheet, and the pin at its corner turns and stretches it. <b>What I want to know:</b> which one can you do without thinking; does the turning feel right; and does your resting hand ever push the drawing?</p></div>
</div>

<style>
  .ask { margin: 0; padding: 0 4px; line-height: 1.4 } .row { display: flex; flex-wrap: wrap; gap: 8px 14px; align-items: center; margin: 10px 0 } .does { color: var(--soft); font-size: var(--text-small) } p { margin: 0 }
  .two { display: flex; gap: 14px; align-items: flex-start } .sheet { position: relative; flex: 0 1 calc(max(420px, min(100dvh - 140px, 960px)) * 2 / 3); aspect-ratio: 2 / 3; background: var(--paper); box-shadow: var(--lift); overflow: hidden; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none } .side { flex: 1 1 270px; max-width: 420px; display: grid; gap: 12px } .roll { flex: none }
  svg { display: block; width: 100%; height: 100%; transform-origin: 0 0 } path { fill: none; stroke-linecap: round; stroke-linejoin: round; vector-effect: non-scaling-stroke }
  .figure { stroke: var(--guide); stroke-width: 1.6 } .drawing path { stroke: #1c2547; stroke-width: 3 } .drawing rect { fill: rgb(255 253 240 / .35); stroke: none; vector-effect: non-scaling-stroke } .drawing.held rect { stroke: var(--pin); stroke-width: 1.5; stroke-dasharray: 5 5 }
  .veil { fill: var(--paper); opacity: .38; pointer-events: none } .traced { fill: var(--seam); stroke: none } .grip { fill: var(--pin); stroke: var(--paper); stroke-width: 2; vector-effect: non-scaling-stroke }
  @media (max-width: 760px) { .two { flex-wrap: wrap } .sheet { flex: 1 1 70% } .side { flex: 1 1 100% } }
</style>
