<script lang="ts">
  import type { Snippet } from 'svelte'
  import Down from '@lucide/svelte/icons/chevron-down'
  import Up from '@lucide/svelte/icons/chevron-up'
  import X from '@lucide/svelte/icons/x'
  import Tool from './Tool.svelte'
  /** A slip of paper about one thing. One that belongs to a garment or to the tool in hand rolls up to its name instead of closing, so it is never lost; one that a button opened goes back into that button. */
  let { title, dot, yours = false, rolled = $bindable(false), onclose, children }: { title: string; /** the colour of what it is about */ dot?: string; /** a name somebody gave it, so in their hand */ yours?: boolean; rolled?: boolean; /** without it the slip rolls up */ onclose?: () => void; children: Snippet } = $props()
  /** more lies below what can be seen */
  let more = $state(false)
  function watch(el: HTMLElement) {
    const look = () => (more = el.scrollHeight - el.clientHeight - el.scrollTop > 6), size = new ResizeObserver(look), inner = new MutationObserver(look)
    size.observe(el); inner.observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ['open'] }); el.addEventListener('scroll', look, { passive: true }); return () => { size.disconnect(); inner.disconnect(); more = false }
  }
</script>

<section aria-label={title} class={{ rolled }}>
  <header><h2 class={{ yours }}>{#if dot}<i style:background={dot}></i>{/if}{title}</h2>{#if onclose}<Tool icon={X} label="Close" small onclick={onclose} />{:else}<Tool icon={rolled ? Down : Up} label={rolled ? 'Unroll' : 'Roll up'} small onclick={() => (rolled = !rolled)} />{/if}</header>
  {#if !rolled}<div class={{ more }} {@attach watch}>{@render children()}</div>{/if}
</section>

<style>
  section { display: grid; grid-template-rows: auto minmax(0, 1fr); padding: 6px 0 0; border-radius: var(--corner); background: var(--grain), var(--card); color: var(--ink); box-shadow: var(--lift); max-height: 100%; overflow: hidden }
  i { display: inline-block; width: 18px; height: 18px; margin-right: 8px; vertical-align: -3px; border-radius: 50%; border: 2px solid var(--card); outline: 1.5px solid var(--soft) }
  .rolled { padding-bottom: 4px } .rolled header { border: 0 }
  div { display: grid; align-content: start; gap: 12px; padding: 12px 14px 14px; overflow-y: auto } .more { background: linear-gradient(transparent, color-mix(in srgb, var(--ink), transparent 72%)) bottom / 100% 16px no-repeat } /* a shade at the foot as long as there is more below */ /* only the contents scroll: the title and Close stay put, and Chromium stops dropping the canvas behind */
  header { margin: 0 6px 0 14px; display: flex; align-items: center; justify-content: space-between; border-bottom: 1.5px dashed var(--line) }
  h2 { margin: 0; font-size: 18px; font-weight: 600 } .yours { font-family: var(--hand); font-weight: 500; font-size: 20px }
</style>
