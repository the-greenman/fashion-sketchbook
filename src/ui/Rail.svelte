<script lang="ts" generics="T extends string">
  /** Which shelf of a longer list to look at. Stands beside the shelf; lies down and folds onto a second line when there is no room. */
  let { options, value, label, flat = false, onpick }: { options: readonly { id: T; name: string }[]; value: T; label: string; flat?: boolean; onpick: (id: T) => void } = $props()
</script>

<div role="group" aria-label={label} class={{ flat }}>
  {#each options as o (o.id)}<button type="button" aria-pressed={o.id === value} onclick={() => onpick(o.id)}>{o.name}</button>{/each}
</div>

<style>
  div { display: flex; flex-direction: column; gap: 4px; overflow: auto; scrollbar-width: none } .flat { flex-direction: row; flex-wrap: wrap; overflow: visible } /* lying down, more shelves than fit one line fold onto a second. It never scrolls: what scrolls may be squashed to nothing by a long shelf below it */
  button { flex: none; min-height: var(--touch); padding: 0 12px; border: 0; border-left: 4px solid transparent; border-radius: var(--corner); background: var(--tab); color: var(--ink); text-align: left; white-space: nowrap; cursor: pointer }
  button:hover:not([aria-pressed='true']) { background: var(--hover) }
  button[aria-pressed='true'] { background: var(--held); border-left-color: var(--pin); box-shadow: var(--rest); font-weight: 600 }
</style>
