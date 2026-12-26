<script lang="ts">
  import type { Component } from 'svelte'
  /** One round thing you pick up or press. `on` marks the tool in hand. */
  let { icon: Icon, label, on = undefined, small = false, disabled = false, onclick }: { icon: Component<{ size?: number; strokeWidth?: number }>; label: string; on?: boolean; small?: boolean; disabled?: boolean; onclick: () => void } = $props()
</script>

<button type="button" aria-label={label} title={label} aria-pressed={on} {disabled} {onclick}><Icon size={small ? 18 : 22} strokeWidth={1.75} /></button>

<style>
  button { width: var(--touch); height: var(--touch); flex: none; display: grid; place-items: center; border: 0; border-radius: var(--round); background: none; cursor: pointer; transition: background .15s }
  button:hover:not(:disabled):not([aria-pressed='true']) { background: var(--hover) }
  button[aria-pressed='true'] { background: var(--ink); color: var(--card) }
  button:disabled { opacity: .35; cursor: default }
</style>
