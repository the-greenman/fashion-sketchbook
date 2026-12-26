<script lang="ts">
  import type { Snippet } from 'svelte'
  import X from '@lucide/svelte/icons/x'
  import Tool from './Tool.svelte'
  /** A slip of paper that unfolds beside what it is about. */
  let { title, onclose, children }: { title: string; onclose: () => void; children: Snippet } = $props()
</script>

<section aria-label={title}>
  <header><h2>{title}</h2><Tool icon={X} label="Close" small onclick={onclose} /></header>
  {@render children()}
</section>

<style>
  section { display: grid; gap: 12px; padding: 6px 14px 14px; border-radius: var(--round); background: var(--card); box-shadow: var(--lift); max-height: 100%; overflow-y: auto }
  header { display: flex; align-items: center; justify-content: space-between; margin-right: -8px }
  h2 { margin: 0; font-size: 17px; font-weight: 600 }
</style>
