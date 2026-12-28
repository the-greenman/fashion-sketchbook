<script lang="ts" generics="T extends string">
  /** Choose exactly one of a few. `big` ones are index tabs: they hang from the edge of the page. */
  let { options, value, label, big = false, flat = false, onpick }: { options: readonly { id: T; name: string }[]; value: T; label: string; big?: boolean; /** inside a card */ flat?: boolean; onpick: (id: T) => void } = $props()
</script>

{#if flat}<span class="name">{label}</span>{/if}
<div role="group" aria-label={label} class={{ big, flat }}>
  {#each options as o (o.id)}<button type="button" aria-pressed={o.id === value} onclick={() => onpick(o.id)}>{o.name}{#if o.id === value}<i class="pin"></i>{/if}</button>{/each}
</div>

<style>
  /* on a slip a row of choices says what it chooses, in the same hand as the name above a line to write on */
  .name { display: block; font-size: var(--text-small); color: var(--thread); margin: 2px 2px -4px }
  div { display: flex; gap: 3px; padding: 4px; border-radius: var(--round); background: var(--tab); color: var(--ink); box-shadow: var(--lift) }
  .flat { box-shadow: none; flex-wrap: wrap } .flat button { flex: 1 0 auto; padding: 0 8px } /* more choices than fit fold onto a second line: none is cut off */
  button { position: relative; min-height: var(--touch); padding: 0 14px; border: 0; border-radius: var(--corner); background: none; cursor: pointer; white-space: nowrap; transition: background .15s }
  button:hover:not([aria-pressed='true']) { background: color-mix(in srgb, var(--card), transparent 45%) }
  button[aria-pressed='true'] { background: var(--held); box-shadow: var(--rest); font-weight: 600 }
  .pin { top: -5px; right: -3px }
  .big { gap: 4px; padding: 0; background: none; box-shadow: none; align-items: start }
  .big button { padding: 0 24px; border-radius: 0 0 var(--round) var(--round); background: var(--tab); box-shadow: var(--rest) } .big button:hover:not([aria-pressed='true']) { background: var(--hover) }
  .big button[aria-pressed='true'] { background: var(--held); box-shadow: var(--lift) } .big .pin { top: auto; bottom: -4px }
</style>
