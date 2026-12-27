<script lang="ts">
  import type { Pt } from '../core/geom.ts'
  import { drag, gripAt, type Grip } from '../core/register.ts'
  import { INK_H, INK_W } from '../stage/ink.ts'
  import Dots from './Dots.svelte'
  import type { Studio } from './studio.svelte.ts'
  /** Lies on the page: the joints of the figure somebody drew on. */
  let { studio: s }: { studio: Studio } = $props()
  let svg: SVGSVGElement, grip: Grip | undefined
  const at = (e: PointerEvent): Pt => { const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM()!.inverse()); return [p.x, p.y] }
  function down(e: PointerEvent) { svg.setPointerCapture(e.pointerId); grip = gripAt(s.fitting!.joints, INK_H, at(e)) }
  function move(e: PointerEvent) { if (grip) s.fitting = { ...s.fitting!, joints: drag(s.fitting!.joints, INK_H, grip, at(e)) } }
</script>

<svg bind:this={svg} viewBox="0 0 {INK_W} {INK_H}" role="application" aria-label="The joints in your drawing" onpointerdown={down} onpointermove={move} onpointerup={() => (grip = undefined)} onpointercancel={() => (grip = undefined)}><Dots joints={s.fitting!.joints} h={INK_H} body={s.still} /></svg>

<style>svg { display: block; width: 100%; height: 100%; overflow: visible; touch-action: none; cursor: grab }</style>
