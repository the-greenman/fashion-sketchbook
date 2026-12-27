<script lang="ts" generics="T extends string">
  /** Where you are, and where you can go: every sheet on the table, in piles, and the figure. Tap one to pull it out. */
  let { label, piles, here, onpick }: { label: string; piles: readonly (readonly { id: T; name: string; image: string; kind: 'paper' | 'tracing' | 'pattern' | 'figure' }[])[]; here: T; onpick: (id: T) => void } = $props()
</script>

<nav aria-label={label}>{#each piles as pile (pile[0].id)}<div>{#each pile as s (s.id)}<button type="button" class={s.kind} aria-current={s.id === here ? 'page' : undefined} onclick={() => onpick(s.id)}><img src={s.image} alt="" />{#if s.id === here}<i class="pin"></i>{/if}<span>{s.name}</span></button>{/each}</div>{/each}</nav>

<style>
  nav, div { display: flex; flex-wrap: wrap } nav { gap: 14px 18px; padding-top: 8px }
  button { position: relative; width: var(--sheet, 62px); padding: 0; border: 0; background: none; color: var(--on-mat); font: 500 13px/1.2 var(--hand); text-align: center; cursor: pointer } button + button { margin-left: -12px }
  img { display: block; width: var(--sheet, 62px); height: calc(var(--sheet, 62px) * 1.5); object-fit: contain; background: var(--paper); box-shadow: var(--rest); transition: translate .18s, box-shadow .18s } .tracing img { opacity: .92; outline: 1px solid var(--edge) } .pattern img { background: var(--leaf) } .figure img { border-radius: 50% 50% 3px 3px / 33% 33% 3px 3px }
  span { display: block; margin-top: 6px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis } button:hover img { translate: 0 -3px } [aria-current] { z-index: 1 } [aria-current] img { translate: 0 -5px; box-shadow: var(--lift); opacity: 1 } .pin { top: -10px; left: calc(50% - 8px); z-index: 1 }
</style>
