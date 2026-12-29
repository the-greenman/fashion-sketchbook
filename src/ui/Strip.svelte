<script lang="ts">
  import Palette from '@lucide/svelte/icons/palette'
  import Paints from './Paints.svelte'
  import Slider from './Slider.svelte'
  import Swatch from './Swatch.svelte'
  import Tool from './Tool.svelte'
  type Paint = readonly [name: string, color: string]
  /** The slip of the tool in hand, made small for beside a page that has the table to itself: the mark as large as it will be, the tape, the colours of this page, and the box with all of them. What takes away has no colours. */
  let { color, size, scale = 1, rubs = false, flat = false, colors, box, fetching = false, onsize, onpick, onfetch }: { color: string; size: number; /** screen pixels to one of `size` */ scale?: number; rubs?: boolean; /** lies down under the page instead of standing beside it */ flat?: boolean; /** the few of this page */ colors: readonly Paint[]; /** all there are */ box: readonly Paint[]; fetching?: boolean; onsize: (v: number) => void; onpick: (color: string) => void; /** left out where there is nothing to fetch from */ onfetch?: () => void } = $props()
  let open = $state(false), me: HTMLElement
</script>

<svelte:window onpointerdown={(e) => { if (open && !me.contains(e.target as Node)) open = false }} />
<div class={{ strip: true, flat }} role="group" aria-label="The mark it makes" bind:this={me}>
  <svg class={{ rubs }} viewBox="-22 -22 44 44" aria-hidden="true"><circle r={Math.max(1, Math.min(21, (size * scale) / 2))} fill={rubs ? undefined : color} /></svg>
  <Slider upright={!flat} bare label="Size" min={2} max={90} value={size} onchange={onsize} />
  {#if !rubs}<div class="few" role="group" aria-label="Colours of this page">{#each colors as [name, c] (c)}<Swatch bare {name} color={c} on={color === c} onclick={() => onpick(c)} />{/each}</div>
    <Tool icon={Palette} label="All the colours" on={open} onclick={() => (open = !open)} />{/if}
  {#if open && !rubs}<div class="all"><Paints colors={box} {color} {fetching} onpick={(c) => { onpick(c); open = false }} onfetch={onfetch && (() => { onfetch(); open = false })} /></div>{/if}
</div>

<style>
  .strip { position: relative; display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 5px 3px; border-radius: var(--corner); background: var(--grain), var(--card); color: var(--ink); box-shadow: var(--lift) } .flat { flex-direction: row; padding: 3px 6px }
  svg { width: 44px; height: 44px; flex: none; border: 1px solid var(--line); border-radius: 2px; background: var(--paper) } .rubs { background: var(--guide) } .rubs circle { fill: var(--paper) }
  .few { display: flex; flex-direction: inherit }
  .all { position: absolute; right: calc(100% + 8px); bottom: 0; width: 232px; display: grid; gap: 8px; padding: 10px; border-radius: var(--corner); background: var(--grain), var(--card); box-shadow: var(--lift) } .flat .all { right: 0; bottom: calc(100% + 8px) }
</style>
