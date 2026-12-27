<script lang="ts">
  import Slider from './Slider.svelte'
  /** What the tool in hand will do: a mark at its real size, on what it will land on, and the tape to change it. */
  let { color, size, scale = 1, crayon = false, rubs = false, cloth = false, onsize }: { color: string; size: number; /** screen pixels to one of `size` */ scale?: number; crayon?: boolean; /** it takes away instead */ rubs?: boolean; /** it marks cloth, not paper */ cloth?: boolean; onsize: (v: number) => void } = $props()
</script>

<div class="nib" role="group" aria-label="The mark it makes">
  <div class={{ on: true, cloth, rubs }}><svg width="200" height="60" viewBox="0 0 200 60" aria-hidden="true"><path class={{ crayon }} d="M34 38 C66 12 88 12 102 30 S140 48 166 22" stroke={rubs ? undefined : color} stroke-width={size * scale} /></svg></div>
  <Slider label="Size" min={2} max={90} value={size} onchange={onsize} />
</div>

<style>
  .nib { display: grid; gap: 2px }
  .on { display: grid; justify-content: center; overflow: hidden; border: 1px solid var(--line); border-radius: 2px; background: var(--paper) } .cloth { background: var(--weave), var(--cloth) } .rubs { background: var(--guide) } .rubs path { stroke: var(--paper) } .cloth.rubs path { stroke: var(--cloth) }
  svg { display: block } path { fill: none; stroke-linecap: round } .crayon { opacity: .85; stroke-dasharray: .5 3 }
</style>
