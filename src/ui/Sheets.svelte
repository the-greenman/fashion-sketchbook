<script lang="ts" generics="T extends string">
  /** Where you are, and where you can go: every sheet on the table, in piles, and the figure. Tap one to pull it out. A `ghost` is a sheet that is not there yet: an empty outline in its place. A `book` is the notebook itself, shut: its contents. */
  let { label, piles, here, onpick }: { label: string; piles: readonly (readonly { id: T; name: string; image?: string; kind: 'paper' | 'tracing' | 'pattern' | 'figure' | 'book'; ghost?: boolean }[])[]; here: T; onpick: (id: T) => void } = $props()
</script>

<nav aria-label={label}>{#each piles as pile (pile[0].id)}<div>{#each pile as s (s.id)}<button type="button" class={[s.kind, { ghost: s.ghost }]} aria-current={s.id === here ? 'page' : undefined} onclick={() => onpick(s.id)}>{#if s.ghost || s.kind === 'book'}<b></b>{:else}<img src={s.image} alt="" />{/if}{#if s.id === here}<i class="pin"></i>{/if}<span>{s.name}</span></button>{/each}</div>{/each}</nav>

<style>
  nav, div { display: flex; flex-wrap: wrap } nav { gap: 14px 18px; padding-top: 8px }
  button { position: relative; width: var(--sheet, 62px); padding: 0; border: 0; background: none; color: var(--on-mat); font: 500 13px/1.2 var(--hand); text-align: center; cursor: pointer } button + button { margin-left: -4px }
  img { display: block; width: var(--sheet, 62px); height: calc(var(--sheet, 62px) * 1.5); object-fit: contain; background: var(--paper); box-shadow: var(--rest); transition: translate .18s, box-shadow .18s } .tracing img { opacity: .92; outline: 1px solid var(--edge) } .pattern img { background: var(--leaf) } .figure img { border-radius: 50% 50% 3px 3px / 33% 33% 3px 3px }
  /* a name keeps to its own sheet: a second line before it runs into the next */ span { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; margin: 6px 1px 0; overflow: hidden } button:hover img { translate: 0 -3px } [aria-current] { z-index: 1 } [aria-current] img { translate: 0 -5px; box-shadow: var(--lift); opacity: 1 } .pin { top: -10px; left: calc(50% - 8px); z-index: 1 }
  b { display: block; width: var(--sheet, 62px); height: calc(var(--sheet, 62px) * 1.5); border: 2px dashed color-mix(in srgb, var(--on-mat), transparent 25%); border-radius: 2px } .figure b { border-radius: 50% 50% 3px 3px / 33% 33% 3px 3px } .ghost span { opacity: .8 } .ghost:hover b { border-style: solid }
  /* it stands alone in its pile, so its name may be a little wider than it is */ .book span { margin-inline: -6px }
  .book b { border: 0; border-left: 7px solid var(--pin); border-radius: 2px 5px 5px 2px; background: var(--weave), var(--cloth); box-shadow: var(--rest); transition: translate .18s } .book:hover b, .book[aria-current] b { translate: 0 -4px; box-shadow: var(--lift) }
</style>
