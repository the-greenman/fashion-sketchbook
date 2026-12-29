<script lang="ts" generics="T extends string">
  import Down from '@lucide/svelte/icons/chevron-down'
  import Left from '@lucide/svelte/icons/chevron-left'
  import Right from '@lucide/svelte/icons/chevron-right'
  import Up from '@lucide/svelte/icons/chevron-up'
  import { untrack } from 'svelte'
  import Tool from './Tool.svelte'
  /** Where you are, and where you can go: every sheet on the table, in piles, and the figure. Tap one to pull it out. A `ghost` is a sheet that is not there yet: an empty outline in its place. A `book` is the notebook itself, shut: its contents. Where there are more than fit they move along: the one you are on is always in sight, and an arrow stands at an end that has more. */
  let { label, piles, here, row = false, onpick }: { label: string; piles: readonly (readonly { id: T; name: string; image?: string; kind: 'paper' | 'tracing' | 'pattern' | 'figure' | 'book'; ghost?: boolean }[])[]; here: T; /** all in one line, which moves sideways */ row?: boolean; onpick: (id: T) => void } = $props()
  let all: HTMLElement, before = $state(false), after = $state(false)
  const look = () => { const at = row ? all.scrollLeft : all.scrollTop, left = row ? all.scrollWidth - all.clientWidth : all.scrollHeight - all.clientHeight; before = at > 6; after = at < left - 6 }
  const move = (by: number) => all.scrollBy({ [row ? 'left' : 'top']: by, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  /** most of what is in sight, so that one sheet of it stays to hold on to */
  const on = (way: number) => move(way * (row ? all.clientWidth : all.clientHeight) * 0.7)
  /** the sheet you are on comes into sight, clear of the arrows */
  function show() { const b = all.querySelector('[aria-current]')?.getBoundingClientRect(), r = all.getBoundingClientRect(), k = 48; if (b) { const [a, z, from, to] = row ? [b.left, b.right, r.left, r.right] : [b.top, b.bottom, r.top, r.bottom]; if (a < from + k && before) move(a - from - k); else if (z > to - k) move(z - to + k) } look() }
  $effect(() => { void [here, piles, row]; untrack(() => { look(); show() }) })
  $effect(() => { const o = new ResizeObserver(() => { look(); show() }); o.observe(all); return () => o.disconnect() })
</script>

<section class={{ row }}><nav aria-label={label} bind:this={all} onscroll={look}>{#each piles as pile (pile[0].id)}<div>{#each pile as s (s.id)}<button type="button" class={[s.kind, { ghost: s.ghost }]} aria-current={s.id === here ? 'page' : undefined} onclick={() => onpick(s.id)}>{#if s.ghost || s.kind === 'book'}<b></b>{:else}<img src={s.image} alt="" />{/if}{#if s.id === here}<i class="pin"></i>{/if}<span>{s.name}</span></button>{/each}</div>{/each}</nav>
{#if before}<span class="more to-start"><Tool icon={row ? Left : Up} label="Sheets before these" onclick={() => on(-1)} /></span>{/if}{#if after}<span class="more to-end"><Tool icon={row ? Right : Down} label="More sheets" onclick={() => on(1)} /></span>{/if}</section>

<style>
  section { position: relative; display: grid; min-width: 0; min-height: 0; max-height: inherit } nav, div { display: flex; flex-wrap: wrap } nav { gap: 14px 18px; padding: 14px 10px 4px 2px; min-height: 0; max-height: inherit; box-sizing: border-box; overflow: hidden auto; scrollbar-width: none } .row nav { overflow: auto hidden } .row :is(nav, div) { flex-wrap: nowrap; flex: none }
  .more { position: absolute; z-index: 2; margin: 0; overflow: visible; border-radius: var(--round); background: var(--grain), var(--card); color: var(--ink); box-shadow: var(--lift) } .to-start { right: 4px; top: 0 } .to-end { right: 4px; bottom: 0 } .row .more { top: calc(var(--sheet, 62px) * .75 - 8px) } .row .to-start { left: 0; right: auto } .row .to-end { right: 0; bottom: auto }
  div > button { position: relative; width: var(--sheet, 62px); padding: 0; border: 0; background: none; color: var(--on-mat); font: 500 13px/1.2 var(--hand); text-align: center; cursor: pointer } div > button + button { margin-left: -4px }
  img { display: block; width: var(--sheet, 62px); height: calc(var(--sheet, 62px) * 1.5); object-fit: contain; background: var(--paper); box-shadow: var(--rest); transition: translate .18s, box-shadow .18s } .tracing img { opacity: .92; outline: 1px solid var(--edge) } .pattern img { background: var(--leaf) } .figure img { border-radius: 50% 50% 3px 3px / 33% 33% 3px 3px }
  /* a name keeps to its own sheet: a second line before it runs into the next */ div span { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; margin: 6px 1px 0; overflow: hidden } button:hover img { translate: 0 -3px } [aria-current] { z-index: 1 } [aria-current] img { translate: 0 -5px; box-shadow: var(--lift); opacity: 1 } .pin { top: -10px; left: calc(50% - 8px); z-index: 1 }
  b { display: block; width: var(--sheet, 62px); height: calc(var(--sheet, 62px) * 1.5); border: 2px dashed color-mix(in srgb, var(--on-mat), transparent 25%); border-radius: 2px } .figure b { border-radius: 50% 50% 3px 3px / 33% 33% 3px 3px } .ghost span { opacity: .8 } .ghost:hover b { border-style: solid }
  /* it stands alone in its pile, so its name may be a little wider than it is */ .book span { margin-inline: -6px }
  .book b { border: 0; border-left: 7px solid var(--pin); border-radius: 2px 5px 5px 2px; background: var(--weave), var(--cloth); box-shadow: var(--rest); transition: translate .18s } .book:hover b, .book[aria-current] b { translate: 0 -4px; box-shadow: var(--lift) }
</style>
