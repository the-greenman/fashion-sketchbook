<script lang="ts">
  /** Test L: ten things to point out, by choosing and with the chalk. Nothing here is kept. */
  import { type Pt } from '../core/geom.ts'
  import Button from '../ui/Button.svelte'
  import Card from '../ui/Card.svelte'
  import Segments from '../ui/Segments.svelte'
  import { chalked, choose, same, type Found } from './pointing.ts'
  import Thread from './Thread.svelte'
  import { d, DRESS, SCENE, SEAMS, STAIN, says, TASKS } from './trial-dress.ts'

  type Way = 'choose' | 'chalk'
  const WAYS = [{ id: 'choose', name: 'By choosing' }, { id: 'chalk', name: 'With the chalk' }] as const
  let way = $state<Way>('choose'), n = $state(0), found = $state.raw<Found>(), tried = $state(0), line = $state.raw<Pt[]>([]), pressed = $state(false), box = $state<HTMLElement>(), svg = $state<SVGSVGElement>(), cw = $state(500), button = $state<HTMLElement>()
  let got = $state<Record<Way, { right: boolean; tries: number; secs: number }[]>>({ choose: [], chalk: [] }), from = performance.now(), held = -1
  const u = $derived(600 / cw), task = $derived(TASKS[n]), right = $derived(!!task && same(found, task.is)), over = $derived(n >= TASKS.length)
  const spot = (e: { clientX: number; clientY: number }): Pt => { const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg!.getScreenCTM()!.inverse()); return [q.x, q.y] }
  /** the button too can be pointed at, so it is part of what the chalk knows */
  const scene = () => { const r = button!.getBoundingClientRect(), a = spot({ clientX: r.left, clientY: r.top }), b = spot({ clientX: r.right, clientY: r.bottom }); return { ...SCENE, buttons: [{ id: 'Cut the pattern', box: [a[0], a[1], b[0] - a[0], b[1] - a[1]] as [number, number, number, number] }] } }
  function settle(f?: Found) { found = f; tried++ }
  function down(e: PointerEvent) {
    if (over || right || held >= 0 || (e.target as Element).closest('section')) return; const p = spot(e) // the slip is for pressing, not for pointing at
    if (way === 'choose') { if (!button!.contains(e.target as Node)) settle(choose(SCENE, p, u, found)); return }
    e.preventDefault(); box!.setPointerCapture(e.pointerId); held = e.pointerId; found = undefined; line = [p]
  }
  const move = (e: PointerEvent) => { if (e.pointerId === held) line = [...line, ...(e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]).map(spot)] }
  const up = (e: PointerEvent) => { if (e.pointerId === held) { held = -1; settle(chalked(scene(), line, u)) } }
  function next(ok: boolean) { got[way] = [...got[way], { right: ok, tries: tried, secs: (performance.now() - from) / 1000 }]; n++; fresh() }
  function fresh() { found = undefined; line = []; tried = 0; pressed = false; from = performance.now() }
  function start(w: Way) { way = w; got[w] = []; n = 0; fresh() }
  const sum = (w: Way) => { const l = got[w], ok = l.filter((x) => x.right); return `${ok.length} of ${TASKS.length} said, ${l.reduce((s, x) => s + x.tries, 0)} tries, ${Math.round(l.reduce((s, x) => s + x.secs, 0))} seconds` }
  const missed = (w: Way) => TASKS.filter((_, i) => got[w][i] && !got[w][i].right).map((t) => t.ask.toLowerCase())
  const lit = $derived.by((): Pt[] => { const f = found; if (!f) return []; if (f.what === 'whole') return [...DRESS, DRESS[0]]; if (f.what === 'piece') { const o = SCENE.pieces.find((p) => p.id === f.id)!.outline; return [...o, o[0]] } if (f.what === 'line') return SCENE.lines.find((l) => l.id === f.id)!.line; if (f.what === 'stretch') { const l = SCENE.lines.find((q) => q.id === f.id)!.line; return l.slice(Math.floor(f.from * (l.length - 1)), Math.ceil(f.to * (l.length - 1)) + 1) } return [] })
  const dot = $derived(found?.what === 'pin' ? SCENE.pins.find((p) => p.id === (found as { id: string }).id)!.at : found?.what === 'place' ? found.at : undefined)
</script>

<div class="row"><Segments label="How you point" options={WAYS} value={way} onpick={start} /></div>
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class={{ two: true, chalk: way === 'chalk' }} bind:this={box} onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={() => { held = -1; line = [] }}>
  <div class="sheet" bind:clientWidth={cw}><svg bind:this={svg} viewBox="0 0 600 900" role="img" aria-label="A dress with its pins and seams">
    <path class="fill" d={d(DRESS, true)} />{#each SEAMS as l (l)}<path class="seam" d={d(l)} />{/each}<path class="stain" transform="translate({STAIN[0]} {STAIN[1]})" d="M-9 -3C-6 -11 5 -10 9 -4C13 3 6 10 -1 9C-9 9 -13 4 -9 -3Z" />
    <Thread line={DRESS} pins={SCENE.pins.map((p) => ({ at: p.at, free: true }))} {u} hand="pin" />
    {#if lit.length}<path class="lit" d={d(lit)} />{/if}{#if dot}<circle class="lit" cx={dot[0]} cy={dot[1]} r={17 * u} />{/if}
  </svg></div>
  <div class="side">
    <div class="press" bind:this={button}><Button onclick={() => (pressed = way === 'choose')}>Cut the pattern</Button></div>
    {#if over}<Card title="That was ten"><p>{WAYS.find((w) => w.id === way)!.name}: {sum(way)}.</p>{#if way === 'choose'}<Button main onclick={() => start('chalk')}>Now with the chalk</Button>{:else}<Button onclick={() => start('choose')}>Again from the start</Button>{/if}</Card>
    {:else}<Card yours title={task.ask}><p role="status">{#if pressed}You pressed the button, and the pattern would now be cut.{:else if tried}You mean {says(found)}{right ? '. That is it.' : '. That is not it: try again.'}{:else}Point at it.{/if}</p>
      {#if right}<Button main onclick={() => next(true)}>Next</Button>{:else}<Button onclick={() => next(false)}>There is no way to say it</Button>{/if}<p class="does">{n + 1} of {TASKS.length}</p></Card>{/if}
    {#if got.choose.length === TASKS.length || got.chalk.length === TASKS.length}<Card title="To tell me">{#each WAYS as w (w.id)}{#if got[w.id].length === TASKS.length}<p><b>{w.name}:</b> {sum(w.id)}.{#if missed(w.id).length}{' '}Not said: {missed(w.id).join('; ')}.{/if}</p>{/if}{/each}</Card>{/if}
    <p class="ask">An assistant asks: which one do you mean? Point out ten things, first by choosing, then with the chalk. <b>By choosing:</b> tap a thing, as you do now; tap the same piece again for the whole dress. <b>With the chalk:</b> tap it, draw round it, or draw along it. The slip says what was understood. If there is no way to say it, say so. <b>What I want to know:</b> is choosing enough, or is the chalk worth its place in the roll?</p>
  </div>
  {#if line.length > 1 && svg && box}{const b = $derived(box.getBoundingClientRect())}{const s = $derived(svg.getBoundingClientRect())}<svg class="over" aria-hidden="true"><path d={d(line.map(([x, y]): Pt => [x / u + s.left - b.left, y / u + s.top - b.top]))} /></svg>{/if}
</div>

<style>
  .ask { margin: 0; padding: 0 4px; line-height: 1.4 } .row { display: flex; flex-wrap: wrap; gap: 8px 14px; align-items: center; margin: 10px 0 } .does { color: var(--soft); font-size: var(--text-small) } p { margin: 0 }
  .two { position: relative; display: flex; gap: 14px; align-items: flex-start; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none } .sheet { flex: 0 1 calc(max(420px, min(100dvh - 140px, 940px)) * 2 / 3); aspect-ratio: 2 / 3; background: var(--paper); box-shadow: var(--lift); touch-action: manipulation } .chalk .sheet, .chalk .press { touch-action: none } .chalk .press :global(button) { pointer-events: none }
  .side { flex: 1 1 300px; max-width: 420px; display: grid; gap: 12px } .press { justify-self: start; padding: 14px }
  svg { display: block; width: 100%; height: 100% } path { fill: none; stroke-linejoin: round; stroke-linecap: round; vector-effect: non-scaling-stroke } .fill { fill: var(--leaf) } .seam { stroke: var(--seam); stroke-width: 1.5; stroke-dasharray: 3 4 } .stain { fill: #b98a5a; opacity: .7 }
  .lit { fill: none; stroke: var(--pin); stroke-width: 4; opacity: .8; vector-effect: non-scaling-stroke } .over { position: absolute; inset: 0; pointer-events: none; overflow: visible } .over path { stroke: var(--guide); stroke-width: 7; opacity: .75 }
  @media (max-width: 700px) { .two { flex-direction: column } .sheet { flex: none; width: 100% } .side { flex: none; width: 100% } }
</style>
