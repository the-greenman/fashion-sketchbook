<script lang="ts">
  import type { Snippet } from 'svelte'
  /** A card from an index: what kind of thing it is, its name, and ruled lines with what is written on it. A name on a line is another card. Only to read. */
  let { kind, name, says, rows, foot, onpick, children }: { kind: string; name: string; /** what a thing of this kind is */ says?: string; rows: { name: string; /** what the line is for, shown when you rest on it */ says?: string; text?: string; links?: { id: string; name: string }[] }[]; foot?: string; onpick: (id: string) => void; children?: Snippet } = $props()
</script>

<article aria-label="{kind}: {name}"><small class="kind">{kind}</small><h3>{name}</h3>{#if says}<p>{says}</p>{/if}
  <dl>{#each rows as r, i (i)}<div><dt title={r.says}>{r.name}</dt><dd>{#if r.links}{#each r.links as l (l.id)}<button type="button" onclick={() => onpick(l.id)}>{l.name}</button>{/each}{:else}{r.text}{/if}</dd></div>{/each}</dl>
  {#if foot}<small class="foot">{foot}</small>{/if}{@render children?.()}</article>

<style>
  article { position: relative; display: grid; gap: 8px; min-width: 0; margin-top: 22px; padding: 12px; border: 1px solid var(--line); border-radius: 0 var(--corner) var(--corner); background: var(--card); color: var(--ink) }
  .kind { position: absolute; left: -1px; bottom: 100%; padding: 2px 10px; border: 1px solid var(--line); border-bottom: 0; border-radius: var(--corner) var(--corner) 0 0; background: var(--card); color: var(--soft) } small, p, dt { font-size: var(--text-small) }
  h3 { margin: 0; font: 600 17px/1.25 var(--hand); overflow-wrap: anywhere } p { margin: 0; color: var(--soft) } dl { display: grid; margin: 0 } dl div { display: grid; grid-template-columns: 84px minmax(0, 1fr); gap: 8px; align-items: center; min-height: 32px; border-top: 1px solid var(--line) } dt { color: var(--soft); overflow-wrap: anywhere } dd { margin: 0; padding: 4px 0; font-size: 15px; line-height: 1.35; white-space: pre-wrap; overflow-wrap: anywhere }
  button { display: block; width: 100%; min-height: var(--touch); padding: 4px 0; border: 0; background: none; color: var(--ink); font: 500 15px/1.3 var(--hand); text-align: left; text-decoration: underline dashed 1px; text-underline-offset: 4px; cursor: pointer } button:hover { background: var(--hover) }
  .foot { color: var(--soft); overflow-wrap: anywhere }
</style>
