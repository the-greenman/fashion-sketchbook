<script lang="ts">
  import type { Pt } from '../core/geom.ts'
  /** Everything the sketchbook draws over a drawing, on one white page: always the same dark thread with a white edge, so it shows on any colour. Red only as a pin. */
  const SKIRT = 'M34 24 L66 24 L86 92 Q50 102 14 92 Z'
  let q = $state<Pt[]>([[22, 74], [44, 88], [78, 70]]), held = $state(-1), chosen = $state(1), svg: SVGSVGElement
  const hem = $derived(`M34 24 L66 24 L${q[2]} Q${q[1][0]} ${q[1][1] + 12} ${q[0]} Z`)
  function pull(e: PointerEvent) { if (held < 0) return; const b = svg.getBoundingClientRect(); q[held] = [Math.max(6, Math.min(94, ((e.clientX - b.left) / b.width) * 100)), Math.max(40, Math.min(104, ((e.clientY - b.top) / b.height) * 112))] }
  function nudge(e: KeyboardEvent, i: number) { const d = ({ ArrowLeft: [-2, 0], ArrowRight: [2, 0], ArrowUp: [0, -2], ArrowDown: [0, 2] } as Record<string, Pt>)[e.key]; if (!d) return; e.preventDefault(); chosen = i; q[i] = [q[i][0] + d[0], q[i][1] + d[1]] }
</script>

{#snippet thread(d: string, kind = '')}<path class="halo {kind}" {d} /><path class="thread {kind}" {d} />{/snippet}
<div>
  <figure><svg viewBox="0 0 100 112" role="img" aria-label="A skirt with running stitches round it and a pin"><path class="cloth" d={SKIRT} />{@render thread(SKIRT, 'run')}<circle class="pinned" cx="66" cy="24" r="5" /></svg><figcaption>Chosen: tacked round, and pinned</figcaption></figure>
  <figure><svg viewBox="0 0 100 112" role="img" aria-label="A cut across a skirt"><path class="cloth" d={SKIRT} />{@render thread('M6 60 Q50 48 94 58', 'cut')}<g transform="translate(1 51) scale(.62)" class="snip"><circle cx="6" cy="6" r="3" /><circle cx="6" cy="18" r="3" /><path d="M20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12" /></g></svg><figcaption>Where the scissors go</figcaption></figure>
  <figure><svg viewBox="0 0 100 112" role="img" aria-label="An open line with a ring at each end"><path class="pencil" d="M52 24 L34 24 L14 92 Q50 102 86 92 L70 38" />{@render thread('M52 24 L70 38', 'dots')}<circle class="end" cx="52" cy="24" r="5" /><circle class="end" cx="70" cy="38" r="5" /></svg><figcaption>Open line: join the two ends</figcaption></figure>
  <figure><svg viewBox="0 0 100 112" role="img" aria-label="Sewn sides, open waist and hem"><path class="cloth" d={SKIRT} />{@render thread('M34 24 L14 92', 'stitch')}{@render thread('M66 24 L86 92', 'stitch')}{@render thread('M34 24 L66 24')}{@render thread('M14 92 Q50 102 86 92')}</svg><figcaption>Cross stitches: sewn. A plain edge: open</figcaption></figure>
  <figure><svg bind:this={svg} viewBox="0 0 100 112" role="group" aria-label="A hem to pull into shape" onpointermove={pull} onpointerup={() => (held = -1)} onpointercancel={() => (held = -1)}><path class="cloth" d={SKIRT} />{@render thread(hem)}
    {#each q as p, i (i)}<!-- svelte-ignore a11y_no_noninteractive_tabindex --><g class="pull" role="button" tabindex="0" aria-label="Pull point {i + 1} of 3" onkeydown={(e) => nudge(e, i)} onpointerdown={(e) => { svg.setPointerCapture(e.pointerId); held = chosen = i }}><circle class="touch" cx={p[0]} cy={p[1]} r="15" /><circle class={i === chosen ? 'pinned' : 'end'} cx={p[0]} cy={p[1]} r="5" /></g>{/each}</svg><figcaption>Pull points, on a pattern. Try them</figcaption></figure>
  <figure><svg viewBox="0 0 100 112" role="img" aria-label="Where a crayon would land"><path class="pencil" d="M12 90 Q30 40 52 60" /><circle class="tip" cx="68" cy="46" r="13" /><circle class="tip edge" cx="68" cy="46" r="13" /></svg><figcaption>The mark, before the pen lands</figcaption></figure>
</div>

<style>
  div { display: grid; grid-template-columns: repeat(auto-fit, minmax(118px, 1fr)); gap: 16px 12px; width: 100% } figure { margin: 0; display: grid; gap: 6px; align-content: start; font-size: 14px; line-height: 1.3 }
  svg { display: block; width: 100%; max-width: 170px; background: var(--paper); box-shadow: var(--rest); border-radius: 2px; touch-action: none }
  .cloth { fill: color-mix(in srgb, var(--guide), var(--paper) 45%) } .pencil { fill: none; stroke: var(--guide); stroke-width: 2.4; stroke-linecap: round } .halo, .thread { fill: none; stroke-linejoin: round; stroke-linecap: round }
  .halo { stroke: var(--paper); stroke-width: 4 } .thread { stroke: var(--mark); stroke-width: 1.7 } .run { stroke-dasharray: 5 4.5 } .cut { stroke-dasharray: 3 3.4 } .dots { stroke-dasharray: .1 4 } .thread.stitch { stroke-width: 5; stroke-dasharray: 1.2 4; stroke-linecap: butt } .halo.stitch { stroke-width: 6.5 }
  .pinned { fill: var(--pin); stroke: var(--paper); stroke-width: 1.5 } .end { fill: var(--paper); stroke: var(--mark); stroke-width: 1.7 } .touch { fill: transparent } .pull { cursor: grab } .pull:focus-visible { outline: none } .pull:focus-visible .touch { stroke: var(--pin); stroke-width: 1.5 }
  .tip { fill: var(--pin); opacity: .35; stroke: none } .tip { fill: var(--guide) } .tip.edge { fill: none; opacity: 1; stroke: var(--mark); stroke-width: 1 } .snip { fill: var(--paper); stroke: var(--mark); stroke-width: 2.6; stroke-linecap: round } .snip path { fill: none }
</style>
