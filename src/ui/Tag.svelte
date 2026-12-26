<script lang="ts">
  import type { Snippet } from 'svelte'
  /** Says what the pen is about to do, on the stuff it will do it to: paper, or cloth. Hangs from the top edge of the page and cannot be pressed. */
  let { cloth = false, children }: { cloth?: boolean; children: Snippet } = $props()
</script>

<p class={{ cloth }}>{@render children()}</p>

<style>
  p { margin: 0; width: max-content; max-width: 100%; padding: 5px 14px; border-radius: 0 0 var(--corner) var(--corner); background: var(--grain), var(--card); color: var(--ink); box-shadow: var(--rest); font-size: var(--text-small); text-align: center; pointer-events: none }
  .cloth { padding-block: 7px; background: var(--weave), var(--cloth); color: var(--cloth-ink); outline: 1.5px dashed var(--thread); outline-offset: -4px }
</style>
