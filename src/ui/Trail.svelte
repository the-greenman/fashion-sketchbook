<script lang="ts">
  /** The way you came: a stitched line with a small tag for every sheet you went through, in the order you went. The last is where you are. Tap an earlier one to go back there. A long way is folded up at its start. */
  let { label, steps, show = 5, onback }: { label: string; steps: readonly string[]; show?: number; /** which step to go back to, counted from the start */ onback: (step: number) => void } = $props()
  const from = $derived(Math.max(0, steps.length - show))
</script>

<nav aria-label={label}><ol>
  {#if from}<li class="folded">{from} before</li>{/if}
  {#each steps.slice(from) as s, i (i)}{const n = $derived(from + i)}<li>{#if n === steps.length - 1}<b aria-current="step"><i class="pin"></i>{s}</b>{:else}<button type="button" onclick={() => onback(n)}>{s}</button>{/if}</li>{/each}
</ol></nav>

<style>
  ol { display: flex; flex-wrap: wrap; gap: 8px 18px; margin: 0; padding: 0; list-style: none; font: 500 13px/1.2 var(--hand) }
  li { position: relative; display: flex; align-items: center } li + li::before { content: ''; position: absolute; right: 100%; width: 18px; border-top: 2px dashed var(--thread) }
  button, b { position: relative; min-height: 32px; display: grid; place-items: center; padding: 0 10px; border: 0; border-radius: 2px; background: var(--grain), var(--card); color: var(--ink); box-shadow: var(--rest); font: inherit; white-space: nowrap }
  button { cursor: pointer; transition: translate .18s, box-shadow .18s } button:hover { translate: 0 -2px; box-shadow: var(--lift) }
  b { font-weight: 700; box-shadow: var(--lift) } .pin { top: -8px; left: calc(50% - 7px) }
  .folded { color: var(--on-mat); opacity: .8 }
</style>
