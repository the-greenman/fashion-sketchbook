<script lang="ts">
  /** A drawing on a shelf: a small sheet, pinned when it is worn. Always on paper, so its colours are true. Without a picture it is one that is not there yet: an empty outline in its place. */
  let { name, image, on = false, tall = false, onclick }: { name: string; image?: string; on?: boolean; tall?: boolean; onclick: () => void } = $props()
</script>

<button type="button" aria-pressed={on} aria-label={name} class={{ tall, ghost: !image }} {onclick}>
  <span>{#if image}<img src={image} alt="" />{/if}{#if on}<i class="pin"></i>{/if}</span>{name}
</button>

<style>
  button { display: grid; grid-template-rows: auto auto; gap: 6px; padding: 0; border: 0; background: none; font: 500 14px/1.2 var(--hand); cursor: pointer }
  span { position: relative; aspect-ratio: 1; border-radius: 2px; background: var(--paper); box-shadow: var(--rest); transition: box-shadow .18s, translate .18s } .tall span { aspect-ratio: 2 / 3 }
  img { width: 100%; height: 100%; object-fit: contain; display: block }
  .pin { top: 5px; left: calc(50% - 8px); width: 17px; height: 17px }
  button:hover span, button[aria-pressed='true'] span { translate: 0 -2px; box-shadow: var(--lift) }
  button[aria-pressed='true'] span { outline: 2px solid var(--pin) }
  .ghost span { background: none; box-shadow: none; outline: 2px dashed color-mix(in srgb, currentColor, transparent 25%); outline-offset: -2px } .ghost:hover span { outline-style: solid; box-shadow: none }
</style>
