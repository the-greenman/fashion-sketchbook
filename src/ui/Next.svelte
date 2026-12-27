<script lang="ts">
  import type { Snippet } from 'svelte'
  /** The way on: the one next step from the sheet in front of you. A woven label with a point, lying on the sheet itself. There is never more than one in sight. `back` is its opposite: a paper label that points the other way and names the sheet you had before. */
  let { disabled = false, back = false, onclick, children }: { disabled?: boolean; back?: boolean; onclick?: () => void; children: Snippet } = $props()
</script>

<span><button type="button" class={{ back }} {disabled} {onclick}>{@render children()}</button></span>

<style>
  span { display: inline-block; filter: drop-shadow(0 3px 5px var(--shade)) }
  button { position: relative; min-height: var(--touch); padding: 0 40px 0 22px; border: 0; background: var(--weave-fine), var(--ink); color: var(--card); font-weight: 600; font-size: 1.05rem; white-space: nowrap; cursor: pointer; clip-path: polygon(0 0, calc(100% - 22px) 0, 100% 50%, calc(100% - 22px) 100%, 0 100%); transition: background .15s }
  button::before { content: ''; position: absolute; inset: 7px auto 7px 9px; border-left: 2px dashed color-mix(in srgb, var(--card), transparent 40%); pointer-events: none }
  button:hover:not(:disabled) { background: var(--weave-fine), color-mix(in srgb, var(--ink), var(--card) 14%) }
  button:active:not(:disabled) { translate: 0 2px }
  button:focus-visible { outline: 0 } span:has(:focus-visible) { outline: 3px solid var(--pin); outline-offset: 3px }
  button:disabled { opacity: .55; cursor: default }
  .back { padding: 0 22px 0 40px; background: var(--grain), var(--card); color: var(--ink); font-weight: 500; clip-path: polygon(22px 0, 100% 0, 100% 100%, 22px 100%, 0 50%) } .back::before { display: none } /* paper, not woven: moving back never looks like the step on */
  .back:hover:not(:disabled) { background: var(--grain), color-mix(in srgb, var(--card), var(--ink) 9%) }
</style>
