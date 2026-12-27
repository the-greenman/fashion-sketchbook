<script lang="ts">
  /** A pad of paper: a new sheet comes off it. */
  let { name, tracing = false, on = false, onclick }: { name: string; tracing?: boolean; on?: boolean; onclick: () => void } = $props()
</script>

<button type="button" class={{ tracing }} aria-pressed={tracing ? on : undefined} {onclick}><b></b>{name}</button>

<style>
  button { display: flex; align-items: center; gap: 12px; min-height: 58px; padding: 0; border: 0; background: none; color: var(--on-mat); font-weight: 500; text-align: left; cursor: pointer }
  b { flex: none; width: 40px; height: 52px; background: var(--paper); box-shadow: 0 0 0 .5px var(--edge), 2px 2px 0 var(--leaf), 2.5px 2.5px 0 .5px var(--edge), 4.5px 4.5px 0 var(--leaf), 5px 5px 0 .5px var(--edge), var(--rest); transition: translate .18s } button:hover b { translate: 0 -2px } button:active b { translate: 0 1px }
  .tracing b { background: repeating-linear-gradient(135deg, var(--paper) 0 6px, var(--leaf) 6px 9px) } [aria-pressed='true'] b { translate: 0 -6px; outline: 2px solid var(--pin) }
</style>
