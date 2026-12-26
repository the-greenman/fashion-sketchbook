<script lang="ts">
  import type { Snippet } from 'svelte'
  /** A cloth roll that holds tools. The one in hand is lifted out of it. Stands up beside the page, lies down when there is no room. */
  let { label, flat = false, children }: { label: string; flat?: boolean; children: Snippet } = $props()
</script>

<div role="toolbar" aria-label={label} class={{ flat }}>{@render children()}</div>

<style>
  div { --out: 7px 0; position: relative; display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 9px; border-radius: var(--round); background: var(--weave), var(--cloth); color: var(--cloth-ink); box-shadow: var(--lift) }
  div::before { content: ''; position: absolute; inset: 4px; border: 1.5px dashed var(--thread); border-radius: calc(var(--round) - 3px); pointer-events: none }
  .flat { --out: 0 -5px; flex-direction: row; gap: 2px; padding-inline: 7px }
</style>
