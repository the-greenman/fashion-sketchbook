<script lang="ts">
  /** A line to write on, with its name above it. `fixed` is one to read and copy: it cannot be written on, and a tap takes hold of all of it. `secret` hides what is written. `onset` is told what was written once you leave the line or press Enter. */
  let { label, value = $bindable(''), secret = false, fixed = false, onset }: { label: string; value?: string; secret?: boolean; fixed?: boolean; onset?: (value: string) => void } = $props()
</script>

<label><span>{label}</span><input type={secret ? 'password' : 'text'} bind:value readonly={fixed} spellcheck="false" autocomplete="off" autocapitalize="off" onfocus={(e) => fixed && e.currentTarget.select()} onchange={(e) => onset?.(e.currentTarget.value)} /></label>

<style>
  label { display: grid; gap: 2px; min-width: 0 } span { font-size: var(--text-small); color: var(--soft) }
  input { width: 100%; min-height: var(--touch); padding: 0 4px; border: 0; border-bottom: 2px solid var(--edge); border-radius: 0; background: none; color: var(--ink); font: inherit; text-overflow: ellipsis; user-select: text; -webkit-user-select: text }
  input:focus-visible { outline: none; border-bottom-color: var(--ink) } input[readonly] { border-bottom-style: dotted }
</style>
