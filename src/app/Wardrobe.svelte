<script lang="ts">
  import { KINDS, type Kind } from '../core/kind.ts'
  import Button from '../ui/Button.svelte'
  import Card from '../ui/Card.svelte'
  import Rail from '../ui/Rail.svelte'
  import Tile from '../ui/Tile.svelte'
  import ClothPicker from './ClothPicker.svelte'
  import type { Studio } from './studio.svelte.ts'
  /** Everything ever drawn, sorted like a dressing-up game: tap to put on, tap again to take off. */
  let { studio: s, flat, onclose }: { studio: Studio; flat: boolean; onclose: () => void } = $props()
  type Shelf = 'pages' | 'all' | Kind
  let shelf = $state<Shelf>('all')
  const shelves = $derived([{ id: 'all' as Shelf, name: 'All' }, ...KINDS.filter((k) => s.wardrobe.some((w) => w.piece.kind === k.id)).map((k) => ({ id: k.id as Shelf, name: k.many })), { id: 'pages' as Shelf, name: 'Pages' }])
  const here = $derived(shelves.some((x) => x.id === shelf) ? shelf : 'all')
  const tiles = $derived.by(() => { void s.drawn; return s.wardrobe.filter((w) => here === 'all' || w.piece.kind === here).map((w) => ({ ...w, src: s.thumb({ piece: w.piece.id }) })).toReversed() })
</script>

<Card title="Wardrobe" {onclose}>
  <div class={{ both: flat && !!s.current }}><div class={{ shelves: true, flat }}>
    <Rail label="Shelves" {flat} options={shelves} value={here} onpick={(x) => (shelf = x)} />
    <div class="tiles">
      {#if here === 'pages'}{#each s.book.pages.toReversed() as p (p.id)}{const src = $derived.by(() => { void s.drawn; return s.thumb({ page: p.id }) })}<Tile tall name={p.name} image={src} on={p.id === s.pageId} onclick={() => s.turnTo(p.id)} />{/each}
      {:else}{#each tiles as t (t.piece.id)}<Tile name={t.piece.name} image={t.src} on={t.on} onclick={() => s.tryOn(t.piece.id)} />{:else}<p>Draw a garment, or add a photo, and it hangs here.</p>{/each}{/if}
    </div>
  </div>
  <div class="made">{#if s.current}<ClothPicker studio={s} colours />{/if}
  {#if here !== 'pages'}<Button pressed={s.over} onclick={() => (s.over = !s.over)}>Wear over what is on</Button>{/if}</div></div>
</Card>

<style>
  .shelves { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 10px; align-content: start } .flat { grid-template-columns: minmax(0, 1fr) }
  .made { display: grid; gap: 12px; align-content: start } .made:not(:empty) { margin-top: 12px }
  @media (min-width: 700px) { .both { display: grid; grid-template-columns: minmax(0, 1fr) 330px; gap: 20px } .both .made { margin-top: 0 } }
  .tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(88px, 1fr)); align-content: start; gap: 10px; padding: 2px }
  p { grid-column: 1 / -1; margin: 0; color: var(--soft) }
</style>
