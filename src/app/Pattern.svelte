<script lang="ts">
  import Button from '../ui/Button.svelte'
  import Slider from '../ui/Slider.svelte'
  import { FULL } from '../core/pattern.ts'
  import type { Studio } from './studio.svelte.ts'
  /** The flat pieces a garment is cut from. */
  let { studio: s }: { studio: Studio } = $props()
  let open = $state(false)
  const c = $derived(s.current), cut = $derived(open && c ? s.patternOf(c) : undefined)
  /** Laid out in rows, in centimetres. */
  const laid = $derived.by(() => {
    let x = 0, y = 0, tall = 0, wide = 0; const WIDE = 150, out: { name: string; d: string }[] = []
    for (const { name, lines } of cut?.panels ?? []) {
      const all = lines.flat(), xs = all.map((p) => p[0] * 100), ys = all.map((p) => -p[1] * 100), l = Math.min(...xs), t = Math.min(...ys), w = Math.max(...xs) - l, h = Math.max(...ys) - t
      if (x && x + w > WIDE) { x = 0; y += tall + 5; tall = 0 }
      out.push({ name, d: lines.map((o) => 'M' + o.map((p) => `${(p[0] * 100 - l + x).toFixed(1)} ${(-p[1] * 100 - t + y).toFixed(1)}`).join('L') + 'Z').join('') }); x += w + 5; tall = Math.max(tall, h); wide = Math.max(wide, x)
    }
    return { out, w: wide, h: y + tall }
  })
</script>

<details bind:open>
  <summary>Pattern</summary>
  {#if cut?.why}<p>{cut.why} So it is sewn along the line you drew.</p>
  {:else if cut?.panels}
    <svg viewBox="-2 -2 {laid.w + 4} {laid.h + 4}" role="img" aria-label="{laid.out.length} pieces: {laid.out.map((p) => p.name).join(', ')}">{#each laid.out as p, i (i)}<path d={p.d} />{/each}</svg>
    {#if c?.piece.kind !== 'top'}<Slider label="Fullness" min={100} max={250} value={(c?.piece.cut?.fullness ?? FULL) * 100} onchange={(v) => s.setCut({ fullness: v / 100 })} />{/if}
  {:else if cut}<p>It is sewn along the line you drew, wobbles and all.</p>{/if}
  {#if cut && !cut.why}<Button pressed={!!c?.piece.cut?.edge} onclick={() => s.setCut({ edge: c?.piece.cut?.edge ? undefined : true })}>Sew along my line instead</Button>{/if}
</details>

<style>
  details > :global(* + *) { margin-top: 8px } details > :global(button) { width: 100% }
  summary { min-height: var(--touch); display: flex; align-items: center; cursor: pointer; color: var(--soft) } summary::after { content: '▾'; margin-left: 6px } details[open] summary::after { content: '▴' }
  svg { display: block; width: 100%; max-height: 260px } path { fill: var(--paper); stroke: var(--guide); stroke-width: 1.2; stroke-linejoin: round; fill-rule: evenodd }
  p { margin-bottom: 0; font-size: var(--text-small); color: var(--soft) }
</style>
