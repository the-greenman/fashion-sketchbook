<script lang="ts" generics="T extends string">
  /** The way in, and the way back out: everything you went into, sewn on one thread. The last is where you are. */
  let { steps, label = 'Where you are', onpick }: { label?: string; steps: readonly { id: T; name: string }[]; onpick: (id: T) => void } = $props()
  let nav: HTMLElement
  $effect(() => { void steps.length; nav.scrollLeft = nav.scrollWidth }) // where you are is always in sight
</script>

<nav bind:this={nav} aria-label={label}>{#each steps as s, i (s.id)}{const here = $derived(i === steps.length - 1)}<button type="button" aria-current={here ? 'step' : undefined} onclick={() => onpick(s.id)}>{s.name}{#if here}<i class="pin"></i>{/if}</button>{/each}</nav>

<style>
  nav { display: flex; gap: 20px; max-width: 100%; overflow-x: auto; padding: 8px 8px 8px 2px; scrollbar-width: none }
  button { position: relative; flex: none; min-height: var(--touch); padding: 0 16px; border: 1px solid var(--line); border-bottom: 3px solid var(--edge); border-radius: var(--corner); background: var(--card); color: var(--ink); cursor: pointer; white-space: nowrap } button:hover { background: var(--hover) }
  button + button::before { content: ''; position: absolute; right: calc(100% - 5px); top: calc(50% - 1px); width: 32px; border-top: 2.5px dashed var(--thread); pointer-events: none } /* the thread, through the edge of both */
  [aria-current] { background: var(--held); box-shadow: var(--rest); font-weight: 600; cursor: default } .pin { top: -5px; right: -4px }
</style>
