<script lang="ts">
  import type { Finish, Material } from '../core/book.ts'
  import { sheet, weave } from '../stage/ink.ts'
  import Segments from '../ui/Segments.svelte'
  import Swatch from '../ui/Swatch.svelte'
  import { CRAYONS } from './crayons.ts'
  import type { Studio } from './studio.svelte.ts'
  /** What the chosen piece is made of. The drawing itself is never changed from here. */
  let { studio: s, colours = false }: { studio: Studio; colours?: boolean } = $props()
  const FINISHES: { id: Finish; name: string }[] = [{ id: 'drawn', name: 'Pencil' }, { id: 'smooth', name: 'Smooth' }, { id: 'plain', name: 'Plain' }]
  const look = new Map<string, string>(), c = $derived(s.current)
  function swatch(m: Material) { let u = look.get(m.id); if (!u) { const c = sheet(undefined, 96, 60); weave(c.getContext('2d')!, m, 96, 60, 20); look.set(m.id, (u = c.toDataURL())) } return u }
</script>

{#if c}
  <div class={{ cloths: true, colours }}>{#each s.book.materials as m (m.id)}<Swatch name={m.name} image={swatch(m)} on={c.material.id === m.id} onclick={() => s.dress({ material: m.id })} />{/each}</div>
  {#if colours}<div class="tints" role="group" aria-label="Colour of the cloth">{#each CRAYONS as [name, color] (color)}<Swatch bare {name} {color} on={c.tint === color} onclick={() => s.dress({ tint: c.tint === color ? undefined : color })} />{/each}</div>{/if}
  <Segments flat label="How the drawing shows on the cloth" options={FINISHES} value={c.finish} onpick={(finish) => s.dress({ finish })} />
{/if}

<style>
  .cloths { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 4px }
  .colours { grid-template-columns: repeat(6, minmax(0, 1fr)) }
  .tints { display: flex; flex-wrap: wrap }
</style>
