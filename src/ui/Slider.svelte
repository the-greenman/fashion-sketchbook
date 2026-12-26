<script lang="ts">
  /** A tape measure with a pin in it. */
  let { label, value, min, max, onchange }: { label: string; value: number; min: number; max: number; onchange: (v: number) => void } = $props()
</script>

<label>{label}<input type="range" {min} {max} {value} oninput={(e) => onchange(+e.currentTarget.value)} /></label>

<style>
  label { display: grid; grid-template-columns: auto 1fr; gap: 12px; align-items: center }
  input { width: 100%; height: var(--touch); margin: 0; appearance: none; background: repeating-linear-gradient(90deg, var(--soft) 0 1px, transparent 1px 10%) 9px 100% / calc(100% - 18px) 9px no-repeat, repeating-linear-gradient(90deg, var(--line) 0 1px, transparent 1px 2%) 9px 100% / calc(100% - 18px) 5px no-repeat, linear-gradient(var(--tab), var(--tab)) 0 50% / 100% 24px no-repeat; background-position: 9px 25px, 9px 29px, 0 50%; border-radius: var(--corner); cursor: pointer }
  input::-webkit-slider-thumb { appearance: none; width: 24px; height: 24px; border-radius: 50%; background: var(--pin-head); box-shadow: var(--lift) }
  input::-moz-range-thumb { width: 24px; height: 24px; border: 0; border-radius: 50%; background: var(--pin-head); box-shadow: var(--lift) }
</style>
