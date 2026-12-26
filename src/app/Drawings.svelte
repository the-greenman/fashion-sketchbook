<script lang="ts">
  import Card from '../ui/Card.svelte'
  import type { Studio } from './studio.svelte.ts'
  /** Old drawings, page by page, with their parts laid out beside them. */
  let { studio: s, onclose }: { studio: Studio; onclose: () => void } = $props()
  const pages = $derived.by(() => { void s.drawn; return s.book.pages.toReversed().map((p) => ({ p, src: s.thumb({ page: p.id }), parts: p.worn.map((w) => ({ id: w.piece, name: s.book.pieces.find((x) => x.id === w.piece)!.name, src: s.thumb({ piece: w.piece }) })) })) })
</script>

<div class="drawer"><Card title="Your drawings" {onclose}>
  <p>Open a page, or tap a part to copy it onto the page you are on.</p>
  <ul>
    {#each pages as { p, src, parts } (p.id)}
      <li class={{ here: p.id === s.pageId }}>
        <button class="page" onclick={() => { void s.turnTo(p.id); onclose() }} aria-label="Open {p.name}"><img src={s.croquis} alt="" /><img src={src} alt="" /></button>
        <div class="parts">{#each parts as x (x.id)}<button onclick={() => s.pull(x.id)} aria-label="Copy {x.name} onto this page"><img src={x.src} alt="" /><span>{x.name}</span></button>{/each}</div>
        <span class="name">{p.name}{p.id === s.pageId ? ', open now' : ''}</span>
      </li>
    {/each}
  </ul>
</Card></div>

<style>
  .drawer { position: absolute; left: 12px; right: 12px; bottom: 12px; max-height: 60%; display: grid; z-index: 2 }
  p { margin: -8px 0 0; color: var(--soft) }
  ul { display: flex; gap: 14px; margin: 0; padding: 4px; list-style: none; overflow-x: auto; scroll-snap-type: x proximity }
  li { flex: none; display: grid; grid-template-columns: auto auto; grid-template-rows: auto auto; gap: 6px 8px; scroll-snap-align: start }
  .name { grid-column: 1 / -1; font-size: var(--text-small); color: var(--soft) }
  button { position: relative; padding: 0; border: 1px solid var(--line); border-radius: 10px; background: var(--paper); cursor: pointer; overflow: hidden }
  button:hover { border-color: var(--pin) }
  .here .page { outline: 3px solid var(--pin) }
  .page { width: 134px; height: 200px } .page img { position: absolute; inset: 0; width: 100%; height: 100% }
  .parts { display: grid; grid-auto-flow: column; grid-template-rows: 1fr 1fr; gap: 6px }
  .parts button { width: 78px; height: 97px; color: #1c2547 } .parts img { width: 100%; height: 100%; object-fit: contain; display: block; padding-bottom: 14px }
  .parts span { position: absolute; inset: auto 0 2px; font-size: 13px; line-height: 1.1 }
</style>
