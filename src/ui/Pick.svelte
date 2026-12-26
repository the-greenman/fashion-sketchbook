<script lang="ts" generics="T extends string">
  /** One of many, where a row of buttons would be too long. The device's own list. */
  let { options, value, label, onpick }: { options: readonly { id: T; name: string }[]; value: T; label: string; onpick: (id: T) => void } = $props()
</script>

<label>{label}<select {value} onchange={(e) => onpick(e.currentTarget.value as T)}>{#each options as o (o.id)}<option value={o.id}>{o.name}</option>{/each}</select></label>

<style>
  label { display: grid; grid-template-columns: auto 1fr; gap: 12px; align-items: center }
  select { min-height: var(--touch); padding: 0 10px; border: 1px solid var(--line); border-bottom: 3px solid var(--edge); border-radius: var(--corner); background: var(--card); color: inherit; font: inherit; font-size: 16px }
</style>
