<script lang="ts">
  import type { Snippet } from 'svelte'
  import X from '@lucide/svelte/icons/x'
  import Tool from './Tool.svelte'
  /** A slip of paper that unfolds beside what it is about. */
  let { title, yours = false, onclose, children }: { title: string; /** a name somebody gave it, so in their hand */ yours?: boolean; onclose: () => void; children: Snippet } = $props()
</script>

<section aria-label={title}>
  <header><h2 class={{ yours }}>{title}</h2><Tool icon={X} label="Close" small onclick={onclose} /></header>
  <div>{@render children()}</div>
</section>

<style>
  section { display: grid; grid-template-rows: auto minmax(0, 1fr); padding: 6px 0 0; border-radius: var(--corner); background: var(--grain), var(--card); color: var(--ink); box-shadow: var(--lift); max-height: 100%; overflow: hidden }
  div { display: grid; align-content: start; gap: 12px; padding: 12px 14px 14px; overflow-y: auto } /* only the contents scroll: the title and Close stay put, and Chromium stops dropping the canvas behind */
  header { margin: 0 6px 0 14px; display: flex; align-items: center; justify-content: space-between; border-bottom: 1.5px dashed var(--line) }
  h2 { margin: 0; font-size: 18px; font-weight: 600 } .yours { font-family: var(--hand); font-weight: 500; font-size: 20px }
</style>
