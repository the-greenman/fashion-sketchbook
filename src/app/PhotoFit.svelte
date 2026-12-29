<script lang="ts">
  import { untrack } from 'svelte'
  import type { Pt } from '../core/geom.ts'
  import { drag, gripAt, type Grip } from '../core/register.ts'
  import Fold from '../ui/Fold.svelte'
  import Next from '../ui/Next.svelte'
  import Segments from '../ui/Segments.svelte'
  import Tag from '../ui/Tag.svelte'
  import Dots from './Dots.svelte'
  import type { PhotoImport, PhotoTool } from './photo-import.svelte.ts'
  import type { Joints } from '../core/register.ts'
  /** Stand the figure under the drawing, choose the garments, lift them off. */
  let { photo: f, body, onclose, ondone }: { photo: PhotoImport; body: { outline: Pt[]; joints: Joints }; onclose: () => void; ondone: () => void } = $props()
  let svg: SVGSVGElement, holder: HTMLElement
  let line = $state<Pt[]>([]), grab = $state<Grip>(), from: Pt | undefined, lifting = $state(false)
  const TOOLS: { id: PhotoTool; name: string }[] = [{ id: 'choose', name: 'Choose' }, { id: 'cut', name: 'Cut' }, { id: 'trace', name: 'Draw round' }]
  const HELP = { choose: 'Tap a garment to take it, and again to leave it. Take as many as belong together. The two big dots move and stretch the whole figure.', cut: 'For a garment that was found together with hair, a hat or tights.', trace: 'For a garment the photo is too faint to show.' }
  const garments = (n: number) => (n === 1 ? 'One garment' : `${n} garments`)
  let fold = $state(untrack(() => !f.regions.length)) // nothing found: the way to say it yourself is already open
  /** shut, the line leaves you with the plain way: tapping */
  const unfold = (on: boolean) => { fold = on; if (!on && f.regions.length) f.tool = 'choose' }
  const show = $derived(f.tool === 'choose' && f.chosen.length > 0)
  /** what the page asks for now: the one next thing */
  const hint = $derived(f.tool === 'cut' ? 'Draw a line where they should part, then tap the garment' : f.tool === 'trace' ? (f.regions.length ? 'Draw round the garment' : 'No garment was found. Draw round yours') : show ? 'Drag the dots until the figure stands under your drawing' : 'Tap the garment you want')
  const d = (p: Pt[], close = true) => p.map((q, i) => (i ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join('') + (close ? 'Z' : '')
  $effect(() => { holder.prepend(f.flat) })

  const at = (e: PointerEvent): Pt => { const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM()!.inverse()); return [p.x, p.y] }
  function down(e: PointerEvent) {
    svg.setPointerCapture(e.pointerId); const p = at(e); from = p
    if (f.tool !== 'choose') { line = [p]; return }
    if (!show) return
    grab = gripAt(f.joints, f.h, p)
  }
  function move(e: PointerEvent) {
    if (!from) return; const p = at(e)
    if (line.length) line = [...line, p]
    else if (grab) f.joints = drag(f.joints, f.h, grab, p)
  }
  function up(e: PointerEvent) {
    if (line.length > 2) { f.line(line); if (f.tool === 'trace') f.tool = 'choose' } // drawn round, it is chosen, and the figure stands under it
    else if (line.length) { if (f.tool === 'cut') { f.tool = 'choose'; f.tap(at(e)) } } else if (!grab && from) f.tap(at(e))
    line = []; grab = undefined; from = undefined
  }
</script>

<section aria-label="Photo of a notebook page">
  <div class="photo" bind:this={holder} style:aspect-ratio="{f.w} / {f.h}">
    <div class="tag"><Tag>{hint}</Tag></div>
    <svg bind:this={svg} viewBox="0 0 {f.w} {f.h}" role="application" aria-label="Garments found on the page" onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up}>
      {#each f.regions as r, i (i)}<path class={{ region: true, on: f.chosen.includes(i) }} d={d(r.outline)} />{/each}
      {#if show}<Dots joints={f.joints} h={f.h} {body} />{/if}
      {#if line.length}<path class="line" d={d(line, f.tool === 'trace')} />{/if}
    </svg>
  </div>
  <footer><Next back onclick={onclose}>Go back</Next><Next disabled={!f.chosen.length || lifting} onclick={() => { lifting = true; setTimeout(ondone, 30) }}>{lifting ? 'One moment' : 'Put it on a page'}</Next></footer>
  <div class="slip"><Fold name="What was found" holds={f.regions.length ? garments(f.regions.length) : 'Nothing'} bind:open={() => fold, unfold}><Segments flat label="With the pen or a finger" options={TOOLS} value={f.tool} onpick={(t) => (f.tool = t)} /><p>{HELP[f.tool]}</p></Fold></div>
</section>

<style>
  section { position: absolute; inset: 0; z-index: 3; display: grid; grid-template-rows: minmax(0, 1fr) auto auto; justify-items: center; gap: 12px; padding: 30px 12px 12px; background: var(--mat); color: var(--on-mat) }
  .tag { position: absolute; z-index: 1; top: 0; left: 50%; transform: translate(-50%, -55%); width: max-content; max-width: calc(100vw - 24px); pointer-events: none }
  .slip { width: min(300px, 100%); box-sizing: border-box; padding: 8px 14px 0; border-radius: var(--corner); background: var(--grain), var(--card); color: var(--ink); box-shadow: var(--lift) }
  @media (min-width: 1000px) { section { grid-template: minmax(0, 1fr) auto / minmax(0, 1fr) 264px } .slip { grid-area: 1 / 2; align-self: start } footer { grid-area: 2 / 1 } } /* where there is room the slip stands on the right, as beside every sheet */
  .photo { position: relative; height: 100%; max-width: 100%; box-shadow: var(--lift) }
  .photo :global(canvas) { position: absolute; inset: 0; width: 100%; height: 100% }
  svg { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: none; cursor: crosshair }
  .region { fill: transparent; stroke: var(--mat); stroke-width: 3; stroke-dasharray: 9 7 }
  .region.on { stroke: var(--pin); stroke-width: 5; stroke-dasharray: none }
  .line { fill: none; stroke: var(--pin); stroke-width: 5; stroke-dasharray: 12 8 }
  footer { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px }
</style>
