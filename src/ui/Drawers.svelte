<script lang="ts" generics="T extends string">
  import type { Component, Snippet } from 'svelte'
  /** A chest in the edge of the worktop. The fronts never go away, so whatever you shut can be found again. One is open at a time, and the others make room. */
  let { drawers, open = $bindable(''), label, children }: { drawers: readonly { id: T; name: string; icon: Component<{ size?: number; strokeWidth?: number }>; /** what is inside, in two or three words */ holds?: string }[]; open?: T | ''; label: string; children: Snippet<[T]> } = $props()
  const key = $props.id()
  /** a drawer that opens below what can be seen is brought into sight */
  let chest: HTMLElement
  $effect(() => { if (open) chest.querySelector('.out')?.scrollIntoView({ block: 'nearest' }) })
</script>

<div role="group" aria-label={label} bind:this={chest}>{#each drawers as d (d.id)}{const out = $derived(open === d.id)}<section class={{ out }}>
  <button type="button" aria-expanded={out} aria-controls="{key}{d.id}" onclick={() => (open = out ? '' : d.id)}><span><d.icon size={20} strokeWidth={1.75} />{d.name}{#if d.holds}<small>{d.holds}</small>{/if}</span><i></i></button>
  <div id="{key}{d.id}" hidden={!out}>{#if out}{@render children(d.id)}{/if}</div></section>{/each}</div>

<style>
  [role='group'] { display: grid; gap: 3px; padding: 3px; border-radius: var(--round); background: var(--mat-far); box-shadow: var(--press) }
  section { border-radius: var(--corner); background: var(--tab); color: var(--ink); box-shadow: var(--rest) } .out { box-shadow: var(--lift) }
  button { position: relative; width: 100%; display: grid; gap: 5px; justify-items: center; padding: 7px 9px 6px; border: 0; border-radius: var(--corner); background: none; cursor: pointer } button:hover { background: color-mix(in srgb, var(--card), transparent 55%) }
  span { width: 100%; min-height: 32px; display: flex; align-items: center; gap: 9px; padding: 0 10px; border: 1px solid var(--line); border-radius: 2px; background: var(--card); white-space: nowrap } /* the label in its holder */ span > :global(svg) { flex: none } small { margin-left: auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; font-size: var(--text-small); color: var(--soft) } .out span { font-weight: 600 } .out small { font-weight: 400 }
  i { width: 46px; height: 9px; border-radius: 0 0 23px 23px; background: var(--soft); box-shadow: var(--press) } /* where the fingers go */
  section > div:not([hidden]) { display: grid; gap: 12px; padding: 14px; margin: 0 6px 6px; max-height: 56vh; overflow-y: auto; border-radius: 2px; background: var(--grain), var(--card); box-shadow: var(--press) }
  /* a low screen: the fronts lie closer, and are still all there */ @media (max-height: 840px) { button { padding-block: 5px } section:not(.out) i { display: none } }
</style>
