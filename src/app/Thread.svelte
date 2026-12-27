<script lang="ts">
  import type { Pt } from '../core/geom.ts'
  /** The edge of a garment, inside an svg: a blue thread, the pins you can move, and crosses where it is sewn down. Only draws. */
  let { line, pins, u = 1 }: { /** closed, in the units of the svg */ line: Pt[]; pins: { at: Pt; free: boolean }[]; /** units in one pixel, so pins stay the size of a pin */ u?: number } = $props()
  const d = $derived('M' + line.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('L') + 'Z')
</script>

<path class="halo" {d} /><path class="thread" {d} />
{#each pins as p, i (i)}{#if p.free}<circle class="head" cx={p.at[0]} cy={p.at[1]} r={6.5 * u} /><circle class="shine" cx={p.at[0] - 2 * u} cy={p.at[1] - 2 * u} r={1.7 * u} />{:else}<path class="knot" d="M{p.at[0] - 3.5 * u} {p.at[1] - 3.5 * u}l{7 * u} {7 * u}m0 {-7 * u}l{-7 * u} {7 * u}" />{/if}{/each}

<style>
  path { fill: none; stroke-linejoin: round; stroke-linecap: round; vector-effect: non-scaling-stroke } .halo { stroke: var(--paper); stroke-width: 5; opacity: .8 } .thread { stroke: var(--seam); stroke-width: 2.2; stroke-dasharray: 9 4 } .knot { stroke: var(--seam); stroke-width: 2.2 }
  .head { fill: var(--seam); stroke: var(--paper); stroke-width: 1.5; vector-effect: non-scaling-stroke } .shine { fill: var(--paper); opacity: .75 }
</style>
