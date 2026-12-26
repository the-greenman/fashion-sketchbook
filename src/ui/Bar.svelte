<script lang="ts">
  import type { Snippet } from 'svelte'
  /** A strip that holds tools. Stands up beside the page, lies down when there is no room. */
  let { label, flat = false, children }: { label: string; flat?: boolean; children: Snippet } = $props()
</script>

<div role="toolbar" aria-label={label} class={{ flat }}>{@render children()}</div>

<style>
  div { display: flex; flex-direction: column; align-items: center; gap: 3px; padding: 5px; border-radius: calc(var(--round) + 5px); background: var(--card); box-shadow: var(--lift) }
  .flat { flex-direction: row }
</style>
