<script lang="ts">
  import type { Snippet } from 'svelte'
  /** The few things that can be done with what the pen is held on, right there. It lies above the hand, or below it where there is no room above, and never off the table. */
  let { label, at, room, children }: { label: string; /** what it is about, in pixels */ at: readonly [number, number]; /** the width of the table */ room: number; children: Snippet } = $props()
  let w = $state(0), h = $state(0); const left = $derived(Math.max(8, Math.min(room - w - 8, at[0] - w / 2))), over = $derived(at[1] - h - 26 > 8)
</script>

<div role="toolbar" aria-label={label} bind:offsetWidth={w} bind:offsetHeight={h} style="left:{left}px;top:{over ? at[1] - h - 26 : at[1] + 26}px">{@render children()}</div>

<style>
  div { position: absolute; z-index: 3; display: flex; gap: 4px; width: max-content; padding: 5px; border-radius: var(--round); background: var(--grain), var(--card); color: var(--ink); box-shadow: var(--lift) }
  div > :global(button) { min-width: 62px }
</style>
