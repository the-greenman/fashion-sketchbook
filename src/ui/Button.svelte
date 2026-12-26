<script lang="ts">
  import type { Component, Snippet } from 'svelte'
  /** A named action: a paper label. `main` is a woven one, for the one thing the screen is for. */
  let { icon: Icon, main = false, disabled = false, pressed = undefined, onclick, children }: { icon?: Component<{ size?: number; strokeWidth?: number }>; main?: boolean; disabled?: boolean; pressed?: boolean; onclick?: () => void; children: Snippet } = $props()
</script>

<button type="button" class={{ main }} {disabled} aria-pressed={pressed} {onclick}>{#if Icon}<Icon size={18} strokeWidth={1.75} />{/if}{@render children()}{#if pressed}<i class="pin"></i>{/if}</button>

<style>
  button { position: relative; min-height: var(--touch); display: inline-flex; align-items: center; justify-content: center; gap: 7px; padding: 0 12px; border: 1px solid var(--line); border-bottom: 3px solid var(--edge); border-radius: var(--corner); background: var(--card); color: var(--ink); cursor: pointer; white-space: nowrap; transition: background .15s }
  button:hover:not(:disabled) { background: var(--hover) }
  button:active:not(:disabled) { translate: 0 2px; border-bottom-width: 1px; margin-bottom: 2px }
  button.main { padding: 0 24px; background: var(--weave-fine), var(--ink); border-color: var(--ink); color: var(--card); font-weight: 600 }
  button.main::before { content: ''; position: absolute; inset: 7px 9px; border-inline: 2px dashed color-mix(in srgb, var(--card), transparent 40%); pointer-events: none }
  button.main:hover:not(:disabled) { background: var(--weave-fine), color-mix(in srgb, var(--ink), var(--card) 14%) }
  button[aria-pressed='true'] { background: var(--hover); border-bottom-width: 1px; box-shadow: var(--press) }
  button :global(svg) { flex: none }
  .pin { top: -6px; right: -5px }
  button:disabled { opacity: .5; cursor: default }
</style>
