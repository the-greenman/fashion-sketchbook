<script lang="ts">
  /** A tape measure with a marker on it. Not a red pin: that only means chosen. */
  let { label, value, min, max, upright = false, bare = false, step = 1, says, onlet, onchange }: { step?: number; /** what it says now, as a number and its measure */ says?: string; /** it was let go: for what is too much work to do at every step */ onlet?: (v: number) => void; label: string; /** it hangs down, the most at the top */ upright?: boolean; /** its name is only read out, where there is no room for it */ bare?: boolean; value: number; min: number; max: number; onchange: (v: number) => void } = $props()
</script>

<label class={{ upright, bare, said: !!says }}>{#if !bare}<span>{label}</span>{/if}{#if says}<output>{says}</output>{/if}<input type="range" aria-label={bare || says ? label : undefined} aria-valuetext={says} {step} {min} {max} {value} oninput={(e) => onchange(+e.currentTarget.value)} onchange={(e) => onlet?.(+e.currentTarget.value)} /></label>

<style>
  label { display: grid; grid-template-columns: auto 1fr; gap: 12px; align-items: center }
  .said { gap: 0 12px } .said input { grid-column: 1 / -1 } output { text-align: right; font-size: var(--text-small); color: var(--soft); font-variant-numeric: tabular-nums }
  input { width: 100%; height: var(--touch); margin: 0; appearance: none; background: repeating-linear-gradient(90deg, var(--soft) 0 1px, transparent 1px 10%) 9px 100% / calc(100% - 18px) 9px no-repeat, repeating-linear-gradient(90deg, var(--line) 0 1px, transparent 1px 2%) 9px 100% / calc(100% - 18px) 5px no-repeat, linear-gradient(var(--tab), var(--tab)) 0 50% / 100% 24px no-repeat; background-position: 9px 25px, 9px 29px, 0 50%; border-radius: var(--corner); cursor: pointer }
  input::-webkit-slider-thumb { appearance: none; width: 14px; height: 32px; border-radius: 4px; background: var(--ink); border: 2px solid var(--card); box-shadow: var(--lift) }
  input::-moz-range-thumb { width: 14px; height: 32px; border-radius: 4px; background: var(--ink); border: 2px solid var(--card); box-shadow: var(--lift); box-sizing: border-box }
  .bare { grid-template-columns: 1fr; min-width: 90px } .upright { min-width: 0 }
  .upright input { width: var(--touch); height: 132px; writing-mode: vertical-lr; direction: rtl; background: repeating-linear-gradient(0deg, var(--soft) 0 1px, transparent 1px 10%) 100% 9px / 9px calc(100% - 18px) no-repeat, linear-gradient(var(--tab), var(--tab)) 50% 0 / 24px 100% no-repeat; background-position: 25px 9px, 50% 0 }
  .upright input::-webkit-slider-thumb { width: 32px; height: 14px } .upright input::-moz-range-thumb { width: 32px; height: 14px }
</style>
