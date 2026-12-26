<script lang="ts" generics="T extends string">
  import Down from '@lucide/svelte/icons/chevron-down'
  import Up from '@lucide/svelte/icons/chevron-up'
  import Grip from '@lucide/svelte/icons/grip-vertical'
  import Tool from './Tool.svelte'
  /** What goes over what, the outermost on top. Drag a row by its grip, or use its arrows. */
  let { items, chosen, label, first, last, onpick, onmove }: { items: readonly { id: T; name: string; image: string }[]; chosen?: T; label: string; /** what the top and the bottom of the list mean */ first: string; last: string; onpick: (id: T) => void; onmove: (from: number, to: number) => void } = $props()
  let list: HTMLOListElement, held = $state<{ from: number; start: number; by: number; /** from one row to the next, before any has moved */ row: number }>()
  const row = () => { const [a, b] = list.children; return b ? b.getBoundingClientRect().top - a.getBoundingClientRect().top : 1 }
  const to = $derived(held ? Math.max(0, Math.min(items.length - 1, held.from + Math.round(held.by / held.row))) : 0)
  const slip = (i: number) => !held ? 0 : i === held.from ? held.by : i > held.from && i <= to ? -held.row : i < held.from && i >= to ? held.row : 0
  function drop() { if (held && to !== held.from) onmove(held.from, to); held = undefined }
</script>

<div><small>{first}</small>
  <ol bind:this={list} aria-label={label}>{#each items as x, i (x.id)}<li class={{ held: held?.from === i, on: x.id === chosen }} style:translate="0 {slip(i)}px">
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <span class="grip" onpointerdown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); held = { from: i, start: e.clientY, by: 0, row: row() } }} onpointermove={(e) => { if (held) held.by = e.clientY - held.start }} onpointerup={drop} onpointercancel={() => (held = undefined)}><Grip size={18} strokeWidth={1.75} /></span>
    <button type="button" aria-pressed={x.id === chosen} onclick={() => onpick(x.id)}><img src={x.image} alt="" />{x.name}</button>
    <Tool small icon={Up} label="{x.name}: one further out" disabled={!i} onclick={() => onmove(i, i - 1)} /><Tool small icon={Down} label="{x.name}: one closer to the skin" disabled={i === items.length - 1} onclick={() => onmove(i, i + 1)} />
    {#if x.id === chosen}<i class="pin"></i>{/if}</li>{/each}</ol>
  <small>{last}</small></div>

<style>
  div { display: grid; gap: 4px } small { font-size: var(--text-small); color: var(--soft) } ol { display: grid; gap: 5px; margin: 0; padding: 0; list-style: none }
  li { position: relative; display: grid; grid-template-columns: 30px minmax(0, 1fr) 44px 44px; align-items: center; border-radius: var(--corner); background: var(--card); box-shadow: var(--rest); transition: translate .15s } .on { background: var(--held) } .held { z-index: 1; box-shadow: var(--lift); transition: none }
  .grip { height: 52px; display: grid; place-items: center; color: var(--soft); cursor: grab; touch-action: none } .held .grip { cursor: grabbing }
  button { min-height: 52px; display: flex; align-items: center; gap: 8px; padding: 0; border: 0; background: none; font: 500 16px/1.2 var(--hand); text-align: left; cursor: pointer } img { width: 40px; height: 44px; flex: none; object-fit: contain; border-radius: 2px; background: var(--paper) } .pin { top: -4px; right: -4px }
</style>
