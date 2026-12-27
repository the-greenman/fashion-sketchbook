<script lang="ts">
  import { CLOTHS, PRINTS, type Made } from '../core/cloth.ts'
  import { cutting } from '../stage/ink.ts'
  import Segments from '../ui/Segments.svelte'
  import Slider from '../ui/Slider.svelte'
  import Swatch from '../ui/Swatch.svelte'
  import { CRAYONS } from './crayons.ts'
  import type { Studio } from './studio.svelte.ts'
  /** What the chosen garment is made of: a cloth, its dye, a print. All cuttings of cloth, never scribbles: those are what a pen leaves. Every cutting shows the other two as they are now, because choosing one never changes them. */
  let { studio: s }: { studio: Studio } = $props()
  const KINDS = [{ id: 'colour', name: 'Dye' }, { id: 'cloth', name: 'Cloth' }, { id: 'print', name: 'Print' }] as const
  let kind = $state<(typeof KINDS)[number]['id']>('colour')
  const seen = new Map<string, string>(), m = $derived(s.current?.made), piece = $derived(s.current?.piece), main = $derived(piece && s.mainOf(piece))
  function swatch(change: Partial<Made>) { const x = { ...m!, ...change }, k = [x.cloth, x.colour, x.print].join(); let u = seen.get(k); if (!u) seen.set(k, (u = cutting(x).toDataURL())); return u }
</script>

{#if m}
  <Segments flat label="What to change" options={KINDS} value={kind} onpick={(k) => (kind = k)} />
  {#if kind === 'colour'}
    <div class="two"><Swatch name="Main colour" image={swatch({ colour: main })} on={!m.chosen} onclick={() => s.matchDrawing()} /><Swatch name="All its colours" image={s.thumb({ piece: s.current!.piece.id }, true)} on={m.colour === 'drawing'} onclick={() => s.dress({ colour: 'drawing' })} /></div>
    <div class="dyes" role="group" aria-label="Dye">{#each CRAYONS as [name, color] (color)}<Swatch small {name} image={swatch({ colour: color })} on={!!m.chosen && m.colour === color} onclick={() => s.dress({ colour: color })} />{/each}</div>
  {:else if kind === 'cloth'}<div class="cloths">{#each CLOTHS as c (c.id)}<Swatch name={c.name} image={swatch({ cloth: c.id })} on={m.cloth === c.id} onclick={() => s.dress({ cloth: c.id })} />{/each}</div>
  {:else}<div class="cloths">{#each PRINTS as p (p.id)}<Swatch name={p.name} image={swatch({ print: p.id })} on={m.print === p.id} onclick={() => s.dress({ print: p.id })} />{/each}</div>{/if}
  <Slider label="Sketch over it" min={0} max={100} value={m.sketch * 100} onchange={(v) => s.dress({ sketch: v / 100 })} />
{/if}

<style>
  .cloths { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 4px } .two { display: grid; grid-template-columns: 1fr 1fr; gap: 4px }
  .dyes { display: grid; grid-template-columns: repeat(auto-fill, minmax(var(--touch), 1fr)) }
</style>
