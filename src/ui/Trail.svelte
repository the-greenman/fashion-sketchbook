<script lang="ts">
  /** Where you are: a line of small tags from the outermost sheet in to the one in front of you, each holding the next. The last is where you are. Tap an earlier one to go there. A long line is folded up at its start. */
  let { label, steps, show = 5, onpick }: { label: string; steps: readonly string[]; show?: number; /** which one to go to, counted from the outermost */ onpick: (step: number) => void } = $props()
  const from = $derived(steps.length > show ? steps.length - show + 1 : 0)
</script>

<nav aria-label={label}><ol>
  {#if from}<li><button type="button" aria-label={steps[from - 1]} title={steps[from - 1]} onclick={() => onpick(from - 1)}>…</button></li>{/if}
  {#each steps.slice(from) as s, i (i)}{const n = $derived(from + i)}<li>{#if n === steps.length - 1}<b aria-current="step"><i class="pin"></i>{s}</b>{:else}<button type="button" onclick={() => onpick(n)}>{s}</button>{/if}</li>{/each}
</ol></nav>

<style>
  ol { display: flex; flex-wrap: wrap; gap: 8px 18px; margin: 0; padding: 0; list-style: none; font: 500 13px/1.2 var(--hand) }
  li { position: relative; display: flex; align-items: center } li + li::before { content: '›' / ''; position: absolute; right: 100%; width: 18px; text-align: center; font-size: 18px; line-height: 1; color: var(--on-mat) }
  button, b { position: relative; min-height: 32px; display: grid; place-items: center; padding: 0 10px; border: 0; border-radius: 2px; background: var(--grain), var(--card); color: var(--ink); box-shadow: var(--rest); font: inherit; white-space: nowrap; max-width: 150px; overflow: hidden; text-overflow: ellipsis }
  button { cursor: pointer; transition: translate .18s, box-shadow .18s } button:hover { translate: 0 -2px; box-shadow: var(--lift) }
  b { overflow: visible; font-weight: 700; box-shadow: var(--lift) } .pin { top: -8px; left: calc(50% - 7px) }
</style>
