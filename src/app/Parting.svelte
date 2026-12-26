<script lang="ts">
  import Button from '../ui/Button.svelte'
  import Card from '../ui/Card.svelte'
  import Swatch from '../ui/Swatch.svelte'
  import { PARTS, type Studio } from './studio.svelte.ts'
  /** Say which part of a drawing is which garment. */
  let { studio: s }: { studio: Studio } = $props()
  const p = $derived(s.parting!), named = $derived(new Set(p.marks.map((m) => m.name)))
  const n = $derived([...named].filter((x) => x !== 'skip').length)
</script>

<Card title="Separate" onclose={() => s.stopParting()}>
  <p>Choose what a part is, then scribble on it in the drawing. Colour spreads to where the part ends. Scribble again to move an edge.</p>
  <div>{#each PARTS as x (x.id)}<Swatch name={x.name} color={x.color} on={p.pick === x.id} onclick={() => (s.parting = { ...p, pick: x.id })} />{/each}</div>
  <Button main disabled={!n} onclick={() => s.finishParting()}>{n > 1 ? `Make ${n} pieces` : named.has('skip') ? 'Leave the rest off' : 'Done'}</Button>
</Card>

<style>
  p { margin: 0; color: var(--soft) }
  div { display: grid; grid-template-columns: repeat(auto-fit, minmax(100px, 1fr)); gap: 4px }
  @media (min-width: 700px) and (max-width: 999px) { div { grid-template-columns: repeat(9, minmax(0, 1fr)) } }
</style>
