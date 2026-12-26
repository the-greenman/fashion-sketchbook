<script lang="ts">
  import type { Component, Snippet } from 'svelte'
  /** A named action. `main` is for the one thing the screen is for. */
  let { icon: Icon, main = false, disabled = false, pressed = undefined, onclick, children }: { icon?: Component<{ size?: number; strokeWidth?: number }>; main?: boolean; disabled?: boolean; pressed?: boolean; onclick?: () => void; children: Snippet } = $props()
</script>

<button type="button" class={{ main }} {disabled} aria-pressed={pressed} {onclick}>{#if Icon}<Icon size={18} strokeWidth={1.75} />{/if}{@render children()}</button>

<style>
  button { min-height: var(--touch); display: inline-flex; align-items: center; justify-content: center; gap: 7px; padding: 0 14px; border: 1px solid var(--line); border-radius: var(--round); background: var(--card); cursor: pointer; white-space: nowrap }
  button:hover:not(:disabled):not([aria-pressed='true']) { background: var(--hover) }
  button.main { background: var(--pin); border-color: var(--pin); color: var(--on-pin); font-weight: 600 }
  button.main:hover:not(:disabled) { filter: brightness(1.07) }
  button[aria-pressed='true'] { background: var(--ink); border-color: var(--ink); color: var(--card) }
  button:disabled { opacity: .45; cursor: default }
</style>
