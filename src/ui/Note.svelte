<script lang="ts">
  import type { Snippet } from 'svelte'
  /** A slip that says one thing, with room for the one button that settles it. While something is being made a thread is drawn through its foot. */
  let { busy = false, action, children }: { busy?: boolean; action?: Snippet; children: Snippet } = $props()
</script>

<div class={{ busy, action }}><span>{@render children()}</span>{@render action?.()}</div>

<style>
  div { position: relative; width: max-content; max-width: 100%; display: flex; align-items: center; gap: 12px; padding: 10px 16px; border-radius: var(--corner); background: var(--grain), var(--card); color: var(--ink); box-shadow: var(--lift); text-align: center } .action { padding: 6px 6px 6px 16px; text-align: left } .action > :global(button) { flex: none }
  .busy { padding-bottom: 14px } .busy::after { content: ''; position: absolute; inset: auto 14px 6px; height: 2px; background: repeating-linear-gradient(90deg, var(--thread) 0 9px, transparent 9px 15px); animation: sew 1.1s linear infinite }
  @keyframes sew { to { background-position-x: 30px } }
</style>
