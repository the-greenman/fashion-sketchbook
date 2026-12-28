<script lang="ts">
  import type { Pt } from '../core/geom.ts'
  /** The edge of a garment, inside an svg: a blue thread, the pins you can move, and crosses where it is sewn down. Only draws. */
  let { line, pins, marks, u = 1, hand = 'rest' }: { /** what was said about the garment and not drawn, as quiet lines and dots inside the thread */ marks?: { lines: Pt[][]; dots: Pt[] }; /** closed, in the units of the svg */ line: Pt[]; pins: { at: Pt; free: boolean; /** the thread turns sharply here: a square about the pin */ corner?: boolean; /** the pin its slip is about: a ring */ picked?: boolean; /** a note lies on it: a dotted ring, wider than the other */ noted?: boolean }[]; /** units in one pixel, so pins stay the size of a pin */ u?: number; /** what is in hand: the pins tool brings out the pins, the edge tool the thread, and with anything else both lie quiet */ hand?: 'pin' | 'edge' | 'rest' } = $props()
  const d = $derived('M' + line.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('L') + 'Z')
</script>

<g class={hand}><path class="halo" {d} /><path class="thread" {d} />{#each marks?.lines ?? [] as l, i (i)}<path class="said" d={'M' + l.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('L')} />{/each}{#each marks?.dots ?? [] as p, i (i)}<circle class="button" cx={p[0]} cy={p[1]} r={3.2 * u} />{/each}
{#each hand === 'rest' ? [] : pins as p, i (i)}{#if p.free}<circle class="head" cx={p.at[0]} cy={p.at[1]} r={(hand === 'pin' ? 7.5 : 3) * u} />{#if hand === 'pin'}{#if p.corner}<path class="mark" d="M{p.at[0] - 11 * u} {p.at[1] - 11 * u}h{22 * u}v{22 * u}h{-22 * u}Z" />{/if}{#if p.noted}<circle class="halo ring" cx={p.at[0]} cy={p.at[1]} r={17 * u} /><circle class="noted ring" cx={p.at[0]} cy={p.at[1]} r={17 * u} />{/if}{#if p.picked}<circle class="mark picked" cx={p.at[0]} cy={p.at[1]} r={12 * u} />{/if}<circle class="shine" cx={p.at[0] - 2.3 * u} cy={p.at[1] - 2.3 * u} r={1.9 * u} />{/if}{:else}<path class="knot" d="M{p.at[0] - 3.5 * u} {p.at[1] - 3.5 * u}l{7 * u} {7 * u}m0 {-7 * u}l{-7 * u} {7 * u}" />{/if}{/each}</g>

<style>
  path { fill: none; stroke-linejoin: round; stroke-linecap: round; vector-effect: non-scaling-stroke } .halo { stroke: var(--paper); stroke-width: 5; opacity: .8 } .thread { stroke: var(--seam); stroke-width: 2.2; stroke-dasharray: 9 4 } .knot { stroke: var(--seam); stroke-width: 2.2 } .mark { fill: none; stroke: var(--seam); stroke-width: 1.6 } .mark.picked { stroke: var(--pin); stroke-width: 3 }
  .ring { fill: none; vector-effect: non-scaling-stroke } .noted { stroke: var(--mark); stroke-width: 2.4; stroke-linecap: round; stroke-dasharray: .1 5 }
  .said { stroke: var(--seam); stroke-width: 1.3; opacity: .75 } .button { fill: var(--paper); stroke: var(--seam); stroke-width: 1.3; vector-effect: non-scaling-stroke; opacity: .9 }
  .rest .thread { stroke-width: 1.6; opacity: .7 } .rest .halo { opacity: .4 } .edge .thread { stroke-width: 3.2 } .edge .knot { opacity: .5 }
  .head { fill: var(--seam); stroke: var(--paper); stroke-width: 1.5; vector-effect: non-scaling-stroke } .shine { fill: var(--paper); opacity: .75 }
</style>
