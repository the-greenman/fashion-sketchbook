<script lang="ts" generics="T extends string">
  /** Choose exactly one of a few. */
  let { options, value, label, big = false, flat = false, onpick }: { options: readonly { id: T; name: string }[]; value: T; label: string; big?: boolean; /** inside a card */ flat?: boolean; onpick: (id: T) => void } = $props()
</script>

<div role="group" aria-label={label} class={{ big, flat }}>
  {#each options as o (o.id)}<button type="button" aria-pressed={o.id === value} onclick={() => onpick(o.id)}>{o.name}</button>{/each}
</div>

<style>
  div { display: flex; gap: 3px; padding: 3px; border-radius: calc(var(--round) + 3px); background: var(--card); box-shadow: var(--lift) }
  .flat { box-shadow: none; border: 1px solid var(--line) } .flat button { flex: 1; padding: 0 8px }
  button { min-height: var(--touch); padding: 0 16px; border: 0; border-radius: var(--round); background: none; cursor: pointer; white-space: nowrap; transition: background .15s }
  .big button { padding: 0 24px; font-weight: 600 }
  button:hover:not([aria-pressed='true']) { background: var(--hover) }
  button[aria-pressed='true'] { background: var(--ink); color: var(--card) }
  .big button[aria-pressed='true'] { background: var(--pin); color: var(--on-pin) }
</style>
