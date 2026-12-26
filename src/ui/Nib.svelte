<script lang="ts">
  import Slider from './Slider.svelte'
  /** What the tool in hand will do, on a scrap that hangs from the tool: a mark at its real size, and the tape to change it. */
  let { color, size, crayon = false, rubs = false, onsize }: { color: string; /** pixels on the screen */ size: number; crayon?: boolean; /** it takes away instead */ rubs?: boolean; onsize: (v: number) => void } = $props()
</script>

<section aria-label="The mark it makes">
  <svg viewBox="0 0 200 64" aria-hidden="true">{#if rubs}<rect class="was" width="200" height="64" />{/if}<path class={{ crayon, rubs }} d="M34 40 C66 14 88 14 102 32 S140 50 166 24" stroke={rubs ? undefined : color} stroke-width={size} /></svg>
  <Slider label="Size" min={2} max={48} value={size} onchange={onsize} />
</section>

<style>
  section { position: relative; width: 224px; display: grid; gap: 2px; padding: 12px 12px 6px; border-radius: var(--corner); background: var(--grain), var(--card); color: var(--ink); box-shadow: var(--lift) }
  section::before { content: ''; position: absolute; left: -7px; top: 22px; width: 14px; height: 14px; rotate: 45deg; background: var(--card) } /* points at its tool */
  svg { display: block; width: 100%; border-radius: 2px; background: var(--paper) } path { fill: none; stroke-linecap: round } .crayon { opacity: .8; stroke-dasharray: .5 3 } .was { fill: var(--tab) } .rubs { stroke: var(--paper) }
</style>
