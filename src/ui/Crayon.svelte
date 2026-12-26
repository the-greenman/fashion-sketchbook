<script lang="ts">
  /** The one icon Lucide has not got: a fat crayon in its paper sleeve. */
  let { size = 22, strokeWidth = 1.75 }: { size?: number; strokeWidth?: number } = $props()
</script>

<svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width={strokeWidth} stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 21V9.5L10.4 5V3h3.2v2L16 9.5V21z" /><path d="M8 9.5h8M8 13h8M8 18h8" /></svg>
