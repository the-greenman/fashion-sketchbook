<script lang="ts">
  /** A cut of cloth, or a crayon. Picture and name together, so colour is never the only sign. */
  let { name, color, image, on = false, bare = false, onclick }: { name: string; color?: string; image?: string; on?: boolean; bare?: boolean; onclick: () => void } = $props()
</script>

<button type="button" aria-pressed={on} aria-label={name} title={name} class={{ bare }} {onclick}>
  <span style:background-color={color} style:background-image={image && `url(${image})`}></span>{#if !bare}{name}{/if}
</button>

<style>
  button { display: grid; gap: 4px; justify-items: center; padding: 4px; border: 0; border-radius: var(--round); background: none; font-size: var(--text-small); line-height: 1.15; cursor: pointer }
  span { width: 100%; height: 44px; min-width: 40px; border-radius: 10px; border: 1px solid var(--line); background-size: cover }
  .bare { padding: 5px } .bare span { width: 34px; height: 34px; min-width: 0; border-radius: 50% }
  button:hover { background: var(--hover) }
  button[aria-pressed='true'] span { outline: 3px solid var(--pin); outline-offset: 1px }
</style>
