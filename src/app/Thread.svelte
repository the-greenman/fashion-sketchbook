<script lang="ts">
  import type { Pt } from '../core/geom.ts'
  /** The edge of a garment, inside an svg: a blue thread, the pins you can move, and crosses where it is sewn down. Only draws. */
  let { line, pins, u = 1, hand = 'rest' }: { /** closed, in the units of the svg */ line: Pt[]; pins: { at: Pt; free: boolean }[]; /** units in one pixel, so pins stay the size of a pin */ u?: number; /** what is in hand: the pins tool brings out the pins, the edge tool the thread, and with anything else both lie quiet */ hand?: 'pin' | 'edge' | 'rest' } = $props()
  const d = $derived('M' + line.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('L') + 'Z')
</script>

<g class={hand}><path class="halo" {d} /><path class="thread" {d} />
{#each hand === 'rest' ? [] : pins as p, i (i)}{#if p.free}<circle class="head" cx={p.at[0]} cy={p.at[1]} r={(hand === 'pin' ? 7.5 : 3) * u} />{#if hand === 'pin'}<circle class="shine" cx={p.at[0] - 2.3 * u} cy={p.at[1] - 2.3 * u} r={1.9 * u} />{/if}{:else}<path class="knot" d="M{p.at[0] - 3.5 * u} {p.at[1] - 3.5 * u}l{7 * u} {7 * u}m0 {-7 * u}l{-7 * u} {7 * u}" />{/if}{/each}</g>

<style>
  path { fill: none; stroke-linejoin: round; stroke-linecap: round; vector-effect: non-scaling-stroke } .halo { stroke: var(--paper); stroke-width: 5; opacity: .8 } .thread { stroke: var(--seam); stroke-width: 2.2; stroke-dasharray: 9 4 } .knot { stroke: var(--seam); stroke-width: 2.2 }
  .rest .thread { stroke-width: 1.6; opacity: .7 } .rest .halo { opacity: .4 } .edge .thread { stroke-width: 3.2 } .edge .knot { opacity: .5 }
  .head { fill: var(--seam); stroke: var(--paper); stroke-width: 1.5; vector-effect: non-scaling-stroke } .shine { fill: var(--paper); opacity: .75 }
</style>
