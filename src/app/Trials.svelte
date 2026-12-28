<script lang="ts">
  /** Tests only: three things to try on a tablet before any of them is built. Nothing here is kept, and the sketchbook does not use this file. */
  import Eraser from '@lucide/svelte/icons/eraser'
  import Pen from '@lucide/svelte/icons/pen'
  import Pin from '@lucide/svelte/icons/pin'
  import { dist, type Pt } from '../core/geom.ts'
  import { CUT, kindName, makingsFor, type Kind } from '../core/kind.ts'
  import Paints from '../ui/Paints.svelte'
  import { CRAYONS } from './crayons.ts'
  import Bar from '../ui/Bar.svelte'
  import Button from '../ui/Button.svelte'
  import Card from '../ui/Card.svelte'
  import Segments from '../ui/Segments.svelte'
  import Tag from '../ui/Tag.svelte'
  import Tool from '../ui/Tool.svelte'
  import Thread from './Thread.svelte'

  const TRIALS = [{ id: 'page', name: 'Only the page' }, { id: 'thread', name: 'A cleaner thread' }, { id: 'makings', name: 'Makings' }] as const
  let trial = $state<(typeof TRIALS)[number]['id']>('page')

  // --- two fingers on a sheet: pull it larger, move it about
  class Zoom {
    z = $state(1); x = $state(0); y = $state(0); private at = new Map<number, Pt>(); private box?: HTMLElement
    get style() { return `transform:translate(${this.x}px,${this.y}px) scale(${this.z});transform-origin:0 0` }
    private in(e: PointerEvent): Pt { const r = this.box!.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] }
    private by(k: number, c0: Pt, c1: Pt) { const z = Math.max(1, Math.min(5, this.z * k)), q = z / this.z; this.x = c1[0] - (c0[0] - this.x) * q; this.y = c1[1] - (c0[1] - this.y) * q; this.z = z; if (z === 1) this.x = this.y = 0 }
    /** true while the fingers have the sheet, so the pen should leave it alone */
    get busy() { return this.at.size > 1 }
    down(e: PointerEvent, box: HTMLElement) { this.box = box; if (e.pointerType === 'touch') this.at.set(e.pointerId, this.in(e)) }
    /** `one`: a single finger moves the sheet too */
    move(e: PointerEvent, one = false) {
      const was = this.at.get(e.pointerId); if (!was) return false; const now = this.in(e)
      if (this.at.size === 1) { this.at.set(e.pointerId, now); if (one && this.z > 1) this.by(1, was, now); return one }
      const other = [...this.at].find(([k]) => k !== e.pointerId)![1], mid = (a: Pt): Pt => [(a[0] + other[0]) / 2, (a[1] + other[1]) / 2]
      this.by(dist(now, other) / Math.max(1, dist(was, other)), mid(was), mid(now)); this.at.set(e.pointerId, now); return true
    }
    up(e: PointerEvent) { this.at.delete(e.pointerId) }
    wheel(e: WheelEvent, box: HTMLElement) { e.preventDefault(); this.box = box; const r = box.getBoundingClientRect(), c: Pt = [e.clientX - r.left, e.clientY - r.top]; if (e.ctrlKey) this.by(Math.exp(-e.deltaY / 300), c, c); else if (this.z > 1) this.by(1, c, [c[0] - e.deltaX, c[1] - e.deltaY]) }
    whole() { this.z = 1; this.x = this.y = 0 }
  }

  // --- 1. only the page
  let W = $state(1000), H = $state(700), laid = $state(false), color = $state(CRAYONS[0][1]), used = $state<string[]>([CRAYONS[0][1], CRAYONS[3][1], CRAYONS[9][1]]), finger = $state<'draws' | 'moves'>('draws'), tool = $state<'pen' | 'eraser'>('pen'), rolled = $state(false)
  const zp = new Zoom(), out = $derived(laid || zp.z > 1), pick = (c: string) => { color = c; used = [c, ...used.filter((x) => x !== c)].slice(0, 5) }; let paper = $state<HTMLCanvasElement>(), sheetBox = $state<HTMLElement>(), last: Pt | undefined
  const rect = $derived.by(() => { const x0 = out ? 84 : Math.min(250, W * 0.24), x1 = W - (out ? 10 : Math.min(290, W * 0.28)), y0 = out ? 10 : 58, y1 = H - (out ? 10 : 22), w = Math.max(60, Math.min(x1 - x0, ((y1 - y0) * 2) / 3)); return { x: (x0 + x1 - w) / 2, y: (y0 + y1 - w * 1.5) / 2, w, h: w * 1.5 } })
  const onPaper = (e: PointerEvent): Pt => { const r = paper!.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * paper!.width, ((e.clientY - r.top) / r.height) * paper!.height] }
  function pdown(e: PointerEvent) { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); zp.down(e, sheetBox!); if (zp.busy || (finger === 'moves' && e.pointerType === 'touch')) { last = undefined; return } last = onPaper(e) }
  function pmove(e: PointerEvent) {
    if (zp.move(e, finger === 'moves') || zp.busy) { last = undefined; return } if (!last) return
    const g = paper!.getContext('2d')!, p = onPaper(e); g.globalCompositeOperation = tool === 'eraser' ? 'destination-out' : 'source-over'; g.strokeStyle = color; g.lineWidth = tool === 'eraser' ? 34 : 3 + (e.pressure || 0.5) * 4; g.lineCap = 'round'; g.beginPath(); g.moveTo(...last); g.lineTo(...p); g.stroke(); last = p
  }
  function pup(e: PointerEvent) { zp.up(e); last = undefined }

  // --- 2. a cleaner thread: a drawn dress, and pins that hold one smooth curve
  const CX = 300, mir = ([x, y]: Pt): Pt => [2 * CX - x, y]
  interface P { p: Pt; corner: boolean }
  const cr = (a: Pt, b: Pt, c: Pt, d: Pt, t: number): Pt => [0, 1].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t)) as Pt
  /** the thread of one half, pulled taut: one smooth curve through its pins, breaking only at a corner */
  function taut(h: P[]): Pt[] {
    const l: Pt[] = []
    for (let i = 0; i < h.length - 1; i++) { const a = h[i], b = h[i + 1], p0 = a.corner ? a.p : i === 0 ? mir(b.p) : h[i - 1].p, p3 = b.corner ? b.p : i === h.length - 2 ? mir(a.p) : h[i + 2].p; for (let k = 0; k < 14; k++) l.push(cr(p0, a.p, b.p, p3, k / 14)) }
    return [...l, h.at(-1)!.p]
  }
  const closed = (r: Pt[], l: Pt[] = r) => [...r, ...l.slice(1, -1).toReversed().map(mir)]
  const BASE: P[] = ([[300, 165, 0], [352, 168, 1], [392, 218, 0], [386, 300, 0], [408, 380, 0], [412, 466, 0], [416, 620, 0], [408, 772, 1], [300, 778, 0]] as const).map(([x, y, c]) => ({ p: [x, y], corner: !!c }))
  const wobble = (l: Pt[], a: number): Pt[] => l.map(([x, y], i) => (i === 0 || i === l.length - 1 ? [x, y] : [x + 3.5 * Math.sin(i * 0.83 + a) + 2.5 * Math.sin(i * 0.31 + a * 2), y + 2.5 * Math.sin(i * 0.57 + a * 3)]))
  const DRAWN_R = wobble(taut(BASE), 1), DRAWN = closed(DRAWN_R, wobble(taut(BASE), 2.4))
  /** Pins put where the drawn line turns most: the fewest that hold its shape to within `eps`. */
  function pinsFor(l: Pt[], eps: number): P[] {
    const keep = new Set([0, l.length - 1]), far = (p: Pt, a: Pt, b: Pt) => Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / (dist(a, b) || 1)
    const cut = (a: number, b: number) => { let k = -1, d = eps; for (let i = a + 1; i < b; i++) { const f = far(l[i], l[a], l[b]); if (f > d) { d = f; k = i } } if (k > 0) { keep.add(k); cut(a, k); cut(k, b) } }
    cut(0, l.length - 1); const at = [...keep].sort((a, b) => a - b)
    return at.map((i, n) => { const a = l[at[n - 1] ?? i], b = l[at[n + 1] ?? i], turn = n && n < at.length - 1 ? Math.abs(Math.atan2(b[1] - l[i][1], b[0] - l[i][0]) - Math.atan2(l[i][1] - a[1], l[i][0] - a[0])) : 0; return { p: [n === 0 || n === at.length - 1 ? CX : l[i][0], l[i][1]] as Pt, corner: Math.min(turn, 2 * Math.PI - turn) > 0.8 } })
  }
  let how = $state<'drawn' | 'taut'>('taut'), many = $state<'few' | 'more'>('few'), pins = $state<P[]>(pinsFor(DRAWN_R, 13)), picked = $state(-1), held = $state(-1), moved = false
  const zt = new Zoom(); let cloth = $state<SVGSVGElement>(), clothBox = $state<HTMLElement>(), cw = $state(400)
  const u = $derived(600 / Math.max(1, cw) / zt.z), half = $derived(how === 'taut' ? taut(pins) : DRAWN_R), line = $derived(how === 'taut' ? closed(half) : DRAWN)
  const shown = $derived(how === 'taut' ? [...pins.map((q) => q.p), ...pins.slice(1, -1).map((q) => mir(q.p))] : pinsFor(DRAWN_R, 13).flatMap((q, i, a) => (i && i < a.length - 1 ? [q.p, mir(q.p)] : [q.p])))
  /** pins that lie under one finger: each is marked, so that one knows to pull the sheet larger */
  const crowded = $derived(pins.map((q, i) => pins.some((o, k) => k !== i && dist(o.p, q.p) < 26 * u)))
  const onCloth = (e: PointerEvent): Pt => { const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(cloth!.getScreenCTM()!.inverse()); return [q.x, q.y] }
  function repin(m: 'few' | 'more') { many = m; pins = pinsFor(DRAWN_R, m === 'few' ? 13 : 6); picked = -1; how = 'taut' }
  function tdown(e: PointerEvent) {
    (e.currentTarget as Element).setPointerCapture(e.pointerId); zt.down(e, clothBox!); if (zt.busy || how !== 'taut') { held = -1; return }
    const p = onCloth(e), side = p[0] < CX ? mir(p) : p, near = pins.map((q, i) => ({ i, d: dist(q.p, side) })).sort((a, b) => a.d - b.d)[0]; moved = false
    if (near.d < 22 * u) { held = near.i; return }
    const k = half.reduce((b, q, i) => (dist(q, side) < dist(half[b], side) ? i : b), 0); if (dist(half[k], side) > 16 * u) { picked = -1; return }
    const after = Math.min(pins.length - 1, Math.floor(k / 14) + 1); pins = [...pins.slice(0, after), { p: half[k], corner: false }, ...pins.slice(after)]; picked = held = after; moved = true // a tap on the thread puts a pin in, already in the hand
  }
  function tmove(e: PointerEvent) { if (zt.move(e) || zt.busy) { held = -1; return } if (held < 0) return; const p = onCloth(e), s = p[0] < CX ? mir(p) : p, end = held === 0 || held === pins.length - 1; moved = true; pins = pins.map((q, i) => (i === held ? { ...q, p: [end ? CX : Math.max(CX + 4, s[0]), s[1]] } : q)) }
  function tup(e: PointerEvent) { zt.up(e); if (held >= 0 && !moved) picked = picked === held ? -1 : held; else if (held >= 0) picked = held; held = -1 }
  const takeOut = () => { if (picked > 0 && picked < pins.length - 1) { pins = pins.filter((_, i) => i !== picked); picked = -1 } }
  const d = (l: Pt[], shut = true) => 'M' + l.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('L') + (shut ? 'Z' : '')

  // --- 3. makings: things said about a garment at its tracing, which the pattern then cuts
  let kind = $state<Kind>('dress'), made = $state<Record<string, string>>({}), high = $state<'knee' | 'thigh'>('knee')
  const fits = $derived(makingsFor(kind)), chosen = (id: string) => (fits.some((m) => m.id === id) ? (made[id] ?? fits.find((m) => m.id === id)!.choices[0].id) : ''), front = $derived(chosen('front')), slit = $derived(chosen('slit') || 'none')
  const CLEAN = taut(BASE), top = BASE[0].p[1], hem = BASE.at(-1)!.p[1], slitTop = $derived(high === 'knee' ? hem - 150 : hem - 290)
  const sideAt = (y: number) => CLEAN.reduce((b, q) => (Math.abs(q[1] - y) < Math.abs(b[1] - y) && q[0] > CX + 60 ? q : b), [CX + 110, 9999] as Pt)
</script>

<main>
  <header><h1>Trials</h1><p><b>Tests.</b> Three things to try on the tablet before any of them is built. Nothing drawn here is kept.</p>
    <Segments big label="Which trial" options={TRIALS} value={trial} onpick={(t) => (trial = t)} /></header>

  {#if trial === 'page'}
    <p class="ask">Sketch on the sheet. Put two fingers on it and pull it larger: the table slides away, and a strip of the colours last used stays by the tools. Whole page brings the table back. (With a mouse: the label Only the page, or the wheel with Ctrl held.) <b>What I want to know:</b> is pulling the page larger enough to say “only the page”; is a strip of the last colours enough of a palette; and should one finger draw or move the page when a pen is in the other hand?</p>
    <div class="row"><Segments label="One finger" options={[{ id: 'draws', name: 'One finger draws' }, { id: 'moves', name: 'One finger moves the page' }]} value={finger} onpick={(f) => (finger = f)} /></div>
    <div class={{ table: true, wood: true, out }} bind:clientWidth={W} bind:clientHeight={H}>
      <div class="roll"><Bar label="Tools"><Tool icon={Pen} label="Pen" on={tool === 'pen'} onclick={() => (tool = 'pen')} /><Tool icon={Eraser} label="Eraser" on={tool === 'eraser'} onclick={() => (tool = 'eraser')} /></Bar></div>
      <div class="trail"><Tag>Outfit 1, sketch{zp.z > 1 ? ` · ${zp.z.toFixed(1)} times as large` : ''}</Tag>{#if out}<Button onclick={() => { zp.whole(); laid = false }}>Whole page</Button>{:else}<Button onclick={() => (laid = true)}>Only the page</Button>{/if}</div>
      {#if out}<div class="mini"><Paints colors={CRAYONS.filter((c) => used.includes(c[1]))} {color} onpick={pick} onfetch={() => {}} /></div>{/if}
      <div class="piles away" aria-hidden="true"><span></span><span></span><span></span></div>
      <div class="slip away"><Card title="Pen" dot={color} bind:rolled><Paints colors={CRAYONS} {color} onpick={pick} onfetch={() => {}} /><p class="does">The slip, the piles and the drawers are what slides off the table.</p></Card></div>
      <div class="chest away" aria-hidden="true"><span>In and out</span><span>Assistant</span><span>Basket</span></div>
      <div class="sheet" bind:this={sheetBox} style="left:{rect.x}px;top:{rect.y}px;width:{rect.w}px;height:{rect.h}px" onwheel={(e) => zp.wheel(e, sheetBox!)}>
        <div class="leaf" style={zp.style}><canvas bind:this={paper} width="1024" height="1536" aria-label="A sheet to sketch on" onpointerdown={pdown} onpointermove={pmove} onpointerup={pup} onpointercancel={pup}></canvas></div>
      </div>
    </div>
  {:else if trial === 'thread'}
    <p class="ask">The grey line is a dress as a pencil draws it: wobbly. <b>As drawn</b> is the thread as it is in the sketchbook now. <b>Pulled taut</b> is one smooth curve held only by its pins. Drag a pin. Tap the thread to put a pin in. Tap a pin to make it a corner or take it out. Two fingers pull the sheet larger. <b>What I want to know:</b> does a taut thread give the control that is missing; are few pins or more the better start; and is a ring enough to say that pins lie on each other?</p>
    <div class="row"><Segments label="The thread" options={[{ id: 'drawn', name: 'As drawn' }, { id: 'taut', name: 'Pulled taut' }]} value={how} onpick={(h) => (how = h)} /><Segments label="Pins to begin with" options={[{ id: 'few', name: 'Few pins' }, { id: 'more', name: 'More pins' }]} value={many} onpick={repin} />{#if zt.z > 1}<Button onclick={() => zt.whole()}>Whole sheet</Button>{/if}</div>
    <div class="table wood two">
      <div class="sheet still" bind:this={clothBox} bind:clientWidth={cw} onwheel={(e) => zt.wheel(e, clothBox!)}>
        <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
        <svg bind:this={cloth} viewBox="0 0 600 900" style={zt.style} role="img" aria-label="A traced dress, its thread and its pins" onpointerdown={tdown} onpointermove={tmove} onpointerup={tup} onpointercancel={tup}>
          <path class="fill" d={d(line)} /><path class="pencil" d={d(DRAWN)} />
          <Thread {line} pins={shown.map((at) => ({ at, free: true }))} {u} hand="pin" />
          {#if how === 'taut'}{#each pins as q, i (i)}{#if crowded[i]}<circle class="mark crowd" cx={q.p[0]} cy={q.p[1]} r={15 * u} />{/if}{#if i === picked}<circle class="mark picked" cx={q.p[0]} cy={q.p[1]} r={12 * u} />{/if}{/each}{/if}
        </svg>
      </div>
      <div class="side">
        {#if how === 'drawn'}<Card title="Pins"><p>As it is now: the thread keeps every wobble of the pencil, and a pin drags a stretch of wobble along with it.</p></Card>
        {:else if picked >= 0}{const q = $derived(pins[picked])}
          <Card yours title="This pin"><Segments flat label="The thread at this pin" options={[{ id: 'curve', name: 'Smooth' }, { id: 'corner', name: 'Corner' }]} value={q.corner ? 'corner' : 'curve'} onpick={(c) => (pins = pins.map((x, i) => (i === picked ? { ...x, corner: c === 'corner' } : x)))} />
            <Button icon={Pin} disabled={picked === 0 || picked === pins.length - 1} onclick={takeOut}>Take this pin out</Button><p class="does">{picked === 0 || picked === pins.length - 1 ? 'The pin on the middle line stays: it only moves up and down.' : 'The thread closes over the gap.'}</p></Card>
        {:else}<Card title="Pins"><p>{pins.length * 2 - 2} pins hold this thread. A square marks a corner. A ring marks pins that lie under one finger: pull the sheet larger to take one.</p><p class="does">Both sides are alike here, so each pin moves its twin.</p></Card>{/if}
      </div>
    </div>
  {:else}
    <p class="ask">Makings are things said about a garment and not drawn. Each is a thing of its own, and each fits some garments only: change what the garment is, and its slip offers other makings. Nothing is cut from them here. <b>What I want to know:</b> is this the right list for each garment, and what is missing?</p>
    <div class="table wood two">
      <div class="sheet still"><svg viewBox="0 0 600 900" role="img" aria-label="A traced dress with its makings marked">
        <path class="fill" d={d(closed(CLEAN))} /><Thread line={closed(CLEAN)} pins={[]} u={1.4} hand="edge" />
        {#if front !== 'closed'}<path class={{ made: true, open: front === 'open' }} d="M{CX} {top}V{hem}" />{/if}
        {#if front === 'buttons'}{#each Array.from({ length: 9 }, (_, i) => top + 26 + i * ((hem - top - 52) / 8)) as y (y)}<circle class="button" cx={CX} cy={y} r="6" />{/each}{/if}
        {#if front === 'zip'}{#each Array.from({ length: 40 }, (_, i) => top + 8 + i * ((hem - top - 16) / 39)) as y (y)}<path class="teeth" d="M{CX - 5} {y}h10" />{/each}{/if}
        {#if slit === 'left' || slit === 'right'}{const s = $derived(sideAt(slitTop)), b = $derived(sideAt(hem - 8)), f = $derived((p: Pt) => (slit === 'left' ? mir(p) : p))}<path class="made open" d={d([f(s), f([b[0] - 26, b[1]])], false)} /><circle class="button" cx={f(s)[0]} cy={s[1]} r="4" />{/if}
        {#if slit === 'back'}<path class="made behind" d="M{CX} {slitTop}V{hem}" /><text x={CX + 12} y={slitTop + 4}>at the back</text>{/if}
      </svg></div>
      <div class="side"><Card yours title="{kindName(kind)} 1: how it is made">
        <Segments flat label="What is it?" options={CUT.map((id) => ({ id, name: kindName(id) }))} value={kind} onpick={(k) => (kind = k)} />
        {#each fits as m (m.id)}<p class="does">{m.name}</p><Segments flat label={m.name} options={m.choices} value={chosen(m.id)} onpick={(c) => (made = { ...made, [m.id]: c })} />{/each}
        {#if slit !== 'none'}<Segments flat label="The slit ends" options={[{ id: 'knee', name: 'At the knee' }, { id: 'thigh', name: 'At the thigh' }]} value={high} onpick={(h) => (high = h)} />{/if}
        <p class="does">Only the front and the slit are marked on this drawing, and the drawing stays a dress whatever it is called. The list of makings and the garments they fit is the real one.</p></Card></div>
    </div>
  {/if}
</main>

<style>
  main { max-width: 1240px; margin: 0 auto; padding: 14px 14px 30px; font-family: var(--print); font-size: var(--text); color: var(--on-mat) }
  header { display: flex; flex-wrap: wrap; gap: 6px 18px; align-items: center } h1 { font-family: var(--hand); font-size: 24px; margin: 0 } header p { margin: 0; flex: 1 1 260px }
  .ask { max-width: 900px; margin: 12px 0 8px; line-height: 1.45 } .row { display: flex; flex-wrap: wrap; gap: 8px 14px; align-items: center; margin: 0 0 10px } .does { color: var(--thread); font-size: var(--text-small) }
  .table { position: relative; height: min(94vh, 900px); min-height: 440px; border-radius: var(--round); overflow: hidden; background: var(--top); touch-action: none; user-select: none; -webkit-user-select: none }
  .table.two { display: flex; gap: 14px; padding: 14px; box-sizing: border-box; overflow: visible; touch-action: auto } .side { flex: 0 0 280px; display: flex; flex-direction: column; gap: 10px }
  .roll { position: absolute; left: 12px; top: 12px; z-index: 3 } .trail { position: absolute; left: 50%; top: 10px; transform: translateX(-50%); z-index: 3; display: flex; gap: 8px; align-items: center; white-space: nowrap }
  .away { transition: transform .35s ease, opacity .35s ease } .out .away { opacity: 0; pointer-events: none }
  .piles { position: absolute; left: 14px; bottom: 16px; display: flex; gap: 10px } .piles span { width: 58px; height: 86px; background: var(--leaf); box-shadow: var(--rest); border-radius: 2px } .out .piles { transform: translateX(-260px) }
  .slip { position: absolute; right: 12px; top: 12px; width: 262px } .out .slip { transform: translateX(300px) }
  .chest { position: absolute; right: 12px; bottom: 12px; width: 262px; display: grid; gap: 4px } .chest span { background: var(--cloth); color: var(--cloth-ink); padding: 9px 12px; border-radius: var(--corner); box-shadow: var(--rest) } .out .chest { transform: translateX(300px) }
  .sheet { position: absolute; background: var(--paper); box-shadow: var(--lift); overflow: hidden; transition: left .35s ease, top .35s ease, width .35s ease, height .35s ease; touch-action: none }
  .sheet.still { position: relative; flex: 1 1 auto; max-width: calc(min(94vh, 900px) * 2 / 3 - 18px); aspect-ratio: 2 / 3; align-self: flex-start; transition: none }
  .leaf { width: 100%; height: 100% } canvas { width: 100%; height: 100%; display: block; touch-action: none; cursor: crosshair }
  .mini { position: absolute; left: 12px; top: 128px; z-index: 3; width: 214px; background: var(--card); box-shadow: var(--rest); border-radius: var(--corner); padding: 4px }
  svg { width: 100%; height: 100%; display: block; touch-action: none }
  .fill { fill: var(--leaf); stroke: none } .pencil { fill: none; stroke: rgb(60 60 70 / .45); stroke-width: 5; stroke-linejoin: round }
  .mark { fill: none; stroke: var(--seam); stroke-width: 1.6; vector-effect: non-scaling-stroke } .mark.crowd { stroke: var(--pin); stroke-dasharray: 3 3 } .mark.picked { stroke: var(--pin); stroke-width: 3 }
  .made { fill: none; stroke: var(--mark); stroke-width: 2; stroke-dasharray: 2 5; stroke-linecap: round } .made.open { stroke-dasharray: none; stroke-width: 3 } .made.behind { stroke: var(--guide); stroke-dasharray: 8 5 }
  .button { fill: var(--paper); stroke: var(--mark); stroke-width: 2 } .teeth { stroke: var(--mark); stroke-width: 1.5 } text { font-family: var(--hand); font-size: 17px; fill: var(--guide) }
  @media (max-width: 760px) { .table.two { flex-direction: column; height: auto } .side { flex: none } .sheet.still { max-width: none; width: 100% } }
</style>
