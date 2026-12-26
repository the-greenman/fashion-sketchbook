<script lang="ts">
  import type { Snippet } from 'svelte'
  /** More about the same thing, folded away inside a slip. One fold deep, never a fold in a fold. */
  let { name, open = $bindable(false), children }: { name: string; open?: boolean; children: Snippet } = $props()
</script>

<details bind:open><summary>{name}</summary>{@render children()}</details>

<style>
  details > :global(* + *) { margin-top: 8px } details > :global(button) { width: 100% } details > :global(p) { margin-bottom: 0; font-size: var(--text-small); color: var(--soft) }
  summary { min-height: var(--touch); display: flex; align-items: center; cursor: pointer; color: var(--soft) } summary::after { content: '▾'; margin-left: 6px } details[open] summary::after { content: '▴' }
</style>
