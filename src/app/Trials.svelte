<script lang="ts">
  /** Tests only: things to try on a tablet before any of them is built. Nothing here is kept, and the sketchbook does not use this file. */
  import Eraser from '@lucide/svelte/icons/eraser'
  import Pen from '@lucide/svelte/icons/pen'
  import { dist, type Pt } from '../core/geom.ts'
  import Paints from '../ui/Paints.svelte'
  import { CRAYONS } from './crayons.ts'
  import Bar from '../ui/Bar.svelte'
  import Button from '../ui/Button.svelte'
  import Card from '../ui/Card.svelte'
  import Segments from '../ui/Segments.svelte'
  import Tag from '../ui/Tag.svelte'
  import Tool from '../ui/Tool.svelte'
  import TrialBoard from './TrialBoard.svelte'
  import TrialPoint from './TrialPoint.svelte'
  import TrialUnder from './TrialUnder.svelte'

  const TRIALS = [{ id: 'page', name: 'Only the page' }, { id: 'board', name: 'The board' }, { id: 'under', name: 'Under the tracing' }, { id: 'point', name: 'Pointing' }] as const
  let trial = $state<(typeof TRIALS)[number]['id']>('board')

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

  // --- only the page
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
</script>

<main>
  <header><h1>Trials</h1><p><b>Tests.</b> Four things to try on the tablet before any of them is built. Nothing drawn here is kept.</p>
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
  {:else if trial === 'board'}<TrialBoard />{:else if trial === 'under'}<TrialUnder />{:else}<TrialPoint />
  {/if}
</main>

<style>
  main { max-width: 1240px; margin: 0 auto; padding: 14px 14px 30px; font-family: var(--print); font-size: var(--text); color: var(--on-mat) }
  header { display: flex; flex-wrap: wrap; gap: 6px 18px; align-items: center } h1 { font-family: var(--hand); font-size: 24px; margin: 0 } header p { margin: 0; flex: 1 1 260px }
  .ask { max-width: 900px; margin: 12px 0 8px; line-height: 1.45 } .row { display: flex; flex-wrap: wrap; gap: 8px 14px; align-items: center; margin: 0 0 10px } .does { color: var(--thread); font-size: var(--text-small) }
  .table { position: relative; height: min(94vh, 900px); min-height: 440px; border-radius: var(--round); overflow: hidden; background: var(--top); touch-action: none; user-select: none; -webkit-user-select: none }
  .roll { position: absolute; left: 12px; top: 12px; z-index: 3 } .trail { position: absolute; left: 50%; top: 10px; transform: translateX(-50%); z-index: 3; display: flex; gap: 8px; align-items: center; white-space: nowrap }
  .away { transition: transform .35s ease, opacity .35s ease } .out .away { opacity: 0; pointer-events: none }
  .piles { position: absolute; left: 14px; bottom: 16px; display: flex; gap: 10px } .piles span { width: 58px; height: 86px; background: var(--leaf); box-shadow: var(--rest); border-radius: 2px } .out .piles { transform: translateX(-260px) }
  .slip { position: absolute; right: 12px; top: 12px; width: 262px } .out .slip { transform: translateX(300px) }
  .chest { position: absolute; right: 12px; bottom: 12px; width: 262px; display: grid; gap: 4px } .chest span { background: var(--cloth); color: var(--cloth-ink); padding: 9px 12px; border-radius: var(--corner); box-shadow: var(--rest) } .out .chest { transform: translateX(300px) }
  .sheet { position: absolute; background: var(--paper); box-shadow: var(--lift); overflow: hidden; transition: left .35s ease, top .35s ease, width .35s ease, height .35s ease; touch-action: none }
  .leaf { width: 100%; height: 100% } canvas { width: 100%; height: 100%; display: block; touch-action: none; cursor: crosshair }
  .mini { position: absolute; left: 12px; top: 128px; z-index: 3; width: 214px; background: var(--card); box-shadow: var(--rest); border-radius: var(--corner); padding: 4px }
</style>
