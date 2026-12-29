<script lang="ts">
  import Pipette from '@lucide/svelte/icons/pipette'
  import Button from './Button.svelte'
  import Swatch from './Swatch.svelte'
  /** The colours a pen or a crayon can have, each as the scribble it leaves, and the dropper that fetches one from the page. */
  let { colors, color, fetching = false, onpick, onfetch }: { colors: readonly (readonly [name: string, color: string])[]; color: string; fetching?: boolean; onpick: (color: string) => void; /** left out where there is only room for a few colours */ onfetch?: () => void } = $props()
</script>

<div role="group" aria-label="Colour of the mark">{#each colors as [name, c] (c)}<Swatch bare {name} color={c} on={color === c} onclick={() => onpick(c)} />{/each}</div>
{#if onfetch}<Button icon={Pipette} pressed={fetching} onclick={onfetch}>Fetch one from the page</Button>{/if}

<style>
  div { display: grid; grid-template-columns: repeat(auto-fill, minmax(var(--touch), 1fr)); justify-items: center }
</style>
