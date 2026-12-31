<script lang="ts">
  import type { Pt } from '../core/geom.ts'
  import { drag, gripAt, type Grip } from '../core/register.ts'
  import Button from '../ui/Button.svelte'
  import Fold from '../ui/Fold.svelte'
  import Next from '../ui/Next.svelte'
  import Segments from '../ui/Segments.svelte'
  import Shelf from '../ui/Shelf.svelte'
  import Tag from '../ui/Tag.svelte'
  import Tile from '../ui/Tile.svelte'
  import Dots from './Dots.svelte'
  import type { PhotoImport, PhotoTool } from './photo-import.svelte.ts'
  import type { Joints } from '../core/register.ts'
  /** What was found on a page of paper: every drawing becomes a page here, with the figure stood under it. Or one garment is taken by hand. */
  let { photo: f, body, poses, onclose, ondone }: { photo: PhotoImport; body: { outline: Pt[]; joints: Joints }; poses: { id: string; name: string; image: string }[]; onclose: () => void; ondone: () => void } = $props()
  let svg: SVGSVGElement, holder: HTMLElement
  let line = $state<Pt[]>([]), grab = $state<Grip>(), from: Pt | undefined, lifting = $state(false)
  const TOOLS: { id: PhotoTool; name: string }[] = [{ id: 'choose', name: 'Choose' }, { id: 'cut', name: 'Cut' }, { id: 'trace', name: 'Draw round' }]
  const HELP = { choose: 'Tap a garment to take it, and again to leave it. Take as many as belong together. The two big dots move and stretch the whole figure.', cut: 'For a garment that was found together with hair, a hat or tights.', trace: 'For a garment the photo is too faint to show.' }
  const COUNT = ['No drawing', 'One drawing', 'Two drawings', 'Three drawings', 'Four drawings'], many = (n: number) => COUNT[n] ?? `${n} drawings`
  /** shut, the line leaves you with the plain way: every drawing a page */
  const unfold = (on: boolean) => { if (on || f.found.length) f.byHand(on) }
  const show = $derived(f.whole ? !!f.one?.take : f.tool === 'choose' && f.chosen.length > 0), joints = $derived(f.whole ? f.one?.joints : f.joints)
  /** what the page asks for now: the one next thing */
  const met = $derived(!!f.one?.known && !f.one.said)
  const hint = $derived(f.whole ? (met ? 'It stands as this figure did last time' : f.found.length > 1 ? `${many(f.found.length)} found. How does ${f.now || f.found.some((x) => x.known) ? 'this one' : 'the first'} stand?` : 'How does the figure stand?') : f.tool === 'cut' ? 'Draw a line where they should part, then tap the garment' : f.tool === 'trace' ? (f.regions.length ? 'Draw round the garment' : 'No drawing was found. Draw round yours') : show ? 'Drag the dots until the figure stands under your drawing' : 'Tap the garment you want')
  const d = (p: Pt[], close = true) => p.map((q, i) => (i ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join('') + (close ? 'Z' : '')
  $effect(() => { holder.prepend(f.flat) })

  const at = (e: PointerEvent): Pt => { const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM()!.inverse()); return [p.x, p.y] }
  function down(e: PointerEvent) {
    svg.setPointerCapture(e.pointerId); const p = at(e); from = p
    if (f.whole) { grab = show ? gripAt(joints!, f.h, p) : undefined; return }
    if (f.tool !== 'choose') { line = [p]; return }
    if (!show) return
    grab = gripAt(f.joints, f.h, p)
  }
  function move(e: PointerEvent) {
    if (!from) return; const p = at(e)
    if (line.length) line = [...line, p]
    else if (grab && f.whole) f.dots(grab, p)
    else if (grab) f.joints = drag(f.joints, f.h, grab, p)
  }
  /** the drawing that was tapped, or the one whose side of the page it is */
  function pick([x, y]: Pt) { const gap = (i: number) => { const [a, b, c, d] = f.found[i].drawn.box; return Math.hypot(Math.max(a - x, 0, x - c), Math.max(b - y, 0, y - d)) }; f.now = f.found.reduce((s, _, i) => (gap(i) < gap(s) ? i : s), 0) }
  function up(e: PointerEvent) {
    if (f.whole) { if (!grab && from) pick(at(e)) } else if (line.length > 2) { f.line(line); if (f.tool === 'trace') f.tool = 'choose' } // drawn round, it is chosen, and the figure stands under it
    else if (line.length) { if (f.tool === 'cut') { f.tool = 'choose'; f.tap(at(e)) } } else if (!grab && from) f.tap(at(e))
    line = []; grab = undefined; from = undefined
  }
</script>

<section aria-label="Photo of a notebook page">
  <div class="hold"><div class="photo" bind:this={holder} style:--ratio={f.w / f.h}>
    <div class="tag"><Tag>{hint}</Tag></div>
    <svg bind:this={svg} viewBox="0 0 {f.w} {f.h}" role="application" aria-label="Garments found on the page" onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up}>
      {#if f.whole}{#each f.found as r, i (i)}<path class={{ region: true, on: r.take, now: i === f.now, left: !r.take }} d={r.outlines.map((o) => d(o)).join('')} />{/each}
      {:else}{#each f.regions as r, i (i)}<path class={{ region: true, on: f.chosen.includes(i) }} d={d(r.outline)} />{/each}{/if}
      {#if show && joints}<Dots {joints} h={f.h} {body} />{/if}
      {#if line.length}<path class="line" d={d(line, f.tool === 'trace')} />{/if}
    </svg>
  </div></div>
  <footer><Next back onclick={onclose}>Go back</Next><Next disabled={!(f.whole ? f.taken : f.chosen.length) || lifting} onclick={() => { lifting = true; setTimeout(ondone, 30) }}>{lifting ? 'One moment' : f.whole && f.taken > 1 ? `Make ${f.taken} pages` : f.whole ? 'Make it a page' : 'Put it on a page'}</Next></footer>
  <div class="slip">
    {#if f.whole && f.one}{const s = $derived(f.standing)}
      <Shelf label="Poses" across={4}>{#each poses as p (p.id)}<Tile tall name={p.name} image={p.image} on={f.one.take && s.id === p.id} onclick={() => f.standAs(p.id)} />{/each}</Shelf>
      <div class="row">{#if s.turns}<Button onclick={() => f.turn()}>The other way round</Button>{/if}{#if f.found.length > 1}<Button pressed={!f.one.take} onclick={() => f.leave()}>Leave this one out</Button>{/if}</div>
      <p>{met ? 'Another pose, if that is not how it stands.' : 'The nearest one will do, and it is remembered for the next photo.'} The dots move an arm or a leg, and the two big ones the whole figure.</p>
    {/if}
    <Fold name="Only one garment" holds="By hand" bind:open={() => !f.whole, unfold}><Segments flat label="With the pen or a finger" options={TOOLS} value={f.tool} onpick={(t) => (f.tool = t)} /><p>{HELP[f.tool]}</p></Fold>
  </div>
</section>

<style>
  section { position: absolute; inset: 0; z-index: 3; display: grid; grid-template-rows: minmax(0, 1fr) auto auto; justify-items: center; gap: 12px; padding: 30px 12px 12px; background: var(--mat); color: var(--on-mat) }
  .tag { position: absolute; z-index: 1; top: 0; left: 50%; transform: translate(-50%, -55%); width: max-content; max-width: calc(100vw - 24px); pointer-events: none }
  .slip { width: min(300px, 100%); box-sizing: border-box; max-height: 100%; overflow-y: auto; padding: 12px 14px 0; display: grid; gap: 10px; border-radius: var(--corner); background: var(--grain), var(--card); color: var(--ink); box-shadow: var(--lift) }
  @media (min-width: 760px) { section { grid-template: minmax(0, 1fr) auto / minmax(0, 1fr) 264px } .slip { grid-area: 1 / 2; align-self: start } footer { grid-area: 2 / 1 } } /* where there is room the slip stands on the right, as beside every sheet */
  .hold { container-type: size; width: 100%; height: 100%; display: grid; place-items: center } /* as large as it can be both ways, and never stretched */
  .photo { position: relative; width: min(100cqw, 100cqh * var(--ratio)); aspect-ratio: var(--ratio); box-shadow: var(--lift) }
  .photo :global(canvas) { position: absolute; inset: 0; width: 100%; height: 100% }
  svg { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: none; cursor: crosshair }
  .region { fill: transparent; stroke: var(--mat); stroke-width: 3; stroke-dasharray: 9 7 }
  .region.on { stroke: var(--pin); stroke-width: 5; stroke-dasharray: none }
 .region.left { opacity: .45 } .region.on:not(.now) { stroke-width: 3 }
  .row { display: flex; flex-wrap: wrap; gap: 8px } .row:empty { display: none } .slip > p { margin: 0; font-size: var(--text-small); color: var(--soft) }
  @media (max-width: 759px) { .slip { max-height: 36vh } }
  .line { fill: none; stroke: var(--pin); stroke-width: 5; stroke-dasharray: 12 8 }
  footer { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px }
</style>
