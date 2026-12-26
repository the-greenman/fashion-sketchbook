<script lang="ts">
  import { Touches, type Move, type Point } from '../core/touch.ts'
  import { Stroke, sheet } from '../stage/ink.ts'
  import Button from '../ui/Button.svelte'
  /** A loose sheet for trying the pen and finger rules. It draws, and says what it saw. */
  const W = 840, H = 560, SKIRT = 'M330 130 L510 130 L620 440 Q420 480 220 440 Z', KINDS = [['line', 'Pen or mouse drew'], ['tap', 'One finger chose'], ['undo', 'Two fingers undid'], ['redo', 'Three fingers redid'], ['move', 'Two fingers moved the page'], ['palm', 'Your palm was ignored'], ['hold', 'A finger held while the pen drew']] as const
  type Seen = (typeof KINDS)[number][0]
  let el: HTMLCanvasElement, box: HTMLElement
  let seen = $state<Partial<Record<Seen, true>>>({}), last = $state('Draw something, then try your fingers.'), chosen = $state(false), view = $state({ x: 0, y: 0, k: 1 })
  let done = $state.raw<HTMLCanvasElement[]>([]), undone = $state.raw<HTMLCanvasElement[]>([]), stroke: Stroke | undefined
  const hands = new Touches()
  const saw = (k: Seen, text: string = KINDS.find((x) => x[0] === k)![1]) => { seen[k] = true; last = `${text}.` }
  const point = (e: PointerEvent): Point => ({ id: e.pointerId, type: e.pointerType === 'pen' ? 'pen' : e.pointerType === 'touch' ? 'touch' : 'mouse', x: e.clientX, y: e.clientY, t: e.timeStamp })
  const spot = (e: PointerEvent): [number, number] => { const r = el.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H] }
  function paint(c?: HTMLCanvasElement) { const g = el.getContext('2d')!; g.clearRect(0, 0, W, H); if (c) g.drawImage(c, 0, 0) }
  function back() { if (!done.length) return; undone = [...undone, done.at(-1)!]; done = done.slice(0, -1); paint(done.at(-1)) }
  function forth() { if (!undone.length) return; done = [...done, undone.at(-1)!]; undone = undone.slice(0, -1); paint(done.at(-1)) }
  function down(e: PointerEvent) {
    box.setPointerCapture(e.pointerId); const held = hands.held, r = hands.down(point(e))
    if (r === 'draw') { stroke = new Stroke(done.at(-1) ?? sheet(undefined, W, H), { kind: 'pen', color: '#24305e', size: 7 }, e.pointerType === 'pen', false); stroke.add([...spot(e), e.pressure || 0.5]); if (held) saw('hold') }
    if (r === 'stop') { stroke = undefined; paint(done.at(-1)) }
    if (r === 'palm') saw('palm')
  }
  function move(e: PointerEvent) {
    const r = hands.move(point(e)); if (!r) return
    if (r !== 'draw') { glide(r); return }
    for (const c of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) stroke?.add([...spot(c), c.pressure || 0.5])
    paint(stroke?.result)
  }
  function glide({ by, zoom, at }: Move) {
    const r = box.getBoundingClientRect(), k = Math.min(4, Math.max(1, view.k * zoom)), q = k / view.k, x = at[0] - r.left, y = at[1] - r.top
    view = { k, x: x - (x - view.x - by[0]) * q, y: y - (y - view.y - by[1]) * q }; saw('move')
  }
  function up(e: PointerEvent) {
    const r = hands.up(point(e)); if (!r) return
    if (r === 'line') { if (!stroke) return; stroke.add([...spot(e), 0.5], true); done = [...done.slice(-20), stroke.result]; undone = []; paint(stroke.result); stroke = undefined; if (last !== 'A finger held while the pen drew.') saw('line', e.pointerType === 'touch' ? 'No pen yet, so your finger drew' : 'Pen or mouse drew') }
    if (r === 'undo') { back(); saw('undo') }
    if (r === 'redo') { forth(); saw('redo') }
    if (r === 'tap') { const [x, y] = spot(e); chosen = !chosen && el.getContext('2d')!.isPointInPath(new Path2D(SKIRT), x, y); saw('tap', chosen ? 'One finger chose the skirt' : 'One finger let go of it') }
  }
</script>

<div class="try">
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="leaf pad" bind:this={box} onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={(e) => { hands.up(point(e)); stroke = undefined; paint(done.at(-1)) }}>
    <div style:transform="translate({view.x}px, {view.y}px) scale({view.k})">
      <svg viewBox="0 0 {W} {H}" aria-hidden="true"><path class={{ chosen }} d={SKIRT} /></svg>
      <canvas bind:this={el} width={W} height={H} aria-label="Practice sheet"></canvas>
    </div>
  </div>
  <div class="saw">
    <p role="status">{last}</p>
    <ul>{#each KINDS as [id, text] (id)}<li class={{ yes: seen[id] }}>{text}{#if seen[id]}<span class="hide"> (seen)</span>{/if}</li>{/each}</ul>
    <div class="row"><Button disabled={!done.length} onclick={back}>Undo</Button><Button disabled={!undone.length} onclick={forth}>Redo</Button><Button onclick={() => { done = []; undone = []; view = { x: 0, y: 0, k: 1 }; paint() }}>Clear</Button></div>
  </div>
</div>

<style>
  .try { display: grid; grid-template-columns: minmax(0, 3fr) minmax(220px, 1.4fr); gap: 28px; align-items: start } @media (max-width: 760px) { .try { grid-template-columns: minmax(0, 1fr) } }
  .pad { position: relative; overflow: hidden; aspect-ratio: 3 / 2; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; cursor: crosshair } .pad > div { position: absolute; inset: 0; transform-origin: 0 0 }
  canvas, svg { position: absolute; inset: 0; width: 100%; height: 100% }
  path { fill: #e4ecfb; stroke: #6f86c9; stroke-width: 2.5 } path.chosen { stroke: var(--pin); stroke-width: 5; stroke-dasharray: 12 9 }
  .saw p { margin: 0 0 10px; min-height: 2.6em; font: 500 20px/1.3 var(--hand) } ul { margin: 0 0 16px; padding: 0; list-style: none } li { position: relative; padding: 5px 0 5px 26px; color: var(--soft) }
  li::before { content: ''; position: absolute; left: 2px; top: 9px; width: 13px; height: 13px; border-radius: 50%; border: 1.5px solid var(--soft) } li.yes { color: var(--ink) } li.yes::before { border: 0; background: var(--pin-head) }
  .row { display: flex; flex-wrap: wrap; gap: 8px } .hide { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%) }
</style>
