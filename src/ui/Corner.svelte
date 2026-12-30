<script lang="ts">
  /** The turned-up corner of a sheet. A tap takes hold of it: a page of the notebook goes over to the next one, or back from the left, and tracing paper shows its other side. */
  let { word, label, left = false, onclick }: { word: string; label: string; /** the corner at the binding: it goes back */ left?: boolean; onclick: () => void } = $props()
</script>

<button type="button" class={{ left }} aria-label={label} onpointerdown={(e) => e.stopPropagation()} {onclick}><span>{word}</span></button>

<style>
  button { position: absolute; right: 0; bottom: 0; width: var(--turn, 80px); height: var(--turn, 80px); border: 0; padding: 0; background: linear-gradient(135deg, transparent 49%, var(--edge) 49% 50.5%, var(--card) 50.5% 74%, var(--tab)); clip-path: polygon(100% 0, 100% 100%, 0 100%); cursor: pointer; color: var(--ink) } button:hover { filter: brightness(1.04) }
  span { position: absolute; right: var(--turn-side, 9px); bottom: var(--turn-foot, 16px); font-weight: 500; font-size: var(--turn-size, 1rem) } .left { right: auto; left: 0; background: linear-gradient(225deg, transparent 49%, var(--edge) 49% 50.5%, var(--card) 50.5% 74%, var(--tab)); clip-path: polygon(0 0, 100% 100%, 0 100%) } .left span { right: auto; left: var(--turn-side, 9px) }
</style>
