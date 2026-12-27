<script lang="ts">
  import type { Snippet } from 'svelte'
  /** Small sheets side by side, as on a shelf. The pinned one is the one in use. */
  let { label, across = 3, children }: { label: string; across?: number; children: Snippet } = $props()
</script>

<div role="group" aria-label={label} style:--across={across}>{@render children()}</div>

<style>
  div { display: grid; grid-template-columns: repeat(var(--across), minmax(0, 1fr)); gap: 10px }
</style>
