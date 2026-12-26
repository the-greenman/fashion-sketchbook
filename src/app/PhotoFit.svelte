<script lang="ts">
  import type { Pt } from '../core/geom.ts'
  import type { Joint } from '../core/register.ts'
  import Button from '../ui/Button.svelte'
  import Segments from '../ui/Segments.svelte'
  import type { PhotoImport, PhotoTool } from './photo-import.svelte.ts'
  /** Stand the figure under the drawing, choose the garments, lift them off. */
  let { photo: f, onclose, ondone }: { photo: PhotoImport; onclose: () => void; ondone: () => void } = $props()
  let svg: SVGSVGElement, holder: HTMLElement
  let line = $state<Pt[]>([]), grab = $state<Joint | 'all' | 'stretch'>(), from: Pt | undefined, lifting = $state(false)
  const TOOLS: { id: PhotoTool; name: string }[] = [{ id: 'choose', name: 'Choose' }, { id: 'cut', name: 'Cut' }, { id: 'trace', name: 'Trace' }]
  const HINT = { choose: 'Tap the garments you want. Drag the dots onto the drawn figure’s joints.', cut: 'Draw a line to part a garment from hair, hats or tights.', trace: 'Draw round a garment the photo is too faint to show.' }
  const LIMBS: [Joint, Joint][] = [['neck', 'shoulder_l'], ['neck', 'shoulder_r'], ['shoulder_l', 'elbow_l'], ['elbow_l', 'wrist_l'], ['shoulder_r', 'elbow_r'], ['elbow_r', 'wrist_r'], ['shoulder_l', 'hip_l'], ['shoulder_r', 'hip_r'], ['hip_l', 'hip_r'], ['hip_l', 'knee_l'], ['knee_l', 'ankle_l'], ['hip_r', 'knee_r'], ['knee_r', 'ankle_r']]
  const show = $derived(f.tool === 'choose' && f.chosen.length > 0)
  const foot = $derived(f.joints && ([(f.joints.ankle_l[0] + f.joints.ankle_r[0]) / 2, (f.joints.ankle_l[1] + f.joints.ankle_r[1]) / 2 + f.h * 0.045] as Pt))
  const d = (p: Pt[], close = true) => p.map((q, i) => (i ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join('') + (close ? 'Z' : '')
  $effect(() => { holder.prepend(f.flat) })

  const at = (e: PointerEvent): Pt => { const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM()!.inverse()); return [p.x, p.y] }
  function down(e: PointerEvent) {
    svg.setPointerCapture(e.pointerId); const p = at(e); from = p
    if (f.tool !== 'choose') { line = [p]; return }
    if (!show) return
    const near = Object.entries(f.joints).map(([k, q]) => ({ k: k as Joint, d: Math.hypot(q[0] - p[0], q[1] - p[1]) })).sort((a, b) => a.d - b.d)[0], reach = f.h * 0.03
    grab = Math.hypot(foot[0] - p[0], foot[1] - p[1]) < reach ? 'stretch' : near.d < reach ? (near.k === 'neck' ? 'all' : near.k) : undefined
  }
  function move(e: PointerEvent) {
    if (!from) return; const p = at(e)
    if (line.length) line = [...line, p]
    else if (grab === 'stretch') f.stretch([p[0], p[1] - f.h * 0.045])
    else if (grab) f.nudge(grab === 'all' ? 'neck' : grab, p, grab === 'all')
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
      {#if show}
        {#each LIMBS as [a, b] (a + b)}<path class="limb" d={d([f.joints[a], f.joints[b]], false)} />{/each}
        <path class="limb" d={d([[(f.joints.ankle_l[0] + f.joints.ankle_r[0]) / 2, (f.joints.ankle_l[1] + f.joints.ankle_r[1]) / 2], foot], false)} />
        {#each Object.entries(f.joints) as [k, p] (k)}<circle class={{ big: k === 'neck' }} cx={p[0]} cy={p[1]} r={k === 'neck' ? f.h * 0.017 : f.h * 0.0095} />{/each}
        <circle class="big" cx={foot[0]} cy={foot[1]} r={f.h * 0.017} />
      {/if}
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
  .limb { fill: none; stroke: var(--mat); stroke-width: 3; opacity: .75 }
  circle { fill: var(--paper); stroke: var(--mat); stroke-width: 4 } circle.big { fill: var(--pin); stroke: var(--paper) }
  .line { fill: none; stroke: var(--pin); stroke-width: 5; stroke-dasharray: 12 8 }
  footer { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; color: var(--ink) } footer span { display: flex; gap: 8px }
</style>
