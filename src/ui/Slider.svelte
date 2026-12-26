<script lang="ts">
  let { label, value, min, max, onchange }: { label: string; value: number; min: number; max: number; onchange: (v: number) => void } = $props()
</script>

<label>{label}<input type="range" {min} {max} {value} oninput={(e) => onchange(+e.currentTarget.value)} /></label>

<style>
  label { display: grid; grid-template-columns: auto 1fr; gap: 12px; align-items: center }
  input { width: 100%; height: var(--touch); accent-color: var(--pin) }
</style>
