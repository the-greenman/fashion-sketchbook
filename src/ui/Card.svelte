<script lang="ts">
  import type { Snippet } from 'svelte'
  import X from '@lucide/svelte/icons/x'
  import Tool from './Tool.svelte'
  /** A slip of paper that unfolds beside what it is about. */
  let { title, onclose, children }: { title: string; onclose: () => void; children: Snippet } = $props()
</script>

<section aria-label={title}>
  <header><h2>{title}</h2><Tool icon={X} label="Close" small onclick={onclose} /></header>
  <div>{@render children()}</div>
</section>

<style>
  section { display: grid; grid-template-rows: auto minmax(0, 1fr); gap: 4px; padding: 6px 0 0; border-radius: var(--round); background: var(--card); box-shadow: var(--lift); max-height: 100%; overflow: hidden }
  div { display: grid; align-content: start; gap: 12px; padding: 4px 14px 14px; overflow-y: auto } /* only the contents scroll: the title and Close stay put, and Chromium stops dropping the canvas behind */
  header { padding-left: 14px; margin-right: 6px; display: flex; align-items: center; justify-content: space-between }
  h2 { margin: 0; font-size: 17px; font-weight: 600 }
</style>
