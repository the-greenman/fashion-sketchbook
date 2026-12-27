<script lang="ts">
  import type { Pt } from '../core/geom.ts'
  import { drag, gripAt, type Grip } from '../core/register.ts'
  import Button from '../ui/Button.svelte'
  import Segments from '../ui/Segments.svelte'
  import Dots from './Dots.svelte'
  import type { PhotoImport, PhotoTool } from './photo-import.svelte.ts'
  import type { Joints } from '../core/register.ts'
  /** Stand the figure under the drawing, choose the garments, lift them off. */
  let { photo: f, body, onclose, ondone }: { photo: PhotoImport; body: { outline: Pt[]; joints: Joints }; onclose: () => void; ondone: () => void } = $props()
  let svg: SVGSVGElement, holder: HTMLElement
  let line = $state<Pt[]>([]), grab = $state<Grip>(), from: Pt | undefined, lifting = $state(false)
  const TOOLS: { id: PhotoTool; name: string }[] = [{ id: 'choose', name: 'Choose' }, { id: 'cut', name: 'Cut' }, { id: 'trace', name: 'Trace' }]
  const HINT = { choose: 'Tap the garments you want. Drag the dots until the blue figure stands under your drawing.', cut: 'Draw a line to part a garment from hair, hats or tights.', trace: 'Draw round a garment the photo is too faint to show.' }
  const show = $derived(f.tool === 'choose' && f.chosen.length > 0)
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
    if (line.length) f.line(line); else if (!grab && from) f.tap(at(e))
    line = []; grab = undefined; from = undefined
  }
</script>

<section aria-label="Photo of a notebook page">
  <p>{HINT[f.tool]}</p>
  <div class="photo" bind:this={holder} style:aspect-ratio="{f.w} / {f.h}">
    <svg bind:this={svg} viewBox="0 0 {f.w} {f.h}" role="application" aria-label="Garments found on the page" onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up}>
      {#each f.regions as r, i (i)}<path class={{ region: true, on: f.chosen.includes(i) }} d={d(r.outline)} />{/each}
      {#if show}<Dots joints={f.joints} h={f.h} {body} />{/if}
      {#if line.length}<path class="line" d={d(line, f.tool === 'trace')} />{/if}
    </svg>
  </div>
  <footer>
    <Segments label="Photo tools" options={TOOLS} value={f.tool} onpick={(t) => (f.tool = t)} />
    <span><Button onclick={onclose}>Cancel</Button>
    <Button main disabled={!f.chosen.length || lifting} onclick={() => { lifting = true; setTimeout(ondone, 30) }}>{lifting ? 'Lifting' : f.chosen.length > 1 ? `Lift ${f.chosen.length} pieces` : 'Lift onto a page'}</Button></span>
  </footer>
  {#if show}<small>Big dots move and stretch the whole figure.</small>{/if}
</section>

<style>
  section { position: absolute; inset: 0; z-index: 3; display: grid; grid-template-rows: auto minmax(0, 1fr) auto auto; justify-items: center; gap: 10px; padding: 12px; background: var(--mat); color: var(--on-mat) }
  p, small { margin: 0; text-align: center; font-size: var(--text) }
  .photo { position: relative; height: 100%; max-width: 100%; box-shadow: var(--lift) }
  .photo :global(canvas) { position: absolute; inset: 0; width: 100%; height: 100% }
  svg { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: none; cursor: crosshair }
  .region { fill: transparent; stroke: var(--mat); stroke-width: 3; stroke-dasharray: 9 7 }
  .region.on { stroke: var(--pin); stroke-width: 5; stroke-dasharray: none }
  .line { fill: none; stroke: var(--pin); stroke-width: 5; stroke-dasharray: 12 8 }
  footer { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; color: var(--ink) } footer span { display: flex; gap: 8px }
</style>
