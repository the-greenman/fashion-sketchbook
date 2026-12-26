<script lang="ts">
  import Pipette from '@lucide/svelte/icons/pipette'
  import Tool from './Tool.svelte'
  /** The colour in use, on a scrap of paper beside the roll, and the dropper that fetches one from the page. */
  let { color, open = false, fetching = false, flat = false, onopen, onfetch }: { color: string; open?: boolean; fetching?: boolean; flat?: boolean; onopen: () => void; onfetch: () => void } = $props()
</script>

<div role="group" aria-label="Pen colour and eyedropper" class={{ flat }}>
  <button type="button" aria-label="Pen colour" title="Pen colour" aria-expanded={open} onclick={onopen}><span style:background={color}></span></button>
  <Tool icon={Pipette} label="Eyedropper: pick up a colour and its cloth from the page" on={fetching} onclick={onfetch} />
</div>

<style>
  div { display: grid; padding: 6px 9px; border-radius: var(--corner); background: var(--grain), var(--card); color: var(--ink); box-shadow: var(--lift) } .flat { grid-auto-flow: column; padding: 9px 5px }
  button { width: var(--touch); height: var(--touch); padding: 9px; border: 0; border-radius: var(--round); background: none; cursor: pointer } button:hover, button[aria-expanded='true'] { background: var(--hover) }
  span { display: block; height: 100%; border-radius: 50%; border: 2px solid var(--card); outline: 1.5px solid var(--soft) }
</style>
