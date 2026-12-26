<script lang="ts">
  import Check from '@lucide/svelte/icons/check'
  /** A drawing on a shelf. Always on paper, so its colours are true. */
  let { name, image, on = false, tall = false, onclick }: { name: string; image: string; on?: boolean; tall?: boolean; onclick: () => void } = $props()
</script>

<button type="button" aria-pressed={on} aria-label={name} class={{ tall }} {onclick}>
  <span><img src={image} alt="" />{#if on}<i><Check size={16} strokeWidth={3} /></i>{/if}</span>{name}
</button>

<style>
  button { display: grid; grid-template-rows: auto auto; gap: 4px; padding: 0; border: 0; background: none; font-size: var(--text-small); line-height: 1.2; cursor: pointer }
  span { position: relative; aspect-ratio: 1; border: 1px solid var(--line); border-radius: var(--round); background: var(--paper); overflow: hidden } .tall span { aspect-ratio: 2 / 3 }
  img { width: 100%; height: 100%; object-fit: contain; display: block }
  i { position: absolute; top: 6px; right: 6px; width: 24px; height: 24px; display: grid; place-items: center; border-radius: 50%; background: var(--pin); color: var(--on-pin) }
  button:hover span { border-color: var(--pin) }
  button[aria-pressed='true'] span { outline: 3px solid var(--pin); outline-offset: -1px }
</style>
