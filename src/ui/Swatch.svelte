<script lang="ts">
  const SCRIBBLE = 'M6 11 L28 5 L8 19 L32 11 L10 28 L32 21 L23 29'
  /** A cut of cloth, or a scribble of crayon. Picture and name together, so colour is never the only sign. */
  let { name, color, image, on = false, bare = false, small = false, onclick }: { name: string; color?: string; image?: string; on?: boolean; bare?: boolean; /** many of them: the name shows when you rest on one */ small?: boolean; onclick: () => void } = $props()
</script>

<button type="button" aria-pressed={on} aria-label={name} title={name} class={{ small }} {onclick}>
  {#if bare}<svg viewBox="0 0 38 34" aria-hidden="true"><path class="under" d={SCRIBBLE} /><path d={SCRIBBLE} stroke={color} stroke-width="7" /></svg>
  {:else}<b><span style:display="block" style:background-color={color} style:background-image={image && `url(${image})`}></span></b>{#if !small}{name}{/if}{/if}{#if on}<i class="pin"></i>{/if}
</button>

<style>
  button { position: relative; display: grid; gap: 4px; justify-items: center; padding: 5px; border: 0; border-radius: var(--corner); background: none; font-size: var(--text-small); line-height: 1.15; cursor: pointer }
  span { width: 100%; height: 46px; min-width: 40px; background: center / cover; mask: var(--pinked) } /* cut with pinking shears */
  b { width: 100%; font-weight: 400; filter: drop-shadow(0 1px 1px var(--shade)) }
 .small { min-width: var(--touch); min-height: var(--touch) } .small span { height: 34px; min-width: 34px }
  svg { width: 38px; height: 34px; display: block; fill: none; stroke-linecap: round; stroke-linejoin: round } .under { stroke: var(--line); stroke-width: 9 }
  button:hover { background: var(--hover) } .pin { top: 0; right: 2px }
  button[aria-pressed='true'] { background: var(--hover) }
</style>
