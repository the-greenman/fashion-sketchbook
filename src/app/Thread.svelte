<script lang="ts">
  import { pull, redraw, type Edge } from '../core/edge.ts'
  import type { Pt } from '../core/geom.ts'
  /** The edge of a garment, inside a drawing `w` by `h`: move its pins, or draw a stretch of it again. What a new stretch does is up to whoever holds the edge. */
  let { edge = $bindable(), w, h, u = 500, onstretch }: { edge: Edge; w: number; h: number; /** drawing units in one unit of the edge */ u?: number; onstretch: (drawn: Pt[], next?: Edge) => void } = $props()
  let g: SVGGElement, held = $state(-1), drawn = $state<Pt[]>([])
  const d = (l: Pt[], shut = '') => 'M' + l.map((p) => `${(p[0] * u).toFixed(1)} ${(p[1] * u).toFixed(1)}`).join('L') + shut
  const at = (e: PointerEvent): Pt => { const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(g.getScreenCTM()!.inverse()); return [p.x / u, p.y / u] }
  /** A finger may land anywhere near a pin. The pen has to land on it: beside it, it draws a line that begins at that pin. */
  function down(e: PointerEvent, pin = -1) { e.stopPropagation(); const p = at(e), q = edge.line[edge.pins[pin]]; if (q && e.pointerType !== 'touch' && Math.hypot(p[0] - q[0], p[1] - q[1]) * u > w / 55) pin = -1; g.setPointerCapture(e.pointerId); held = pin; drawn = pin < 0 ? [at(e)] : [] }
  function move(e: PointerEvent) { if (held >= 0) edge = pull(edge, held, at(e)); else if (drawn.length) drawn.push(at(e)) }
  function up() { if (drawn.length > 1) { const l = $state.snapshot(drawn) as Pt[]; onstretch(l, redraw(edge, l)) } held = -1; drawn = [] }
  function nudge(e: KeyboardEvent, i: number) { const t = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, Pt>)[e.key]; if (!t) return; e.preventDefault(); const p = edge.line[edge.pins[i]]; edge = pull(edge, i, [p[0] + t[0] * 0.012, p[1] + t[1] * 0.012]) }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<g bind:this={g} onpointerdown={(e) => down(e)} onpointermove={move} onpointerup={up} onpointercancel={() => { held = -1; drawn = [] }}>
  <rect width={w} height={h} fill="transparent" /><path class="halo" d={d(edge.line, 'Z')} /><path class="thread" d={d(edge.line, 'Z')} />
  {#if drawn.length > 1}<path class="drawn" d={d(drawn)} />{/if}
  {#each edge.pins as p, i (i)}<!-- svelte-ignore a11y_no_noninteractive_tabindex --><g class="hold" role="button" tabindex="0" aria-label="Pin {i + 1} of {edge.pins.length}" onpointerdown={(e) => down(e, i)} onkeydown={(e) => nudge(e, i)}><circle class="touch" cx={edge.line[p][0] * u} cy={edge.line[p][1] * u} r={w / 28} /><circle class="head" cx={edge.line[p][0] * u} cy={edge.line[p][1] * u} r={w / 66} /></g>{/each}
</g>

<style>
  g { touch-action: none; cursor: crosshair; outline: none } path { fill: none; stroke-linejoin: round; stroke-linecap: round; vector-effect: non-scaling-stroke } .halo { stroke: var(--paper); stroke-width: 5 } .thread { stroke: var(--guide); stroke-width: 2.4; stroke-dasharray: 7 4 } .drawn { stroke: var(--ink); stroke-width: 3 }
  .hold { cursor: grab } .touch { fill: transparent } .head { fill: var(--guide); stroke: var(--paper); stroke-width: 2; vector-effect: non-scaling-stroke } .hold:focus-visible .touch { stroke: var(--pin); stroke-width: 3 }
</style>
