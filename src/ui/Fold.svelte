<script lang="ts">
  import type { Snippet } from 'svelte'
  /** The one way to detail on a slip: a closed line that says what it is about and how that is now, as the front of a drawer does. One fold deep, never a fold in a fold. */
  let { name, holds, dot, open = $bindable(false), children }: { name: string; /** how it is now, or what is in there, in a few words */ holds?: string; /** its colour now */ dot?: string; open?: boolean; children: Snippet } = $props()
  /** opened by hand, what is in it comes into sight */
  let me: HTMLDetailsElement, tapped = false
</script>

<details bind:open bind:this={me} ontoggle={() => { if (me.open && tapped) me.scrollIntoView({ block: 'nearest' }); tapped = false }}><summary onclick={() => (tapped = true)}><span>{name}</span>{#if holds || dot}<small>{#if dot}<i style:background={dot}></i>{/if}{holds}</small>{/if}</summary><div>{@render children()}</div></details>

<style>
  details { border-top: 1.5px dashed var(--line) } details:first-child { border-top: 0; margin-top: -8px } details + :global(details) { margin-top: -12px } /* lines lie close, as a list */
  div { display: grid; gap: 10px; padding: 2px 0 12px } div > :global(p) { margin: 0; font-size: var(--text-small); color: var(--soft) }
  summary { min-height: var(--touch); display: flex; align-items: center; gap: 10px; cursor: pointer; list-style: none } summary::-webkit-details-marker { display: none } summary::after { content: '▾'; color: var(--soft) } details[open] summary::after { content: '▴' } details[open] summary { font-weight: 600 }
  span { flex: none; max-width: 62% } small { margin-left: auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: var(--text-small); font-weight: 400; color: var(--soft) } summary:not(:has(small))::after { margin-left: auto }
  i { display: inline-block; width: 13px; height: 13px; margin-right: 6px; vertical-align: -2px; border-radius: 50%; border: 1px solid var(--soft) }
</style>
