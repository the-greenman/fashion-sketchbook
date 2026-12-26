<script lang="ts">
  import type { Component } from 'svelte'
  /** One thing you pick up or press. `on` is the tool in hand: out of the roll, with the pin in it. */
  let { icon: Icon, label, on = undefined, small = false, disabled = false, onclick }: { icon: Component<{ size?: number; strokeWidth?: number }>; label: string; on?: boolean; small?: boolean; disabled?: boolean; onclick: () => void } = $props()
</script>

<button type="button" aria-label={label} title={label} aria-pressed={on} {disabled} {onclick}><Icon size={small ? 18 : 22} strokeWidth={1.75} />{#if on}<i class="pin"></i>{/if}</button>

<style>
  button { position: relative; width: var(--touch); height: var(--touch); flex: 0 1 var(--touch); display: grid; place-items: center; border: 0; border-radius: var(--round); background: none; cursor: pointer; transition: translate .18s, background .15s }
  button:hover:not(:disabled):not([aria-pressed='true']) { background: color-mix(in srgb, currentColor, transparent 88%) }
  button:active:not(:disabled) { scale: .95 }
  button[aria-pressed='true'] { translate: var(--out, 0 0); background: var(--held); color: var(--ink); box-shadow: var(--lift) }
  .pin { top: -4px; right: -4px }
  button:disabled { opacity: .4; cursor: default }
</style>
