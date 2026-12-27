<script lang="ts">
  import Button from '../ui/Button.svelte'
  import Card from '../ui/Card.svelte'
  import Nib from '../ui/Nib.svelte'
  import Paints from '../ui/Paints.svelte'
  import { CRAYONS } from './crayons.ts'
  import type { Studio } from './studio.svelte.ts'
  /** What the tool in hand can do. A tool without colour shows none. `scale`: screen pixels to one pixel of ink. */
  let { studio: s, scale, rolled = $bindable(false), onfetch }: { studio: Studio; scale: number; rolled?: boolean; onfetch: () => void } = $props()
  const NAMES = { pen: 'Pen', crayon: 'Crayon', eraser: 'Eraser', scissors: 'Scissors', hand: '' }
  const t = $derived(s.tool === 'dropper' ? s.brush : s.tool), marks = $derived(t === 'pen' || t === 'crayon'), cloth = $derived(s.job === 'paint')
</script>

<Card title={t === 'scissors' ? 'Scissors' : `${NAMES[t]} on ${cloth ? 'cloth' : 'paper'}`} dot={marks ? s.color : undefined} bind:rolled>
  {#if t === 'pen' || t === 'crayon' || t === 'eraser'}
    <Nib color={s.color} size={s.sizes[t]} {scale} crayon={t === 'crayon'} rubs={t === 'eraser'} {cloth} onsize={(v) => (s.sizes[t] = v)} />
    {#if marks}
      <Paints colors={CRAYONS} color={s.color} fetching={s.tool === 'dropper'} onpick={(c) => { s.color = c; s.tool = t }} {onfetch} />
      <Button pressed={s.mirror} disabled={!s.even} onclick={() => (s.mirror = !s.mirror)}>Draw both sides at once</Button>
      {#if s.source && !cloth}<Button pressed={s.joining} onclick={() => (s.joining = !s.joining)}>Join new cloth to {s.source.piece.name}</Button>{/if}
    {/if}
  {:else}<p>Draw a line right across a garment to cut it apart.</p>{/if}
</Card>

<style>p { margin: 0; color: var(--soft) }</style>
